#include "Panels.h"
#include "faderfm/Presets.h"

using namespace faderfm;

namespace ffm
{

//==============================================================================
// Presets
juce::File PresetManager::userDirectory()
{
    auto d = juce::File::getSpecialLocation(juce::File::userDocumentsDirectory).getChildFile("FADER FM").getChildFile("Presets");
    d.createDirectory();
    return d;
}

juce::StringArray PresetManager::factoryNames() const
{
    juce::StringArray s;
    for (const auto& p : factoryPresets()) s.add(p.name);
    return s;
}

juce::StringArray PresetManager::userNames() const
{
    juce::StringArray s;
    for (const auto& f : userDirectory().findChildFiles(juce::File::findFiles, false, "*.ffmpreset"))
        s.add(f.getFileNameWithoutExtension());
    s.sort(true);
    return s;
}

bool PresetManager::isFactory(const juce::String& name) const { return findFactoryPreset(name.toStdString()) >= 0; }

bool PresetManager::load(const juce::String& name)
{
    const int f = findFactoryPreset(name.toStdString());
    if (f >= 0)
    {
        proc.applyValues(factoryPresets()[(size_t) f].values);
        proc.currentPresetName = name;
        return true;
    }
    return loadFile(userDirectory().getChildFile(juce::File::createLegalFileName(name) + ".ffmpreset"));
}

bool PresetManager::loadFile(const juce::File& file)
{
    auto xml = juce::XmlDocument::parse(file);
    if (xml == nullptr || ! xml->hasTagName("FADERFM_PRESET")) return false;
    auto v = defaultParamValues();
    for (auto* e : xml->getChildWithTagNameIterator("PARAM"))
    {
        const int idx = findParam(e->getStringAttribute("id").toRawUTF8());
        if (idx >= 0) v[(size_t) idx] = clampParam(idx, (float) e->getDoubleAttribute("value"));
    }
    proc.applyValues(v);
    proc.currentPresetName = xml->getStringAttribute("name", file.getFileNameWithoutExtension());
    return true;
}

bool PresetManager::saveFile(const juce::File& file, const juce::String& name)
{
    juce::XmlElement xml ("FADERFM_PRESET");
    xml.setAttribute("name", name);
    xml.setAttribute("version", 1);
    const auto v = proc.currentValues();
    for (int i = 0; i < P_NUM_PARAMS; ++i)
    {
        auto* e = xml.createNewChildElement("PARAM");
        e->setAttribute("id", kParamDefs[(size_t) i].id);
        e->setAttribute("value", (double) v[(size_t) i]);
    }
    return xml.writeTo(file);
}

bool PresetManager::saveUser(const juce::String& name)
{
    if (name.trim().isEmpty() || isFactory(name)) return false;
    const bool ok = saveFile(userDirectory().getChildFile(juce::File::createLegalFileName(name.trim()) + ".ffmpreset"), name.trim());
    if (ok) proc.currentPresetName = name.trim();
    return ok;
}

bool PresetManager::deleteUser(const juce::String& name)
{
    if (isFactory(name)) return false;
    return userDirectory().getChildFile(juce::File::createLegalFileName(name) + ".ffmpreset").deleteFile();
}

//==============================================================================
PresetBar::PresetBar(FaderProcessor& p) : proc(p), presets(p)
{
    combo.setTextWhenNothingSelected("Preset...");
    combo.onChange = [this] { if (combo.getSelectedId() > 0) select(combo.getText()); };
    prev.onClick = [this] { step(-1); };
    next.onClick = [this] { step(1); };
    prev.setTooltip("Preset precedent");
    next.setTooltip("Preset suivant");
    save.setTooltip("Enregistrer les reglages actuels comme preset utilisateur");
    remove.setTooltip("Supprimer le preset utilisateur selectionne");

    save.onClick = [this]
    {
        auto* w = new juce::AlertWindow("Enregistrer le preset", "Nom du preset utilisateur :", juce::MessageBoxIconType::NoIcon);
        const juce::String suggestion = presets.isFactory(proc.currentPresetName) ? proc.currentPresetName + " PERSO" : proc.currentPresetName;
        w->addTextEditor("name", suggestion);
        w->addButton("Enregistrer", 1, juce::KeyPress(juce::KeyPress::returnKey));
        w->addButton("Annuler", 0, juce::KeyPress(juce::KeyPress::escapeKey));
        w->enterModalState(true, juce::ModalCallbackFunction::create([this, w] (int r)
        {
            if (r == 1)
            {
                const auto name = w->getTextEditorContents("name").trim();
                if (presets.isFactory(name))
                    juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::WarningIcon, "FADER FM",
                        "Ce nom est reserve a un preset d'usine. Choisissez un autre nom.");
                else if (! presets.saveUser(name))
                    juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::WarningIcon, "FADER FM",
                        "Impossible d'enregistrer le preset dans :\n" + PresetManager::userDirectory().getFullPathName());
                refresh();
            }
        }), true);
    };

    remove.onClick = [this]
    {
        const auto name = combo.getText();
        if (presets.isFactory(name))
        {
            juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::InfoIcon, "FADER FM", "Les presets d'usine ne peuvent pas etre supprimes.");
            return;
        }
        juce::AlertWindow::showOkCancelBox(juce::MessageBoxIconType::QuestionIcon, "Supprimer le preset",
            "Supprimer definitivement le preset \"" + name + "\" ?", "Supprimer", "Annuler", nullptr,
            juce::ModalCallbackFunction::create([this, name] (int r)
            {
                if (r == 1 && presets.deleteUser(name)) { proc.currentPresetName = "RADIO FM"; presets.load("RADIO FM"); refresh(); }
            }));
    };

    for (auto* c : std::initializer_list<juce::Component*> { &combo, &prev, &next, &save, &remove }) addAndMakeVisible(c);
    refresh();
}

