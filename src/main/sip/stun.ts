// Client STUN minimal (RFC 5389) : découverte de l'adresse publique pour le NAT.
import dgram from 'node:dgram';
import { randomBytes } from 'node:crypto';

const MAGIC = 0x2112a442;

export function buildBindingRequest(): { packet: Buffer; tid: Buffer } {
  const tid = randomBytes(12);
  const packet = Buffer.alloc(20);
  packet.writeUInt16BE(0x0001, 0);
  packet.writeUInt16BE(0, 2);
  packet.writeUInt32BE(MAGIC, 4);
  tid.copy(packet, 8);
  return { packet, tid };
}

export function isStunPacket(b: Buffer): boolean {
  return b.length >= 20 && (b[0] & 0xc0) === 0 && b.readUInt32BE(4) === MAGIC;
}

export function parseBindingResponse(b: Buffer, tid?: Buffer): { address: string; port: number } | null {
  if (!isStunPacket(b) || b.readUInt16BE(0) !== 0x0101) return null;
  if (tid && !b.subarray(8, 20).equals(tid)) return null;
  const len = b.readUInt16BE(2);
  let off = 20;
  let mapped: { address: string; port: number } | null = null;
  while (off + 4 <= 20 + len && off + 4 <= b.length) {
    const type = b.readUInt16BE(off);
    const alen = b.readUInt16BE(off + 2);
    const v = b.subarray(off + 4, off + 4 + alen);
    if ((type === 0x0020 || type === 0x8020) && v[1] === 0x01) {
      const port = v.readUInt16BE(2) ^ (MAGIC >>> 16);
      const ip = (v.readUInt32BE(4) ^ MAGIC) >>> 0;
      return { address: [ip >>> 24, (ip >> 16) & 255, (ip >> 8) & 255, ip & 255].join('.'), port };
    }
    if (type === 0x0001 && v[1] === 0x01) {
      mapped = { address: `${v[4]}.${v[5]}.${v[6]}.${v[7]}`, port: v.readUInt16BE(2) };
    }
    off += 4 + alen + ((4 - (alen % 4)) % 4);
  }
  return mapped;
}

/** Interroge un serveur STUN depuis un socket existant (ex. le socket RTP). */
export function stunQuery(
  socket: dgram.Socket,
  server: { host: string; port: number },
  timeoutMs = 1500,
): Promise<{ address: string; port: number } | null> {
  return new Promise((resolve) => {
    const { packet, tid } = buildBindingRequest();
    let done = false;
    const onMsg = (msg: Buffer) => {
      const r = parseBindingResponse(msg, tid);
      if (r && !done) {
        done = true;
        cleanup();
        resolve(r);
      }
    };
    const cleanup = () => {
      socket.off('message', onMsg);
      clearTimeout(t1);
      clearTimeout(t2);
    };
    socket.on('message', onMsg);
    const send = () => socket.send(packet, server.port, server.host, () => undefined);
    send();
    const t1 = setTimeout(send, timeoutMs / 3);
    const t2 = setTimeout(() => {
      if (!done) {
        done = true;
        cleanup();
        resolve(null);
      }
    }, timeoutMs);
  });
}

export function parseHostPort(s: string, defPort: number): { host: string; port: number } {
  s = s.trim().replace(/^(stun|sip|sips):/i, '');
  const m6 = /^\[([^\]]+)\](?::(\d+))?$/.exec(s);
  if (m6) return { host: m6[1], port: m6[2] ? parseInt(m6[2], 10) : defPort };
  const i = s.lastIndexOf(':');
  if (i > 0 && /^\d+$/.test(s.slice(i + 1))) return { host: s.slice(0, i), port: parseInt(s.slice(i + 1), 10) };
  return { host: s, port: defPort };
}
