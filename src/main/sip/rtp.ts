// Session RTP audio (RFC 3550) : G.711 20 ms, DTMF RFC 4733, RTP symétrique pour le NAT.
import dgram from 'node:dgram';
import { EventEmitter } from 'node:events';
import { randomBytes } from 'node:crypto';
import { decodeG711, encodeG711, type G711Kind } from './g711';
import { isStunPacket, stunQuery } from './stun';

export const FRAME_SAMPLES = 160; // 20 ms à 8 kHz

const DTMF_EVENTS: Record<string, number> = {
  '0': 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
  '*': 10, '#': 11, A: 12, B: 13, C: 14, D: 15,
};

export interface RtpStats {
  sent: number;
  received: number;
  lost: number;
  /** Trames réellement issues du micro (hors silence de maintien). */
  micFrames: number;
}

export class RtpSession extends EventEmitter {
  socket: dgram.Socket | null = null;
  localPort = 0;
  private remote: { address: string; port: number } | null = null;
  private codec: { pt: number; name: G711Kind } = { pt: 8, name: 'PCMA' };
  private dtmfPt = 101;
  private ssrc = randomBytes(4).readUInt32BE(0);
  private seq = randomBytes(2).readUInt16BE(0);
  private ts = randomBytes(4).readUInt32BE(0);
  private lastSendAt = 0;
  private lastExternalAt = 0;
  private firstPacket = true;
  private sendEnabled = true;
  private recvEnabled = true;
  private dtmfBusy = false;
  private latched = false;
  private lastRxSeq = -1;
  private keepAlive: NodeJS.Timeout | null = null;
  lastRxAt = 0;
  stats: RtpStats = { sent: 0, received: 0, lost: 0, micFrames: 0 };

  async open(portMin: number, portMax: number): Promise<number> {
    const min = Math.max(1024, portMin & ~1);
    const max = Math.max(min + 2, portMax);
    const span = Math.floor((max - min) / 2);
    const start = Math.floor(Math.random() * span);
    for (let i = 0; i < Math.min(span, 50); i++) {
      const port = min + 2 * ((start + i) % span);
      try {
        this.socket = await bind(port);
        this.localPort = port;
        break;
      } catch {
        /* port occupé, on essaie le suivant */
      }
    }
    if (!this.socket) throw new Error('Aucun port RTP disponible');
    this.socket.on('message', (msg, rinfo) => this.onPacket(msg, rinfo));
    this.socket.on('error', (e) => this.emit('error', e));
    // Flux de silence continu si l'interface n'envoie pas d'audio (maintien NAT, passerelles exigeantes).
    this.keepAlive = setInterval(() => {
      if (this.remote && this.sendEnabled && !this.dtmfBusy && Date.now() - this.lastExternalAt > 100) {
        this.sendAudio(new Int16Array(FRAME_SAMPLES), true);
      }
    }, 20);
    return this.localPort;
  }

  async discoverPublic(stun: { host: string; port: number } | null): Promise<{ address: string; port: number } | null> {
    if (!this.socket || !stun) return null;
    try {
      return await stunQuery(this.socket, stun);
    } catch {
      return null;
    }
  }

  setRemote(address: string, port: number): void {
    if (!address || address === '0.0.0.0' || !port) return;
    if (this.remote && this.remote.address === address && this.remote.port === port) return;
    this.remote = { address, port };
    this.latched = false;
  }

  setCodec(pt: number, name: G711Kind): void {
    this.codec = { pt, name };
  }

  setDtmfPt(pt: number | undefined): void {
    if (pt !== undefined) this.dtmfPt = pt;
  }

  setDirection(send: boolean, recv: boolean): void {
    this.sendEnabled = send;
    this.recvEnabled = recv;
  }

  get codecName(): string {
    return this.codec.name;
  }

  sendAudio(pcm: Int16Array, internal = false): void {
    if (!internal) {
      this.lastExternalAt = Date.now();
      this.stats.micFrames++;
    }
    if (!this.socket || !this.remote || !this.sendEnabled || this.dtmfBusy) return;
    const now = Date.now();
    // Si une pause est survenue, on avance l'horodatage du temps écoulé.
    if (this.lastSendAt && now - this.lastSendAt > 60) {
      this.ts = (this.ts + Math.round(((now - this.lastSendAt) * 8000) / 1000) - pcm.length) >>> 0;
    }
    const payload = encodeG711(this.codec.name, pcm);
    this.sendPacket(this.codec.pt, payload, this.firstPacket, this.ts);
    this.firstPacket = false;
    this.ts = (this.ts + pcm.length) >>> 0;
    this.lastSendAt = now;
  }

