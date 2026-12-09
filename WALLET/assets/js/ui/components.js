/**
 * Composants d'interface réutilisables : toasts, modales, saisie du PIN,
 * graphiques SVG, lignes de transaction, compteur animé, copie.
 */
(function (W) {
  'use strict';
  const Wallet = (W.Wallet = W.Wallet || {});
  const U = Wallet.utils;
  const I = Wallet.icon;
  const C = Wallet.catalog;

  const ui = {};

  /* ------------------------------ Toasts ------------------------------ */
  ui.toast = function (title, opts) {
    const o = opts || {};
    const tone = o.tone || 'pos';
    const icon = o.icon || (tone === 'neg' ? 'alert' : tone === 'warn' ? 'info' : 'check');
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="t-ic ic-' + (tone === 'accent' ? 'acc' : tone) + '">' + I(icon) + '</span><div><div class="t-title">' + U.esc(title) + '</div>' + (o.body ? '<div class="t-body">' + U.esc(o.body) + '</div>' : '') + '</div>';
    document.getElementById('toasts').appendChild(el);
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
    setTimeout(close, o.duration || 3800);
    el.addEventListener('click', close);
  };

  /* ------------------------------ Modales ----------------------------- */
  /**
   * ui.modal({ title, body (HTML), wide, onMount(el, close) }) → Promise(valeur de close)
   */
  ui.modal = function (o) {
    return new Promise((resolve) => {
      const root = document.getElementById('modal-root');
      const back = document.createElement('div');
      back.className = 'modal-backdrop';
      back.innerHTML = '<div class="modal' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + U.esc(o.title || '') + '">' +
        (o.title ? '<div class="modal-head"><h3>' + U.esc(o.title) + '</h3><button class="icon-btn" data-close aria-label="Fermer">' + I('x') + '</button></div>' : '') +
        '<div class="modal-body">' + (o.body || '') + '</div></div>';
      root.appendChild(back);
      const prevFocus = document.activeElement;
      let done = false;
      const close = (value) => {
        if (done) return;
        done = true;
        document.removeEventListener('keydown', onKey);
        back.classList.add('closing');
        setTimeout(() => {
          back.remove();
          if (prevFocus && prevFocus.focus && prevFocus.isConnected) prevFocus.focus();
          Wallet.events.emit('modal:closed');
        }, 200);
        resolve(value);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') close(null);
        if (e.key === 'Tab') { // piège à focus
          const f = back.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
          if (!f.length) return;
          const first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      };
      document.addEventListener('keydown', onKey);
      back.addEventListener('mousedown', (e) => { if (e.target === back) close(null); });
      back.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => close(null)));
      const modalEl = back.querySelector('.modal');
      if (o.onMount) o.onMount(modalEl, close);
      const focusable = modalEl.querySelector('input, select, textarea, .btn-primary, .btn-accent');
      setTimeout(() => (focusable || modalEl.querySelector('button') || modalEl).focus(), 60);
    });
  };

  ui.confirm = function (o) {
    return ui.modal({
      title: o.title,
      body: '<p class="muted" style="margin:0">' + U.esc(o.message) + '</p><div class="modal-actions"><button class="btn" data-close>Annuler</button><button class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-ok>' + U.esc(o.confirmLabel || 'Confirmer') + '</button></div>',
      onMount(el, close) { el.querySelector('[data-ok]').addEventListener('click', () => close(true)); },
    }).then((v) => v === true);
  };

  /* --------------------------- Saisie du PIN -------------------------- */
  /**
   * Demande le code PIN (4 chiffres). `verify(pin)` est une fonction async
   * qui lève une erreur si le code est faux. Renvoie le PIN ou null.
   */
  function pinHint() {
    const u = Wallet.store.currentUser();
    if (!u || u.pin === Wallet.config.demoPin) return 'Démo : le code PIN est <b>' + U.esc(Wallet.config.demoPin) + '</b>.';
    return 'Démo : utilisez le code PIN que vous avez choisi (une réinitialisation de la démo le remet à ' + U.esc(Wallet.config.demoPin) + ').';
  }
  ui.pinPrompt = function (o) {
    const opts = o || {};
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
    const body = '<p class="muted small" style="margin:0;text-align:center">' + U.esc(opts.message || 'Saisissez votre code PIN pour confirmer.') + '</p>' +
      '<div class="pin-dots" aria-live="polite"><i></i><i></i><i></i><i></i></div>' +
      '<div class="field-error" style="text-align:center" data-err></div>' +
      '<div class="keypad">' + keys.map((k) => k === '' ? '<span></span>' : '<button type="button" data-k="' + k + '" aria-label="' + (k === 'del' ? 'Effacer' : k) + '">' + (k === 'del' ? I('delete') : k) + '</button>').join('') + '</div>' +
      '<div class="notice info">' + I('info') + '<div>' + pinHint() + ' En production, la confirmation forte (SCA) est gérée par le prestataire agréé.</div></div>';
    return ui.modal({
      title: opts.title || 'Confirmation',
      body,
      onMount(el, close) {
        let pin = '';
        let busy = false;
        const dots = el.querySelectorAll('.pin-dots i');
        const wrap = el.querySelector('.pin-dots');
        const err = el.querySelector('[data-err]');
        const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < pin.length));
        const press = async (k) => {
          if (busy) return;
          if (k === 'del') pin = pin.slice(0, -1);
          else if (pin.length < 4) pin += k;
          err.textContent = '';
          wrap.classList.remove('error');
          paint();
          if (pin.length === 4) {
            busy = true;
            try {
              if (opts.verify) await opts.verify(pin);
              close(pin);
            } catch (e) {
              wrap.classList.add('error');
              err.textContent = e.message || 'Code incorrect';
              setTimeout(() => { pin = ''; paint(); wrap.classList.remove('error'); busy = false; }, 650);
            }
          }
        };
        el.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => press(b.dataset.k)));
        const onKey = (e) => {
          if (!el.isConnected) return document.removeEventListener('keydown', onKey);
          if (/^\d$/.test(e.key)) press(e.key);
          else if (e.key === 'Backspace') press('del');
        };
        document.addEventListener('keydown', onKey);
      },
    });
  };

  /* ------------------------- Montants & solde ------------------------- */
  ui.isHidden = function () {
    const u = Wallet.store.currentUser();
    return !!(u && u.settings.hideBalance);
  };
  /** Montant sensible (masquable avec le bouton œil). */
  ui.secret = function (cents, opts) {
    if (ui.isHidden()) return '<span class="num" aria-label="Montant masqué">•••• €</span>';
    return '<span class="num">' + U.esc(U.money(cents, opts)) + '</span>';
  };
  ui.bigBalance = function (cents) {
    if (ui.isHidden()) return '<span>••••••</span><span class="cents">€</span>';
    const p = U.moneyParts(cents);
    return '<span class="num" data-countup="' + cents + '">' + p.sign + p.int + '</span><span class="cents num">,' + p.dec + ' €</span>';
  };
  /** Anime les éléments [data-countup] (partie entière). */
  ui.countUp = function (root) {
    root.querySelectorAll('[data-countup]').forEach((el) => {
      const target = parseInt(el.dataset.countup, 10);
      if (document.body.classList.contains('reduce-motion')) return;
      const dur = 900;
      const start = performance.now();
      const fmt = new Intl.NumberFormat(Wallet.config.locale, { maximumFractionDigits: 0 });
      const step = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const e = 1 - Math.pow(1 - t, 4);
        const v = Math.trunc((target / 100) * e);
        el.textContent = (target < 0 ? '−' : '') + fmt.format(Math.abs(v));
        if (t < 1) requestAnimationFrame(step);
        else el.textContent = U.moneyParts(target).sign + U.moneyParts(target).int;
      };
      requestAnimationFrame(step);
    });
  };

  /* ------------------------- Transactions ----------------------------- */
  ui.txVisual = function (t) {
    const type = C.types[t.type] || C.types.payment;
    if (t.type === 'payment') {
      const cat = C.categories[t.category] || C.categories.other;
      return { icon: cat.icon, style: 'background:' + cat.color + '1f;color:' + cat.color };
    }
    if (t.type === 'transfer_in' || t.type === 'transfer_out') return { avatar: t.counterparty };
    const tone = t.type === 'deposit' ? 'pos' : t.type === 'adjustment' ? 'warn' : 'acc';
    return { icon: type.icon, cls: 'ic-' + tone };
  };

  ui.txRow = function (t, opts) {
    const o = opts || {};
    const v = ui.txVisual(t);
    const type = C.types[t.type] || C.types.payment;
    const visual = v.avatar ? U.avatar(v.avatar, 'tx-ic') : '<span class="tx-ic ' + (v.cls || '') + '" style="' + (v.style || '') + '">' + I(v.icon) + '</span>';
    const sub = [];
    if (o.showUser) {
      const u = Wallet.store.user(t.userId);
      if (u) sub.push(U.esc(U.fullName(u)));
    }
    sub.push(o.showDate ? U.esc(U.fmtDate(t.date, { day: 'numeric', month: 'short' }) + ', ' + U.fmtTime(t.date)) : U.esc(U.fmtTime(t.date)));
    sub.push(U.esc(t.type === 'payment' ? (C.categories[t.category] || C.categories.other).label : type.label));
    const status = t.status !== 'completed' ? '<span class="tx-status">' + U.esc(C.statuses[t.status].label) + '</span>' : '';
    return '<button class="tx ' + (t.status === 'failed' ? 'failed' : '') + '" data-tx="' + U.esc(t.id) + '">' + visual +
      '<span class="tx-main"><span class="tx-title" style="display:block">' + U.esc(t.label) + '</span><span class="tx-sub">' + sub.join(' · ') + '</span></span>' +
      '<span class="tx-amt num ' + (t.amount > 0 && t.status !== 'failed' ? 'pos' : '') + '">' + U.esc(U.money(t.amount, { sign: t.amount > 0 })) + status + '</span></button>';
  };

  /** Liste groupée par jour. */
  ui.txList = function (txs, opts) {
    if (!txs.length) return '<div class="empty">' + I('search') + '<div>Aucune opération ne correspond.</div></div>';
    let html = '<div class="tx-list">';
    let last = null;
    for (const t of txs) {
      const k = U.dayKey(t.date);
      if (k !== last && !(opts && opts.flat)) {
        html += '<div class="tx-group-label"><span>' + U.esc(U.dayLabel(t.date)) + '</span></div>';
        last = k;
      }
      html += ui.txRow(t, opts);
    }
    return html + '</div>';
  };

  ui.txDetail = function (id) {
    const t = Wallet.store.transaction(id);
    if (!t) return;
    const type = C.types[t.type];
    const cat = C.categories[t.category] || C.categories.other;
    const st = C.statuses[t.status];
    const v = ui.txVisual(t);
    const head = v.avatar ? U.avatar(v.avatar, 'lg') : '<span class="tx-ic ' + (v.cls || '') + '" style="width:64px;height:64px;border-radius:20px;' + (v.style || '') + '">' + I(v.icon) + '</span>';
    const row = (k, val, mono) => '<div class="detail-item"><span class="k">' + k + '</span><span class="v' + (mono ? ' mono' : '') + '">' + val + '</span></div>';
    const body = '<div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;margin-bottom:12px">' + head +
      '<div style="font-weight:600;margin-top:6px">' + U.esc(t.label) + '</div>' +
      '<div class="num" style="font-size:34px;font-weight:650;letter-spacing:-.04em;' + (t.amount > 0 ? 'color:var(--pos)' : '') + (t.status === 'failed' ? ';text-decoration:line-through;color:var(--text-3)' : '') + '">' + U.esc(U.money(t.amount, { sign: t.amount > 0 })) + '</div>' +
      '<div class="row" style="justify-content:center"><span class="badge ' + st.badge + '">' + st.label + '</span><span class="badge demo">FICTIF</span></div></div>' +
      '<div class="detail-list">' +
      row('Type', U.esc(type.label)) +
      row('Catégorie', U.esc(cat.label)) +
      row('Date', U.esc(U.fmtDateTime(t.date))) +
      row(t.amount > 0 ? 'Émetteur' : 'Bénéficiaire', U.esc(t.counterparty || '—')) +
      (t.note ? row('Note', U.esc(t.note)) : '') +
      row('Référence', U.esc(t.reference) + ' <button class="copy-btn" data-copy="' + U.esc(t.reference) + '" aria-label="Copier la référence">' + I('copy') + '</button>', true) +
      '</div>' +
      '<div class="notice" style="margin-top:16px">' + I('info') + '<div>Opération de démonstration : aucun mouvement de fonds réel n\'a eu lieu.</div></div>';
    ui.modal({ title: 'Détail de l\'opération', body, onMount: (el) => ui.bindCopy(el) });
  };

  /* ------------------------------ Copie ------------------------------- */
  ui.bindCopy = function (root) {
    root.querySelectorAll('[data-copy]').forEach((b) => {
      b.addEventListener('click', async (e) => {
        e.stopPropagation();
        const ok = await U.copy(b.dataset.copy);
        if (ok) {
          b.classList.add('done');
          const prev = b.innerHTML;
          if (b.classList.contains('copy-btn')) b.innerHTML = I('check');
          setTimeout(() => { b.classList.remove('done'); if (b.classList.contains('copy-btn')) b.innerHTML = prev; }, 1600);
          ui.toast('Copié dans le presse-papiers', { body: b.dataset.copyLabel || undefined, icon: 'copy' });
        } else {
          ui.toast('Copie impossible', { tone: 'neg', body: 'Sélectionnez le texte manuellement.' });
        }
      });
    });
  };

  /* ---------------------------- Graphiques ---------------------------- */
  /**
   * Courbe d'évolution (aire + ligne), interactive au survol / toucher.
   * series : [{ date, value (centimes) }]
   */
  ui.lineChart = function (container, series, opts) {
    const o = opts || {};
    const draw = (animate) => {
      const w = container.clientWidth || 600;
      const h = container.clientHeight || 260;
      const pad = { t: 16, r: 10, b: 26, l: 54 };
      const vals = series.map((p) => p.value);
      let min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
      const span = max - min || Math.max(1, Math.abs(max) * 0.1);
      min -= span * 0.18; max += span * 0.12;
      const x = (i) => pad.l + (i / Math.max(1, series.length - 1)) * (w - pad.l - pad.r);
      const y = (v) => pad.t + (1 - (v - min) / (max - min)) * (h - pad.t - pad.b);
      // Courbe lissée (Catmull-Rom → Bézier).
      const pts = series.map((p, i) => [x(i), y(p.value)]);
      let d = 'M' + pts[0][0] + ',' + pts[0][1];
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
        const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
        const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
        d += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
      }
      const area = d + ' L' + pts[pts.length - 1][0] + ',' + (h - pad.b) + ' L' + pts[0][0] + ',' + (h - pad.b) + ' Z';
      const ticks = 4;
      let grid = '';
      for (let i = 0; i <= ticks; i++) {
        const v = min + ((max - min) * i) / ticks;
        const yy = y(v);
        grid += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + yy + '" y2="' + yy + '"/>';
        grid += '<text x="' + (pad.l - 10) + '" y="' + (yy + 4) + '" text-anchor="end">' + (ui.isHidden() ? '•••' : U.esc(U.compactMoney(v))) + '</text>';
      }
      let xl = '';
      const n = series.length;
      const every = Math.max(1, Math.ceil(n / (w < 500 ? 4 : 7)));
      for (let i = 0; i < n; i += every) {
        xl += '<text x="' + x(i) + '" y="' + (h - 6) + '" text-anchor="middle">' + U.esc(U.fmtDate(series[i].date, { day: 'numeric', month: 'short' })) + '</text>';
      }
      container.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="Évolution du solde fictif">' +
        '<defs><linearGradient id="lineGrad" x1="0" x2="1"><stop offset="0" stop-color="#a18dff"/><stop offset=".6" stop-color="#6d8bff"/><stop offset="1" stop-color="#4fc3ff"/></linearGradient>' +
        '<linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d86ff" stop-opacity=".32"/><stop offset="1" stop-color="#7d86ff" stop-opacity="0"/></linearGradient></defs>' +
        '<g class="chart-grid chart-axis">' + grid + '</g><g class="chart-axis">' + xl + '</g>' +
        '<path class="chart-area" d="' + area + '"/>' +
        '<path class="chart-line' + (animate ? ' draw' : '') + '" d="' + d + '"/>' +
        '<line class="chart-cursor" y1="' + pad.t + '" y2="' + (h - pad.b) + '" style="display:none"/><circle class="chart-dot" r="5.5" style="display:none"/>' +
        '<rect x="' + pad.l + '" y="0" width="' + (w - pad.l - pad.r) + '" height="' + h + '" fill="transparent" data-hit/></svg><div class="chart-tip"></div>';
      const line = container.querySelector('.chart-line');
      if (animate && line.getTotalLength) line.style.setProperty('--len', Math.ceil(line.getTotalLength()));
      if (!animate) line.style.opacity = 1;
      if (!animate) container.querySelector('.chart-area').style.animation = 'none', container.querySelector('.chart-area').style.opacity = 1;
      const svg = container.querySelector('svg');
      const cursor = container.querySelector('.chart-cursor');
      const dot = container.querySelector('.chart-dot');
      const tip = container.querySelector('.chart-tip');
      const move = (clientX) => {
        const r = svg.getBoundingClientRect();
        const px = ((clientX - r.left) / r.width) * w;
        const i = Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / (w - pad.l - pad.r)) * (n - 1))));
        const [cx, cy] = pts[i];
        cursor.setAttribute('x1', cx); cursor.setAttribute('x2', cx); cursor.style.display = '';
        dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.style.display = '';
        tip.innerHTML = '<b class="num">' + (ui.isHidden() ? '•••• €' : U.esc(U.money(series[i].value))) + '</b><span class="faint">' + U.esc(U.fmtDate(series[i].date, { weekday: 'short', day: 'numeric', month: 'long' })) + '</span>';
        tip.style.left = (cx / w) * r.width + 'px';
        tip.style.top = (cy / h) * r.height + 'px';
        tip.classList.add('show');
      };
      const leave = () => { cursor.style.display = 'none'; dot.style.display = 'none'; tip.classList.remove('show'); };
      const hit = container.querySelector('[data-hit]');
      hit.addEventListener('mousemove', (e) => move(e.clientX));
      hit.addEventListener('mouseleave', leave);
      hit.addEventListener('touchstart', (e) => move(e.touches[0].clientX), { passive: true });
      hit.addEventListener('touchmove', (e) => move(e.touches[0].clientX), { passive: true });
      hit.addEventListener('touchend', () => setTimeout(leave, 1200));
    };
    draw(o.animate !== false);
    let lastW = container.clientWidth;
    const ro = new ResizeObserver(() => {
      if (Math.abs(container.clientWidth - lastW) > 4) { lastW = container.clientWidth; draw(false); }
    });
    ro.observe(container);
    return () => ro.disconnect();
  };

  /** Histogramme vertical (entrées / sorties ou volumes). */
  ui.barChart = function (container, data, opts) {
    const o = opts || {};
    const draw = () => {
      const w = container.clientWidth || 600, h = container.clientHeight || 240;
      const pad = { t: 14, r: 6, b: 26, l: 50 };
      const max = Math.max(1, ...data.map((d) => Math.max(d.a || 0, d.b || 0)));
      const bw = (w - pad.l - pad.r) / data.length;
      const y = (v) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
      let bars = '';
      let grid = '';
      for (let i = 0; i <= 3; i++) {
        const v = (max * i) / 3;
        grid += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (pad.l - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + U.esc(U.compactMoney(v)) + '</text>';
      }
      const every = Math.max(1, Math.ceil(data.length / (w < 500 ? 5 : 10)));
      data.forEach((d, i) => {
        const gx = pad.l + i * bw;
        const inner = Math.min(14, bw * 0.3);
        const ha = h - pad.b - y(d.a || 0), hb = h - pad.b - y(d.b || 0);
        const tt = U.esc(d.label + ' — ' + (o.aLabel || 'Entrées') + ' ' + U.money(d.a || 0) + (d.b != null ? ' · ' + (o.bLabel || 'Sorties') + ' ' + U.money(d.b) : ''));
        bars += '<g><title>' + tt + '</title>';
        if (d.b != null) {
          bars += '<rect class="bar" x="' + (gx + bw / 2 - inner - 1.5) + '" y="' + (h - pad.b - ha) + '" width="' + inner + '" height="' + Math.max(0, ha) + '" rx="3" fill="#3ddc97" style="transform-origin:center ' + (h - pad.b) + 'px;animation:barUp .7s ' + (i * 0.025) + 's var(--ease) both"/>';
          bars += '<rect class="bar" x="' + (gx + bw / 2 + 1.5) + '" y="' + (h - pad.b - hb) + '" width="' + inner + '" height="' + Math.max(0, hb) + '" rx="3" fill="#8f7dff" style="transform-origin:center ' + (h - pad.b) + 'px;animation:barUp .7s ' + (i * 0.025) + 's var(--ease) both"/>';
        } else {
          const ww = Math.min(26, bw * 0.6);
          bars += '<rect class="bar" x="' + (gx + bw / 2 - ww / 2) + '" y="' + (h - pad.b - ha) + '" width="' + ww + '" height="' + Math.max(0, ha) + '" rx="5" fill="url(#barGrad)" style="transform-origin:center ' + (h - pad.b) + 'px;animation:barUp .7s ' + (i * 0.03) + 's var(--ease) both"/>';
        }
        bars += '</g>';
        if (i % every === 0) bars += '<text x="' + (gx + bw / 2) + '" y="' + (h - 6) + '" text-anchor="middle">' + U.esc(d.short || d.label) + '</text>';
      });
      container.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="' + U.esc(o.label || 'Graphique') + '"><defs><linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a18dff"/><stop offset="1" stop-color="#5d8dff"/></linearGradient></defs><style>@keyframes barUp{from{transform:scaleY(0)}to{transform:scaleY(1)}}</style><g class="chart-grid chart-axis">' + grid + '</g><g class="chart-axis">' + bars + '</g></svg>';
    };
    draw();
    let lastW = container.clientWidth;
    const ro = new ResizeObserver(() => { if (Math.abs(container.clientWidth - lastW) > 4) { lastW = container.clientWidth; draw(); } });
    ro.observe(container);
    return () => ro.disconnect();
  };

  /** Anneau de répartition (dépenses par catégorie). */
  ui.donut = function (parts, size) {
    const total = parts.reduce((s, p) => s + p.value, 0) || 1;
    const r = 42, c = 2 * Math.PI * r;
    let off = 0;
    const segs = parts.map((p, i) => {
      const len = (p.value / total) * c;
      const s = '<circle r="' + r + '" cx="60" cy="60" fill="none" stroke="' + p.color + '" stroke-width="14" stroke-dasharray="' + Math.max(0, len - 2) + ' ' + c + '" stroke-dashoffset="' + -off + '" transform="rotate(-90 60 60)" style="animation:fadeIn .6s ' + (i * 0.08) + 's both;opacity:0"><title>' + U.esc(p.label + ' : ' + U.money(p.value)) + '</title></circle>';
      off += len;
      return s;
    }).join('');
    return '<svg viewBox="0 0 120 120" width="' + (size || 132) + '" height="' + (size || 132) + '" role="img" aria-label="Répartition des dépenses"><circle r="' + r + '" cx="60" cy="60" fill="none" stroke="rgba(255,255,255,.05)" stroke-width="14"/>' + segs + '</svg>';
  };

  Wallet.ui = ui;
})(window);
