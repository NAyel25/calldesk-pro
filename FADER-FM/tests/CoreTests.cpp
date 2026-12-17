// FADER FM - tests du moteur DSP (sans JUCE).
// Verifie des proprietes MESURABLES : transparence, reponse a plat des filtres de coupure,
// respect du plafond True Peak, calibration LUFS, effet reel de chaque reglage, auto-processing.

#include "TestSignals.h"

#include "faderfm/AutoProcessor.h"
#include "faderfm/FaderEngine.h"
#include "faderfm/Meters.h"
#include "faderfm/Oversampling.h"
#include "faderfm/Presets.h"

#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

using namespace faderfm;
using testsig::Stereo;

static int failures = 0, checks = 0;
#define CHECK(cond, ...) do { ++checks; if (! (cond)) { ++failures; std::printf("  ECHEC: "); std::printf(__VA_ARGS__); std::printf("  [%s:%d]\n", __FILE__, __LINE__); } } while (0)

static Stereo runEngine(const Stereo& in, const ParamValues& v, int block = 512, int* latencyOut = nullptr)
{
    FaderEngine e;
    e.prepare(in.sr, block);
    e.setParameters(v);
    Stereo out = in;
    for (size_t pos = 0; pos < in.size(); pos += (size_t) block)
    {
        const int len = (int) std::min<size_t>((size_t) block, in.size() - pos);
        e.process(out.l.data() + pos, out.r.data() + pos, len);
    }
    if (latencyOut) *latencyOut = e.latencySamples();
    return out;
}

static MeterReadings measure(const Stereo& s, size_t from = 0)
{
    LoudnessMeter m; m.prepare(s.sr);
    m.process(s.l.data() + from, s.r.data() + from, (int) (s.size() - from));
    return m.readings();
}

// crete vraie de reference : interpolation x16 (independante du detecteur du limiteur)
static float referenceTruePeakDb(const Stereo& s, size_t from)
{
    // filtre long (2049 coefficients) : plat jusqu'a ~0,91 x Nyquist et sans image au-dela
    const int up = 16, perPhase = 128, taps = up * perPhase + 1;
    const auto h = designKaiserLowpass(taps, 0.5 / up * 0.955, 10.0);
    float peak = 0;
    for (const auto* ch : { &s.l, &s.r })
        for (size_t n = from + perPhase; n < s.size(); ++n)
            for (int p = 0; p < up; ++p)
            {
                double acc = 0;
                for (int k = 0; k < perPhase; ++k)
                {
                    const int idx = p + k * up;
                    acc += h[(size_t) idx] * (*ch)[n - (size_t) k];
                }
                peak = std::max(peak, (float) std::fabs(acc * up));
            }
    return 20.0f * std::log10(std::max(peak, 1e-9f));
}

static double diffEnergyDb(const Stereo& a, const Stereo& b, size_t from)
{
    double d = 0, ref = 0;
    for (size_t i = from; i < a.size(); ++i)
    {
        d += std::pow(a.l[i] - b.l[i], 2) + std::pow(a.r[i] - b.r[i], 2);
        ref += (double) a.l[i] * a.l[i] + (double) a.r[i] * a.r[i];
    }
    return 10 * std::log10(std::max(d, 1e-30) / std::max(ref, 1e-30));
}

static Stereo sine(double f, double seconds, float amp, double sr = 44100)
{
    Stereo s; s.sr = sr;
    const size_t n = (size_t) (seconds * sr);
    s.l.resize(n); s.r.resize(n);
    for (size_t i = 0; i < n; ++i) s.l[i] = s.r[i] = (float) (amp * std::sin(2 * 3.14159265358979 * f * (double) i / sr));
    return s;
}

static void testOversampler()
{
    std::printf("[1] Sur-echantillonneur x4 : transparence\n");
    Oversampler4x os;
    const int lat = Oversampler4x::latencyBaseSamples();
    const auto s = sine(1000, 0.5, 0.5f);
    std::vector<float> out (s.size());
    for (size_t i = 0; i < s.size(); ++i) { float u[4]; os.upsample(s.l[i], u); out[i] = os.downsample(u); }
    double err = 0, ref = 0;
    for (size_t i = 2000; i < s.size(); ++i) { err += std::pow(out[i] - s.l[i - (size_t) lat], 2); ref += std::pow(s.l[i - (size_t) lat], 2); }
    const double db = 10 * std::log10(err / ref);
    std::printf("    erreur de reconstruction 1 kHz : %.1f dB\n", db);
    CHECK(db < -80, "reconstruction %.1f dB", db);
}

static void testLoudnessCalibration()
{
    std::printf("[2] Calibration LUFS (BS.1770)\n");
    // sinus 1 kHz -20 dBFS sur les deux canaux : sonie attendue ~ -20 + 3.01 - 3.01 = -20 LUFS (+/-0.3)
    const auto s = sine(997, 10, (float) std::pow(10, -20 / 20.0) * std::sqrt(2.0f) / std::sqrt(2.0f));
    const auto m = measure(s);
    // 2 canaux de puissance 0.5*A^2 : -0.691 + 10log10(2 * 0.5 * A^2 * Kgain)
    std::printf("    sinus 997 Hz -20 dBFS stereo : integre %.2f LUFS, crete vraie %.2f dBTP\n", m.integratedLufs, m.truePeakMaxDb);
    CHECK(std::fabs(m.integratedLufs - (-20.0f)) < 0.35f, "LUFS %.2f", m.integratedLufs);
    CHECK(std::fabs(m.truePeakMaxDb - (-20.0f)) < 0.2f, "TP %.2f", m.truePeakMaxDb);
}

