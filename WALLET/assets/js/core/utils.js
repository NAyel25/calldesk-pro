/**
 * Utilitaires transverses : échappement HTML, montants (en centimes),
 * dates, identifiants, presse-papiers, petit bus d'évènements.
 *
 * Règle : les montants sont TOUJOURS manipulés en centimes (entiers)
 * pour éviter les erreurs d'arrondi des nombres flottants.
 */
(function (W) {
  'use strict';
  const Wallet = (W.Wallet = W.Wallet || {});
  const cfg = Wallet.config;

  const currencyFmt = new Intl.NumberFormat(cfg.locale, { style: 'currency', currency: cfg.currency });
  const numberFmt = new Intl.NumberFormat(cfg.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const compactFmt = new Intl.NumberFormat(cfg.locale, { notation: 'compact', maximumFractionDigits: 1 });
  const MINUS = '−';

  const HTML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  const U = {
    /** Échappe une valeur pour insertion sûre dans du HTML. */
    esc(v) {
      return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => HTML_ESC[c]);
    },

    /** Formate des centimes : 1250000 → "12 500,00 €". `sign` ajoute + / −. */
    money(cents, opts) {
      const o = opts || {};
      const v = currencyFmt.format(Math.abs(cents) / 100);
      if (o.sign) return (cents > 0 ? '+' : cents < 0 ? MINUS : '') + v;
      return (cents < 0 ? MINUS : '') + v;
    },
    /** Partie entière + décimales séparées (pour l'affichage du solde). */
    moneyParts(cents) {
      const s = numberFmt.format(Math.abs(cents) / 100);
      const i = s.lastIndexOf(',');
      return { sign: cents < 0 ? MINUS : '', int: s.slice(0, i), dec: s.slice(i + 1) };
    },
    compactMoney(cents) {
      return compactFmt.format(cents / 100) + ' €';
    },
    /** Parse une saisie utilisateur ("1 250,5") en centimes, ou null si invalide. */
    parseAmount(input) {
      const s = String(input || '').replace(/[\s  €]/g, '').replace(',', '.');
      if (!/^\d{1,9}(\.\d{0,2})?$/.test(s)) return null;
      return Math.round(parseFloat(s) * 100);
    },
    /** Centimes → texte éditable "1250,50". */
    amountToInput(cents) {
      return (cents / 100).toFixed(2).replace('.', ',').replace(/,00$/, '');
    },

    /* ----------------------------- Dates ----------------------------- */
    startOfDay(d) {
      const x = new Date(d);
      x.setHours(0, 0, 0, 0);
      return x;
    },
    dayKey(d) {
      const x = new Date(d);
      return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    },
    fmtDate(d, opts) {
      return new Date(d).toLocaleDateString(cfg.locale, opts || { day: 'numeric', month: 'short', year: 'numeric' });
    },
    fmtTime(d) {
      return new Date(d).toLocaleTimeString(cfg.locale, { hour: '2-digit', minute: '2-digit' });
    },
    fmtDateTime(d) {
      return U.fmtDate(d) + ' · ' + U.fmtTime(d);
    },
    /** "Aujourd'hui", "Hier", "lundi 7 décembre"… */
    dayLabel(d) {
      const today = U.startOfDay(Date.now());
      const day = U.startOfDay(d);
      const diff = Math.round((today - day) / 86400000);
      if (diff === 0) return "Aujourd'hui";
      if (diff === 1) return 'Hier';
      const opts = { weekday: 'long', day: 'numeric', month: 'long' };
      if (day.getFullYear() !== today.getFullYear()) opts.year = 'numeric';
      return day.toLocaleDateString(cfg.locale, opts);
    },
    relTime(d) {
      const s = Math.round((Date.now() - new Date(d)) / 1000);
      if (s < 60) return "à l'instant";
      if (s < 3600) return 'il y a ' + Math.floor(s / 60) + ' min';
      if (s < 86400) return 'il y a ' + Math.floor(s / 3600) + ' h';
      if (s < 172800) return 'hier';
      return U.fmtDate(d, { day: 'numeric', month: 'short' });
    },
    monthBounds(offset) {
      const n = new Date();
      const start = new Date(n.getFullYear(), n.getMonth() + (offset || 0), 1);
      const end = new Date(n.getFullYear(), n.getMonth() + (offset || 0) + 1, 1);
      return { start, end };
    },

    /* --------------------------- Divers ------------------------------ */
    uid(prefix) {
      const r = (W.crypto && W.crypto.getRandomValues)
        ? Array.from(W.crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
        : Math.random().toString(16).slice(2, 18);
      return (prefix || 'id') + '_' + r;
    },
    reference() {
      const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let s = '';
      for (let i = 0; i < 10; i++) s += c[Math.floor(Math.random() * c.length)];
      return 'DEMO-' + s;
    },
    /** Générateur pseudo-aléatoire déterministe (données de démo reproductibles). */
    prng(seed) {
      let a = seed >>> 0;
      return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    initials(u) {
      return ((u.firstName || '?')[0] + (u.lastName || '')[0]).toUpperCase();
    },
    fullName(u) {
      return (u.firstName + ' ' + u.lastName).trim();
    },
    /** Couleur d'avatar stable dérivée d'une chaîne. */
    hue(str) {
      let h = 0;
      for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
      return h;
    },
    avatar(nameOrUser, size) {
      const name = typeof nameOrUser === 'string' ? nameOrUser : U.fullName(nameOrUser);
      const parts = name.trim().split(/\s+/);
      const ini = ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
      const h = U.hue(name);
      return '<span class="avatar ' + (size || '') + '" style="background:linear-gradient(135deg,hsl(' + h + ' 55% 45%),hsl(' + ((h + 40) % 360) + ' 60% 32%))">' + U.esc(ini) + '</span>';
    },
    debounce(fn, ms) {
      let t;
      return function () {
        const args = arguments;
        clearTimeout(t);
        t = setTimeout(() => fn.apply(this, args), ms);
      };
    },
    sleep(ms) {
      return new Promise((r) => setTimeout(r, ms));
    },
    async copy(text) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
        ta.remove();
        return ok;
      }
    },
    /** Masque un numéro de carte : "•••• 1264". */
    maskCard(num) {
      return '•••• ' + num.replace(/\s/g, '').slice(-4);
    },
    groupCard(num) {
      return num.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim();
    },
    csv(rows) {
      return rows.map((r) => r.map((c) => {
        const s = String(c == null ? '' : c);
        return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(';')).join('\r\n');
    },
    download(filename, content, mime) {
      const blob = new Blob(['﻿' + content], { type: mime || 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    },
  };

  /** Mini bus d'évènements. */
  function Emitter() {
    const map = new Map();
    return {
      on(evt, fn) {
        if (!map.has(evt)) map.set(evt, new Set());
        map.get(evt).add(fn);
        return () => map.get(evt).delete(fn);
      },
      emit(evt, payload) {
        (map.get(evt) || []).forEach((fn) => {
          try { fn(payload); } catch (e) { console.error(e); }
        });
      },
    };
  }

  Wallet.utils = U;
  Wallet.Emitter = Emitter;
})(window);
