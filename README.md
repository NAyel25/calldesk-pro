# CALLDESK PRO

## ⬇️ Installer sur Windows

1. Cliquez sur le bouton vert **Code** (en haut de cette page) → **Download ZIP**.
2. Ouvrez le ZIP téléchargé → **Extraire tout**.
3. Ouvrez le dossier **INSTALLATEUR-WINDOWS** et double-cliquez sur **ASSEMBLER-ET-INSTALLER.bat**.
4. Si Windows affiche « Windows a protégé votre ordinateur » : **Informations complémentaires → Exécuter quand même**.
5. Suivez l’assistant : Oui → Suivant → J’accepte → Installer → Fermer.


Téléphone logiciel (softphone) SIP professionnel pour **Windows 10 / 11** : appels réels vers les
fixes et mobiles via votre opérateur VoIP, appels entrants avec présentation du numéro, contacts,
historique et tableau de bord, dans une interface sombre premium.

- 📦 Installation : [`docs/INSTALLATION.md`](docs/INSTALLATION.md)
- ⚙️ Configuration du compte SIP, audio, dépannage : [`docs/CONFIGURATION.md`](docs/CONFIGURATION.md)
- 🖼️ Captures : [`screenshots/`](screenshots)

## Fonctionnalités

| | |
|---|---|
| Appels sortants fixes / mobiles | SIP INVITE + authentification Digest (MD5, SHA-256), format national / +33 / 0033 |
| Appels entrants | Présentation du numéro (From / P-Asserted-Identity), nom du contact, numéro masqué |
| Audio | Micro et haut-parleurs Windows choisis séparément, sortie de sonnerie dédiée, 7 sonneries au choix ou votre propre fichier audio, G.711 A-law/µ-law, tampon de gigue |
| Clavier | Composition (écran ou clavier PC), DTMF en appel (RFC 4733, repli SIP INFO) |
| Contrôles | Accepter, refuser, raccrocher, muet, mise en attente (re-INVITE), double appel, volume |
| Historique | Entrants / sortants / manqués, durée, motif d’échec, recherche, rappel, ajout aux contacts |
| Contacts | Création, édition, favoris, recherche, import / export CSV (Excel) |
| Tableau de bord | Statistiques du jour et de la semaine, graphique 7 jours, favoris, correspondants fréquents |
| Notifications | Notifications Windows d’appel entrant et manqué, clignotement de la barre des tâches |
| Réseau | UDP / TCP / TLS, DNS SRV, rport + STUN + RTP symétrique (NAT), reconnexion auto (changement de réseau, veille) |
| Erreurs | Codes SIP traduits (occupé, numéro inexistant, crédit, refus…), tonalités d’occupation / d’erreur, coupure audio détectée |
| Sécurité | Mot de passe DPAPI, base AES-256-GCM, aucune conversation enregistrée, Electron isolé + CSP |
| Mode démo | Strictement séparé du moteur réel, signalé en permanence, appels marqués DÉMO |

## Architecture

```
src/
├── main/                    Processus principal Electron (Node.js)
│   ├── sip/                 Moteur SIP/RTP natif TypeScript (aucun module natif)
│   │   ├── message.ts       Analyse / sérialisation SIP, découpage de flux TCP
│   │   ├── transport.ts     UDP, TCP, TLS + résolution DNS SRV/A
│   │   ├── digest.ts        Authentification Digest (RFC 2617/7616/8760)
│   │   ├── userAgent.ts     REGISTER, INVITE/ACK/BYE/CANCEL, re-INVITE, transactions, NAT
│   │   ├── sdp.ts           Offre / réponse SDP (RFC 3264)
│   │   ├── rtp.ts           RTP 20 ms, DTMF RFC 4733, RTP symétrique
│   │   ├── g711.ts          Codecs PCMA / PCMU
│   │   └── stun.ts          Client STUN (RFC 5389)
│   ├── demo/demoEngine.ts   Moteur de démonstration (séparé, aucun accès réseau)
│   ├── phone.ts             Orchestration : moteur actif, historique, notifications
│   ├── db.ts                SQLite (sql.js/WebAssembly) chiffrée AES-256-GCM
│   ├── secure.ts            DPAPI (safeStorage), chiffrement, écritures atomiques
│   ├── config.ts            Paramètres + validation
│   ├── csv.ts               Import / export contacts
│   ├── main.ts              Fenêtre, zone de notification, IPC, réseau
│   └── preload.ts           API minimale exposée à l’interface
├── renderer/                Interface React + TypeScript (Vite)
│   ├── audio/AudioEngine.ts Micro → réseau, réseau → haut-parleurs (AudioWorklet 8 kHz), tonalités
│   ├── public/worklets/     Capture et lecture PCM temps réel
│   ├── pages/               Tableau de bord, Clavier, Historique, Contacts, Compte SIP, Paramètres
│   └── components/          Fiche d’appel (entrant / en cours / réduit), clavier, UI
└── shared/                  Types et normalisation des numéros
```

**Choix techniques.** Electron (Chromium fournit la capture audio Windows avec annulation d’écho,
le choix des périphériques et les notifications) + React/TypeScript. Le moteur SIP est écrit en
TypeScript pur plutôt qu’en liaison PJSIP native : il se compile pour Windows sans chaîne C++,
fonctionne avec **tout opérateur SIP standard en UDP/TCP/TLS** (contrairement aux piles WebRTC qui
exigent du SIP sur WebSocket, rarement proposé par les opérateurs), et il est testé contre un vrai
serveur SIP (Asterisk). SQLite est embarqué en WebAssembly (sql.js) : aucune compilation native.

## Tests

```bash
npm test        # 22 tests : unitaires + intégration SIP réelle contre Asterisk
npm run e2e     # application Electron pilotée par Playwright (démo + appel SIP réel si SIP_SERVER est défini)
```

Les tests d’intégration démarrent un **Asterisk** local (s’il est installé) et vérifient :
enregistrement UDP et TCP, refus d’un mauvais mot de passe, appel sortant avec audio aller-retour
(écho), occupé, DTMF reconnus par le serveur, raccrochage distant, appel entrant (présentation du
numéro et du nom, audio bidirectionnel, mise en attente / reprise, muet, raccrochage), appel manqué,
refus, et annulation pendant la préparation audio.

Le test de bout en bout pilote l’application Electron empaquetée : configuration du compte depuis
l’interface, appel réel vers Asterisk — journal : `RTP envoyés 179 (micro 179), reçus 179, perdus 0`.

## Limites connues

- Codecs **G.711** uniquement (supportés par tous les opérateurs téléphoniques) ; pas d’Opus, G.722, G.729.
- Audio **RTP non chiffré** (pas de SRTP) ; la signalisation peut être chiffrée en TLS.
- Pas de transfert d’appel ni de conférence à trois.
- Installateur **non signé** (avertissement SmartScreen) : voir la signature de code dans le guide d’installation.
- Construit et testé sous Linux (moteur, application empaquetée, installateur) ; à valider sur un poste
  Windows réel avec l’opérateur choisi avant un déploiement à grande échelle.

## 💳 Vela Wallet (démo de portefeuille numérique)

Dossier [`WALLET/`](WALLET) : application de portefeuille numérique (tableau de bord, carte virtuelle 3D,
transactions, envoi/réception avec QR code, profil, administration). **Données 100 % fictives, aucun argent
réel.** Ouvrez `WALLET/index.html` dans un navigateur — voir [`WALLET/LISEZ-MOI.txt`](WALLET/LISEZ-MOI.txt)
et [`WALLET/docs/ARCHITECTURE.md`](WALLET/docs/ARCHITECTURE.md).
