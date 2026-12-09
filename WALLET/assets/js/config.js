/**
 * Configuration de l'application.
 *
 * MODE DÉMONSTRATION : toutes les données sont fictives et stockées
 * uniquement dans le navigateur (localStorage). Aucun argent réel.
 *
 * Pour brancher un prestataire de paiement agréé plus tard, passer
 * `provider` à "http" et renseigner `api.baseUrl` vers VOTRE serveur
 * (backend) — jamais directement vers le prestataire depuis le navigateur.
 * Voir docs/ARCHITECTURE.md.
 */
(function (W) {
  'use strict';
  const Wallet = (W.Wallet = W.Wallet || {});

  Wallet.config = Object.freeze({
    appName: 'Vela',
    mode: 'demo',                 // 'demo' | 'production'
    provider: 'demo',             // 'demo' | 'http'
    api: { baseUrl: null, timeoutMs: 15000 },
    currency: 'EUR',
    locale: 'fr-FR',
    storageKey: 'vela-wallet-demo-v1',
    demoPin: '1234',              // code PIN de démonstration (affiché à l'écran)
    limits: Object.freeze({
      perTransfer: 5_000_00,      // 5 000 € par virement (centimes)
      dailyOut: 10_000_00,        // 10 000 € par jour
      minTransfer: 1_00,          // 1 €
    }),
    simulatedLatencyMs: 1100,     // latence simulée des opérations
  });
})(window);
