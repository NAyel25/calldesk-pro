/**
 * Couche « prestataire de paiement » (Payment Provider).
 *
 * L'interface utilisateur n'écrit JAMAIS directement dans le store :
 * toute opération financière passe par `Wallet.provider`, qui respecte
 * le contrat ci-dessous. Deux implémentations :
 *
 *  - DemoProvider : simule les opérations localement (données fictives).
 *  - HttpProvider : squelette prêt pour une intégration réelle via VOTRE
 *    backend, lui-même connecté à un prestataire agréé (établissement de
 *    paiement / de monnaie électronique). Désactivé par défaut.
 *
 * Contrat (toutes les méthodes renvoient une Promise) :
 *   createTransfer({ userId, beneficiary, amount, note, pin })  → Operation
 *   simulateIncoming({ userId, amount?, from? })                 → Operation
 *   createDeposit({ userId, amount })                            → Operation
 *   createWithdrawal({ userId, amount, pin })                    → Operation
 *   createPaymentRequest({ userId, amount?, note? })             → PaymentRequest
 *   updateCard({ userId, patch })                                → Card
 *   verifyPin({ userId, pin })                                   → true | ProviderError
 *   addBeneficiary({ userId, name, iban })                       → Beneficiary
 *   updateProfile / updateSettings / changePin / revokeSession / markNotificationsRead
 *   admin.adjustBalance({ actorId, userId, newBalance, reason })  → Operation
 *   admin.setUserStatus({ actorId, userId, status })             → User
 *   admin.createUser({ actorId, firstName, lastName, email, initialBalance }) → User
 *
 * Montants : entiers en centimes. Les erreurs sont des ProviderError
 * { code, message } avec un message lisible en français.
 */
