// FADER FM - editeur du plugin VST3 (et briques communes a l'application).
#pragma once

#include <JuceHeader.h>

#include "FaderLookAndFeel.h"
#include "FaderProcessor.h"
#include "Panels.h"
#include "Widgets.h"

namespace ffm
{
// Logo "FADER FM" (texte lumineux vert).
void drawLogo(juce::Graphics& g, juce::Rectangle<float> area, bool withSubtitle = true);

// Boutons A/B + egalisation de sonie.
class ABControls : public juce::Component
{
public:
    explicit ABControls(FaderProcessor& p);
    void resized() override;
    void sync();   // met a jour l'etat affiche

private:
    FaderProcessor& proc;
    juce::TextButton a { "A  ORIGINAL" }, b { "B  TRAITE" };
    juce::ToggleButton match { "SONIE EGALE" };
};
} // namespace ffm

class FaderEditor : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    explicit FaderEditor(FaderProcessor& p);
    ~FaderEditor() override;
    void paint(juce::Graphics&) override;
    void resized() override;

private:
    void timerCallback() override;

    FaderProcessor& proc;
    ffm::FaderLookAndFeel lnf;
    ffm::PresetBar presetBar;
    ffm::ABControls ab;
    ffm::VinylView vinyl;
    ffm::SpectrumView spectrum;
    ffm::MetersPanel meters;
    ffm::ProcessorPanel modules;
    juce::TooltipWindow tooltips { this, 600 };
    double lastTime = 0;
};
