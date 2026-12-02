# CALLDESK PRO — Guide de configuration

CALLDESK PRO est un **téléphone logiciel SIP**. Il ne peut pas, seul, joindre le réseau téléphonique :
c’est votre **opérateur VoIP** qui relie votre compte SIP au réseau des fixes et mobiles et vous
attribue un numéro. Une fois le compte saisi, les appels sont **réels** (et facturés par l’opérateur
selon votre offre).

---

## 1. Obtenir un compte SIP et un numéro

Souscrivez chez un opérateur VoIP une offre de type **« ligne SIP »**, **« compte SIP / softphone »**
ou **« trunk SIP »** incluant un **numéro** (géographique 01–05 ou non géographique 09) et des
appels vers les fixes et mobiles. En France, la plupart des opérateurs VoIP grand public et
professionnels proposent ce type d’offre ; vérifiez qu’elle autorise l’usage d’un
**softphone/équipement SIP tiers** (certaines box n’exposent pas leurs identifiants SIP).

Un IPBX d’entreprise (3CX, Asterisk/FreePBX, Wildix, Centile…) fonctionne aussi : demandez à
l’administrateur un **poste SIP** (extension).

Relevez dans l’espace client de l’opérateur :

| Information | Où la saisir dans CALLDESK PRO | Exemple |
|---|---|---|
| Serveur / domaine / registrar SIP | **Serveur SIP** | `sip.operateur.fr` ou `sip.operateur.fr:5060` |
| Identifiant / login / nom d’utilisateur SIP | **Identifiant SIP** | `0033972123456` |
| Mot de passe SIP (différent du mot de passe de l’espace client) | **Mot de passe SIP** | — |
| Identifiant d’authentification (seulement s’il diffère du login) | **Identifiant d’authentification** | `user_auth` |
| Proxy sortant (rarement) | Paramètres avancés → **Proxy sortant** | `proxy.operateur.fr:5060` |
| Numéro attribué | **Numéro attribué** | `09 72 12 34 56` |

## 2. Saisir le compte

1. Ouvrez **Compte SIP** dans la barre latérale.
2. Remplissez **Serveur SIP**, **Identifiant SIP**, **Mot de passe SIP** (et le numéro).
3. Transport : laissez **UDP** sauf indication contraire de l’opérateur (TCP ou TLS).
4. Cliquez sur **Enregistrer et se connecter**.
5. Le voyant devient **vert « Connecté au fournisseur »** : vous pouvez appeler et recevoir des appels.

Le mot de passe est chiffré par Windows (DPAPI, lié à votre session) et n’est jamais réaffiché ni
renvoyé à l’interface.

## 3. Paramètres avancés

| Paramètre | Rôle | Valeur conseillée |
|---|---|---|
| **Format des numéros composés** | Certains opérateurs exigent le format international | « Tel que saisi » ; sinon « +33 » ou « 0033 » |
| **Indicatif pays** | Conversion 06… → +336… | `33` |
| **Serveur STUN** | Découvre l’adresse publique derrière une box pour l’audio | `stun.l.google.com:19302` (vide = désactivé) |
| **Durée d’enregistrement** | Renouvellement de l’inscription au serveur | 300 s (accepté ou ajusté par le serveur) |
| **Port SIP local** | Port d’écoute | 0 = automatique |
| **Ports RTP** | Plage des ports audio | 10000–20000 |

## 4. Audio

*Paramètres → Microphone / Haut-parleurs et sonnerie* :

- choisissez le **micro**, la **sortie d’écoute** (casque) et la **sortie de sonnerie** (par ex. les
  haut-parleurs du PC pour entendre sonner sans casque) ;
- **Tester** le micro (jauge) et **Jouer un son** sur chaque sortie ;
- choisissez la **sonnerie** parmi les sonneries intégrées (Trille, Téléphone classique, Carillon,
  Marimba, Douce, Numérique, Pulsation) ou **Importer un fichier** pour utiliser votre propre son
  (MP3, WAV, OGG, M4A, AAC, FLAC ; 15 Mo max, joué en boucle). Le fichier est copié dans
  `%APPDATA%\CALLDESK PRO` : vous pouvez supprimer l’original. **Écouter** pour l’essayer ;
- réglez les volumes ; gardez **Annulation d’écho**, **Réduction du bruit** et **Gain automatique**
  activés (un **casque** reste la meilleure garantie contre l’écho) ;
- en appel : **Muet**, **Attente**, **Clavier** (touches DTMF pour les serveurs vocaux) et volume.

