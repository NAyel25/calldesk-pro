/** Portefeuille : carte virtuelle 3D, solde, détails, plafonds et options. */
(function (W) {
  'use strict';
  const Wallet = W.Wallet;
  const U = Wallet.utils;
  const I = Wallet.icon;

  let reveal = false;
  let revealTimer = null;
  let flipped = false;

  function toggleRow(key, title, sub, icon, checked) {
    return '<div class="setting"><span class="s-ic">' + I(icon) + '</span><div class="s-main"><div class="s-title">' + title + '</div><div class="s-sub">' + sub + '</div></div>' +
      '<label class="switch"><input type="checkbox" data-limit="' + key + '"' + (checked ? ' checked' : '') + ' aria-label="' + U.esc(title) + '"><span></span></label></div>';
  }

  Wallet.pages.wallet = {
    title: 'Portefeuille',
    live: true,
    subtitle: () => 'Votre carte virtuelle et votre solde de démonstration',
    onEnter() { reveal = false; flipped = false; clearTimeout(revealTimer); },
    render(ctx) {
      const { user, store } = ctx;
      const c = user.card;
      const bal = store.balanceOf(user.id);
      const spent = store.transactionsOf(user.id).filter((t) => t.type === 'payment' && t.status !== 'failed' && new Date(t.date) >= U.monthBounds(0).start).reduce((s, t) => s - t.amount, 0);
      const pct = Math.min(100, (spent / c.limits.monthly) * 100);
      const masked = (v, real) => reveal ? real : v;
      return '' +
      '<div class="grid grid-2" style="align-items:start">' +
        '<div class="stack">' +
          '<div class="card">' +
            '<div class="card-head"><h2>Carte virtuelle</h2><div class="row" style="gap:8px">' + (c.frozen ? '<span class="badge neg">' + I('snow', 'width="12" height="12"') + ' Gelée</span>' : '<span class="badge pos">Active</span>') + '<span class="badge demo">DÉMO</span></div></div>' +
            '<div class="card3d-stage" style="padding:18px 0 22px">' + Wallet.card3d.render(user, { reveal, flipped, id: 'main-card' }) + '</div>' +
            '<div class="card-actions">' +
              '<button class="qa" data-act="flip"><span class="qa-ic">' + I('rotate') + '</span>Retourner</button>' +
              '<button class="qa" data-act="reveal"><span class="qa-ic">' + I(reveal ? 'eyeOff' : 'eye') + '</span>' + (reveal ? 'Masquer' : 'Détails') + '</button>' +
              '<button class="qa" data-act="freeze"><span class="qa-ic">' + I(c.frozen ? 'unlock' : 'snow') + '</span>' + (c.frozen ? 'Dégeler' : 'Geler') + '</button>' +
              '<button class="qa" data-act="copy"><span class="qa-ic">' + I('copy') + '</span>Copier n°</button>' +
            '</div>' +
            '<hr class="divider">' +
            '<div class="row" style="justify-content:space-between"><span class="muted small">Finition</span><div class="finish-picker">' +
              ['noir', 'aurora', 'titane'].map((f) => '<button class="finish-dot' + (c.finish === f ? ' active' : '') + '" data-finish="' + f + '" aria-label="Finition ' + f + '"></button>').join('') +
            '</div></div>' +
          '</div>' +
          '<div class="card"><div class="card-head"><h2>Informations de la carte</h2>' + (reveal ? '<span class="badge warn">' + I('clock', 'width="12" height="12"') + ' visible 30 s</span>' : '') + '</div><div class="detail-list">' +
            '<div class="detail-item"><span class="k">Numéro (fictif)</span><span class="v mono">' + U.esc(masked(U.maskCard(c.number), U.groupCard(c.number))) + (reveal ? ' <button class="copy-btn" data-copy="' + U.esc(c.number.replace(/\s/g, '')) + '" aria-label="Copier le numéro">' + I('copy') + '</button>' : '') + '</span></div>' +
            '<div class="detail-item"><span class="k">Expiration (fictive)</span><span class="v mono">' + U.esc(masked('••/••', c.expiry)) + '</span></div>' +
            '<div class="detail-item"><span class="k">Cryptogramme (fictif)</span><span class="v mono">' + U.esc(masked('•••', c.cvv)) + '</span></div>' +
            '<div class="detail-item"><span class="k">Titulaire</span><span class="v">' + U.esc(c.holder) + '</span></div>' +
            '<div class="detail-item"><span class="k">Type</span><span class="v">Virtuelle · Démonstration</span></div>' +
          '</div><div class="notice" style="margin-top:14px">' + I('info') + '<div>Ces coordonnées sont générées pour la démo et ne permettent aucun paiement.</div></div></div>' +
        '</div>' +

        '<div class="stack">' +
          '<div class="card balance-card" style="padding:24px">' +
            '<div class="balance-label">Solde du portefeuille <span class="badge demo">FICTIF</span>' +
            '<button class="btn btn-sm" data-toggle-balance style="margin-left:auto">' + I(Wallet.ui.isHidden() ? 'eye' : 'eyeOff') + (Wallet.ui.isHidden() ? 'Afficher' : 'Masquer') + '</button></div>' +
            '<div class="balance-amount">' + Wallet.ui.bigBalance(bal) + '</div>' +
            '<div class="balance-sub">Mis à jour ' + U.esc(U.relTime(new Date())) + '</div>' +
            '<div class="row" style="margin-top:20px;gap:10px;position:relative;z-index:1">' +
              '<button class="btn btn-primary" data-act="deposit" style="flex:1">' + I('plus') + 'Ajouter</button>' +
              '<button class="btn" data-act="withdraw" style="flex:1">' + I('cash') + 'Retirer</button>' +
              '<a class="btn" href="#/send" style="flex:1">' + I('send') + 'Envoyer</a>' +
            '</div>' +
          '</div>' +
          '<div class="card"><div class="card-head"><h2>Plafond mensuel</h2><span class="num" data-limit-val>' + U.esc(U.money(c.limits.monthly)) + '</span></div>' +
            '<div class="row small" style="justify-content:space-between;margin-bottom:8px"><span class="muted">Dépensé ce mois</span><span class="num">' + Wallet.ui.secret(spent) + ' · ' + Math.round(pct) + ' %</span></div>' +
            '<div class="progress" style="margin-bottom:22px"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
            '<input type="range" min="500" max="10000" step="100" value="' + c.limits.monthly / 100 + '" data-range aria-label="Plafond mensuel">' +
            '<div class="row tiny faint" style="justify-content:space-between;margin-top:8px"><span>500 €</span><span>10 000 €</span></div>' +
          '</div>' +
          '<div class="card"><div class="card-head"><h2>Options de la carte</h2></div><div class="settings-list">' +
            toggleRow('online', 'Paiements en ligne', 'Achats sur internet (simulés)', 'globe', c.limits.online) +
            toggleRow('contactless', 'Sans contact', 'Paiements NFC via mobile (simulés)', 'contactless', c.limits.contactless) +
            toggleRow('atm', 'Retraits au distributeur', 'Retraits d\'espèces (simulés)', 'cash', c.limits.atm) +
            toggleRow('abroad', 'Paiements à l\'étranger', 'Hors zone euro (simulés)', 'globe', c.limits.abroad) +
          '</div></div>' +
          '<div class="card"><div class="card-head"><h2>Coordonnées du compte</h2><span class="badge demo">FICTIVES</span></div><div class="detail-list">' +
            '<div class="detail-item"><span class="k">IBAN</span><span class="v mono">' + U.esc(user.iban) + ' <button class="copy-btn" data-copy="' + U.esc(user.iban) + '" aria-label="Copier l\'IBAN">' + I('copy') + '</button></span></div>' +
            '<div class="detail-item"><span class="k">BIC</span><span class="v mono">' + U.esc(user.bic) + '</span></div>' +
          '</div></div>' +
        '</div>' +
      '</div>';
    },
    mount(root, ctx) {
      const { user } = ctx;
      const cardEl = root.querySelector('#main-card');
      const untilt = Wallet.card3d.attachTilt(cardEl);
      Wallet.ui.bindCopy(root);

      const act = (name, fn) => { const b = root.querySelector('[data-act="' + name + '"]'); if (b) b.addEventListener('click', fn); };
      act('flip', () => { flipped = !flipped; cardEl.classList.toggle('flipped', flipped); });
      cardEl.addEventListener('dblclick', () => { flipped = !flipped; cardEl.classList.toggle('flipped', flipped); });
      act('reveal', async () => {
        if (reveal) { reveal = false; clearTimeout(revealTimer); return ctx.rerender(); }
        const pin = await Wallet.ui.pinPrompt({ title: 'Afficher les détails', message: 'Confirmez votre identité pour afficher les coordonnées fictives de la carte.', verify: (p) => Wallet.provider.verifyPin({ userId: user.id, pin: p }) });
        if (!pin) return;
        reveal = true;
        ctx.rerender();
        clearTimeout(revealTimer);
        revealTimer = setTimeout(() => { reveal = false; if (location.hash.startsWith('#/wallet')) ctx.rerender(); }, 30000);
      });
      act('freeze', async () => {
        const frozen = !user.card.frozen;
        if (frozen && !(await Wallet.ui.confirm({ title: 'Geler la carte ?', message: 'Tous les paiements (fictifs) seront bloqués jusqu\'au dégel. Vous pouvez la dégeler à tout moment.', confirmLabel: 'Geler la carte' }))) return;
        await Wallet.provider.updateCard({ userId: user.id, patch: { frozen } });
        Wallet.ui.toast(frozen ? 'Carte gelée' : 'Carte dégelée', { icon: frozen ? 'snow' : 'unlock', tone: frozen ? 'accent' : 'pos' });
      });
      act('copy', async () => {
        if (!reveal) {
          const pin = await Wallet.ui.pinPrompt({ title: 'Copier le numéro', verify: (p) => Wallet.provider.verifyPin({ userId: user.id, pin: p }) });
          if (!pin) return;
        }
        const ok = await U.copy(user.card.number.replace(/\s/g, ''));
        Wallet.ui.toast(ok ? 'Numéro fictif copié' : 'Copie impossible', { tone: ok ? 'pos' : 'neg', icon: 'copy' });
      });
      act('deposit', () => Wallet.actions.deposit());
      act('withdraw', () => Wallet.actions.withdraw());

      root.querySelectorAll('[data-finish]').forEach((b) => b.addEventListener('click', () => {
        Wallet.provider.updateCard({ userId: user.id, patch: { finish: b.dataset.finish } });
      }));

      const range = root.querySelector('[data-range]');
      const label = root.querySelector('[data-limit-val]');
      const paint = () => range.style.setProperty('--p', ((range.value - range.min) / (range.max - range.min)) * 100 + '%');
      paint();
      range.addEventListener('input', () => { paint(); label.textContent = U.money(range.value * 100); });
      range.addEventListener('change', async () => {
        await Wallet.provider.updateCard({ userId: user.id, patch: { limits: { monthly: range.value * 100 } } });
        Wallet.ui.toast('Plafond mis à jour', { body: U.money(range.value * 100) + ' / mois (démo)' });
      });
      root.querySelectorAll('[data-limit]').forEach((inp) => inp.addEventListener('change', async () => {
        const k = inp.dataset.limit;
        await Wallet.provider.updateCard({ userId: user.id, patch: { limits: { [k]: inp.checked } } });
        Wallet.ui.toast('Option mise à jour', { body: inp.closest('.setting').querySelector('.s-title').textContent + (inp.checked ? ' activé' : ' désactivé') });
      }));
      if (ctx.firstRender) Wallet.ui.countUp(root);
      return () => untilt();
    },
  };
})(window);
