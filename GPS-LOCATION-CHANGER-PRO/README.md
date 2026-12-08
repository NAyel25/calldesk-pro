# GPS Location Changer Pro

Simulation de position GPS **pour le test d'applications**, avec les API officielles de chaque plateforme.

| Plateforme | Ce qui est possible | Comment |
|---|---|---|
| 🤖 **Android** | ✅ Position simulée pour **tout le téléphone** (point fixe ou trajet) | App Android + « application de position fictive » (Options pour les développeurs) |
| 🍎 **iPhone** | ⚠️ Uniquement via **Xcode** sur un Mac (iPhone branché) | Console web ▸ export GPX ▸ Xcode *Simulate Location* |
| 🌐 **Web** | Préparation : carte, recherche, trajets, favoris, aperçu animé, export GPX / commande adb | `web/index.html` |

---

## 1. Architecture

```
GPS-LOCATION-CHANGER-PRO/
├── android/                      Projet Android Studio (Kotlin)
│   ├── core/                     Kotlin pur, sans Android, testé unitairement
│   │   ├── Geo.kt                distance, cap, interpolation (grand cercle)
│   │   ├── RouteSimulator.kt     déplacement à vitesse constante, boucle, progression
│   │   ├── CoordinateParser.kt   « 48.85, 2.29 », « 48,85 ; 2,29 », degrés-minutes-secondes
│   │   ├── Gpx.kt                lecture et écriture GPX (compatibles Xcode et émulateur)
│   │   └── Favorites.kt          sérialisation des favoris
│   └── app/                      Application (Jetpack Compose + osmdroid)
│       ├── ui/                   MainActivity, MainScreen, OsmMap, MainViewModel, Theme
│       ├── sim/                  MockLocationEngine (API officielles), MockLocationService
│       │                         (service au premier plan), SimulationBus (état partagé)
│       └── data/                 FavoritesStore (local), GeocodingClient (Nominatim/OSM)
├── web/                          Console web (HTML/JS, Leaflet), même logique dans geo.js
│   └── tests/                    Tests Node (node --test)
└── ios/                          LocationProbe : app SwiftUI de vérification pour Xcode
```

**Flux Android :**

```
 Interface (Compose) ──▶ MainViewModel ──▶ MockLocationService (premier plan, 1 Hz)
                                                  │  RouteSimulator.sampleAt(t)
                                                  ▼
                                         MockLocationEngine
                     ┌────────────────────────────┼─────────────────────────────┐
     LocationManager.setTestProviderLocation   (gps + network)   FusedLocationProviderClient.setMockLocation
                                                  │
                                    SimulationBus (StateFlow) ──▶ carte, panneau, notification
```

**Choix techniques :**
- **Évolutivité :** toute la logique (calculs, simulation, GPX) est dans `core`, en Kotlin pur.
  Elle est testable sans téléphone et réutilisable (Kotlin Multiplatform, serveur…). `web/geo.js`
  en est le portage JavaScript, couvert par les mêmes cas de test.
- **Sécurité :** aucune donnée envoyée à un serveur maison. Les favoris restent sur l'appareil
  (SharedPreferences privées ou localStorage). Le seul trafic réseau est le fond de carte et la
  recherche d'adresses (OpenStreetMap). L'appli n'utilise pas le root, pas d'API privée et pas de
  contournement de détection.
- **Cartes sans clé d'API :** OpenStreetMap, fond sombre CARTO.

## 2. Limites techniques (à connaître)

**Android**
- La simulation n'est autorisée que pour l'app choisie dans *Options pour les développeurs ▸
  Sélectionner une application de position fictive*. Sinon Android refuse (`SecurityException`).
- Android **marque chaque position simulée** (`Location.isMock() == true`). C'est voulu par le système :
  une application peut savoir qu'une position est fictive et réagir (refus, avertissement, voire
  blocage de compte pour certains réseaux sociaux ou jeux). Ce projet ne cherche pas à le masquer.
- Les applis qui lisent le GPS via Google Play services sont couvertes par `setMockMode`. Celles
  qui utilisent d'autres sources (Wi-Fi, IP, antennes) peuvent encore voir la vraie position.
- La simulation s'arrête si le service est tué. Le service au premier plan et sa notification limitent ce risque.

**iOS**
- Aucune API publique ne permet à une app de modifier la position du système. Les apps qui le
  prétendent passent par un ordinateur, une API privée ou un appareil jailbreaké.
- Méthode officielle : Xcode ▸ *Debug ▸ Simulate Location* avec un fichier GPX, pendant une
  session de débogage. Voir [`ios/LISEZ-MOI.md`](ios/LISEZ-MOI.md).
