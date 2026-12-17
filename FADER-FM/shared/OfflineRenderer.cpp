#include "OfflineRenderer.h"
#include "faderfm/FaderEngine.h"

#include <random>

namespace ffm
{

void registerFormats(juce::AudioFormatManager& fm)
{
    fm.registerBasicFormats();   // WAV, AIFF, FLAC, Ogg, MP3 (JUCE_USE_MP3AUDIOFORMAT) + codecs systeme
}

juce::File findLameExecutable()
{
   #if JUCE_WINDOWS
    const juce::String exe = "lame.exe";
   #else
    const juce::String exe = "lame";
   #endif
    const auto appDir = juce::File::getSpecialLocation(juce::File::currentExecutableFile).getParentDirectory();
    for (const auto& f : { appDir.getChildFile(exe), appDir.getChildFile("lame").getChildFile(exe),
                           appDir.getParentDirectory().getChildFile("Resources").getChildFile(exe) })
        if (f.existsAsFile()) return f;

    const auto path = juce::SystemStats::getEnvironmentVariable("PATH", {});
   #if JUCE_WINDOWS
    const auto dirs = juce::StringArray::fromTokens(path, ";", "\"");
   #else
    auto dirs = juce::StringArray::fromTokens(path, ":", "");
    dirs.addArray({ "/usr/bin", "/usr/local/bin", "/opt/homebrew/bin" });
   #endif
    for (const auto& d : dirs)
        if (d.isNotEmpty() && juce::File::isAbsolutePath(d))
        {
            const auto f = juce::File(d).getChildFile(exe);
            if (f.existsAsFile()) return f;
        }
    return {};
}

bool loadWholeFile(const juce::File& input, juce::AudioBuffer<float>& dest, double& sampleRate, juce::String& error, double maxSeconds)
{
    juce::AudioFormatManager fm;
    registerFormats(fm);
    std::unique_ptr<juce::AudioFormatReader> reader (fm.createReaderFor(input));
    if (reader == nullptr) { error = "Format de fichier non reconnu : " + input.getFileName(); return false; }
    sampleRate = reader->sampleRate;
    const auto len = (int) std::min<juce::int64>(reader->lengthInSamples, (juce::int64) (maxSeconds * sampleRate));
    if (len <= 0) { error = "Fichier vide."; return false; }
    dest.setSize(2, len);
    reader->read(&dest, 0, len, 0, true, reader->numChannels > 1);
    if (reader->numChannels == 1) dest.copyFrom(1, 0, dest, 0, 0, len);
    return true;
}

RenderResult renderFile(const juce::File& input, const juce::File& output, ExportFormat format,
                        const faderfm::ParamValues& values, const std::function<bool(double)>& progress)
{
    RenderResult res;
    const auto t0 = juce::Time::getMillisecondCounterHiRes();

    juce::AudioFormatManager fm;
    registerFormats(fm);
    std::unique_ptr<juce::AudioFormatReader> reader (fm.createReaderFor(input));
    if (reader == nullptr) { res.error = "Impossible de lire " + input.getFileName(); return res; }

    const double sr = reader->sampleRate;
    const juce::int64 total = reader->lengthInSamples;
    const bool mono = reader->numChannels == 1;

    // --- ecrivain ---
    std::unique_ptr<juce::AudioFormat> fmt;
    int bits = 24, quality = 0;
    if (format == ExportFormat::Mp3_320)
    {
        const auto lame = findLameExecutable();
        if (! lame.existsAsFile())
        {
            res.error = "Encodeur MP3 introuvable.\n\nPlacez lame.exe (LAME) dans le dossier de FADER FM, "
                        "ou installez LAME (sous Linux : sudo apt install lame ; macOS : brew install lame).";
            return res;
        }
        auto lameFormat = std::make_unique<juce::LAMEEncoderAudioFormat>(lame);
        quality = lameFormat->getQualityOptions().indexOf("320 Kb/s CBR");
        fmt = std::move(lameFormat);
        bits = 16;
        const int srInt = juce::roundToInt(sr);
        if (srInt != 44100 && srInt != 48000 && srInt != 32000)
        {
            res.error = "L'export MP3 accepte 32, 44,1 ou 48 kHz (fichier a " + juce::String(sr) + " Hz). Exportez en WAV.";
            return res;
        }
    }
    else
    {
        fmt = std::make_unique<juce::WavAudioFormat>();
        bits = format == ExportFormat::Wav16 ? 16 : 24;
    }

    output.deleteFile();
    std::unique_ptr<juce::OutputStream> stream = std::make_unique<juce::FileOutputStream>(output);
    if (static_cast<juce::FileOutputStream*>(stream.get())->failedToOpen()) { res.error = "Impossible d'ecrire " + output.getFullPathName(); return res; }
    auto writer = fmt->createWriterFor(stream, juce::AudioFormatWriterOptions {}
                                                   .withSampleRate(sr)
                                                   .withNumChannels(2)
                                                   .withBitsPerSample(bits)
                                                   .withQualityOptionIndex(juce::jmax(0, quality))
                                                   .withMetadata("ISFT", "FADER FM"));
    if (writer == nullptr) { res.error = "Impossible de creer le fichier de sortie."; return res; }

    // --- traitement ---
    faderfm::FaderEngine engine;
    const int block = 8192;
    engine.prepare(sr, block);
    engine.setParameters(values);
    const int latency = engine.latencySamples();

    faderfm::LoudnessMeter meter;
    meter.prepare(sr);

    juce::AudioBuffer<float> buf (2, block);
    std::mt19937 rng (12345);
    std::uniform_real_distribution<float> uni (-0.5f, 0.5f);
    const float lsb = 1.0f / 32768.0f;

    juce::int64 readPos = 0, written = 0, toSkip = latency;
    const juce::int64 needed = total;
    while (written < needed)
    {
        buf.clear();
        const int n = block;
        if (readPos < total)
        {
            const int len = (int) std::min<juce::int64>(n, total - readPos);
            reader->read(&buf, 0, len, readPos, true, ! mono);
            if (mono) buf.copyFrom(1, 0, buf, 0, 0, len);
        }
        readPos += n;
        engine.process(buf.getWritePointer(0), buf.getWritePointer(1), n);

        int start = 0;
        if (toSkip > 0) { start = (int) std::min<juce::int64>(toSkip, n); toSkip -= start; }
        int count = n - start;
        count = (int) std::min<juce::int64>(count, needed - written);
        if (count <= 0) continue;

        float* L = buf.getWritePointer(0) + start;
        float* R = buf.getWritePointer(1) + start;
        meter.process(L, R, count);
        if (bits == 16)
            for (int i = 0; i < count; ++i)   // dither TPDF 1 LSB
            {
                L[i] += (uni(rng) + uni(rng)) * lsb;
                R[i] += (uni(rng) + uni(rng)) * lsb;
            }
        const float* chans[2] = { L, R };
        if (! writer->writeFromFloatArrays(chans, 2, count)) { res.error = "Erreur d'ecriture (disque plein ?)"; return res; }
        written += count;

        if (progress && ! progress(0.98 * (double) written / (double) std::max<juce::int64>(1, needed)))
        {
            writer.reset();
            output.deleteFile();
            res.error = "Export annule.";
            return res;
        }
    }
    writer.reset();   // finalise (et lance LAME pour le MP3)
    if (progress) progress(1.0);

    if (! output.existsAsFile() || output.getSize() == 0)
    {
        res.error = "Le fichier de sortie n'a pas pu etre cree.";
        return res;
    }
    res.ok = true;
    res.out = meter.readings();
    res.seconds = (juce::Time::getMillisecondCounterHiRes() - t0) * 0.001;
    return res;
}

} // namespace ffm
