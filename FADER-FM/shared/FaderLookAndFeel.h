// FADER FM - charte graphique : noir profond, vert fluorescent, gris anthracite, blanc.
#pragma once

#include <JuceHeader.h>

namespace ffm
{
namespace colours
{
    const juce::Colour background   { 0xff050607 };   // noir profond
    const juce::Colour panel        { 0xff15181b };   // anthracite fonce
    const juce::Colour panelLight   { 0xff22262b };   // anthracite
    const juce::Colour outline      { 0xff2e343a };
    const juce::Colour green        { 0xff39ff14 };   // vert fluorescent
    const juce::Colour greenDim     { 0xff1c7a0c };
    const juce::Colour amber        { 0xffffc21a };
    const juce::Colour red          { 0xffff3b3b };
    const juce::Colour text         { 0xfff2f4f5 };   // blanc
    const juce::Colour textDim      { 0xff8b939b };
}

juce::Font uiFont(float height, bool bold = false);
juce::Font monoFont(float height, bool bold = true);

class FaderLookAndFeel : public juce::LookAndFeel_V4
{
public:
    FaderLookAndFeel();

    void drawRotarySlider(juce::Graphics&, int x, int y, int w, int h, float pos,
                          float startAngle, float endAngle, juce::Slider&) override;
    void drawToggleButton(juce::Graphics&, juce::ToggleButton&, bool highlighted, bool down) override;
    void drawButtonBackground(juce::Graphics&, juce::Button&, const juce::Colour&, bool highlighted, bool down) override;
    void drawButtonText(juce::Graphics&, juce::TextButton&, bool highlighted, bool down) override;
    void drawComboBox(juce::Graphics&, int w, int h, bool down, int bx, int by, int bw, int bh, juce::ComboBox&) override;
    juce::Font getComboBoxFont(juce::ComboBox&) override { return uiFont(14.0f, true); }
    juce::Font getPopupMenuFont() override { return uiFont(14.0f); }
    juce::Font getTextButtonFont(juce::TextButton&, int h) override { return uiFont(juce::jmin(14.0f, h * 0.5f), true); }
    juce::Font getLabelFont(juce::Label&) override { return uiFont(13.0f); }
    void drawLinearSlider(juce::Graphics&, int x, int y, int w, int h, float pos, float minPos, float maxPos,
                          juce::Slider::SliderStyle, juce::Slider&) override;
    void drawProgressBar(juce::Graphics&, juce::ProgressBar&, int w, int h, double progress, const juce::String&) override;
};

} // namespace ffm
