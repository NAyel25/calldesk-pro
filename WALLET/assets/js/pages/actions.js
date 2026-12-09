/**
 * Actions transverses déclenchées depuis plusieurs écrans :
 * approvisionner, retirer, simuler une réception. Toutes passent par
 * Wallet.provider (jamais d'écriture directe dans le store).
 */
(function (W) {
  'use strict';
  const Wallet = (W.Wallet = W.Wallet || {});
  const U = Wallet.utils;
  const I = Wallet.icon;

  /** Modale de saisie d'un montant avec exécution asynchrone. */
  function amountModal(o) {
    const presets = o.presets || [];
    const body = '<div class="field"><label for="am-in">Montant</label>' +
      '<div class="input-icon"><span style="position:absolute;left:15px;top:50%;transform:translateY(-50%);color:var(--text-3);font-weight:600">€</span>' +
      '<input id="am-in" class="input num" inputmode="decimal" autocomplete="off" placeholder="0,00" style="padding-left:34px;font-size:18px;font-weight:600"></div>' +
      '<div class="chips" style="margin-top:4px">' + presets.map((p) => '<button type="button" class="chip" data-p="' + p + '">' + U.esc(U.money(p * 100).replace(/,00/, '')) + '</button>').join('') + '</div>' +
      '<div class="field-error" data-err></div></div>' +
      (o.notice ? '<div class="notice" style="margin-top:6px">' + I('info') + '<div>' + o.notice + '</div></div>' : '') +
      '<div class="modal-actions"><button class="btn" data-close>Annuler</button><button class="btn btn-accent" data-ok>' + U.esc(o.confirmLabel) + '</button></div>';
    return Wallet.ui.modal({
      title: o.title,
      body,
      onMount(el, close) {
        const input = el.querySelector('#am-in');
        const err = el.querySelector('[data-err]');
        const ok = el.querySelector('[data-ok]');
        el.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
          input.value = b.dataset.p;
          el.querySelectorAll('[data-p]').forEach((x) => x.classList.toggle('active', x === b));
          err.textContent = '';
          input.classList.remove('invalid');
        }));
        const submit = async () => {
          const cents = U.parseAmount(input.value);
          if (cents == null || cents <= 0) {
            err.textContent = 'Saisissez un montant valide.';
            input.classList.add('invalid');
            return;
          }
          ok.disabled = true;
          ok.innerHTML = '<span class="spinner sm"></span> Traitement…';
          try {
            const res = await o.run(cents);
            close(res || true);
          } catch (e) {
            err.textContent = e.message;
            input.classList.add('invalid');
            ok.disabled = false;
            ok.textContent = o.confirmLabel;
          }
        };
        ok.addEventListener('click', submit);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
        input.addEventListener('input', () => { err.textContent = ''; input.classList.remove('invalid'); });
      },
    });
  }

  const actions = {
    async deposit() {
      const u = Wallet.store.currentUser();
      const res = await amountModal({
        title: 'Approvisionner (démo)',
        presets: [50, 100, 250, 500],
        confirmLabel: 'Ajouter les fonds fictifs',
        notice: 'Simulation : aucun moyen de paiement n\'est débité. Les fonds ajoutés sont fictifs (1 € à 5 000 €).',
        run: (amount) => Wallet.provider.createDeposit({ userId: u.id, amount }),
      });
      if (res) Wallet.ui.toast('Dépôt fictif crédité', { body: U.money(res.amount, { sign: true }) + ' · réf. ' + res.reference });
    },

    async withdraw() {
      const u = Wallet.store.currentUser();
      let pending = null;
      const res = await amountModal({
        title: 'Retirer (démo)',
        presets: [20, 50, 100, 200],
        confirmLabel: 'Continuer',
        notice: 'Simulation de retrait : aucun argent réel ne sera versé (10 € à 1 000 €).',
        run: async (amount) => {
          if (amount > Wallet.store.balanceOf(u.id)) throw new Wallet.ProviderError('insufficient_funds', 'Solde fictif insuffisant.');
          pending = amount;
          return { amount };
        },
      });
      if (!res || !pending) return;
      const pin = await Wallet.ui.pinPrompt({ title: 'Confirmer le retrait', message: 'Retrait fictif de ' + U.money(pending), verify: (p) => Wallet.provider.verifyPin({ userId: u.id, pin: p }) });
      if (!pin) return;
      Wallet.ui.toast('Retrait en cours…', { tone: 'accent', icon: 'clock', duration: 1500 });
      try {
        const op = await Wallet.provider.createWithdrawal({ userId: u.id, amount: pending, pin });
        Wallet.ui.toast('Retrait fictif effectué', { body: U.money(op.amount) + ' · réf. ' + op.reference });
      } catch (e) {
        Wallet.ui.toast('Retrait refusé', { tone: 'neg', body: e.message });
      }
    },

    async simulateIncoming(amount) {
      const u = Wallet.store.currentUser();
      Wallet.ui.toast('Simulation d\'un paiement entrant…', { tone: 'accent', icon: 'clock', duration: 1400 });
      try {
        await Wallet.provider.simulateIncoming({ userId: u.id, amount: amount || null });
      } catch (e) {
        Wallet.ui.toast('Simulation impossible', { tone: 'neg', body: e.message });
      }
    },
  };

  Wallet.actions = actions;
  Wallet.amountModal = amountModal;
  Wallet.pages = Wallet.pages || {};
})(window);
