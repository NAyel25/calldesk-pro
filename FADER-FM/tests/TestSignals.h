// Signaux de test : morceau synthetique "musical" (kick, basse, accords, charley, voix formantee).
#pragma once

#include <cmath>
#include <cstdint>
#include <cstdio>
#include <random>
#include <string>
#include <vector>

namespace testsig
{

struct Stereo { std::vector<float> l, r; double sr = 44100; size_t size() const { return l.size(); } };

inline Stereo synthMusic(double seconds, double sr = 44100, float levelDb = -14.0f, unsigned seed = 1)
{
    const double pi = 3.14159265358979323846;
    const size_t n = (size_t) (seconds * sr);
    Stereo s; s.sr = sr; s.l.assign(n, 0.0f); s.r.assign(n, 0.0f);
    std::mt19937 rng (seed);
    std::uniform_real_distribution<float> uni (-1.0f, 1.0f);

    const double bpm = 95, beat = 60.0 / bpm;
    const double bassNotes[4] = { 55.0, 55.0, 49.0, 65.4 };
    const double chord[4][3] = { { 220, 261.6, 329.6 }, { 220, 261.6, 329.6 }, { 196, 246.9, 293.7 }, { 261.6, 329.6, 392 } };
    double hp1 = 0, hpPrev = 0, voicePhase = 0, f1s[2] {}, f2s[2] {}, f3s[2] {};

    auto formant = [&] (double x, double f, double bw, double* st)
    {
        const double r = std::exp(-pi * bw / sr), c = 2 * r * std::cos(2 * pi * f / sr);
        const double y = x + c * st[0] - r * r * st[1];
        st[1] = st[0]; st[0] = y;
        return y * (1 - r);
    };

    for (size_t i = 0; i < n; ++i)
    {
        const double t = (double) i / sr;
        const double tb = std::fmod(t, beat);
        const int bar = (int) (t / (beat * 4)) % 4;

        // kick
        const double kf = 50 + 90 * std::exp(-tb * 25);
        const double kick = std::sin(2 * pi * kf * tb) * std::exp(-tb * 8) * 0.9;
        // basse
        const double bf = bassNotes[bar];
        const double bass = (std::sin(2 * pi * bf * t) + 0.3 * std::sin(4 * pi * bf * t) + 0.1 * std::sin(6 * pi * bf * t)) * 0.35;
        // accords (partiels decroissants), stereo
        double cl = 0, cr = 0;
        for (int k = 0; k < 3; ++k)
            for (int h = 1; h <= 6; ++h)
            {
                const double f = chord[bar][k] * h * (1 + 0.002 * k);
                const double a = 0.05 / h;
                cl += a * std::sin(2 * pi * f * t + k);
                cr += a * std::sin(2 * pi * f * 1.003 * t + 2 * k);
            }
        // charley (bruit filtre) sur les croches
        const double th = std::fmod(t, beat / 2);
        const double noise = uni(rng);
        hp1 = 0.85 * (hp1 + noise - hpPrev); hpPrev = noise;
        const double hat = hp1 * (std::exp(-th * 40) * 1.2 + 0.06);   // charley + souffle "air" continu
        // "voix" : train d'impulsions 150 Hz + vibrato, 3 formants
        const double vf = 150 * (1 + 0.01 * std::sin(2 * pi * 5 * t));
        voicePhase += vf / sr; if (voicePhase >= 1) voicePhase -= 1;
        const double pulse = voicePhase < 0.05 ? 1.0 : -0.05;
        const double vEnv = (std::fmod(t, 2.0) < 1.6) ? 1.0 : 0.0;
        const double v = (formant(pulse, 700, 110, f1s) + 0.6 * formant(pulse, 1200, 120, f2s) + 0.4 * formant(pulse, 2600, 160, f3s)) * vEnv * 2.0;

        const double hatPan = 0.3 * std::sin(2 * pi * 0.25 * t);
        s.l[i] = (float) (kick + bass + cl + hat * (1 - hatPan) + v);
        s.r[i] = (float) (kick + bass + cr + hat * (1 + hatPan) + v);
    }

    // normalisation RMS
    double p = 0;
    for (size_t i = 0; i < n; ++i) p += 0.5 * ((double) s.l[i] * s.l[i] + (double) s.r[i] * s.r[i]);
    const double rms = std::sqrt(p / (double) n);
    const double g = std::pow(10.0, levelDb / 20.0) / std::max(rms, 1e-9);
    for (size_t i = 0; i < n; ++i) { s.l[i] = (float) (s.l[i] * g); s.r[i] = (float) (s.r[i] * g); }
    return s;
}

inline void writeWav16(const std::string& path, const Stereo& s)
{
    FILE* f = std::fopen(path.c_str(), "wb");
    if (! f) return;
    const uint32_t n = (uint32_t) s.size(), sr = (uint32_t) s.sr, dataBytes = n * 4;
    auto w32 = [f] (uint32_t v) { std::fwrite(&v, 4, 1, f); };
    auto w16 = [f] (uint16_t v) { std::fwrite(&v, 2, 1, f); };
    std::fwrite("RIFF", 1, 4, f); w32(36 + dataBytes); std::fwrite("WAVEfmt ", 1, 8, f);
    w32(16); w16(1); w16(2); w32(sr); w32(sr * 4); w16(4); w16(16);
    std::fwrite("data", 1, 4, f); w32(dataBytes);
    for (uint32_t i = 0; i < n; ++i)
        for (const auto* ch : { &s.l, &s.r })
        {
            const float x = std::fmax(-1.0f, std::fmin(1.0f, (*ch)[i]));
            w16((uint16_t) (int16_t) std::lrint(x * 32767.0f));
        }
    std::fclose(f);
}

} // namespace testsig
