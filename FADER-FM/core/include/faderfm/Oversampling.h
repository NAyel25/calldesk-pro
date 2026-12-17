// FADER FM - sur-echantillonnage x4 (FIR polyphase a phase lineaire, fenetre de Kaiser)
// et detecteur de crete vraie (True Peak, inspire de l'ITU-R BS.1770-4 annexe 2).
#pragma once

#include <vector>

namespace faderfm
{

// Noyau FIR passe-bas a phase lineaire (sinc fenetre Kaiser).
std::vector<double> designKaiserLowpass(int length, double cutoffCyclesPerSample, double beta);

// Sur-echantillonneur x4 mono. Latence totale (montee + descente) = latencyBaseSamples().
class Oversampler4x
{
public:
    static constexpr int kFactor = 4;
    static constexpr int kTaps = 257;               // (kTaps-1)/4 = 64 echantillons de latence

    Oversampler4x();
    void reset();

    // 1 echantillon d'entree -> 4 echantillons sur-echantillonnes
    void upsample(float x, float* out4);
    // 4 echantillons sur-echantillonnes -> 1 echantillon
    float downsample(const float* in4);

    static int latencyBaseSamples() { return (kTaps - 1) / kFactor; }

private:
    std::vector<float> kernel;                    // kTaps coefficients
    std::vector<std::vector<float>> phases;       // kernel decompose en 4 phases (gain x4)
    int phaseLen = 0;

    std::vector<float> upHist;   // historique entree (double tampon)
    int upPos = 0;
    std::vector<float> downHist; // historique sur-echantillonne (double tampon)
    int downPos = 0;
};

// Estimateur de crete vraie : interpolation x8 (plus fine que le minimum ITU-R BS.1770, x4),
// coupure a Nyquist : plat jusqu'a ~0,92 x Nyquist, images au-dela de Nyquist rejetees.
// Latence = latencySamples().
class TruePeakDetector
{
public:
    static constexpr int kFactor = 8;
    static constexpr int kTaps = 8 * 64 + 1;       // 513 coefficients, 65 par phase

    TruePeakDetector();
    void reset();
    float process(float x);                        // renvoie la crete (lineaire) interpolee
    static constexpr int latencySamples() { return (kTaps - 1) / 2 / kFactor; }   // 32

private:
    std::vector<std::vector<float>> phases;
    int phaseLen = 0;
    std::vector<float> hist;
    int pos = 0;
};

} // namespace faderfm
