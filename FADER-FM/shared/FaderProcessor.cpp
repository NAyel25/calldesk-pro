#include "FaderProcessor.h"
#include "FaderEditor.h"
#include "faderfm/Presets.h"

using namespace faderfm;

namespace
{
    juce::String formatValue(Unit u, float v)
    {
        switch (u)
        {
            case Unit::dB:      return juce::String(v, 1) + " dB";
            case Unit::Hz:      return v >= 1000.0f ? juce::String(v / 1000.0f, v >= 10000.0f ? 1 : 2) + " kHz"
                                                    : juce::String(juce::roundToInt(v)) + " Hz";
            case Unit::ms:      return v < 10.0f ? juce::String(v, 1) + " ms" : juce::String(juce::roundToInt(v)) + " ms";
            case Unit::s:       return juce::String(v, 1) + " s";
            case Unit::ratio:   return juce::String(v, 1) + ":1";
            case Unit::percent: return juce::String(juce::roundToInt(v)) + " %";
            case Unit::onoff:   return v > 0.5f ? "ON" : "OFF";
            case Unit::none:    break;
        }
        return juce::String(v, 2);
    }
}

juce::AudioProcessorValueTreeState::ParameterLayout FaderProcessor::createLayout()
{
    juce::AudioProcessorValueTreeState::ParameterLayout layout;
    for (int i = 0; i < P_NUM_PARAMS; ++i)
    {
        const auto& d = kParamDefs[(size_t) i];
        const juce::ParameterID pid { d.id, 1 };
        if (d.unit == Unit::onoff)
        {
            layout.add(std::make_unique<juce::AudioParameterBool>(pid, d.name, d.defaultValue > 0.5f));
            continue;
        }
        juce::NormalisableRange<float> range (d.minValue, d.maxValue);
        if (d.skewCentre > d.minValue && d.skewCentre < d.maxValue)
            range.setSkewForCentre(d.skewCentre);
        const auto unit = d.unit;
        layout.add(std::make_unique<juce::AudioParameterFloat>(
            pid, d.name, range, d.defaultValue,
            juce::AudioParameterFloatAttributes()
                .withStringFromValueFunction([unit] (float v, int) { return formatValue(unit, v); })
                .withValueFromStringFunction([] (const juce::String& s) { return s.retainCharacters("-0123456789.").getFloatValue(); })));
    }
    return layout;
}

FaderProcessor::FaderProcessor()
    : AudioProcessor(BusesProperties()
                         .withInput("Entree", juce::AudioChannelSet::stereo(), true)
                         .withOutput("Sortie", juce::AudioChannelSet::stereo(), true)),
      apvts(*this, nullptr, "FADERFM", createLayout())
{
    for (int i = 0; i < P_NUM_PARAMS; ++i)
    {
        params[(size_t) i] = apvts.getParameter(kParamDefs[(size_t) i].id);
        raw[(size_t) i] = apvts.getRawParameterValue(kParamDefs[(size_t) i].id);
        jassert(params[(size_t) i] != nullptr && raw[(size_t) i] != nullptr);
    }
    // preset de depart : RADIO FM
    const int radio = findFactoryPreset("RADIO FM");
    if (radio >= 0) { applyValues(factoryPresets()[(size_t) radio].values); currentProgram = radio; }
}

bool FaderProcessor::isBusesLayoutSupported(const BusesLayout& layouts) const
{
    const auto out = layouts.getMainOutputChannelSet();
    if (out != juce::AudioChannelSet::stereo() && out != juce::AudioChannelSet::mono()) return false;
    return layouts.getMainInputChannelSet() == out;
}

void FaderProcessor::prepareToPlay(double sampleRate, int samplesPerBlock)
{
    sampleRateHz.store(sampleRate);
    engine.prepare(sampleRate, samplesPerBlock);
    engine.setParameters(currentValues());
    setLatencySamples(engine.latencySamples());

    dryBuffer.setSize(2, std::max(1, samplesPerBlock) * 2);
    monoBuffer.setSize(1, std::max(1, samplesPerBlock) * 2);
    for (auto& d : dryDelay) d.assign((size_t) engine.latencySamples(), 0.0f);
    dryPos = 0;
    outMeter.prepare(sampleRate);
    dryMeter.prepare(sampleRate, false);
    wetMeter.prepare(sampleRate, false);
    fifo.reset();
}

faderfm::ParamValues FaderProcessor::currentValues() const
{
    ParamValues v {};
    for (int i = 0; i < P_NUM_PARAMS; ++i) v[(size_t) i] = raw[(size_t) i]->load();
    return v;
}

void FaderProcessor::applyValues(const faderfm::ParamValues& v)
{
    for (int i = 0; i < P_NUM_PARAMS; ++i)
    {
        auto* p = params[(size_t) i];
        p->setValueNotifyingHost(p->convertTo0to1(clampParam(i, v[(size_t) i])));
    }
}

