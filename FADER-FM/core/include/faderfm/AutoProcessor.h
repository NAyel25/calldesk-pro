// FADER FM - AUTO PROCESSING : analyse du morceau et reglage automatique prudent.
//
// 1. Mesures : sonie integree (LUFS), True Peak, plage de sonie (LRA), facteur de crete (PLR),
//    equilibre spectral sur 6 bandes, correlation et largeur stereo, stereo dans le grave.
// 2. Decisions bornees (jamais de reglage extreme) : EQ correctif +/-3 dB maximum, compression
//    adaptee a la dynamique existante, largeur 90-115 %, basses mono, AGC.
// 3. Puissance (drive) calibree par traitement reel d'extraits et mesure LUFS en boucle.
#pragma once

#include "faderfm/Params.h"

#include <cstddef>
#include <functional>
#include <string>

namespace faderfm
{

struct TrackAnalysis
{
    float integratedLufs = -70, truePeakDb = -100, lra = 0, plr = 0;
    float correlation = 1, sideToMidDb = -100, lowSideToMidDb = -100;
    float bandDb[6] {};   // energie relative par bande : sub, grave, bas-med, med, presence, air
    double durationSeconds = 0;
};

struct AutoResult
{
    ParamValues values {};
    TrackAnalysis analysis;
    float expectedLufs = -70;      // sonie mesuree apres traitement (extraits)
    float expectedTruePeak = -100;
    std::string report;            // compte rendu en francais
};

TrackAnalysis analyseTrack(const float* left, const float* right, size_t numSamples, double sampleRate);

// progress : appele avec une valeur 0..1 ; renvoyer false pour annuler.
AutoResult autoProcess(const float* left, const float* right, size_t numSamples, double sampleRate,
                       float targetLufs = -11.0f,
                       const std::function<bool(float)>& progress = {});

} // namespace faderfm
