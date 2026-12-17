#include "faderfm/Meters.h"
#include "faderfm/Dynamics.h"

#include <algorithm>
#include <cmath>

namespace faderfm
{

static double powerToLufs(double p) { return p > 0 ? -0.691 + 10.0 * std::log10(p) : -200.0; }

void LoudnessMeter::prepare(double sampleRate, bool withTruePeak)
{
    sr = sampleRate;
    truePeakEnabled = withTruePeak;

    // Filtre de ponderation K (formules generales valables a toute frequence d'echantillonnage)
    {
        const double f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
        const double K = std::tan(kPi * f0 / sr), Vh = std::pow(10.0, G / 20.0), Vb = std::pow(Vh, 0.4996667741545416);
        const double a0 = 1 + K / Q + K * K;
        BiquadCoeffs c;
        c.b0 = (Vh + Vb * K / Q + K * K) / a0;
        c.b1 = 2 * (K * K - Vh) / a0;
        c.b2 = (Vh - Vb * K / Q + K * K) / a0;
        c.a1 = 2 * (K * K - 1) / a0;
        c.a2 = (1 - K / Q + K * K) / a0;
        kw[0][0].setCoeffs(c); kw[1][0].setCoeffs(c);
    }
    {
        const double f0 = 38.13547087602444, Q = 0.5003270373238773;
        const double K = std::tan(kPi * f0 / sr);
        const double a0 = 1 + K / Q + K * K;
        BiquadCoeffs c;
        c.b0 = 1; c.b1 = -2; c.b2 = 1;
        c.a1 = 2 * (K * K - 1) / a0;
        c.a2 = (1 - K / Q + K * K) / a0;
        kw[0][1].setCoeffs(c); kw[1][1].setCoeffs(c);
    }

    blockLen = std::max(1, (int) std::lround(sr * 0.1));
    rmsCoef = timeToCoeff(300.0f, sr);
    peakDecay = (float) std::pow(10.0, -20.0 / 20.0 / sr);   // retour de 20 dB/s
    corrCoef = timeToCoeff(300.0f, sr);
    reset();
}

void LoudnessMeter::reset()
{
    for (auto& c : kw) for (auto& f : c) f.reset();
    blockFill = 0; blockAcc = 0; blocks.fill(0); blockIdx = 0; blocksSeen = 0;
    histCount.assign(kHistBins, 0); histSum.assign(kHistBins, 0);
    stCount.assign(kHistBins, 0); stSum.assign(kHistBins, 0);
    rmsPow[0] = rmsPow[1] = 0; peakEnv[0] = peakEnv[1] = 0;
    tp[0].reset(); tp[1].reset(); tpBlock[0] = tpBlock[1] = 0; tpMax = 0;
    corrLR = 0; corrLL = corrRR = 1e-12;
    momentary = shortTerm = -70;
}

void LoudnessMeter::histAdd(std::vector<double>& counts, std::vector<double>& sums, double power)
{
    const double l = powerToLufs(power);
    if (l < -70.0) return;   // porte absolue
    const int bin = std::clamp((int) ((l + 70.0) * 10.0), 0, kHistBins - 1);
    counts[(size_t) bin] += 1;
    sums[(size_t) bin] += power;
}

float LoudnessMeter::gatedLoudness(const std::vector<double>& counts, const std::vector<double>& sums, float relGateLu)
{
    double n = 0, s = 0;
    for (int i = 0; i < kHistBins; ++i) { n += counts[(size_t) i]; s += sums[(size_t) i]; }
    if (n <= 0) return -70.0f;
    const double relGate = powerToLufs(s / n) + relGateLu;
    n = 0; s = 0;
    for (int i = 0; i < kHistBins; ++i)
    {
        const double binLufs = -70.0 + (i + 0.5) / 10.0;
        if (binLufs >= relGate) { n += counts[(size_t) i]; s += sums[(size_t) i]; }
    }
    return n > 0 ? (float) std::max(-70.0, powerToLufs(s / n)) : -70.0f;
}

float LoudnessMeter::loudnessRange() const
{
    double n = 0, s = 0;
    for (int i = 0; i < kHistBins; ++i) { n += stCount[(size_t) i]; s += stSum[(size_t) i]; }
    if (n < 2) return 0.0f;
    const double relGate = powerToLufs(s / n) - 20.0;
    const int firstBin = std::clamp((int) std::ceil((relGate + 70.0) * 10.0 - 0.5), 0, kHistBins);
    double total = 0;
    for (int i = firstBin; i < kHistBins; ++i) total += stCount[(size_t) i];
    if (total < 2) return 0.0f;
    auto percentile = [&] (double q)
    {
        double acc = 0;
        for (int i = firstBin; i < kHistBins; ++i) { acc += stCount[(size_t) i]; if (acc >= q * total) return -70.0 + (i + 0.5) / 10.0; }
        return 30.0;
    };
    return (float) (percentile(0.95) - percentile(0.10));
}

void LoudnessMeter::process(const float* l, const float* r, int numSamples)
{
    const float* in[2] { l, r != nullptr ? r : l };
    tpBlock[0] = tpBlock[1] = 0;

    for (int i = 0; i < numSamples; ++i)
    {
        double sum = 0;
        for (int c = 0; c < 2; ++c)
        {
            const float x = in[c][i];
            const float y = kw[c][1].process(kw[c][0].process(x));
            sum += (double) y * y;

            rmsPow[c] = rmsCoef * rmsPow[c] + (1 - rmsCoef) * x * x;
            const float ax = std::fabs(x);
            peakEnv[c] = ax > peakEnv[c] ? ax : peakEnv[c] * peakDecay;
            if (truePeakEnabled) tpBlock[c] = std::max(tpBlock[c], tp[c].process(x));
        }
        const double L = in[0][i], R = in[1][i];
        corrLR = corrCoef * corrLR + (1 - corrCoef) * L * R;
        corrLL = corrCoef * corrLL + (1 - corrCoef) * L * L;
        corrRR = corrCoef * corrRR + (1 - corrCoef) * R * R;

        blockAcc += sum;
        if (++blockFill >= blockLen)
        {
            blocks[(size_t) blockIdx] = blockAcc / blockLen;
            blockIdx = (blockIdx + 1) % (int) blocks.size();
            ++blocksSeen;
            blockAcc = 0; blockFill = 0;

            double m = 0;   // 400 ms = 4 derniers blocs
            for (int k = 1; k <= 4; ++k) m += blocks[(size_t) ((blockIdx - k + 30) % 30)];
            m /= 4;
            double st = 0;  // 3 s = 30 blocs
            for (double b : blocks) st += b;
            st /= 30;

            momentary = (float) std::max(-70.0, powerToLufs(m));
            if (blocksSeen >= 4) histAdd(histCount, histSum, m);   // blocs de 400 ms, recouvrement 75 %
            shortTerm = blocksSeen >= 30 ? (float) std::max(-70.0, powerToLufs(st)) : momentary;
            if (blocksSeen >= 30) histAdd(stCount, stSum, st);
        }
    }
    for (int c = 0; c < 2; ++c) { kw[c][0].flushDenormals(); kw[c][1].flushDenormals(); }
    tpMax = std::max({ tpMax, tpBlock[0], tpBlock[1] });
}

MeterReadings LoudnessMeter::readings() const
{
    MeterReadings m;
    m.momentaryLufs = momentary;
    m.shortTermLufs = shortTerm;
    m.integratedLufs = gatedLoudness(histCount, histSum, -10.0f);
    m.lra = loudnessRange();
    for (int c = 0; c < 2; ++c)
    {
        m.rmsDb[c] = 10.0f * std::log10(rmsPow[c] + 1e-12f);
        m.peakDb[c] = gainToDb(peakEnv[c]);
        m.truePeakDb[c] = gainToDb(tpBlock[c]);
    }
    m.truePeakMaxDb = gainToDb(tpMax);
    m.correlation = (float) (corrLR / std::sqrt(corrLL * corrRR));
    return m;
}

} // namespace faderfm
