# CALLDESK PRO — Guide d’installation

## 1. Configuration requise

| Élément | Minimum |
|---|---|
| Système | Windows 10 (64 bits) version 1903 ou plus récente, ou Windows 11 |
| Processeur / mémoire | Double cœur, 4 Go de RAM |
| Espace disque | 450 Mo |
| Audio | Micro + haut-parleurs, ou **casque micro (recommandé)** |
| Réseau | Connexion Internet (débit ≥ 100 kbit/s par appel, faible latence) |
| Opérateur | Un **compte SIP** chez un opérateur VoIP (voir le guide de configuration) |

## 2. Installer

1. Copiez `CALLDESK-PRO-Setup-1.0.0.exe` sur le PC.
2. Double-cliquez dessus.
   - **Windows SmartScreen** peut afficher « Windows a protégé votre ordinateur » : l’installateur
     n’est pas signé par un certificat de signature de code. Cliquez sur **Informations
     complémentaires → Exécuter quand même**. (Pour un déploiement en entreprise, signez
     l’installateur : voir § 6.)
3. Acceptez l’élévation administrateur (UAC). Elle sert à :
   - installer dans `C:\Program Files\CALLDESK PRO` ;
   - créer les **règles du pare-feu Windows** autorisant la signalisation SIP et l’audio RTP entrants
     pour `CALLDESK PRO.exe` (indispensable pour recevoir des appels).
4. Suivez l’assistant (accueil → conditions → dossier → installation → terminer).

L’installateur crée un raccourci **Menu Démarrer** et **Bureau**. Ces raccourcis portent
l’identifiant d’application `com.calldesk.pro`, nécessaire aux **notifications Windows** d’appel entrant.

## 3. Premier lancement

1. Ouvrez **CALLDESK PRO**. Sans compte configuré, l’écran **Compte SIP** s’affiche.
2. Windows demande l’accès au **microphone** au premier appel. Si l’accès est refusé :
   *Paramètres Windows → Confidentialité et sécurité → Microphone* → activez
   « Autoriser les applications de bureau à accéder au microphone ».
3. Configurez votre compte (voir `CONFIGURATION.md`) ou essayez d’abord le **mode démonstration**
   (*Paramètres → Mode de fonctionnement → Démonstration*).

## 4. Mise à jour

Lancez simplement le nouvel installateur : l’application en cours est fermée, les fichiers sont
remplacés, **vos données sont conservées** (`%APPDATA%\CALLDESK PRO`).

## 5. Désinstallation

*Paramètres Windows → Applications → CALLDESK PRO → Désinstaller*. Le désinstalleur supprime le
programme, les raccourcis et les règles de pare-feu, puis propose de supprimer vos données
personnelles (contacts, historique, compte SIP).

## 6. Construire l’installateur depuis le code source

Prérequis : Node.js 20+ (testé avec Node 22).

```bash
npm install
npm test             # tests unitaires + intégration SIP (si Asterisk est installé)
npm run dist:win     # => release/CALLDESK-PRO-Setup-<version>.exe
```

`dist:win` enchaîne :
1. `npm run build` — vérification TypeScript, compilation du processus principal (esbuild) et de
   l’interface (Vite) ;
2. `electron-builder --win dir` — application Windows x64 empaquetée (`release/win-unpacked`) ;
3. `scripts/win-resources.cjs` — icône et informations de version de l’exécutable (pur JavaScript,
   aucun Wine requis) ;
4. `scripts/build-installer.sh` — installateur NSIS (`installer/calldesk.nsi`).

Sous Windows, l’étape 4 nécessite NSIS 3 (`makensis` dans le PATH, + plugin WinShell fourni par
electron-builder dans `%LOCALAPPDATA%\electron-builder\Cache`) ; le plus simple est de construire
sous Linux/WSL.

**Signature de code (recommandé en production)** : signez `release/win-unpacked/CALLDESK PRO.exe`
puis l’installateur avec `signtool sign /fd sha256 /tr http://timestamp.digicert.com /td sha256 /a <fichier>`
et un certificat de signature de code (idéalement EV pour éviter SmartScreen).

## 7. Développement

```bash
npm run dev          # Vite + Electron avec rechargement à chaud de l'interface
npm run typecheck
npm run e2e          # test de bout en bout de l'application (Playwright)
```
