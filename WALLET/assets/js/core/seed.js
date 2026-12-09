/**
 * Génération des DONNÉES FICTIVES de démonstration.
 *
 * Personnes, enseignes, IBAN, numéros de carte et de téléphone sont
 * inventés. Les numéros de téléphone utilisent la plage 06 39 98 xx xx
 * réservée par l'ARCEP aux œuvres de fiction ; les IBAN ont une clé « 00 »
 * (invalide par construction) et les cartes commencent par 9999
 * (aucun émetteur). Toutes les opérations portent `demo: true`.
 */
(function (W) {
  'use strict';
  const Wallet = (W.Wallet = W.Wallet || {});
  const U = Wallet.utils;

  const MERCHANTS = {
    groceries: [['Supermarché Central', 1800, 9500], ['Marché Bio du Quartier', 1200, 4800], ['Épicerie Fine Lumière', 600, 2600]],
    restaurants: [['Café des Arts', 320, 980], ['Brasserie du Port', 1800, 5400], ['Sushi Komorebi', 1600, 4200], ['Boulangerie Martin', 250, 1100], ['Pizzeria Bella Notte', 1400, 3600]],
    transport: [['Transports Urbains', 210, 860], ['Taxi Express', 1200, 3800], ['Station Énergie', 3500, 7800], ['Train Grandes Lignes', 2900, 11900]],
    shopping: [['Librairie Pages', 900, 4200], ['Boutique Atelier Mode', 2900, 12900], ['Électro Center', 1900, 18900], ['Maison & Déco', 1500, 8900]],
    leisure: [['Cinéma Lumière', 950, 2600], ['Musée d’Art Moderne', 1200, 2400], ['Salle d’Escalade Bloc', 1500, 3200]],
  };
  const SUBSCRIPTIONS = [
    [5, 'Streaming Musique', 1199, 'subscriptions'],
    [8, 'Opérateur Mobile Démo', 1999, 'bills'],
    [12, 'Salle de Sport Pulse', 3490, 'subscriptions'],
    [15, 'Cloud Stockage', 299, 'subscriptions'],
    [20, 'Énergie Verte Démo', 6420, 'bills'],
    [22, 'Streaming Vidéo', 1349, 'subscriptions'],
  ];

  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function between(rng, min, max) { return Math.round(min + rng() * (max - min)); }

  function makeUser(rng, p) {
    const id = 'usr_' + p.key;
    const slug = (p.firstName + '.' + p.lastName).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z.]/g, '');
    const now = new Date();
    const digits = (n) => Array.from({ length: n }, () => Math.floor(rng() * 10)).join('');
    return {
      id,
      role: p.role || 'user',
      status: p.status || 'active',
      firstName: p.firstName,
      lastName: p.lastName,
      email: slug + '@vela.demo',
      phone: '+33 6 39 98 ' + digits(2) + ' ' + digits(2),
      handle: '@' + slug.replace('.', '-'),
      iban: 'FR00 DEMO ' + digits(4) + ' ' + digits(4) + ' ' + digits(4) + ' ' + digits(2),
      bic: 'VELADEMOXXX',
      city: p.city || 'Paris',
      createdAt: new Date(now.getTime() - between(rng, 120, 900) * 86400000).toISOString(),
      lastLoginAt: new Date(now.getTime() - between(rng, 1, 72) * 3600000).toISOString(),
      openingBalance: 0,
      pin: Wallet.config.demoPin, // démo uniquement — jamais stocké ainsi en production
      kyc: p.kyc || 'verified',
      card: {
        number: '9999 ' + digits(4) + ' ' + digits(4) + ' ' + digits(4),
        expiry: String(between(rng, 1, 12)).padStart(2, '0') + '/' + String((now.getFullYear() + 3) % 100),
        cvv: digits(3),
        holder: (p.firstName + ' ' + p.lastName).toUpperCase(),
        finish: p.finish || 'noir',
        frozen: false,
        limits: { monthly: 3000_00, online: true, contactless: true, atm: true, abroad: false },
      },
      settings: {
        hideBalance: false,
        reduceMotion: false,
        twoFactor: true,
        biometrics: false,
        loginAlerts: true,
        notif: { payments: true, transfers: true, security: true, marketing: false },
      },
    };
  }

  function tx(user, o) {
    return Object.assign({
      id: U.uid('tx'),
      userId: user.id,
      status: 'completed',
      reference: U.reference(),
      note: '',
      demo: true,
    }, o);
  }

  /** Historique riche pour le compte principal (90 jours). */
  function mainHistory(rng, user, contacts) {
    const list = [];
    const now = Date.now();
    const today = U.startOfDay(now);
    const at = (dayStart, hMin, hMax) => {
      const t = new Date(dayStart.getTime() + (hMin + rng() * (hMax - hMin)) * 3600000);
      if (t.getTime() > now) return new Date(now - between(rng, 5, 50) * 60000);
      return t;
    };
    for (let d = 89; d >= 0; d--) {
      const day = new Date(today);
      day.setDate(day.getDate() - d);
      const dom = day.getDate();
      if (dom === 1) {
        list.push(tx(user, { type: 'transfer_in', category: 'income', amount: 3200_00, label: 'Salaire', counterparty: 'Société Démo SAS', date: at(day, 6, 8).toISOString() }));
      }
      if (dom === 3) {
        list.push(tx(user, { type: 'transfer_out', category: 'housing', amount: -950_00, label: 'Loyer', counterparty: 'Agence Habitat Démo', date: at(day, 9, 10).toISOString() }));
      }
      for (const s of SUBSCRIPTIONS) {
        if (dom === s[0]) list.push(tx(user, { type: 'payment', category: s[3], amount: -s[2], label: s[1], counterparty: s[1], date: at(day, 2, 6).toISOString() }));
      }
      const n = rng() < 0.2 ? 0 : rng() < 0.65 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const r = rng();
        const cat = r < 0.32 ? 'groceries' : r < 0.62 ? 'restaurants' : r < 0.8 ? 'transport' : r < 0.93 ? 'shopping' : 'leisure';
        const m = pick(rng, MERCHANTS[cat]);
        list.push(tx(user, { type: 'payment', category: cat, amount: -between(rng, m[1], m[2]), label: m[0], counterparty: m[0], date: at(day, 8, 22).toISOString() }));
      }
      if (rng() < 0.07) {
        const c = pick(rng, contacts);
        const notes = ['Remboursement resto', 'Part du cadeau', 'Courses partagées', 'Merci !', 'Week-end'];
        list.push(tx(user, { type: 'transfer_in', category: 'transfers', amount: between(rng, 15, 120) * 100, label: c.name, counterparty: c.name, note: pick(rng, notes), date: at(day, 9, 21).toISOString() }));
      }
      if (rng() < 0.06) {
        const c = pick(rng, contacts);
        const notes = ['Anniversaire', 'Billets concert', 'Ma part du loyer vacances', 'Dîner'];
        list.push(tx(user, { type: 'transfer_out', category: 'transfers', amount: -between(rng, 10, 90) * 100, label: c.name, counterparty: c.name, note: pick(rng, notes), date: at(day, 9, 21).toISOString() }));
      }
      if (rng() < 0.04) {
        list.push(tx(user, { type: 'withdrawal', category: 'cash', amount: -pick(rng, [40, 50, 60, 100]) * 100, label: 'Retrait DAB', counterparty: 'Distributeur Démo', date: at(day, 10, 19).toISOString() }));
      }
      if (rng() < 0.025) {
        list.push(tx(user, { type: 'deposit', category: 'income', amount: between(rng, 10, 40) * 1000, label: 'Dépôt (démo)', counterparty: 'Approvisionnement fictif', date: at(day, 10, 18).toISOString() }));
      }
    }
    // Quelques opérations particulières pour illustrer les statuts.
    const d10 = new Date(today); d10.setDate(d10.getDate() - 10);
    list.push(tx(user, { type: 'payment', category: 'shopping', amount: -649_00, label: 'Électro Center', counterparty: 'Électro Center', status: 'failed', note: 'Refusée : plafond de paiement en ligne atteint (démo)', date: at(d10, 14, 16).toISOString() }));
    list.push(tx(user, { type: 'payment', category: 'leisure', amount: -189_00, label: 'Hôtel Rivage', counterparty: 'Hôtel Rivage', status: 'pending', note: 'Pré-autorisation (démo)', date: at(today, 0, 1).toISOString() }));
    list.push(tx(user, { type: 'payment', category: 'restaurants', amount: -420, label: 'Café des Arts', counterparty: 'Café des Arts', date: at(today, 0, 2).toISOString() }));
    return list;
  }

  /** Historique simplifié pour les autres comptes de démo (60 jours). */
  function simpleHistory(rng, user) {
    const list = [];
    const today = U.startOfDay(Date.now());
    for (let d = 59; d >= 1; d--) {
      const day = new Date(today);
      day.setDate(day.getDate() - d);
      const t = (h) => new Date(day.getTime() + h * 3600000).toISOString();
      if (day.getDate() === 1) list.push(tx(user, { type: 'transfer_in', category: 'income', amount: between(rng, 1800, 4200) * 100, label: 'Salaire', counterparty: 'Employeur Démo', date: t(7) }));
      if (rng() < 0.55) {
        const cat = pick(rng, Object.keys(MERCHANTS));
        const m = pick(rng, MERCHANTS[cat]);
        list.push(tx(user, { type: 'payment', category: cat, amount: -between(rng, m[1], m[2]), label: m[0], counterparty: m[0], date: t(9 + rng() * 12) }));
      }
    }
    return list;
  }

  function create(version) {
    const rng = U.prng(20261209);
    const people = [
      { key: 'camille', firstName: 'Camille', lastName: 'Durand', finish: 'noir', city: 'Paris', target: 12500_00 },
      { key: 'admin', firstName: 'Alex', lastName: 'Martin', role: 'admin', finish: 'titane', city: 'Lyon', target: 2150_00 },
      { key: 'lea', firstName: 'Léa', lastName: 'Bernard', finish: 'aurora', city: 'Nantes', target: 3482_15 },
      { key: 'hugo', firstName: 'Hugo', lastName: 'Petit', city: 'Lille', target: 845_60 },
      { key: 'ines', firstName: 'Inès', lastName: 'Moreau', finish: 'titane', city: 'Bordeaux', target: 27310_00 },
      { key: 'thomas', firstName: 'Thomas', lastName: 'Laurent', city: 'Marseille', target: 1120_45, kyc: 'pending' },
      { key: 'sarah', firstName: 'Sarah', lastName: 'Lefèvre', finish: 'aurora', city: 'Toulouse', target: 6790_30 },
      { key: 'karim', firstName: 'Karim', lastName: 'Benali', city: 'Strasbourg', target: 230_00, status: 'suspended' },
    ];
    const users = people.map((p) => makeUser(rng, p));
    const byKey = Object.fromEntries(people.map((p, i) => [p.key, users[i]]));
    const main = byKey.camille;

    const contacts = [byKey.lea, byKey.hugo, byKey.ines, byKey.thomas, byKey.sarah].map((u) => ({ name: U.fullName(u), userId: u.id }));
    const transactions = [];
    users.forEach((u, i) => {
      const list = u === main ? mainHistory(rng, u, contacts) : simpleHistory(rng, u);
      let net = list.filter((t) => t.status !== 'failed').reduce((s, t) => s + t.amount, 0);
      // Garantit un historique sans solde négatif : si les revenus simulés
      // dépassent la cible, une partie est placée sur une épargne fictive.
      let low = 0, run = 0;
      list.slice().sort((a, b) => new Date(a.date) - new Date(b.date)).forEach((t) => { if (t.status !== 'failed') { run += t.amount; low = Math.min(low, run); } });
      const excess = net - low - people[i].target + 300_00;
      if (excess > 0) {
        const amount = Math.ceil(excess / 100_00) * 100_00;
        list.push(tx(u, { type: 'transfer_out', category: 'transfers', amount: -amount, label: 'Virement vers épargne', counterparty: 'Livret épargne (démo)', date: new Date(U.startOfDay(Date.now()).getTime() - 2 * 86400000 + 10 * 3600000).toISOString() }));
        net -= amount;
      }
      u.openingBalance = people[i].target - net; // le solde final vaut exactement la cible
      transactions.push.apply(transactions, list);
    });

    const beneficiaries = {};
    users.forEach((u) => {
      const internal = users
        .filter((o) => o.id !== u.id && o.role !== 'admin' && o.status === 'active')
        .map((o) => ({ id: 'ben_' + o.id + '_' + u.id, name: U.fullName(o), userId: o.id, handle: o.handle, iban: o.iban, kind: 'vela' }));
      beneficiaries[u.id] = internal.concat([
        { id: U.uid('ben'), name: 'Julien Roux', userId: null, handle: null, iban: 'FR00 DEMO 7781 2290 4410 37', kind: 'iban' },
        { id: U.uid('ben'), name: 'Agence Habitat Démo', userId: null, handle: null, iban: 'FR00 DEMO 1000 2000 3000 44', kind: 'iban' },
      ]);
    });

    const now = Date.now();
    const iso = (minAgo) => new Date(now - minAgo * 60000).toISOString();
    const notifications = [
      { id: U.uid('ntf'), userId: main.id, type: 'payment', title: 'Paiement de 4,20 €', body: 'Café des Arts — carte virtuelle •••• ' + main.card.number.slice(-4), date: iso(40), read: false },
      { id: U.uid('ntf'), userId: main.id, type: 'security', title: 'Nouvelle connexion', body: 'Navigateur Web · Paris (démo)', date: iso(180), read: false },
      { id: U.uid('ntf'), userId: main.id, type: 'info', title: 'Bienvenue dans la démo Vela', body: 'Toutes les données sont fictives. Aucun argent réel.', date: iso(60 * 26), read: true },
    ];

    const sessions = [
      { id: U.uid('ses'), device: 'Ce navigateur', place: 'Paris, France (démo)', current: true, date: iso(1) },
      { id: U.uid('ses'), device: 'iPhone · App Vela', place: 'Paris, France (démo)', current: false, date: iso(60 * 5) },
      { id: U.uid('ses'), device: 'MacBook · Safari', place: 'Lyon, France (démo)', current: false, date: iso(60 * 50) },
    ];

    return {
      version,
      createdAt: new Date().toISOString(),
      users,
      transactions,
      beneficiaries,
      notifications,
      sessions,
      audit: [
        { id: U.uid('aud'), date: iso(60 * 30), actor: 'Système', action: 'Initialisation', detail: 'Jeu de données fictif généré' },
      ],
      session: null,
    };
  }

  Wallet.seed = { create };
})(window);
