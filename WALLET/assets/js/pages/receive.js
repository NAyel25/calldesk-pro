/** Recevoir de l'argent : QR code de démonstration et coordonnées fictives. */
(function (W) {
  'use strict';
  const Wallet = W.Wallet;
  const U = Wallet.utils;
  const I = Wallet.icon;

  const s = { amountText: '', note: '', request: null };

  function copyRow(k, v, label) {
    return '<div class="detail-item"><span class="k">' + k + '</span><span class="v mono">' + U.esc(v) + ' <button class="copy-btn" data-copy="' + U.esc(v) + '" data-copy-label="' + U.esc(label) + '" aria-label="Copier ' + U.esc(label) + '">' + I('copy') + '</button></span></div>';
  }

  Wallet.pages.receive = {
    title: 'Recevoir de l\'argent',
    live: true,
    subtitle: () => 'Partagez votre QR code ou vos coordonnées fictives',
    onEnter() { s.amountText = ''; s.note = ''; s.request = null; },
    render(ctx) {
      const u = ctx.user;
      const incoming = ctx.store.transactionsOf(u.id).filter((t) => t.type === 'transfer_in' || t.type === 'deposit').slice(0, 6);
      const all = 'Titulaire : ' + U.fullName(u) + '\nIBAN : ' + u.iban + '\nBIC : ' + u.bic + '\nIdentifiant : ' + u.handle + '\n(Coordonnées FICTIVES — démo Vela)';
      return '<div class="grid grid-2" style="align-items:start">' +
        '<div class="card qr-card" style="padding:28px 24px">' +
          '<div><h2 style="margin:0 0 4px;font-size:18px">Mon QR code de paiement</h2><div class="faint small">Scannable, mais ne déclenche aucun paiement réel</div></div>' +
          '<div class="qr-frame" data-qr></div>' +
          '<div style="margin-top:6px">' + U.avatar(u, 'sm') + ' <b style="vertical-align:middle;margin-left:6px">' + U.esc(U.fullName(u)) + '</b></div>' +
          '<span class="handle">' + U.esc(u.handle) + '<button class="copy-btn" data-copy="' + U.esc(u.handle) + '" data-copy-label="Identifiant" aria-label="Copier l\'identifiant">' + I('copy') + '</button></span>' +
          '<div class="grid" style="grid-template-columns:1fr 1fr;width:100%;gap:10px;text-align:left">' +
            '<div class="field"><label for="ra">Montant demandé</label><input id="ra" class="input num" inputmode="decimal" placeholder="Libre" value="' + U.esc(s.amountText) + '" data-amount></div>' +
            '<div class="field"><label for="rn">Motif</label><input id="rn" class="input" maxlength="40" placeholder="Facultatif" value="' + U.esc(s.note) + '" data-note></div>' +
          '</div>' +
          '<div class="row" style="width:100%;gap:10px">' +
            '<button class="btn" style="flex:1" data-share>' + I('share') + 'Partager le lien</button>' +
            '<button class="btn" style="flex:1" data-dl>' + I('download') + 'Télécharger</button>' +
          '</div>' +
          '<button class="btn btn-accent btn-block" data-sim>' + I('sparkle') + 'Simuler un paiement reçu</button>' +
        '</div>' +
        '<div class="stack">' +
          '<div class="card"><div class="card-head"><h2>Coordonnées du compte</h2><span class="badge demo">FICTIVES</span></div><div class="detail-list">' +
            '<div class="detail-item"><span class="k">Titulaire</span><span class="v">' + U.esc(U.fullName(u)) + '</span></div>' +
            copyRow('IBAN', u.iban, 'IBAN') + copyRow('BIC', u.bic, 'BIC') + copyRow('Identifiant Vela', u.handle, 'Identifiant') +
            '<div class="detail-item"><span class="k">Établissement</span><span class="v">Vela Démo (fictif)</span></div>' +
          '</div><button class="btn btn-block" style="margin-top:14px" data-copy="' + U.esc(all) + '" data-copy-label="Toutes les coordonnées">' + I('copy') + 'Copier toutes les coordonnées</button>' +
          '<div class="notice" style="margin-top:14px">' + I('alert') + '<div>IBAN volontairement invalide (clé « 00 ») : il ne peut pas recevoir de virement réel. Ne communiquez pas ces coordonnées comme de vraies informations bancaires.</div></div></div>' +
          '<div class="card"><div class="card-head"><h2>Derniers encaissements</h2><a class="link" href="#/transactions?type=transfer_in">Tout voir ' + I('chevronRight') + '</a></div>' + Wallet.ui.txList(incoming, { flat: true, showDate: true }) + '</div>' +
        '</div></div>';
    },
    mount(root, ctx) {
      Wallet.ui.bindCopy(root);
      const qrEl = root.querySelector('[data-qr]');
      const amountIn = root.querySelector('[data-amount]');
      const noteIn = root.querySelector('[data-note]');
      const draw = async () => {
        const amt = U.parseAmount(s.amountText);
        s.request = await Wallet.provider.createPaymentRequest({ userId: ctx.user.id, amount: amt && amt > 0 ? amt : null, note: s.note });
        qrEl.innerHTML = Wallet.qr.toSvg(s.request.payload) + '<span class="qr-logo">' + I('logo') + '</span><span class="qr-demo">DÉMO · FICTIF</span>';
      };
      draw();
      const update = U.debounce(draw, 200);
      amountIn.addEventListener('input', () => {
        s.amountText = amountIn.value;
        amountIn.classList.toggle('invalid', !!s.amountText && U.parseAmount(s.amountText) == null);
        update();
      });
      noteIn.addEventListener('input', () => { s.note = noteIn.value; update(); });
      root.querySelector('[data-share]').addEventListener('click', async () => {
        const text = 'Demande de paiement FICTIVE (démo Vela) : ' + s.request.payload;
        if (navigator.share) {
          try { await navigator.share({ title: 'Vela — démo', text }); return; } catch (e) { if (e.name === 'AbortError') return; }
        }
        const ok = await U.copy(s.request.payload);
        Wallet.ui.toast(ok ? 'Lien de démonstration copié' : 'Copie impossible', { tone: ok ? 'pos' : 'neg', icon: 'copy' });
      });
      root.querySelector('[data-dl]').addEventListener('click', () => {
        const svg = Wallet.qr.toSvg(s.request.payload, { border: 4 }).replace('<path', '<rect width="100%" height="100%" fill="#fff"/><path');
        U.download('vela-qr-demo.svg', svg, 'image/svg+xml');
        Wallet.ui.toast('QR code téléchargé', { icon: 'download' });
      });
      root.querySelector('[data-sim]').addEventListener('click', () => {
        const amt = U.parseAmount(s.amountText);
        Wallet.actions.simulateIncoming(amt && amt > 0 ? Math.min(amt, 5000_00) : null);
      });
    },
  };
})(window);
