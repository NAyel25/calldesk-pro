// FADER FM - outil en ligne de commande (traitement par lots, mesures).
//
//   faderfm-cli entree.mp3 sortie.wav [--preset "RADIO FM" | --auto] [--bits 16|24] [--target -11]
//   faderfm-cli --analyse entree.wav
//   faderfm-cli --list

#include <JuceHeader.h>

#include "OfflineRenderer.h"
#include "faderfm/AutoProcessor.h"
#include "faderfm/Presets.h"

#include <iostream>

static void usage()
{
    std::cout << "FADER FM - traitement audio radio en ligne de commande\n\n"
                 "  faderfm-cli <entree> <sortie.wav|.mp3> [--preset NOM | --auto] [--bits 16|24] [--target LUFS]\n"
                 "  faderfm-cli --analyse <entree>\n"
                 "  faderfm-cli --list\n";
}

static void printAnalysis(const faderfm::TrackAnalysis& a)
{
    std::cout << "  Duree            : " << a.durationSeconds << " s\n"
              << "  Sonie integree   : " << a.integratedLufs << " LUFS\n"
              << "  True Peak max    : " << a.truePeakDb << " dBTP\n"
              << "  LRA              : " << a.lra << " LU\n"
              << "  PLR              : " << a.plr << " dB\n"
              << "  Correlation      : " << a.correlation << "\n"
              << "  Rapport S/M      : " << a.sideToMidDb << " dB\n";
}

int main(int argc, char** argv)
{
    juce::ScopedJuceInitialiser_GUI init;   // initialise les formats et le systeme de messages
    juce::StringArray args;
    for (int i = 1; i < argc; ++i) args.add(juce::String::fromUTF8(argv[i]));
    if (args.isEmpty() || args.contains("--help") || args.contains("-h")) { usage(); return args.isEmpty() ? 1 : 0; }

    if (args[0] == "--list")
    {
        for (const auto& p : faderfm::factoryPresets()) std::cout << p.name << "  -  " << p.description << "\n";
        return 0;
    }

    if (args[0] == "--analyse" && args.size() > 1)
    {
        juce::AudioBuffer<float> buf; double sr = 0; juce::String err;
        if (! ffm::loadWholeFile(juce::File::getCurrentWorkingDirectory().getChildFile(args[1]), buf, sr, err)) { std::cerr << err << "\n"; return 2; }
        printAnalysis(faderfm::analyseTrack(buf.getReadPointer(0), buf.getReadPointer(1), (size_t) buf.getNumSamples(), sr));
        return 0;
    }

    if (args.size() < 2) { usage(); return 1; }
    const auto in = juce::File::getCurrentWorkingDirectory().getChildFile(args[0]);
    const auto out = juce::File::getCurrentWorkingDirectory().getChildFile(args[1]);
    juce::String preset = "RADIO FM";
    bool autoMode = false;
    int bits = 24;
    float target = -11.0f;
    for (int i = 2; i < args.size(); ++i)
    {
        if (args[i] == "--preset" && i + 1 < args.size()) preset = args[++i];
        else if (args[i] == "--auto") autoMode = true;
        else if (args[i] == "--bits" && i + 1 < args.size()) bits = args[++i].getIntValue();
        else if (args[i] == "--target" && i + 1 < args.size()) target = args[++i].getFloatValue();
    }

    faderfm::ParamValues values;
    if (autoMode)
    {
        juce::AudioBuffer<float> buf; double sr = 0; juce::String err;
        if (! ffm::loadWholeFile(in, buf, sr, err)) { std::cerr << err << "\n"; return 2; }
        const auto r = faderfm::autoProcess(buf.getReadPointer(0), buf.getReadPointer(1), (size_t) buf.getNumSamples(), sr, target);
        std::cout << r.report;
        values = r.values;
    }
    else
    {
        const int idx = faderfm::findFactoryPreset(preset.toStdString());
        if (idx < 0) { std::cerr << "Preset inconnu : " << preset << " (voir --list)\n"; return 1; }
        values = faderfm::factoryPresets()[(size_t) idx].values;
    }

    const auto fmt = out.hasFileExtension("mp3") ? ffm::ExportFormat::Mp3_320 : (bits == 16 ? ffm::ExportFormat::Wav16 : ffm::ExportFormat::Wav24);
    std::cout << "Traitement de " << in.getFileName() << " -> " << out.getFileName() << " ("
              << (autoMode ? juce::String("AUTO") : preset) << ")\n";
    int lastPct = -1;
    const auto r = ffm::renderFile(in, out, fmt, values, [&] (double p)
    {
        const int pct = (int) (p * 100);
        if (pct / 10 != lastPct / 10) { std::cout << "  " << pct << " %\n" << std::flush; lastPct = pct; }
        return true;
    });
    if (! r.ok) { std::cerr << "ERREUR : " << r.error << "\n"; return 3; }
    std::cout << "OK en " << r.seconds << " s - sortie : " << r.out.integratedLufs << " LUFS, True Peak "
              << r.out.truePeakMaxDb << " dBTP, LRA " << r.out.lra << " LU\n";
    return 0;
}
