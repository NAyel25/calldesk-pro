/**
 * Store — état de l'application et persistance locale.
 *
 * En mode démo, le store est la « source de vérité » (localStorage).
 * Avec un prestataire réel, il deviendrait un simple cache local
 * synchronisé depuis le backend (API + webhooks) : l'interface ne lit
 * que les sélecteurs ci-dessous et n'écrit QUE via Wallet.provider.
 */
(function (W) {
  'use strict';
  const Wallet = (W.Wallet = W.Wallet || {});
  const cfg = Wallet.config;

  const STATE_VERSION = 3;
  const bus = Wallet.Emitter();
  let state = null;

  function persist() {
    try {
      localStorage.setItem(cfg.storageKey, JSON.stringify(state));
    } catch (e) {
      console.warn('Stockage local indisponible, les données de démo ne seront pas conservées.', e);
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(cfg.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === STATE_VERSION) {
          state = parsed;
          return;
        }
      }
    } catch (e) {
      console.warn('État local illisible, régénération des données de démo.', e);
    }
    state = Wallet.seed.create(STATE_VERSION);
    persist();
  }

  const Store = {
    init() {
      load();
      // Synchronisation entre onglets ouverts sur la démo.
      W.addEventListener('storage', (e) => {
        if (e.key === cfg.storageKey && e.newValue) {
          try {
            state = JSON.parse(e.newValue);
            bus.emit('change', { type: 'sync' });
          } catch (_) { /* ignore */ }
        }
      });
    },
    get state() { return state; },
    on: bus.on,

    /** Unique point d'écriture : applique une mutation, persiste, notifie. */
    commit(type, mutator) {
      const result = mutator(state);
      persist();
      bus.emit('change', { type });
      return result;
    },

    reset() {
      const session = state && state.session;
      state = Wallet.seed.create(STATE_VERSION);
      if (session && state.users.some((u) => u.id === session.userId)) state.session = session;
      persist();
      bus.emit('change', { type: 'reset' });
    },

    /* ------------------------- Sélecteurs ------------------------- */
    users() { return state.users; },
    user(id) { return state.users.find((u) => u.id === id) || null; },
    currentUser() { return state.session ? Store.user(state.session.userId) : null; },

    /** Solde = solde d'ouverture + opérations non refusées. */
    balanceOf(userId) {
      const u = Store.user(userId);
      if (!u) return 0;
      let b = u.openingBalance;
      for (const t of state.transactions) {
        if (t.userId === userId && t.status !== 'failed') b += t.amount;
      }
      return b;
    },
    transactionsOf(userId) {
      return state.transactions
        .filter((t) => t.userId === userId)
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    },
    allTransactions() {
      return state.transactions.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    },
    transaction(id) { return state.transactions.find((t) => t.id === id) || null; },

    /** Statistiques d'un mois (offset 0 = mois courant, -1 = précédent). */
    monthStats(userId, offset) {
      const { start, end } = Wallet.utils.monthBounds(offset || 0);
      const s = { received: 0, sent: 0, spending: 0, count: 0, byCategory: {} };
      for (const t of state.transactions) {
        if (t.userId !== userId || t.status === 'failed') continue;
        const d = new Date(t.date);
        if (d < start || d >= end) continue;
        s.count++;
        if (t.type === 'transfer_in' || t.type === 'deposit') s.received += t.amount;
        else if (t.type === 'transfer_out') s.sent += -t.amount;
        if (t.type === 'payment' || t.type === 'withdrawal') {
          s.spending += -t.amount;
          s.byCategory[t.category] = (s.byCategory[t.category] || 0) - t.amount;
        }
      }
      return s;
    },

    /** Solde en fin de journée sur `days` jours (pour le graphique). */
    balanceSeries(userId, days) {
      const U = Wallet.utils;
      const end = U.startOfDay(Date.now());
      const start = new Date(end);
      start.setDate(start.getDate() - (days - 1));
      const txs = state.transactions
        .filter((t) => t.userId === userId && t.status !== 'failed')
        .sort((a, b) => new Date(a.date) - new Date(b.date));
      let bal = Store.user(userId).openingBalance;
      let i = 0;
      // Cumule tout ce qui précède la fenêtre.
      while (i < txs.length && new Date(txs[i].date) < start) bal += txs[i++].amount;
      const out = [];
      for (let d = 0; d < days; d++) {
        const dayEnd = new Date(start);
        dayEnd.setDate(dayEnd.getDate() + d + 1);
        while (i < txs.length && new Date(txs[i].date) < dayEnd) bal += txs[i++].amount;
        const date = new Date(start);
        date.setDate(date.getDate() + d);
        out.push({ date, value: bal });
      }
      return out;
    },

    /** Total sorti aujourd'hui (plafond journalier). */
    outgoingToday(userId) {
      const today = Wallet.utils.startOfDay(Date.now());
      return state.transactions
        .filter((t) => t.userId === userId && t.type === 'transfer_out' && t.status !== 'failed' && new Date(t.date) >= today)
        .reduce((s, t) => s - t.amount, 0);
    },

    beneficiariesOf(userId) { return (state.beneficiaries[userId] || []).slice(); },
    notificationsOf(userId) {
      return state.notifications.filter((n) => n.userId === userId).sort((a, b) => new Date(b.date) - new Date(a.date));
    },
    unreadCount(userId) { return state.notifications.filter((n) => n.userId === userId && !n.read).length; },
    audit() { return state.audit.slice().sort((a, b) => new Date(b.date) - new Date(a.date)); },
  };

  Wallet.store = Store;
})(window);
