/** Écran de connexion à la démonstration (aucun identifiant réel). */
(function (W) {
  'use strict';
  const Wallet = W.Wallet;
  const U = Wallet.utils;
  const I = Wallet.icon;

  let selected = 'usr_camille';

  Wallet.pages.login = {
    render() {
      const st = Wallet.store;
      const main = st.user('usr_camille');
      const admin = st.user('usr_admin');
      const others = st.users().filter((u) => u.id !== 'usr_camille' && u.id !== 'usr_admin');
      const choice = (u, sub) => '<button class="account-choice' + (selected === u.id ? ' selected' : '') + '" data-pick="' + U.esc(u.id) + '">' + U.avatar(u) +
        '<span class="meta"><span class="n" style="display:block">' + U.esc(U.fullName(u)) + '</span><span class="s" style="display:block">' + sub + '</span></span>' +
        (u.role === 'admin' ? '<span class="badge admin-tag">Admin</span>' : '<span class="badge">Client</span>') + '</button>';
      return '<div class="login">' +
        '<div class="login-art">' +
          '<div class="brand"><span class="brand-mark">' + I('logo') + '</span><span class="brand-name">Vela</span></div>' +
          '<div><div class="login-cards">' + (main ? Wallet.card3d.render(main) : '') + (admin ? Wallet.card3d.render(Object.assign({}, admin, { card: Object.assign({}, admin.card, { finish: 'aurora' }) })) : '') + '</div>' +
          '<h1>L\'argent, <span class="grad-text">simplement</span>.</h1>' +
          '<p>Démonstration d\'un portefeuille numérique : carte virtuelle, virements instantanés, QR code. Toutes les données sont <b style="color:var(--warn)">fictives</b>.</p></div>' +
          '<div class="faint tiny">Vela est un projet de démonstration. Ce n\'est pas un établissement de paiement et aucun fonds réel n\'est détenu.</div>' +
        '</div>' +
        '<div class="login-form"><div class="login-box">' +
          '<h2>Accéder à la démo</h2><p class="muted small" style="margin:0 0 22px">Choisissez un profil de démonstration. Aucun mot de passe ni donnée personnelle ne vous sera demandé.</p>' +
          (main ? choice(main, 'Utilisateur · solde fictif ' + U.esc(U.money(st.balanceOf(main.id)))) : '') +
          (admin ? choice(admin, 'Administrateur · console de gestion') : '') +
          '<div class="field" style="margin:14px 0 18px"><label for="other">Ou un autre compte de démo</label><select id="other" class="select" data-other><option value="">— Choisir —</option>' +
            others.map((u) => '<option value="' + U.esc(u.id) + '"' + (selected === u.id ? ' selected' : '') + '>' + U.esc(U.fullName(u)) + (u.status !== 'active' ? ' (suspendu)' : '') + '</option>').join('') + '</select></div>' +
          '<button class="btn btn-accent btn-lg btn-block" data-enter>Entrer dans la démo ' + I('chevronRight') + '</button>' +
          '<div class="field-error" data-err style="text-align:center;margin-top:10px"></div>' +
          '<div class="notice" style="margin-top:8px">' + I('info') + '<div>Les données sont enregistrées uniquement dans ce navigateur. Code PIN de démonstration : <b>' + U.esc(Wallet.config.demoPin) + '</b>.</div></div>' +
        '</div></div></div>';
    },
    mount(root, ctx) {
      root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
        selected = b.dataset.pick;
        root.querySelectorAll('[data-pick]').forEach((x) => x.classList.toggle('selected', x === b));
        root.querySelector('[data-other]').value = '';
      }));
      root.querySelector('[data-other]').addEventListener('change', (e) => {
        if (!e.target.value) return;
        selected = e.target.value;
        root.querySelectorAll('[data-pick]').forEach((x) => x.classList.remove('selected'));
      });
      const enter = root.querySelector('[data-enter]');
      enter.addEventListener('click', async () => {
        enter.disabled = true;
        enter.innerHTML = '<span class="spinner sm"></span> Connexion sécurisée (démo)…';
        try {
          const u = await Wallet.provider.signIn({ userId: selected });
          ctx.navigate(u.role === 'admin' ? '#/admin' : '#/dashboard');
        } catch (e) {
          root.querySelector('[data-err]').textContent = e.message;
          enter.disabled = false;
          enter.innerHTML = 'Entrer dans la démo ' + I('chevronRight');
        }
      });
      root.querySelectorAll('.login-cards .card3d').forEach((c) => Wallet.card3d.attachTilt(c, { max: 10 }));
    },
  };
})(window);
