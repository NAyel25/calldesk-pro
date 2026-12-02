import { randomBytes } from 'node:crypto';

// Analyse et sérialisation des messages SIP (RFC 3261).

const COMPACT: Record<string, string> = {
  v: 'via',
  f: 'from',
  t: 'to',
  i: 'call-id',
  m: 'contact',
  l: 'content-length',
  c: 'content-type',
  k: 'supported',
  e: 'content-encoding',
  s: 'subject',
  o: 'event',
  u: 'allow-events',
};

const CANONICAL: Record<string, string> = {
  via: 'Via',
  from: 'From',
  to: 'To',
  'call-id': 'Call-ID',
  cseq: 'CSeq',
  contact: 'Contact',
  'content-length': 'Content-Length',
  'content-type': 'Content-Type',
  'max-forwards': 'Max-Forwards',
  'www-authenticate': 'WWW-Authenticate',
  'proxy-authenticate': 'Proxy-Authenticate',
  authorization: 'Authorization',
  'proxy-authorization': 'Proxy-Authorization',
  'record-route': 'Record-Route',
  route: 'Route',
  'user-agent': 'User-Agent',
  'p-asserted-identity': 'P-Asserted-Identity',
  'remote-party-id': 'Remote-Party-ID',
  'min-expires': 'Min-Expires',
};

/** En-têtes pouvant contenir plusieurs valeurs séparées par des virgules. */
const MULTI = new Set(['via', 'route', 'record-route', 'contact', 'allow', 'supported']);

export function normName(name: string): string {
  const l = name.trim().toLowerCase();
  return COMPACT[l] ?? l;
}

