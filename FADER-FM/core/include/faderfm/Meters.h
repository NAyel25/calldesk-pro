// FADER FM - mesures : sonie LUFS (ITU-R BS.1770-4 / EBU R128), RMS, crete, True Peak,
// plage de sonie (LRA, EBU Tech 3342), correlation stereo.
#pragma once

#include "faderfm/Biquad.h"
#include "faderfm/Oversampling.h"

#include <array>
#include <vector>

namespace faderfm
{

struct MeterReadings
{
    float momentaryLufs = -70, shortTermLufs = -70, integratedLufs = -70, lra = 0;
    float rmsDb[2] { -100, -100 };       // RMS 300 ms par canal (dBFS)
    float peakDb[2] { -100, -100 };      // crete echantillon (avec retour balistique)
    float truePeakDb[2] { -100, -100 };  // crete vraie instantanee (bloc)
    float truePeakMaxDb = -100;          // crete vraie maximale depuis la remise a zero
    float correlation = 1;               // +1 mono, 0 decorrele, -1 opposition de phase
};

class LoudnessMeter
{
public:
    // withTruePeak = false : mesure de sonie seule (economise le calcul de crete vraie)
    void prepare(double sampleRate, bool withTruePeak = true);
    void reset();                         // remet aussi a zero l'integre et le max
    void process(const float* l, const float* r, int numSamples);
    MeterReadings readings() const;

private:
    static constexpr int kHistBins = 1000;   // -70 .. +30 LUFS par pas de 0,1 LU
    static void histAdd(std::vector<double>& counts, std::vector<double>& sums, double power);
    static float gatedLoudness(const std::vector<double>& counts, const std::vector<double>& sums, float relGateLu);
    float loudnessRange() const;

    double sr = 44100;
    bool truePeakEnabled = true;
    Biquad kw[2][2];                     // [canal][etage]
    int blockLen = 4410, blockFill = 0;
    double blockAcc = 0;
    std::array<double, 30> blocks {};    // 30 blocs de 100 ms = 3 s
    int blockIdx = 0, blocksSeen = 0;
    std::vector<double> histCount, histSum, stCount, stSum;

    float rmsCoef = 0.999f, rmsPow[2] { 0, 0 };
    float peakEnv[2] { 0, 0 }, peakDecay = 0.9999f;
    TruePeakDetector tp[2];
    float tpBlock[2] { 0, 0 }, tpMax = 0;
    double corrLR = 0, corrLL = 1e-12, corrRR = 1e-12; float corrCoef = 0.999f;

    float momentary = -70, shortTerm = -70;
};

} // namespace faderfm
