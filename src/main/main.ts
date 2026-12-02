// Processus principal Electron de CALLDESK PRO.
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, Notification, powerMonitor, session, shell, Tray } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AccountConfig, AccountView, AppSettings, CallInfo, ContactInput, HistoryQuery } from '../shared/types';
import { prettyNumber } from '../shared/phone';
import { ConfigStore, sanitizeAccount, sanitizeSettings } from './config';
import { AppDatabase } from './db';
import { Logger } from './logger';
import { PhoneService } from './phone';
import { SecretBox } from './secure';
import { contactsToCsv, csvToContacts } from './csv';

const APP_ID = 'com.calldesk.pro';
const isDev = !!process.env.VITE_DEV_SERVER_URL;

let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let config: ConfigStore;
let secrets: SecretBox;
let db: AppDatabase;
let phone: PhoneService;
let logger: Logger;

// Dossier de données alternatif (tests automatisés, profils multiples).
if (process.env.CALLDESK_DATA_DIR) app.setPath('userData', process.env.CALLDESK_DATA_DIR);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
  app.whenReady().then(init).catch((e) => {
    dialog.showErrorBox('CALLDESK PRO', `Erreur au démarrage : ${(e as Error).message}`);
    app.exit(1);
  });
}

app.setAppUserModelId(APP_ID);

function resourcePath(...p: string[]): string {
  return app.isPackaged ? path.join(process.resourcesPath, ...p) : path.join(__dirname, '..', '..', ...p);
}

function iconPath(name: string): string {
  return resourcePath('resources', name);
}

async function init(): Promise<void> {
  const dataDir = app.getPath('userData');
  fs.mkdirSync(dataDir, { recursive: true });
  logger = new Logger(path.join(dataDir, 'logs'));
  logger.info(`Démarrage CALLDESK PRO ${app.getVersion()} (${process.platform} ${os.release()})`);
  config = new ConfigStore(dataDir);
  secrets = new SecretBox(dataDir);
  const wasm = require.resolve('sql.js/dist/sql-wasm.wasm');
  db = await AppDatabase.open(dataDir, secrets.dataKey(), wasm);
  db.purgeOlderThan(config.settings.historyRetentionDays);

  phone = new PhoneService(config, secrets, db, `CALLDESK-PRO/${app.getVersion()}`);
  wirePhone();
  registerIpc();
  configureSession();
  createWindow();
  createTray();
  applyLoginItem();
  watchNetwork();
  await phone.start();
}

function configureSession(): void {
  const ses = session.defaultSession;
  // Seul l'accès au micro est autorisé (aucune caméra, géolocalisation, etc.).
  ses.setPermissionRequestHandler((_wc, permission, cb, details) => {
    const mediaTypes = (details as { mediaTypes?: string[] }).mediaTypes ?? [];
    cb(permission === 'media' && !mediaTypes.includes('video'));
  });
  ses.setPermissionCheckHandler((_wc, permission) => permission === 'media' || permission === 'speaker-selection');
}

function createWindow(): void {
  const startHidden = process.argv.includes('--hidden');
  win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1000,
    minHeight: 660,
    show: false,
    backgroundColor: '#0a0b0e',
    title: 'CALLDESK PRO',
    icon: iconPath('icon.png'),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? undefined : { color: '#0a0b0e', symbolColor: '#a9adb8', height: 38 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false, // l'audio doit continuer fenêtre réduite
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => {
    if (!startHidden) win?.show();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!isDev || !url.startsWith(process.env.VITE_DEV_SERVER_URL!)) e.preventDefault();
  });
  win.on('close', (e) => {
    if (!quitting && config.settings.minimizeToTray && tray) {
      e.preventDefault();
      win?.hide();
    }
  });
  win.on('closed', () => (win = null));
  if (isDev) win.loadURL(process.env.VITE_DEV_SERVER_URL!);
  else win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  Menu.setApplicationMenu(null);
}

function showWindow(page?: string): void {
  if (!win) createWindow();
  if (win!.isMinimized()) win!.restore();
  win!.show();
  win!.focus();
  if (page) send('navigate', page);
}

