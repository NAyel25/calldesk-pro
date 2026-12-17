// FADER FM - filtres biquad (formules RBJ "Audio EQ Cookbook"),
// structure Transposed Direct Form II en double precision (stable aux basses frequences).
#pragma once

#include <cmath>

namespace faderfm
{

constexpr double kPi = 3.14159265358979323846;

inline float dbToGain(float db) { return std::pow(10.0f, db * 0.05f); }
inline float gainToDb(float g, float floorDb = -120.0f)
{
    return g > 0.0f ? std::fmax(20.0f * std::log10(g), floorDb) : floorDb;
}

struct BiquadCoeffs
{
    double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;

    static BiquadCoeffs identity() { return {}; }

    static double clampFreq(double f, double sr) { return std::fmin(std::fmax(f, 1.0), sr * 0.49); }

    static BiquadCoeffs normalise(double b0, double b1, double b2, double a0, double a1, double a2)
    {
        BiquadCoeffs c;
        c.b0 = b0 / a0; c.b1 = b1 / a0; c.b2 = b2 / a0;
        c.a1 = a1 / a0; c.a2 = a2 / a0;
        return c;
    }

    static BiquadCoeffs lowPass(double sr, double f, double q)
    {
        const double w = 2 * kPi * clampFreq(f, sr) / sr, cw = std::cos(w), al = std::sin(w) / (2 * q);
        return normalise((1 - cw) / 2, 1 - cw, (1 - cw) / 2, 1 + al, -2 * cw, 1 - al);
    }

    static BiquadCoeffs highPass(double sr, double f, double q)
    {
        const double w = 2 * kPi * clampFreq(f, sr) / sr, cw = std::cos(w), al = std::sin(w) / (2 * q);
        return normalise((1 + cw) / 2, -(1 + cw), (1 + cw) / 2, 1 + al, -2 * cw, 1 - al);
    }

    static BiquadCoeffs peak(double sr, double f, double q, double gainDb)
    {
        const double A = std::pow(10.0, gainDb / 40.0);
        const double w = 2 * kPi * clampFreq(f, sr) / sr, cw = std::cos(w), al = std::sin(w) / (2 * q);
        return normalise(1 + al * A, -2 * cw, 1 - al * A, 1 + al / A, -2 * cw, 1 - al / A);
    }

    static BiquadCoeffs lowShelf(double sr, double f, double q, double gainDb)
    {
        const double A = std::pow(10.0, gainDb / 40.0);
        const double w = 2 * kPi * clampFreq(f, sr) / sr, cw = std::cos(w), al = std::sin(w) / (2 * q);
        const double sA = 2 * std::sqrt(A) * al;
        return normalise(A * ((A + 1) - (A - 1) * cw + sA),
                         2 * A * ((A - 1) - (A + 1) * cw),
                         A * ((A + 1) - (A - 1) * cw - sA),
                         (A + 1) + (A - 1) * cw + sA,
                         -2 * ((A - 1) + (A + 1) * cw),
                         (A + 1) + (A - 1) * cw - sA);
    }

    static BiquadCoeffs highShelf(double sr, double f, double q, double gainDb)
    {
        const double A = std::pow(10.0, gainDb / 40.0);
        const double w = 2 * kPi * clampFreq(f, sr) / sr, cw = std::cos(w), al = std::sin(w) / (2 * q);
        const double sA = 2 * std::sqrt(A) * al;
        return normalise(A * ((A + 1) + (A - 1) * cw + sA),
                         -2 * A * ((A - 1) + (A + 1) * cw),
                         A * ((A + 1) + (A - 1) * cw - sA),
                         (A + 1) - (A - 1) * cw + sA,
                         2 * ((A - 1) - (A + 1) * cw),
                         (A + 1) - (A - 1) * cw - sA);
    }

    // Filtre du premier ordre (passe-haut), utile pour bloquer le continu.
    static BiquadCoeffs highPass1(double sr, double f)
    {
        const double k = std::tan(kPi * clampFreq(f, sr) / sr);
        return normalise(1, -1, 0, 1 + k, k - 1, 0);
    }

    // Reponse en amplitude (dB) a la frequence f, pour l'affichage des courbes.
    double magnitudeDb(double f, double sr) const
    {
        const double w = 2 * kPi * f / sr;
        const double cr1 = std::cos(w), ci1 = -std::sin(w), cr2 = std::cos(2 * w), ci2 = -std::sin(2 * w);
        const double nr = b0 + b1 * cr1 + b2 * cr2, ni = b1 * ci1 + b2 * ci2;
        const double dr = 1 + a1 * cr1 + a2 * cr2, di = a1 * ci1 + a2 * ci2;
        const double m = std::sqrt((nr * nr + ni * ni) / (dr * dr + di * di));
        return 20 * std::log10(std::fmax(m, 1e-12));
    }
};

class Biquad
{
public:
    void setCoeffs(const BiquadCoeffs& c) { k = c; }
    const BiquadCoeffs& coeffs() const { return k; }
    void reset() { z1 = z2 = 0; }

    inline float process(float xIn)
    {
        const double x = xIn;
        const double y = k.b0 * x + z1;
        z1 = k.b1 * x - k.a1 * y + z2;
        z2 = k.b2 * x - k.a2 * y;
        return (float) y;
    }

    // Anti-denormaux : appele une fois par bloc.
    void flushDenormals()
    {
        if (std::fabs(z1) < 1e-25) z1 = 0;
        if (std::fabs(z2) < 1e-25) z2 = 0;
    }

private:
    BiquadCoeffs k;
    double z1 = 0, z2 = 0;
};

// Filtre Linkwitz-Riley 4e ordre (deux Butterworth 2e ordre en cascade).
// Somme LP + HP = passe-tout : reconstruction a plat, sans trou de phase.
class LinkwitzRiley4
{
public:
    enum Type { LowPass, HighPass };

    void set(Type t, double sr, double f)
    {
        const auto c = t == LowPass ? BiquadCoeffs::lowPass(sr, f, 0.70710678118654752)
                                    : BiquadCoeffs::highPass(sr, f, 0.70710678118654752);
        s1.setCoeffs(c); s2.setCoeffs(c);
    }
    void reset() { s1.reset(); s2.reset(); }
    inline float process(float x) { return s2.process(s1.process(x)); }
    void flushDenormals() { s1.flushDenormals(); s2.flushDenormals(); }

private:
    Biquad s1, s2;
};

} // namespace faderfm
