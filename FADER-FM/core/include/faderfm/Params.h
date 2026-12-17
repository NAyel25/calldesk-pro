// FADER FM - table des parametres du moteur audio.
// Source unique de verite : le moteur, l'interface, les presets et le plugin
// utilisent tous cette table (identifiants stables pour la sauvegarde).
#pragma once

#include <array>
#include <cstddef>

namespace faderfm
{

enum class Unit { dB, Hz, ms, s, ratio, percent, onoff, none };

struct ParamDef
{
    const char* id;      // identifiant stable (presets / VST3)
    const char* name;    // nom affiche
    float minValue;
    float maxValue;
    float defaultValue;
    Unit unit;
    float skewCentre;    // valeur au milieu de la course du bouton (0 = lineaire)
};

// L'ordre de cette enumeration DOIT correspondre a kParamDefs.
enum ParamId : int
{
    P_INPUT_GAIN = 0,

    P_HPF_ON, P_HPF_FREQ, P_LPF_ON, P_LPF_FREQ,

    P_AGC_ON, P_AGC_TARGET, P_AGC_SPEED, P_AGC_MAXGAIN,

    P_EQ_ON, P_EQ_LOW, P_EQ_LOWMID, P_EQ_MID, P_EQ_HIMID, P_EQ_HIGH,
    P_PEQ1_FREQ, P_PEQ1_GAIN, P_PEQ1_Q,
    P_PEQ2_FREQ, P_PEQ2_GAIN, P_PEQ2_Q,
    P_PEQ3_FREQ, P_PEQ3_GAIN, P_PEQ3_Q,

    P_STEREO_ON, P_WIDTH, P_BASS_MONO, P_BALANCE,

    P_MB_ON, P_XOVER1, P_XOVER2, P_XOVER3,
    P_B1_THR, P_B1_RATIO, P_B1_ATT, P_B1_REL, P_B1_KNEE, P_B1_MAKEUP,
    P_B2_THR, P_B2_RATIO, P_B2_ATT, P_B2_REL, P_B2_KNEE, P_B2_MAKEUP,
    P_B3_THR, P_B3_RATIO, P_B3_ATT, P_B3_REL, P_B3_KNEE, P_B3_MAKEUP,
    P_B4_THR, P_B4_RATIO, P_B4_ATT, P_B4_REL, P_B4_KNEE, P_B4_MAKEUP,

    P_SAT_ON, P_SAT_DRIVE, P_SAT_WARMTH, P_EXCITER, P_EXCITER_FREQ,

    P_CLIP_ON, P_CLIP_DRIVE, P_CLIP_SOFT,

    P_LIM_ON, P_LIM_DRIVE, P_LIM_CEILING, P_LIM_RELEASE,

    P_OUTPUT_GAIN,

