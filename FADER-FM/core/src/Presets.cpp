#include "faderfm/Presets.h"

#include <initializer_list>
#include <utility>

namespace faderfm
{

namespace
{
    using Overrides = std::initializer_list<std::pair<ParamId, float>>;

    ParamValues make(Overrides o)
    {
        auto v = defaultParamValues();
        for (const auto& [id, val] : o) v[(size_t) id] = clampParam(id, val);
        return v;
    }

    // Reglages multibande : seuil, ratio, attaque, relachement, genou, gain
    void band(ParamValues& v, int b, float thr, float ratio, float att, float rel, float knee, float mk)
    {
        const int o = P_B1_THR + 6 * b;
        const float vals[6] = { thr, ratio, att, rel, knee, mk };
        for (int i = 0; i < 6; ++i) v[(size_t) (o + i)] = clampParam(o + i, vals[i]);
    }

    std::vector<FactoryPreset> build()
    {
        std::vector<FactoryPreset> p;

        // ------------------------------------------------------------------ RADIO FM
        {
            auto v = make({ { P_HPF_ON, 1 }, { P_HPF_FREQ, 30 }, { P_LPF_ON, 1 }, { P_LPF_FREQ, 17000 },
                            { P_AGC_ON, 1 }, { P_AGC_TARGET, -18 }, { P_AGC_SPEED, 3 }, { P_AGC_MAXGAIN, 6 },
                            { P_EQ_LOW, 2.5f }, { P_EQ_LOWMID, -1.5f }, { P_EQ_MID, 0 }, { P_EQ_HIMID, 1.5f }, { P_EQ_HIGH, 2 },
                            { P_WIDTH, 110 }, { P_BASS_MONO, 120 },
                            { P_XOVER1, 120 }, { P_XOVER2, 900 }, { P_XOVER3, 5000 },
                            { P_SAT_ON, 1 }, { P_SAT_DRIVE, 15 }, { P_SAT_WARMTH, 25 }, { P_EXCITER, 15 }, { P_EXCITER_FREQ, 5000 },
                            { P_CLIP_ON, 1 }, { P_CLIP_DRIVE, 2 }, { P_CLIP_SOFT, 60 },
                            { P_LIM_ON, 1 }, { P_LIM_DRIVE, 4.5 }, { P_LIM_CEILING, -1 }, { P_LIM_RELEASE, 60 } });
            band(v, 0, -22, 3.0f, 25, 250, 8, 3.0f);
            band(v, 1, -20, 3.0f, 15, 180, 8, 2.5f);
            band(v, 2, -20, 2.5f,  8, 120, 8, 2.5f);
            band(v, 3, -24, 2.5f,  4,  80, 8, 3.0f);
            p.push_back({ "RADIO FM", "Rendu radio puissant et homogene, densite FM, aigus brillants sans durete.", v });
        }
        // ------------------------------------------------------------------ SKYROCK INSPIRED
        {
            auto v = make({ { P_HPF_ON, 1 }, { P_HPF_FREQ, 28 }, { P_LPF_ON, 1 }, { P_LPF_FREQ, 17500 },
                            { P_AGC_ON, 1 }, { P_AGC_TARGET, -16 }, { P_AGC_SPEED, 2 }, { P_AGC_MAXGAIN, 8 },
                            { P_EQ_LOW, 3.5f }, { P_EQ_LOWMID, -2.5f }, { P_EQ_MID, -0.5f }, { P_EQ_HIMID, 2.5f }, { P_EQ_HIGH, 1.5f },
                            { P_PEQ1_FREQ, 55 }, { P_PEQ1_GAIN, 1.5f }, { P_PEQ1_Q, 1.2f },
                            { P_PEQ2_FREQ, 2500 }, { P_PEQ2_GAIN, 1.0f }, { P_PEQ2_Q, 1.0f },
                            { P_WIDTH, 115 }, { P_BASS_MONO, 150 },
                            { P_XOVER1, 130 }, { P_XOVER2, 900 }, { P_XOVER3, 4500 },
                            { P_SAT_ON, 1 }, { P_SAT_DRIVE, 20 }, { P_SAT_WARMTH, 30 }, { P_EXCITER, 20 }, { P_EXCITER_FREQ, 4000 },
                            { P_CLIP_ON, 1 }, { P_CLIP_DRIVE, 3 }, { P_CLIP_SOFT, 55 },
                            { P_LIM_ON, 1 }, { P_LIM_DRIVE, 5 }, { P_LIM_CEILING, -1 }, { P_LIM_RELEASE, 50 } });
            band(v, 0, -24, 4.0f, 30, 200, 6, 3.5f);
            band(v, 1, -22, 3.0f, 15, 160, 6, 2.0f);
            band(v, 2, -24, 3.0f,  6, 110, 6, 3.5f);
            band(v, 3, -26, 3.0f,  3,  70, 6, 3.0f);
            p.push_back({ "SKYROCK INSPIRED", "Signature urbaine : basse ronde et tenue, voix tres presente, son dense et fort.", v });
        }
        // ------------------------------------------------------------------ RAP FR
        {
            auto v = make({ { P_HPF_ON, 1 }, { P_HPF_FREQ, 28 },
                            { P_AGC_ON, 1 }, { P_AGC_TARGET, -17 }, { P_AGC_SPEED, 3 }, { P_AGC_MAXGAIN, 6 },
                            { P_EQ_LOW, 2 }, { P_EQ_LOWMID, -2 }, { P_EQ_MID, 1 }, { P_EQ_HIMID, 3 }, { P_EQ_HIGH, 1 },
                            { P_PEQ1_FREQ, 60 }, { P_PEQ1_GAIN, 1 }, { P_PEQ1_Q, 1 },
                            { P_PEQ2_FREQ, 350 }, { P_PEQ2_GAIN, -1.5f }, { P_PEQ2_Q, 1.4f },
                            { P_WIDTH, 105 }, { P_BASS_MONO, 120 },
                            { P_XOVER1, 120 }, { P_XOVER2, 1000 }, { P_XOVER3, 5000 },
                            { P_SAT_ON, 1 }, { P_SAT_DRIVE, 15 }, { P_SAT_WARMTH, 25 }, { P_EXCITER, 12 }, { P_EXCITER_FREQ, 4500 },
                            { P_CLIP_ON, 1 }, { P_CLIP_DRIVE, 2 }, { P_CLIP_SOFT, 60 },
                            { P_LIM_ON, 1 }, { P_LIM_DRIVE, 4.5 }, { P_LIM_CEILING, -1 }, { P_LIM_RELEASE, 70 } });
            band(v, 0, -22, 3.0f, 25, 220, 8, 2.5f);
            band(v, 1, -20, 2.5f, 15, 170, 8, 1.5f);
            band(v, 2, -24, 3.0f,  6, 110, 8, 3.5f);
            band(v, 3, -24, 2.5f,  3,  80, 8, 2.0f);
            p.push_back({ "RAP FR", "Voix devant et intelligible, kick/basse solides, bas-mediums nettoyes.", v });
        }
        // ------------------------------------------------------------------ TRAP
        {
            auto v = make({ { P_HPF_ON, 1 }, { P_HPF_FREQ, 22 },
                            { P_AGC_ON, 1 }, { P_AGC_TARGET, -17 }, { P_AGC_SPEED, 3 }, { P_AGC_MAXGAIN, 6 },
                            { P_EQ_LOW, 3 }, { P_EQ_LOWMID, -3 }, { P_EQ_MID, -1 }, { P_EQ_HIMID, 1.5f }, { P_EQ_HIGH, 3 },
                            { P_PEQ1_FREQ, 45 }, { P_PEQ1_GAIN, 3 }, { P_PEQ1_Q, 1.2f },
                            { P_PEQ3_FREQ, 12000 }, { P_PEQ3_GAIN, 1.5f }, { P_PEQ3_Q, 0.7f },
                            { P_WIDTH, 120 }, { P_BASS_MONO, 150 },
                            { P_XOVER1, 110 }, { P_XOVER2, 800 }, { P_XOVER3, 5000 },
                            { P_SAT_ON, 1 }, { P_SAT_DRIVE, 18 }, { P_SAT_WARMTH, 35 }, { P_EXCITER, 25 }, { P_EXCITER_FREQ, 6000 },
                            { P_CLIP_ON, 1 }, { P_CLIP_DRIVE, 3 }, { P_CLIP_SOFT, 80 },
                            { P_LIM_ON, 1 }, { P_LIM_DRIVE, 4.5 }, { P_LIM_CEILING, -1 }, { P_LIM_RELEASE, 50 } });
            band(v, 0, -22, 4.0f, 10, 300, 6, 2.0f);
            band(v, 1, -22, 3.0f, 12, 160, 6, 1.5f);
            band(v, 2, -22, 2.5f,  5, 100, 6, 2.5f);
            band(v, 3, -24, 2.5f,  2,  60, 6, 3.0f);
            p.push_back({ "TRAP", "Sub-basses profondes et maitrisees, transitoires (kicks, snares) controlees, aigus ouverts.", v });
        }
        // ------------------------------------------------------------------ VOIX RADIO
        {
            auto v = make({ { P_HPF_ON, 1 }, { P_HPF_FREQ, 80 }, { P_LPF_ON, 1 }, { P_LPF_FREQ, 15000 },
                            { P_AGC_ON, 1 }, { P_AGC_TARGET, -18 }, { P_AGC_SPEED, 1.5f }, { P_AGC_MAXGAIN, 10 },
                            { P_EQ_LOW, -2 }, { P_EQ_LOWMID, -2.5f }, { P_EQ_MID, 1 }, { P_EQ_HIMID, 4 }, { P_EQ_HIGH, 2 },
                            { P_PEQ1_FREQ, 180 }, { P_PEQ1_GAIN, 2 }, { P_PEQ1_Q, 1.0f },
                            { P_PEQ2_FREQ, 400 }, { P_PEQ2_GAIN, -2 }, { P_PEQ2_Q, 1.4f },
                            { P_PEQ3_FREQ, 7000 }, { P_PEQ3_GAIN, -1.5f }, { P_PEQ3_Q, 3.0f },
                            { P_WIDTH, 80 }, { P_BASS_MONO, 200 },
                            { P_XOVER1, 200 }, { P_XOVER2, 1200 }, { P_XOVER3, 6000 },
                            { P_SAT_ON, 1 }, { P_SAT_DRIVE, 20 }, { P_SAT_WARMTH, 50 }, { P_EXCITER, 10 }, { P_EXCITER_FREQ, 5000 },
                            { P_CLIP_ON, 1 }, { P_CLIP_DRIVE, 1 }, { P_CLIP_SOFT, 80 },
                            { P_LIM_ON, 1 }, { P_LIM_DRIVE, 5.5 }, { P_LIM_CEILING, -1 }, { P_LIM_RELEASE, 100 } });
            band(v, 0, -26, 3.0f, 20, 200, 8, 2.0f);
            band(v, 1, -24, 3.0f, 10, 150, 8, 2.5f);
            band(v, 2, -26, 3.5f,  5, 100, 8, 3.0f);
            band(v, 3, -28, 3.0f,  1,  60, 8, 1.0f);   // controle des sifflantes
            p.push_back({ "VOIX RADIO", "Voix claire, chaude et presente : bas nettoyes, presence, sifflantes tenues.", v });
        }
        // ------------------------------------------------------------------ MASTERING
        {
            auto v = make({ { P_HPF_ON, 1 }, { P_HPF_FREQ, 20 }, { P_AGC_ON, 0 },
                            { P_EQ_LOW, 1 }, { P_EQ_LOWMID, -0.5f }, { P_EQ_MID, 0 }, { P_EQ_HIMID, 0.5f }, { P_EQ_HIGH, 1 },
                            { P_WIDTH, 105 }, { P_BASS_MONO, 80 },
                            { P_XOVER1, 120 }, { P_XOVER2, 1000 }, { P_XOVER3, 6000 },
                            { P_SAT_ON, 1 }, { P_SAT_DRIVE, 8 }, { P_SAT_WARMTH, 20 }, { P_EXCITER, 5 }, { P_EXCITER_FREQ, 7000 },
                            { P_CLIP_ON, 1 }, { P_CLIP_DRIVE, 0.5f }, { P_CLIP_SOFT, 90 },
                            { P_LIM_ON, 1 }, { P_LIM_DRIVE, 5 }, { P_LIM_CEILING, -1 }, { P_LIM_RELEASE, 150 } });
            band(v, 0, -16, 1.6f, 30, 300, 12, 1.0f);
            band(v, 1, -16, 1.5f, 20, 220, 12, 0.5f);
            band(v, 2, -16, 1.5f, 10, 150, 12, 0.5f);
            band(v, 3, -18, 1.6f,  5, 100, 12, 1.0f);
            p.push_back({ "MASTERING", "Finition musicale transparente : colle douce, sonie maitrisee, -1 dBTP.", v });
        }
        // ------------------------------------------------------------------ ORIGINAL
        {
            auto v = make({ { P_INPUT_GAIN, 0 }, { P_HPF_ON, 0 }, { P_LPF_ON, 0 }, { P_AGC_ON, 0 }, { P_EQ_ON, 0 },
                            { P_STEREO_ON, 0 }, { P_MB_ON, 0 }, { P_SAT_ON, 0 }, { P_CLIP_ON, 0 }, { P_LIM_ON, 0 },
                            { P_OUTPUT_GAIN, 0 } });
            p.push_back({ "ORIGINAL", "Aucun traitement : signal intact (seulement retarde pour rester aligne).", v });
        }
        return p;
    }
}

const std::vector<FactoryPreset>& factoryPresets()
{
    static const std::vector<FactoryPreset> presets = build();
    return presets;
}

int findFactoryPreset(const std::string& name)
{
    const auto& p = factoryPresets();
    for (size_t i = 0; i < p.size(); ++i)
        if (p[i].name == name) return (int) i;
    return -1;
}

} // namespace faderfm
