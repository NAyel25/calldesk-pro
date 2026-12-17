#include "MainComponent.h"
#include "faderfm/AutoProcessor.h"

using namespace ffm;

//==============================================================================
WaveformView::WaveformView(juce::AudioFormatManager& fm, juce::AudioThumbnailCache& cache)
    : thumbnail(512, fm, cache)
{
    thumbnail.addChangeListener(this);
}

WaveformView::~WaveformView() { thumbnail.removeChangeListener(this); }

void WaveformView::setFile(const juce::File& f)
{
    thumbnail.setSource(new juce::FileInputSource(f));
    repaint();
}

void WaveformView::setPosition(double seconds, double lengthSeconds)
{
    pos = seconds; length = lengthSeconds;
    pulse = std::fmod(pulse + 0.08f, juce::MathConstants<float>::twoPi);
    repaint();
}

void WaveformView::paint(juce::Graphics& g)
{
    auto r = getLocalBounds().toFloat();
    g.setColour(colours::panel);
    g.fillRoundedRectangle(r, 8.0f);
    g.setColour(colours::outline);
    g.drawRoundedRectangle(r.reduced(0.5f), 8.0f, 1.0f);
    r = r.reduced(8.0f, 6.0f);

    if (thumbnail.getTotalLength() <= 0.0)
    {
        g.setColour(colours::textDim);
        g.setFont(uiFont(14.0f, true));
        g.drawText("Glissez un fichier MP3, WAV ou FLAC ici  -  ou cliquez sur OUVRIR", r, juce::Justification::centred);
        return;
    }

    const double len = thumbnail.getTotalLength();
    const float px = r.getX() + r.getWidth() * (float) juce::jlimit(0.0, 1.0, pos / len);

    // partie non jouee
    g.setColour(colours::textDim.withAlpha(0.55f));
    thumbnail.drawChannels(g, r.toNearestInt(), 0.0, len, 1.0f);
    // partie jouee en vert
    {
        juce::Graphics::ScopedSaveState s (g);
        g.reduceClipRegion(r.withRight(px).toNearestInt());
        g.setColour(colours::green);
        thumbnail.drawChannels(g, r.toNearestInt(), 0.0, len, 1.0f);
    }
    // tete de lecture lumineuse
    const float glow = 0.25f + 0.15f * std::sin(pulse * 3.0f);
    g.setColour(colours::green.withAlpha(glow));
    g.fillRect(px - 4.0f, r.getY(), 8.0f, r.getHeight());
    g.setColour(colours::text);
    g.fillRect(px - 1.0f, r.getY(), 2.0f, r.getHeight());
}

void WaveformView::mouseDown(const juce::MouseEvent& e)
{
    if (onSeek && thumbnail.getTotalLength() > 0)
        onSeek(juce::jlimit(0.0, 1.0, (e.position.x - 8.0) / (getWidth() - 16.0)));
}

void WaveformView::mouseDrag(const juce::MouseEvent& e) { mouseDown(e); }

//==============================================================================
void MainComponent::ProcessedSource::prepareToPlay(int spb, double sr)
{
    transport.prepareToPlay(spb, sr);
    proc.setPlayConfigDetails(2, 2, sr, spb);
    proc.prepareToPlay(sr, spb);
    stereo.setSize(2, spb);
}

void MainComponent::ProcessedSource::getNextAudioBlock(const juce::AudioSourceChannelInfo& info)
{
    transport.getNextAudioBlock(info);
    auto& b = *info.buffer;
    if (b.getNumChannels() >= 2)
    {
        juce::AudioBuffer<float> view (b.getArrayOfWritePointers(), 2, info.startSample, info.numSamples);
        proc.processBlock(view, midi);
    }
    else if (b.getNumChannels() == 1)
    {
        if (stereo.getNumSamples() < info.numSamples) return;   // ne devrait pas arriver
        juce::AudioBuffer<float> view (stereo.getArrayOfWritePointers(), 2, 0, info.numSamples);
        view.copyFrom(0, 0, b, 0, info.startSample, info.numSamples);
        view.copyFrom(1, 0, b, 0, info.startSample, info.numSamples);
        proc.processBlock(view, midi);
        b.copyFrom(0, info.startSample, view, 0, 0, info.numSamples);
        b.addFrom(0, info.startSample, view, 1, 0, info.numSamples);
        b.applyGain(0, info.startSample, info.numSamples, 0.5f);
    }
}

