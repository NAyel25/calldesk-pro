/** Profil : informations du compte, paramètres, sécurité, notifications. */
(function (W) {
  'use strict';
  const Wallet = W.Wallet;
  const U = Wallet.utils;
  const I = Wallet.icon;

  const TABS = [['account', 'Compte', 'user'], ['settings', 'Paramètres', 'settings'], ['security', 'Sécurité', 'shield'], ['notifications', 'Notifications', 'bell']];
  let tab = 'account';

  function sw(key, checked, label) {
    return '<label class="switch"><input type="checkbox" data-set="' + key + '"' + (checked ? ' checked' : '') + ' aria-label="' + U.esc(label) + '"><span></span></label>';
  }
  function setting(icon, title, sub, control) {
    return '<div class="setting"><span class="s-ic">' + I(icon) + '</span><div class="s-main"><div class="s-title">' + title + '</div><div class="s-sub">' + sub + '</div></div>' + control + '</div>';
  }

  const views = {
    account(ctx) {
      const u = ctx.user;
      const field = (id, label, val, type) => '<div class="field"><label for="pf-' + id + '">' + label + '</label><input id="pf-' + id + '" class="input" name="' + id + '" type="' + (type || 'text') + '" value="' + U.esc(val) + '"></div>';
      return '<div class="card"><div class="card-head"><h2>Informations personnelles</h2><span class="badge demo">PROFIL FICTIF</span></div>' +
        '<form data-profile class="grid grid-2" style="gap:14px" novalidate>' +
          field('firstName', 'Prénom', u.firstName) + field('lastName', 'Nom', u.lastName) +
          field('email', 'E-mail', u.email, 'email') + field('phone', 'Téléphone', u.phone, 'tel') +
          field('city', 'Ville', u.city) +
          '<div class="field"><label>Identifiant</label><input class="input" value="' + U.esc(u.handle) + '" disabled></div>' +
          '<div class="span-2 row" style="justify-content:space-between;flex-wrap:wrap"><span class="field-error" data-err></span><button class="btn btn-primary" type="submit">Enregistrer</button></div>' +
        '</form></div>' +
        '<div class="card"><div class="card-head"><h2>Compte</h2></div><div class="detail-list">' +
          '<div class="detail-item"><span class="k">Statut</span><span class="v"><span class="badge ' + (u.status === 'active' ? 'pos' : 'neg') + '">' + (u.status === 'active' ? 'Actif' : 'Suspendu') + '</span></span></div>' +
          '<div class="detail-item"><span class="k">Vérification d\'identité (KYC)</span><span class="v"><span class="badge ' + (u.kyc === 'verified' ? 'pos' : 'warn') + '">' + (u.kyc === 'verified' ? 'Vérifiée (simulée)' : 'En attente (simulée)') + '</span></span></div>' +
          '<div class="detail-item"><span class="k">Membre depuis</span><span class="v">' + U.esc(U.fmtDate(u.createdAt, { month: 'long', year: 'numeric' })) + '</span></div>' +
          '<div class="detail-item"><span class="k">Offre</span><span class="v">Vela Démo · gratuite</span></div>' +
          '<div class="detail-item"><span class="k">IBAN (fictif)</span><span class="v mono">' + U.esc(u.iban) + '</span></div>' +
        '</div></div>';
    },
    settings(ctx) {
      const st = ctx.user.settings;
      return '<div class="card"><div class="card-head"><h2>Préférences</h2></div><div class="settings-list">' +
        setting('eyeOff', 'Masquer les montants', 'Mode discret : masque solde et totaux', sw('hideBalance', st.hideBalance, 'Masquer les montants')) +
        setting('sparkle', 'Réduire les animations', 'Interface plus sobre, transitions minimales', sw('reduceMotion', st.reduceMotion, 'Réduire les animations')) +
        setting('globe', 'Langue', 'Langue de l\'interface', '<select class="select" style="width:auto" disabled><option>Français</option></select>') +
        setting('wallet', 'Devise du compte', 'Devise de référence de la démo', '<select class="select" style="width:auto" disabled><option>EUR (€)</option></select>') +
      '</div></div>' +
      '<div class="card"><div class="card-head"><h2>Données de démonstration</h2></div>' +
        '<p class="muted small" style="margin-top:0">Toutes les données (soldes, opérations, bénéficiaires) sont stockées uniquement dans ce navigateur. Vous pouvez les régénérer à tout moment : le solde principal revient à 12 500,00 € fictifs.</p>' +
        '<div class="row wrap"><button class="btn btn-danger" data-reset>' + I('refresh') + 'Réinitialiser la démo</button><button class="btn" data-export-json>' + I('download') + 'Exporter mes données (JSON)</button></div></div>';
    },
    security(ctx) {
      const u = ctx.user, st = u.settings;
      const score = 40 + (st.twoFactor ? 25 : 0) + (st.biometrics ? 15 : 0) + (st.loginAlerts ? 10 : 0) + (u.pin !== Wallet.config.demoPin ? 10 : 0);
      const sessions = ctx.store.state.sessions;
      return '<div class="card"><div class="card-head"><h2>Niveau de sécurité</h2><span class="badge ' + (score >= 80 ? 'pos' : 'warn') + '">' + score + ' / 100</span></div>' +
        '<div class="progress"><i style="width:' + score + '%"></i></div>' +
        '<div class="faint small" style="margin-top:10px">' + (score >= 100 ? 'Excellent : toutes les protections sont actives.' : 'Activez les options ci-dessous pour renforcer votre compte (démo).') + '</div></div>' +
        '<div class="card"><div class="card-head"><h2>Authentification</h2></div><div class="settings-list">' +
          setting('key', 'Code PIN', u.pin === Wallet.config.demoPin ? 'Code par défaut de la démo (' + Wallet.config.demoPin + ')' : 'Code personnalisé', '<button class="btn btn-sm" data-pin>Modifier</button>') +
          setting('shield', 'Double authentification', 'Code à usage unique à chaque connexion (simulé)', sw('twoFactor', st.twoFactor, 'Double authentification')) +
          setting('fingerprint', 'Biométrie', 'Face ID / empreinte sur mobile (simulé)', sw('biometrics', st.biometrics, 'Biométrie')) +
          setting('bell', 'Alertes de connexion', 'Notification à chaque nouvelle connexion', sw('loginAlerts', st.loginAlerts, 'Alertes de connexion')) +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h2>Appareils connectés</h2></div><div class="settings-list">' +
          sessions.map((x) => setting(x.device.includes('iPhone') ? 'phone' : 'monitor', U.esc(x.device) + (x.current ? ' <span class="badge pos">Cet appareil</span>' : ''), U.esc(x.place) + ' · ' + U.esc(U.relTime(x.date)), x.current ? '' : '<button class="btn btn-sm btn-danger" data-revoke="' + U.esc(x.id) + '">Déconnecter</button>')).join('') +
        '</div></div>';
    },
    notifications(ctx) {
      const n = ctx.user.settings.notif;
      return '<div class="card"><div class="card-head"><h2>Notifications</h2></div><div class="settings-list">' +
        setting('card', 'Paiements', 'Chaque paiement et retrait', sw('notif.payments', n.payments, 'Paiements')) +
        setting('repeat', 'Virements', 'Virements reçus et envoyés', sw('notif.transfers', n.transfers, 'Virements')) +
        setting('shield', 'Sécurité', 'Connexions, carte gelée, code PIN', sw('notif.security', n.security, 'Sécurité')) +
        setting('gift', 'Actualités & offres', 'Nouveautés de la démo', sw('notif.marketing', n.marketing, 'Actualités')) +
      '</div><button class="btn" style="margin-top:14px" data-test-notif>' + I('bell') + 'Envoyer une notification de test</button></div>';
    },
  };

  Wallet.pages.profile = {
    title: 'Profil',
    subtitle: () => 'Compte, paramètres et sécurité',
    onEnter(ctx) { tab = TABS.some((t) => t[0] === ctx.query.tab) ? ctx.query.tab : 'account'; },
    render(ctx) {
      const u = ctx.user;
      return '<div class="profile-layout">' +
        '<div class="stack">' +
          '<div class="card" style="text-align:center;padding:26px 20px">' + U.avatar(u, 'xl') +
            '<h2 style="margin:12px 0 2px;font-size:20px">' + U.esc(U.fullName(u)) + '</h2><div class="faint small">' + U.esc(u.email) + '</div>' +
            '<div class="row" style="justify-content:center;margin-top:12px;gap:6px">' + (u.role === 'admin' ? '<span class="badge admin-tag">Administrateur</span>' : '') + '<span class="badge demo">COMPTE DÉMO</span></div></div>' +
          '<div class="card" style="padding:10px"><nav class="tabs-v" aria-label="Sections du profil">' + TABS.map(([k, l, ic]) => '<button data-tab="' + k + '" class="' + (tab === k ? 'active' : '') + '">' + I(ic) + l + '</button>').join('') +
            '<button data-logout style="color:var(--neg)">' + I('logout') + 'Se déconnecter</button></nav></div>' +
        '</div>' +
        '<div class="stack" style="animation:viewIn .4s var(--ease) both">' + views[tab](ctx) + '</div></div>';
    },
    mount(root, ctx) {
      const u = ctx.user;
      root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; history.replaceState(null, '', '#/profile?tab=' + tab); ctx.rerender(); }));
      root.querySelector('[data-logout]').addEventListener('click', () => ctx.logout());

      const form = root.querySelector('[data-profile]');
      if (form) form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = form.querySelector('[type=submit]');
        const err = form.querySelector('[data-err]');
        btn.disabled = true; btn.innerHTML = '<span class="spinner sm"></span> Enregistrement…';
        try {
          await Wallet.provider.updateProfile({ userId: u.id, patch: Object.fromEntries(new FormData(form)) });
          Wallet.ui.toast('Profil mis à jour');
          ctx.rerender();
        } catch (x) {
          err.textContent = x.message; btn.disabled = false; btn.textContent = 'Enregistrer';
        }
      });

      root.querySelectorAll('[data-set]').forEach((inp) => inp.addEventListener('change', async () => {
        const key = inp.dataset.set;
        const patch = key.startsWith('notif.') ? { notif: { [key.slice(6)]: inp.checked } } : { [key]: inp.checked };
        await Wallet.provider.updateSettings({ userId: u.id, patch });
        if (key === 'reduceMotion') document.body.classList.toggle('reduce-motion', inp.checked);
        Wallet.ui.toast('Préférence enregistrée', { duration: 1800 });
        ctx.rerender();
      }));

      const reset = root.querySelector('[data-reset]');
      if (reset) reset.addEventListener('click', async () => {
        if (!(await Wallet.ui.confirm({ title: 'Réinitialiser la démo ?', message: 'Toutes les opérations, bénéficiaires et réglages fictifs seront régénérés. Cette action est irréversible.', confirmLabel: 'Réinitialiser', danger: true }))) return;
        ctx.store.reset();
        Wallet.ui.toast('Démo réinitialisée', { body: 'Solde fictif : 12 500,00 €' });
      });
      const exp = root.querySelector('[data-export-json]');
      if (exp) exp.addEventListener('click', () => {
        const data = { avertissement: 'DONNÉES FICTIVES — démo Vela', profil: Object.assign({}, u, { pin: undefined }), operations: ctx.store.transactionsOf(u.id) };
        U.download('vela-demo-donnees.json', JSON.stringify(data, null, 2), 'application/json');
      });

      const pinBtn = root.querySelector('[data-pin]');
      if (pinBtn) pinBtn.addEventListener('click', () => Wallet.ui.modal({
        title: 'Modifier le code PIN',
        body: '<div class="stack" style="gap:14px">' + ['Code actuel', 'Nouveau code', 'Confirmer le nouveau code'].map((l, i) => '<div class="field"><label for="p' + i + '">' + l + '</label><input id="p' + i + '" class="input num" type="password" inputmode="numeric" maxlength="4" autocomplete="off" style="letter-spacing:.4em;font-size:18px"></div>').join('') +
          '<div class="field-error" data-err></div></div><div class="modal-actions"><button class="btn" data-close>Annuler</button><button class="btn btn-primary" data-ok>Modifier</button></div>',
        onMount(el, close) {
          el.querySelector('[data-ok]').addEventListener('click', async () => {
            const [a, b, c] = [0, 1, 2].map((i) => el.querySelector('#p' + i).value);
            const err = el.querySelector('[data-err]');
            if (b !== c) { err.textContent = 'Les nouveaux codes ne correspondent pas.'; return; }
            try {
              await Wallet.provider.changePin({ userId: u.id, currentPin: a, newPin: b });
              close(true);
              Wallet.ui.toast('Code PIN modifié', { icon: 'key' });
              ctx.rerender();
            } catch (x) { err.textContent = x.message; }
          });
        },
      }));
      root.querySelectorAll('[data-revoke]').forEach((b) => b.addEventListener('click', async () => {
        await Wallet.provider.revokeSession({ sessionId: b.dataset.revoke });
        Wallet.ui.toast('Appareil déconnecté', { icon: 'logout' });
        ctx.rerender();
      }));
      const test = root.querySelector('[data-test-notif]');
      if (test) test.addEventListener('click', () => {
        ctx.store.commit('notif_test', (st) => {
          st.notifications.push({ id: U.uid('ntf'), userId: u.id, type: 'info', title: 'Notification de test', body: 'Tout fonctionne (démo).', date: new Date().toISOString(), read: false });
        });
        Wallet.ui.toast('Notification de test', { body: 'Tout fonctionne (démo).', icon: 'bell', tone: 'accent' });
      });
    },
  };
})(window);