function createTray(): void {
  try {
    const img = nativeImage.createFromPath(iconPath('tray.png'));
    tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
    tray.setToolTip('CALLDESK PRO');
    const menu = Menu.buildFromTemplate([
      { label: 'Ouvrir CALLDESK PRO', click: () => showWindow() },
      { label: 'Clavier', click: () => showWindow('dialer') },
      { type: 'separator' },
      {
        label: 'Quitter',
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on('click', () => showWindow());
  } catch (e) {
    logger.info(`Zone de notification indisponible : ${(e as Error).message}`);
  }
}

function updateTray(): void {
  if (!tray) return;
  const s = phone.status;
  const label = phone.isDemo ? 'Mode démonstration' : s.state === 'registered' ? 'En ligne' : s.detail;
  tray.setToolTip(`CALLDESK PRO — ${label}`);
}

function send(channel: string, ...args: unknown[]): void {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
}

function wirePhone(): void {
  phone.on('registration', (s) => {
    send('registration', s);
    updateTray();
    logger.info(`Ligne : ${s.state} — ${s.detail}`);
  });
  phone.on('calls', (c: CallInfo[]) => send('calls', c));
  phone.on('audio', (pcm: Int16Array) => send('audio', pcm));
  phone.on('media', (m) => send('media', m));
  phone.on('historyChanged', () => send('history-changed'));
  phone.on('log', (line: string, verbose: boolean) => {
    if (!verbose) logger.info(line);
    else if (config.settings.sipDebug) logger.debug(line);
  });
  phone.on('incoming', (c: CallInfo) => {
    const who = c.contactName || c.remoteName || (c.number ? prettyNumber(c.number) : 'Numéro masqué');
    if (win) {
      if (!win.isVisible() || win.isMinimized()) win.showInactive();
      win.flashFrame(true);
    }
    if (config.settings.notifications && Notification.isSupported()) {
      const n = new Notification({
        title: c.demo ? 'Appel entrant (démonstration)' : 'Appel entrant',
        body: c.number && who !== prettyNumber(c.number) ? `${who}\n${prettyNumber(c.number)}` : who,
        icon: iconPath('icon.png'),
        silent: true, // la sonnerie est gérée par l'application (périphérique choisi)
        urgency: 'critical',
        timeoutType: 'never',
      });
      n.on('click', () => showWindow());
      n.show();
    }
  });
  phone.on('missed', (c: CallInfo) => {
    win?.flashFrame(false);
    if (!config.settings.notifications || !Notification.isSupported()) return;
    const who = c.contactName || c.remoteName || (c.number ? prettyNumber(c.number) : 'Numéro masqué');
    const n = new Notification({ title: 'Appel manqué', body: who, icon: iconPath('icon.png') });
    n.on('click', () => showWindow('history'));
    n.show();
  });
}

function accountView(): AccountView {
  return { ...config.account, hasPassword: secrets.hasSecret('sip-password') };
}

function registerIpc(): void {
  const handle = (ch: string, fn: (...a: never[]) => unknown) => ipcMain.handle(ch, (_e, ...args) => (fn as (...a: unknown[]) => unknown)(...args));

  handle('account:get', () => accountView());
  handle('account:save', async (cfg: AccountConfig, password: string | null) => {
    config.account = sanitizeAccount(cfg);
    if (typeof password === 'string' && password.length) secrets.setSecret('sip-password', password.slice(0, 256));
    config.save();
    logger.info(`Compte SIP mis à jour (${config.account.username}@${config.account.server}, ${config.account.transport})`);
    await phone.start();
    return accountView();
  });
  handle('account:clear', async () => {
    secrets.setSecret('sip-password', null);
    config.account = sanitizeAccount({ ...config.account, server: '', username: '', authUsername: '', number: '', displayName: '' });
    config.save();
    await phone.start();
  });
  handle('account:reconnect', async () => {
    if (phone.status.state === 'registered' || phone.status.state === 'connecting') await phone.restart();
    else await phone.start();
  });
  handle('account:status', () => phone.status);

  handle('settings:get', () => config.settings);

  // Sonnerie personnelle : le fichier choisi est copié dans le dossier de l'application
  // (il reste disponible même si l'original est déplacé ou supprimé).
  const RINGTONE_EXT = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'webm'];
  const customRingtoneFile = () => {
    const dir = app.getPath('userData');
    const f = fs.readdirSync(dir).find((n) => /^sonnerie-perso\.[a-z0-9]+$/.test(n));
    return f ? path.join(dir, f) : null;
  };
  handle('ringtone:choose', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Choisir un fichier de sonnerie',
      filters: [{ name: 'Fichiers audio', extensions: RINGTONE_EXT }],
      properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    const src = r.filePaths[0];
    const ext = path.extname(src).slice(1).toLowerCase();
    if (!RINGTONE_EXT.includes(ext)) return { ok: false, error: 'Format non pris en charge (MP3, WAV, OGG, M4A, AAC, FLAC).' };
    const size = fs.statSync(src).size;
    if (size > 15 * 1024 * 1024) return { ok: false, error: 'Fichier trop volumineux (15 Mo maximum).' };
    if (size === 0) return { ok: false, error: 'Fichier vide.' };
    const old = customRingtoneFile();
    if (old) fs.rmSync(old, { force: true });
    fs.copyFileSync(src, path.join(app.getPath('userData'), `sonnerie-perso.${ext}`));
    config.settings = sanitizeSettings({ ...config.settings, customRingtoneName: path.basename(src).slice(0, 120) }, { ringtone: 'custom' });
    config.save();
    logger.info(`Sonnerie personnelle importée (${Math.round(size / 1024)} Ko)`);
    return { ok: true, settings: config.settings };
  });
  handle('ringtone:data', () => {
    const f = customRingtoneFile();
    return f ? new Uint8Array(fs.readFileSync(f)) : null;
  });
  handle('settings:save', async (patch: Partial<AppSettings>) => {
    const prevMode = config.settings.mode;
    config.settings = sanitizeSettings(config.settings, patch);
    config.save();
    if (patch.launchAtStartup !== undefined) applyLoginItem();
    if (patch.historyRetentionDays !== undefined) {
      db.purgeOlderThan(config.settings.historyRetentionDays);
      send('history-changed');
    }
    if (config.settings.mode !== prevMode) {
      logger.info(`Mode : ${config.settings.mode === 'demo' ? 'démonstration' : 'réel'}`);
      await phone.start();
      updateTray();
    }
    return config.settings;
  });
  handle('security:info', () => ({ encryptionAvailable: secrets.available, backend: secrets.backend }));

  handle('call:dial', (n: string) => phone.dial(String(n ?? '')));
  handle('call:answer', (id: string) => {
    win?.flashFrame(false);
    phone.answer(id);
  });
  handle('call:reject', (id: string) => {
    win?.flashFrame(false);
    phone.reject(id);
  });
  handle('call:hangup', (id: string) => phone.hangup(id));
  handle('call:mute', (id: string, m: boolean) => phone.setMute(id, !!m));
  handle('call:hold', (id: string, h: boolean) => phone.setHold(id, !!h));
  handle('call:dtmf', (id: string, d: string) => phone.sendDtmf(id, String(d)));
  handle('call:list', () => phone.getCalls());
  handle('demo:incoming', () => phone.simulateIncoming());

  ipcMain.on('audio:frame', (_e, frame: unknown) => {
    const pcm = toInt16(frame);
    if (pcm && pcm.length === 160) phone.pushAudio(pcm);
  });

  handle('contacts:list', (s?: string) => db.listContacts(s));
  handle('contacts:save', (c: ContactInput, id?: number) => db.saveContact(c, id));
  handle('contacts:delete', (id: number) => db.deleteContact(id));
  handle('contacts:export', async () => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Exporter les contacts',
      defaultPath: 'contacts-calldesk.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (r.canceled || !r.filePath) return { ok: false };
    fs.writeFileSync(r.filePath, '﻿' + contactsToCsv(db.listContacts()), 'utf8');
    return { ok: true, path: r.filePath };
  });
  handle('contacts:import', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Importer des contacts (CSV)',
      filters: [{ name: 'CSV', extensions: ['csv', 'txt'] }],
      properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return { ok: false, count: 0 };
    const list = csvToContacts(fs.readFileSync(r.filePaths[0], 'utf8'));
    let count = 0;
    for (const c of list) {
      try {
        db.saveContact(c);
        count++;
      } catch {
        /* ligne invalide ignorée */
      }
    }
    return { ok: true, count };
  });

  handle('history:list', (q: HistoryQuery) => db.listHistory(q ?? {}));
  handle('history:delete', (id: string) => {
    db.deleteCall(id);
    send('history-changed');
  });
  handle('history:clear', () => {
    db.clearHistory();
    send('history-changed');
  });
  handle('stats:get', () => db.stats(phone.isDemo));

  ipcMain.on('window:show', () => showWindow());
  handle('app:version', () => app.getVersion());
  handle('app:logs', () => shell.openPath(logger.dir));
  handle('app:external', (url: string) => {
    if (/^https:\/\/[^\s]+$/.test(url)) return shell.openExternal(url);
  });
}

