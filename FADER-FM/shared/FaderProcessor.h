// FADER FM - processeur JUCE partage par l'application autonome et le plugin VST3.
// Enveloppe le moteur faderfm::FaderEngine : parametres automatisables, comparaison A/B
// (avec egalisation de sonie optionnelle), mesures, analyseur de spectre, etat/presets.
#pragma once

#include <JuceHeader.h>

#include "faderfm/FaderEngine.h"
#include "faderfm/Meters.h"
#include "faderfm/Params.h"

class FaderProcessor : public juce::AudioProcessor
{
public:
    FaderProcessor();
    ~FaderProcessor() override = default;

    //==============================================================================
    void prepareToPlay(double sampleRate, int samplesPerBlock) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported(const BusesLayout& layouts) const override;
    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    using AudioProcessor::processBlock;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return "FADER FM"; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0.05; }

    int getNumPrograms() override;
    int getCurrentProgram() override { return currentProgram; }
    void setCurrentProgram(int index) override;
    const juce::String getProgramName(int index) override;
    void changeProgramName(int, const juce::String&) override {}

    void getStateInformation(juce::MemoryBlock& destData) override;
    void setStateInformation(const void* data, int sizeInBytes) override;

    //==============================================================================
    juce::AudioProcessorValueTreeState& state() { return apvts; }
    faderfm::ParamValues currentValues() const;
    void applyValues(const faderfm::ParamValues& v);       // notifie l'hote et l'interface
    juce::RangedAudioParameter* param(int index) const { return params[(size_t) index]; }

    // A/B : true = ecoute de l'original (non traite, aligne en temps)
    void setListenOriginal(bool shouldListenOriginal) { listenOriginal.store(shouldListenOriginal); }
    bool isListeningOriginal() const { return listenOriginal.load(); }
    void setLoudnessMatch(bool b) { loudnessMatch.store(b); }
    bool isLoudnessMatch() const { return loudnessMatch.load(); }

    // Mesures (lues par l'interface)
    faderfm::MeterReadings outputReadings() const;
    faderfm::EngineTelemetry telemetry() const { return engine.telemetry(); }
    float matchGainDb() const { return matchGain.load(); }
    void resetIntegratedLoudness() { resetMeterRequest.store(true); }

    // Analyseur : echantillons mono de sortie
    juce::AbstractFifo& spectrumFifo() { return fifo; }
    const float* spectrumBuffer() const { return fifoData.data(); }
    double currentSampleRate() const { return sampleRateHz.load(); }

    juce::String currentPresetName { "RADIO FM" };
    std::function<void()> onPresetChanged;    // appele sur le fil message

private:
    static juce::AudioProcessorValueTreeState::ParameterLayout createLayout();

    juce::AudioProcessorValueTreeState apvts;
    std::array<juce::RangedAudioParameter*, faderfm::P_NUM_PARAMS> params {};
    std::array<std::atomic<float>*, faderfm::P_NUM_PARAMS> raw {};

    faderfm::FaderEngine engine;
    juce::AudioBuffer<float> dryBuffer, monoBuffer;
    std::vector<float> dryDelay[2]; int dryPos = 0;

    std::atomic<bool> listenOriginal { false }, loudnessMatch { false }, resetMeterRequest { false };
    float abMix = 1.0f;          // 1 = traite, 0 = original
    float matchLin = 1.0f;
    std::atomic<float> matchGain { 0.0f };
    faderfm::LoudnessMeter outMeter, dryMeter, wetMeter;

    mutable juce::SpinLock readingsLock;
    faderfm::MeterReadings readings;

    juce::AbstractFifo fifo { 16384 };
    std::vector<float> fifoData = std::vector<float>(16384, 0.0f);

    std::atomic<double> sampleRateHz { 44100.0 };
    int currentProgram = 0;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(FaderProcessor)
};
