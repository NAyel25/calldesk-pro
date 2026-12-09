/** Tableau de bord : solde, indicateurs du mois, graphique, activité récente. */
(function (W) {
  'use strict';
  const Wallet = W.Wallet;
  const U = Wallet.utils;
  const I = Wallet.icon;
  const C = Wallet.catalog;

  let period = 30;

  function delta(cur, prev, invert) {
    if (!prev) return '<span class="faint">vs mois dernier : —</span>';
    const pct = Math.round(((cur - prev) / prev) * 100);
    const good = invert ? pct <= 0 : pct >= 0;
    return '<span class="badge ' + (good ? 'pos' : 'neg') + '">' + (pct >= 0 ? '+' : '−') + Math.abs(pct) + ' %</span><span class="faint">vs mois dernier</span>';
  }

  function kpi(label, value, icon, tone, d) {
    return '<div class="card kpi"><div class="kpi-top"><span class="kpi-label">' + label + '</span><span class="kpi-ic ' + tone + '">' + I(icon) + '</span></div>' +
      '<div class="kpi-value num">' + Wallet.ui.secret(value) + '</div><div class="kpi-delta">' + d + '</div></div>';
  }

  Wallet.pages.dashboard = {
    title: 'Tableau de bord',
    live: true,
    subtitle(ctx) {
      const h = new Date().getHours();
      return (h < 18 ? 'Bonjour ' : 'Bonsoir ') + ctx.user.firstName + ' — voici votre activité fictive';
    },
    render(ctx) {
      const { user, store } = ctx;
      const bal = store.balanceOf(user.id);
      const m = store.monthStats(user.id, 0);
      const p = store.monthStats(user.id, -1);
      const monthName = new Date().toLocaleDateString('fr-FR', { month: 'long' });
      const recent = store.transactionsOf(user.id).slice(0, 7);

      const cats = Object.entries(m.byCategory).sort((a, b) => b[1] - a[1]);
      const top = cats.slice(0, 5).map(([k, v]) => ({ key: k, label: (C.categories[k] || C.categories.other).label, color: (C.categories[k] || C.categories.other).color, value: v }));
      const rest = cats.slice(5).reduce((s, c) => s + c[1], 0);
      if (rest > 0) top.push({ key: 'other', label: 'Autres', color: '#4b4b55', value: rest });

      const spentCard = store.transactionsOf(user.id).filter((t) => t.type === 'payment' && t.status !== 'failed' && new Date(t.date) >= U.monthBounds(0).start).reduce((s, t) => s - t.amount, 0);
      const limit = user.card.limits.monthly;

      return '' +
      '<section class="hero">' +
        '<div class="card balance-card">' +
          '<div class="balance-label">Solde disponible <span class="badge demo">FICTIF</span>' +
          '<button class="icon-btn" data-toggle-balance style="width:32px;height:32px;margin-left:auto" aria-label="Afficher ou masquer le solde">' + I(Wallet.ui.isHidden() ? 'eyeOff' : 'eye') + '</button></div>' +
          '<div class="balance-amount" data-balance>' + Wallet.ui.bigBalance(bal) + '</div>' +
          '<div class="balance-sub"><span>Compte courant de démonstration</span><span>·</span><span class="num">' + U.esc(user.iban.slice(0, 9)) + ' •••• ' + U.esc(user.iban.slice(-2)) + '</span></div>' +
          '<div class="quick-actions">' +
            '<a class="qa" href="#/send"><span class="qa-ic">' + I('send') + '</span>Envoyer</a>' +
            '<a class="qa" href="#/receive"><span class="qa-ic">' + I('receive') + '</span>Recevoir</a>' +
            '<button class="qa" data-act="deposit"><span class="qa-ic">' + I('plus') + '</span>Ajouter</button>' +
            '<a class="qa" href="#/wallet"><span class="qa-ic">' + I('card') + '</span>Carte</a>' +
          '</div>' +
          '<div class="insights">' +
            '<div><span class="k">Flux net · ' + U.esc(monthName) + '</span><span class="v num" style="color:' + (m.received - m.sent - m.spending >= 0 ? 'var(--pos)' : 'var(--neg)') + '">' + Wallet.ui.secret(m.received - m.sent - m.spending, { sign: true }) + '</span></div>' +
            '<div><span class="k">Opérations ce mois</span><span class="v num">' + m.count + '</span></div>' +
            '<div><span class="k">Reste sur plafond carte</span><span class="v num">' + Wallet.ui.secret(Math.max(0, limit - spentCard)) + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="kpi-stack">' +
          kpi('Argent reçu · ' + monthName, m.received, 'receive', 'ic-pos', delta(m.received, p.received)) +
          kpi('Argent envoyé · ' + monthName, m.sent, 'send', 'ic-acc', delta(m.sent, p.sent, true)) +
          kpi('Dépenses du mois', m.spending, 'pie', 'ic-neg', delta(m.spending, p.spending, true)) +
        '</div>' +
      '</section>' +

      '<section class="grid grid-3" style="margin-bottom:18px">' +
        '<div class="card span-2">' +
          '<div class="card-head"><div><h2>Évolution du solde</h2><div class="faint small" data-chart-sub></div></div>' +
          '<div class="segmented" role="tablist">' + [7, 30, 90].map((d) => '<button role="tab" data-period="' + d + '" class="' + (d === period ? 'active' : '') + '">' + d + ' j</button>').join('') + '</div></div>' +
          '<div class="chart-wrap" data-chart></div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-head"><h2>Dépenses par catégorie</h2><span class="faint small">' + U.esc(monthName) + '</span></div>' +
          (top.length ?
            '<div class="row" style="gap:18px;align-items:center;flex-wrap:wrap;justify-content:center"><div style="position:relative">' + Wallet.ui.donut(top, 140) +
            '<div style="position:absolute;inset:0;display:grid;place-items:center;text-align:center"><div><div class="faint tiny">Total</div><div class="num" style="font-weight:650">' + Wallet.ui.secret(m.spending) + '</div></div></div></div>' +
            '<div style="flex:1;min-width:150px;display:flex;flex-direction:column;gap:9px">' + top.map((c) => '<a href="#/transactions?category=' + c.key + '" class="row small" style="gap:9px"><i style="width:9px;height:9px;border-radius:3px;background:' + c.color + ';flex:none"></i><span class="muted" style="flex:1">' + U.esc(c.label) + '</span><span class="num">' + Wallet.ui.secret(c.value) + '</span></a>').join('') + '</div></div>'
            : '<div class="empty">Aucune dépense ce mois-ci.</div>') +
          '<hr class="divider">' +
          '<div class="row small" style="justify-content:space-between;margin-bottom:8px"><span class="muted">Plafond carte mensuel</span><span class="num">' + Wallet.ui.secret(spentCard) + ' / ' + U.esc(U.money(limit)) + '</span></div>' +
          '<div class="progress"><i style="width:' + Math.min(100, (spentCard / limit) * 100).toFixed(1) + '%"></i></div>' +
        '</div>' +
      '</section>' +

      '<section class="grid grid-3">' +
        '<div class="card span-2"><div class="card-head"><h2>Activité récente</h2><a class="link" href="#/transactions">Tout voir ' + I('chevronRight') + '</a></div>' +
          Wallet.ui.txList(recent) + '</div>' +
        '<div class="stack">' +
          '<div class="card" style="padding:18px"><div class="card-head" style="margin-bottom:10px"><h2>Ma carte</h2><a class="link" href="#/wallet">Gérer ' + I('chevronRight') + '</a></div>' +
            '<a href="#/wallet" class="card3d-stage" style="padding:0">' + Wallet.card3d.render(user, { id: 'dash-card' }) + '</a></div>' +
          '<div class="card"><div class="card-head"><h2>Envoi rapide</h2></div><div class="recents">' +
            store.beneficiariesOf(user.id).filter((b) => b.userId).slice(0, 5).map((b) => '<button data-quick="' + U.esc(b.id) + '">' + U.avatar(b.name) + '<span>' + U.esc(b.name.split(' ')[0]) + '</span></button>').join('') +
          '</div></div>' +
        '</div>' +
      '</section>';
    },
    mount(root, ctx) {
      const cleanups = [];
      const chartEl = root.querySelector('[data-chart]');
      const sub = root.querySelector('[data-chart-sub]');
      let chartCleanup = () => {};
      const drawChart = (animate) => {
        chartCleanup();
        const series = ctx.store.balanceSeries(ctx.user.id, period);
        const diff = series[series.length - 1].value - series[0].value;
        sub.innerHTML = Wallet.ui.isHidden() ? 'Sur ' + period + ' jours' : '<span style="color:' + (diff >= 0 ? 'var(--pos)' : 'var(--neg)') + '">' + U.esc(U.money(diff, { sign: true })) + '</span> sur ' + period + ' jours';
        chartCleanup = Wallet.ui.lineChart(chartEl, series, { animate });
      };
      drawChart(ctx.firstRender);
      root.querySelectorAll('[data-period]').forEach((b) => b.addEventListener('click', () => {
        period = +b.dataset.period;
        root.querySelectorAll('[data-period]').forEach((x) => x.classList.toggle('active', x === b));
        drawChart(true);
      }));
      root.querySelector('[data-act="deposit"]').addEventListener('click', () => Wallet.actions.deposit());
      root.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => ctx.navigate('#/send?to=' + encodeURIComponent(b.dataset.quick))));
      cleanups.push(Wallet.card3d.attachTilt(root.querySelector('#dash-card'), { max: 8 }));
      if (ctx.firstRender) Wallet.ui.countUp(root);
      return () => { chartCleanup(); cleanups.forEach((f) => f()); };
    },
  };
})(window);
