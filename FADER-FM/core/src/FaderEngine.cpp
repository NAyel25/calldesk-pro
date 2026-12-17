#include "faderfm/FaderEngine.h"

#include <algorithm>
#include <cmath>

namespace faderfm
{

namespace
{
    // Butterworth 4e ordre = 2 sections (Q = 0.5412 et 1.3066)
    constexpr double kBw4Q[2] = { 0.54119610014619698, 1.3065629648763766 };

    struct EqDesign { BiquadCoeffs c[8]; bool active[8]; };

    EqDesign designEq(const ParamValues& v, double sr)
    {
        EqDesign d {};
        const float g[5] = { v[P_EQ_LOW], v[P_EQ_LOWMID], v[P_EQ_MID], v[P_EQ_HIMID], v[P_EQ_HIGH] };
        d.c[0] = BiquadCoeffs::lowShelf (sr,    80.0, 0.707, g[0]);
        d.c[1] = BiquadCoeffs::peak     (sr,   250.0, 0.90,  g[1]);
        d.c[2] = BiquadCoeffs::peak     (sr,  1000.0, 0.90,  g[2]);
        d.c[3] = BiquadCoeffs::peak     (sr,  3500.0, 0.90,  g[3]);
        d.c[4] = BiquadCoeffs::highShelf(sr, 10000.0, 0.707, g[4]);
        for (int b = 0; b < 5; ++b) d.active[b] = std::fabs(g[b]) > 0.01f;
        for (int k = 0; k < 3; ++k)
        {
            const float f = v[(size_t) (P_PEQ1_FREQ + 3 * k)], gain = v[(size_t) (P_PEQ1_GAIN + 3 * k)], q = v[(size_t) (P_PEQ1_Q + 3 * k)];
            d.c[5 + k] = BiquadCoeffs::peak(sr, f, q, gain);
            d.active[5 + k] = std::fabs(gain) > 0.01f;
        }
        return d;
    }

