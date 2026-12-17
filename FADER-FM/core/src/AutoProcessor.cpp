#include "faderfm/AutoProcessor.h"
#include "faderfm/Biquad.h"
#include "faderfm/FaderEngine.h"
#include "faderfm/Meters.h"
#include "faderfm/Presets.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <vector>

namespace faderfm
{

namespace
{
    // Equilibre spectral de reference (energie relative, dB) d'un mixage moderne pop / urbain.
    // Valeurs moyennes volontairement larges : on ne corrige qu'une partie de l'ecart.
    constexpr float kRefBandDb[6] = { -9.0f, -4.5f, -8.0f, -11.0f, -17.0f, -23.0f };
    constexpr float kBandEdges[5] = { 60.0f, 250.0f, 1000.0f, 4000.0f, 8000.0f };
    const char* kBandNames[6] = { "sub", "grave", "bas-med", "medium", "presence", "air" };

    float db10(double p) { return p > 0 ? (float) (10.0 * std::log10(p)) : -100.0f; }

    std::string fmt(const char* f, double a, double b = 0, double c = 0)
    {
        char buf[256];
        std::snprintf(buf, sizeof buf, f, a, b, c);
        return buf;
    }
}

TrackAnalysis analyseTrack(const float* left, const float* right, size_t n, double sr)
{
    TrackAnalysis a;
    a.durationSeconds = (double) n / sr;
    if (n == 0) return a;

    LoudnessMeter meter;
    meter.prepare(sr);
    const size_t blk = 4096;
    for (size_t pos = 0; pos < n; pos += blk)
    {
        const int len = (int) std::min(blk, n - pos);
        meter.process(left + pos, right + pos, len);
    }
    const auto r = meter.readings();
    a.integratedLufs = r.integratedLufs;
    a.truePeakDb = r.truePeakMaxDb;
    a.lra = r.lra;
    a.plr = r.truePeakMaxDb - r.integratedLufs;

    // bandes : cascade LR4 sur le signal Mid
    LinkwitzRiley4 lp[5], hp[5];
    for (int k = 0; k < 5; ++k) { lp[k].set(LinkwitzRiley4::LowPass, sr, kBandEdges[k]); hp[k].set(LinkwitzRiley4::HighPass, sr, kBandEdges[k]); }
    LinkwitzRiley4 sideLp; sideLp.set(LinkwitzRiley4::LowPass, sr, 120.0);
    LinkwitzRiley4 midLp;  midLp.set(LinkwitzRiley4::LowPass, sr, 120.0);

    double e[6] {}, total = 0, ll = 0, rr = 0, lr = 0, mm = 0, ss = 0, lowS = 0, lowM = 0;
    for (size_t i = 0; i < n; ++i)
    {
        const double L = left[i], R = right[i];
        ll += L * L; rr += R * R; lr += L * R;
        const float m = (float) (0.5 * (L + R)), s = (float) (0.5 * (L - R));
        mm += (double) m * m; ss += (double) s * s;
        const float ls = sideLp.process(s), lm = midLp.process(m);
        lowS += (double) ls * ls; lowM += (double) lm * lm;

        float rest = m;
        for (int k = 0; k < 5; ++k)
        {
            const float b = lp[k].process(rest);
            rest = hp[k].process(rest);
            e[k] += (double) b * b;
        }
        e[5] += (double) rest * rest;
        if ((i & 8191) == 0)
        {
            for (int k = 0; k < 5; ++k) { lp[k].flushDenormals(); hp[k].flushDenormals(); }
            sideLp.flushDenormals(); midLp.flushDenormals();
        }
    }
    for (double v : e) total += v;
    for (int k = 0; k < 6; ++k) a.bandDb[k] = db10(e[k] / std::max(total, 1e-20));
    a.correlation = (float) (lr / std::sqrt(std::max(ll * rr, 1e-30)));
    a.sideToMidDb = db10(ss / std::max(mm, 1e-20));
    a.lowSideToMidDb = db10(lowS / std::max(lowM, 1e-20));
    return a;
}

AutoResult autoProcess(const float* left, const float* right, size_t n, double sr, float targetLufs,
                       const std::function<bool(float)>& progress)
{
    AutoResult res;
    res.analysis = analyseTrack(left, right, n, sr);
    const auto& A = res.analysis;
    if (progress && ! progress(0.15f)) return res;

    // Point de depart : RADIO FM (equilibre), puis ajustements bornes.
    auto v = factoryPresets()[(size_t) std::max(0, findFactoryPreset("RADIO FM"))].values;
    auto set = [&v] (ParamId id, float x) { v[(size_t) id] = clampParam(id, x); };
    std::string rep;

    rep += fmt("Analyse : %.1f LUFS integres, crete vraie %.1f dBTP, ", A.integratedLufs, A.truePeakDb);
    rep += fmt("LRA %.1f LU, PLR %.1f dB.\n", A.lra, A.plr);
    rep += fmt("Stereo : correlation %.2f, rapport S/M %.1f dB.\n", A.correlation, A.sideToMidDb);

    // --- Egalisation corrective (40 % de l'ecart, +/-3 dB max) ---
    float corr[6];
    for (int k = 0; k < 6; ++k) corr[k] = std::clamp(0.4f * (kRefBandDb[k] - A.bandDb[k]), -3.0f, 3.0f);
    const float base[5] = { v[P_EQ_LOW], v[P_EQ_LOWMID], v[P_EQ_MID], v[P_EQ_HIMID], v[P_EQ_HIGH] };
    const float add[5] = { 0.5f * (corr[0] + corr[1]), corr[2], corr[3], corr[4], corr[5] };
    const ParamId eqIds[5] = { P_EQ_LOW, P_EQ_LOWMID, P_EQ_MID, P_EQ_HIMID, P_EQ_HIGH };
    rep += "Egalisation :";
    for (int b = 0; b < 5; ++b)
    {
        set(eqIds[b], std::clamp(base[b] + add[b], -4.0f, 4.5f));
        rep += fmt(" %+.1f", v[(size_t) eqIds[b]]);
    }
    rep += " dB (graves, bas-med, med, haut-med, aigus).\n  Spectre mesure :";
    for (int k = 0; k < 6; ++k) rep += std::string(" ") + kBandNames[k] + fmt(" %.1f", A.bandDb[k]);
    rep += " dB\n";

    // Brillance : exciter selon l'energie "air"
    const float airDiff = kRefBandDb[5] - A.bandDb[5];
    set(P_EXCITER, std::clamp(12.0f + airDiff * 3.0f, 3.0f, 25.0f));

    // --- Stereo ---
    float width = 105;
    if (A.sideToMidDb < -18) width = 115;
    else if (A.sideToMidDb < -12) width = 110;
    else if (A.sideToMidDb > -5 || A.correlation < 0.25f) width = 90;
    set(P_WIDTH, width);
    float bassMono = A.lowSideToMidDb > -15 ? 150.0f : 110.0f;
    set(P_BASS_MONO, bassMono);
    rep += fmt("Stereo : largeur %.0f %%, basses mono sous %.0f Hz.\n", width, bassMono);

    // --- Dynamique ---
    float ratioScale = 1.0f, clip = 2.0f, sat = 15.0f;
    if (A.plr > 15) { ratioScale = 1.2f; clip = 2.5f; rep += "Dynamique : morceau tres dynamique -> compression un peu plus ferme.\n"; }
    else if (A.plr < 9) { ratioScale = 0.6f; clip = 0.8f; sat = 8.0f; rep += "Dynamique : morceau deja compresse -> traitement leger pour preserver les transitoires.\n"; }
    else rep += "Dynamique : equilibree -> compression standard.\n";
    for (int b = 0; b < 4; ++b)
    {
        const int o = P_B1_RATIO + 6 * b;
        v[(size_t) o] = clampParam(o, std::clamp(1.0f + (v[(size_t) o] - 1.0f) * ratioScale, 1.3f, 4.0f));
    }
    set(P_CLIP_DRIVE, clip);
    set(P_SAT_DRIVE, sat);
    set(P_AGC_SPEED, A.lra > 10 ? 2.0f : 3.0f);
    set(P_AGC_MAXGAIN, A.lra > 10 ? 8.0f : 6.0f);
    set(P_LPF_ON, 0.0f);   // l'automatique ne restreint pas la bande passante

    // --- Puissance : calibration par traitement reel d'extraits ---
    const double seg = 10.0, preroll = 4.0;
    std::vector<std::pair<size_t, size_t>> parts;   // (debut pre-roll, debut mesure)
    const size_t segN = (size_t) (seg * sr), preN = (size_t) (preroll * sr);
    if (n <= segN * 4) parts.push_back({ 0, 0 });
    else
        for (double f : { 0.25, 0.5, 0.75 })
        {
            const size_t start = (size_t) (f * (double) n);
            parts.push_back({ start > preN ? start - preN : 0, start });
        }

    float drive = std::clamp(v[P_LIM_DRIVE], 0.0f, 9.0f);
    FaderEngine eng;
    std::vector<float> bl, br;
    float measured = -70, tp = -100;
    for (int iter = 0; iter < 3; ++iter)
    {
        set(P_LIM_DRIVE, drive);
        LoudnessMeter meter;
        meter.prepare(sr);
        for (const auto& [from, measureFrom] : parts)
        {
            eng.prepare(sr, 1024);
            eng.setParameters(v);
            const size_t end = parts.size() == 1 ? n : std::min(n, measureFrom + segN);
            const int lat = eng.latencySamples();
            for (size_t pos = from; pos < end + (size_t) lat; pos += 1024)
            {
                const size_t len = std::min<size_t>(1024, end + (size_t) lat - pos);
                bl.assign(len, 0.0f); br.assign(len, 0.0f);
                for (size_t i = 0; i < len; ++i)
                    if (pos + i < end) { bl[i] = left[pos + i]; br[i] = right[pos + i]; }
                eng.process(bl.data(), br.data(), (int) len);
                // l'echantillon de sortie j correspond a l'entree j - latence
                size_t skip = 0;
                while (skip < len && pos + skip < measureFrom + (size_t) lat) ++skip;
                if (skip < len) meter.process(bl.data() + skip, br.data() + skip, (int) (len - skip));
            }
        }
        const auto r = meter.readings();
        measured = r.integratedLufs; tp = r.truePeakMaxDb;
        if (progress && ! progress(0.3f + 0.23f * (float) (iter + 1))) return res;
        const float err = targetLufs - measured;
        if (std::fabs(err) < 0.3f) break;
        // le limiteur absorbe une partie du drive : correction amortie
        drive = std::clamp(drive + err * 0.8f, 0.0f, 9.0f);
    }
    set(P_LIM_DRIVE, drive);
    res.expectedLufs = measured;
    res.expectedTruePeak = tp;
    rep += fmt("Sonie : cible %.1f LUFS -> drive %.1f dB, resultat mesure %.1f LUFS", targetLufs, drive, measured);
    rep += fmt(", crete vraie %.1f dBTP.\n", tp);
    if (drive >= 8.9f) rep += "Note : drive plafonne par securite (morceau tres calme) - pas de reglage extreme.\n";

    res.values = v;
    res.report = rep;
    if (progress) progress(1.0f);
    return res;
}

} // namespace faderfm
