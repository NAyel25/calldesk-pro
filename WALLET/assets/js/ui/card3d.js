/**
 * Carte bancaire virtuelle 3D : rendu (recto / verso), inclinaison au
 * pointeur, reflet dynamique, retournement. Données FICTIVES.
 */
(function (W) {
  'use strict';
  const Wallet = (W.Wallet = W.Wallet || {});
  const U = Wallet.utils;
  const I = Wallet.icon;

  const CHIP = '<svg class="chip-svg" viewBox="0 0 50 38" aria-hidden="true"><defs><linearGradient id="chipG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dea0"/><stop offset=".5" stop-color="#c9a85a"/><stop offset="1" stop-color="#e9d08e"/></linearGradient></defs><rect x=".5" y=".5" width="49" height="37" rx="7" fill="url(#chipG)" stroke="rgba(0,0,0,.25)"/><path d="M17 .5v37M33 .5v37M.5 13h16.5M33 13h16.5M.5 25h16.5M33 25h16.5M17 19h16" stroke="rgba(80,60,20,.45)" fill="none"/></svg>';

  /**
   * user : utilisateur ; opts : { reveal: bool, flipped: bool, id }
   */
  function render(user, opts) {
    const o = opts || {};
    const card = user.card;
    const num = o.reveal ? U.groupCard(card.number) : '•••• •••• •••• ' + card.number.slice(-4);
    return '<div class="card3d finish-' + U.esc(card.finish) + (card.frozen ? ' frozen' : '') + (o.flipped ? ' flipped' : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + ' role="img" aria-label="Carte virtuelle de démonstration se terminant par ' + card.number.slice(-4) + '">' +
      '<div class="card-face card-front">' +
        '<div class="cf-top"><div class="cf-brand">' + I('logo') + 'Vela</div><span class="cf-demo">DÉMO · FICTIVE</span></div>' +
        '<div class="cf-mid">' + CHIP + '<span class="contactless">' + I('contactless') + '</span></div>' +
        '<div class="cf-number num">' + U.esc(num) + '</div>' +
        '<div class="cf-bottom"><div><div class="k">Titulaire</div><div class="v">' + U.esc(card.holder) + '</div></div>' +
        '<div><div class="k">Expire</div><div class="v num">' + (o.reveal ? U.esc(card.expiry) : '••/••') + '</div></div>' +
        '<div class="cf-network"><span class="rings"><i></i><i></i></span>VIRTUELLE</div></div>' +
      '</div>' +
      '<div class="card-face card-back">' +
        '<div class="cb-stripe"></div>' +
        '<div class="cb-sign"><div class="sig"></div><div class="cvv num">' + (o.reveal ? U.esc(card.cvv) : '•••') + '</div></div>' +
        '<div class="cb-legal">Carte virtuelle de démonstration — inutilisable pour tout paiement. Numéro, date et cryptogramme fictifs générés pour la démo Vela. Aucune valeur monétaire.</div>' +
      '</div>' +
      '<div class="card-frozen-tag"><span>' + I('snow') + 'CARTE GELÉE</span></div>' +
    '</div>';
  }

  /** Active l'inclinaison 3D + reflet au survol. Renvoie une fonction de nettoyage. */
  function attachTilt(el, opts) {
    if (!el) return () => {};
    const o = opts || {};
    const max = o.max || 12;
    let raf = 0;
    const onMove = (e) => {
      const p = e.touches ? e.touches[0] : e;
      const r = el.getBoundingClientRect();
      const px = (p.clientX - r.left) / r.width;
      const py = (p.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.classList.add('tilting');
        el.style.setProperty('--ry', ((px - 0.5) * max * 2).toFixed(2) + 'deg');
        el.style.setProperty('--rx', ((0.5 - py) * max * 1.6).toFixed(2) + 'deg');
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      });
    };
    const onLeave = () => {
      cancelAnimationFrame(raf);
      el.classList.remove('tilting');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
      el.style.setProperty('--mx', '50%');
      el.style.setProperty('--my', '30%');
    };
    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseleave', onLeave);
    el.addEventListener('touchmove', onMove, { passive: true });
    el.addEventListener('touchend', onLeave);
    return () => {
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseleave', onLeave);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onLeave);
    };
  }

  Wallet.card3d = { render, attachTilt };
})(window);
