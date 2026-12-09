/**
 * Référentiels : types d'opérations et catégories de dépenses.
 */
(function (W) {
  'use strict';
  const Wallet = (W.Wallet = W.Wallet || {});

  Wallet.catalog = Object.freeze({
    types: {
      payment:      { label: 'Paiement carte',       icon: 'card',    tone: 'neutral' },
      transfer_in:  { label: 'Virement reçu',        icon: 'receive', tone: 'pos' },
      transfer_out: { label: 'Virement envoyé',      icon: 'send',    tone: 'neutral' },
      deposit:      { label: 'Dépôt',                icon: 'download', tone: 'pos' },
      withdrawal:   { label: 'Retrait',              icon: 'cash',    tone: 'neutral' },
      adjustment:   { label: 'Ajustement de démo',   icon: 'adjust',  tone: 'warn' },
    },
    categories: {
      groceries:     { label: 'Courses',       icon: 'cart',      color: '#3ddc97' },
      restaurants:   { label: 'Restaurants',   icon: 'coffee',    color: '#ffb547' },
      transport:     { label: 'Transport',     icon: 'car',       color: '#5d8dff' },
      subscriptions: { label: 'Abonnements',   icon: 'repeat',    color: '#c084fc' },
      shopping:      { label: 'Shopping',      icon: 'bag',       color: '#ff7eb6' },
      leisure:       { label: 'Loisirs',       icon: 'film',      color: '#4fc3ff' },
      housing:       { label: 'Logement',      icon: 'home2',     color: '#f59e7b' },
      bills:         { label: 'Factures',      icon: 'zap',       color: '#facc15' },
      income:        { label: 'Revenus',       icon: 'briefcase', color: '#3ddc97' },
      transfers:     { label: 'Virements',     icon: 'repeat',    color: '#8f7dff' },
      cash:          { label: 'Espèces',       icon: 'cash',      color: '#94a3b8' },
      other:         { label: 'Autre',         icon: 'hash',      color: '#94a3b8' },
    },
    statuses: {
      completed: { label: 'Effectuée', badge: 'pos' },
      pending:   { label: 'En attente', badge: 'warn' },
      failed:    { label: 'Refusée', badge: 'neg' },
    },
  });
})(window);