    P_NUM_PARAMS
};

inline constexpr std::array<ParamDef, P_NUM_PARAMS> kParamDefs {{
    { "input_gain",   "Gain d'entree",          -18.f,    18.f,     0.f,   Unit::dB,      0.f },

    { "hpf_on",       "Passe-haut",              0.f,      1.f,     1.f,   Unit::onoff,   0.f },
    { "hpf_freq",     "Passe-haut freq",        10.f,    300.f,    25.f,   Unit::Hz,     60.f },
    { "lpf_on",       "Passe-bas",               0.f,      1.f,     0.f,   Unit::onoff,   0.f },
    { "lpf_freq",     "Passe-bas freq",       4000.f,  22000.f, 18000.f,   Unit::Hz,  12000.f },

    { "agc_on",       "AGC",                     0.f,      1.f,     1.f,   Unit::onoff,   0.f },
    { "agc_target",   "AGC cible",             -30.f,    -8.f,   -18.f,   Unit::dB,      0.f },
    { "agc_speed",    "AGC vitesse",             0.5f,    20.f,     4.f,   Unit::s,       4.f },
    { "agc_maxgain",  "AGC gain max",            0.f,     15.f,     6.f,   Unit::dB,      0.f },

    { "eq_on",        "Egaliseur",               0.f,      1.f,     1.f,   Unit::onoff,   0.f },
    { "eq_low",       "Graves (80 Hz)",        -12.f,    12.f,     0.f,   Unit::dB,      0.f },
    { "eq_lowmid",    "Bas-mediums (250 Hz)",  -12.f,    12.f,     0.f,   Unit::dB,      0.f },
    { "eq_mid",       "Mediums (1 kHz)",       -12.f,    12.f,     0.f,   Unit::dB,      0.f },
    { "eq_himid",     "Haut-mediums (3.5 kHz)",-12.f,    12.f,     0.f,   Unit::dB,      0.f },
    { "eq_high",      "Aigus (10 kHz)",        -12.f,    12.f,     0.f,   Unit::dB,      0.f },
    { "peq1_freq",    "Param 1 freq",           20.f,  20000.f,   120.f,   Unit::Hz,   1000.f },
    { "peq1_gain",    "Param 1 gain",          -15.f,    15.f,     0.f,   Unit::dB,      0.f },
    { "peq1_q",       "Param 1 Q",               0.2f,    10.f,     1.f,   Unit::ratio,   1.5f },
    { "peq2_freq",    "Param 2 freq",           20.f,  20000.f,  1500.f,   Unit::Hz,   1000.f },
    { "peq2_gain",    "Param 2 gain",          -15.f,    15.f,     0.f,   Unit::dB,      0.f },
    { "peq2_q",       "Param 2 Q",               0.2f,    10.f,     1.f,   Unit::ratio,   1.5f },
    { "peq3_freq",    "Param 3 freq",           20.f,  20000.f,  6000.f,   Unit::Hz,   1000.f },
    { "peq3_gain",    "Param 3 gain",          -15.f,    15.f,     0.f,   Unit::dB,      0.f },
    { "peq3_q",       "Param 3 Q",               0.2f,    10.f,     1.f,   Unit::ratio,   1.5f },

    { "stereo_on",    "Stereo",                  0.f,      1.f,     1.f,   Unit::onoff,   0.f },
    { "width",        "Largeur",                 0.f,    200.f,   100.f,   Unit::percent, 0.f },
    { "bass_mono",    "Basses mono",             0.f,    300.f,     0.f,   Unit::Hz,      0.f },
    { "balance",      "Balance G/D",          -100.f,    100.f,     0.f,   Unit::percent, 0.f },

    { "mb_on",        "Compresseur MB",          0.f,      1.f,     1.f,   Unit::onoff,   0.f },
    { "xover1",       "Coupure 1",              40.f,    400.f,   120.f,   Unit::Hz,    120.f },
    { "xover2",       "Coupure 2",             300.f,   3000.f,   900.f,   Unit::Hz,    900.f },
    { "xover3",       "Coupure 3",            2000.f,  12000.f,  5000.f,   Unit::Hz,   5000.f },
    { "b1_thr",       "Graves seuil",          -50.f,     0.f,   -18.f,   Unit::dB,      0.f },
    { "b1_ratio",     "Graves ratio",            1.f,     20.f,     2.5f,  Unit::ratio,   4.f },
    { "b1_att",       "Graves attaque",          0.1f,   200.f,    20.f,   Unit::ms,     20.f },
    { "b1_rel",       "Graves relachement",     10.f,   2000.f,   250.f,   Unit::ms,    250.f },
    { "b1_knee",      "Graves genou",            0.f,     24.f,     6.f,   Unit::dB,      0.f },
    { "b1_makeup",    "Graves gain",            -12.f,    18.f,     0.f,   Unit::dB,      0.f },
    { "b2_thr",       "Bas-med seuil",         -50.f,     0.f,   -18.f,   Unit::dB,      0.f },
    { "b2_ratio",     "Bas-med ratio",           1.f,     20.f,     2.5f,  Unit::ratio,   4.f },
    { "b2_att",       "Bas-med attaque",         0.1f,   200.f,    12.f,   Unit::ms,     20.f },
    { "b2_rel",       "Bas-med relachement",    10.f,   2000.f,   180.f,   Unit::ms,    250.f },
    { "b2_knee",      "Bas-med genou",           0.f,     24.f,     6.f,   Unit::dB,      0.f },
    { "b2_makeup",    "Bas-med gain",           -12.f,    18.f,     0.f,   Unit::dB,      0.f },
    { "b3_thr",       "Med-aigu seuil",        -50.f,     0.f,   -20.f,   Unit::dB,      0.f },
    { "b3_ratio",     "Med-aigu ratio",          1.f,     20.f,     2.5f,  Unit::ratio,   4.f },
    { "b3_att",       "Med-aigu attaque",        0.1f,   200.f,     6.f,   Unit::ms,     20.f },
    { "b3_rel",       "Med-aigu relachement",   10.f,   2000.f,   120.f,   Unit::ms,    250.f },
    { "b3_knee",      "Med-aigu genou",          0.f,     24.f,     6.f,   Unit::dB,      0.f },
    { "b3_makeup",    "Med-aigu gain",          -12.f,    18.f,     0.f,   Unit::dB,      0.f },
    { "b4_thr",       "Aigus seuil",           -50.f,     0.f,   -22.f,   Unit::dB,      0.f },
    { "b4_ratio",     "Aigus ratio",             1.f,     20.f,     2.f,   Unit::ratio,   4.f },
    { "b4_att",       "Aigus attaque",           0.1f,   200.f,     3.f,   Unit::ms,     20.f },
    { "b4_rel",       "Aigus relachement",      10.f,   2000.f,    80.f,   Unit::ms,    250.f },
    { "b4_knee",      "Aigus genou",             0.f,     24.f,     6.f,   Unit::dB,      0.f },
    { "b4_makeup",    "Aigus gain",             -12.f,    18.f,     0.f,   Unit::dB,      0.f },

    { "sat_on",       "Saturation",              0.f,      1.f,     0.f,   Unit::onoff,   0.f },
    { "sat_drive",    "Saturation",              0.f,    100.f,    20.f,   Unit::percent, 0.f },
    { "sat_warmth",   "Chaleur",                 0.f,    100.f,    20.f,   Unit::percent, 0.f },
    { "exciter",      "Exciter",                 0.f,    100.f,     0.f,   Unit::percent, 0.f },
    { "exciter_freq", "Exciter freq",         1500.f,  12000.f,  4500.f,   Unit::Hz,   4500.f },

    { "clip_on",      "Clipper",                 0.f,      1.f,     1.f,   Unit::onoff,   0.f },
    { "clip_drive",   "Clipper drive",         0.f,     12.f,     1.f,   Unit::dB,      0.f },
    { "clip_soft",    "Clipper douceur",         0.f,    100.f,    60.f,   Unit::percent, 0.f },

    { "lim_on",       "Limiteur True Peak",      0.f,      1.f,     1.f,   Unit::onoff,   0.f },
    { "lim_drive",    "Puissance (drive)",        0.f,     18.f,     3.f,   Unit::dB,      0.f },
    { "lim_ceiling",  "Plafond (dBTP)",         -6.f,      0.f,    -1.f,   Unit::dB,      0.f },
    { "lim_release",  "Limiteur relachement",    5.f,   1000.f,    80.f,   Unit::ms,    100.f },

    { "output_gain",  "Gain de sortie",        -24.f,     0.f,     0.f,   Unit::dB,      0.f },
}};

inline int findParam(const char* id)
{
    for (int i = 0; i < P_NUM_PARAMS; ++i)
    {
        const char* a = kParamDefs[(size_t) i].id;
        const char* b = id;
        while (*a != 0 && *a == *b) { ++a; ++b; }
        if (*a == 0 && *b == 0)
            return i;
    }
    return -1;
}

inline float clampParam(int index, float v)
{
    const auto& d = kParamDefs[(size_t) index];
    return v < d.minValue ? d.minValue : (v > d.maxValue ? d.maxValue : v);
}

using ParamValues = std::array<float, P_NUM_PARAMS>;

inline ParamValues defaultParamValues()
{
    ParamValues v {};
    for (int i = 0; i < P_NUM_PARAMS; ++i)
        v[(size_t) i] = kParamDefs[(size_t) i].defaultValue;
    return v;
}

} // namespace faderfm
