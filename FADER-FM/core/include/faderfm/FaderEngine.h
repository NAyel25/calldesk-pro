// FADER FM - moteur de traitement complet (stereo).
//
// Chaine :  Entree -> Passe-haut/Passe-bas -> AGC -> Egaliseur (5 bandes + 3 parametriques)
//           -> Stereo (largeur mono-compatible, basses mono, balance)
//           -> Compresseur 4 bandes (Linkwitz-Riley 4, phase coherente)
//           -> Puissance (drive) -> [x4 : Saturation -> Exciter -> Clipper doux]
//           -> Limiteur True Peak a anticipation -> Gain de sortie
//
// Latence constante (independante des modules actives) : latencySamples().
#pragma once

#include "faderfm/Biquad.h"
#include "faderfm/Dynamics.h"
#include "faderfm/Oversampling.h"
#include "faderfm/Params.h"

#include <atomic>
#include <vector>

namespace faderfm
{

struct EngineTelemetry
{
    float bandGrDb[4] { 0, 0, 0, 0 };   // reduction de gain par bande (dB, <= 0)
    float agcGainDb = 0;
    float clipDb = 0;                   // ecretage maximal du bloc (dB)
    float limiterGrDb = 0;
    float widthEffective = 1;           // largeur reellement appliquee (protection mono)
};

class FaderEngine
{
public:
    FaderEngine();

    void prepare(double sampleRate, int maxBlockSize);
    void reset();

    // A appeler avant process() (thread audio). Les valeurs sont lissees en interne.
    void setParameters(const ParamValues& values);

    // Traitement stereo en place.
    void process(float* left, float* right, int numSamples);

    int latencySamples() const;
    double sampleRate() const { return sr; }
    EngineTelemetry telemetry() const;

    // Courbe de reponse de l'egaliseur (pour l'affichage), en dB.
    static double eqResponseDb(const ParamValues& v, double freq, double sampleRate);

private:
    static constexpr int kChunk = 32;

    void updateSmoothed(bool snap);
    void updateFilters();
    void processChunk(float* l, float* r, int n);

    double sr = 44100;
    ParamValues target {}, cur {}, applied {};
    bool firstBlock = true;

    // Filtres coupe-bande
    Biquad hpf[2][2], lpf[2][2];
    // Egaliseur : 5 bandes fixes + 3 parametriques
    static constexpr int kEqBands = 8;
    Biquad eq[2][kEqBands];
    bool eqActive[kEqBands] {};

    AutoGain agc;

    // Stereo
    Biquad sideHpf[2];
    double corrLR = 0, corrLL = 1e-9, corrRR = 1e-9; float corrCoef = 0.999f;
    float widthSmoothed = 1.0f;

    // Multibande : 3 coupures LR4 + compensation passe-tout
    LinkwitzRiley4 xLP[3][2], xHP[3][2];
    // passe-tout de compensation (LP+HP LR4) : [0] graves @ coupure 2, [1] graves @ coupure 3,
    // [2] bas-mediums @ coupure 3  => toutes les bandes ont la meme phase, somme a plat.
    LinkwitzRiley4 apLP[3][2], apHP[3][2];
    Compressor comp[4];

    // Etage sur-echantillonne
    Oversampler4x os[2];
    std::vector<float> osDelay[2]; int osDelayPos = 0;   // chemin direct de meme latence
    float osMix = 0;                         // 0 = chemin direct, 1 = chemin sur-echantillonne
    Biquad excHp[2], excHp2[2];
    Biquad dcBlock[2];

    TruePeakLimiter limiter;

    // gains lisses (lineaires)
    float inGain = 1, outGain = 1, driveGain = 1, balL = 1, balR = 1;

    // telemetrie (lue par le fil de l'interface)
    std::atomic<float> tBand[4], tAgc, tClip, tLim, tWidth;
    float blockClip = 0;
};

} // namespace faderfm