//==============================================================================
MainComponent::MainComponent()
{
    setLookAndFeel(&lnf);
    ffm::registerFormats(formatManager);
    readAheadThread.startThread(juce::Thread::Priority::high);

    // ordre d'empilement : vinyle derriere l'analyseur translucide
    addAndMakeVisible(vinyl);
    vinyl.setAlpha(0.6f);
    vinyl.setInterceptsMouseClicks(false, false);
    addAndMakeVisible(spectrum);

    for (auto* c : std::initializer_list<juce::Component*> { &presetBar, &ab, &autoButton, &exportButton, &settingsButton,
                                                              &openButton, &playButton, &stopButton, &loopButton,
                                                              &fileLabel, &timeLabel, &statusLabel, &waveform, &meters, &modules })
        addAndMakeVisible(c);

    autoButton.getProperties().set("accent", true);
    exportButton.getProperties().set("accent", true);
    autoButton.setTooltip("Analyse le morceau (sonie, spectre, dynamique, stereo) et regle automatiquement "
                          "EQ, compression, niveau, limiteur et largeur - sans reglage extreme.");
    exportButton.setTooltip("Exporter le morceau traite : WAV 16 bits, WAV 24 bits ou MP3 320 kb/s");
    settingsButton.setTooltip("Carte son / sortie audio");
    openButton.setTooltip("Ouvrir un fichier MP3, WAV ou FLAC (raccourci : O)");
    playButton.setTooltip("Lecture / pause (barre d'espace)");
    loopButton.setTooltip("Lecture en boucle");

    fileLabel.setFont(uiFont(15.0f, true));
    fileLabel.setText("Aucun fichier charge", juce::dontSendNotification);
    timeLabel.setFont(monoFont(15.0f));
    timeLabel.setJustificationType(juce::Justification::centredRight);
    timeLabel.setColour(juce::Label::textColourId, colours::green);
    statusLabel.setFont(uiFont(12.0f));
    statusLabel.setColour(juce::Label::textColourId, colours::textDim);

    openButton.onClick = [this] { openFileChooser(); };
    playButton.onClick = [this] { togglePlay(); };
    stopButton.onClick = [this] { stop(); };
    loopButton.onClick = [this] { if (readerSource) readerSource->setLooping(loopButton.getToggleState()); };
    autoButton.onClick = [this] { runAutoProcessing(); };
    exportButton.onClick = [this] { exportProcessed(); };
    settingsButton.onClick = [this] { showAudioSettings(); };
    waveform.onSeek = [this] (double p)
    {
        if (transport.getLengthInSeconds() > 0) transport.setPosition(p * transport.getLengthInSeconds());
    };
    presetBar.onPresetLoaded = [this] (const juce::String& n) { statusLabel.setText("Preset charge : " + n, juce::dontSendNotification); };
    proc.onPresetChanged = [this] { presetBar.refresh(); };

    // audio
    const auto err = deviceManager.initialiseWithDefaultDevices(0, 2);
    if (err.isNotEmpty()) statusLabel.setText("Audio : " + err, juce::dontSendNotification);
    player.setSource(&processed);
    deviceManager.addAudioCallback(&player);

    setWantsKeyboardFocus(true);
    updateTransportButtons();
    setSize(1440, 900);
    lastTime = juce::Time::getMillisecondCounterHiRes();
    startTimerHz(30);
}

MainComponent::~MainComponent()
{
    stopTimer();
    proc.onPresetChanged = nullptr;
    deviceManager.removeAudioCallback(&player);
    player.setSource(nullptr);
    transport.setSource(nullptr);
    readerSource.reset();
    readAheadThread.stopThread(2000);
    setLookAndFeel(nullptr);
}

//==============================================================================
void MainComponent::paint(juce::Graphics& g)
{
    g.fillAll(colours::background);
    // degrade discret en haut
    g.setGradientFill(juce::ColourGradient(colours::green.withAlpha(0.06f), 0, 0, juce::Colours::transparentBlack, 0, 140, false));
    g.fillRect(0, 0, getWidth(), 140);
    drawLogo(g, juce::Rectangle<float>(20, 12, 270, 46));
    g.setColour(colours::outline);
    g.drawHorizontalLine(68, 12.0f, (float) getWidth() - 12.0f);
}