- iOS 15+ marque ces positions (`CLLocationSourceInformation.isSimulatedBySoftware`).

**Web**
- Un site ne peut pas changer la position d'un téléphone. La console prépare et prévisualise,
  puis exporte vers les outils ci-dessus.

## 3. Installation

### Android : APK prêt à installer
1. Onglet **Actions** du dépôt GitHub ▸ workflow **GPS Location Changer Pro** ▸ dernière exécution
   réussie ▸ *Artifacts* ▸ `GPS-Location-Changer-Pro-apk` (ZIP contenant `app-debug.apk`).
2. Copiez l'APK sur le téléphone et ouvrez-le (autorisez « Installer des applis inconnues »).
3. *Paramètres ▸ À propos du téléphone* ▸ touchez 7 fois **Numéro de build**.
4. *Paramètres ▸ Système ▸ Options pour les développeurs* ▸ **Sélectionner une application de
   position fictive** ▸ *GPS Location Changer Pro*.
5. Ouvrez l'app, autorisez la localisation et les notifications, choisissez un point puis **Démarrer**.

### Android : compiler soi-même
- Android Studio (Ladybug ou plus récent) ▸ *Open* ▸ dossier `android/` ▸ ▶ Run.
- En ligne de commande : `cd android && ./gradlew :app:assembleDebug`
  (JDK 17 et SDK Android 35). L'APK est dans `app/build/outputs/apk/debug/`.

### Console web
Ouvrez `web/index.html` dans un navigateur (double-clic), sans installation. Pour l'utiliser
depuis un téléphone, servez le dossier : `cd web && npx serve` ou `python3 -m http.server`.

### iPhone
Voir [`ios/LISEZ-MOI.md`](ios/LISEZ-MOI.md) (Mac + Xcode requis).

## 4. Procédures de test

### Tests automatiques
```bash
cd android && ./gradlew :core:test               # 19 tests : géodésie, simulateur, analyse, GPX, favoris
cd web && node --test tests/*.test.js            # 6 groupes : même logique côté web
```
Sur appareil ou émulateur (`./gradlew :app:connectedDebugAndroidTest`), 3 tests instrumentés vérifient que :
- l'injection est **refusée** tant que l'app n'est pas l'application de position fictive ;
- une position injectée (Tokyo, altitude 40 m, ± 4 m) est **reçue telle quelle** par une app qui
  écoute le GPS, et marquée `isMock = true` ;
- l'écran principal démarre sans erreur.

Tous ces tests tournent automatiquement sur GitHub Actions (émulateur Android 14) à chaque
modification, et l'APK est compilé au passage.

### Recette manuelle Android
| # | Action | Résultat attendu |
|---|---|---|
| 1 | Démarrer **sans** avoir choisi l'app de position fictive | Fenêtre « Activer la position fictive » + bouton vers les options |
| 2 | Configurer l'app de position fictive, revenir, *Développeur* | « Application de position fictive sélectionnée » au vert |
| 3 | Rechercher « Tokyo », choisir le résultat, **Démarrer** | Notification « GPS Location Changer Pro actif ». Google Maps se place à Tokyo |
| 4 | Saisir `40.6892, -74.0445` | Le marqueur se place sur la statue de la Liberté |
| 5 | Mode développeur pendant la simulation | La position lue par Android est identique et `isMock = true` |
| 6 | Mode **Trajet**, 3 points, « Voiture », Démarrer | Le point cyan avance à environ 50 km/h, la barre de progression se remplit |
| 7 | Bouton *Arrêter* de la notification | La simulation s'arrête et Maps revient à la vraie position |
| 8 | ☆, nommer « Bureau », puis Favoris ▸ Bureau | La position est restaurée, même après redémarrage de l'app |
| 9 | Exporter un trajet depuis la console web, puis *GPX* dans l'app | Le trajet est importé en mode Trajet |

### Émulateur Android (sans téléphone)
- Lancer l'app dans l'émulateur et procéder comme sur un téléphone, **ou**
- Console web ▸ *Développeur* ▸ copier `adb emu geo fix <lon> <lat> <alt>`, **ou**
- Émulateur ▸ *Extended controls ▸ Location ▸ Load GPX/KML* avec le GPX exporté.

## 5. Utilisation responsable
Outil destiné au **développement et au test** de vos propres applications. Utiliser une fausse
position pour tromper un service (réseaux sociaux, jeux, applis de rencontre, pointage…) peut
enfreindre ses conditions d'utilisation et entraîner la suspension du compte.