void PresetBar::refresh()
{
    names.clear();
    combo.clear(juce::dontSendNotification);
    int id = 1;
    combo.addSectionHeading("PRESETS D'USINE");
    for (const auto& n : presets.factoryNames()) { combo.addItem(n, id++); names.add(n); }
    const auto user = presets.userNames();
    if (! user.isEmpty())
    {
        combo.addSectionHeading("MES PRESETS");
        for (const auto& n : user) { combo.addItem(n, id++); names.add(n); }
    }
    const int idx = names.indexOf(proc.currentPresetName);
    if (idx >= 0) combo.setSelectedId(idx + 1, juce::dontSendNotification);
    else combo.setText(proc.currentPresetName, juce::dontSendNotification);
}

void PresetBar::select(const juce::String& name)
{
    if (presets.load(name))
    {
        refresh();
        if (onPresetLoaded) onPresetLoaded(name);
    }
}

void PresetBar::step(int delta)
{
    if (names.isEmpty()) return;
    int idx = names.indexOf(proc.currentPresetName);
    idx = (idx + delta + names.size()) % names.size();
    select(names[idx]);
}

void PresetBar::resized()
{
    auto r = getLocalBounds();
    remove.setBounds(r.removeFromRight(96)); r.removeFromRight(6);
    save.setBounds(r.removeFromRight(110)); r.removeFromRight(6);
    next.setBounds(r.removeFromRight(30)); r.removeFromRight(4);
    prev.setBounds(r.removeFromLeft(30)); r.removeFromLeft(4);
    combo.setBounds(r);
}

//==============================================================================
// Modules
namespace
{
    // place une rangee de composants de largeur egale
    void row(juce::Rectangle<int> r, std::initializer_list<juce::Component*> items, int gap = 6)
    {
        const int n = (int) items.size();
        if (n == 0) return;
        const int w = (r.getWidth() - gap * (n - 1)) / n;
        for (auto* c : items) { if (c) c->setBounds(r.removeFromLeft(w)); r.removeFromLeft(gap); }
    }
}

ProcessorPanel::ProcessorPanel(FaderProcessor& p) : proc(p)
{
    const char* names[] = { "EGALISEUR", "COMPRESSEUR MULTIBANDE", "DYNAMIQUE", "STEREO", "SATURATION" };
    for (int i = 0; i < 5; ++i)
    {
        auto* t = tabs.add(new juce::TextButton(names[i]));
        t->setClickingTogglesState(false);
        t->onClick = [this, i] { showPage(i); };
        addAndMakeVisible(t);
        auto* pg = pages.add(new Page());
        addChildComponent(pg);
    }
    buildEq(*pages[0]);
    buildMultiband(*pages[1]);
    buildDynamics(*pages[2]);
    buildStereo(*pages[3]);
    buildSaturation(*pages[4]);
    showPage(0);
}

void ProcessorPanel::showPage(int index)
{
    current = index;
    for (int i = 0; i < pages.size(); ++i)
    {
        pages[i]->setVisible(i == index);
        tabs[i]->setToggleState(i == index, juce::dontSendNotification);
    }
}