(function (W) {
  'use strict';
  const Wallet = (W.Wallet = W.Wallet || {});
  const U = Wallet.utils;
  const cfg = Wallet.config;

  class ProviderError extends Error {
    constructor(code, message) {
      super(message);
      this.name = 'ProviderError';
      this.code = code;
    }
  }

  /* ================================================================== */
  /* DemoProvider — simulation locale, aucune transaction réelle         */
  /* ================================================================== */
  class DemoProvider {
    constructor(store) {
      this.store = store;
      this.name = 'demo';
      this.admin = {
        adjustBalance: (p) => this._adjustBalance(p),
        setUserStatus: (p) => this._setUserStatus(p),
        createUser: (p) => this._createUser(p),
      };
    }

    async _latency(factor) {
      await U.sleep(cfg.simulatedLatencyMs * (factor == null ? 1 : factor) * (0.75 + Math.random() * 0.5));
    }

    _activeUser(userId) {
      const u = this.store.user(userId);
      if (!u) throw new ProviderError('not_found', 'Compte introuvable.');
      if (u.status !== 'active') throw new ProviderError('account_suspended', 'Ce compte de démonstration est suspendu.');
      return u;
    }

    _notify(s, userId, n) {
      const u = s.users.find((x) => x.id === userId);
      const prefs = (u && u.settings.notif) || {};
      if (n.type === 'payment' && prefs.payments === false) return;
      if (n.type === 'transfer' && prefs.transfers === false) return;
      if (n.type === 'security' && prefs.security === false) return;
      s.notifications.push(Object.assign({ id: U.uid('ntf'), userId, date: new Date().toISOString(), read: false }, n));
      Wallet.events.emit('notification', Object.assign({ userId }, n));
    }

    _record(s, t) {
      const op = Object.assign({ id: U.uid('tx'), reference: U.reference(), status: 'completed', note: '', demo: true, date: new Date().toISOString() }, t);
      s.transactions.push(op);
      return op;
    }

    async verifyPin({ userId, pin }) {
      await U.sleep(250);
      const u = this.store.user(userId);
      if (!u || String(pin) !== String(u.pin)) throw new ProviderError('invalid_pin', 'Code PIN incorrect.');
      return true;
    }

    /** Virement sortant (vers un autre compte de démo ou un IBAN fictif). */
    async createTransfer({ userId, beneficiary, amount, note, pin }) {
      const u = this._activeUser(userId);
      if (!Number.isInteger(amount) || amount < cfg.limits.minTransfer) throw new ProviderError('invalid_amount', 'Montant minimum : ' + U.money(cfg.limits.minTransfer) + '.');
      if (amount > cfg.limits.perTransfer) throw new ProviderError('limit_exceeded', 'Plafond par virement : ' + U.money(cfg.limits.perTransfer) + '.');
      if (this.store.outgoingToday(userId) + amount > cfg.limits.dailyOut) throw new ProviderError('daily_limit', 'Plafond journalier de ' + U.money(cfg.limits.dailyOut) + ' atteint.');
      if (amount > this.store.balanceOf(userId)) throw new ProviderError('insufficient_funds', 'Solde fictif insuffisant.');
      if (String(pin) !== String(u.pin)) throw new ProviderError('invalid_pin', 'Code PIN incorrect.');
      if (!beneficiary || !beneficiary.name) throw new ProviderError('invalid_beneficiary', 'Destinataire invalide.');

      await this._latency();

      return this.store.commit('transfer', (s) => {
        const now = new Date().toISOString();
        const ref = U.reference();
        const op = this._record(s, {
          userId, type: 'transfer_out', category: 'transfers', amount: -amount,
          label: beneficiary.name, counterparty: beneficiary.name, note: note || '',
          reference: ref, date: now, beneficiaryId: beneficiary.id || null,
        });
        // Virement interne entre comptes de démo : crédit du destinataire.
        const target = beneficiary.userId && s.users.find((x) => x.id === beneficiary.userId);
        if (target) {
          this._record(s, {
            userId: target.id, type: 'transfer_in', category: 'transfers', amount,
            label: U.fullName(u), counterparty: U.fullName(u), note: note || '', reference: ref, date: now,
          });
          this._notify(s, target.id, { type: 'transfer', incoming: true, title: 'Virement reçu de ' + U.money(amount), body: 'De ' + U.fullName(u) + (note ? ' · « ' + note + ' »' : '') });
        }
        this._notify(s, userId, { type: 'transfer', title: 'Virement de ' + U.money(amount) + ' envoyé', body: 'À ' + beneficiary.name + ' · réf. ' + ref });
        return op;
      });
    }

    /** Simule la réception d'un virement (bouton de démonstration). */
    async simulateIncoming({ userId, amount, from, note }) {
      this._activeUser(userId);
      const names = ['Léa Bernard', 'Hugo Petit', 'Inès Moreau', 'Sarah Lefèvre', 'Thomas Laurent'];
      const sender = from || names[Math.floor(Math.random() * names.length)];
      const value = amount || (Math.floor(Math.random() * 90) + 10) * 100;
      await this._latency(0.8);
      return this.store.commit('incoming', (s) => {
        const op = this._record(s, { userId, type: 'transfer_in', category: 'transfers', amount: value, label: sender, counterparty: sender, note: note || 'Paiement reçu (simulation)' });
        this._notify(s, userId, { type: 'transfer', incoming: true, title: 'Virement reçu de ' + U.money(value), body: 'De ' + sender + ' (simulation de démo)' });
        return op;
      });
    }

    /** Approvisionnement fictif du portefeuille. */
    async createDeposit({ userId, amount }) {
      this._activeUser(userId);
      if (!Number.isInteger(amount) || amount < 100 || amount > 5000_00) throw new ProviderError('invalid_amount', 'Montant entre 1 € et 5 000 €.');
      await this._latency();
      return this.store.commit('deposit', (s) => {
        const op = this._record(s, { userId, type: 'deposit', category: 'income', amount, label: 'Dépôt (démo)', counterparty: 'Approvisionnement fictif' });
        this._notify(s, userId, { type: 'transfer', title: 'Dépôt de ' + U.money(amount) + ' crédité', body: 'Approvisionnement fictif — aucun débit réel' });
        return op;
      });
    }

    /** Retrait fictif (simulé). */
    async createWithdrawal({ userId, amount, pin }) {
      const u = this._activeUser(userId);
      if (!Number.isInteger(amount) || amount < 1000 || amount > 1000_00) throw new ProviderError('invalid_amount', 'Montant entre 10 € et 1 000 €.');
      if (amount > this.store.balanceOf(userId)) throw new ProviderError('insufficient_funds', 'Solde fictif insuffisant.');
      if (String(pin) !== String(u.pin)) throw new ProviderError('invalid_pin', 'Code PIN incorrect.');
      await this._latency();
      return this.store.commit('withdrawal', (s) => {
        const op = this._record(s, { userId, type: 'withdrawal', category: 'cash', amount: -amount, label: 'Retrait (démo)', counterparty: 'Retrait fictif' });
        this._notify(s, userId, { type: 'payment', title: 'Retrait de ' + U.money(amount), body: 'Opération simulée — aucun argent réel' });
        return op;
      });
    }

    /** Demande de paiement (payload du QR code de démonstration). */
    async createPaymentRequest({ userId, amount, note }) {
      const u = this._activeUser(userId);
      const params = new URLSearchParams({ to: u.handle, name: U.fullName(u), demo: '1' });
      if (amount) params.set('amount', (amount / 100).toFixed(2));
      if (note) params.set('note', note.slice(0, 40));
      return {
        id: U.uid('req'),
        payload: 'vela-demo://pay?' + params.toString(),
        amount: amount || null,
        expiresAt: new Date(Date.now() + 15 * 60000).toISOString(),
        demo: true,
      };
    }

    async updateCard({ userId, patch }) {
      this._activeUser(userId);
      await U.sleep(350);
      return this.store.commit('card', (s) => {
        const u = s.users.find((x) => x.id === userId);
        const prevFrozen = u.card.frozen;
        Object.assign(u.card, patch, patch.limits ? { limits: Object.assign({}, u.card.limits, patch.limits) } : {});
        if (patch.frozen != null && patch.frozen !== prevFrozen) {
          this._notify(s, userId, { type: 'security', title: patch.frozen ? 'Carte gelée' : 'Carte dégelée', body: 'Carte virtuelle •••• ' + u.card.number.slice(-4) });
        }
        return u.card;
      });
    }

    /* ------------------------------ Session ------------------------------ */
    /** Connexion de démonstration (sans mot de passe réel). */
    async signIn({ userId }) {
      const u = this.store.user(userId);
      if (!u) throw new ProviderError('not_found', 'Compte introuvable.');
      if (u.status !== 'active') throw new ProviderError('account_suspended', 'Ce compte de démonstration a été suspendu par un administrateur.');
      await U.sleep(650);
      return this.store.commit('signin', (s) => {
        const x = s.users.find((y) => y.id === userId);
        x.lastLoginAt = new Date().toISOString();
        s.session = { userId, since: x.lastLoginAt };
        if (x.settings.loginAlerts) this._notify(s, userId, { type: 'security', title: 'Nouvelle connexion', body: 'Navigateur Web · session de démonstration' });
        return x;
      });
    }

    async signOut() {
      return this.store.commit('signout', (s) => { s.session = null; });
    }

    /* ------------------------ Compte & préférences ------------------------ */
    async addBeneficiary({ userId, name, iban }) {
      this._activeUser(userId);
      const clean = String(iban || '').replace(/\s+/g, '').toUpperCase();
      if (!name || name.trim().length < 2) throw new ProviderError('invalid_name', 'Nom du bénéficiaire requis.');
      if (!/^[A-Z]{2}[0-9A-Z]{12,32}$/.test(clean)) throw new ProviderError('invalid_iban', 'Format IBAN invalide (ex. FR00 DEMO 1234 5678 9012 34).');
      await U.sleep(400);
      return this.store.commit('beneficiary', (s) => {
        const b = { id: U.uid('ben'), name: name.trim(), userId: null, handle: null, iban: clean.replace(/(.{4})/g, '$1 ').trim(), kind: 'iban' };
        (s.beneficiaries[userId] = s.beneficiaries[userId] || []).unshift(b);
        return b;
      });
    }

    async updateProfile({ userId, patch }) {
      const allowed = ['firstName', 'lastName', 'email', 'phone', 'city'];
      const clean = {};
      allowed.forEach((k) => { if (patch[k] != null) clean[k] = String(patch[k]).trim(); });
      if (clean.firstName === '' || clean.lastName === '') throw new ProviderError('invalid', 'Prénom et nom obligatoires.');
      if (clean.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) throw new ProviderError('invalid_email', 'Adresse e-mail invalide.');
      await U.sleep(500);
      return this.store.commit('profile', (s) => {
        const u = s.users.find((x) => x.id === userId);
        Object.assign(u, clean);
        u.card.holder = (u.firstName + ' ' + u.lastName).toUpperCase();
        return u;
      });
    }

    async updateSettings({ userId, patch }) {
      return this.store.commit('settings', (s) => {
        const u = s.users.find((x) => x.id === userId);
        if (patch.notif) patch = Object.assign({}, patch, { notif: Object.assign({}, u.settings.notif, patch.notif) });
        Object.assign(u.settings, patch);
        return u.settings;
      });
    }

    async changePin({ userId, currentPin, newPin }) {
      const u = this._activeUser(userId);
      if (String(currentPin) !== String(u.pin)) throw new ProviderError('invalid_pin', 'Code PIN actuel incorrect.');
      if (newPin === u.pin) throw new ProviderError('same_pin', 'Le nouveau code doit être différent de l\'actuel.');
      if (!/^\d{4}$/.test(newPin)) throw new ProviderError('invalid_pin_format', 'Le code PIN doit comporter 4 chiffres.');
      if (/^(\d)\1{3}$/.test(newPin) || ['0123', '1234', '4321', '9876'].includes(newPin)) throw new ProviderError('weak_pin', 'Code trop simple, choisissez-en un autre.');
      await U.sleep(600);
      return this.store.commit('pin', (s) => {
        s.users.find((x) => x.id === userId).pin = newPin;
        this._notify(s, userId, { type: 'security', title: 'Code PIN modifié', body: 'Si ce n\'est pas vous, contactez le support (démo).' });
        return true;
      });
    }

    async revokeSession({ sessionId }) {
      await U.sleep(400);
      return this.store.commit('session_revoke', (s) => {
        s.sessions = s.sessions.filter((x) => x.id !== sessionId || x.current);
        return true;
      });
    }

    async markNotificationsRead({ userId }) {
      return this.store.commit('notif_read', (s) => {
        s.notifications.forEach((n) => { if (n.userId === userId) n.read = true; });
      });
    }

    /* --------------------------- Administration --------------------------- */
    _requireAdmin(actorId) {
      const a = this.store.user(actorId);
      if (!a || a.role !== 'admin') throw new ProviderError('forbidden', 'Action réservée aux administrateurs.');
      return a;
    }

    async _adjustBalance({ actorId, userId, newBalance, reason }) {
      const admin = this._requireAdmin(actorId);
      if (!Number.isInteger(newBalance) || newBalance < 0 || newBalance > 10_000_000_00) throw new ProviderError('invalid_amount', 'Solde de démonstration invalide (0 à 10 000 000 €).');
      if (!reason || reason.trim().length < 3) throw new ProviderError('reason_required', 'Indiquez un motif (3 caractères minimum).');
      const diff = newBalance - this.store.balanceOf(userId);
      if (diff === 0) throw new ProviderError('no_change', 'Le solde est déjà à ce montant.');
      await this._latency(0.5);
      return this.store.commit('admin_adjust', (s) => {
        const u = s.users.find((x) => x.id === userId);
        const op = this._record(s, { userId, type: 'adjustment', category: 'other', amount: diff, label: 'Ajustement de démo', counterparty: 'Administration', note: reason.trim() });
        s.audit.push({ id: U.uid('aud'), date: new Date().toISOString(), actor: U.fullName(admin), action: 'Modification de solde', detail: U.fullName(u) + ' : ' + U.money(diff, { sign: true }) + ' → ' + U.money(newBalance) + ' (' + reason.trim() + ')' });
        this._notify(s, userId, { type: 'info', title: 'Solde de démonstration ajusté', body: U.money(diff, { sign: true }) + ' · ' + reason.trim() });
        return op;
      });
    }

    async _setUserStatus({ actorId, userId, status }) {
      const admin = this._requireAdmin(actorId);
      if (actorId === userId) throw new ProviderError('forbidden', 'Vous ne pouvez pas suspendre votre propre compte.');
      await this._latency(0.3);
      return this.store.commit('admin_status', (s) => {
        const u = s.users.find((x) => x.id === userId);
        u.status = status;
        s.audit.push({ id: U.uid('aud'), date: new Date().toISOString(), actor: U.fullName(admin), action: status === 'active' ? 'Réactivation' : 'Suspension', detail: U.fullName(u) });
        return u;
      });
    }

    async _createUser({ actorId, firstName, lastName, email, initialBalance }) {
      const admin = this._requireAdmin(actorId);
      if (!firstName || !lastName) throw new ProviderError('invalid', 'Prénom et nom obligatoires.');
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ProviderError('invalid_email', 'Adresse e-mail invalide.');
      if (this.store.users().some((x) => email && x.email.toLowerCase() === email.toLowerCase())) throw new ProviderError('duplicate', 'Cette adresse e-mail existe déjà.');
      await this._latency(0.5);
      return this.store.commit('admin_create', (s) => {
        const rng = U.prng(Date.now() & 0xffffffff);
        const digits = (n) => Array.from({ length: n }, () => Math.floor(rng() * 10)).join('');
        const slug = (firstName + '.' + lastName).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z.]/g, '');
        const yy = String((new Date().getFullYear() + 3) % 100);
        const u = {
          id: U.uid('usr'), role: 'user', status: 'active', firstName: firstName.trim(), lastName: lastName.trim(),
          email: (email || slug + '@vela.demo').trim(), phone: '+33 6 39 98 ' + digits(2) + ' ' + digits(2), handle: '@' + slug.replace('.', '-'),
          iban: 'FR00 DEMO ' + digits(4) + ' ' + digits(4) + ' ' + digits(4) + ' ' + digits(2), bic: 'VELADEMOXXX', city: '—',
          createdAt: new Date().toISOString(), lastLoginAt: null, openingBalance: initialBalance || 0, pin: cfg.demoPin, kyc: 'pending',
          card: { number: '9999 ' + digits(4) + ' ' + digits(4) + ' ' + digits(4), expiry: '09/' + yy, cvv: digits(3), holder: (firstName + ' ' + lastName).toUpperCase(), finish: 'noir', frozen: false, limits: { monthly: 3000_00, online: true, contactless: true, atm: true, abroad: false } },
          settings: { hideBalance: false, reduceMotion: false, twoFactor: false, biometrics: false, loginAlerts: true, notif: { payments: true, transfers: true, security: true, marketing: false } },
        };
        s.users.push(u);
        s.beneficiaries[u.id] = s.users.filter((o) => o.id !== u.id && o.role !== 'admin' && o.status === 'active').map((o) => ({ id: 'ben_' + o.id + '_' + u.id, name: U.fullName(o), userId: o.id, handle: o.handle, iban: o.iban, kind: 'vela' }));
        s.audit.push({ id: U.uid('aud'), date: new Date().toISOString(), actor: U.fullName(admin), action: 'Création de compte', detail: U.fullName(u) + ' · solde initial ' + U.money(initialBalance || 0) });
        return u;
      });
    }
  }

  /* ================================================================== */
  /* HttpProvider — squelette d'intégration réelle (désactivé)           */
  /* ================================================================== */
  /**
   * À activer uniquement avec un backend qui :
   *  - authentifie l'utilisateur (session sécurisée, 2FA / SCA DSP2) ;
   *  - détient les clés du prestataire agréé (JAMAIS dans le navigateur) ;
   *  - vérifie KYC/LCB-FT, plafonds, et la confirmation forte (3-D Secure, SCA) ;
   *  - reçoit les webhooks du prestataire et met à jour les soldes ;
   *  - utilise des clés d'idempotence pour éviter les doubles débits.
   */
  class HttpProvider {
    constructor(api) {
      if (!api || !api.baseUrl) throw new ProviderError('not_configured', 'Aucun backend configuré : le mode réel est désactivé.');
      this.name = 'http';
      this.api = api;
      this.admin = {
        adjustBalance: () => { throw new ProviderError('forbidden', 'Les soldes réels ne se modifient pas depuis l\'interface.'); },
        setUserStatus: (p) => this._post('/admin/users/' + encodeURIComponent(p.userId) + '/status', { status: p.status }),
        createUser: (p) => this._post('/admin/users', p),
      };
    }
    async _post(path, body) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.api.timeoutMs);
      try {
        const res = await fetch(this.api.baseUrl + path, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': U.uid('idem') },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new ProviderError(json.code || 'http_' + res.status, json.message || 'Erreur du service de paiement.');
        return json;
      } finally {
        clearTimeout(timer);
      }
    }
    // Le PIN n'est jamais envoyé en clair à un prestataire : la confirmation
    // forte est gérée par le backend / le prestataire (SCA).
    createTransfer(p) { return this._post('/transfers', { beneficiaryId: p.beneficiary.id, amount: p.amount, note: p.note }); }
    simulateIncoming() { throw new ProviderError('unsupported', 'Indisponible en mode réel.'); }
    createDeposit(p) { return this._post('/deposits', { amount: p.amount }); }
    createWithdrawal(p) { return this._post('/withdrawals', { amount: p.amount }); }
    createPaymentRequest(p) { return this._post('/payment-requests', { amount: p.amount, note: p.note }); }
    updateCard(p) { return this._post('/cards/current', p.patch); }
    verifyPin(p) { return this._post('/auth/step-up', { pin: p.pin }); }
    signIn() { window.location.assign(this.api.baseUrl + '/auth/login'); return new Promise(() => {}); }
    signOut() { return this._post('/auth/logout', {}); }
    addBeneficiary(p) { return this._post('/beneficiaries', { name: p.name, iban: p.iban }); }
    updateProfile(p) { return this._post('/me', p.patch); }
    updateSettings(p) { return this._post('/me/settings', p.patch); }
    changePin(p) { return this._post('/me/pin', { currentPin: p.currentPin, newPin: p.newPin }); }
    revokeSession(p) { return this._post('/me/sessions/' + encodeURIComponent(p.sessionId) + '/revoke', {}); }
    markNotificationsRead() { return this._post('/me/notifications/read', {}); }
  }

  function createProvider(config, store) {
    if (config.provider === 'http') return new HttpProvider(config.api);
    return new DemoProvider(store);
  }

  Wallet.events = Wallet.events || Wallet.Emitter();
  Wallet.ProviderError = ProviderError;
  Wallet.createProvider = createProvider;
  Wallet.DemoProvider = DemoProvider;
  Wallet.HttpProvider = HttpProvider;
})(window);
