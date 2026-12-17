# FADER FM — processeur audio de rendu radio FM

FADER FM donne à n'importe quel morceau un **rendu radio professionnel** : son dense et homogène,
graves profonds et tenus, voix présentes, aigus brillants sans dureté, volume constant, crêtes
maîtrisées au True Peak. Le traitement est **réel** (moteur DSP C++), chaque réglage a un effet
audible et **mesuré par des tests automatiques**.

> Le preset « SKYROCK INSPIRED » s'inspire de la *signature sonore* des radios urbaines françaises
> (basse ronde, voix très présente, son dense et fort). Il ne reproduit pas une chaîne de traitement
> propriétaire et n'est affilié à aucune radio.

Livré sous trois formes, avec le même moteur :

| | |
|---|---|
| **Application** `FADER FM` | lecteur MP3/WAV/FLAC, forme d'onde, spectre temps réel, vinyle animé, VU-mètres, LUFS/RMS/True Peak, A/B, AUTO PROCESSING, export WAV 16/24 bits et MP3 320 kb/s |
| **Plugin VST3** | pour FL Studio, Ableton, Reaper, Cubase… (mêmes modules, même interface, automatisation) |
| **`faderfm-cli`** | traitement par lots et mesures en ligne de commande |

![Interface](docs/interface.png)

---

## ⬇️ Installer (Windows)

**Le plus simple** : le dossier [`WINDOWS/`](WINDOWS) contient la version prête à l'emploi.

1. Sur la page du dépôt : bouton vert **Code → Download ZIP**, puis **Extraire tout**.
2. Ouvrez **`FADER-FM/WINDOWS`** et double-cliquez sur **`FADER FM.exe`**
   (si Windows affiche « Windows a protégé votre ordinateur » :
   *Informations complémentaires → Exécuter quand même*).
3. Plugin VST3 : double-cliquez sur **`INSTALLER-VST3.bat`** dans le même dossier.

Alternative : page **Releases** → **FADER FM (dernière version)** → `FADER-FM-Windows.zip`
(également disponibles : `FADER-FM-macOS.zip`, app + VST3 universels Intel/Apple Silicon, et
`FADER-FM-Linux.tar.gz`).

Ces paquets sont produits automatiquement par GitHub Actions (`.github/workflows/fader-fm.yml`)
sur un vrai Windows (Visual Studio, MSVC), macOS et Linux, après passage des tests du moteur.

## Utilisation

