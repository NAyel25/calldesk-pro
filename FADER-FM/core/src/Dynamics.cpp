#include "faderfm/Dynamics.h"

namespace faderfm
{

void TruePeakLimiter::prepare(double sampleRate, int numChannels)
{
    sr = sampleRate;
    lookahead = std::max(8, (int) std::lround(0.0015 * sr));   // 1,5 ms d'anticipation
    detectors.assign((size_t) numChannels, TruePeakDetector());
    delayLen = latencySamples();   // lecture avant ecriture => retard exact = latence
    delay.assign((size_t) numChannels, std::vector<float>((size_t) delayLen, 0.0f));
    dqVal.assign((size_t) lookahead + 2, 1.0f);
    dqIdx.assign((size_t) lookahead + 2, 0);
    avgRing.assign((size_t) lookahead, 1.0f);
    reset();
}

void TruePeakLimiter::reset()
{
    for (auto& d : detectors) d.reset();
    for (auto& d : delay) std::fill(d.begin(), d.end(), 0.0f);
    std::fill(avgRing.begin(), avgRing.end(), 1.0f);
    delayPos = 0; dqHead = dqTail = 0; counter = 0; avgPos = 0;
    avgSum = lookahead; relEnv = 1.0f; lastGain = 1.0f; prevPeak = 0.0f;
}

void TruePeakLimiter::set(float ceilingDb, float releaseMs)
{
    // marge interne de 0,1 dB : l'estimation x4 peut sous-estimer tres legerement la crete reelle
    ceiling = dbToGain(ceilingDb - 0.1f);
    relCoef = timeToCoeff(releaseMs, sr);
}

void TruePeakLimiter::process(float* const* ch, int numChannels, int numSamples)
{
    const int dqCap = lookahead + 2;
    const float hardCeil = dbToGain(gainToDb(ceiling) + 0.1f);

    for (int i = 0; i < numSamples; ++i)
    {
        // 1) crete vraie de l'entree (tous canaux)
        float pk = 0.0f;
        for (int c = 0; c < numChannels; ++c)
            pk = std::max(pk, detectors[(size_t) c].process(ch[c][i]));
        const float peak = std::max(pk, prevPeak);   // couvre l'intervalle entre deux sorties
        prevPeak = pk;
        const float req = (enabled && peak > ceiling) ? ceiling / peak : 1.0f;

        // 2) minimum glissant sur "lookahead" echantillons (file monotone : valeur + indice)
        while (dqHead != dqTail)
        {
            const int last = (dqTail - 1 + dqCap) % dqCap;
            if (dqVal[(size_t) last] >= req) dqTail = last; else break;
        }
        dqVal[(size_t) dqTail] = req;
        dqIdx[(size_t) dqTail] = counter;
        dqTail = (dqTail + 1) % dqCap;
        while (counter - dqIdx[(size_t) dqHead] >= lookahead) dqHead = (dqHead + 1) % dqCap;
        const float held = dqVal[(size_t) dqHead];
        ++counter;

        // 3) relachement exponentiel (attaque instantanee sur la valeur maintenue)
        relEnv = held < relEnv ? held : held + relCoef * (relEnv - held);

        // 4) moyenne glissante sur la fenetre d'anticipation -> attaque douce, sans clic
        avgSum += relEnv - avgRing[(size_t) avgPos];
        avgRing[(size_t) avgPos] = relEnv;
        avgPos = (avgPos + 1) % lookahead;
        const float g = (float) std::min(1.0, avgSum / lookahead);
        lastGain = g;

        // 5) audio retarde * gain, puis garde-fou
        for (int c = 0; c < numChannels; ++c)
        {
            auto& d = delay[(size_t) c];
            const float delayed = d[(size_t) delayPos];
            d[(size_t) delayPos] = ch[c][i];
            ch[c][i] = enabled ? std::clamp(delayed * g, -hardCeil, hardCeil) : delayed * g;
        }
        delayPos = (delayPos + 1) % delayLen;
    }
}

} // namespace faderfm
