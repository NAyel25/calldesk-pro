/**
 * Envoyer de l'argent : destinataire → montant → récapitulatif →
 * confirmation PIN → traitement → succès. Virements 100 % fictifs.
 */
(function (W) {
  'use strict';
  const Wallet = W.Wallet;
  const U = Wallet.utils;
  const I = Wallet.icon;
  const cfg = Wallet.config;

  const s = { step: 1, beneficiary: null, amountText: '', note: '', q: '', result: null, error: '' };

  const STEPS = ['Destinataire', 'Montant', 'Confirmation'];

  function stepper() {
    const cur = s.step > 3 ? 4 : s.step;
    return '<div class="stepper">' + STEPS.map((l, i) => '<div class="st ' + (i + 1 < cur ? 'done' : i + 1 === cur ? 'current' : '') + '"><i></i>' + (i + 1) + '. ' + l + '</div>').join('') + '</div>';
  }

  function recipientStep(ctx) {
    const all = ctx.store.beneficiariesOf(ctx.user.id);
    const q = s.q.trim().toLowerCase();
    const list = q ? all.filter((b) => (b.name + ' ' + (b.handle || '') + ' ' + b.iban).toLowerCase().includes(q)) : all;
    const recentIds = [];
    ctx.store.transactionsOf(ctx.user.id).forEach((t) => {
      if (t.type === 'transfer_out' && t.beneficiaryId && !recentIds.includes(t.beneficiaryId)) recentIds.push(t.beneficiaryId);
    });
    const recents = recentIds.map((id) => all.find((b) => b.id === id)).filter(Boolean).concat(all.filter((b) => b.userId)).filter((b, i, arr) => arr.indexOf(b) === i).slice(0, 6);
    return '<h3 style="margin:0 0 14px">À qui envoyez-vous de l\'argent ?</h3>' +
      '<label class="input-icon" style="display:block;margin-bottom:14px">' + I('search') + '<span class="sr-only">Rechercher</span><input class="input" data-q placeholder="Nom, @identifiant ou IBAN" value="' + U.esc(s.q) + '" autocomplete="off"></label>' +
      (!q && recents.length ? '<div class="label" style="margin-bottom:8px">Récents</div><div class="recents">' + recents.map((b) => '<button data-pick="' + U.esc(b.id) + '">' + U.avatar(b.name) + '<span>' + U.esc(b.name.split(' ')[0]) + '</span></button>').join('') + '</div>' : '') +
      '<div class="row" style="justify-content:space-between;margin:6px 0 8px"><span class="label">Bénéficiaires (' + list.length + ')</span><button class="btn btn-sm btn-ghost" data-new>' + I('plus') + 'Nouveau</button></div>' +
      '<div class="recipients">' + (list.length ? list.map((b) => '<button class="recipient' + (s.beneficiary && s.beneficiary.id === b.id ? ' selected' : '') + '" data-pick="' + U.esc(b.id) + '">' + U.avatar(b.name) +
        '<span class="meta"><span class="n" style="display:block">' + U.esc(b.name) + '</span><span class="s" style="display:block">' + U.esc(b.kind === 'vela' ? b.handle + ' · compte Vela (démo)' : b.iban) + '</span></span>' +
        (b.kind === 'vela' ? '<span class="badge accent">Instantané</span>' : '<span class="badge">IBAN</span>') + '</button>').join('') : '<div class="empty">Aucun bénéficiaire trouvé.<br><button class="btn btn-sm" data-new style="margin-top:12px">' + I('plus') + 'Ajouter « ' + U.esc(s.q) + ' »</button></div>') + '</div>';
  }

  function amountStep(ctx) {
    const bal = ctx.store.balanceOf(ctx.user.id);
    const b = s.beneficiary;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'];
    return '<div class="row" style="gap:12px"><button class="icon-btn" data-back aria-label="Retour">' + I('arrowLeft') + '</button>' + U.avatar(b.name, 'sm') + '<div><div style="font-weight:600">' + U.esc(b.name) + '</div><div class="faint tiny">' + U.esc(b.handle || b.iban) + '</div></div></div>' +
      '<div class="amount-input-wrap"><label class="sr-only" for="amt">Montant en euros</label><input id="amt" class="amount-input" inputmode="decimal" autocomplete="off" placeholder="0" value="' + U.esc(s.amountText) + '" data-amount><div class="amount-currency">EUR · montant fictif</div></div>' +
      '<div class="amount-avail">Disponible : ' + Wallet.ui.secret(bal) + ' · plafond ' + U.esc(U.money(cfg.limits.perTransfer)) + ' / virement</div>' +
      '<div class="chips" style="justify-content:center;margin-bottom:16px">' + [10, 20, 50, 100, 250].map((v) => '<button class="chip" data-preset="' + v + '">' + v + ' €</button>').join('') + '</div>' +
      '<div class="keypad hide-desktop">' + keys.map((k) => '<button type="button" data-key="' + k + '" aria-label="' + (k === 'del' ? 'Effacer' : k) + '">' + (k === 'del' ? I('delete') : k) + '</button>').join('') + '</div>' +
      '<div class="field" style="margin-bottom:12px"><label for="note">Message (facultatif)</label><input id="note" class="input" maxlength="60" placeholder="Ex. : Remboursement dîner" value="' + U.esc(s.note) + '" data-note></div>' +
      '<div class="field-error" data-err style="text-align:center;margin-bottom:8px">' + U.esc(s.error) + '</div>' +
      '<button class="btn btn-accent btn-lg btn-block" data-next>Continuer</button>';
  }

  function reviewStep(ctx) {
    const amount = U.parseAmount(s.amountText);
    const bal = ctx.store.balanceOf(ctx.user.id);
    const b = s.beneficiary;
    return '<div class="row" style="gap:12px;margin-bottom:6px"><button class="icon-btn" data-back aria-label="Retour">' + I('arrowLeft') + '</button><h3 style="margin:0">Vérifiez votre virement</h3></div>' +
      '<div class="review">' + U.avatar(b.name, 'lg') + '<div class="muted small">Vous envoyez à ' + U.esc(b.name) + '</div><div class="big num">' + U.esc(U.money(amount)) + '</div>' + (s.note ? '<div class="faint small">« ' + U.esc(s.note) + ' »</div>' : '') + '</div>' +
      '<div class="detail-list" style="margin:18px 0">' +
        '<div class="detail-item"><span class="k">Bénéficiaire</span><span class="v">' + U.esc(b.name) + '</span></div>' +
        '<div class="detail-item"><span class="k">' + (b.kind === 'vela' ? 'Identifiant' : 'IBAN (fictif)') + '</span><span class="v mono">' + U.esc(b.handle || b.iban) + '</span></div>' +
        '<div class="detail-item"><span class="k">Délai</span><span class="v">' + (b.kind === 'vela' ? 'Instantané (simulé)' : 'Immédiat (simulé)') + '</span></div>' +
        '<div class="detail-item"><span class="k">Frais</span><span class="v num">0,00 €</span></div>' +
        '<div class="detail-item"><span class="k">Solde après opération</span><span class="v num">' + Wallet.ui.secret(bal - amount) + '</span></div>' +
      '</div>' +
      '<div class="notice" style="margin-bottom:16px">' + I('alert') + '<div><b>Virement fictif.</b> Aucun fonds réel ne sera transféré. Cette opération ne modifie que les données de démonstration.</div></div>' +
      '<button class="btn btn-accent btn-lg btn-block" data-confirm>' + I('lock') + 'Confirmer et envoyer</button>';
  }

  function processingStep() {
    return '<div class="processing"><div class="spinner"></div><h3 style="margin:0 0 6px">Traitement du virement fictif…</h3><div class="faint small">Vérification du solde de démonstration et des plafonds</div></div>';
  }

  function successStep() {
    const r = s.result;
    return '<div class="success"><div class="success-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>' +
      '<h3 style="margin:0 0 6px;font-size:22px">Virement envoyé</h3><div class="muted">' + U.esc(U.money(-r.amount)) + ' à ' + U.esc(r.counterparty) + '</div>' +
      '<div class="handle" style="margin:16px auto 6px">' + U.esc(r.reference) + '<button class="copy-btn" data-copy="' + U.esc(r.reference) + '" aria-label="Copier la référence">' + I('copy') + '</button></div>' +
      '<div class="faint tiny" style="margin-bottom:22px">Référence de l\'opération fictive</div>' +
      '<div class="row" style="gap:10px"><button class="btn" style="flex:1" data-detail="' + U.esc(r.id) + '">Voir le détail</button><button class="btn btn-primary" style="flex:1" data-again>Nouveau virement</button></div></div>';
  }

  function historyCard(ctx) {
    const sent = ctx.store.transactionsOf(ctx.user.id).filter((t) => t.type === 'transfer_out');
    const today = ctx.store.outgoingToday(ctx.user.id);
    return '<div class="card"><div class="card-head"><h2>Historique des envois</h2><a class="link" href="#/transactions?type=transfer_out">Tout voir ' + I('chevronRight') + '</a></div>' +
      Wallet.ui.txList(sent.slice(0, 8), { flat: true, showDate: true }) + '</div>' +
      '<div class="card"><div class="card-head"><h2>Plafonds de démonstration</h2></div>' +
      '<div class="row small" style="justify-content:space-between;margin-bottom:8px"><span class="muted">Envoyé aujourd\'hui</span><span class="num">' + U.esc(U.money(today)) + ' / ' + U.esc(U.money(cfg.limits.dailyOut)) + '</span></div>' +
      '<div class="progress"><i style="width:' + Math.min(100, (today / cfg.limits.dailyOut) * 100).toFixed(1) + '%"></i></div>' +
      '<div class="faint tiny" style="margin-top:10px">Maximum ' + U.esc(U.money(cfg.limits.perTransfer)) + ' par virement.</div></div>';
  }

  function validateAmount(ctx) {
    const amount = U.parseAmount(s.amountText);
    if (amount == null || amount <= 0) return 'Saisissez un montant.';
    if (amount < cfg.limits.minTransfer) return 'Montant minimum : ' + U.money(cfg.limits.minTransfer) + '.';
    if (amount > cfg.limits.perTransfer) return 'Plafond par virement : ' + U.money(cfg.limits.perTransfer) + '.';
    if (amount > ctx.store.balanceOf(ctx.user.id)) return 'Solde fictif insuffisant.';
    if (ctx.store.outgoingToday(ctx.user.id) + amount > cfg.limits.dailyOut) return 'Plafond journalier atteint.';
    return '';
  }

  async function newBeneficiary(ctx, prefill) {
    const b = await Wallet.ui.modal({
      title: 'Nouveau bénéficiaire',
      body: '<div class="stack" style="gap:14px"><div class="field"><label for="bn">Nom complet</label><input id="bn" class="input" maxlength="60" value="' + U.esc(prefill || '') + '" placeholder="Ex. : Marie Dupont"></div>' +
        '<div class="field"><label for="bi">IBAN (fictif)</label><input id="bi" class="input" style="font-family:var(--mono)" placeholder="FR00 DEMO 1234 5678 9012 34" value="FR00 DEMO "></div>' +
        '<div class="field-error" data-err></div>' +
        '<div class="notice">' + I('info') + '<div>Aucune vérification bancaire réelle n\'est effectuée : le bénéficiaire n\'existe que dans la démo.</div></div></div>' +
        '<div class="modal-actions"><button class="btn" data-close>Annuler</button><button class="btn btn-primary" data-ok>Enregistrer</button></div>',
      onMount(el, close) {
        el.querySelector('[data-ok]').addEventListener('click', async () => {
          try {
            close(await Wallet.provider.addBeneficiary({ userId: ctx.user.id, name: el.querySelector('#bn').value, iban: el.querySelector('#bi').value }));
          } catch (e) { el.querySelector('[data-err]').textContent = e.message; }
        });
      },
    });
    if (b) {
      s.beneficiary = b; s.step = 2; s.q = '';
      Wallet.ui.toast('Bénéficiaire ajouté', { body: b.name });
      ctx.rerender();
    }
  }

  Wallet.pages.send = {
    title: 'Envoyer de l\'argent',
    subtitle: () => 'Virements instantanés entre comptes de démonstration',
    onEnter(ctx) {
      Object.assign(s, { step: 1, beneficiary: null, amountText: '', note: '', q: '', result: null, error: '' });
      if (ctx.query.to) {
        const b = ctx.store.beneficiariesOf(ctx.user.id).find((x) => x.id === ctx.query.to);
        if (b) { s.beneficiary = b; s.step = 2; }
      }
    },
    render(ctx) {
      const body = s.step === 1 ? recipientStep(ctx) : s.step === 2 ? amountStep(ctx) : s.step === 3 ? reviewStep(ctx) : s.step === 4 ? processingStep() : successStep();
      return '<div class="grid send-layout">' +
        '<div class="card" style="padding:24px">' + stepper() + '<div class="send-body" style="animation:viewIn .45s var(--ease) both">' + body + '</div></div>' +
        '<div class="stack">' + historyCard(ctx) + '</div></div>';
    },
    mount(root, ctx) {
      Wallet.ui.bindCopy(root);
      const on = (sel, fn) => root.querySelectorAll(sel).forEach((b) => b.addEventListener('click', fn));
      on('[data-back]', () => { s.step = Math.max(1, s.step - 1); s.error = ''; ctx.rerender(); });

      if (s.step === 1) {
        const q = root.querySelector('[data-q]');
        q.addEventListener('input', U.debounce(() => { s.q = q.value; ctx.rerender({ keepFocus: true }); }, 150));
        on('[data-pick]', (e) => {
          s.beneficiary = ctx.store.beneficiariesOf(ctx.user.id).find((b) => b.id === e.currentTarget.dataset.pick);
          s.step = 2; s.error = '';
          ctx.rerender();
        });
        on('[data-new]', () => newBeneficiary(ctx, s.q && !/\d/.test(s.q) ? s.q : ''));
      }

      if (s.step === 2) {
        const input = root.querySelector('[data-amount]');
        const err = root.querySelector('[data-err]');
        const sync = () => {
          let v = input.value.replace(/[^\d,.]/g, '').replace('.', ',');
          const parts = v.split(',');
          if (parts.length > 2) v = parts[0] + ',' + parts.slice(1).join('');
          if (parts[1] && parts[1].length > 2) v = parts[0] + ',' + parts[1].slice(0, 2);
          if (v.replace(',', '').length > 9) v = v.slice(0, -1);
          input.value = v;
          s.amountText = v;
          err.textContent = '';
        };
        input.addEventListener('input', sync);
        if (W.matchMedia('(min-width: 981px)').matches) setTimeout(() => input.focus(), 50);
        root.querySelector('[data-note]').addEventListener('input', (e) => { s.note = e.target.value; });
        on('[data-preset]', (e) => { input.value = e.currentTarget.dataset.preset; sync(); });
        on('[data-key]', (e) => {
          const k = e.currentTarget.dataset.key;
          input.value = k === 'del' ? input.value.slice(0, -1) : input.value + k;
          sync();
        });
        const next = () => {
          const msg = validateAmount(ctx);
          if (msg) { err.textContent = msg; input.closest('.amount-input-wrap').animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 250 }); return; }
          s.step = 3; ctx.rerender();
        };
        on('[data-next]', next);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') next(); });
      }

      if (s.step === 3) {
        on('[data-confirm]', async () => {
          const amount = U.parseAmount(s.amountText);
          const pin = await Wallet.ui.pinPrompt({ title: 'Confirmer le virement', message: 'Virement fictif de ' + U.money(amount) + ' à ' + s.beneficiary.name, verify: (p) => Wallet.provider.verifyPin({ userId: ctx.user.id, pin: p }) });
          if (!pin) return;
          s.step = 4; ctx.rerender();
          try {
            s.result = await Wallet.provider.createTransfer({ userId: ctx.user.id, beneficiary: s.beneficiary, amount, note: s.note.trim(), pin });
            s.step = 5;
          } catch (e) {
            s.step = 2; s.error = e.message;
            Wallet.ui.toast('Virement refusé', { tone: 'neg', body: e.message });
          }
          if (location.hash.startsWith('#/send')) ctx.rerender();
        });
      }

      if (s.step === 5) {
        on('[data-again]', () => { Object.assign(s, { step: 1, beneficiary: null, amountText: '', note: '', q: '', result: null, error: '' }); ctx.rerender(); });
        on('[data-detail]', (e) => Wallet.ui.txDetail(e.currentTarget.dataset.detail));
      }
    },
  };
})(window);
