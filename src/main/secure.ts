// Stockage sécurisé : secrets chiffrés via l'API Windows DPAPI (Electron safeStorage)
// et chiffrement AES-256-GCM des données personnelles (contacts, historique).
import { safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const MAGIC = Buffer.from('CDP1');

export class SecretBox {
  private file: string;
  private keyFile: string;
  private secrets: Record<string, string> = {};

  constructor(dir: string) {
    this.file = path.join(dir, 'secrets.json');
    this.keyFile = path.join(dir, 'data.key');
    try {
      this.secrets = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      this.secrets = {};
    }
  }

  get available(): boolean {
    return safeStorage.isEncryptionAvailable();
  }

  get backend(): string {
    if (!this.available) return 'indisponible (stockage local non chiffré par le système)';
    if (process.platform === 'win32') return 'Windows DPAPI (lié à votre session Windows)';
    if (process.platform === 'darwin') return 'Trousseau macOS';
    return typeof safeStorage.getSelectedStorageBackend === 'function' ? safeStorage.getSelectedStorageBackend() : 'trousseau système';
  }

  private protect(data: Buffer): string {
    if (this.available) return 'dpapi:' + safeStorage.encryptString(data.toString('base64')).toString('base64');
    return 'plain:' + data.toString('base64');
  }

  private unprotect(v: string): Buffer | null {
    try {
      if (v.startsWith('dpapi:')) return Buffer.from(safeStorage.decryptString(Buffer.from(v.slice(6), 'base64')), 'base64');
      if (v.startsWith('plain:')) return Buffer.from(v.slice(6), 'base64');
    } catch {
      /* secret illisible (profil Windows différent) */
    }
    return null;
  }

  setSecret(name: string, value: string | null): void {
    if (value === null) delete this.secrets[name];
    else this.secrets[name] = this.protect(Buffer.from(value, 'utf8'));
    writeAtomic(this.file, JSON.stringify(this.secrets), 0o600);
  }

  getSecret(name: string): string | null {
    const v = this.secrets[name];
    if (!v) return null;
    return this.unprotect(v)?.toString('utf8') ?? null;
  }

  hasSecret(name: string): boolean {
    return !!this.secrets[name];
  }

  /** Clé AES-256 des données, générée une fois et protégée par le système. */
  dataKey(): Buffer {
    try {
      const raw = fs.readFileSync(this.keyFile, 'utf8');
      const k = this.unprotect(raw);
      if (k && k.length === 32) {
        // Mise à niveau : si le chiffrement système est devenu disponible, on re-protège la clé.
        if (raw.startsWith('plain:') && this.available) writeAtomic(this.keyFile, this.protect(k), 0o600);
        return k;
      }
    } catch {
      /* première exécution */
    }
    const key = randomBytes(32);
    writeAtomic(this.keyFile, this.protect(key), 0o600);
    return key;
  }
}

export function encrypt(key: Buffer, data: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), enc]);
}

export function decrypt(key: Buffer, blob: Buffer): Buffer {
  if (!blob.subarray(0, 4).equals(MAGIC)) throw new Error('Format de fichier inconnu');
  const iv = blob.subarray(4, 16);
  const tag = blob.subarray(16, 32);
  const d = createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(blob.subarray(32)), d.final()]);
}

export function writeAtomic(file: string, data: string | Buffer, mode = 0o644): void {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, data, { mode });
  fs.renameSync(tmp, file);
}