void MainComponent::resized()
{
    auto r = getLocalBounds().reduced(12, 0);

    // barre du haut
    auto top = r.removeFromTop(68).reduced(0, 14);
    top.removeFromLeft(290);
    settingsButton.setBounds(top.removeFromRight(70));
    top.removeFromRight(8);
    exportButton.setBounds(top.removeFromRight(110));
    top.removeFromRight(8);
    ab.setBounds(top.removeFromRight(340));
    top.removeFromRight(12);
    autoButton.setBounds(top.removeFromRight(150));
    top.removeFromRight(12);
    presetBar.setBounds(top);
    r.removeFromTop(10);

    // lecteur
    auto transportRow = r.removeFromTop(34);
    openButton.setBounds(transportRow.removeFromLeft(90));
    transportRow.removeFromLeft(6);
    playButton.setBounds(transportRow.removeFromLeft(100));
    transportRow.removeFromLeft(6);
    stopButton.setBounds(transportRow.removeFromLeft(70));
    transportRow.removeFromLeft(6);
    loopButton.setBounds(transportRow.removeFromLeft(96).reduced(0, 5));
    transportRow.removeFromLeft(12);
    timeLabel.setBounds(transportRow.removeFromRight(160));
    statusLabel.setBounds(transportRow.removeFromRight(juce::jmin(520, transportRow.getWidth() / 2)));
    fileLabel.setBounds(transportRow);
    r.removeFromTop(6);
    waveform.setBounds(r.removeFromTop(86));
    r.removeFromTop(10);

    auto bottom = r.removeFromBottom(juce::jmax(300, r.getHeight() * 52 / 100)).withTrimmedBottom(12);
    modules.setBounds(bottom);
    r.removeFromBottom(10);
    meters.setBounds(r.removeFromRight(330));
    r.removeFromRight(10);
    spectrum.setBounds(r);
    const int d = juce::roundToInt(r.getHeight() * 1.0f);
    vinyl.setBounds(juce::Rectangle<int>(d, d).withCentre({ r.getRight() - r.getWidth() / 4, r.getCentreY() }));
}

bool MainComponent::keyPressed(const juce::KeyPress& k)
{
    if (k == juce::KeyPress::spaceKey) { togglePlay(); return true; }
    const auto c = juce::CharacterFunctions::toLowerCase(k.getTextCharacter());
    if (c == 'a') { proc.setListenOriginal(true); ab.sync(); return true; }
    if (c == 'b') { proc.setListenOriginal(false); ab.sync(); return true; }
    if (c == 'o') { openFileChooser(); return true; }
    return false;
}

bool MainComponent::isInterestedInFileDrag(const juce::StringArray& files)
{
    for (const auto& f : files)
        if (juce::File(f).hasFileExtension("mp3;wav;flac;aif;aiff;ogg;m4a;wma")) return true;
    return false;
}

void MainComponent::filesDropped(const juce::StringArray& files, int, int)
{
    for (const auto& f : files)
        if (loadFile(juce::File(f))) return;
}

//==============================================================================
bool MainComponent::loadFile(const juce::File& f)
{
    auto* reader = formatManager.createReaderFor(f);
    if (reader == nullptr)
    {
        juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::WarningIcon, "FADER FM",
            "Impossible d'ouvrir ce fichier :\n" + f.getFullPathName() + "\n\nFormats acceptes : MP3, WAV, FLAC, AIFF, OGG.");
        return false;
    }
    stop();
    transport.setSource(nullptr);
    fileSampleRate = reader->sampleRate;
    readerSource = std::make_unique<juce::AudioFormatReaderSource>(reader, true);
    readerSource->setLooping(loopButton.getToggleState());
    transport.setSource(readerSource.get(), 65536, &readAheadThread, fileSampleRate, 2);
    currentFile = f;
    waveform.setFile(f);
    proc.resetIntegratedLoudness();

    fileLabel.setText(f.getFileName(), juce::dontSendNotification);
    statusLabel.setText(juce::String(fileSampleRate / 1000.0, 1) + " kHz  -  " + juce::String((int) reader->numChannels)
                        + (reader->numChannels > 1 ? " canaux" : " canal") + "  -  " + reader->getFormatName(),
                        juce::dontSendNotification);
    updateTransportButtons();
    return true;
}

void MainComponent::openFileChooser()
{
    chooser = std::make_unique<juce::FileChooser>("Ouvrir un morceau", juce::File::getSpecialLocation(juce::File::userMusicDirectory),
                                                  "*.mp3;*.wav;*.flac;*.aif;*.aiff;*.ogg");
    chooser->launchAsync(juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles,
                         [this] (const juce::FileChooser& fc)
                         {
                             const auto f = fc.getResult();
                             if (f.existsAsFile()) loadFile(f);
                         });
}

