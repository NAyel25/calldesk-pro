#include "faderfm/Oversampling.h"
#include "faderfm/Biquad.h"

#include <algorithm>
#include <cmath>

namespace faderfm
{

static double besselI0(double x)
{
    double sum = 1.0, term = 1.0;
    const double q = x * x / 4.0;
    for (int k = 1; k < 50; ++k)
    {
        term *= q / (double) (k * k);
        sum += term;
        if (term < sum * 1e-16) break;
    }
    return sum;
}

std::vector<double> designKaiserLowpass(int length, double fc, double beta)
{
    std::vector<double> h ((size_t) length);
    const double centre = (length - 1) / 2.0;
    const double i0b = besselI0(beta);
    double sum = 0;
    for (int n = 0; n < length; ++n)
    {
        const double t = n - centre;
        const double sinc = t == 0 ? 2 * fc : std::sin(2 * kPi * fc * t) / (kPi * t);
        const double r = t / centre;
        const double w = besselI0(beta * std::sqrt(std::max(0.0, 1 - r * r))) / i0b;
        h[(size_t) n] = sinc * w;
        sum += h[(size_t) n];
    }
    for (auto& v : h) v /= sum;   // gain unitaire en continu
    return h;
}

// --------------------------------------------------------------------------------------
Oversampler4x::Oversampler4x()
{
    const auto h = designKaiserLowpass(kTaps, 0.115, 8.0);
    kernel.assign(h.begin(), h.end());

    phaseLen = (kTaps + kFactor - 1) / kFactor;
    phases.assign(kFactor, std::vector<float>((size_t) phaseLen, 0.0f));
    for (int i = 0; i < kTaps; ++i)
        phases[(size_t) (i % kFactor)][(size_t) (i / kFactor)] = (float) (h[(size_t) i] * kFactor);

    reset();
}

void Oversampler4x::reset()
{
    upHist.assign((size_t) phaseLen * 2, 0.0f);
    upPos = 0;
    downHist.assign((size_t) kTaps * 2, 0.0f);
    downPos = 0;
}

void Oversampler4x::upsample(float x, float* out4)
{
    // historique : upHist[upPos .. upPos+phaseLen-1] = x[n], x[n-1], ...
    upPos = (upPos == 0 ? phaseLen : upPos) - 1;
    upHist[(size_t) upPos] = x;
    upHist[(size_t) (upPos + phaseLen)] = x;
    const float* hp = upHist.data() + upPos;

    for (int p = 0; p < kFactor; ++p)
    {
        const float* c = phases[(size_t) p].data();
        float acc = 0;
        for (int k = 0; k < phaseLen; ++k)
            acc += c[k] * hp[k];
        out4[p] = acc;
    }
}

float Oversampler4x::downsample(const float* in4)
{
    // On calcule la sortie juste apres l'echantillon de phase 0 : latence entiere exacte.
    auto push = [this] (float v)
    {
        downPos = (downPos == 0 ? kTaps : downPos) - 1;
        downHist[(size_t) downPos] = v;
        downHist[(size_t) (downPos + kTaps)] = v;
    };

    push(in4[0]);
    const float* hp = downHist.data() + downPos;
    const float* c = kernel.data();
    float acc = 0;
    for (int k = 0; k < kTaps; ++k)
        acc += c[k] * hp[k];

    for (int p = 1; p < kFactor; ++p)
        push(in4[p]);
    return acc;
}

// --------------------------------------------------------------------------------------
TruePeakDetector::TruePeakDetector()
{
    const auto h = designKaiserLowpass(kTaps, 0.5 / kFactor, 8.0);
    phaseLen = (kTaps + kFactor - 1) / kFactor;
    phases.assign(kFactor, std::vector<float>((size_t) phaseLen, 0.0f));
    for (int i = 0; i < kTaps; ++i)
        phases[(size_t) (i % kFactor)][(size_t) (i / kFactor)] = (float) (h[(size_t) i] * kFactor);
    reset();
}

void TruePeakDetector::reset()
{
    hist.assign((size_t) phaseLen * 2, 0.0f);
    pos = 0;
}

float TruePeakDetector::process(float x)
{
    pos = (pos == 0 ? phaseLen : pos) - 1;
    hist[(size_t) pos] = x;
    hist[(size_t) (pos + phaseLen)] = x;
    const float* hp = hist.data() + pos;

    float peak = 0;
    for (int p = 0; p < kFactor; ++p)
    {
        const float* c = phases[(size_t) p].data();
        float acc = 0;
        for (int k = 0; k < phaseLen; ++k)
            acc += c[k] * hp[k];
        peak = std::max(peak, std::fabs(acc));
    }
    return peak;
}

} // namespace faderfm