void ProcessorPanel::paint(juce::Graphics& g)
{
    auto r = getLocalBounds().toFloat();
    g.setColour(colours::panel.withAlpha(0.92f));
    g.fillRoundedRectangle(r, 10.0f);
    g.setColour(colours::outline);
    g.drawRoundedRectangle(r.reduced(0.5f), 10.0f, 1.0f);
}

void ProcessorPanel::resized()
{
    auto r = getLocalBounds().reduced(10);
    auto bar = r.removeFromTop(30);
    const int tw = bar.getWidth() / tabs.size();
    for (auto* t : tabs) t->setBounds(bar.removeFromLeft(tw).reduced(3, 0));
    r.removeFromTop(8);
    for (auto* pg : pages) pg->setBounds(r);
}

void ProcessorPanel::buildEq(Page& pg)
{
    auto* gFilt = pg.add<Group>("Filtres");
    auto* hpOn = pg.add<OnOff>(proc, P_HPF_ON, "PASSE-HAUT");
    auto* hpF = pg.add<Knob>(proc, P_HPF_FREQ, "Freq HP");
    auto* lpOn = pg.add<OnOff>(proc, P_LPF_ON, "PASSE-BAS");
    auto* lpF = pg.add<Knob>(proc, P_LPF_FREQ, "Freq PB");

    auto* gEq = pg.add<Group>("Egaliseur 5 bandes");
    auto* eqOn = pg.add<OnOff>(proc, P_EQ_ON, "EQ ON");
    Knob* bands[5] = { pg.add<Knob>(proc, P_EQ_LOW, "Graves 80"), pg.add<Knob>(proc, P_EQ_LOWMID, "Bas-med 250"),
                       pg.add<Knob>(proc, P_EQ_MID, "Medium 1k"), pg.add<Knob>(proc, P_EQ_HIMID, "Haut-med 3.5k"),
                       pg.add<Knob>(proc, P_EQ_HIGH, "Aigus 10k") };

    auto* gPeq = pg.add<Group>("Egaliseur parametrique");
    Knob* peq[9];
    for (int k = 0; k < 3; ++k)
    {
        const juce::String n = "P" + juce::String(k + 1) + " ";
        peq[k * 3 + 0] = pg.add<Knob>(proc, P_PEQ1_FREQ + 3 * k, n + "Freq");
        peq[k * 3 + 1] = pg.add<Knob>(proc, P_PEQ1_GAIN + 3 * k, n + "Gain");
        peq[k * 3 + 2] = pg.add<Knob>(proc, P_PEQ1_Q + 3 * k, n + "Q");
    }

    pg.layout = [=] (Page& p)
    {
        auto r = p.getLocalBounds();
        auto top = r.removeFromTop(r.getHeight() / 2);
        r.removeFromTop(6);
        auto filt = top.removeFromLeft(top.getWidth() * 30 / 100);
        top.removeFromLeft(6);
        gFilt->setBounds(filt);
        auto fc = gFilt->getBounds().reduced(8).withTrimmedTop(18);
        auto c1 = fc.removeFromLeft(fc.getWidth() / 2);
        hpOn->setBounds(c1.removeFromTop(24).reduced(4, 0)); hpF->setBounds(c1.reduced(4, 2));
        lpOn->setBounds(fc.removeFromTop(24).reduced(4, 0)); lpF->setBounds(fc.reduced(4, 2));

        gEq->setBounds(top);
        auto ec = gEq->getBounds().reduced(8).withTrimmedTop(18);
        eqOn->setBounds(ec.removeFromTop(0).withHeight(22).withX(gEq->getRight() - 98).withWidth(88).withY(gEq->getY() + 5));
        row(ec, { bands[0], bands[1], bands[2], bands[3], bands[4] });

        gPeq->setBounds(r);
        auto pc = gPeq->getBounds().reduced(8).withTrimmedTop(18);
        row(pc, { peq[0], peq[1], peq[2], peq[3], peq[4], peq[5], peq[6], peq[7], peq[8] });
    };
}

