#include "FaderLookAndFeel.h"

namespace ffm
{

juce::Font uiFont(float height, bool bold)
{
    return juce::Font(juce::FontOptions(height, bold ? juce::Font::bold : juce::Font::plain));
}

juce::Font monoFont(float height, bool bold)
{
    return juce::Font(juce::FontOptions(juce::Font::getDefaultMonospacedFontName(), height,
                                        bold ? juce::Font::bold : juce::Font::plain));
}

FaderLookAndFeel::FaderLookAndFeel()
{
    using namespace colours;
    setColour(juce::ResizableWindow::backgroundColourId, background);
    setColour(juce::DocumentWindow::backgroundColourId, background);
    setColour(juce::Label::textColourId, text);
    setColour(juce::Slider::textBoxTextColourId, text);
    setColour(juce::Slider::textBoxOutlineColourId, juce::Colours::transparentBlack);
    setColour(juce::Slider::textBoxBackgroundColourId, juce::Colours::transparentBlack);
    setColour(juce::Slider::rotarySliderFillColourId, green);
    setColour(juce::Slider::thumbColourId, green);
    setColour(juce::TextButton::buttonColourId, panelLight);
    setColour(juce::TextButton::buttonOnColourId, green);
    setColour(juce::TextButton::textColourOffId, text);
    setColour(juce::TextButton::textColourOnId, background);
    setColour(juce::ComboBox::backgroundColourId, panelLight);
    setColour(juce::ComboBox::textColourId, text);
    setColour(juce::ComboBox::outlineColourId, outline);
    setColour(juce::ComboBox::arrowColourId, green);
    setColour(juce::PopupMenu::backgroundColourId, panel);
    setColour(juce::PopupMenu::textColourId, text);
    setColour(juce::PopupMenu::highlightedBackgroundColourId, greenDim);
    setColour(juce::PopupMenu::highlightedTextColourId, text);
    setColour(juce::AlertWindow::backgroundColourId, panel);
    setColour(juce::AlertWindow::textColourId, text);
    setColour(juce::AlertWindow::outlineColourId, green);
    setColour(juce::TextEditor::backgroundColourId, panelLight);
    setColour(juce::TextEditor::textColourId, text);
    setColour(juce::TextEditor::outlineColourId, outline);
    setColour(juce::TextEditor::focusedOutlineColourId, green);
    setColour(juce::CaretComponent::caretColourId, green);
    setColour(juce::ScrollBar::thumbColourId, outline);
    setColour(juce::ProgressBar::foregroundColourId, green);
    setColour(juce::ProgressBar::backgroundColourId, panelLight);
    setColour(juce::TooltipWindow::backgroundColourId, panel);
    setColour(juce::TooltipWindow::textColourId, text);
    setColour(juce::TooltipWindow::outlineColourId, green);
    setColour(juce::ListBox::backgroundColourId, panel);
    setColour(juce::FileChooserDialogBox::titleTextColourId, text);
}

void FaderLookAndFeel::drawRotarySlider(juce::Graphics& g, int x, int y, int w, int h, float pos,
                                        float startAngle, float endAngle, juce::Slider& s)
{
    using namespace colours;
    const auto bounds = juce::Rectangle<int>(x, y, w, h).toFloat().reduced(4.0f);
    const float radius = juce::jmin(bounds.getWidth(), bounds.getHeight()) * 0.5f;
    const auto c = bounds.getCentre();
    const float angle = startAngle + pos * (endAngle - startAngle);
    const float track = juce::jmax(2.5f, radius * 0.12f);
    const bool enabled = s.isEnabled();
    const auto accent = enabled ? green : textDim;

    // piste
    juce::Path bg;
    bg.addCentredArc(c.x, c.y, radius - track, radius - track, 0, startAngle, endAngle, true);
    g.setColour(outline);
    g.strokePath(bg, juce::PathStrokeType(track, juce::PathStrokeType::curved, juce::PathStrokeType::rounded));

    // arc de valeur (depuis le centre pour les reglages bipolaires)
    const bool bipolar = s.getMinimum() < 0 && s.getMaximum() > 0;
    const float from = bipolar ? startAngle + (float) s.valueToProportionOfLength(0.0) * (endAngle - startAngle) : startAngle;
    juce::Path arc;
    arc.addCentredArc(c.x, c.y, radius - track, radius - track, 0, juce::jmin(from, angle), juce::jmax(from, angle), true);
    g.setColour(accent.withAlpha(0.25f));
    g.strokePath(arc, juce::PathStrokeType(track * 2.6f, juce::PathStrokeType::curved, juce::PathStrokeType::rounded));
    g.setColour(accent);
    g.strokePath(arc, juce::PathStrokeType(track, juce::PathStrokeType::curved, juce::PathStrokeType::rounded));

    // corps du bouton
    const float kr = radius - track * 2.4f;
    juce::ColourGradient grad (juce::Colour(0xff2c3136), c.x - kr * 0.5f, c.y - kr * 0.7f,
                               juce::Colour(0xff0c0e10), c.x + kr * 0.5f, c.y + kr, true);
    g.setGradientFill(grad);
    g.fillEllipse(c.x - kr, c.y - kr, kr * 2, kr * 2);
    g.setColour(juce::Colours::black.withAlpha(0.6f));
    g.drawEllipse(c.x - kr, c.y - kr, kr * 2, kr * 2, 1.0f);

    // index
    juce::Path p;
    p.addRoundedRectangle(-1.5f, -kr + 3.0f, 3.0f, kr * 0.45f, 1.5f);
    g.setColour(enabled ? text : textDim);
    g.fillPath(p, juce::AffineTransform::rotation(angle).translated(c.x, c.y));
}

void FaderLookAndFeel::drawLinearSlider(juce::Graphics& g, int x, int y, int w, int h, float pos, float, float,
                                        juce::Slider::SliderStyle style, juce::Slider& s)
{
    using namespace colours;
    if (style != juce::Slider::LinearHorizontal)
    {
        LookAndFeel_V4::drawLinearSlider(g, x, y, w, h, pos, 0, 0, style, s);
        return;
    }
    const auto r = juce::Rectangle<float>((float) x, y + h * 0.5f - 2.0f, (float) w, 4.0f);
    g.setColour(outline);
    g.fillRoundedRectangle(r, 2.0f);
    g.setColour(green);
    g.fillRoundedRectangle(r.withRight(pos), 2.0f);
    g.setColour(text);
    g.fillEllipse(pos - 6.0f, y + h * 0.5f - 6.0f, 12.0f, 12.0f);
}

void FaderLookAndFeel::drawToggleButton(juce::Graphics& g, juce::ToggleButton& b, bool highlighted, bool)
{
    using namespace colours;
    const auto r = b.getLocalBounds().toFloat().reduced(1.0f);
    const bool on = b.getToggleState();
    g.setColour(on ? green.withAlpha(0.14f) : panelLight);
    g.fillRoundedRectangle(r, r.getHeight() * 0.5f);
    g.setColour(on ? green : (highlighted ? textDim : outline));
    g.drawRoundedRectangle(r, r.getHeight() * 0.5f, 1.2f);

    // LED
    const float d = r.getHeight() * 0.42f;
    const auto led = juce::Rectangle<float>(r.getX() + r.getHeight() * 0.32f, r.getCentreY() - d * 0.5f, d, d);
    if (on)
    {
        g.setColour(green.withAlpha(0.35f));
        g.fillEllipse(led.expanded(3.0f));
    }
    g.setColour(on ? green : juce::Colour(0xff3a4046));
    g.fillEllipse(led);

    g.setColour(on ? text : textDim);
    g.setFont(uiFont(juce::jmin(13.0f, r.getHeight() * 0.55f), true));
    g.drawText(b.getButtonText(), r.withTrimmedLeft(led.getRight() - r.getX() + 4.0f).withTrimmedRight(6.0f),
               juce::Justification::centredLeft, true);
}

void FaderLookAndFeel::drawButtonBackground(juce::Graphics& g, juce::Button& b, const juce::Colour&, bool highlighted, bool down)
{
    using namespace colours;
    const auto r = b.getLocalBounds().toFloat().reduced(1.0f);
    const bool on = b.getToggleState();
    const bool accent = b.getProperties()["accent"];
    juce::Colour fill = on ? green : (accent ? greenDim.withAlpha(0.55f) : panelLight);
    if (highlighted) fill = fill.brighter(0.12f);
    if (down) fill = fill.darker(0.2f);
    if (on || accent)
    {
        g.setColour(green.withAlpha(0.18f));
        g.fillRoundedRectangle(r.expanded(1.0f), 7.0f);
    }
    g.setColour(fill);
    g.fillRoundedRectangle(r, 6.0f);
    g.setColour(on || accent ? green : outline);
    g.drawRoundedRectangle(r, 6.0f, 1.2f);
}

void FaderLookAndFeel::drawButtonText(juce::Graphics& g, juce::TextButton& b, bool, bool)
{
    using namespace colours;
    g.setFont(getTextButtonFont(b, b.getHeight()));
    g.setColour(b.getToggleState() ? background : (b.isEnabled() ? text : textDim));
    g.drawFittedText(b.getButtonText(), b.getLocalBounds().reduced(6, 2), juce::Justification::centred, 2);
}

void FaderLookAndFeel::drawComboBox(juce::Graphics& g, int w, int h, bool, int, int, int, int, juce::ComboBox& box)
{
    using namespace colours;
    const auto r = juce::Rectangle<int>(0, 0, w, h).toFloat().reduced(1.0f);
    g.setColour(panelLight);
    g.fillRoundedRectangle(r, 6.0f);
    g.setColour(box.hasKeyboardFocus(true) ? green : outline);
    g.drawRoundedRectangle(r, 6.0f, 1.2f);
    juce::Path arrow;
    const float ax = (float) w - 18.0f, ay = h * 0.5f;
    arrow.addTriangle(ax - 5, ay - 3, ax + 5, ay - 3, ax, ay + 4);
    g.setColour(green);
    g.fillPath(arrow);
}

void FaderLookAndFeel::drawProgressBar(juce::Graphics& g, juce::ProgressBar&, int w, int h, double progress, const juce::String& txt)
{
    using namespace colours;
    const auto r = juce::Rectangle<int>(0, 0, w, h).toFloat();
    g.setColour(panelLight);
    g.fillRoundedRectangle(r, 4.0f);
    if (progress >= 0 && progress <= 1)
    {
        g.setColour(green);
        g.fillRoundedRectangle(r.withWidth((float) (w * progress)), 4.0f);
    }
    g.setColour(text);
    g.setFont(uiFont(13.0f, true));
    g.drawText(txt, r, juce::Justification::centred);
}

} // namespace ffm
