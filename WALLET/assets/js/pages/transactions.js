/** Historique des opérations : recherche, filtres, export CSV. */
(function (W) {
  'use strict';
  const Wallet = W.Wallet;
  const U = Wallet.utils;
  const I = Wallet.icon;
  const C = Wallet.catalog;

  const TYPES = [
    ['all', 'Tout'], ['payment', 'Paiements'], ['transfer_in', 'Reçus'], ['transfer_out', 'Envoyés'], ['deposit', 'Dépôts'], ['withdrawal', 'Retraits'],
  ];
  const f = { q: '', type: 'all', period: 'all', status: 'all', category: 'all', limit: 40 };

  function filtered(store, userId) {
    const q = f.q.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const since = f.period === 'all' ? null : new Date(Date.now() - +f.period * 86400000);
    return store.transactionsOf(userId).filter((t) => {
      if (f.type !== 'all' && t.type !== f.type) return false;
      if (f.status !== 'all' && t.status !== f.status) return false;
      if (f.category !== 'all' && t.category !== f.category) return false;
      if (since && new Date(t.date) < since) return false;
      if (q) {
        const hay = (t.label + ' ' + (t.counterparty || '') + ' ' + (t.note || '') + ' ' + t.reference + ' ' + U.money(t.amount) + ' ' + (C.categories[t.category] || {}).label).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  Wallet.pages.transactions = {
    title: 'Transactions',
    live: true,
    subtitle: () => 'Historique complet de vos opérations fictives',
    onEnter(ctx) {
      f.type = ctx.query.type || 'all';
      f.category = ctx.query.category || 'all';
      f.q = ''; f.period = 'all'; f.status = 'all'; f.limit = 40;
    },
    render(ctx) {
      const list = filtered(ctx.store, ctx.user.id);
      const valid = list.filter((t) => t.status !== 'failed');
      const inc = valid.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
      const out = valid.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
      const cat = f.category !== 'all' ? C.categories[f.category] : null;
      return '' +
      '<div class="summary-strip">' +
        '<div class="s"><div class="k">Entrées</div><div class="v num" style="color:var(--pos)">' + U.esc(U.money(inc, { sign: true })) + '</div></div>' +
        '<div class="s"><div class="k">Sorties</div><div class="v num">' + U.esc(U.money(-out, { sign: true })) + '</div></div>' +
        '<div class="s"><div class="k">' + list.length + ' opération' + (list.length > 1 ? 's' : '') + '</div><div class="v num">' + U.esc(U.money(inc - out, { sign: true })) + '</div></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="toolbar">' +
          '<label class="input-icon">' + I('search') + '<span class="sr-only">Rechercher</span><input class="input" data-q placeholder="Rechercher un marchand, un contact, une référence…" value="' + U.esc(f.q) + '" autocomplete="off"></label>' +
          '<select class="select" data-period style="width:auto" aria-label="Période">' + [['all', 'Toute la période'], ['7', '7 derniers jours'], ['30', '30 derniers jours'], ['90', '90 derniers jours']].map(([v, l]) => '<option value="' + v + '"' + (f.period === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
          '<select class="select" data-status style="width:auto" aria-label="Statut">' + [['all', 'Tous statuts'], ['completed', 'Effectuées'], ['pending', 'En attente'], ['failed', 'Refusées']].map(([v, l]) => '<option value="' + v + '"' + (f.status === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
          '<button class="btn" data-export>' + I('download') + '<span class="hide-sm">Exporter CSV</span></button>' +
        '</div>' +
        '<div class="row wrap" style="margin-bottom:12px;justify-content:space-between"><div class="segmented" role="tablist" aria-label="Type d\'opération">' + TYPES.map(([v, l]) => '<button role="tab" data-type="' + v + '" class="' + (f.type === v ? 'active' : '') + '">' + l + '</button>').join('') + '</div>' +
          (cat ? '<button class="chip active" data-clear-cat>' + U.esc(cat.label) + ' ✕</button>' : '') + '</div>' +
        '<div data-list>' + Wallet.ui.txList(list.slice(0, f.limit)) + '</div>' +
        (list.length > f.limit ? '<div style="text-align:center;margin-top:14px"><button class="btn" data-more>Afficher plus (' + (list.length - f.limit) + ')</button></div>' : '') +
      '</div>';
    },
    mount(root, ctx) {
      const q = root.querySelector('[data-q]');
      const refresh = () => { ctx.rerender({ keepFocus: true }); };
      q.addEventListener('input', U.debounce(() => { f.q = q.value; f.limit = 40; refresh(); }, 180));
      root.querySelector('[data-period]').addEventListener('change', (e) => { f.period = e.target.value; refresh(); });
      root.querySelector('[data-status]').addEventListener('change', (e) => { f.status = e.target.value; refresh(); });
      root.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => { f.type = b.dataset.type; f.limit = 40; refresh(); }));
      const more = root.querySelector('[data-more]');
      if (more) more.addEventListener('click', () => { f.limit += 40; refresh(); });
      const clr = root.querySelector('[data-clear-cat]');
      if (clr) clr.addEventListener('click', () => { f.category = 'all'; refresh(); });
      root.querySelector('[data-export]').addEventListener('click', () => {
        const rows = [['Date', 'Libellé', 'Type', 'Catégorie', 'Statut', 'Montant (EUR)', 'Référence', 'Note', 'Données']];
        filtered(ctx.store, ctx.user.id).forEach((t) => rows.push([
          new Date(t.date).toLocaleString('fr-FR'), t.label, C.types[t.type].label, (C.categories[t.category] || C.categories.other).label,
          C.statuses[t.status].label, (t.amount / 100).toFixed(2).replace('.', ','), t.reference, t.note || '', 'FICTIVES (démo)',
        ]));
        U.download('vela-demo-transactions-' + U.dayKey(new Date()) + '.csv', U.csv(rows));
        Wallet.ui.toast('Export CSV généré', { body: (rows.length - 1) + ' opérations fictives', icon: 'download' });
      });
    },
  };
})(window);
