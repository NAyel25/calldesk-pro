/**
 * Administration (démo) : vue d'ensemble, gestion des utilisateurs,
 * consultation des transactions, modification des soldes FICTIFS.
 * Toute action est tracée dans le journal d'audit.
 */
(function (W) {
  'use strict';
  const Wallet = W.Wallet;
  const U = Wallet.utils;
  const I = Wallet.icon;
  const C = Wallet.catalog;

  function statusBadge(u) {
    return u.status === 'active' ? '<span class="badge pos">Actif</span>' : '<span class="badge neg">Suspendu</span>';
  }
  function kycBadge(u) {
    return u.kyc === 'verified' ? '<span class="badge">Vérifié</span>' : '<span class="badge warn">En attente</span>';
  }

  /* ------------------------------ Modales ------------------------------ */
  async function editBalance(ctx, userId) {
    const u = ctx.store.user(userId);
    const cur = ctx.store.balanceOf(userId);
    const res = await Wallet.ui.modal({
      title: 'Modifier le solde de démonstration',
      body: '<div class="row" style="margin-bottom:16px">' + U.avatar(u) + '<div><div style="font-weight:600">' + U.esc(U.fullName(u)) + '</div><div class="faint small">Solde actuel : <span class="num">' + U.esc(U.money(cur)) + '</span></div></div></div>' +
        '<div class="stack" style="gap:14px"><div class="field"><label for="nb">Nouveau solde fictif (€)</label><input id="nb" class="input num" inputmode="decimal" value="' + U.esc(U.amountToInput(cur)) + '" style="font-size:18px;font-weight:600"></div>' +
        '<div class="chips">' + [['+100', 100_00], ['+1 000', 1000_00], ['−100', -100_00], ['12 500', null]].map(([l, d]) => '<button type="button" class="chip" data-d="' + (d == null ? 'set' : d) + '">' + l + ' €</button>').join('') + '</div>' +
        '<div class="field"><label for="nr">Motif (obligatoire, visible dans l\'audit)</label><input id="nr" class="input" maxlength="80" placeholder="Ex. : préparation d\'une démo client"></div>' +
        '<div class="field-error" data-err></div>' +
        '<div class="notice">' + I('alert') + '<div>Seuls les soldes <b>fictifs</b> de la démo sont modifiables. Un ajustement est enregistré comme opération « Ajustement de démo ».</div></div></div>' +
        '<div class="modal-actions"><button class="btn" data-close>Annuler</button><button class="btn btn-primary" data-ok>Appliquer</button></div>',
      onMount(el, close) {
        const nb = el.querySelector('#nb');
        el.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => {
          const base = U.parseAmount(nb.value) || 0;
          const v = b.dataset.d === 'set' ? 12500_00 : Math.max(0, base + +b.dataset.d);
          nb.value = U.amountToInput(v);
        }));
        const ok = el.querySelector('[data-ok]');
        ok.addEventListener('click', async () => {
          const err = el.querySelector('[data-err]');
          const v = U.parseAmount(nb.value);
          if (v == null) { err.textContent = 'Montant invalide.'; return; }
          ok.disabled = true; ok.innerHTML = '<span class="spinner sm"></span>';
          try {
            close(await Wallet.provider.admin.adjustBalance({ actorId: ctx.user.id, userId, newBalance: v, reason: el.querySelector('#nr').value }));
          } catch (e) { err.textContent = e.message; ok.disabled = false; ok.textContent = 'Appliquer'; }
        });
      },
    });
    if (res) Wallet.ui.toast('Solde fictif mis à jour', { body: U.fullName(u) + ' : ' + U.money(ctx.store.balanceOf(userId)) });
  }

  async function toggleStatus(ctx, userId) {
    const u = ctx.store.user(userId);
    const next = u.status === 'active' ? 'suspended' : 'active';
    if (next === 'suspended' && !(await Wallet.ui.confirm({ title: 'Suspendre ' + U.fullName(u) + ' ?', message: 'Le compte de démonstration ne pourra plus se connecter ni effectuer d\'opérations.', confirmLabel: 'Suspendre', danger: true }))) return;
    try {
      await Wallet.provider.admin.setUserStatus({ actorId: ctx.user.id, userId, status: next });
      Wallet.ui.toast(next === 'active' ? 'Compte réactivé' : 'Compte suspendu', { body: U.fullName(u), tone: next === 'active' ? 'pos' : 'warn' });
    } catch (e) { Wallet.ui.toast('Action impossible', { tone: 'neg', body: e.message }); }
  }

  async function createUser(ctx) {
    const u = await Wallet.ui.modal({
      title: 'Nouvel utilisateur de démo',
      body: '<div class="grid grid-2" style="gap:14px"><div class="field"><label for="cf">Prénom</label><input id="cf" class="input"></div><div class="field"><label for="cl">Nom</label><input id="cl" class="input"></div>' +
        '<div class="field span-2"><label for="ce">E-mail (fictif, facultatif)</label><input id="ce" class="input" type="email" placeholder="prenom.nom@vela.demo"></div>' +
        '<div class="field span-2"><label for="cb">Solde initial fictif (€)</label><input id="cb" class="input num" inputmode="decimal" value="1000"></div></div>' +
        '<div class="field-error" data-err style="margin-top:8px"></div>' +
        '<div class="modal-actions"><button class="btn" data-close>Annuler</button><button class="btn btn-primary" data-ok>Créer</button></div>',
      onMount(el, close) {
        el.querySelector('[data-ok]').addEventListener('click', async () => {
          const err = el.querySelector('[data-err]');
          const bal = U.parseAmount(el.querySelector('#cb').value);
          if (bal == null || bal > 1_000_000_00) { err.textContent = 'Solde initial invalide.'; return; }
          try {
            close(await Wallet.provider.admin.createUser({ actorId: ctx.user.id, firstName: el.querySelector('#cf').value, lastName: el.querySelector('#cl').value, email: el.querySelector('#ce').value, initialBalance: bal }));
          } catch (e) { err.textContent = e.message; }
        });
      },
    });
    if (u) Wallet.ui.toast('Utilisateur créé', { body: U.fullName(u) + ' · ' + u.handle });
  }

  function userDetail(ctx, userId) {
    const u = ctx.store.user(userId);
    const txs = ctx.store.transactionsOf(userId).slice(0, 6);
    Wallet.ui.modal({
      title: 'Fiche utilisateur',
      wide: true,
      body: '<div class="profile-head" style="margin-bottom:16px">' + U.avatar(u, 'lg') + '<div><h2>' + U.esc(U.fullName(u)) + '</h2><div class="faint small">' + U.esc(u.email) + ' · ' + U.esc(u.handle) + '</div><div class="row" style="gap:6px;margin-top:6px">' + statusBadge(u) + kycBadge(u) + (u.role === 'admin' ? '<span class="badge admin-tag">Admin</span>' : '') + '</div></div></div>' +
        '<div class="detail-list">' +
          '<div class="detail-item"><span class="k">Solde fictif</span><span class="v num">' + U.esc(U.money(ctx.store.balanceOf(userId))) + '</span></div>' +
          '<div class="detail-item"><span class="k">Téléphone (fictif)</span><span class="v">' + U.esc(u.phone) + '</span></div>' +
          '<div class="detail-item"><span class="k">IBAN (fictif)</span><span class="v mono">' + U.esc(u.iban) + '</span></div>' +
          '<div class="detail-item"><span class="k">Carte</span><span class="v mono">' + U.esc(U.maskCard(u.card.number)) + (u.card.frozen ? ' · gelée' : '') + '</span></div>' +
          '<div class="detail-item"><span class="k">Inscription</span><span class="v">' + U.esc(U.fmtDate(u.createdAt)) + '</span></div>' +
        '</div><h3 style="margin:18px 0 6px;font-size:15px">Dernières opérations</h3>' + Wallet.ui.txList(txs, { flat: true, showDate: true }) +
        '<div class="modal-actions"><button class="btn" data-all>' + I('list') + 'Toutes ses opérations</button><button class="btn btn-primary" data-bal>' + I('edit') + 'Modifier le solde</button></div>',
      onMount(el, close) {
        el.querySelector('[data-all]').addEventListener('click', () => { close(); ctx.navigate('#/admin/transactions?user=' + encodeURIComponent(userId)); });
        el.querySelector('[data-bal]').addEventListener('click', () => { close(); setTimeout(() => editBalance(ctx, userId), 220); });
      },
    });
  }

  /* ------------------------- Vue d'ensemble -------------------------- */
  Wallet.pages.admin = {
    title: 'Administration',
    live: true,
    admin: true,
    subtitle: () => 'Vue d\'ensemble de la plateforme de démonstration',
    render(ctx) {
      const st = ctx.store;
      const users = st.users();
      const since = Date.now() - 30 * 86400000;
      const tx30 = st.allTransactions().filter((t) => new Date(t.date) >= since && t.status !== 'failed');
      const volume = tx30.reduce((s, t) => s + Math.abs(t.amount), 0);
      const total = users.reduce((s, u) => s + st.balanceOf(u.id), 0);
      const pend = st.allTransactions().filter((t) => t.status === 'pending').length;
      const kpi = (label, value, icon, tone, sub) => '<div class="card kpi"><div class="kpi-top"><span class="kpi-label">' + label + '</span><span class="kpi-ic ' + tone + '">' + I(icon) + '</span></div><div class="kpi-value num">' + value + '</div><div class="kpi-delta">' + sub + '</div></div>';
      return '<div class="notice" style="margin-bottom:18px">' + I('shield') + '<div><b>Console d\'administration de démonstration.</b> Les montants affichés sont fictifs ; aucune action n\'a d\'effet sur de l\'argent réel.</div></div>' +
        '<div class="grid grid-4" style="margin-bottom:18px">' +
          kpi('Utilisateurs', users.length, 'users', 'ic-acc', users.filter((u) => u.status === 'active').length + ' actifs · ' + users.filter((u) => u.status !== 'active').length + ' suspendu(s)') +
          kpi('Encours fictif total', U.esc(U.compactMoney(total)), 'wallet', 'ic-pos', U.esc(U.money(total))) +
          kpi('Opérations (30 j)', tx30.length, 'activity', 'ic-warn', pend + ' en attente') +
          kpi('Volume (30 j)', U.esc(U.compactMoney(volume)), 'trend', 'ic-neg', 'Flux entrants + sortants') +
        '</div>' +
        '<div class="grid grid-3" style="margin-bottom:18px">' +
          '<div class="card span-2"><div class="card-head"><div><h2>Flux quotidiens (14 j)</h2><div class="faint small">Tous comptes confondus</div></div><div class="row small" style="gap:14px"><span class="row" style="gap:6px"><i style="width:9px;height:9px;border-radius:3px;background:#3ddc97"></i>Entrées</span><span class="row" style="gap:6px"><i style="width:9px;height:9px;border-radius:3px;background:#8f7dff"></i>Sorties</span></div></div><div class="chart-wrap" data-bars style="height:240px"></div></div>' +
          '<div class="card"><div class="card-head"><h2>Plus gros soldes</h2><a class="link" href="#/admin/users">Utilisateurs ' + I('chevronRight') + '</a></div>' +
            users.slice().sort((a, b) => st.balanceOf(b.id) - st.balanceOf(a.id)).slice(0, 5).map((u) => '<button class="recipient" data-user="' + U.esc(u.id) + '">' + U.avatar(u, 'sm') + '<span class="meta"><span class="n" style="display:block">' + U.esc(U.fullName(u)) + '</span><span class="s" style="display:block">' + U.esc(u.handle) + '</span></span><span class="num" style="font-weight:600">' + U.esc(U.money(st.balanceOf(u.id))) + '</span></button>').join('') +
          '</div>' +
        '</div>' +
        '<div class="grid grid-3">' +
          '<div class="card span-2"><div class="card-head"><h2>Dernières opérations</h2><a class="link" href="#/admin/transactions">Toutes ' + I('chevronRight') + '</a></div>' + Wallet.ui.txList(st.allTransactions().slice(0, 7), { flat: true, showDate: true, showUser: true }) + '</div>' +
          '<div class="card"><div class="card-head"><h2>Journal d\'audit</h2></div><div class="settings-list">' +
            st.audit().slice(0, 7).map((a) => '<div class="setting" style="align-items:flex-start"><span class="s-ic">' + I(a.action.includes('solde') ? 'adjust' : a.action.includes('Suspens') ? 'ban' : a.action.includes('Création') ? 'plus' : 'activity') + '</span><div class="s-main"><div class="s-title small">' + U.esc(a.action) + '</div><div class="s-sub">' + U.esc(a.detail) + '</div><div class="s-sub">' + U.esc(a.actor) + ' · ' + U.esc(U.relTime(a.date)) + '</div></div></div>').join('') +
          '</div></div>' +
        '</div>';
    },
    mount(root, ctx) {
      const days = [];
      const today = U.startOfDay(Date.now());
      for (let i = 13; i >= 0; i--) {
        const d = new Date(today); d.setDate(d.getDate() - i);
        days.push({ key: U.dayKey(d), label: U.fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' }), short: U.fmtDate(d, { day: 'numeric', month: 'numeric' }), a: 0, b: 0 });
      }
      const idx = Object.fromEntries(days.map((d, i) => [d.key, i]));
      ctx.store.allTransactions().forEach((t) => {
        const i = idx[U.dayKey(t.date)];
        if (i == null || t.status === 'failed') return;
        if (t.amount > 0) days[i].a += t.amount; else days[i].b -= t.amount;
      });
      const off = Wallet.ui.barChart(root.querySelector('[data-bars]'), days, { label: 'Flux quotidiens fictifs' });
      root.querySelectorAll('[data-user]').forEach((b) => b.addEventListener('click', () => userDetail(ctx, b.dataset.user)));
      return off;
    },
  };

  /* ------------------------------ Utilisateurs ------------------------------ */
  const uf = { q: '', status: 'all' };
  Wallet.pages['admin/users'] = {
    title: 'Utilisateurs',
    live: true,
    admin: true,
    subtitle: () => 'Gestion des comptes de démonstration',
    render(ctx) {
      const st = ctx.store;
      const q = uf.q.toLowerCase();
      const list = st.users().filter((u) => (uf.status === 'all' || u.status === uf.status) && (!q || (U.fullName(u) + ' ' + u.email + ' ' + u.handle).toLowerCase().includes(q)));
      return '<div class="card">' +
        '<div class="toolbar"><label class="input-icon">' + I('search') + '<span class="sr-only">Rechercher</span><input class="input" data-q placeholder="Nom, e-mail, identifiant…" value="' + U.esc(uf.q) + '"></label>' +
        '<div class="segmented">' + [['all', 'Tous'], ['active', 'Actifs'], ['suspended', 'Suspendus']].map(([v, l]) => '<button data-st="' + v + '" class="' + (uf.status === v ? 'active' : '') + '">' + l + '</button>').join('') + '</div>' +
        '<button class="btn btn-primary" data-new>' + I('plus') + 'Nouvel utilisateur</button></div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Utilisateur</th><th>Rôle</th><th>Statut</th><th>KYC</th><th class="right">Solde fictif</th><th class="hide-sm">Dernière connexion</th><th class="right">Actions</th></tr></thead><tbody>' +
        (list.length ? list.map((u) => '<tr>' +
          '<td><button class="user-cell" data-user="' + U.esc(u.id) + '" style="background:none;border:0;padding:0;text-align:left">' + U.avatar(u, 'sm') + '<span><span class="n" style="display:block">' + U.esc(U.fullName(u)) + '</span><span class="e" style="display:block">' + U.esc(u.email) + '</span></span></button></td>' +
          '<td>' + (u.role === 'admin' ? '<span class="badge admin-tag">Admin</span>' : '<span class="badge">Client</span>') + '</td>' +
          '<td>' + statusBadge(u) + '</td><td>' + kycBadge(u) + '</td>' +
          '<td class="right num" style="font-weight:600">' + U.esc(U.money(st.balanceOf(u.id))) + '</td>' +
          '<td class="hide-sm faint small">' + (u.lastLoginAt ? U.esc(U.relTime(u.lastLoginAt)) : 'Jamais') + '</td>' +
          '<td class="right"><div class="row" style="justify-content:flex-end;gap:6px">' +
            '<button class="btn btn-sm" data-bal="' + U.esc(u.id) + '" title="Modifier le solde">' + I('edit') + '<span class="hide-sm">Solde</span></button>' +
            (u.id !== ctx.user.id ? '<button class="btn btn-sm ' + (u.status === 'active' ? 'btn-danger' : '') + '" data-status="' + U.esc(u.id) + '" title="' + (u.status === 'active' ? 'Suspendre' : 'Réactiver') + '">' + I(u.status === 'active' ? 'ban' : 'check') + '</button>' : '') +
            '<a class="btn btn-sm btn-ghost" href="#/admin/transactions?user=' + encodeURIComponent(u.id) + '" title="Voir les opérations">' + I('list') + '</a>' +
          '</div></td></tr>').join('') : '<tr><td colspan="7"><div class="empty">Aucun utilisateur.</div></td></tr>') +
        '</tbody></table></div></div>';
    },
    mount(root, ctx) {
      const q = root.querySelector('[data-q]');
      q.addEventListener('input', U.debounce(() => { uf.q = q.value; ctx.rerender({ keepFocus: true }); }, 150));
      root.querySelectorAll('[data-st]').forEach((b) => b.addEventListener('click', () => { uf.status = b.dataset.st; ctx.rerender(); }));
      root.querySelector('[data-new]').addEventListener('click', () => createUser(ctx));
      root.querySelectorAll('[data-bal]').forEach((b) => b.addEventListener('click', () => editBalance(ctx, b.dataset.bal)));
      root.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => toggleStatus(ctx, b.dataset.status)));
      root.querySelectorAll('[data-user]').forEach((b) => b.addEventListener('click', () => userDetail(ctx, b.dataset.user)));
    },
  };

  /* ----------------------------- Transactions ------------------------------ */
  const tf = { q: '', user: 'all', type: 'all', status: 'all', limit: 50 };
  function adminFiltered(store) {
    const q = tf.q.toLowerCase();
    return store.allTransactions().filter((t) => {
      if (tf.user !== 'all' && t.userId !== tf.user) return false;
      if (tf.type !== 'all' && t.type !== tf.type) return false;
      if (tf.status !== 'all' && t.status !== tf.status) return false;
      if (q) {
        const u = store.user(t.userId);
        if (!(t.label + ' ' + t.reference + ' ' + (t.note || '') + ' ' + (u ? U.fullName(u) : '')).toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }
  Wallet.pages['admin/transactions'] = {
    title: 'Toutes les transactions',
    live: true,
    admin: true,
    subtitle: () => 'Consultation des opérations fictives de tous les comptes',
    onEnter(ctx) { tf.user = ctx.query.user || 'all'; tf.q = ''; tf.type = 'all'; tf.status = 'all'; tf.limit = 50; },
    render(ctx) {
      const st = ctx.store;
      const list = adminFiltered(st);
      const sel = (key, opts, label) => '<select class="select" data-f="' + key + '" style="width:auto" aria-label="' + label + '">' + opts.map(([v, l]) => '<option value="' + U.esc(v) + '"' + (tf[key] === v ? ' selected' : '') + '>' + U.esc(l) + '</option>').join('') + '</select>';
      return '<div class="card"><div class="toolbar">' +
        '<label class="input-icon">' + I('search') + '<span class="sr-only">Rechercher</span><input class="input" data-q placeholder="Libellé, référence, utilisateur…" value="' + U.esc(tf.q) + '"></label>' +
        sel('user', [['all', 'Tous les utilisateurs']].concat(st.users().map((u) => [u.id, U.fullName(u)])), 'Utilisateur') +
        sel('type', [['all', 'Tous types']].concat(Object.entries(C.types).map(([k, v]) => [k, v.label])), 'Type') +
        sel('status', [['all', 'Tous statuts']].concat(Object.entries(C.statuses).map(([k, v]) => [k, v.label])), 'Statut') +
        '<button class="btn" data-export>' + I('download') + '<span class="hide-sm">CSV</span></button></div>' +
        '<div class="faint small" style="margin-bottom:10px">' + list.length + ' opération(s) fictive(s)</div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Utilisateur</th><th>Libellé</th><th>Type</th><th>Statut</th><th class="right">Montant</th></tr></thead><tbody>' +
        (list.length ? list.slice(0, tf.limit).map((t) => {
          const u = st.user(t.userId);
          return '<tr data-tx="' + U.esc(t.id) + '" style="cursor:pointer"><td class="faint small" style="white-space:nowrap">' + U.esc(U.fmtDate(t.date, { day: '2-digit', month: '2-digit', year: '2-digit' }) + ' ' + U.fmtTime(t.date)) + '</td>' +
            '<td><div class="user-cell">' + (u ? U.avatar(u, 'sm') + '<span class="small">' + U.esc(U.fullName(u)) + '</span>' : '—') + '</div></td>' +
            '<td><div style="font-weight:550">' + U.esc(t.label) + '</div><div class="faint tiny">' + U.esc(t.reference) + '</div></td>' +
            '<td class="small">' + U.esc(C.types[t.type].label) + '</td>' +
            '<td><span class="badge ' + C.statuses[t.status].badge + '">' + C.statuses[t.status].label + '</span></td>' +
            '<td class="right num" style="font-weight:600;white-space:nowrap;' + (t.amount > 0 ? 'color:var(--pos)' : '') + '">' + U.esc(U.money(t.amount, { sign: t.amount > 0 })) + '</td></tr>';
        }).join('') : '<tr><td colspan="6"><div class="empty">Aucune opération.</div></td></tr>') +
        '</tbody></table></div>' +
        (list.length > tf.limit ? '<div style="text-align:center;margin-top:14px"><button class="btn" data-more>Afficher plus (' + (list.length - tf.limit) + ')</button></div>' : '') +
        '</div>';
    },
    mount(root, ctx) {
      const q = root.querySelector('[data-q]');
      q.addEventListener('input', U.debounce(() => { tf.q = q.value; ctx.rerender({ keepFocus: true }); }, 180));
      root.querySelectorAll('[data-f]').forEach((s) => s.addEventListener('change', () => { tf[s.dataset.f] = s.value; tf.limit = 50; ctx.rerender(); }));
      const more = root.querySelector('[data-more]');
      if (more) more.addEventListener('click', () => { tf.limit += 50; ctx.rerender(); });
      root.querySelector('[data-export]').addEventListener('click', () => {
        const rows = [['Date', 'Utilisateur', 'Libellé', 'Type', 'Statut', 'Montant (EUR)', 'Référence', 'Données']];
        adminFiltered(ctx.store).forEach((t) => {
          const u = ctx.store.user(t.userId);
          rows.push([new Date(t.date).toLocaleString('fr-FR'), u ? U.fullName(u) : '', t.label, C.types[t.type].label, C.statuses[t.status].label, (t.amount / 100).toFixed(2).replace('.', ','), t.reference, 'FICTIVES (démo)']);
        });
        U.download('vela-admin-transactions-' + U.dayKey(new Date()) + '.csv', U.csv(rows));
        Wallet.ui.toast('Export CSV généré', { body: (rows.length - 1) + ' opérations', icon: 'download' });
      });
    },
  };
})(window);
