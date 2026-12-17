#include "Widgets.h"

using namespace faderfm;

namespace ffm
{

//==============================================================================
Knob::Knob(FaderProcessor& p, int paramIndex, const juce::String& label)
    : name(label.isNotEmpty() ? label : juce::String(kParamDefs[(size_t) paramIndex].name))
{
    slider.setSliderStyle(juce::Slider::RotaryHorizontalVerticalDrag);
    slider.setTextBoxStyle(juce::Slider::TextBoxBelow, false, 80, 16);
    slider.setColour(juce::Slider::textBoxTextColourId, colours::text);
    slider.setPopupDisplayEnabled(false, false, nullptr);
    slider.setDoubleClickReturnValue(true, kParamDefs[(size_t) paramIndex].defaultValue);
    addAndMakeVisible(slider);
    attachment = std::make_unique<juce::AudioProcessorValueTreeState::SliderAttachment>(
        p.state(), kParamDefs[(size_t) paramIndex].id, slider);
    slider.setTooltip(juce::String(kParamDefs[(size_t) paramIndex].name) + " - double-clic : valeur par defaut");
}

void Knob::resized()
{
    auto r = getLocalBounds();
    r.removeFromTop(14);
    slider.setTextBoxStyle(juce::Slider::TextBoxBelow, false, r.getWidth(), 15);
    slider.setBounds(r);
}

void Knob::paint(juce::Graphics& g)
{
    g.setColour(colours::textDim);
    g.setFont(uiFont(11.5f, true));
    g.drawFittedText(name.toUpperCase(), getLocalBounds().removeFromTop(14), juce::Justification::centred, 1, 0.8f);
}

//==============================================================================
OnOff::OnOff(FaderProcessor& p, int paramIndex, const juce::String& label)
{
    setButtonText(label);
    attachment = std::make_unique<juce::AudioProcessorValueTreeState::ButtonAttachment>(
        p.state(), kParamDefs[(size_t) paramIndex].id, *this);
}

//==============================================================================
void Group::paint(juce::Graphics& g)
{
    const auto r = getLocalBounds().toFloat().reduced(2.0f);
    g.setColour(colours::panel);
    g.fillRoundedRectangle(r, 8.0f);
    g.setColour(colours::outline);
    g.drawRoundedRectangle(r, 8.0f, 1.0f);
    g.setColour(colours::green);
    g.fillRect(r.getX() + 10.0f, r.getY() + 9.0f, 3.0f, 10.0f);
    g.setColour(colours::text);
    g.setFont(uiFont(12.0f, true));
    g.drawText(title.toUpperCase(), r.withTrimmedLeft(18).withHeight(28), juce::Justification::centredLeft);
}

//==============================================================================
void StereoMeter::setLevels(float rmsL, float rmsR, float peakL, float peakR)
{
    const float r[2] { rmsL, rmsR }, p[2] { peakL, peakR };
    for (int c = 0; c < 2; ++c)
    {
        rms[c] = r[c] > rms[c] ? r[c] : rms[c] - 0.8f;      // retour balistique doux
        peak[c] = p[c];
        if (p[c] >= hold[c]) { hold[c] = p[c]; holdTicks[c] = 45; }
        else if (--holdTicks[c] <= 0) hold[c] = juce::jmax(p[c], hold[c] - 1.2f);
    }
    repaint();
}

void StereoMeter::paint(juce::Graphics& g)
{
    auto r = getLocalBounds().toFloat();
    g.setColour(colours::panel);
    g.fillRoundedRectangle(r, 6.0f);
    r = r.reduced(6.0f);
    auto scale = r.removeFromLeft(24.0f);
    const float minDb = -48.0f;
    auto yFor = [&] (float db) { return r.getBottom() - r.getHeight() * juce::jlimit(0.0f, 1.0f, (db - minDb) / -minDb); };

    g.setFont(monoFont(9.5f, false));
    for (float db : { 0.0f, -3.0f, -6.0f, -12.0f, -18.0f, -24.0f, -36.0f, -48.0f })
    {
        const float y = yFor(db);
        g.setColour(colours::textDim);
        g.drawText(juce::String((int) db), scale.withY(y - 6.0f).withHeight(12.0f), juce::Justification::centredRight);
        g.setColour(colours::outline.withAlpha(0.6f));
        g.drawHorizontalLine((int) y, r.getX(), r.getRight());
    }

    const float barW = (r.getWidth() - 6.0f) * 0.5f;
    const char* names[2] { "L", "R" };
    for (int c = 0; c < 2; ++c)
    {
        auto bar = juce::Rectangle<float>(r.getX() + c * (barW + 6.0f), r.getY(), barW, r.getHeight());
        g.setColour(juce::Colour(0xff0b0d0f));
        g.fillRect(bar);
        // remplissage segmente vert -> ambre -> rouge
        const float top = yFor(peak[c]);
        juce::ColourGradient grad (colours::red, 0, yFor(0), colours::greenDim, 0, yFor(minDb), false);
        grad.addColour(1.0 - (-3.0 / -minDb) , colours::amber);
        grad.addColour(1.0 - (-12.0 / -minDb), colours::green);
        g.setGradientFill(grad);
        g.fillRect(bar.withTop(top).reduced(2.0f, 0));
        for (float y = bar.getBottom(); y > top; y -= 4.0f)
        {
            g.setColour(juce::Colour(0xff0b0d0f));
            g.drawHorizontalLine((int) y, bar.getX(), bar.getRight());
        }
        // RMS : trait blanc
        g.setColour(colours::text.withAlpha(0.9f));
        g.fillRect(bar.getX(), yFor(rms[c]) - 1.0f, bar.getWidth(), 2.0f);
        // maintien de crete
        g.setColour(hold[c] > -1.0f ? colours::red : colours::text);
        g.fillRect(bar.getX() + 2.0f, yFor(hold[c]) - 1.0f, bar.getWidth() - 4.0f, 2.0f);
        g.setColour(colours::textDim);
        g.setFont(uiFont(11.0f, true));
        g.drawText(names[c], bar.withTop(bar.getBottom() - 14), juce::Justification::centred);
    }
}

//==============================================================================
LoudnessDisplay::LoudnessDisplay()
{
    resetButton.setTooltip("Remise a zero de la sonie integree et du True Peak max");
    resetButton.onClick = [this] { if (onReset) onReset(); };
    addAndMakeVisible(resetButton);
}

void LoudnessDisplay::resized()
{
    resetButton.setBounds(getWidth() - 50, 6, 44, 20);
}

void LoudnessDisplay::paint(juce::Graphics& g)
{
    auto r = getLocalBounds().toFloat();
    g.setColour(colours::panel);
    g.fillRoundedRectangle(r, 6.0f);
    r = r.reduced(10.0f, 6.0f);

    g.setColour(colours::textDim);
    g.setFont(uiFont(11.0f, true));
    g.drawText("SONIE (EBU R128)", r.removeFromTop(20), juce::Justification::centredLeft);

    auto fmt = [] (float v, int dec) { return v <= -69.9f ? juce::String("--.-") : juce::String(v, dec); };

    // sonie integree : grand affichage
    auto big = r.removeFromTop(44);
    g.setColour(colours::green);
    g.setFont(monoFont(34.0f));
    g.drawText(fmt(m.integratedLufs, 1), big.removeFromLeft(big.getWidth() * 0.62f), juce::Justification::centredLeft);
    g.setColour(colours::textDim);
    g.setFont(uiFont(11.0f, true));
    g.drawText("LUFS\nINTEGRE", big, juce::Justification::centredLeft);

    struct Row { const char* name; juce::String value; juce::Colour c; };
    const float tpMax = m.truePeakMaxDb;
    const Row rows[] = {
        { "MOMENTANE",   fmt(m.momentaryLufs, 1) + " LUFS", colours::text },
        { "COURT TERME", fmt(m.shortTermLufs, 1) + " LUFS", colours::text },
        { "LRA",         juce::String(m.lra, 1) + " LU", colours::text },
        { "RMS G / D",   juce::String(juce::jmax(-99.0f, m.rmsDb[0]), 1) + " / " + juce::String(juce::jmax(-99.0f, m.rmsDb[1]), 1), colours::text },
        { "TRUE PEAK",   juce::String(juce::jmax(-99.0f, juce::jmax(m.truePeakDb[0], m.truePeakDb[1])), 1) + " dBTP", colours::text },
        { "TP MAX",      juce::String(juce::jmax(-99.0f, tpMax), 1) + " dBTP", tpMax > -0.95f ? colours::red : colours::green },
        { "CORRELATION", juce::String(m.correlation, 2), m.correlation < 0.0f ? colours::red : colours::text },
    };
    const float rowH = juce::jmin(19.0f, r.getHeight() / 7.0f);
    for (const auto& row : rows)
    {
        auto line = r.removeFromTop(rowH);
        g.setColour(colours::textDim);
        g.setFont(uiFont(11.0f, true));
        g.drawText(row.name, line, juce::Justification::centredLeft);
        g.setColour(row.c);
        g.setFont(monoFont(13.0f));
        g.drawText(row.value, line, juce::Justification::centredRight);
    }
}

//==============================================================================
void GainReductionView::paint(juce::Graphics& g)
{
    auto r = getLocalBounds().toFloat();
    g.setColour(colours::panel);
    g.fillRoundedRectangle(r, 6.0f);
    r = r.reduced(10.0f, 6.0f);
    g.setColour(colours::textDim);
    g.setFont(uiFont(11.0f, true));
    g.drawText("REDUCTION DE GAIN", r.removeFromTop(18), juce::Justification::centredLeft);

    struct Item { const char* name; float db; bool positive; };
    const Item items[] = {
        { "GRAVES", tel.bandGrDb[0], false }, { "BAS-MED", tel.bandGrDb[1], false },
        { "MED-AIGU", tel.bandGrDb[2], false }, { "AIGUS", tel.bandGrDb[3], false },
        { "AGC", tel.agcGainDb, true }, { "CLIPPER", -tel.clipDb, false }, { "LIMITEUR", tel.limiterGrDb, false },
    };
    const float rowH = r.getHeight() / 7.0f;
    for (const auto& it : items)
    {
        auto line = r.removeFromTop(rowH).reduced(0, 2.0f);
        auto label = line.removeFromLeft(62.0f);
        auto value = line.removeFromRight(46.0f);
        g.setColour(colours::textDim);
        g.setFont(uiFont(10.5f, true));
        g.drawText(it.name, label, juce::Justification::centredLeft);
        g.setColour(juce::Colour(0xff0b0d0f));
        g.fillRoundedRectangle(line, 2.0f);
        const float range = 12.0f;
        if (it.positive)
        {
            // AGC : bipolaire autour du centre
            const float mid = line.getCentreX();
            const float w = line.getWidth() * 0.5f * juce::jlimit(-1.0f, 1.0f, it.db / range);
            g.setColour(colours::amber);
            g.fillRect(juce::Rectangle<float>(juce::jmin(mid, mid + w), line.getY(), std::abs(w), line.getHeight()));
            g.setColour(colours::outline);
            g.drawVerticalLine((int) mid, line.getY(), line.getBottom());
        }
        else
        {
            const float w = line.getWidth() * juce::jlimit(0.0f, 1.0f, -it.db / range);
            g.setColour(colours::green);
            g.fillRect(line.withX(line.getRight() - w).withWidth(w));
        }
        g.setColour(colours::text);
        g.setFont(monoFont(11.0f));
        g.drawText(juce::String(it.db, 1), value, juce::Justification::centredRight);
    }
}

//==============================================================================
void VinylView::advance(double seconds)
{
    const float target = spinning ? 33.333f / 60.0f * juce::MathConstants<float>::twoPi : 0.0f;
    speed += (target - speed) * (float) juce::jmin(1.0, seconds * 2.5);   // demarrage / arret progressif
    angle = std::fmod(angle + speed * (float) seconds, juce::MathConstants<float>::twoPi);
    if (spinning || speed > 0.001f) repaint();
}

void VinylView::paint(juce::Graphics& g)
{
    const auto b = getLocalBounds().toFloat();
    const float R = juce::jmin(b.getWidth(), b.getHeight()) * 0.5f * 0.95f;
    const auto c = b.getCentre();

    g.setColour(juce::Colours::black.withAlpha(0.55f));
    g.fillEllipse(c.x - R - 6, c.y - R + 4, 2 * R + 12, 2 * R + 12);   // ombre
    juce::ColourGradient disc (juce::Colour(0xff17191c), c.x, c.y, juce::Colour(0xff050506), c.x + R, c.y + R, true);
    g.setGradientFill(disc);
    g.fillEllipse(c.x - R, c.y - R, 2 * R, 2 * R);

    // sillons
    for (float rr = R * 0.36f; rr < R * 0.98f; rr += 3.0f)
    {
        g.setColour(juce::Colour(0xff2a2e33).withAlpha(0.35f + 0.2f * std::sin(rr * 0.21f)));
        g.drawEllipse(c.x - rr, c.y - rr, 2 * rr, 2 * rr, 0.7f);
    }
    // reflets tournants
    for (int k = 0; k < 2; ++k)
    {
        juce::Path shine;
        const float a0 = angle + k * juce::MathConstants<float>::pi;
        shine.addPieSegment(c.x - R, c.y - R, 2 * R, 2 * R, a0, a0 + 0.35f, 0.36f);
        g.setColour(juce::Colours::white.withAlpha(0.045f));
        g.fillPath(shine);
    }
    // etiquette
    const float lr = R * 0.32f;
    juce::ColourGradient lab (colours::green, c.x, c.y - lr, colours::greenDim, c.x, c.y + lr, false);
    g.setGradientFill(lab);
    g.fillEllipse(c.x - lr, c.y - lr, 2 * lr, 2 * lr);
    g.saveState();
    g.addTransform(juce::AffineTransform::rotation(angle, c.x, c.y));
    g.setColour(colours::background);
    g.setFont(uiFont(lr * 0.36f, true));
    g.drawText("FADER FM", juce::Rectangle<float>(c.x - lr, c.y - lr * 0.55f, 2 * lr, lr * 0.5f), juce::Justification::centred);
    g.setFont(uiFont(lr * 0.16f, true));
    g.drawText("33 1/3  -  RADIO PROCESSOR", juce::Rectangle<float>(c.x - lr, c.y + lr * 0.2f, 2 * lr, lr * 0.3f), juce::Justification::centred);
    g.restoreState();
    g.setColour(colours::background);
    g.fillEllipse(c.x - 4, c.y - 4, 8, 8);
}

//==============================================================================
SpectrumView::SpectrumView(FaderProcessor& p) : proc(p)
{
    setOpaque(false);
}

void SpectrumView::resized()
{
    smooth.assign((size_t) getWidth(), -120.0f);
    peaks.assign((size_t) getWidth(), -120.0f);
}

float SpectrumView::xForFreq(float f) const
{
    return getWidth() * (std::log10(f / 20.0f) / std::log10(20000.0f / 20.0f));
}

float SpectrumView::yForDb(float db) const
{
    const float top = 6.0f, bottom = (float) getHeight() - 16.0f;
    return juce::jmap(juce::jlimit(-90.0f, 0.0f, db), -90.0f, 0.0f, bottom, top);
}

void SpectrumView::update()
{
    // lecture du FIFO
    auto& fifo = proc.spectrumFifo();
    const auto rd = fifo.read(fifo.getNumReady());
    const float* src = proc.spectrumBuffer();
    auto take = [&] (int start, int size)
    {
        for (int i = 0; i < size; ++i) { ring[(size_t) ringPos] = src[start + i]; ringPos = (ringPos + 1) % kSize; }
    };
    take(rd.startIndex1, rd.blockSize1);
    take(rd.startIndex2, rd.blockSize2);

    for (int i = 0; i < kSize; ++i) fftData[(size_t) i] = ring[(size_t) ((ringPos + i) % kSize)];
    std::fill(fftData.begin() + kSize, fftData.end(), 0.0f);
    window.multiplyWithWindowingTable(fftData.data(), (size_t) kSize);
    fft.performFrequencyOnlyForwardTransform(fftData.data(), true);

    const double sr = proc.currentSampleRate();
    const int w = getWidth();
    if ((int) smooth.size() != w) { smooth.assign((size_t) w, -120.0f); peaks.assign((size_t) w, -120.0f); }
    const float norm = 2.0f / (kSize * 0.5f);   // fenetre de Hann : gain coherent 0.5
    for (int x = 0; x < w; ++x)
    {
        const float f0 = 20.0f * std::pow(1000.0f, (float) x / (float) w);
        const float f1 = 20.0f * std::pow(1000.0f, (float) (x + 1) / (float) w);
        const float binF0 = (float) (f0 / sr * kSize), binF1 = (float) (f1 / sr * kSize);
        float mag = 0;
        if (binF1 - binF0 < 1.0f)
        {
            // basses frequences : interpolation entre les raies (pas d'effet d'escalier)
            const float fb = juce::jlimit(1.0f, (float) (kSize / 2 - 2), 0.5f * (binF0 + binF1));
            const int b = (int) fb;
            const float t = fb - (float) b;
            mag = fftData[(size_t) b] * (1.0f - t) + fftData[(size_t) b + 1] * t;
        }
        else
        {
            const int b0 = juce::jlimit(1, kSize / 2 - 1, (int) binF0);
            const int b1 = juce::jlimit(b0, kSize / 2 - 1, (int) binF1);
            for (int b = b0; b <= b1; ++b) mag = juce::jmax(mag, fftData[(size_t) b]);
        }
        // pente +3 dB/octave (lecture "pink" plus naturelle)
        const float db = juce::Decibels::gainToDecibels(mag * norm, -120.0f) + 3.0f * std::log2(f0 / 1000.0f);
        float& s = smooth[(size_t) x];
        s = db > s ? s + (db - s) * 0.6f : s + (db - s) * 0.18f;
        float& pk = peaks[(size_t) x];
        pk = s > pk ? s : pk - 0.35f;
    }

    // courbe d'egalisation
    const auto vals = proc.currentValues();
    eqCurve.clear();
    for (int x = 0; x < w; x += 3)
    {
        const float f = 20.0f * std::pow(1000.0f, (float) x / (float) w);
        const float db = (float) faderfm::FaderEngine::eqResponseDb(vals, f, 48000.0);
        const float y = juce::jmap(juce::jlimit(-18.0f, 18.0f, db), -18.0f, 18.0f, getHeight() * 0.85f, getHeight() * 0.15f);
        if (x == 0) eqCurve.startNewSubPath((float) x, y); else eqCurve.lineTo((float) x, y);
    }
    repaint();
}

void SpectrumView::paint(juce::Graphics& g)
{
    const auto b = getLocalBounds().toFloat();
    // fond translucide pour laisser voir le vinyle
    g.setColour(colours::background.withAlpha(0.35f));
    g.fillRoundedRectangle(b, 8.0f);

    // grille
    g.setFont(monoFont(10.0f, false));
    for (float f : { 30.f, 50.f, 100.f, 200.f, 500.f, 1000.f, 2000.f, 5000.f, 10000.f, 20000.f })
    {
        const float x = xForFreq(f);
        g.setColour(colours::outline.withAlpha(0.5f));
        g.drawVerticalLine((int) x, 0.0f, b.getBottom() - 14.0f);
        g.setColour(colours::textDim);
        g.drawText(f >= 1000 ? juce::String((int) (f / 1000)) + "k" : juce::String((int) f),
                   juce::Rectangle<float>(x - 20, b.getBottom() - 14, 40, 14), juce::Justification::centred);
    }
    for (float db = -80.0f; db <= 0.0f; db += 20.0f)
    {
        g.setColour(colours::outline.withAlpha(0.4f));
        g.drawHorizontalLine((int) yForDb(db), 0.0f, b.getRight());
        g.setColour(colours::textDim);
        g.drawText(juce::String((int) db), juce::Rectangle<float>(4, yForDb(db) - 12, 40, 12), juce::Justification::centredLeft);
    }

    const int w = (int) smooth.size();
    if (w > 1)
    {
        juce::Path fill, line, peak;
        fill.startNewSubPath(0, b.getBottom() - 14);
        for (int x = 0; x < w; ++x)
        {
            const float y = yForDb(smooth[(size_t) x]);
            fill.lineTo((float) x, y);
            if (x == 0) line.startNewSubPath(0, y); else line.lineTo((float) x, y);
            const float py = yForDb(peaks[(size_t) x]);
            if (x == 0) peak.startNewSubPath(0, py); else peak.lineTo((float) x, py);
        }
        fill.lineTo((float) w, b.getBottom() - 14);
        fill.closeSubPath();
        g.setGradientFill(juce::ColourGradient(colours::green.withAlpha(0.45f), 0, 0, colours::green.withAlpha(0.02f), 0, b.getBottom(), false));
        g.fillPath(fill);
        g.setColour(colours::green.withAlpha(0.25f));
        g.strokePath(line, juce::PathStrokeType(4.0f));
        g.setColour(colours::green);
        g.strokePath(line, juce::PathStrokeType(1.4f));
        g.setColour(colours::text.withAlpha(0.35f));
        g.strokePath(peak, juce::PathStrokeType(0.8f));
    }

    // courbe d'EQ
    g.setColour(colours::amber.withAlpha(0.85f));
    g.strokePath(eqCurve, juce::PathStrokeType(1.6f));
    g.setColour(colours::textDim);
    g.setFont(uiFont(10.5f, true));
    g.drawText("SPECTRE SORTIE  /  COURBE EQ", b.reduced(10, 6).removeFromTop(14), juce::Justification::centredRight);
}

} // namespace ffm