    inline float softClip(float x, float T, float knee0)
    {
        const float a = std::fabs(x);
        if (a <= knee0) return x;
        const float range = T - knee0;
        const float y = range > 1e-6f ? knee0 + range * std::tanh((a - knee0) / range) : T;
        return x < 0 ? -y : y;
    }
}

FaderEngine::FaderEngine()
{
    for (auto& t : tBand) t.store(0);
    tAgc.store(0); tClip.store(0); tLim.store(0); tWidth.store(1);
    target = cur = applied = defaultParamValues();
}

void FaderEngine::prepare(double sampleRate, int /*maxBlockSize*/)
{
    sr = sampleRate;
    agc.prepare(sr);
    for (auto& c : comp) c.prepare(sr);
    limiter.prepare(sr, 2);
    corrCoef = timeToCoeff(300.0f, sr);
    for (int c = 0; c < 2; ++c)
    {
        osDelay[c].assign((size_t) Oversampler4x::latencyBaseSamples(), 0.0f);
        dcBlock[c].setCoeffs(BiquadCoeffs::highPass1(sr, 5.0));
    }
    reset();
    firstBlock = true;
}

void FaderEngine::reset()
{
    for (auto& c : hpf) for (auto& f : c) f.reset();
    for (auto& c : lpf) for (auto& f : c) f.reset();
    for (auto& c : eq) for (auto& f : c) f.reset();
    for (auto& f : sideHpf) f.reset();
    for (int k = 0; k < 3; ++k)
        for (int c = 0; c < 2; ++c)
        { xLP[k][c].reset(); xHP[k][c].reset(); apLP[k][c].reset(); apHP[k][c].reset(); }
    for (auto& c : comp) c.reset();
    for (auto& o : os) o.reset();
    for (auto& d : osDelay) std::fill(d.begin(), d.end(), 0.0f);
    osDelayPos = 0;
    for (int c = 0; c < 2; ++c) { excHp[c].reset(); excHp2[c].reset(); dcBlock[c].reset(); }
    agc.reset();
    limiter.reset();
    corrLR = 0; corrLL = corrRR = 1e-9;
    firstBlock = true;
}

int FaderEngine::latencySamples() const
{
    return Oversampler4x::latencyBaseSamples() + limiter.latencySamples();
}

void FaderEngine::setParameters(const ParamValues& values)
{
    for (int i = 0; i < P_NUM_PARAMS; ++i)
        target[(size_t) i] = clampParam(i, values[(size_t) i]);
}

void FaderEngine::updateSmoothed(bool snap)
{
    const float a = snap ? 1.0f : (float) (1.0 - std::exp(-kChunk / (0.03 * sr)));   // ~30 ms
    for (int i = 0; i < P_NUM_PARAMS; ++i)
    {
        const auto& d = kParamDefs[(size_t) i];
        if (d.unit == Unit::onoff) { cur[(size_t) i] = target[(size_t) i]; continue; }
        float& c = cur[(size_t) i];
        const float t = target[(size_t) i];
        if (d.unit == Unit::Hz && c > 0 && t > 0)
            c = c * std::pow(t / c, a);                    // lissage logarithmique des frequences
        else
            c += (t - c) * a;
        if (std::fabs(t - c) < 1e-4f * (1.0f + std::fabs(t))) c = t;
    }

    bool dirty = snap;
    for (int i = 0; i < P_NUM_PARAMS && ! dirty; ++i)
        if (cur[(size_t) i] != applied[(size_t) i]) dirty = true;
    if (dirty)
    {
        updateFilters();
        applied = cur;
    }
}

void FaderEngine::updateFilters()
{
    const auto& v = cur;
    for (int s = 0; s < 2; ++s)
    {
        const auto h = BiquadCoeffs::highPass(sr, v[P_HPF_FREQ], kBw4Q[s]);
        const auto l = BiquadCoeffs::lowPass (sr, v[P_LPF_FREQ], kBw4Q[s]);
        for (int c = 0; c < 2; ++c) { hpf[c][s].setCoeffs(h); lpf[c][s].setCoeffs(l); }
        sideHpf[s].setCoeffs(BiquadCoeffs::highPass(sr, std::max(20.0f, v[P_BASS_MONO]), kBw4Q[s]));
    }

    const auto e = designEq(v, sr);
    for (int b = 0; b < kEqBands; ++b)
    {
        eqActive[b] = e.active[b];
        for (int c = 0; c < 2; ++c) eq[c][b].setCoeffs(e.c[b]);
    }

    // coupures ordonnees et espacees (evite les chevauchements)
    const float f1 = v[P_XOVER1];
    const float f2 = std::max(v[P_XOVER2], f1 * 1.5f);
    const float f3 = std::max(v[P_XOVER3], f2 * 1.5f);
    const float fx[3] = { f1, f2, f3 };
    for (int k = 0; k < 3; ++k)
        for (int c = 0; c < 2; ++c)
        {
            xLP[k][c].set(LinkwitzRiley4::LowPass, sr, fx[k]);
            xHP[k][c].set(LinkwitzRiley4::HighPass, sr, fx[k]);
        }
    const float apF[3] = { f2, f3, f3 };
    for (int k = 0; k < 3; ++k)
        for (int c = 0; c < 2; ++c)
        {
            apLP[k][c].set(LinkwitzRiley4::LowPass, sr, apF[k]);
            apHP[k][c].set(LinkwitzRiley4::HighPass, sr, apF[k]);
        }

    for (int b = 0; b < 4; ++b)
    {
        const int o = P_B1_THR + 6 * b;
        Compressor::Settings s;
        s.thresholdDb = v[(size_t) o]; s.ratio = v[(size_t) o + 1]; s.attackMs = v[(size_t) o + 2];
        s.releaseMs = v[(size_t) o + 3]; s.kneeDb = v[(size_t) o + 4]; s.makeupDb = v[(size_t) o + 5];
        comp[b].setSettings(s);
    }

    agc.set(v[P_AGC_TARGET], v[P_AGC_SPEED], v[P_AGC_MAXGAIN]);

    const double osr = sr * Oversampler4x::kFactor;
    for (int c = 0; c < 2; ++c)
    {
        excHp[c].setCoeffs(BiquadCoeffs::highPass(osr, v[P_EXCITER_FREQ], 0.707));
        excHp2[c].setCoeffs(BiquadCoeffs::highPass(osr, v[P_EXCITER_FREQ] * 0.8, 0.707));
    }

    limiter.set(v[P_LIM_CEILING], v[P_LIM_RELEASE]);
    limiter.setEnabled(v[P_LIM_ON] > 0.5f);
}

void FaderEngine::process(float* left, float* right, int numSamples)
{
    blockClip = 0;
    for (int pos = 0; pos < numSamples; pos += kChunk)
    {
        const int n = std::min(kChunk, numSamples - pos);
        updateSmoothed(firstBlock);
        firstBlock = false;
        processChunk(left + pos, right + pos, n);
    }

    // anti-denormaux
    for (auto& c : hpf) for (auto& f : c) f.flushDenormals();
    for (auto& c : lpf) for (auto& f : c) f.flushDenormals();
    for (auto& c : eq) for (auto& f : c) f.flushDenormals();
    for (auto& f : sideHpf) f.flushDenormals();
    for (int k = 0; k < 3; ++k)
        for (int c = 0; c < 2; ++c)
        { xLP[k][c].flushDenormals(); xHP[k][c].flushDenormals(); apLP[k][c].flushDenormals(); apHP[k][c].flushDenormals(); }
    for (int c = 0; c < 2; ++c) { excHp[c].flushDenormals(); excHp2[c].flushDenormals(); dcBlock[c].flushDenormals(); }

    for (int b = 0; b < 4; ++b) tBand[b].store(cur[P_MB_ON] > 0.5f ? comp[b].currentReductionDb() : 0.0f);
    tAgc.store(cur[P_AGC_ON] > 0.5f ? agc.currentGainDb() : 0.0f);
    tClip.store(blockClip);
    tLim.store(limiter.currentReductionDb());
    tWidth.store(widthSmoothed);
}

EngineTelemetry FaderEngine::telemetry() const
{
    EngineTelemetry t;
    for (int b = 0; b < 4; ++b) t.bandGrDb[b] = tBand[b].load();
    t.agcGainDb = tAgc.load(); t.clipDb = tClip.load(); t.limiterGrDb = tLim.load(); t.widthEffective = tWidth.load();
    return t;
}

void FaderEngine::processChunk(float* L, float* R, int n)
{
    const auto& v = cur;
    const float invN = 1.0f / (float) n;

    // --- gain d'entree (interpole) ---
    {
        const float t = dbToGain(v[P_INPUT_GAIN]);
        const float step = (t - inGain) * invN;
        for (int i = 0; i < n; ++i) { inGain += step; L[i] *= inGain; R[i] *= inGain; }
        inGain = t;
    }

    // --- filtres passe-haut / passe-bas (Butterworth 24 dB/oct) ---
    if (v[P_HPF_ON] > 0.5f)
        for (int i = 0; i < n; ++i)
        {
            L[i] = hpf[0][1].process(hpf[0][0].process(L[i]));
            R[i] = hpf[1][1].process(hpf[1][0].process(R[i]));
        }
    if (v[P_LPF_ON] > 0.5f)
        for (int i = 0; i < n; ++i)
        {
            L[i] = lpf[0][1].process(lpf[0][0].process(L[i]));
            R[i] = lpf[1][1].process(lpf[1][0].process(R[i]));
        }

    // --- AGC ---
    if (v[P_AGC_ON] > 0.5f)
        for (int i = 0; i < n; ++i)
        {
            const float g = agc.computeGain(L[i], R[i]);
            L[i] *= g; R[i] *= g;
        }

    // --- egaliseur ---
    if (v[P_EQ_ON] > 0.5f)
        for (int b = 0; b < kEqBands; ++b)
            if (eqActive[b])
                for (int i = 0; i < n; ++i) { L[i] = eq[0][b].process(L[i]); R[i] = eq[1][b].process(R[i]); }

    // --- stereo : largeur (protegee mono), basses mono, balance ---
    {
        const bool on = v[P_STEREO_ON] > 0.5f;
        float wTarget = 1.0f;
        if (on)
        {
            wTarget = v[P_WIDTH] / 100.0f;
            if (wTarget > 1.0f)
            {
                // compatibilite mono : l'elargissement est reduit si la correlation baisse
                const float corr = (float) (corrLR / std::sqrt(corrLL * corrRR));
                const float safe = std::clamp((corr - 0.1f) / 0.4f, 0.0f, 1.0f);
                wTarget = 1.0f + (wTarget - 1.0f) * safe;
            }
        }
        const float bal = on ? v[P_BALANCE] / 100.0f : 0.0f;
        const float bL = bal > 0 ? 1.0f - bal : 1.0f, bR = bal < 0 ? 1.0f + bal : 1.0f;
        const float sw = (wTarget - widthSmoothed) * invN, sl = (bL - balL) * invN, sr_ = (bR - balR) * invN;
        const bool bassMono = on && v[P_BASS_MONO] >= 20.0f;
        const bool needed = on || std::fabs(widthSmoothed - 1.0f) > 1e-4f || std::fabs(balL - 1) > 1e-4f || std::fabs(balR - 1) > 1e-4f;

        for (int i = 0; i < n; ++i)
        {
            const double l = L[i], r = R[i];
            corrLR = corrCoef * corrLR + (1 - corrCoef) * l * r;
            corrLL = corrCoef * corrLL + (1 - corrCoef) * l * l + 1e-15;
            corrRR = corrCoef * corrRR + (1 - corrCoef) * r * r + 1e-15;
            if (! needed) continue;

            widthSmoothed += sw; balL += sl; balR += sr_;
            const float m = 0.5f * (L[i] + R[i]);
            float s = 0.5f * (L[i] - R[i]);
            if (bassMono) s = sideHpf[1].process(sideHpf[0].process(s));
            s *= widthSmoothed;
            L[i] = (m + s) * balL;
            R[i] = (m - s) * balR;
        }
        if (! needed) { widthSmoothed = 1.0f; balL = balR = 1.0f; }
        else { widthSmoothed = wTarget; balL = bL; balR = bR; }
    }

    // --- compresseur multibande ---
    if (v[P_MB_ON] > 0.5f)
    {
        for (int i = 0; i < n; ++i)
        {
            float band[4][2];
            const float in[2] = { L[i], R[i] };
            for (int c = 0; c < 2; ++c)
            {
                const float x = in[c];
                float low = xLP[0][c].process(x);
                const float rest = xHP[0][c].process(x);
                float b2 = xLP[1][c].process(rest);
                const float rest2 = xHP[1][c].process(rest);
                const float b3 = xLP[2][c].process(rest2);
                const float b4 = xHP[2][c].process(rest2);
                low = apLP[0][c].process(low) + apHP[0][c].process(low);
                low = apLP[1][c].process(low) + apHP[1][c].process(low);
                b2 = apLP[2][c].process(b2) + apHP[2][c].process(b2);
                band[0][c] = low; band[1][c] = b2; band[2][c] = b3; band[3][c] = b4;
            }
            float outL = 0, outR = 0;
            for (int b = 0; b < 4; ++b)
            {
                const float g = comp[b].computeGain(band[b][0], band[b][1]);
                outL += band[b][0] * g; outR += band[b][1] * g;
            }
            L[i] = outL; R[i] = outR;
        }
    }

    // --- puissance (drive vers l'etage final) ---
    {
        const float t = v[P_LIM_ON] > 0.5f ? dbToGain(v[P_LIM_DRIVE]) : 1.0f;
        const float step = (t - driveGain) * invN;
        for (int i = 0; i < n; ++i) { driveGain += step; L[i] *= driveGain; R[i] *= driveGain; }
        driveGain = t;
    }

    // --- etage sur-echantillonne x4 : saturation, exciter, clipper ---
    {
        const bool satOn = v[P_SAT_ON] > 0.5f, clipOn = v[P_CLIP_ON] > 0.5f;
        // le limiteur passe aussi par le filtre a phase lineaire du sur-echantillonneur :
        // signal limite en bande avant la detection de crete vraie (aucune image pres de Nyquist)
        const bool limOn = v[P_LIM_ON] > 0.5f;
        const float osTarget = (satOn || clipOn || limOn) ? 1.0f : 0.0f;
        const float osStep = 1.0f / (float) (0.005 * sr);   // fondu 5 ms lors de l'activation

        const float d = v[P_SAT_DRIVE] / 100.0f;
        const float k = 1.0f + 3.0f * d;
        const float bias = v[P_SAT_WARMTH] / 100.0f * 0.3f;
        const float tb = std::tanh(k * bias);
        const float norm = 1.0f / (k * (1.0f - tb * tb));
        const float satMix = std::min(1.0f, d * 2.5f + bias);
        const float exc = v[P_EXCITER] / 100.0f;

        const float T = dbToGain(v[P_LIM_CEILING] + 0.5f);
        const float knee0 = T * (1.0f - 0.5f * v[P_CLIP_SOFT] / 100.0f);
        // drive du clipper : gain pousse dans un seuil fixe (plafond + 0,5 dB), le limiteur termine
        const float cg = dbToGain(v[P_CLIP_DRIVE]);

        float* io[2] = { L, R };
        for (int i = 0; i < n; ++i)
        {
            osMix = osTarget > osMix ? std::min(osTarget, osMix + osStep) : std::max(osTarget, osMix - osStep);
            for (int c = 0; c < 2; ++c)
            {
                const float x = io[c][i];
                float up[4];
                os[c].upsample(x, up);
                for (int p = 0; p < 4; ++p)
                {
                    float y = up[p];
                    if (satOn)
                    {
                        const float s = (std::tanh(k * (y + bias)) - tb) * norm;
                        y += (s - y) * satMix;
                        if (exc > 0.0f)
                        {
                            const float hp = excHp[c].process(y);
                            const float h = std::tanh(6.0f * hp) / 6.0f;
                            const float harm = excHp2[c].process(hp - h);
                            y += exc * (0.4f * hp + 3.0f * harm);
                        }
                    }
                    if (clipOn)
                    {
                        const float xin = y * cg;
                        const float yc = softClip(xin, T, knee0);
                        if (std::fabs(xin) > knee0)
                            blockClip = std::max(blockClip, gainToDb(std::fabs(xin) / std::max(std::fabs(yc), 1e-9f)));
                        y = yc;
                    }
                    up[p] = y;
                }
                const float wet = os[c].downsample(up);
                auto& dl = osDelay[c];
                const float dry = dl[(size_t) osDelayPos];
                dl[(size_t) osDelayPos] = x;
                float o = dry + (wet - dry) * osMix;
                if (satOn) o = dcBlock[c].process(o);
                io[c][i] = o;
            }
            osDelayPos = (osDelayPos + 1) % (int) osDelay[0].size();
        }
    }

    // --- limiteur True Peak (toujours dans la chaine : latence constante) ---
    float* chans[2] = { L, R };
    limiter.process(chans, 2, n);

    // --- gain de sortie ---
    {
        const float t = dbToGain(v[P_OUTPUT_GAIN]);
        const float step = (t - outGain) * invN;
        for (int i = 0; i < n; ++i) { outGain += step; L[i] *= outGain; R[i] *= outGain; }
        outGain = t;
    }
}

double FaderEngine::eqResponseDb(const ParamValues& v, double freq, double sampleRate)
{
    double db = 0;
    if (v[P_EQ_ON] > 0.5f)
    {
        const auto e = designEq(v, sampleRate);
        for (int b = 0; b < 8; ++b)
            if (e.active[b]) db += e.c[b].magnitudeDb(freq, sampleRate);
    }
    for (int s = 0; s < 2; ++s)
    {
        if (v[P_HPF_ON] > 0.5f) db += BiquadCoeffs::highPass(sampleRate, v[P_HPF_FREQ], kBw4Q[s]).magnitudeDb(freq, sampleRate);
        if (v[P_LPF_ON] > 0.5f) db += BiquadCoeffs::lowPass(sampleRate, v[P_LPF_FREQ], kBw4Q[s]).magnitudeDb(freq, sampleRate);
    }
    return db;
}

} // namespace faderfm