static void testOriginalTransparent()
{
    std::printf("[3] Preset ORIGINAL : signal intact (retarde de la latence)\n");
    const auto in = testsig::synthMusic(4, 44100, -14);
    int lat = 0;
    const auto out = runEngine(in, factoryPresets()[(size_t) findFactoryPreset("ORIGINAL")].values, 512, &lat);
    double maxErr = 0;
    for (size_t i = (size_t) lat; i < in.size(); ++i)
        maxErr = std::max({ maxErr, (double) std::fabs(out.l[i] - in.l[i - (size_t) lat]), (double) std::fabs(out.r[i] - in.r[i - (size_t) lat]) });
    std::printf("    latence %d echantillons (%.2f ms), erreur max %.2e\n", lat, lat / 44.1, maxErr);
    CHECK(maxErr < 1e-6, "erreur %.3e", maxErr);
}

static void testCrossoverFlat()
{
    std::printf("[4] Compresseur multibande neutre : reponse a plat (pas de probleme de phase)\n");
    auto v = factoryPresets()[(size_t) findFactoryPreset("ORIGINAL")].values;
    v[P_MB_ON] = 1;
    for (int b = 0; b < 4; ++b) { v[(size_t) (P_B1_RATIO + 6 * b)] = 1; v[(size_t) (P_B1_MAKEUP + 6 * b)] = 0; }
    float worst = 0;
    for (double f : { 40.0, 100.0, 120.0, 500.0, 900.0, 2000.0, 5000.0, 9000.0, 15000.0 })
    {
        const auto in = sine(f, 1.0, 0.3f);
        const auto out = runEngine(in, v);
        const auto a = measure(in, 22050), b = measure(out, 22050);
        const float d = b.rmsDb[0] - a.rmsDb[0];
        worst = std::max(worst, std::fabs(d));
    }
    std::printf("    ecart max de niveau 40 Hz - 15 kHz : %.3f dB\n", worst);
    CHECK(worst < 0.05f, "ecart %.3f dB", worst);
}

static void testPresets()
{
    std::printf("[5] Presets sur morceau synthetique : True Peak, sonie, stabilite\n");
    const auto in = testsig::synthMusic(12, 44100, -20);
    const auto inM = measure(in);
    std::printf("    entree : %.1f LUFS, %.1f dBTP\n", inM.integratedLufs, inM.truePeakMaxDb);
    for (const auto& p : factoryPresets())
    {
        int lat = 0;
        const auto out = runEngine(in, p.values, 512, &lat);
        bool finite = true;
        for (size_t i = 0; i < out.size(); ++i) if (! std::isfinite(out.l[i]) || ! std::isfinite(out.r[i])) { finite = false; break; }
        const auto m = measure(out, (size_t) lat);
        const float tpRef = referenceTruePeakDb(out, (size_t) lat);
        std::printf("    %-17s %6.1f LUFS  TP %6.2f dBTP (ref x16 %6.2f)  LRA %4.1f  corr %.2f\n",
                    p.name.c_str(), m.integratedLufs, m.truePeakMaxDb, tpRef, m.lra, m.correlation);
        CHECK(finite, "%s : valeurs non finies", p.name.c_str());
        if (p.name != "ORIGINAL")
        {
            const float ceil = p.values[P_LIM_CEILING];
            CHECK(tpRef <= ceil + 0.1f, "%s : crete vraie %.2f > plafond %.1f", p.name.c_str(), tpRef, ceil);
            CHECK(m.integratedLufs > -16 && m.integratedLufs < -6, "%s : sonie %.1f hors plage", p.name.c_str(), m.integratedLufs);
        }
        testsig::writeWav16("out_" + p.name + ".wav", out);
    }
    testsig::writeWav16("in_test.wav", in);
}

static void testLimiterExtreme()
{
    std::printf("[6] Limiteur : signal tres chaud (+12 dB) et sinus proche de Nyquist\n");
    auto v = factoryPresets()[(size_t) findFactoryPreset("ORIGINAL")].values;
    v[P_LIM_ON] = 1; v[P_LIM_DRIVE] = 12; v[P_LIM_CEILING] = -1;
    const auto in = testsig::synthMusic(5, 44100, -10);
    int lat = 0;
    const auto out = runEngine(in, v, 256, &lat);
    const float tp = referenceTruePeakDb(out, (size_t) lat);
    std::printf("    musique +12 dB : crete vraie de reference %.2f dBTP\n", tp);
    CHECK(tp <= -0.9f, "TP %.2f", tp);

    // sinus 11025 Hz phase pi/4 : pics inter-echantillons de +3 dB
    Stereo s; s.sr = 44100; s.l.resize(44100); s.r.resize(44100);
    for (size_t i = 0; i < s.size(); ++i) s.l[i] = s.r[i] = (float) (0.99 * std::sin(2 * 3.14159265358979 * 11025.0 * (double) i / 44100 + 0.785398));
    v[P_LIM_DRIVE] = 0;
    const auto o2 = runEngine(s, v, 256, &lat);
    const float tp2 = referenceTruePeakDb(o2, (size_t) lat + 1000);
    std::printf("    sinus fs/4 (pics inter-echantillons) : %.2f dBTP\n", tp2);
    CHECK(tp2 <= -0.9f, "TP %.2f", tp2);
}

