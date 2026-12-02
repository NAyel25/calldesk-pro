// Transports SIP : UDP, TCP et TLS, avec résolution DNS (SRV puis A).
import dgram from 'node:dgram';
import net from 'node:net';
import tls from 'node:tls';
import dns from 'node:dns/promises';
import { EventEmitter } from 'node:events';
import type { TransportKind } from '../../shared/types';
import { StreamFramer, parseMessage, type SipMessage } from './message';

export interface Endpoint {
  host: string;
  port: number;
}

/** Résout le serveur SIP : enregistrements SRV si aucun port n'est précisé, puis A. */
export async function resolveTarget(host: string, port: number | undefined, kind: TransportKind): Promise<Endpoint> {
  if (net.isIP(host)) return { host, port: port ?? (kind === 'tls' ? 5061 : 5060) };
  if (port === undefined) {
    const srvName = kind === 'tls' ? `_sips._tcp.${host}` : `_sip._${kind}.${host}`;
    try {
      const recs = await dns.resolveSrv(srvName);
      if (recs.length) {
        recs.sort((a, b) => a.priority - b.priority || b.weight - a.weight);
        const addr = await dns.lookup(recs[0].name, { family: 4 });
        return { host: addr.address, port: recs[0].port };
      }
    } catch {
      /* pas de SRV : on continue avec A */
    }
  }
  const addr = await dns.lookup(host, { family: 4 });
  return { host: addr.address, port: port ?? (kind === 'tls' ? 5061 : 5060) };
}

/** Détermine l'IP locale utilisée pour joindre une destination. */
export function localAddressFor(dest: Endpoint): Promise<string> {
  return new Promise((resolve) => {
    const s = dgram.createSocket('udp4');
    s.once('error', () => {
      s.close();
      resolve('0.0.0.0');
    });
    s.connect(dest.port, dest.host, () => {
      const a = s.address().address;
      s.close();
      resolve(a);
    });
  });
}

export class SipTransport extends EventEmitter {
  readonly kind: TransportKind;
  private udp: dgram.Socket | null = null;
  private stream: net.Socket | null = null;
  private streamTarget: Endpoint | null = null;
  private connecting: Promise<void> | null = null;
  private framer = new StreamFramer();
  private servername = '';
  localIp = '0.0.0.0';
  localPort = 0;

  constructor(kind: TransportKind, servername: string) {
    super();
    this.kind = kind;
    this.servername = servername;
  }

  get viaProto(): string {
    return this.kind.toUpperCase();
  }

  get reliable(): boolean {
    return this.kind !== 'udp';
  }

  async start(target: Endpoint, localPort: number): Promise<void> {
    this.localIp = await localAddressFor(target);
    if (this.kind === 'udp') {
      this.udp = await new Promise<dgram.Socket>((resolve, reject) => {
        const s = dgram.createSocket('udp4');
        s.once('error', reject);
        s.bind(localPort || 0, () => {
          s.off('error', reject);
          resolve(s);
        });
      });
      this.localPort = this.udp.address().port;
      this.udp.on('message', (buf, rinfo) => this.onRaw(buf.toString('utf8'), { host: rinfo.address, port: rinfo.port }));
      this.udp.on('error', (e) => this.emit('error', e));
    } else {
      this.streamTarget = target;
      await this.ensureStream();
    }
  }

  private ensureStream(): Promise<void> {
    if (this.stream && !this.stream.destroyed) return Promise.resolve();
    if (this.connecting) return this.connecting;
    const target = this.streamTarget!;
    this.connecting = new Promise<void>((resolve, reject) => {
      const onConnect = () => {
        this.localIp = sock.localAddress?.replace(/^::ffff:/, '') ?? this.localIp;
        this.localPort = sock.localPort ?? 0;
        sock.setKeepAlive(true, 20000);
        this.connecting = null;
        resolve();
      };
      const sock: net.Socket =
        this.kind === 'tls'
          ? tls.connect({ host: target.host, port: target.port, servername: this.servername, rejectUnauthorized: true }, onConnect)
          : net.connect({ host: target.host, port: target.port }, onConnect);
      sock.setTimeout(15000, () => sock.destroy(new Error('Délai de connexion dépassé')));
      sock.once('connect', () => sock.setTimeout(0));
      sock.once('secureConnect', () => sock.setTimeout(0));
      sock.on('data', (d: Buffer) => {
        for (const raw of this.framer.push(d)) this.onRaw(raw, target);
      });
      sock.on('error', (e) => {
        if (this.connecting) {
          this.connecting = null;
          reject(e);
        } else this.emit('error', e);
      });
      sock.on('close', () => {
        if (this.stream === sock) {
          this.stream = null;
          this.framer = new StreamFramer();
          this.emit('disconnected');
        }
      });
      this.stream = sock;
    });
    return this.connecting;
  }

  private onRaw(raw: string, from: Endpoint): void {
    if (!raw.trim()) return; // keep-alive
    let msg: SipMessage;
    try {
      msg = parseMessage(raw);
    } catch (e) {
      this.emit('parse-error', e, raw);
      return;
    }
    this.emit('message', msg, from);
  }

  async send(msg: SipMessage | string, dest: Endpoint): Promise<void> {
    const data = Buffer.from(typeof msg === 'string' ? msg : msg.toString(), 'utf8');
    this.emit('sent', typeof msg === 'string' ? msg : msg.toString(), dest);
    if (this.kind === 'udp') {
      if (!this.udp) throw new Error('Transport fermé');
      await new Promise<void>((resolve, reject) =>
        this.udp!.send(data, dest.port, dest.host, (err) => (err ? reject(err) : resolve())),
      );
    } else {
      await this.ensureStream();
      this.stream!.write(data);
    }
  }

  /** Maintien NAT : double CRLF (RFC 5626). */
  keepAlive(dest: Endpoint): void {
    const ping = Buffer.from('\r\n\r\n');
    if (this.kind === 'udp') this.udp?.send(ping, dest.port, dest.host, () => undefined);
    else if (this.stream && !this.stream.destroyed) this.stream.write(ping);
  }

  close(): void {
    try {
      this.udp?.close();
    } catch {
      /* déjà fermé */
    }
    this.stream?.destroy();
    this.udp = null;
    this.stream = null;
    this.removeAllListeners();
  }
}