  private sendPacket(pt: number, payload: Buffer, marker: boolean, ts: number): void {
    if (!this.socket || !this.remote) return;
    const h = Buffer.allocUnsafe(12);
    h[0] = 0x80;
    h[1] = (marker ? 0x80 : 0) | (pt & 0x7f);
    h.writeUInt16BE(this.seq, 2);
    h.writeUInt32BE(ts >>> 0, 4);
    h.writeUInt32BE(this.ssrc, 8);
    this.seq = (this.seq + 1) & 0xffff;
    this.stats.sent++;
    this.socket.send(Buffer.concat([h, payload]), this.remote.port, this.remote.address, () => undefined);
  }

  /** Envoie un chiffre DTMF hors bande (RFC 4733) : ~100 ms + 3 paquets de fin. */
  sendDtmf(digit: string): Promise<void> {
    const ev = DTMF_EVENTS[digit.toUpperCase()];
    if (ev === undefined || !this.remote || !this.socket) return Promise.resolve();
    if (this.dtmfBusy) return new Promise((r) => setTimeout(() => this.sendDtmf(digit).then(r), 150));
    this.dtmfBusy = true;
    const startTs = this.ts;
    let duration = 0;
    let n = 0;
    return new Promise((resolve) => {
      const tick = () => {
        duration += FRAME_SAMPLES;
        const end = n >= 5;
        const p = Buffer.alloc(4);
        p[0] = ev;
        p[1] = (end ? 0x80 : 0) | 10; // volume -10 dBm0
        p.writeUInt16BE(duration, 2);
        const repeats = end ? 3 : 1;
        for (let i = 0; i < repeats; i++) this.sendPacket(this.dtmfPt, p, n === 0, startTs);
        n++;
        if (end) {
          clearInterval(timer);
          this.ts = (startTs + duration) >>> 0;
          this.lastSendAt = Date.now();
          this.dtmfBusy = false;
          resolve();
        }
      };
      const timer = setInterval(tick, 20);
      tick();
    });
  }

  private onPacket(msg: Buffer, rinfo: dgram.RemoteInfo): void {
    if (isStunPacket(msg)) return;
    if (msg.length < 12 || msg[0] >> 6 !== 2) return;
    const pt = msg[1] & 0x7f;
    if (pt >= 72 && pt <= 76) return; // RTCP sur le même port
    // RTP symétrique : on renvoie là d'où arrive le flux (traversée NAT côté distant).
    if (!this.latched && this.remote && (rinfo.address !== this.remote.address || rinfo.port !== this.remote.port)) {
      this.remote = { address: rinfo.address, port: rinfo.port };
    }
    this.latched = true;
    this.lastRxAt = Date.now();
    this.stats.received++;
    const seq = msg.readUInt16BE(2);
    if (this.lastRxSeq >= 0) {
      const diff = (seq - this.lastRxSeq) & 0xffff;
      if (diff === 0 || diff > 0x8000) return; // doublon ou paquet en retard : ignoré
      if (diff > 1) this.stats.lost += diff - 1;
    }
    this.lastRxSeq = seq;
    if (!this.recvEnabled) return;
    const cc = msg[0] & 0x0f;
    let off = 12 + cc * 4;
    if (msg[0] & 0x10) {
      if (msg.length < off + 4) return;
      off += 4 + msg.readUInt16BE(off + 2) * 4;
    }
    let end = msg.length;
    if (msg[0] & 0x20) end -= msg[msg.length - 1];
    if (off >= end) return;
    const payload = msg.subarray(off, end);
    if (pt === this.codec.pt || (pt === 8 && this.codec.name === 'PCMA') || (pt === 0 && this.codec.name === 'PCMU')) {
      this.emit('audio', decodeG711(pt === 0 ? 'PCMU' : pt === 8 ? 'PCMA' : this.codec.name, payload));
    } else if (pt === 8 || pt === 0) {
      // Le distant a changé de codec G.711 en cours de route.
      this.emit('audio', decodeG711(pt === 8 ? 'PCMA' : 'PCMU', payload));
    }
  }

  close(): void {
    if (this.keepAlive) clearInterval(this.keepAlive);
    this.keepAlive = null;
    try {
      this.socket?.close();
    } catch {
      /* déjà fermé */
    }
    this.socket = null;
    this.removeAllListeners('audio');
  }
}

function bind(port: number): Promise<dgram.Socket> {
  return new Promise((resolve, reject) => {
    const s = dgram.createSocket('udp4');
    const onErr = (e: Error) => {
      s.close();
      reject(e);
    };
    s.once('error', onErr);
    s.bind(port, () => {
      s.off('error', onErr);
      resolve(s);
    });
  });
}