export function canonicalName(name: string): string {
  const n = normName(name);
  return CANONICAL[n] ?? n.replace(/(^|-)([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
}

export class SipMessage {
  isRequest = true;
  method = '';
  uri = '';
  status = 0;
  reason = '';
  headers: Array<[string, string]> = [];
  body = '';

  static request(method: string, uri: string): SipMessage {
    const m = new SipMessage();
    m.isRequest = true;
    m.method = method;
    m.uri = uri;
    return m;
  }

  static response(status: number, reason: string): SipMessage {
    const m = new SipMessage();
    m.isRequest = false;
    m.status = status;
    m.reason = reason;
    return m;
  }

  get(name: string): string | undefined {
    const n = normName(name);
    for (const [k, v] of this.headers) if (normName(k) === n) return v;
    return undefined;
  }

  /** Toutes les valeurs, en éclatant les listes séparées par des virgules. */
  getAll(name: string): string[] {
    const n = normName(name);
    const out: string[] = [];
    for (const [k, v] of this.headers) {
      if (normName(k) !== n) continue;
      if (MULTI.has(n)) out.push(...splitList(v));
      else out.push(v);
    }
    return out;
  }

  set(name: string, value: string): this {
    this.remove(name);
    this.headers.push([canonicalName(name), value]);
    return this;
  }

  add(name: string, value: string): this {
    this.headers.push([canonicalName(name), value]);
    return this;
  }

  /** Insère un en-tête en première position (utile pour Via). */
  prepend(name: string, value: string): this {
    this.headers.unshift([canonicalName(name), value]);
    return this;
  }

  remove(name: string): this {
    const n = normName(name);
    this.headers = this.headers.filter(([k]) => normName(k) !== n);
    return this;
  }

  cseq(): { seq: number; method: string } {
    const v = this.get('cseq') ?? '0 UNKNOWN';
    const [s, m] = v.trim().split(/\s+/);
    return { seq: parseInt(s, 10) || 0, method: (m ?? '').toUpperCase() };
  }

  callId(): string {
    return this.get('call-id') ?? '';
  }

  topVia(): string {
    return this.getAll('via')[0] ?? '';
  }

  branch(): string {
    return paramOf(this.topVia(), 'branch') ?? '';
  }

  toString(): string {
    const lines: string[] = [];
    lines.push(this.isRequest ? `${this.method} ${this.uri} SIP/2.0` : `SIP/2.0 ${this.status} ${this.reason}`);
    for (const [k, v] of this.headers) {
      if (normName(k) === 'content-length') continue;
      lines.push(`${canonicalName(k)}: ${v}`);
    }
    lines.push(`Content-Length: ${Buffer.byteLength(this.body, 'utf8')}`);
    return lines.join('\r\n') + '\r\n\r\n' + this.body;
  }

  clone(): SipMessage {
    const m = new SipMessage();
    Object.assign(m, this);
    m.headers = this.headers.map(([k, v]) => [k, v]);
    return m;
  }
}

/** Découpe une liste d'en-têtes en respectant guillemets et chevrons. */
export function splitList(v: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuote = false;
  let inAngle = false;
  for (let i = 0; i < v.length; i++) {
    const ch = v[i];
    if (ch === '"' && v[i - 1] !== '\\') inQuote = !inQuote;
    else if (!inQuote && ch === '<') inAngle = true;
    else if (!inQuote && ch === '>') inAngle = false;
    if (ch === ',' && !inQuote && !inAngle) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Lit un paramètre ";nom=valeur" (hors de la partie entre chevrons). */
export function paramOf(header: string, name: string): string | undefined {
  const outside = header.replace(/<[^>]*>/g, '');
  const re = new RegExp(`;\\s*${name}\\s*(?:=\\s*("[^"]*"|[^;,\\s]*))?`, 'i');
  const m = re.exec(outside);
  if (!m) return undefined;
  const v = m[1] ?? '';
  return v.startsWith('"') ? v.slice(1, -1) : v;
}

export function parseMessage(raw: string): SipMessage {
  const sep = raw.indexOf('\r\n\r\n');
  const head = sep >= 0 ? raw.slice(0, sep) : raw;
  const body = sep >= 0 ? raw.slice(sep + 4) : '';
  // Dépliage des lignes de continuation.
  const lines = head.replace(/\r\n[ \t]+/g, ' ').split('\r\n');
  const start = lines.shift() ?? '';
  const m = new SipMessage();
  if (start.startsWith('SIP/2.0 ')) {
    const mm = /^SIP\/2\.0\s+(\d{3})\s*(.*)$/.exec(start);
    if (!mm) throw new Error('Ligne de statut SIP invalide');
    m.isRequest = false;
    m.status = parseInt(mm[1], 10);
    m.reason = mm[2];
  } else {
    const mm = /^([A-Za-z]+)\s+(\S+)\s+SIP\/2\.0$/.exec(start.trim());
    if (!mm) throw new Error('Ligne de requête SIP invalide');
    m.isRequest = true;
    m.method = mm[1].toUpperCase();
    m.uri = mm[2];
  }
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    m.headers.push([line.slice(0, idx).trim(), line.slice(idx + 1).trim()]);
  }
  const cl = m.get('content-length');
  m.body = cl !== undefined ? Buffer.from(body, 'utf8').subarray(0, parseInt(cl, 10) || 0).toString('utf8') : body;
  return m;
}

/** Découpeur de flux pour les transports orientés connexion (TCP/TLS). */
export class StreamFramer {
  private buf = Buffer.alloc(0);

  push(chunk: Buffer): string[] {
    this.buf = Buffer.concat([this.buf, chunk]);
    const out: string[] = [];
    for (;;) {
      // Ignorer les CRLF de maintien de connexion.
      let skip = 0;
      while (skip + 1 < this.buf.length && this.buf[skip] === 13 && this.buf[skip + 1] === 10) skip += 2;
      if (skip) this.buf = this.buf.subarray(skip);
      const end = this.buf.indexOf('\r\n\r\n');
      if (end < 0) break;
      const head = this.buf.subarray(0, end).toString('utf8');
      const clm = /^(?:content-length|l)\s*:\s*(\d+)/im.exec(head);
      const len = clm ? parseInt(clm[1], 10) : 0;
      const total = end + 4 + len;
      if (this.buf.length < total) break;
      out.push(this.buf.subarray(0, total).toString('utf8'));
      this.buf = this.buf.subarray(total);
    }
    if (this.buf.length > 1_000_000) this.buf = Buffer.alloc(0); // protection
    return out;
  }
}

export interface SipUri {
  scheme: string;
  user: string;
  host: string;
  port?: number;
  params: string;
}

export function parseUri(uri: string): SipUri {
  const m = /^(sips?|tel):(?:([^@]*)@)?([^;:?>]+|\[[^\]]+\])(?::(\d+))?([^?>]*)/i.exec(uri.trim());
  if (!m) return { scheme: 'sip', user: '', host: uri, params: '' };
  return {
    scheme: m[1].toLowerCase(),
    user: decodeURIComponent(m[2] ?? '').split(';')[0],
    host: m[3],
    port: m[4] ? parseInt(m[4], 10) : undefined,
    params: m[5] ?? '',
  };
}

export interface NameAddr {
  display: string;
  uri: string;
  params: string; // paramètres d'en-tête après l'adresse (ex: ;tag=...)
}

export function parseNameAddr(v: string): NameAddr {
  v = v.trim();
  const lt = v.indexOf('<');
  if (lt >= 0) {
    const gt = v.indexOf('>', lt);
    let display = v.slice(0, lt).trim();
    if (display.startsWith('"') && display.endsWith('"')) display = display.slice(1, -1).replace(/\\"/g, '"');
    return { display, uri: v.slice(lt + 1, gt), params: v.slice(gt + 1) };
  }
  const semi = v.indexOf(';');
  return semi >= 0 ? { display: '', uri: v.slice(0, semi), params: v.slice(semi) } : { display: '', uri: v, params: '' };
}

export function tagOf(header: string | undefined): string | undefined {
  if (!header) return undefined;
  return paramOf(header, 'tag');
}

export function randomToken(len = 10): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  const bytes = randomBytes(len);
  for (let i = 0; i < len; i++) s += chars[bytes[i] % chars.length];
  return s;
}

export function newBranch(): string {
  return 'z9hG4bK' + randomToken(16);
}

export const REASONS: Record<number, string> = {
  100: 'Trying',
  180: 'Ringing',
  183: 'Session Progress',
  200: 'OK',
  400: 'Bad Request',
  404: 'Not Found',
  405: 'Method Not Allowed',
  415: 'Unsupported Media Type',
  480: 'Temporarily Unavailable',
  481: 'Call/Transaction Does Not Exist',
  486: 'Busy Here',
  487: 'Request Terminated',
  488: 'Not Acceptable Here',
  491: 'Request Pending',
  500: 'Server Internal Error',
  501: 'Not Implemented',
  603: 'Decline',
};
