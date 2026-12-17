// FADER FM - processeurs de dynamique : compresseur (genou doux), AGC, limiteur True Peak.
#pragma once

#include "faderfm/Biquad.h"
#include "faderfm/Oversampling.h"

#include <algorithm>
#include <cmath>
#include <vector>

namespace faderfm
{

inline float timeToCoeff(float ms, double sr)
{
    if (ms <= 0.0f) return 0.0f;
    return (float) std::exp(-1.0 / (0.001 * ms * sr));
}

// ------------------------------------------------------------------------------------------
// Compresseur stereo lie (un detecteur pour L+R), detection crete/RMS hybride,
// calcul du gain en dB avec genou doux, lissage attaque/relachement sur la reduction.
class Compressor
{
public:
    struct Settings
    {
        float thresholdDb = -18, ratio = 2.5f, attackMs = 10, releaseMs = 150, kneeDb = 6, makeupDb = 0;
    };

    void prepare(double sampleRate) { sr = sampleRate; reset(); update(); }
    void reset() { envDb = 0; detPow = 0; }
    void setSettings(const Settings& s) { st = s; update(); }

    // Courbe statique : reduction de gain (dB, <= 0) pour un niveau d'entree en dB.
    static float gainComputer(float inDb, float thr, float ratio, float knee)
    {
        const float over = inDb - thr;
        const float slope = 1.0f - 1.0f / std::max(ratio, 1.0f);
        if (knee > 0.0f && 2.0f * std::fabs(over) <= knee)
        {
            const float t = over + knee * 0.5f;
            return -slope * t * t / (2.0f * knee);
        }
        return over > 0.0f ? -slope * over : 0.0f;
    }

    // Renvoie le gain lineaire a appliquer (makeup inclus) pour la paire L/R.
    inline float computeGain(float l, float r)
    {
        // detecteur : puissance lissee rapide (~5 ms) combinee a la crete -> reponse musicale
        const float p = std::max(l * l, r * r);
        detPow = p > detPow ? p : detPow * detCoef + p * (1.0f - detCoef);
        const float lvl = 0.5f * (std::sqrt(detPow) + std::sqrt(p));
        const float inDb = gainToDb(lvl, -100.0f);
        const float target = gainComputer(inDb, st.thresholdDb, st.ratio, st.kneeDb);

        // target <= 0 ; envDb suit target : attaque quand la reduction augmente
        const float c = target < envDb ? attCoef : relCoef;
        envDb = target + c * (envDb - target);
        return dbToGain(envDb + st.makeupDb);
    }

    float currentReductionDb() const { return envDb; }

private:
    void update()
    {
        attCoef = timeToCoeff(st.attackMs, sr);
        relCoef = timeToCoeff(st.releaseMs, sr);
        detCoef = timeToCoeff(5.0f, sr);
    }

    Settings st;
    double sr = 44100;
    float attCoef = 0, relCoef = 0, detCoef = 0;
    float envDb = 0, detPow = 0;
};

// ------------------------------------------------------------------------------------------
// Controle automatique de gain : ramene doucement le niveau moyen vers une cible,
// avec porte (gel du gain dans les silences) et gain borne. Evite le "pompage".
class AutoGain
{
public:
    void prepare(double sampleRate) { sr = sampleRate; reset(); }
    void reset() { pow = 1e-6f; gainDb = 0; }
    void set(float targetDb, float speedSeconds, float maxGainDb)
    {
        target = targetDb; maxGain = maxGainDb;
        powCoef = timeToCoeff(400.0f, sr);                       // fenetre de mesure ~400 ms
        // vitesse : nombre de dB par seconde maximum
        slewPerSample = (float) (6.0 / (std::max(0.5f, speedSeconds) * sr));
    }

    inline float computeGain(float l, float r)
    {
        const float p = 0.5f * (l * l + r * r);
        pow = powCoef * pow + (1.0f - powCoef) * p;
        const float lvl = 10.0f * std::log10(pow + 1e-12f);

        if (lvl > target - 30.0f)  // porte : on ne remonte pas le silence / les fins de morceau
        {
            const float desired = std::clamp(target - lvl, -maxGain - 6.0f, maxGain);
            const float diff = desired - gainDb;
            gainDb += std::clamp(diff, -slewPerSample, slewPerSample);
        }
        return dbToGain(gainDb);
    }

    float currentGainDb() const { return gainDb; }

private:
    double sr = 44100;
    float target = -18, maxGain = 6, powCoef = 0.999f, slewPerSample = 1e-5f;
    float pow = 1e-6f, gainDb = 0;
};

// ------------------------------------------------------------------------------------------
// Limiteur True Peak a anticipation (look-ahead).
// - detection de crete vraie (interpolation x4)
// - maintien du minimum sur la fenetre d'anticipation + moyenne glissante
//   => le gain atteint toujours la valeur requise AVANT l'arrivee de la crete, sans clic.
// - garde-fou final : ecretage dur au plafond (n'agit qu'en cas extreme).
class TruePeakLimiter
{
public:
    void prepare(double sampleRate, int numChannels);
    void reset();
    void set(float ceilingDb, float releaseMs);
    // Desactive : simple ligne de retard (latence constante, aucune modification du signal).
    void setEnabled(bool e) { enabled = e; }

    // Traite en place des pointeurs de canaux (1 ou 2 canaux).
    void process(float* const* ch, int numChannels, int numSamples);

    int latencySamples() const { return lookahead - 1 + TruePeakDetector::latencySamples(); }
    float currentReductionDb() const { return gainToDb(lastGain); }

private:
    double sr = 44100;
    int lookahead = 64;
    float ceiling = 0.89f, relCoef = 0.999f;

    std::vector<TruePeakDetector> detectors;
    std::vector<std::vector<float>> delay;   // ligne de retard audio par canal
    int delayPos = 0, delayLen = 0;

    // minimum glissant (file monotone) sur les gains requis
    std::vector<float> dqVal; std::vector<long long> dqIdx; int dqHead = 0, dqTail = 0; long long counter = 0;
    std::vector<float> avgRing; int avgPos = 0; double avgSum = 0;
    float relEnv = 1.0f, lastGain = 1.0f, prevPeak = 0.0f;
    bool enabled = true;
};

} // namespace faderfm
