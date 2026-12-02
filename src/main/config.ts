// Paramètres de l'application et du compte SIP (les mots de passe sont stockés à part, chiffrés).
import fs from 'node:fs';
import path from 'node:path';
import type { AccountConfig, AppSettings } from '../shared/types';
import { writeAtomic } from './secure';

export const DEFAULT_ACCOUNT: AccountConfig = {
  displayName: '',
  server: '',
  outboundProxy: '',
  username: '',
  authUsername: '',
  number: '',
  transport: 'udp',
  localPort: 0,
  expires: 300,
  stunServer: 'stun.l.google.com:19302',
  dialFormat: 'raw',
  countryCode: '33',
  rtpPortMin: 10000,
  rtpPortMax: 20000,
  enabled: true,
};

export const DEFAULT_SETTINGS: AppSettings = {
  mode: 'real',
  inputDeviceId: 'default',
  outputDeviceId: 'default',
  ringDeviceId: 'default',
  speakerVolume: 1,
  micVolume: 1,
  ringVolume: 0.8,
  ringtone: 'trille',
  customRingtoneName: '',
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  notifications: true,
  minimizeToTray: true,
  launchAtStartup: false,
  historyRetentionDays: 0,
  sipDebug: false,
};

export class ConfigStore {
  private file: string;
  account: AccountConfig;
  settings: AppSettings;

  constructor(dir: string) {
    this.file = path.join(dir, 'config.json');
    let raw: { account?: Partial<AccountConfig>; settings?: Partial<AppSettings> } = {};
    try {
      raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      /* première exécution */
    }
    this.account = { ...DEFAULT_ACCOUNT, ...(raw.account ?? {}) };
    this.settings = { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) };
  }

  save(): void {
    writeAtomic(this.file, JSON.stringify({ account: this.account, settings: this.settings }, null, 2), 0o600);
  }
}

/** Valide et nettoie une configuration de compte provenant de l'interface. */
export function sanitizeAccount(input: Partial<AccountConfig>): AccountConfig {
  const str = (v: unknown, max = 256) => String(v ?? '').trim().slice(0, max);
  const int = (v: unknown, min: number, max: number, def: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= min && n <= max ? n : def;
  };
  const transport = ['udp', 'tcp', 'tls'].includes(String(input.transport)) ? (input.transport as AccountConfig['transport']) : 'udp';
  const dialFormat = ['raw', 'e164', 'intl00'].includes(String(input.dialFormat)) ? (input.dialFormat as AccountConfig['dialFormat']) : 'raw';
  const server = str(input.server).replace(/^sips?:/i, '').replace(/\/.*$/, '');
  const a: AccountConfig = {
    displayName: str(input.displayName, 64).replace(/["\r\n]/g, ''),
    server,
    outboundProxy: str(input.outboundProxy).replace(/^sips?:/i, '').replace(/;.*$/, ''),
    username: str(input.username, 128).replace(/^sips?:/i, '').replace(/@.*$/, ''),
    authUsername: str(input.authUsername, 128),
    number: str(input.number, 32),
    transport,
    localPort: int(input.localPort, 0, 65535, 0),
    expires: int(input.expires, 60, 3600, 300),
    stunServer: str(input.stunServer),
    dialFormat,
    countryCode: str(input.countryCode, 4).replace(/\D/g, '') || '33',
    rtpPortMin: int(input.rtpPortMin, 1024, 65000, 10000),
    rtpPortMax: int(input.rtpPortMax, 1030, 65535, 20000),
    enabled: input.enabled !== false,
  };
  if (a.rtpPortMax - a.rtpPortMin < 10) a.rtpPortMax = a.rtpPortMin + 100;
  if (/[\s<>"]/.test(a.server) || /[\s<>"]/.test(a.username)) throw new Error('Caractères invalides dans le serveur ou l’identifiant');
  return a;
}

export const RINGTONE_IDS = ['trille', 'classique', 'carillon', 'marimba', 'douce', 'numerique', 'pulsation', 'custom'];

export function sanitizeSettings(cur: AppSettings, patch: Partial<AppSettings>): AppSettings {
  const out = { ...cur };
  const clamp = (v: unknown, min: number, max: number, def: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };
  if (patch.mode === 'real' || patch.mode === 'demo') out.mode = patch.mode;
  for (const k of ['inputDeviceId', 'outputDeviceId', 'ringDeviceId'] as const) if (typeof patch[k] === 'string') out[k] = patch[k]!.slice(0, 256);
  if (patch.speakerVolume !== undefined) out.speakerVolume = clamp(patch.speakerVolume, 0, 1.5, 1);
  if (patch.micVolume !== undefined) out.micVolume = clamp(patch.micVolume, 0, 1.5, 1);
  if (patch.ringVolume !== undefined) out.ringVolume = clamp(patch.ringVolume, 0, 1, 0.8);
  for (const k of ['echoCancellation', 'noiseSuppression', 'autoGainControl', 'notifications', 'minimizeToTray', 'launchAtStartup', 'sipDebug'] as const) {
    if (typeof patch[k] === 'boolean') out[k] = patch[k]!;
  }
  if (typeof patch.ringtone === 'string' && RINGTONE_IDS.includes(patch.ringtone)) {
    // « custom » n'est accepté que si un fichier a été importé.
    if (patch.ringtone !== 'custom' || out.customRingtoneName) out.ringtone = patch.ringtone;
  }
  if (patch.historyRetentionDays !== undefined) out.historyRetentionDays = Math.round(clamp(patch.historyRetentionDays, 0, 3650, 0));
  return out;
}
