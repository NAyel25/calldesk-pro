// FADER FM - composants graphiques : boutons rotatifs, VU-metres, afficheur de sonie,
// reduction de gain, analyseur de spectre (avec courbe d'EQ), vinyle anime.
#pragma once

#include <JuceHeader.h>

#include "FaderLookAndFeel.h"
#include "FaderProcessor.h"

namespace ffm
{

// Bouton rotatif relie a un parametre (nom + valeur).
class Knob : public juce::Component
{
public:
    Knob(FaderProcessor& p, int paramIndex, const juce::String& label = {});
    void resized() override;
    void paint(juce::Graphics&) override;
    juce::Slider slider;

private:
    juce::String name;
    std::unique_ptr<juce::AudioProcessorValueTreeState::SliderAttachment> attachment;
};

// Interrupteur ON/OFF relie a un parametre.
class OnOff : public juce::ToggleButton
{
public:
    OnOff(FaderProcessor& p, int paramIndex, const juce::String& label);

private:
    std::unique_ptr<juce::AudioProcessorValueTreeState::ButtonAttachment> attachment;
};

// Cadre de groupe avec titre.
class Group : public juce::Component
{
public:
    explicit Group(juce::String t) : title(std::move(t)) { setInterceptsMouseClicks(false, true); }
    void paint(juce::Graphics&) override;
    juce::Rectangle<int> content() const { return getLocalBounds().reduced(8).withTrimmedTop(18); }

private:
    juce::String title;
};

// VU-metre stereo vertical (crete + RMS + maintien de crete), echelle -48..0 dB.
class StereoMeter : public juce::Component
{
public:
    void setLevels(float rmsL, float rmsR, float peakL, float peakR);
    void paint(juce::Graphics&) override;

private:
    float rms[2] { -100, -100 }, peak[2] { -100, -100 }, hold[2] { -100, -100 };
    int holdTicks[2] { 0, 0 };
};

// Afficheur LUFS (M / S / I), LRA, RMS, True Peak, correlation.
class LoudnessDisplay : public juce::Component
{
public:
    LoudnessDisplay();
    void setReadings(const faderfm::MeterReadings& r) { m = r; repaint(); }
    void paint(juce::Graphics&) override;
    void resized() override;
    std::function<void()> onReset;

private:
    faderfm::MeterReadings m;
    juce::TextButton resetButton { "RAZ" };
};

// Barres de reduction de gain : 4 bandes, AGC, clipper, limiteur.
class GainReductionView : public juce::Component
{
public:
    void setTelemetry(const faderfm::EngineTelemetry& t) { tel = t; repaint(); }
    void paint(juce::Graphics&) override;

private:
    faderfm::EngineTelemetry tel;
};

// Vinyle anime (arriere-plan : a placer DERRIERE l'analyseur, qui est translucide).
class VinylView : public juce::Component
{
public:
    void setSpinning(bool s) { spinning = s; }
    void advance(double seconds);
    void paint(juce::Graphics&) override;

private:
    bool spinning = false;
    float angle = 0, speed = 0;
};

// Analyseur de spectre temps reel (FFT 4096, echelle log) + courbe d'egalisation.
class SpectrumView : public juce::Component
{
public:
    explicit SpectrumView(FaderProcessor& p);
    void update();                      // a appeler ~30 fois/s (fil message)
    void paint(juce::Graphics&) override;
    void resized() override;

private:
    static constexpr int kOrder = 12, kSize = 1 << kOrder;
    float xForFreq(float f) const;
    float yForDb(float db) const;

    FaderProcessor& proc;
    juce::dsp::FFT fft { kOrder };
    juce::dsp::WindowingFunction<float> window { (size_t) kSize, juce::dsp::WindowingFunction<float>::hann };
    std::vector<float> ring = std::vector<float>(kSize, 0.0f);
    int ringPos = 0;
    std::vector<float> fftData = std::vector<float>(2 * kSize, 0.0f);
    std::vector<float> smooth, peaks;   // par colonne de pixel
    juce::Path eqCurve;
};

} // namespace ffm
