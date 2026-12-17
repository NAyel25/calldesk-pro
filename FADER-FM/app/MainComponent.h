// FADER FM - fenetre principale de l'application autonome.
#pragma once

#include <JuceHeader.h>

#include "FaderEditor.h"
#include "FaderLookAndFeel.h"
#include "FaderProcessor.h"
#include "OfflineRenderer.h"
#include "Panels.h"
#include "Widgets.h"

// Forme d'onde du morceau (vue complete) avec tete de lecture, partie jouee en vert, clic = deplacement.
class WaveformView : public juce::Component, private juce::ChangeListener
{
public:
    WaveformView(juce::AudioFormatManager& fm, juce::AudioThumbnailCache& cache);
    ~WaveformView() override;
    void setFile(const juce::File& f);
    void setPosition(double seconds, double lengthSeconds);
    void paint(juce::Graphics&) override;
    void mouseDown(const juce::MouseEvent&) override;
    void mouseDrag(const juce::MouseEvent&) override;
    std::function<void(double)> onSeek;   // proportion 0..1
    juce::AudioThumbnail thumbnail;

private:
    void changeListenerCallback(juce::ChangeBroadcaster*) override { repaint(); }
    double pos = 0, length = 0;
    float pulse = 0;
};

class MainComponent : public juce::Component,
                      public juce::FileDragAndDropTarget,
                      private juce::Timer
{
public:
    MainComponent();
    ~MainComponent() override;

    void paint(juce::Graphics&) override;
    void resized() override;
    bool keyPressed(const juce::KeyPress&) override;

    bool isInterestedInFileDrag(const juce::StringArray& files) override;
    void filesDropped(const juce::StringArray& files, int, int) override;

    bool loadFile(const juce::File& f);
    // Mode capture d'ecran (verification visuelle) : traite quelques secondes hors ligne.
    void primeForScreenshot(double seconds);
    void showModulePage(int index) { modules.showPage(index); }

private:
    struct ProcessedSource : public juce::AudioSource
    {
        ProcessedSource(juce::AudioTransportSource& t, FaderProcessor& p) : transport(t), proc(p) {}
        void prepareToPlay(int spb, double sr) override;
        void releaseResources() override { transport.releaseResources(); }
        void getNextAudioBlock(const juce::AudioSourceChannelInfo&) override;
        juce::AudioTransportSource& transport;
        FaderProcessor& proc;
        juce::MidiBuffer midi;
        juce::AudioBuffer<float> stereo;
    };

    void timerCallback() override;
    void openFileChooser();
    void togglePlay();
    void stop();
    void runAutoProcessing();
    void exportProcessed();
    void showAudioSettings();
    void updateTransportButtons();
    juce::String timeString(double s) const;

    ffm::FaderLookAndFeel lnf;
    FaderProcessor proc;

    juce::AudioDeviceManager deviceManager;
    juce::AudioFormatManager formatManager;
    juce::TimeSliceThread readAheadThread { "FADER FM lecture" };
    std::unique_ptr<juce::AudioFormatReaderSource> readerSource;
    juce::AudioTransportSource transport;
    ProcessedSource processed { transport, proc };
    juce::AudioSourcePlayer player;
    juce::AudioThumbnailCache thumbCache { 4 };

    juce::File currentFile;
    double fileSampleRate = 44100;

    // interface
    ffm::PresetBar presetBar { proc };
    ffm::ABControls ab { proc };
    juce::TextButton autoButton { "AUTO PROCESSING" }, exportButton { "EXPORTER" }, settingsButton { "AUDIO" };
    juce::TextButton openButton { "OUVRIR" }, playButton { "LECTURE" }, stopButton { "STOP" };
    juce::ToggleButton loopButton { "BOUCLE" };
    juce::Label fileLabel, timeLabel, statusLabel;
    WaveformView waveform { formatManager, thumbCache };
    ffm::VinylView vinyl;
    ffm::SpectrumView spectrum { proc };
    ffm::MetersPanel meters { proc };
    ffm::ProcessorPanel modules { proc };
    juce::TooltipWindow tooltips { this, 600 };

    std::unique_ptr<juce::FileChooser> chooser;
    double lastTime = 0;
    bool playing = false;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(MainComponent)
};
