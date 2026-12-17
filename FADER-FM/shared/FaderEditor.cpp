#include "FaderEditor.h"

namespace ffm
{

void drawLogo(juce::Graphics& g, juce::Rectangle<float> area, bool withSubtitle)
{
    const float h = area.getHeight();
    auto title = withSubtitle ? area.removeFromTop(h * 0.66f) : area;
    juce::GlyphArrangement ga;
    const auto font = uiFont(title.getHeight() * 0.9f, true).withExtraKerningFactor(0.06f);
    ga.addLineOfText(font, "FADER", title.getX(), title.getBottom() - title.getHeight() * 0.2f);
    const float faderW = ga.getBoundingBox(0, -1, true).getWidth();

    // halo
    for (int i = 3; i >= 1; --i)
    {
        g.setColour(colours::green.withAlpha(0.06f * (float) i));
        g.setFont(font);
        g.drawText("FADER FM", title.translated(0, 0).expanded((float) i, 0), juce::Justification::centredLeft);
    }
    g.setFont(font);
    g.setColour(colours::text);
    g.drawText("FADER", title, juce::Justification::centredLeft);
    g.setColour(colours::green);
    g.drawText("FM", title.withTrimmedLeft(faderW + font.getHeight() * 0.25f), juce::Justification::centredLeft);

    if (withSubtitle)
    {
        g.setColour(colours::textDim);
        g.setFont(uiFont(area.getHeight() * 0.62f, true).withExtraKerningFactor(0.18f));
        g.drawText("RADIO AUDIO PROCESSOR", area, juce::Justification::centredLeft);
    }
}

ABControls::ABControls(FaderProcessor& p) : proc(p)
{
    a.setTooltip("Ecouter le son ORIGINAL (non traite, parfaitement aligne)  -  raccourci : touche A");
    b.setTooltip("Ecouter le son TRAITE par FADER FM  -  raccourci : touche B");
    match.setTooltip("Comparaison honnete : le son traite est ramene a la meme sonie que l'original "
                     "(le plus fort parait toujours meilleur).");
    a.onClick = [this] { proc.setListenOriginal(true); sync(); };
    b.onClick = [this] { proc.setListenOriginal(false); sync(); };
    match.onClick = [this] { proc.setLoudnessMatch(match.getToggleState()); };
    addAndMakeVisible(a); addAndMakeVisible(b); addAndMakeVisible(match);
    sync();
}

void ABControls::sync()
{
    const bool orig = proc.isListeningOriginal();
    a.setToggleState(orig, juce::dontSendNotification);
    b.setToggleState(! orig, juce::dontSendNotification);
    match.setToggleState(proc.isLoudnessMatch(), juce::dontSendNotification);
}

void ABControls::resized()
{
    auto r = getLocalBounds();
    match.setBounds(r.removeFromRight(122).reduced(0, 6));
    r.removeFromRight(6);
    a.setBounds(r.removeFromLeft(r.getWidth() / 2).withTrimmedRight(3));
    b.setBounds(r.withTrimmedLeft(3));
}

} // namespace ffm

//==============================================================================
FaderEditor::FaderEditor(FaderProcessor& p)
    : AudioProcessorEditor(p), proc(p), presetBar(p), ab(p), spectrum(p), meters(p), modules(p)
{
    setLookAndFeel(&lnf);
    addAndMakeVisible(vinyl);
    vinyl.setAlpha(0.6f);
    vinyl.setInterceptsMouseClicks(false, false);
    addAndMakeVisible(spectrum);
    addAndMakeVisible(presetBar);
    addAndMakeVisible(ab);
    addAndMakeVisible(meters);
    addAndMakeVisible(modules);
    proc.onPresetChanged = [this] { presetBar.refresh(); };

    setResizable(true, true);
    setResizeLimits(1100, 720, 2400, 1600);
    setSize(1280, 820);
    lastTime = juce::Time::getMillisecondCounterHiRes();
    startTimerHz(30);
}

FaderEditor::~FaderEditor()
{
    proc.onPresetChanged = nullptr;
    setLookAndFeel(nullptr);
}

void FaderEditor::paint(juce::Graphics& g)
{
    g.fillAll(ffm::colours::background);
    ffm::drawLogo(g, juce::Rectangle<float>(18, 10, 280, 46));
}

void FaderEditor::resized()
{
    auto r = getLocalBounds().reduced(12);
    auto top = r.removeFromTop(48);
    top.removeFromLeft(300);
    ab.setBounds(top.removeFromRight(360).reduced(0, 6));
    top.removeFromRight(16);
    presetBar.setBounds(top.reduced(0, 8));
    r.removeFromTop(10);

    auto bottom = r.removeFromBottom(juce::jmax(300, r.getHeight() * 46 / 100));
    modules.setBounds(bottom.withTrimmedTop(8));
    meters.setBounds(r.removeFromRight(320));
    r.removeFromRight(10);
    spectrum.setBounds(r);
    const int d = juce::roundToInt(r.getHeight() * 1.15f);
    vinyl.setBounds(juce::Rectangle<int>(d, d).withCentre({ r.getRight() - r.getWidth() / 4, r.getCentreY() }));
}

void FaderEditor::timerCallback()
{
    const double now = juce::Time::getMillisecondCounterHiRes();
    const auto m = proc.outputReadings();
    vinyl.setSpinning(m.momentaryLufs > -60.0f);
    vinyl.advance((now - lastTime) * 0.001);
    lastTime = now;
    spectrum.update();
    meters.update();
}