void ProcessorPanel::buildMultiband(Page& pg)
{
    auto* gX = pg.add<Group>("Coupures");
    auto* on = pg.add<OnOff>(proc, P_MB_ON, "MB ON");
    auto* x1 = pg.add<Knob>(proc, P_XOVER1, "Coupure 1");
    auto* x2 = pg.add<Knob>(proc, P_XOVER2, "Coupure 2");
    auto* x3 = pg.add<Knob>(proc, P_XOVER3, "Coupure 3");

    const char* bandNames[4] = { "Graves", "Bas-mediums", "Mediums-aigus", "Aigus" };
    const char* knobNames[6] = { "Seuil", "Ratio", "Attaque", "Relache", "Genou", "Gain" };
    Group* groups[4];
    Knob* knobs[4][6];
    for (int b = 0; b < 4; ++b)
    {
        groups[b] = pg.add<Group>(bandNames[b]);
        for (int k = 0; k < 6; ++k) knobs[b][k] = pg.add<Knob>(proc, P_B1_THR + 6 * b + k, knobNames[k]);
    }

    pg.layout = [=] (Page& p)
    {
        auto r = p.getLocalBounds();
        auto left = r.removeFromLeft(r.getWidth() * 16 / 100);
        r.removeFromLeft(6);
        gX->setBounds(left);
        auto c = gX->getBounds().reduced(8).withTrimmedTop(18);
        on->setBounds(c.removeFromTop(24).reduced(4, 0));
        const int h = c.getHeight() / 3;
        x1->setBounds(c.removeFromTop(h)); x2->setBounds(c.removeFromTop(h)); x3->setBounds(c);

        const int gw = (r.getWidth() - 18) / 4;
        for (int b = 0; b < 4; ++b)
        {
            groups[b]->setBounds(r.removeFromLeft(gw));
            r.removeFromLeft(6);
            auto gc = groups[b]->getBounds().reduced(6).withTrimmedTop(18);
            auto r1 = gc.removeFromTop(gc.getHeight() / 2);
            row(r1, { knobs[b][0], knobs[b][1], knobs[b][2] }, 2);
            row(gc, { knobs[b][3], knobs[b][4], knobs[b][5] }, 2);
        }
    };
}

void ProcessorPanel::buildDynamics(Page& pg)
{
    auto* gIn = pg.add<Group>("Niveaux");
    auto* inG = pg.add<Knob>(proc, P_INPUT_GAIN, "Entree");
    auto* outG = pg.add<Knob>(proc, P_OUTPUT_GAIN, "Sortie");

    auto* gAgc = pg.add<Group>("Controle automatique de gain");
    auto* agcOn = pg.add<OnOff>(proc, P_AGC_ON, "AGC ON");
    auto* agcT = pg.add<Knob>(proc, P_AGC_TARGET, "Cible");
    auto* agcS = pg.add<Knob>(proc, P_AGC_SPEED, "Vitesse");
    auto* agcM = pg.add<Knob>(proc, P_AGC_MAXGAIN, "Gain max");

    auto* gClip = pg.add<Group>("Clipper doux");
    auto* clipOn = pg.add<OnOff>(proc, P_CLIP_ON, "CLIP ON");
    auto* clipD = pg.add<Knob>(proc, P_CLIP_DRIVE, "Drive");
    auto* clipS = pg.add<Knob>(proc, P_CLIP_SOFT, "Douceur");

    auto* gLim = pg.add<Group>("Limiteur True Peak");
    auto* limOn = pg.add<OnOff>(proc, P_LIM_ON, "LIMIT ON");
    auto* limD = pg.add<Knob>(proc, P_LIM_DRIVE, "Puissance");
    auto* limC = pg.add<Knob>(proc, P_LIM_CEILING, "Plafond dBTP");
    auto* limR = pg.add<Knob>(proc, P_LIM_RELEASE, "Relachement");

    pg.layout = [=] (Page& p)
    {
        auto r = p.getLocalBounds();
        const int unit = (r.getWidth() - 18) / 12;
        auto place = [&] (Group* g, int units) { g->setBounds(r.removeFromLeft(unit * units)); r.removeFromLeft(6); return g->getBounds().reduced(8).withTrimmedTop(18); };
        auto onBtn = [] (Group* g, juce::Component* b) { b->setBounds(g->getRight() - 98, g->getY() + 5, 88, 22); };

        auto c = place(gIn, 2);
        inG->setBounds(c.removeFromTop(c.getHeight() / 2).reduced(4));
        outG->setBounds(c.reduced(4));

        c = place(gAgc, 3); onBtn(gAgc, agcOn);
        row(c.withSizeKeepingCentre(c.getWidth(), juce::jmin(c.getHeight(), 130)), { agcT, agcS, agcM });
        c = place(gClip, 3); onBtn(gClip, clipOn);
        row(c.withSizeKeepingCentre(c.getWidth(), juce::jmin(c.getHeight(), 130)), { clipD, clipS });
        gLim->setBounds(r); onBtn(gLim, limOn);
        c = gLim->getBounds().reduced(8).withTrimmedTop(18);
        row(c.withSizeKeepingCentre(c.getWidth(), juce::jmin(c.getHeight(), 130)), { limD, limC, limR });
    };
}

