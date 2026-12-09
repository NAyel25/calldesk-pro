/**
 * Application : coquille (barre latérale, en-tête, barre d'onglets mobile),
 * routeur par hash, notifications, raccourcis globaux.
 */
(function (W) {
  'use strict';
  const Wallet = W.Wallet;
  const U = Wallet.utils;
  const I = Wallet.icon;
  const store = Wallet.store;

  const NAV = [
    ['dashboard', 'Tableau de bord', 'home'],
    ['wallet', 'Portefeuille', 'card'],
    ['transactions', 'Transactions', 'list'],
    ['send', 'Envoyer', 'send'],
    ['receive', 'Recevoir', 'receive'],
    ['profile', 'Profil', 'user'],
  ];
  const ADMIN_NAV = [
    ['admin', 'Vue d\'ensemble', 'activity'],
    ['admin/users', 'Utilisateurs', 'users'],
    ['admin/transactions', 'Transactions', 'list'],
  ];
  const TABS = [['dashboard', 'Accueil', 'home'], ['wallet', 'Carte', 'card'], ['send', 'Envoyer', 'send'], ['transactions', 'Activité', 'list'], ['profile', 'Profil', 'user']];

  const app = {
    path: null,
    pending: false,
    cleanup: null,
    shellUserId: null,
    refreshQueued: false,
  };

  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    return { path: path || 'dashboard', query: Object.fromEntries(new URLSearchParams(qs || '')) };
  }

  function navigate(hash) {
    if (location.hash === hash) render({ nav: true });
    else location.hash = hash;
  }

  async function logout() {
    await Wallet.provider.signOut();
    navigate('#/login');
  }

  /* ------------------------------ Coquille ------------------------------ */
  function shellHtml(user) {
    const link = ([k, l, ic]) => '<a href="#/' + k + '" data-nav="' + k + '">' + I(ic) + '<span>' + l + '</span></a>';
    return '<div class="shell">' +
      '<aside class="sidebar" aria-label="Navigation principale">' +
        '<div class="brand"><span class="brand-mark">' + I('logo') + '</span><span class="brand-name">Vela</span><span class="brand-tag">DÉMO</span></div>' +
        '<nav class="nav"><div class="nav-label">Mon espace</div>' + NAV.map(link).join('') +
        (user.role === 'admin' ? '<div class="nav-label">Administration</div>' + ADMIN_NAV.map(link).join('') : '') + '</nav>' +
        '<div class="sidebar-foot">' +
          '<div class="notice" style="font-size:12px;padding:11px 12px">' + I('info') + '<div>Données 100 % fictives. Aucun argent réel.</div></div>' +
          '<div class="me-card" data-me></div>' +
        '</div>' +
      '</aside>' +
      '<div class="main">' +
        '<header class="topbar">' +
          '<a href="#/dashboard" class="brand-mark mobile-brand" aria-label="Accueil">' + I('logo') + '</a>' +
          '<div class="title"><h1 data-title></h1><div class="subtitle" data-subtitle></div></div>' +
          '<div class="actions">' +
            (user.role === 'admin' ? '<a class="icon-btn" href="#/admin" title="Administration" aria-label="Administration">' + I('shield') + '</a>' : '') +
            '<button class="icon-btn" data-toggle-balance aria-label="Afficher ou masquer les montants" title="Masquer / afficher les montants"></button>' +
            '<div style="position:relative"><button class="icon-btn" data-bell aria-label="Notifications" aria-haspopup="true">' + I('bell') + '</button><div data-pop></div></div>' +
            '<a href="#/profile" data-avatar aria-label="Profil"></a>' +
          '</div>' +
        '</header>' +
        '<main class="view" id="view" tabindex="-1"></main>' +
      '</div>' +
      '<nav class="tabbar" aria-label="Navigation mobile">' + TABS.map(([k, l, ic]) => k === 'send'
        ? '<a href="#/send" class="fab" data-nav="send" aria-label="Envoyer"><span class="f">' + I('send') + '</span></a>'
        : '<a href="#/' + k + '" data-nav="' + k + '">' + I(ic) + '<span>' + l + '</span></a>').join('') + '</nav>' +
    '</div>';
  }

  function updateChrome(user, page, ctx) {
    const root = document.getElementById('app');
    root.querySelectorAll('[data-nav]').forEach((a) => {
      const k = a.dataset.nav;
      a.classList.toggle('active', k === app.path);
      a.setAttribute('aria-current', k === app.path ? 'page' : 'false');
    });
    root.querySelector('[data-title]').textContent = page.title;
    root.querySelector('[data-subtitle]').textContent = page.subtitle ? page.subtitle(ctx) : '';
    document.title = page.title + ' · Vela (démo)';
    const hidden = Wallet.ui.isHidden();
    const eye = root.querySelector('.topbar [data-toggle-balance]');
    eye.innerHTML = I(hidden ? 'eyeOff' : 'eye');
    eye.setAttribute('aria-pressed', String(hidden));
    const unread = store.unreadCount(user.id);
    const bell = root.querySelector('[data-bell]');
    const pip = bell.querySelector('.pip');
    if (unread && !pip) bell.insertAdjacentHTML('beforeend', '<span class="pip"></span>');
    if (!unread && pip) pip.remove();
    root.querySelector('[data-avatar]').innerHTML = U.avatar(user);
    root.querySelector('[data-me]').innerHTML = U.avatar(user, 'sm') + '<div class="meta"><div class="name">' + U.esc(U.fullName(user)) + '</div><div class="sub">' + (user.role === 'admin' ? 'Administrateur' : 'Compte démo') + '</div></div>' +
      '<button class="icon-btn" data-logout style="width:34px;height:34px" aria-label="Se déconnecter" title="Se déconnecter">' + I('logout') + '</button>';
    root.querySelector('[data-me] [data-logout]').addEventListener('click', logout);
    document.body.classList.toggle('reduce-motion', !!user.settings.reduceMotion);
  }

  /* ---------------------------- Notifications ---------------------------- */
  function togglePopover(force) {
    const holder = document.querySelector('[data-pop]');
    if (!holder) return;
    const open = force != null ? force : !holder.firstChild;
    if (!open) { holder.innerHTML = ''; return; }
    const user = store.currentUser();
    const list = store.notificationsOf(user.id).slice(0, 15);
    const ic = { payment: ['card', 'ic-acc'], transfer: ['repeat', 'ic-pos'], security: ['shield', 'ic-warn'], info: ['info', 'ic-acc'] };
    holder.innerHTML = '<div class="popover" role="dialog" aria-label="Notifications"><div class="popover-head"><b>Notifications</b><span class="badge demo">DÉMO</span></div>' +
      (list.length ? list.map((n) => {
        const [i, c] = ic[n.type] || ic.info;
        return '<div class="notif' + (n.read ? '' : ' unread') + '"><span class="n-ic ' + c + '">' + I(i) + '</span><div><div class="n-title">' + U.esc(n.title) + '</div><div class="n-body">' + U.esc(n.body) + '</div><div class="n-date">' + U.esc(U.relTime(n.date)) + '</div></div></div>';
      }).join('') : '<div class="empty">Aucune notification.</div>') + '</div>';
    if (store.unreadCount(user.id)) Wallet.provider.markNotificationsRead({ userId: user.id });
  }

  /* -------------------------------- Rendu -------------------------------- */
  function render(opts) {
    const o = opts || {};
    const { path, query } = parseHash();
    const user = store.currentUser();
    const rootEl = document.getElementById('app');

    if (app.cleanup) { try { app.cleanup(); } catch (e) { console.error(e); } app.cleanup = null; }

    const ctx = {
      user, store, query, provider: Wallet.provider,
      firstRender: !!o.nav,
      navigate, logout,
      rerender: (r) => render(Object.assign({ nav: false }, r)),
    };

    // Connexion
    if (!user || user.status !== 'active' || path === 'login') {
      if (user && path === 'login') return navigate('#/dashboard');
      if (user && user.status !== 'active') { Wallet.provider.signOut(); Wallet.ui.toast('Compte suspendu', { tone: 'neg', body: 'Ce compte de démonstration a été suspendu.' }); }
      app.path = 'login';
      app.shellUserId = null;
      if (location.hash !== '#/login') history.replaceState(null, '', '#/login');
      rootEl.innerHTML = Wallet.pages.login.render(ctx);
      app.cleanup = Wallet.pages.login.mount(rootEl, ctx) || null;
      document.title = 'Connexion · Vela (démo)';
      return;
    }

    let page = Wallet.pages[path];
    if (!page || path === 'login') return navigate('#/dashboard');
    if (page.admin && user.role !== 'admin') {
      Wallet.ui.toast('Accès réservé', { tone: 'neg', body: 'Cette section est réservée aux administrateurs.' });
      return navigate('#/dashboard');
    }

    if (app.shellUserId !== user.id || !document.getElementById('view')) {
      rootEl.innerHTML = shellHtml(user);
      app.shellUserId = user.id;
      o.nav = true;
      ctx.firstRender = true;
    }
    const navChanged = app.path !== path || o.nav;
    app.pending = false;
    app.path = path;
    if (navChanged && page.onEnter) page.onEnter(ctx);
    ctx.firstRender = navChanged;

    updateChrome(user, page, ctx);

    const view = document.getElementById('view');
    // Conserve le focus/curseur d'un champ de recherche lors d'un re-rendu.
    let focusSel = null, caret = null;
    if (o.keepFocus && view.contains(document.activeElement)) {
      const a = document.activeElement;
      const attr = Array.from(a.attributes).find((x) => x.name.startsWith('data-'));
      if (attr) { focusSel = '[' + attr.name + ']'; caret = a.selectionStart; }
    }
    const scrollY = W.scrollY;
    view.innerHTML = page.render(ctx);
    view.classList.remove('enter');
    if (navChanged) { void view.offsetWidth; view.classList.add('enter'); W.scrollTo(0, 0); }
    else W.scrollTo(0, scrollY);
    app.cleanup = page.mount(view, ctx) || null;
    if (focusSel) {
      const el = view.querySelector(focusSel);
      if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (_) { /* type sans curseur */ } }
    }
  }

  /** Re-rendu après modification des données (pages « live » uniquement). */
  function onStoreChange(evt) {
    if (app.refreshQueued) return;
    app.refreshQueued = true;
    requestAnimationFrame(() => {
      app.refreshQueued = false;
      const user = store.currentUser();
      if (evt && (evt.type === 'reset' || evt.type === 'sync')) return render({ nav: true });
      if (!user || app.path === 'login') return;
      const page = Wallet.pages[app.path];
      if (!page) return;
      const typing = document.activeElement && document.getElementById('view') && document.getElementById('view').contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      const modalOpen = !!document.querySelector('.modal-backdrop');
      if (page.live && !typing && !modalOpen) { app.pending = false; render(); return; }
      // Re-rendu différé : une modale est ouverte ou l'utilisateur saisit du texte.
      if (page.live) app.pending = true;
      updateChrome(user, page, { user, store, query: parseHash().query });
    });
  }

  /* ---------------------------- Interactions ---------------------------- */
  function bindGlobal() {
    document.addEventListener('click', async (e) => {
      const tx = e.target.closest('[data-tx]');
      if (tx) { Wallet.ui.txDetail(tx.dataset.tx); return; }
      const eye = e.target.closest('[data-toggle-balance]');
      if (eye) {
        const u = store.currentUser();
        if (!u) return;
        await Wallet.provider.updateSettings({ userId: u.id, patch: { hideBalance: !u.settings.hideBalance } });
        render();
        Wallet.ui.toast(u.settings.hideBalance ? 'Montants masqués' : 'Montants affichés', { icon: u.settings.hideBalance ? 'eyeOff' : 'eye', tone: 'accent', duration: 1600 });
        return;
      }
      if (e.target.closest('[data-bell]')) { togglePopover(); return; }
      if (!e.target.closest('[data-pop]')) togglePopover(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') togglePopover(false); });
    W.addEventListener('scroll', () => {
      const tb = document.querySelector('.topbar');
      if (tb) tb.classList.toggle('scrolled', W.scrollY > 4);
    }, { passive: true });
    W.addEventListener('hashchange', () => { togglePopover(false); render({ nav: true }); });

    const flushPending = () => setTimeout(() => {
      if (!app.pending || document.querySelector('.modal-backdrop')) return;
      const a = document.activeElement;
      if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && document.getElementById('view') && document.getElementById('view').contains(a)) return;
      app.pending = false;
      render();
    }, 30);
    Wallet.events.on('modal:closed', flushPending);
    document.addEventListener('focusout', flushPending);

    Wallet.events.on('notification', (n) => {
      const u = store.currentUser();
      if (u && n.userId === u.id && n.incoming) {
        Wallet.ui.toast(n.title, { body: n.body, icon: 'receive', tone: 'pos', duration: 5000 });
      }
    });
  }

  function boot() {
    try {
      store.init();
      Wallet.provider = Wallet.createProvider(Wallet.config, store);
    } catch (e) {
      document.getElementById('app').innerHTML = '<div class="empty" style="padding-top:120px">Impossible de démarrer la démo : ' + U.esc(e.message) + '</div>';
      throw e;
    }
    store.on('change', onStoreChange);
    bindGlobal();
    render({ nav: true });
  }

  Wallet.app = { navigate, render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