1. **OUVRIR** (ou glisser-déposer) un MP3, WAV ou FLAC.
2. Choisir un **preset** ou cliquer sur **AUTO PROCESSING**.
3. **LECTURE** (barre d'espace) — comparer **A ORIGINAL / B TRAITÉ** (touches `A` / `B`).
   Le passage est fondu (30 ms, sans clic) et l'original est retardé de la latence du moteur :
   les deux versions sont parfaitement alignées.
   **SONIE ÉGALE** ramène le son traité au niveau de l'original pour une comparaison honnête
   (le plus fort paraît toujours meilleur). Les mesures affichent toujours le niveau réel exporté.
4. Ajuster les modules (onglets), **ENREGISTRER** son propre preset.
5. **EXPORTER** : WAV 24 bits, WAV 16 bits (dither TPDF) ou MP3 320 kb/s CBR.
   La fenêtre de fin d'export affiche la sonie intégrée, le True Peak et la LRA du fichier produit.

Presets utilisateur : `Documents/FADER FM/Presets/*.ffmpreset` (XML lisible).

## Chaîne de traitement

```
Entrée ─► Passe-haut / passe-bas (Butterworth 24 dB/oct)
      ─► AGC (contrôle automatique de gain lent, porte anti-pompage, gain borné)
      ─► Égaliseur : graves 80 Hz · bas-médiums 250 Hz · médiums 1 kHz · haut-médiums 3,5 kHz
                     · aigus 10 kHz + 3 bandes paramétriques (fréquence / gain / Q)
      ─► Stéréo : largeur M/S protégée mono · basses mono · balance G/D
      ─► Compresseur 4 bandes (Linkwitz-Riley 4 + passe-tout de compensation : somme à plat,
         phase cohérente) — seuil, ratio, attaque, relâchement, genou, gain par bande
      ─► Puissance (drive)
      ─► Étage suréchantillonné x4 (FIR phase linéaire) : saturation analogique, chaleur
         (harmoniques paires), exciter (harmoniques aiguës), clipper doux
      ─► Limiteur True Peak à anticipation (détection x8, plafond en dBTP)
      ─► Gain de sortie
```

Latence constante de 161 échantillons (3,6 ms à 44,1 kHz), compensée automatiquement dans les
logiciels hôtes (VST3) et lors de l'export.

## Presets

| Preset | Caractère |
|---|---|
| **RADIO FM** | rendu radio puissant et homogène, densité FM, aigus brillants sans dureté |
| **SKYROCK INSPIRED** | urbain : basse ronde et tenue, voix très présente, son dense et fort |
| **RAP FR** | voix devant et intelligible, kick/basse solides, bas-médiums nettoyés |
| **TRAP** | sub-basses profondes maîtrisées, transitoires contrôlées, aigus ouverts |
| **VOIX RADIO** | voix claire, chaude, présente ; sifflantes tenues |
| **MASTERING** | finition transparente, colle douce, −1 dBTP |
| **ORIGINAL** | aucun traitement (sortie identique bit à bit, simplement retardée) |

## AUTO PROCESSING

Analyse le morceau entier puis règle le moteur **sans jamais aller aux extrêmes** :

- **Mesures** : sonie intégrée (LUFS), True Peak, LRA, PLR (crête/sonie), équilibre spectral sur
  6 bandes, corrélation et largeur stéréo, stéréo dans le grave.
- **Égalisation** : corrige 40 % de l'écart à une courbe de référence pop/urbaine, ±3 dB par bande
  au maximum.
- **Dynamique** : compression plus ferme pour un morceau très dynamique, plus légère pour un
  morceau déjà compressé (transitoires préservées). Ratios bornés 1,3:1 – 4:1.
- **Stéréo** : largeur 90–115 %, basses mono si le grave est trop large.
- **Niveau** : la puissance est calibrée en **traitant réellement des extraits** du morceau et en
  mesurant la sonie obtenue (3 itérations), cible −11 LUFS, drive plafonné à 9 dB.
- Un compte rendu détaillé est affiché ; tout reste ajustable ensuite.

## Qualité — ce qui est vérifié automatiquement

`faderfm_tests` (lancé en intégration continue) vérifie des propriétés **mesurables** :

| Vérification | Résultat |
|---|---|
| Suréchantillonneur x4 (reconstruction 1 kHz) | erreur −102 dB |
| Calibration LUFS (sinus 997 Hz −20 dBFS) | −20,00 LUFS |
| Preset ORIGINAL | identique bit à bit (erreur 0) |
| Multibande neutre 40 Hz–15 kHz | écart ≤ 0,02 dB (pas de problème de phase) |
| True Peak des 6 presets (référence indépendante x16, filtre 2049 coefficients) | ≤ −1,03 dBTP pour un plafond à −1 |
| Musique poussée de +12 dB, sinus fs/4 (pics inter-échantillons +3 dB) | ≤ −1,08 dBTP |
| **Chacun des 69 réglages** (min vs max) | effet mesurable sur le signal |
| AUTO PROCESSING (entrées à −30, −20, −11 dB RMS) | −11 ± 0,4 LUFS, True Peak < −1 dBTP |
| Performance | ~15× le temps réel (un cœur) |

## Compiler depuis les sources

Prérequis : CMake ≥ 3.22, un compilateur C++17 (Visual Studio 2022 ou plus récent, Xcode, GCC/Clang). JUCE 8 est
téléchargé automatiquement (ou indiquer un dossier local avec `-DFADERFM_JUCE_DIR=...`).

```bash
# Windows (Visual Studio 2022 ou plus récent)
cmake -S FADER-FM -B build -A x64
cmake --build build --config Release

# macOS
cmake -S FADER-FM -B build -G Xcode
cmake --build build --config Release

# Linux (paquets : libasound2-dev libfreetype-dev libfontconfig1-dev libxrandr-dev
#        libxinerama-dev libxcursor-dev libxext-dev libgl1-mesa-dev)
cmake -S FADER-FM -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j

# tests du moteur (sans JUCE possible : -DFADERFM_BUILD_JUCE=OFF)
cd build && ctest -C Release --output-on-failure
```

Produits : `FaderFM_artefacts/Release/FADER FM(.exe/.app)`,
`FaderFMPlugin_artefacts/Release/VST3/FADER FM.vst3`, `faderfm-cli_artefacts/Release/faderfm-cli`.

L'export MP3 utilise l'encodeur **LAME** : `lame.exe` à côté de l'application (fourni dans le ZIP
Windows), ou `lame` installé sur le système (Linux : `sudo apt install lame`, macOS :
`brew install lame`).