## 5. Utilisation

- **Appeler** : *Clavier* → saisissez le numéro (clavier de l’écran ou du PC, « + » par appui long
  sur 0) → bouton vert ou **Entrée**. Également depuis *Contacts*, *Historique* (rappeler) et les
  favoris du *Tableau de bord*.
- **Appel entrant** : fiche plein écran + notification Windows + sonnerie. **Accepter** (Entrée) ou
  **Refuser** (Échap). Un refus renvoie « occupé » à l’appelant (ou sa messagerie selon l’opérateur).
- **Double appel** : accepter un 2ᵉ appel met le 1ᵉʳ en attente ; reprise depuis la fiche d’appel.
- **Réduire** la fiche d’appel (icône en haut à droite) pour consulter les contacts pendant l’appel.
- Fermer la fenêtre la **réduit dans la zone de notification** : les appels entrants restent reçus.

## 6. Mode démonstration

*Paramètres → Mode de fonctionnement → Démonstration*. La ligne SIP est **déconnectée** ; aucun
paquet n’est envoyé au réseau. Un bandeau orange « MODE DÉMONSTRATION — AUCUN APPEL RÉEL » est
affiché en permanence ; les appels simulés sont marqués **DÉMO** dans l’historique et exclus des
statistiques du mode réel. Votre voix vous est renvoyée (écho) pour tester micro et haut-parleurs.
Bouton **Simuler** pour un appel entrant ; un numéro finissant par `486` simule « occupé », par
`404` « numéro inexistant ».

## 7. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| « Identifiant ou mot de passe SIP refusé » | Identifiants erronés | Vérifiez login / mot de passe SIP / identifiant d’authentification. Nouvel essai auto. après 5 min (évite le bannissement par l’opérateur) |
| « Le serveur SIP ne répond pas » | Serveur/port faux, pare-feu | Vérifiez l’orthographe du serveur, essayez TCP, vérifiez le pare-feu |
| Appel « Numéro inexistant » | Format attendu différent | Paramètres avancés → format **+33** ou **0033** |
| « Appel interdit par le fournisseur » (403) | Crédit, destination non incluse, numéro présenté non autorisé | Vérifiez l’offre / le crédit chez l’opérateur |
| On n’entend rien / audio dans un seul sens | NAT / pare-feu | Laissez STUN activé, essayez TCP, autorisez l’application dans le pare-feu, désactivez le « SIP ALG » de la box |
| Pas d’appels entrants | Pare-feu, NAT | Réinstallez (règles pare-feu), laissez l’app ouverte ou dans la zone de notification |
| Pas de notification | Raccourci Menu Démarrer absent / mode Ne pas déranger | Lancez l’app depuis le raccourci installé ; vérifiez *Paramètres Windows → Notifications* |
| Micro inaccessible | Autorisation Windows | *Confidentialité → Microphone → Applications de bureau* |
| Écho chez le correspondant | Haut-parleurs + micro du PC | Utilisez un casque |

**Journaux** : *Paramètres → Journaux → Ouvrir le dossier* (`%APPDATA%\CALLDESK PRO\logs`).
Activez **Journal SIP détaillé** pour une trace complète des échanges SIP à transmettre au support de
l’opérateur (les mots de passe et réponses d’authentification sont masqués) ; désactivez-le ensuite
car il contient des numéros.

## 8. Sécurité et confidentialité

- **Mot de passe SIP** : chiffré par Windows DPAPI, jamais affiché ni journalisé.
- **Contacts et historique** : base SQLite chiffrée **AES-256-GCM** (`calldesk.db.enc`), clé
  aléatoire protégée par DPAPI ; écriture atomique.
- **Aucun enregistrement des conversations**, aucune télémétrie, aucune donnée envoyée à un tiers
  (hors signalisation avec votre opérateur et requête STUN si activée).
- **Interface isolée** : Electron `contextIsolation` + `sandbox`, pas de Node.js dans l’interface,
  CSP stricte, navigation et fenêtres externes bloquées, seule la permission micro est accordée.
- **Signalisation chiffrée** : transport **TLS** (certificat du serveur vérifié).
- Conservation de l’historique réglable (30 j, 90 j, 1 an, illimitée) ; effacement complet possible.

## 9. Appels d’urgence

La joignabilité des numéros d’urgence (112, 15, 17, 18, 114) et la localisation dépendent de votre
opérateur VoIP et de votre connexion. Sans Internet ou sans courant, aucun appel n’est possible :
gardez un autre moyen d’appel.
