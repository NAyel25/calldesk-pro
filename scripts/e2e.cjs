// Test de bout en bout de l'application Electron réelle (Xvfb + Playwright) :
// navigation, mode démo, puis appel SIP réel vers un Asterisk local.
const { _electron } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

const shots = process.env.SHOTS || path.join(__dirname, '..', 'screenshots');
fs.mkdirSync(shots, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calldesk-e2e-'));
console.log('données :', dataDir);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const app = await _electron.launch({
    // E2E_EXE : tester un exécutable empaqueté plutôt que les sources.
    executablePath: process.env.E2E_EXE || require('electron'),
    args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(process.env.E2E_EXE ? [] : [path.join(__dirname, '..')])],
    env: { ...process.env, CALLDESK_DATA_DIR: dataDir },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(String(e)));
  win.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await win.setViewportSize({ width: 1320, height: 840 });
  const shot = async (name) => {
    await sleep(500);
    await win.screenshot({ path: path.join(shots, name + '.png') });
    console.log('capture', name);
  };
  const nav = (label) => win.locator('.nav button', { hasText: label }).click();

  // Premier lancement : page compte.
  await win.waitForSelector('text=Compte téléphonique');
  await shot('01-compte-vide');

  // Mode démo.
  await nav('Paramètres');
  await win.locator('.seg button', { hasText: 'Démonstration' }).click();
  await win.locator('.modal button', { hasText: 'Confirmer' }).click();
  await win.waitForSelector('text=MODE DÉMONSTRATION — AUCUN APPEL RÉEL');
  await shot('02-parametres-demo');

  // Contacts.
  await nav('Contacts');
  for (const [n, p, co, fav] of [['Marie Dupont', '06 12 34 56 78', 'Atelier Dupont', true], ['Jean Martin', '01 45 67 89 01', 'Cabinet Martin', true], ['Sophie Bernard', '07 98 76 54 32', '', false]]) {
    await win.locator('button', { hasText: 'Nouveau contact' }).click();
    const inputs = win.locator('.modal input.input');
    await inputs.nth(0).fill(n);
    await inputs.nth(1).fill(p);
    await inputs.nth(3).fill(co);
    if (fav) await win.locator('.modal .switch').click();
    await win.locator('.modal button', { hasText: 'Enregistrer' }).click();
    await sleep(300);
  }
  await shot('03-contacts');

  // Appel sortant démo vers Marie.
  await nav('Clavier');
  await win.locator('.dial-input').fill('0612345678');
  await shot('04-clavier');
  await win.keyboard.press('Enter');
  await win.waitForSelector('.call-card >> text=Ça sonne', { timeout: 5000 });
  await shot('05-appel-sonnerie');
  await win.waitForSelector('.call-card >> text=En communication', { timeout: 8000 });
  await sleep(1500);
  await win.locator('.ctl', { hasText: 'Clavier' }).click();
  await shot('06-appel-en-cours');
  await win.locator('.call-card .call-btn.end').click();
  await sleep(800);

  // Appel entrant simulé -> accepter -> raccrocher.
  await nav('Paramètres');
  await win.locator('button', { hasText: 'Simuler' }).click();
  await win.waitForSelector('.call-card.incoming');
  await shot('07-appel-entrant');
  await win.locator('button[aria-label="Accepter"]').click();
  await win.waitForSelector('.call-card >> text=En communication');
  await sleep(1200);
  await win.locator('.call-card .call-btn.end').click();
  await sleep(500);
  // Appel entrant manqué (refusé).
  await win.locator('button', { hasText: 'Simuler' }).click();
  await win.waitForSelector('.call-card.incoming');
  await win.locator('button[aria-label="Refuser"]').click();
  await sleep(4500);

  await nav('Historique');
  await shot('08-historique');
  await nav('Tableau de bord');
  await shot('09-tableau-de-bord');

  // ───── Mode réel contre Asterisk ─────
  if (process.env.SIP_SERVER) {
    await nav('Paramètres');
    await win.locator('.seg button', { hasText: 'Réel' }).click();
    await win.locator('.modal button', { hasText: 'Confirmer' }).click();
    await nav('Compte SIP');
    const field = (label) => win.locator('.field', { hasText: label }).locator('input').first();
    await field('Serveur SIP').fill(process.env.SIP_SERVER);
    await field('Identifiant SIP').fill(process.env.SIP_USER);
    await field('Mot de passe SIP').fill(process.env.SIP_PASS);
    await field('Numéro attribué').fill('0972000000');
    await field('Nom affiché').fill('Accueil');
    await win.locator('button', { hasText: 'Enregistrer et se connecter' }).click();
    await win.waitForSelector('text=Connecté au fournisseur', { timeout: 10000 });
    await shot('10-compte-connecte');
    await nav('Clavier');
    await win.locator('.dial-input').fill('600');
    await win.keyboard.press('Enter');
    await win.waitForSelector('.call-card >> text=En communication', { timeout: 10000 });
    await sleep(2500);
    const lvl = await win.evaluate(() => 1);
    await shot('11-appel-reel-echo');
    await win.locator('.call-card .call-btn.end').click();
    await sleep(1000);
    await nav('Historique');
    await shot('12-historique-reel');
    void lvl;
  }

  console.log('Erreurs console :', errors.length ? errors : 'aucune');
  await app.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