void ProcessorPanel::buildStereo(Page& pg)
{
    auto* g = pg.add<Group>("Image stereo  -  largeur protegee pour la compatibilite mono");
    auto* on = pg.add<OnOff>(proc, P_STEREO_ON, "STEREO ON");
    auto* w = pg.add<Knob>(proc, P_WIDTH, "Largeur");
    auto* bm = pg.add<Knob>(proc, P_BASS_MONO, "Basses mono <");
    auto* bal = pg.add<Knob>(proc, P_BALANCE, "Balance G/D");
    auto* info = pg.add<juce::Label>();
    info->setText("Au-dela de 100 %, l'elargissement est automatiquement reduit si la correlation baisse "
                  "(aucune annulation de phase en mono). Les basses sous la frequence choisie sont rendues mono "
                  "pour un grave solide et compatible FM / enceinte mono.", juce::dontSendNotification);
    info->setColour(juce::Label::textColourId, colours::textDim);
    info->setJustificationType(juce::Justification::centredLeft);

    pg.layout = [=] (Page& p)
    {
        g->setBounds(p.getLocalBounds());
        on->setBounds(g->getRight() - 108, g->getY() + 5, 98, 22);
        auto c = g->getBounds().reduced(8).withTrimmedTop(22);
        auto knobs = c.removeFromLeft(c.getWidth() * 60 / 100);
        row(knobs.withSizeKeepingCentre(knobs.getWidth(), juce::jmin(knobs.getHeight(), 150)), { w, bm, bal });
        info->setBounds(c.reduced(12));
    };
}

void ProcessorPanel::buildSaturation(Page& pg)
{
    auto* g = pg.add<Group>("Saturation analogique, harmoniques et exciter (sur-echantillonnage x4)");
    auto* on = pg.add<OnOff>(proc, P_SAT_ON, "SAT ON");
    auto* d = pg.add<Knob>(proc, P_SAT_DRIVE, "Saturation");
    auto* wm = pg.add<Knob>(proc, P_SAT_WARMTH, "Chaleur");
    auto* ex = pg.add<Knob>(proc, P_EXCITER, "Exciter");
    auto* exf = pg.add<Knob>(proc, P_EXCITER_FREQ, "Freq exciter");
    auto* info = pg.add<juce::Label>();
    info->setText("Saturation : arrondit les cretes (compression analogique). Chaleur : harmoniques paires "
                  "(asymetrie type lampe / bande). Exciter : harmoniques dans les aigus pour la brillance et "
                  "l'intelligibilite. Traitement a 4x la frequence d'echantillonnage : pas de repliement.",
                  juce::dontSendNotification);
    info->setColour(juce::Label::textColourId, colours::textDim);

    pg.layout = [=] (Page& p)
    {
        g->setBounds(p.getLocalBounds());
        on->setBounds(g->getRight() - 98, g->getY() + 5, 88, 22);
        auto c = g->getBounds().reduced(8).withTrimmedTop(22);
        auto knobs = c.removeFromLeft(c.getWidth() * 66 / 100);
        row(knobs.withSizeKeepingCentre(knobs.getWidth(), juce::jmin(knobs.getHeight(), 150)), { d, wm, ex, exf });
        info->setBounds(c.reduced(12));
    };
}

//==============================================================================
MetersPanel::MetersPanel(FaderProcessor& p) : proc(p)
{
    addAndMakeVisible(vu);
    addAndMakeVisible(loudness);
    addAndMakeVisible(gr);
    loudness.onReset = [this] { proc.resetIntegratedLoudness(); };
}

void MetersPanel::update()
{
    const auto m = proc.outputReadings();
    vu.setLevels(m.rmsDb[0], m.rmsDb[1], juce::jmax(m.peakDb[0], m.truePeakDb[0]), juce::jmax(m.peakDb[1], m.truePeakDb[1]));
    loudness.setReadings(m);
    gr.setTelemetry(proc.telemetry());
}

void MetersPanel::resized()
{
    auto r = getLocalBounds();
    auto right = r.removeFromRight(juce::jmax(170, r.getWidth() - 110));
    vu.setBounds(r.withTrimmedRight(6));
    loudness.setBounds(right.removeFromTop(right.getHeight() * 56 / 100));
    right.removeFromTop(6);
    gr.setBounds(right);
}

} // namespace ffm