function toInt16(frame: unknown): Int16Array | null {
  if (frame instanceof Int16Array) return frame;
  if (frame instanceof Uint8Array) return new Int16Array(frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength));
  if (frame instanceof ArrayBuffer) return new Int16Array(frame);
  return null;
}

function applyLoginItem(): void {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  app.setLoginItemSettings({ openAtLogin: config.settings.launchAtStartup, args: ['--hidden'] });
}

/** Reconnexion automatique sur changement de réseau ou sortie de veille. */
function watchNetwork(): void {
  const fingerprint = () =>
    Object.values(os.networkInterfaces())
      .flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal)
      .map((i) => i!.address)
      .sort()
      .join(',');
  let last = fingerprint();
  setInterval(() => {
    const now = fingerprint();
    if (now !== last) {
      last = now;
      logger.info(`Changement de réseau détecté (${now || 'aucune adresse'}) : reconnexion.`);
      if (now) phone.restart();
    }
  }, 5000);
  powerMonitor.on('resume', () => {
    logger.info('Sortie de veille : reconnexion.');
    setTimeout(() => phone.restart(), 2000);
  });
}

app.on('before-quit', (e) => {
  if (!phone || (quitting && (app as unknown as { __done?: boolean }).__done)) return;
  quitting = true;
  e.preventDefault();
  const finish = () => {
    (app as unknown as { __done?: boolean }).__done = true;
    try {
      db.close();
    } catch {
      /* déjà fermé */
    }
    app.quit();
  };
  Promise.race([phone.stop(), new Promise((r) => setTimeout(r, 2500))]).finally(finish);
});

app.on('window-all-closed', () => {
  if (!tray || !config?.settings.minimizeToTray) app.quit();
});
