# Vela Wallet — architecture

Application web **autonome** (HTML/CSS/JavaScript, aucune dépendance, aucun build), conçue comme une
démonstration : **toutes les données sont fictives** et restent dans le navigateur (`localStorage`).

## Arborescence

```
WALLET/
├── index.html                    Point d'entrée (bandeau « MODE DÉMO » permanent, CSP stricte)
├── assets/css/styles.css         Design system sombre, responsive, animations
├── assets/js/
│   ├── config.js                 Mode, prestataire actif, plafonds, PIN de démo
│   ├── core/
│   │   ├── utils.js              Montants en centimes, dates, échappement HTML, CSV…
│   │   ├── catalog.js            Types d'opérations, catégories, statuts
│   │   ├── seed.js               Génération déterministe des données fictives
│   │   └── store.js              État + persistance + sélecteurs (solde, stats, séries)
│   ├── services/
│   │   ├── payment-provider.js   Contrat PaymentProvider : DemoProvider / HttpProvider
│   │   └── qr.js                 Encodeur QR Code (ISO 18004) maison
│   ├── ui/                       Icônes, composants (modales, PIN, graphiques), carte 3D
│   ├── pages/                    Un module par écran (rendu + interactions)
│   └── app.js                    Coquille, routeur (#/…), notifications
├── tests/parcours.e2e.cjs        29 vérifications de bout en bout (Playwright)
└── docs/ARCHITECTURE.md
```

## Principes

- **Montants en centimes** (entiers) partout : aucune erreur d'arrondi.
- **Solde dérivé** : `solde = solde d'ouverture + Σ opérations non refusées`. Rien n'est « écrasé » :
  une modification administrateur crée une opération « Ajustement de démo » et une entrée d'audit.
- **Lecture via le store, écriture via le provider** : les écrans ne modifient jamais les données
  directement ; toute opération passe par `Wallet.provider` (virement, dépôt, retrait, carte, profil,
  administration…).
- **Sécurité front** : échappement systématique, CSP (`script-src 'self'`), pas de `eval`, pas de
  ressource externe.
- **Données fictives identifiables** : cartes en `9999…`, IBAN à clé `00` (invalide), téléphones dans
  la plage ARCEP réservée à la fiction (06 39 98), références `DEMO-…`, champ `demo: true`.

## Intégrer un prestataire de paiement agréé

L'interface dépend uniquement du contrat documenté en tête de `services/payment-provider.js`.
Pour passer en réel :

1. **Backend obligatoire.** Créer une API (Node, Python, …) qui détient les clés du prestataire
   (établissement de paiement / de monnaie électronique agréé, ou offre « Banking-as-a-Service »).
   Les clés ne doivent **jamais** être dans le navigateur.
2. Implémenter côté serveur les routes appelées par `HttpProvider` (`/transfers`, `/deposits`,
   `/withdrawals`, `/payment-requests`, `/cards/current`, `/beneficiaries`, `/me…`, `/auth/…`).
3. Dans `config.js` : `provider: 'http'`, `mode: 'production'`, `api.baseUrl: 'https://api.votre-domaine'`.
4. Remplacer le store local par un cache alimenté par l'API et les **webhooks** du prestataire
   (statuts `pending → completed/failed`).
5. Obligations à couvrir côté backend / prestataire : KYC et LCB-FT, authentification forte DSP2
   (SCA / 3-D Secure — le PIN de démo n'en est qu'une illustration), plafonds, clés d'idempotence
   (déjà envoyées par `HttpProvider`), journalisation, RGPD.
6. Retirer les fonctions propres à la démo : `simulateIncoming`, ajustement manuel des soldes
   (`HttpProvider.admin.adjustBalance` les refuse déjà), réinitialisation, bandeau démo.

## Tests

```bash
node WALLET/tests/parcours.e2e.cjs   # nécessite Playwright + Chromium
```
Couvre : connexion, solde 12 500 €, graphique, masquage, dépôt, carte (PIN faux puis juste,
retournement, gel, finition), filtres + recherche + export CSV, virement complet avec contrôle des
plafonds, nouveau bénéficiaire, QR + simulation de réception, copie, notifications, profil, changement
de PIN, administration (ajustement avec motif obligatoire, suspension, création), contrôle d'accès,
refus d'un compte suspendu, affichage mobile.
