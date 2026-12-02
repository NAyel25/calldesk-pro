// Base SQLite (sql.js / WebAssembly, sans module natif) chiffrée sur disque en AES-256-GCM.
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database as SqlDb } from 'sql.js';
import type { CallRecord, Contact, ContactInput, DashboardStats, HistoryQuery } from '../shared/types';
import { numberKey } from '../shared/phone';
import { decrypt, encrypt, writeAtomic } from './secure';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  phone2 TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY,
  direction TEXT NOT NULL,
  number TEXT NOT NULL,
  name TEXT,
  started_at INTEGER NOT NULL,
  answered_at INTEGER,
  ended_at INTEGER,
  duration INTEGER NOT NULL DEFAULT 0,
  outcome TEXT NOT NULL,
  reason TEXT,
  demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS calls_started ON calls(started_at DESC);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
`;

type Row = Record<string, unknown>;

export class AppDatabase {
  private db!: SqlDb;
  private file: string;
  private saveTimer: NodeJS.Timeout | null = null;
  private nameCache = new Map<string, string>();

  private constructor(dir: string, private key: Buffer) {
    this.file = path.join(dir, 'calldesk.db.enc');
  }

  static async open(dir: string, key: Buffer, wasmPath: string): Promise<AppDatabase> {
    const SQL = await initSqlJs({ wasmBinary: fs.readFileSync(wasmPath) as unknown as ArrayBuffer });
    const inst = new AppDatabase(dir, key);
    let data: Uint8Array | undefined;
    if (fs.existsSync(inst.file)) {
      try {
        data = decrypt(key, fs.readFileSync(inst.file));
      } catch (e) {
        // Fichier corrompu ou clé perdue : on le met de côté plutôt que de l'écraser.
        const backup = inst.file + `.illisible-${Date.now()}`;
        fs.renameSync(inst.file, backup);
        console.error('Base illisible, sauvegardée sous', backup, e);
      }
    }
    inst.db = new SQL.Database(data);
    inst.db.run('PRAGMA foreign_keys = ON;');
    inst.db.exec(SCHEMA);
    inst.rebuildCache();
    return inst;
  }

  private all(sql: string, params: unknown[] = []): Row[] {
    const st = this.db.prepare(sql);
    st.bind(params as never);
    const out: Row[] = [];
    while (st.step()) out.push(st.getAsObject() as Row);
    st.free();
    return out;
  }

  private run(sql: string, params: unknown[] = []): void {
    this.db.run(sql, params as never);
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 300);
  }

  flush(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const bytes = Buffer.from(this.db.export());
    writeAtomic(this.file, encrypt(this.key, bytes), 0o600);
  }

  // ───────────── Contacts ─────────────

  private rebuildCache(): void {
    this.nameCache.clear();
    for (const r of this.all('SELECT name, phone, phone2 FROM contacts')) {
      for (const p of [r.phone, r.phone2] as string[]) if (p) this.nameCache.set(numberKey(p), r.name as string);
    }
  }

  findName(number: string): string | undefined {
    if (!number) return undefined;
    return this.nameCache.get(numberKey(number));
  }

  listContacts(search?: string): Contact[] {
    const q = `%${(search ?? '').trim()}%`;
    const digits = (search ?? '').replace(/\D/g, '');
    const rows = this.all(
      `SELECT * FROM contacts WHERE name LIKE ? OR company LIKE ? OR email LIKE ? OR (? <> '' AND (REPLACE(REPLACE(phone,' ',''),'.','') LIKE ? OR REPLACE(REPLACE(phone2,' ',''),'.','') LIKE ?))
       ORDER BY favorite DESC, name COLLATE NOCASE ASC`,
      [q, q, q, digits, `%${digits}%`, `%${digits}%`],
    );
    return rows.map(toContact);
  }

  saveContact(c: ContactInput, id?: number): Contact {
    const vals = [c.name.trim(), c.company.trim(), c.phone.trim(), c.phone2.trim(), c.email.trim(), c.notes, c.favorite ? 1 : 0];
    if (!vals[0]) throw new Error('Le nom du contact est obligatoire');
    if (!vals[2] && !vals[3]) throw new Error('Au moins un numéro est obligatoire');
    if (id) {
      this.run('UPDATE contacts SET name=?, company=?, phone=?, phone2=?, email=?, notes=?, favorite=? WHERE id=?', [...vals, id]);
    } else {
      this.run('INSERT INTO contacts (name, company, phone, phone2, email, notes, favorite, created_at) VALUES (?,?,?,?,?,?,?,?)', [...vals, Date.now()]);
      id = this.all('SELECT last_insert_rowid() AS id')[0].id as number;
    }
    this.rebuildCache();
    return toContact(this.all('SELECT * FROM contacts WHERE id=?', [id])[0]);
  }

  deleteContact(id: number): void {
    this.run('DELETE FROM contacts WHERE id=?', [id]);
    this.rebuildCache();
  }

  // ───────────── Historique ─────────────

  addCall(r: CallRecord): void {
    this.run(
      `INSERT OR REPLACE INTO calls (id, direction, number, name, started_at, answered_at, ended_at, duration, outcome, reason, demo)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [r.id, r.direction, r.number, r.name, r.startedAt, r.answeredAt, r.endedAt, r.duration, r.outcome, r.reason, r.demo ? 1 : 0],
    );
  }

  listHistory(q: HistoryQuery): CallRecord[] {
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.filter === 'incoming') where.push("direction='incoming'");
    if (q.filter === 'outgoing') where.push("direction='outgoing'");
    if (q.filter === 'missed') where.push("outcome='missed'");
    if (q.search?.trim()) {
      where.push('(number LIKE ? OR name LIKE ?)');
      params.push(`%${q.search.replace(/\s/g, '')}%`, `%${q.search.trim()}%`);
    }
    params.push(Math.min(q.limit ?? 500, 5000));
    const rows = this.all(`SELECT * FROM calls ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY started_at DESC LIMIT ?`, params);
    return rows.map((r) => ({
      id: r.id as string,
      direction: r.direction as CallRecord['direction'],
      number: r.number as string,
      name: (this.findName(r.number as string) ?? (r.name as string | null)) || null,
      startedAt: r.started_at as number,
      answeredAt: (r.answered_at as number | null) ?? null,
      endedAt: (r.ended_at as number | null) ?? null,
      duration: r.duration as number,
      outcome: r.outcome as CallRecord['outcome'],
      reason: (r.reason as string | null) ?? null,
      demo: !!r.demo,
    }));
  }

  deleteCall(id: string): void {
    this.run('DELETE FROM calls WHERE id=?', [id]);
  }

  clearHistory(): void {
    this.run('DELETE FROM calls');
  }

  purgeOlderThan(days: number): void {
    if (days > 0) this.run('DELETE FROM calls WHERE started_at < ?', [Date.now() - days * 86400000]);
  }

  stats(includeDemo: boolean): DashboardStats {
    const demoFilter = includeDemo ? '' : 'AND demo=0';
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const today = startOfDay.getTime();
    const weekStart = today - 6 * 86400000;
    const agg = (from: number) =>
      this.all(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN outcome='answered' THEN 1 ELSE 0 END) AS answered,
                SUM(CASE WHEN outcome='missed' THEN 1 ELSE 0 END) AS missed,
                COALESCE(SUM(duration),0) AS duration,
                SUM(CASE WHEN direction='outgoing' THEN 1 ELSE 0 END) AS outgoing,
                SUM(CASE WHEN direction='incoming' THEN 1 ELSE 0 END) AS incoming
         FROM calls WHERE started_at >= ? ${demoFilter}`,
        [from],
      )[0];
    const t = agg(today);
    const w = agg(weekStart);
    const avg = this.all(`SELECT COALESCE(AVG(duration),0) AS a FROM calls WHERE outcome='answered' AND duration>0 ${demoFilter}`)[0].a as number;
    const days: DashboardStats['days'] = [];
    for (let i = 6; i >= 0; i--) {
      const from = today - i * 86400000;
      const r = this.all(
        `SELECT SUM(CASE WHEN direction='outgoing' THEN 1 ELSE 0 END) AS o,
                SUM(CASE WHEN direction='incoming' AND outcome<>'missed' THEN 1 ELSE 0 END) AS i,
                SUM(CASE WHEN outcome='missed' THEN 1 ELSE 0 END) AS m
         FROM calls WHERE started_at >= ? AND started_at < ? ${demoFilter}`,
        [from, from + 86400000],
      )[0];
      days.push({ date: new Date(from).toISOString().slice(0, 10), outgoing: (r.o as number) ?? 0, incoming: (r.i as number) ?? 0, missed: (r.m as number) ?? 0 });
    }
    const top = this.all(
      `SELECT number, MAX(name) AS name, COUNT(*) AS c FROM calls WHERE number <> '' ${demoFilter} GROUP BY number ORDER BY c DESC LIMIT 5`,
    ).map((r) => ({ number: r.number as string, name: this.findName(r.number as string) ?? ((r.name as string) || null), count: r.c as number }));
    const n = (v: unknown) => (v as number) ?? 0;
    return {
      today: { total: n(t.total), answered: n(t.answered), missed: n(t.missed), duration: n(t.duration) },
      week: { total: n(w.total), answered: n(w.answered), missed: n(w.missed), duration: n(w.duration), outgoing: n(w.outgoing), incoming: n(w.incoming) },
      averageDuration: Math.round(avg),
      days,
      topContacts: top,
    };
  }

  close(): void {
    this.flush();
    this.db.close();
  }
}

function toContact(r: Row): Contact {
  return {
    id: r.id as number,
    name: r.name as string,
    company: r.company as string,
    phone: r.phone as string,
    phone2: r.phone2 as string,
    email: r.email as string,
    notes: r.notes as string,
    favorite: !!r.favorite,
    createdAt: r.created_at as number,
  };
}
