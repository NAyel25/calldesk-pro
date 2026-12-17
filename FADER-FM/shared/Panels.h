// FADER FM - panneaux partages : gestion des presets, modules de traitement (onglets), mesures.
#pragma once

#include <JuceHeader.h>

#include "FaderProcessor.h"
#include "Widgets.h"

namespace ffm
{

// Presets d'usine + presets utilisateur (fichiers .ffmpreset dans Documents/FADER FM/Presets).
class PresetManager
{
public:
    explicit PresetManager(FaderProcessor& p) : proc(p) {}

    juce::StringArray factoryNames() const;
    juce::StringArray userNames() const;
    bool isFactory(const juce::String& name) const;
    bool load(const juce::String& name);
    bool saveUser(const juce::String& name);
    bool deleteUser(const juce::String& name);
    static juce::File userDirectory();

    // Import / export d'un fichier preset quelconque
    bool loadFile(const juce::File& f);
    bool saveFile(const juce::File& f, const juce::String& name);

private:
    FaderProcessor& proc;
};

// Barre de presets : liste deroulante, precedent / suivant, enregistrer, supprimer.
class PresetBar : public juce::Component
{
public:
    explicit PresetBar(FaderProcessor& p);
    void resized() override;
    void refresh();                 // recharge la liste et selectionne le preset courant
    std::function<void(const juce::String&)> onPresetLoaded;

private:
    void step(int delta);
    void select(const juce::String& name);

    FaderProcessor& proc;
    PresetManager presets;
    juce::ComboBox combo;
    juce::TextButton prev { "<" }, next { ">" }, save { "ENREGISTRER" }, remove { "SUPPRIMER" };
    juce::StringArray names;
    std::unique_ptr<juce::FileChooser> chooser;
};

// Modules de traitement presentes en onglets.
class ProcessorPanel : public juce::Component
{
public:
    explicit ProcessorPanel(FaderProcessor& p);
    void showPage(int index);
    void paint(juce::Graphics&) override;
    void resized() override;

private:
    struct Page : public juce::Component
    {
        std::vector<std::unique_ptr<juce::Component>> owned;
        std::function<void(Page&)> layout;
        void resized() override { if (layout) layout(*this); }
        template <typename T, typename... Args> T* add(Args&&... args)
        {
            auto c = std::make_unique<T>(std::forward<Args>(args)...);
            auto* raw = c.get();
            addAndMakeVisible(*raw);
            owned.push_back(std::move(c));
            return raw;
        }
    };

    void buildEq(Page&);
    void buildMultiband(Page&);
    void buildDynamics(Page&);
    void buildStereo(Page&);
    void buildSaturation(Page&);

    FaderProcessor& proc;
    juce::OwnedArray<juce::TextButton> tabs;
    juce::OwnedArray<Page> pages;
    int current = 0;
};

// Colonne de mesures : VU-metres stereo, sonie, reduction de gain.
class MetersPanel : public juce::Component
{
public:
    explicit MetersPanel(FaderProcessor& p);
    void update();                  // ~30 Hz
    void resized() override;

private:
    FaderProcessor& proc;
    StereoMeter vu;
    LoudnessDisplay loudness;
    GainReductionView gr;
};

} // namespace ffm