void MainComponent::togglePlay()
{
    if (readerSource == nullptr) { openFileChooser(); return; }
    if (transport.isPlaying()) transport.stop();
    else
    {
        if (transport.hasStreamFinished()) transport.setPosition(0);
        transport.start();
    }
    updateTransportButtons();
}

void MainComponent::stop()
{
    transport.stop();
    transport.setPosition(0);
    updateTransportButtons();
}

void MainComponent::updateTransportButtons()
{
    const bool has = readerSource != nullptr;
    playButton.setButtonText(transport.isPlaying() ? "PAUSE" : "LECTURE");
    playButton.setToggleState(transport.isPlaying(), juce::dontSendNotification);
    stopButton.setEnabled(has);
    exportButton.setEnabled(has);
    autoButton.setEnabled(has);
}

juce::String MainComponent::timeString(double s) const
{
    const int t = (int) s;
    return juce::String::formatted("%02d:%02d", t / 60, t % 60);
}

void MainComponent::showAudioSettings()
{
    auto* sel = new juce::AudioDeviceSelectorComponent(deviceManager, 0, 0, 2, 2, false, false, true, false);
    sel->setSize(520, 380);
    juce::DialogWindow::LaunchOptions o;
    o.content.setOwned(sel);
    o.dialogTitle = "Sortie audio";
    o.dialogBackgroundColour = colours::panel;
    o.useNativeTitleBar = true;
    o.resizable = false;
    o.launchAsync();
}

void MainComponent::timerCallback()
{
    const double now = juce::Time::getMillisecondCounterHiRes();
    const double dt = (now - lastTime) * 0.001;
    lastTime = now;

    const bool isPlaying = transport.isPlaying();
    if (isPlaying != playing) { playing = isPlaying; updateTransportButtons(); }
    vinyl.setSpinning(isPlaying);
    vinyl.advance(dt);
    spectrum.update();
    meters.update();

    const double len = transport.getLengthInSeconds();
    const double pos = transport.getCurrentPosition();
    waveform.setPosition(pos, len);
    timeLabel.setText(timeString(pos) + " / " + timeString(len), juce::dontSendNotification);
}

//==============================================================================
// AUTO PROCESSING (analyse en tache de fond)
namespace
{
class AutoJob : public juce::ThreadWithProgressWindow
{
public:
    AutoJob(juce::File f, std::function<void(const faderfm::AutoResult&)> done)
        : ThreadWithProgressWindow("AUTO PROCESSING", true, true, 10000, "Annuler"),
          file(std::move(f)), onDone(std::move(done)) {}

    void run() override
    {
        setStatusMessage("Lecture du morceau...");
        juce::AudioBuffer<float> buf;
        double sr = 44100;
        if (! ffm::loadWholeFile(file, buf, sr, error)) return;
        setStatusMessage("Analyse : sonie, spectre, dynamique, stereo - calibration du niveau...");
        result = faderfm::autoProcess(buf.getReadPointer(0), buf.getReadPointer(1), (size_t) buf.getNumSamples(), sr, -11.0f,
                                      [this] (float p) { setProgress(p); return ! threadShouldExit(); });
        ok = ! threadShouldExit();
    }

    void threadComplete(bool cancelled) override
    {
        if (! cancelled && ok) onDone(result);
        else if (error.isNotEmpty())
            juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::WarningIcon, "AUTO PROCESSING", error);
        delete this;
    }

private:
    juce::File file;
    std::function<void(const faderfm::AutoResult&)> onDone;
    faderfm::AutoResult result;
    juce::String error;
    bool ok = false;
};

class ExportJob : public juce::ThreadWithProgressWindow
{
public:
    ExportJob(juce::File in, juce::File out, ffm::ExportFormat fmt, faderfm::ParamValues v)
        : ThreadWithProgressWindow("Export en cours", true, true, 10000, "Annuler"),
          input(std::move(in)), output(std::move(out)), format(fmt), values(v) {}

    void run() override
    {
        setStatusMessage("Traitement et ecriture de " + output.getFileName() + "...");
        result = ffm::renderFile(input, output, format, values, [this] (double p) { setProgress(p); return ! threadShouldExit(); });
    }

    void threadComplete(bool) override
    {
        if (result.ok)
            juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::InfoIcon, "Export termine",
                output.getFullPathName() + "\n\n"
                + "Sonie integree : " + juce::String(result.out.integratedLufs, 1) + " LUFS\n"
                + "True Peak max : " + juce::String(result.out.truePeakMaxDb, 2) + " dBTP\n"
                + "LRA : " + juce::String(result.out.lra, 1) + " LU\n"
                + "Duree du traitement : " + juce::String(result.seconds, 1) + " s");
        else
            juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::WarningIcon, "Export", result.error);
        delete this;
    }