static void testEveryParameterIsAudible()
{
    std::printf("[7] Chaque reglage a un effet mesurable (preset RADIO FM, valeur min vs max)\n");
    const auto in = testsig::synthMusic(6, 44100, -20, 7);
    auto base = factoryPresets()[(size_t) findFactoryPreset("RADIO FM")].values;
    // les parametriques n'agissent que si leur gain est non nul
    base[P_PEQ1_GAIN] = 6; base[P_PEQ2_GAIN] = 6; base[P_PEQ3_GAIN] = 6;
    // un reglage de genou n'agit qu'autour du seuil : seuil des aigus rapproche du niveau reel de la bande
    base[P_B4_THR] = -36;
    int quiet = 0;
    for (int p = 0; p < P_NUM_PARAMS; ++p)
    {
        const auto& d = kParamDefs[(size_t) p];
        auto a = base, b = base;
        a[(size_t) p] = d.minValue; b[(size_t) p] = d.maxValue;
        // cas particuliers : on compare deux valeurs pertinentes
        if (p == P_LIM_CEILING || p == P_OUTPUT_GAIN) { a[(size_t) p] = -6; b[(size_t) p] = 0; }
        if (p == P_AGC_TARGET) { a[(size_t) p] = -28; b[(size_t) p] = -10; }
        const auto oa = runEngine(in, a), ob = runEngine(in, b);
        const double dd = diffEnergyDb(oa, ob, 88200);
        const bool ok = dd > -40.0;
        if (! ok) ++quiet;
        std::printf("    %-14s %7.1f dB %s\n", d.id, dd, ok ? "" : "  <- effet trop faible");
        CHECK(ok, "parametre %s sans effet mesurable (%.1f dB)", d.id, dd);
    }
    std::printf("    %d parametre(s) sans effet\n", quiet);
}

static void testAutoProcessing()
{
    std::printf("[8] AUTO PROCESSING : calibration de la sonie, reglages bornes\n");
    for (float lvl : { -30.0f, -20.0f, -11.0f })
    {
        const auto in = testsig::synthMusic(50, 44100, lvl, 3);
        const auto t0 = std::chrono::steady_clock::now();
        const auto r = autoProcess(in.l.data(), in.r.data(), in.size(), in.sr, -11.0f);
        const double secs = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
        int lat = 0;
        const auto out = runEngine(in, r.values, 512, &lat);
        const auto m = measure(out, (size_t) lat);
        std::printf("    entree RMS %5.1f dB -> estime %.1f LUFS, morceau complet %.1f LUFS, TP %.2f, drive %.1f dB (%.1f s)\n",
                    lvl, r.expectedLufs, m.integratedLufs, m.truePeakMaxDb, r.values[P_LIM_DRIVE], secs);
        CHECK(std::fabs(m.integratedLufs + 11.0f) < 1.5f, "sonie %.1f", m.integratedLufs);
        CHECK(m.truePeakMaxDb < -0.8f, "TP %.2f", m.truePeakMaxDb);
        for (int b = 0; b < 5; ++b) CHECK(std::fabs(r.values[(size_t) (P_EQ_LOW + b)]) <= 4.5f, "EQ extreme");
        CHECK(r.values[P_WIDTH] >= 90 && r.values[P_WIDTH] <= 115, "largeur extreme");
        if (lvl == -20.0f) std::printf("%s", r.report.c_str());
    }
}

static void testPerformance()
{
    std::printf("[9] Performance temps reel\n");
    const auto in = testsig::synthMusic(20, 48000, -18);
    const auto t0 = std::chrono::steady_clock::now();
    runEngine(in, factoryPresets()[(size_t) findFactoryPreset("SKYROCK INSPIRED")].values, 256);
    const double secs = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    std::printf("    20 s d'audio 48 kHz traitees en %.2f s -> %.0fx le temps reel\n", secs, 20.0 / secs);
    CHECK(20.0 / secs > 5.0, "trop lent");
}

int main(int argc, char** argv)
{
    const bool quick = argc > 1 && std::strcmp(argv[1], "--quick") == 0;
    testOversampler();
    testLoudnessCalibration();
    testOriginalTransparent();
    testCrossoverFlat();
    testLimiterExtreme();
    testPresets();
    if (! quick) testEveryParameterIsAudible();
    testAutoProcessing();
    testPerformance();
    std::printf("\n%d verifications, %d echec(s)\n", checks, failures);
    return failures == 0 ? 0 : 1;
}
