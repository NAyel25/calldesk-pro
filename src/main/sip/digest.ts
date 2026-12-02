// Authentification Digest HTTP/SIP (RFC 2617, RFC 7616, RFC 8760).
import { createHash, randomBytes } from 'node:crypto';

export interface Challenge {
  realm: string;
  nonce: string;
  opaque?: string;
  algorithm: string;
  qop?: string;
  stale?: boolean;
}

export function parseChallenge(header: string): Challenge | null {
  const m = /^\s*Digest\s+(.*)$/is.exec(header);
  if (!m) return null;
  const params: Record<string, string> = {};
  const re = /([a-zA-Z0-9_-]+)\s*=\s*("([^"\\]|\\.)*"|[^,\s]+)/g;
  let mm: RegExpExecArray | null;
  while ((mm = re.exec(m[1]))) {
    let v = mm[2];
    if (v.startsWith('"')) v = v.slice(1, -1).replace(/\\(.)/g, '$1');
    params[mm[1].toLowerCase()] = v;
  }
  if (!params.nonce) return null;
  return {
    realm: params.realm ?? '',
    nonce: params.nonce,
    opaque: params.opaque,
    algorithm: (params.algorithm ?? 'MD5').toUpperCase(),
    qop: params.qop,
    stale: params.stale?.toLowerCase() === 'true',
  };
}

function hashFn(alg: string): (s: string) => string {
  const base = alg.replace(/-SESS$/, '');
  const name = base === 'SHA-256' ? 'sha256' : base === 'SHA-512-256' ? 'sha512-256' : 'md5';
  return (s: string) => createHash(name).update(s, 'utf8').digest('hex');
}

export function isSupportedAlgorithm(alg: string): boolean {
  return ['MD5', 'MD5-SESS', 'SHA-256', 'SHA-256-SESS', 'SHA-512-256', 'SHA-512-256-SESS'].includes(alg.toUpperCase());
}

export interface DigestParams {
  username: string;
  password: string;
  method: string;
  uri: string;
  body?: string;
  nc: number;
  cnonce?: string;
}

/** Construit la valeur des en-têtes Authorization / Proxy-Authorization. */
export function buildAuthorization(ch: Challenge, p: DigestParams): string {
  const H = hashFn(ch.algorithm);
  const cnonce = p.cnonce ?? randomBytes(8).toString('hex');
  const qops = (ch.qop ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const qop = qops.includes('auth') ? 'auth' : qops.includes('auth-int') ? 'auth-int' : undefined;
  const nc = p.nc.toString(16).padStart(8, '0');

  let ha1 = H(`${p.username}:${ch.realm}:${p.password}`);
  if (ch.algorithm.endsWith('-SESS')) ha1 = H(`${ha1}:${ch.nonce}:${cnonce}`);
  const ha2 = qop === 'auth-int' ? H(`${p.method}:${p.uri}:${H(p.body ?? '')}`) : H(`${p.method}:${p.uri}`);
  const response = qop ? H(`${ha1}:${ch.nonce}:${nc}:${cnonce}:${qop}:${ha2}`) : H(`${ha1}:${ch.nonce}:${ha2}`);

  const parts = [
    `username="${p.username.replace(/"/g, '\\"')}"`,
    `realm="${ch.realm}"`,
    `nonce="${ch.nonce}"`,
    `uri="${p.uri}"`,
    `response="${response}"`,
    `algorithm=${ch.algorithm}`,
  ];
  if (ch.opaque !== undefined) parts.push(`opaque="${ch.opaque}"`);
  if (qop) parts.push(`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  return 'Digest ' + parts.join(', ');
}