void FaderProcessor::processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer&)
{
    juce::ScopedNoDenormals noDenormals;
    const int n = buffer.getNumSamples();
    if (n == 0) return;
    const int numCh = buffer.getNumChannels();
    for (int c = getTotalNumInputChannels(); c < numCh; ++c) buffer.clear(c, 0, n);

    if (dryBuffer.getNumSamples() < n) dryBuffer.setSize(2, n, false, false, true);   // hote non conforme : bloc plus grand qu'annonce
    if (monoBuffer.getNumSamples() < n) monoBuffer.setSize(1, n, false, false, true);

    float* L = buffer.getWritePointer(0);
    float* R = numCh > 1 ? buffer.getWritePointer(1) : nullptr;

    // copie de l'original (mono -> stereo si besoin)
    dryBuffer.copyFrom(0, 0, L, n);
    dryBuffer.copyFrom(1, 0, R != nullptr ? R : L, n);

    // traitement (le moteur est toujours stereo)
    float* wetL = L;
    float* wetR = R;
    if (R == nullptr)
    {
        if (monoBuffer.getNumSamples() < n) return;   // ne devrait pas arriver
        monoBuffer.copyFrom(0, 0, L, n);
        wetR = monoBuffer.getWritePointer(0);
    }

    engine.setParameters(currentValues());
    engine.process(wetL, wetR, n);

    // original retarde de la latence du moteur (alignement parfait pour l'A/B)
    float* dL = dryBuffer.getWritePointer(0);
    float* dR = dryBuffer.getWritePointer(1);
    const int lat = (int) dryDelay[0].size();
    if (lat > 0)
        for (int i = 0; i < n; ++i)
        {
            const float a = dryDelay[0][(size_t) dryPos], b = dryDelay[1][(size_t) dryPos];
            dryDelay[0][(size_t) dryPos] = dL[i]; dryDelay[1][(size_t) dryPos] = dR[i];
            dL[i] = a; dR[i] = b;
            dryPos = (dryPos + 1) % lat;
        }

    // egalisation de sonie : on mesure les deux chemins en continu
    dryMeter.process(dL, dR, n);
    wetMeter.process(wetL, wetR, n);
    const bool match = loudnessMatch.load();
    float targetMatch = 1.0f;
    if (match)
    {
        const float d = dryMeter.readings().shortTermLufs, w = wetMeter.readings().shortTermLufs;
        if (d > -60.0f && w > -60.0f) targetMatch = dbToGain(juce::jlimit(-24.0f, 0.0f, d - w));
        else targetMatch = matchLin;
    }

    // fondu A/B de 30 ms (sans clic)
    const float abTarget = listenOriginal.load() ? 0.0f : 1.0f;
    const float sr = (float) sampleRateHz.load();
    const float abStep = 1.0f / (0.03f * sr);
    const float mCoef = std::exp(-1.0f / (0.5f * sr));
    for (int i = 0; i < n; ++i)
    {
        abMix = abTarget > abMix ? std::min(abTarget, abMix + abStep) : std::max(abTarget, abMix - abStep);
        matchLin = targetMatch + mCoef * (matchLin - targetMatch);
        const float wg = match ? matchLin : 1.0f;
        const float wl = wetL[i], wr = wetR[i], dl = dL[i], dr = dR[i];
        // signal mesure : niveau reel (celui de l'export), sans la compensation d'ecoute A/B
        dL[i] = dl + (wl - dl) * abMix;
        dR[i] = dr + (wr - dr) * abMix;
        L[i] = dl + (wl * wg - dl) * abMix;
        const float r = dr + (wr * wg - dr) * abMix;
        if (R != nullptr) R[i] = r; else L[i] = 0.5f * (L[i] + r);
    }
    matchGain.store(match ? gainToDb(matchLin) : 0.0f);

    // mesures de la sortie entendue
    if (resetMeterRequest.exchange(false)) outMeter.reset();
    outMeter.process(dL, dR, n);
    {
        const auto r = outMeter.readings();
        const juce::SpinLock::ScopedTryLockType lock (readingsLock);
        if (lock.isLocked()) readings = r;
    }

    // analyseur de spectre
    const auto scope = fifo.write(n);
    auto push = [&] (int start, int size, int offset)
    {
        for (int i = 0; i < size; ++i)
        {
            const int k = offset + i;
            fifoData[(size_t) (start + i)] = 0.5f * (dL[k] + dR[k]);
        }
    };
    if (scope.blockSize1 > 0) push(scope.startIndex1, scope.blockSize1, 0);
    if (scope.blockSize2 > 0) push(scope.startIndex2, scope.blockSize2, scope.blockSize1);
}

faderfm::MeterReadings FaderProcessor::outputReadings() const
{
    const juce::SpinLock::ScopedLockType lock (readingsLock);
    return readings;
}

//==============================================================================
int FaderProcessor::getNumPrograms() { return (int) factoryPresets().size(); }

void FaderProcessor::setCurrentProgram(int index)
{
    const auto& p = factoryPresets();
    if (! juce::isPositiveAndBelow(index, (int) p.size())) return;
    currentProgram = index;
    currentPresetName = p[(size_t) index].name;
    applyValues(p[(size_t) index].values);
    if (onPresetChanged) juce::MessageManager::callAsync([this] { if (onPresetChanged) onPresetChanged(); });
}

const juce::String FaderProcessor::getProgramName(int index)
{
    const auto& p = factoryPresets();
    return juce::isPositiveAndBelow(index, (int) p.size()) ? juce::String(p[(size_t) index].name) : juce::String();
}

void FaderProcessor::getStateInformation(juce::MemoryBlock& destData)
{
    auto st = apvts.copyState();
    st.setProperty("preset", currentPresetName, nullptr);
    st.setProperty("loudnessMatch", loudnessMatch.load(), nullptr);
    if (auto xml = st.createXml()) copyXmlToBinary(*xml, destData);
}

void FaderProcessor::setStateInformation(const void* data, int sizeInBytes)
{
    if (auto xml = getXmlFromBinary(data, sizeInBytes))
        if (xml->hasTagName(apvts.state.getType()))
        {
            auto st = juce::ValueTree::fromXml(*xml);
            currentPresetName = st.getProperty("preset", "RADIO FM").toString();
            loudnessMatch.store((bool) st.getProperty("loudnessMatch", false));
            apvts.replaceState(st);
        }
}

juce::AudioProcessorEditor* FaderProcessor::createEditor() { return new FaderEditor(*this); }
