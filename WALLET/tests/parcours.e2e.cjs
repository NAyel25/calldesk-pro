// Parcours de bout en bout (Playwright) : node tests/parcours.e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
const SHOTS = process.env.SHOTS_DIR ? process.env.SHOTS_DIR + '/' : require('os').tmpdir() + '/';
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const step = async (name, fn) => { try { await fn(); console.log('OK  ', name); } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]); } };

  await page.goto(URL);
  await page.waitForTimeout(600);
  await page.screenshot({ path: SHOTS + '01-login.png' });
  await step('login user', async () => {
    await page.click('[data-enter]');
    await page.waitForSelector('[data-balance]', { timeout: 4000 });
  });
  await page.waitForTimeout(1600);
  await step('balance is 12 500,00', async () => {
    const t = (await page.textContent('[data-balance]')).replace(/\s/g, ' ').replace(/ | /g, ' ');
    if (!/12 500,00/.test(t)) throw new Error('got ' + t);
  });
  await page.screenshot({ path: SHOTS + '02-dashboard.png', fullPage: true });

  await step('chart period 90', async () => { await page.click('[data-period="90"]'); await page.waitForTimeout(400); });
  await step('chart hover tooltip', async () => {
    const box = await page.locator('[data-chart] [data-hit]').boundingBox();
    await page.mouse.move(box.x + box.width * 0.6, box.y + 100);
    await page.waitForSelector('.chart-tip.show', { timeout: 1500 });
  });
  await step('tx detail modal', async () => {
    await page.click('.tx >> nth=0');
    await page.waitForSelector('.modal');
    await page.screenshot({ path: SHOTS + '03-txdetail.png' });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  });
  await step('toggle balance hidden', async () => {
    await page.click('.topbar [data-toggle-balance]');
    await page.waitForTimeout(300);
    const t = await page.textContent('[data-balance]');
    if (!t.includes('•')) throw new Error('not masked: ' + t);
    await page.click('.topbar [data-toggle-balance]');
    await page.waitForTimeout(300);
  });

  // Deposit
  await step('deposit 250', async () => {
    await page.click('[data-act="deposit"]');
    await page.fill('#am-in', '250');
    await page.click('.modal [data-ok]');
    await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 5000 });
    await page.waitForTimeout(500);
    const t = (await page.textContent('[data-balance]')).replace(/ | /g, ' ');
    if (!/12 750,00/.test(t)) throw new Error('got ' + t);
  });

  // Wallet
  await step('wallet page', async () => { await page.goto(URL + '#/wallet'); await page.waitForSelector('#main-card'); await page.waitForTimeout(700); });
  await step('card tilt', async () => {
    const b = await page.locator('#main-card').boundingBox();
    await page.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.2);
    await page.waitForTimeout(200);
  });
  await page.screenshot({ path: SHOTS + '04-wallet.png', fullPage: true });
  await step('reveal with wrong then right PIN', async () => {
    await page.click('[data-act="reveal"]');
    await page.waitForSelector('.modal .keypad');
    for (const k of '0000') await page.click(`.modal [data-k="${k}"]`);
    await page.waitForSelector('.pin-dots.error', { timeout: 2000 });
    await page.waitForTimeout(800);
    await page.keyboard.type('1234');
    await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 3000 });
    await page.waitForTimeout(300);
    const num = await page.textContent('.cf-number');
    if (!/^9999/.test(num.trim())) throw new Error('not revealed: ' + num);
  });
  await page.screenshot({ path: SHOTS + '05-wallet-revealed.png' });
  await step('flip card', async () => { await page.click('[data-act="flip"]'); await page.waitForTimeout(700); await page.screenshot({ path: SHOTS + '06-card-back.png', clip: await page.locator('.card3d-stage').boundingBox() }); });
  await step('freeze card', async () => {
    await page.click('[data-act="freeze"]');
    await page.click('.modal [data-ok]');
    await page.waitForSelector('#main-card.frozen', { timeout: 3000 });
  });
  await step('finish aurora', async () => { await page.click('[data-finish="aurora"]'); await page.waitForSelector('#main-card.finish-aurora', { timeout: 3000 }); });

  // Transactions
  await step('transactions filters', async () => {
    await page.goto(URL + '#/transactions');
    await page.waitForSelector('[data-q]');
    const all = await page.locator('.tx').count();
    await page.click('[data-type="transfer_in"]');
    await page.waitForTimeout(250);
    const n = await page.locator('.tx').count();
    await page.fill('[data-q]', 'salaire');
    await page.waitForTimeout(500);
    const s = await page.locator('.tx').count();
    if (!(all > 0 && n > 0 && s > 0 && s <= n)) throw new Error(`counts ${all} ${n} ${s}`);
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-q'));
    if (!focused) throw new Error('search lost focus');
  });
  await page.screenshot({ path: SHOTS + '07-transactions.png' });
  await step('csv export', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-export]')]);
    if (!/\.csv$/.test(dl.suggestedFilename())) throw new Error(dl.suggestedFilename());
  });

  // Send
  await step('send flow to Léa', async () => {
    await page.goto(URL + '#/send');
    await page.waitForSelector('.recipient');
    await page.click('.recipient:has-text("Léa Bernard")');
    await page.fill('[data-amount]', '99999');
    await page.click('[data-next]');
    const err = await page.textContent('[data-err]');
    if (!/Plafond|insuffisant/.test(err)) throw new Error('no limit err: ' + err);
    await page.fill('[data-amount]', '42,50');
    await page.fill('[data-note]', 'Dîner jeudi');
    await page.screenshot({ path: SHOTS + '08-send-amount.png' });
    await page.click('[data-next]');
    await page.waitForSelector('[data-confirm]');
    await page.screenshot({ path: SHOTS + '09-send-review.png' });
    await page.click('[data-confirm]');
    await page.waitForSelector('.modal .keypad');
    await page.keyboard.type('1234');
    await page.waitForSelector('.processing', { timeout: 3000 });
    await page.waitForSelector('.success', { timeout: 6000 });
    await page.waitForTimeout(700);
  });
  await page.screenshot({ path: SHOTS + '10-send-success.png' });

  await step('new beneficiary', async () => {
    await page.click('[data-again]');
    await page.click('[data-new] >> nth=0');
    await page.fill('#bn', 'Marie Dupont');
    await page.fill('#bi', 'FR00 DEMO 1234 5678 9012 34');
    await page.click('.modal [data-ok]');
    await page.waitForSelector('[data-amount]', { timeout: 3000 });
  });

  // Receive
  await step('receive QR', async () => {
    await page.goto(URL + '#/receive');
    await page.waitForSelector('[data-qr] svg');
    await page.fill('[data-amount]', '25');
    await page.waitForTimeout(400);
    await page.screenshot({ path: SHOTS + '11-receive.png', fullPage: true });
  });
  await step('simulate incoming', async () => {
    const before = await page.evaluate(() => Wallet.store.balanceOf('usr_camille'));
    await page.click('[data-sim]');
    await page.waitForTimeout(2200);
    const after = await page.evaluate(() => Wallet.store.balanceOf('usr_camille'));
    if (after - before !== 2500) throw new Error(`diff ${after - before}`);
  });
  await step('copy IBAN', async () => {
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.click('.detail-item [data-copy-label="IBAN"]');
    await page.waitForTimeout(300);
  });

  // Notifications
  await step('notifications popover', async () => {
    await page.click('[data-bell]');
    await page.waitForSelector('.popover');
    await page.screenshot({ path: SHOTS + '12-notifs.png' });
    await page.keyboard.press('Escape');
  });

  // Profile
  await step('profile tabs + edit', async () => {
    await page.goto(URL + '#/profile');
    await page.fill('#pf-city', 'Lyon');
    await page.click('[data-profile] [type=submit]');
    await page.waitForTimeout(900);
    for (const t of ['settings', 'security', 'notifications']) { await page.click(`[data-tab="${t}"]`); await page.waitForTimeout(200); }
    await page.click('[data-tab="security"]');
    await page.screenshot({ path: SHOTS + '13-profile-security.png', fullPage: true });
  });
  await step('change PIN', async () => {
    await page.click('[data-pin]');
    await page.fill('#p0', '1234'); await page.fill('#p1', '2580'); await page.fill('#p2', '2580');
    await page.click('.modal [data-ok]');
    await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 3000 });
    const pin = await page.evaluate(() => Wallet.store.user('usr_camille').pin);
    if (pin !== '2580') throw new Error(pin);
  });

  // Logout → admin
  await step('logout + admin login', async () => {
    await page.click('[data-me] [data-logout]');
    await page.waitForSelector('[data-enter]');
    await page.click('[data-pick="usr_admin"]');
    await page.click('[data-enter]');
    await page.waitForSelector('[data-bars] svg', { timeout: 4000 });
    await page.waitForTimeout(800);
  });
  await page.screenshot({ path: SHOTS + '14-admin.png', fullPage: true });
  await step('admin adjust balance', async () => {
    await page.goto(URL + '#/admin/users');
    await page.waitForSelector('[data-bal="usr_hugo"]');
    await page.click('[data-bal="usr_hugo"]');
    await page.fill('#nb', '1500');
    await page.click('.modal [data-ok]');
    const err = await page.textContent('.modal [data-err]');
    if (!/motif/i.test(err)) throw new Error('no reason err: ' + err);
    await page.fill('#nr', 'Préparation démo');
    await page.click('.modal [data-ok]');
    await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 3000 });
    const b = await page.evaluate(() => Wallet.store.balanceOf('usr_hugo'));
    if (b !== 150000) throw new Error(b);
  });
  await page.screenshot({ path: SHOTS + '15-admin-users.png' });
  await step('admin suspend + create user', async () => {
    await page.click('[data-status="usr_thomas"]');
    await page.click('.modal [data-ok]');
    await page.waitForTimeout(800);
    const st = await page.evaluate(() => Wallet.store.user('usr_thomas').status);
    if (st !== 'suspended') throw new Error(st);
    await page.click('[data-new]');
    await page.fill('#cf', 'Nora'); await page.fill('#cl', 'Vidal');
    await page.click('.modal [data-ok]');
    await page.waitForSelector('.modal-backdrop', { state: 'detached', timeout: 3000 });
  });
  await step('admin transactions filter', async () => {
    await page.goto(URL + '#/admin/transactions?user=usr_hugo');
    await page.waitForSelector('table');
    const n = await page.locator('tbody tr').count();
    if (n < 2) throw new Error(n);
    await page.screenshot({ path: SHOTS + '16-admin-tx.png' });
  });
  await step('non-admin blocked from admin', async () => {
    await page.evaluate(() => Wallet.provider.signOut());
    await page.goto(URL + '#/login');
    await page.click('[data-pick="usr_camille"]');
    await page.click('[data-enter]');
    await page.waitForSelector('[data-balance]');
    await page.goto(URL + '#/admin/users');
    await page.waitForTimeout(500);
    if (!page.url().endsWith('#/dashboard')) throw new Error(page.url());
  });
  await step('suspended login refused', async () => {
    await page.evaluate(() => Wallet.provider.signOut());
    await page.goto(URL + '#/login');
    await page.selectOption('[data-other]', 'usr_karim');
    await page.click('[data-enter]');
    await page.waitForTimeout(1000);
    const e = await page.textContent('[data-err]');
    if (!/suspendu/.test(e)) throw new Error(e);
  });

  // Mobile
  const m = await browser.newContext({ ...require('playwright').devices['iPhone 13'] });
  const mp = await m.newPage();
  mp.on('pageerror', (e) => errors.push('mobile pageerror: ' + e.message));
  await mp.goto(URL);
  await mp.screenshot({ path: SHOTS + '20-m-login.png' });
  await mp.click('[data-enter]');
  await mp.waitForSelector('[data-balance]');
  await mp.waitForTimeout(1500);
  await mp.screenshot({ path: SHOTS + '21-m-dashboard.png' });
  await mp.screenshot({ path: SHOTS + '22-m-dashboard-full.png', fullPage: true });
  await mp.goto(URL + '#/wallet'); await mp.waitForTimeout(800);
  await mp.screenshot({ path: SHOTS + '23-m-wallet.png' });
  await mp.goto(URL + '#/send'); await mp.waitForSelector('.recipient');
  await mp.click('.recipient >> nth=0'); await mp.waitForTimeout(500);
  await mp.screenshot({ path: SHOTS + '24-m-send.png', fullPage: true });
  await mp.goto(URL + '#/receive'); await mp.waitForTimeout(600);
  await mp.screenshot({ path: SHOTS + '25-m-receive.png' });
  await mp.goto(URL + '#/transactions'); await mp.waitForTimeout(600);
  await mp.screenshot({ path: SHOTS + '26-m-tx.png' });
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  console.log('mobile horizontal overflow:', overflow);

  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})();