## Ligne de commande

```bash
faderfm-cli morceau.mp3 sortie.wav --preset "SKYROCK INSPIRED"     # WAV 24 bits
faderfm-cli morceau.mp3 sortie.wav --preset "RADIO FM" --bits 16   # WAV 16 bits + dither
faderfm-cli morceau.mp3 sortie.mp3 --auto --target -10              # AUTO + MP3 320
faderfm-cli --analyse morceau.wav
faderfm-cli --list
```

## Architecture du code

```
FADER-FM/
├── core/                    Moteur DSP C++17 sans dépendance (testable seul)
│   ├── include/faderfm/
│   │   ├── Params.h         Table unique des 69 paramètres (ids stables, plages, unités)
│   │   ├── Biquad.h         Filtres RBJ (double précision), Linkwitz-Riley 4
│   │   ├── Oversampling.h   Suréchantillonneur x4 polyphase, détecteur True Peak x8
│   │   ├── Dynamics.h       Compresseur genou doux, AGC, limiteur True Peak à anticipation
│   │   ├── Meters.h         LUFS M/S/I (BS.1770-4), LRA (EBU 3342), RMS, crête, corrélation
│   │   ├── FaderEngine.h    Chaîne complète, lissage des paramètres, latence constante
│   │   ├── Presets.h        Presets d'usine
│   │   └── AutoProcessor.h  Analyse + réglage automatique borné
│   └── src/
├── shared/                  Code JUCE commun application / plugin
│   ├── FaderProcessor.*     AudioProcessor : paramètres automatisables, A/B, mesures, état
│   ├── FaderEditor.*        Interface du plugin
│   ├── Panels.*             Presets (usine + utilisateur), modules en onglets, mesures
│   ├── Widgets.*            Boutons, VU-mètres, sonie, réduction de gain, spectre, vinyle
│   ├── FaderLookAndFeel.*   Charte : noir profond, vert fluo, anthracite, blanc
│   └── OfflineRenderer.*    Export hors ligne (compensation de latence, dither, LAME)
├── app/                     Application autonome (lecteur, forme d'onde, AUTO, export)
├── plugin/                  Point d'entrée VST3
├── cli/                     faderfm-cli
├── tests/                   Tests mesurables du moteur
└── packaging/               Fichiers du paquet Windows
```

## Pistes d'amélioration

- Préaccentuation 50 µs et filtre 15 kHz « FM réelle » en option, multibande 5 bandes.
- Goniomètre / vectorscope, historique de sonie.
- Encodeur MP3 intégré (sans `lame.exe`), installateur Windows signé.
- Plugin AU (macOS) et AAX.