private:
    juce::File input, output;
    ffm::ExportFormat format;
    faderfm::ParamValues values;
    ffm::RenderResult result;
};
}

void MainComponent::runAutoProcessing()
{
    if (! currentFile.existsAsFile()) return;
    auto* job = new AutoJob(currentFile, [this] (const faderfm::AutoResult& r)
    {
        proc.applyValues(r.values);
        proc.currentPresetName = "AUTO";
        presetBar.refresh();
        statusLabel.setText("AUTO PROCESSING applique - " + juce::String(r.expectedLufs, 1) + " LUFS attendus",
                            juce::dontSendNotification);
        juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::InfoIcon, "AUTO PROCESSING - reglages appliques",
            juce::String(r.report) + "\nVous pouvez ajuster chaque module, puis enregistrer le resultat comme preset.");
    });
    job->launchThread();
}

void MainComponent::exportProcessed()
{
    if (! currentFile.existsAsFile()) return;
    juce::PopupMenu m;
    m.addSectionHeader("FORMAT D'EXPORT");
    m.addItem(1, "WAV 24 bits (studio, recommande)");
    m.addItem(2, "WAV 16 bits (CD, dither TPDF)");
    m.addItem(3, "MP3 320 kb/s", findLameExecutable().existsAsFile(), false);
    if (! findLameExecutable().existsAsFile())
        m.addItem(4, "(MP3 : placez lame.exe a cote de FADER FM)", false, false);
    m.showMenuAsync(juce::PopupMenu::Options().withTargetComponent(&exportButton), [this] (int choice)
    {
        if (choice < 1 || choice > 3) return;
        const auto fmt = choice == 1 ? ExportFormat::Wav24 : choice == 2 ? ExportFormat::Wav16 : ExportFormat::Mp3_320;
        const juce::String ext = fmt == ExportFormat::Mp3_320 ? ".mp3" : ".wav";
        const auto suggested = currentFile.getSiblingFile(currentFile.getFileNameWithoutExtension() + " (FADER FM "
                                                          + proc.currentPresetName + ")" + ext);
        chooser = std::make_unique<juce::FileChooser>("Exporter le morceau traite", suggested, "*" + ext);
        chooser->launchAsync(juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::warnAboutOverwriting,
                             [this, fmt, ext] (const juce::FileChooser& fc)
                             {
                                 auto out = fc.getResult();
                                 if (out == juce::File()) return;
                                 if (! out.hasFileExtension(ext)) out = out.withFileExtension(ext);
                                 if (out == currentFile)
                                 {
                                     juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::WarningIcon, "Export",
                                         "Choisissez un autre nom : le fichier original ne doit pas etre ecrase.");
                                     return;
                                 }
                                 (new ExportJob(currentFile, out, fmt, proc.currentValues()))->launchThread();
                             });
    });
}

//==============================================================================
void MainComponent::primeForScreenshot(double seconds)
{
    deviceManager.removeAudioCallback(&player);
    if (! currentFile.existsAsFile()) return;
    std::unique_ptr<juce::AudioFormatReader> reader (formatManager.createReaderFor(currentFile));
    if (reader == nullptr) return;
    const int block = 512;
    proc.setPlayConfigDetails(2, 2, reader->sampleRate, block);
    proc.prepareToPlay(reader->sampleRate, block);
    juce::AudioBuffer<float> buf (2, block);
    juce::MidiBuffer midi;
    const auto start = (juce::int64) (reader->lengthInSamples * 0.3);
    const auto total = (juce::int64) (seconds * reader->sampleRate);
    for (juce::int64 p = 0; p < total; p += block)
    {
        reader->read(&buf, 0, block, start + p, true, true);
        proc.processBlock(buf, midi);
        if ((p / block) % 8 == 0) spectrum.update();
    }
    for (int i = 0; i < 20; ++i) { spectrum.update(); meters.update(); }
    transport.setPosition(start / reader->sampleRate + seconds);
    vinyl.setSpinning(true);
    vinyl.advance(1.3);
    waveform.setPosition(transport.getCurrentPosition(), transport.getLengthInSeconds());
    timeLabel.setText(timeString(transport.getCurrentPosition()) + " / " + timeString(transport.getLengthInSeconds()), juce::dontSendNotification);
}
