// Agent utilisateur SIP (RFC 3261) : enregistrement, appels entrants/sortants, mise en attente, DTMF.
// Moteur réel : aucune simulation ici. Le mode démonstration est implémenté séparément (src/main/demo).
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { AccountConfig, CallInfo, CallOutcome, RegistrationStatus } from '../../shared/types';
import { formatForDialing } from '../../shared/phone';
import { buildAuthorization, isSupportedAlgorithm, parseChallenge } from './digest';
import { REASONS, SipMessage, newBranch, paramOf, parseNameAddr, parseUri, randomToken, tagOf } from './message';
import { RtpSession } from './rtp';
import { buildSdp, negotiateCodec, parseSdp, type CodecChoice, type Direction, type RemoteMedia } from './sdp';
import { parseHostPort } from './stun';
import { SipTransport, resolveTarget, type Endpoint } from './transport';

export interface UaConfig extends AccountConfig {
  password: string;
  userAgent: string;
}

const T1 = 500;
const T2 = 4000;
const TIMEOUT = 32000;
const ALLOW = 'INVITE, ACK, CANCEL, BYE, OPTIONS, INFO, UPDATE, NOTIFY';
const CODECS: CodecChoice[] = [
  { pt: 8, name: 'PCMA' },
  { pt: 0, name: 'PCMU' },
];
const DTMF_PT = 101;
const RTP_INACTIVITY_MS = 60000;

export const FAILURE_FR: Record<number, string> = {
  400: 'Requête refusée par le serveur',
  401: 'Authentification refusée (identifiant ou mot de passe)',
  402: 'Crédit insuffisant chez le fournisseur',
  403: 'Appel interdit par le fournisseur (droits, crédit ou destination)',
  404: 'Numéro inexistant ou non attribué',
  407: 'Authentification proxy refusée',
  408: 'Le réseau ne répond pas (délai dépassé)',
  410: "Ce numéro n'est plus attribué",
  480: 'Correspondant temporairement indisponible',
  484: 'Numéro incomplet',
  486: 'Ligne occupée',
  487: 'Appel annulé',
  488: 'Format audio refusé par le correspondant',
  500: 'Erreur interne du fournisseur',
  502: 'Passerelle du fournisseur en erreur',
  503: 'Service du fournisseur indisponible',
  504: 'Délai de passerelle dépassé',
  600: 'Ligne occupée',
  603: 'Appel refusé par le correspondant',
  604: 'Numéro inexistant',
};

export function failureText(code: number, reason?: string): string {
  return FAILURE_FR[code] ?? `Échec de l'appel (${code}${reason ? ' ' + reason : ''})`;
}

interface ClientTx {
  branch: string;
  method: string;
  msg: SipMessage;
  onResponse: (res: SipMessage) => void;
  retransTimer?: NodeJS.Timeout;
  timeoutTimer?: NodeJS.Timeout;
  interval: number;
  provisional: boolean;
  final: boolean;
  ack?: SipMessage; // ACK pour réponse finale non-2xx d'un INVITE
}

interface ServerTx {
  lastResponse?: SipMessage;
  dest: Endpoint;
  expires: number;
}

interface Call {
  info: CallInfo;
  callId: string;
  localTag: string;
  remoteTag?: string;
  localUri: string;
  remoteUri: string;
  localDisplay: string;
  localCseq: number;
  remoteCseq: number;
  remoteTarget: string;
  routeSet: string[];
  invite?: SipMessage; // INVITE courant (sortant) ou reçu (entrant)
  inviteSource?: Endpoint;
  provisionalReceived: boolean;
  cancelRequested: boolean;
  cancelSent?: string;
  userEnded: boolean;
  rtp: RtpSession;
  sdpAddress: string;
  sdpPort: number;
  sdpSessionId: number;
  sdpVersion: number;
  remoteMedia?: RemoteMedia;
  remoteDtmf: boolean;
  ok200?: SipMessage;
  ok200Timer?: NodeJS.Timeout;
  ok200Deadline?: NodeJS.Timeout;
  lastAck?: SipMessage;
  reinviteBusy: boolean;
  lateOffer: boolean;
  watchdog?: NodeJS.Timeout;
  mediaStarted: boolean;
}

export declare interface SipUserAgent {
  on(e: 'registration', l: (s: RegistrationStatus) => void): this;
  on(e: 'calls', l: (calls: CallInfo[]) => void): this;
  on(e: 'incoming', l: (c: CallInfo) => void): this;
  on(e: 'call-ended', l: (c: CallInfo) => void): this;
  on(e: 'audio', l: (pcm: Int16Array) => void): this;
  on(e: 'media', l: (m: { type: 'start' | 'stop' } | { type: 'ringback'; on: boolean } | { type: 'tone'; kind: 'busy' | 'error' | 'end' }) => void): this;
  on(e: 'log', l: (line: string) => void): this;
}

export class SipUserAgent extends EventEmitter {
  private cfg: UaConfig;
  private transport: SipTransport | null = null;
  private target: Endpoint | null = null;
  private domain: string;
  private clientTx = new Map<string, ClientTx>();
  private serverTx = new Map<string, ServerTx>();
  private calls = new Map<string, Call>(); // clé : identifiant applicatif
  private pendingInvites = new Map<string, SipMessage>(); // INVITE reçus en cours de préparation
  private regCallId = randomToken(20);
  private regTag = randomToken(10);
  private regCseq = 0;
  private regTimer: NodeJS.Timeout | null = null;
  private keepaliveTimer: NodeJS.Timeout | null = null;
  private cleanupTimer: NodeJS.Timeout | null = null;
  private retryDelay = 5000;
  private publicContact: Endpoint | null = null;
  private stopped = false;
  private nc = 0;
  status: RegistrationStatus = { state: 'offline', detail: 'Non connecté', since: Date.now() };
  lookupName: (num: string) => string | undefined = () => undefined;

  constructor(cfg: UaConfig) {
    super();
    this.cfg = cfg;
    this.domain = parseHostPort(cfg.server, 5060).host;
  }

  // ───────────────────────────── Cycle de vie ─────────────────────────────

  async start(): Promise<void> {
    this.stopped = false;
    this.setStatus('connecting', 'Connexion au serveur SIP…');
    try {
      await this.openTransport();
      this.register();
    } catch (e) {
      this.log(`Erreur transport: ${(e as Error).message}`);
      this.setStatus('offline', `Serveur injoignable : ${(e as Error).message}`);
      this.scheduleRetry();
    }
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [k, v] of this.serverTx) if (v.expires < now) this.serverTx.delete(k);
    }, 10000);
  }

  private async openTransport(): Promise<void> {
    this.transport?.close();
    const via = this.cfg.outboundProxy.trim() || this.cfg.server.trim();
    const hp = parseHostPortOptional(via);
    this.target = await resolveTarget(hp.host, hp.port, this.cfg.transport);
    const t = new SipTransport(this.cfg.transport, this.domain);
    t.on('message', (m: SipMessage, from: Endpoint) => this.onMessage(m, from));
    t.on('error', (e: Error) => this.log(`Erreur transport: ${e.message}`));
    t.on('disconnected', () => {
      if (this.stopped) return;
      this.log('Connexion au serveur perdue, reconnexion…');
      this.setStatus('offline', 'Connexion perdue, reconnexion…');
      this.scheduleRetry(2000);
    });
    t.on('sent', (raw: string, d: Endpoint) => this.log(`>>> ${d.host}:${d.port}\n${maskSecrets(raw)}`));
    t.on('parse-error', (e: Error) => this.log(`Message SIP illisible ignoré: ${e.message}`));
    await t.start(this.target, this.cfg.localPort);
    this.transport = t;
    this.log(`Transport ${t.kind.toUpperCase()} ${t.localIp}:${t.localPort} -> ${this.target.host}:${this.target.port}`);
    if (this.keepaliveTimer) clearInterval(this.keepaliveTimer);
    this.keepaliveTimer = setInterval(() => this.target && this.transport?.keepAlive(this.target), 25000);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    for (const c of this.calls.values()) {
      if (c.info.state !== 'ended') this.hangup(c.info.id);
    }
    if (this.regTimer) clearTimeout(this.regTimer);
    if (this.status.state === 'registered') {
      await new Promise<void>((resolve) => {
        const to = setTimeout(resolve, 1500);
        this.sendRegister(0, () => {
          clearTimeout(to);
          resolve();
        });
      });
    }
    this.shutdown();
  }

  private shutdown(): void {
    if (this.regTimer) clearTimeout(this.regTimer);
    if (this.keepaliveTimer) clearInterval(this.keepaliveTimer);
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    for (const tx of this.clientTx.values()) this.clearTx(tx);
    this.clientTx.clear();
    for (const c of this.calls.values()) this.disposeCall(c);
    this.calls.clear();
    this.transport?.close();
    this.transport = null;
    this.setStatus('offline', 'Déconnecté');
  }

  /** Reconnexion complète (changement de réseau, sortie de veille…). */
  async restart(): Promise<void> {
    if (this.stopped) return;
    if (this.regTimer) clearTimeout(this.regTimer);
    this.publicContact = null;
    this.setStatus('connecting', 'Reconnexion…');
    try {
      await this.openTransport();
      this.register();
    } catch (e) {
      this.setStatus('offline', `Serveur injoignable : ${(e as Error).message}`);
      this.scheduleRetry();
    }
  }

  private scheduleRetry(delay?: number): void {
    if (this.stopped) return;
    if (this.regTimer) clearTimeout(this.regTimer);
    const d = delay ?? this.retryDelay;
    this.retryDelay = Math.min(this.retryDelay * 2, 60000);
    this.regTimer = setTimeout(() => this.restart(), d);
  }

  private setStatus(state: RegistrationStatus['state'], detail: string): void {
    const publicAddress = this.publicContact ? `${this.publicContact.host}:${this.publicContact.port}` : undefined;
    this.status = { state, detail, publicAddress, since: state === this.status.state ? this.status.since : Date.now() };
    this.emit('registration', this.status);
  }

  private log(line: string): void {
    this.emit('log', line);
  }

  // ───────────────────────────── Enregistrement ─────────────────────────────

  private contactHostPort(): Endpoint {
    if (this.publicContact) return this.publicContact;
    return { host: this.transport!.localIp, port: this.transport!.localPort };
  }

  private contactUri(): string {
    const hp = this.contactHostPort();
    const tp = this.cfg.transport === 'udp' ? '' : `;transport=${this.cfg.transport}`;
    return `sip:${encodeUser(this.cfg.username)}@${hp.host}:${hp.port}${tp}`;
  }

  private aor(): string {
    return `sip:${encodeUser(this.cfg.username)}@${this.domain}`;
  }

  private register(): void {
    this.sendRegister(this.cfg.expires || 300);
  }

  private sendRegister(expires: number, done?: () => void, authAttempt = 0): void {
    if (!this.transport) return;
    const portPart = parseHostPortOptional(this.cfg.server).port;
    const ruri = `sip:${this.domain}${portPart ? ':' + portPart : ''}`;
    const req = this.baseRequest('REGISTER', ruri, ++this.regCseq, this.regCallId);
    req.set('From', `${this.fromDisplay()}<${this.aor()}>;tag=${this.regTag}`);
    req.set('To', `<${this.aor()}>`);
    req.set('Contact', `<${this.contactUri()}>`);
    req.set('Expires', String(expires));
    this.sendWithAuth(req, authAttempt, (res) => {
      if (res.status < 200) return;
      if (expires === 0) {
        done?.();
        return;
      }
      if (res.status >= 200 && res.status < 300) {
        this.retryDelay = 5000;
        // Détection NAT via les paramètres received/rport (RFC 3581).
        const via = res.topVia();
        const received = paramOf(via, 'received');
        const rport = paramOf(via, 'rport');
        if (this.cfg.transport === 'udp' && (received || rport)) {
          const host = received || this.transport!.localIp;
          const port = rport ? parseInt(rport, 10) : this.transport!.localPort;
          const cur = this.contactHostPort();
          if (port && (host !== cur.host || port !== cur.port)) {
            this.log(`NAT détecté : adresse publique ${host}:${port}, mise à jour du contact.`);
            this.publicContact = { host, port };
            this.sendRegister(expires);
            return;
          }
        }
        let granted = expires;
        for (const c of res.getAll('contact')) {
          const e = paramOf(c, 'expires');
          if (e && parseNameAddr(c).uri.includes(this.contactHostPort().host)) granted = parseInt(e, 10);
        }
        const hdr = res.get('expires');
        if (hdr && granted === expires) granted = parseInt(hdr, 10) || expires;
        const refresh = granted > 60 ? granted - 30 : Math.max(10, granted / 2);
        this.setStatus('registered', `Connecté — ${this.cfg.number || this.cfg.username}`);
        if (this.regTimer) clearTimeout(this.regTimer);
        this.regTimer = setTimeout(() => this.register(), refresh * 1000);
        done?.();
        return;
      }
      if (res.status === 423) {
        const min = parseInt(res.get('min-expires') ?? '', 10);
        if (min > 0) {
          this.cfg.expires = min;
          this.sendRegister(min);
          return;
        }
      }
      const reason =
        res.status === 401 || res.status === 403 || res.status === 407
          ? 'Identifiant ou mot de passe SIP refusé'
          : res.status === 408
            ? 'Le serveur SIP ne répond pas (vérifiez le serveur, le port et le pare-feu)'
            : res.status === 404
              ? 'Compte SIP inconnu chez le fournisseur'
              : `Refus du serveur (${res.status} ${res.reason})`;
      this.setStatus(res.status === 408 || res.status >= 500 ? 'offline' : 'failed', reason);
      // Ne pas marteler le serveur en cas de mauvais identifiants (risque de bannissement).
      this.scheduleRetry(res.status === 408 || res.status >= 500 ? undefined : 5 * 60000);
      done?.();
    });
  }

  private fromDisplay(): string {
    const d = this.cfg.displayName.trim();
    return d ? `"${d.replace(/"/g, '')}" ` : '';
  }

  // ───────────────────────────── Transactions ─────────────────────────────

  private baseRequest(method: string, ruri: string, cseq: number, callId: string, branch = newBranch()): SipMessage {
    const t = this.transport!;
    const req = SipMessage.request(method, ruri);
    req.add('Via', `SIP/2.0/${t.viaProto} ${t.localIp}:${t.localPort};branch=${branch};rport`);
    req.add('Max-Forwards', '70');
    req.add('Call-ID', callId);
    req.add('CSeq', `${cseq} ${method}`);
    req.add('User-Agent', this.cfg.userAgent);
    return req;
  }

  private sendRequest(msg: SipMessage, onResponse: (res: SipMessage) => void): ClientTx {
    const branch = msg.branch();
    const method = msg.method;
    const tx: ClientTx = { branch, method, msg, onResponse, interval: T1, provisional: false, final: false };
    this.clientTx.set(branch + method, tx);
    const send = () => this.transport?.send(msg, this.target!).catch((e) => this.log(`Envoi impossible: ${e.message}`));
    send();
    if (!this.transport!.reliable) {
      const retrans = () => {
        if (tx.final || (method === 'INVITE' && tx.provisional)) return;
        send();
        tx.interval = method === 'INVITE' ? tx.interval * 2 : Math.min(tx.interval * 2, T2);
        tx.retransTimer = setTimeout(retrans, tx.interval);
      };
      tx.retransTimer = setTimeout(retrans, tx.interval);
    }
    tx.timeoutTimer = setTimeout(() => {
      if (tx.final || (method === 'INVITE' && tx.provisional)) return;
      this.clearTx(tx);
      this.clientTx.delete(branch + method);
      const fake = SipMessage.response(408, 'Request Timeout');
      fake.set('CSeq', msg.get('cseq')!);
      fake.set('Call-ID', msg.callId());
      onResponse(fake);
    }, TIMEOUT);
    return tx;
  }

  private clearTx(tx: ClientTx): void {
    if (tx.retransTimer) clearTimeout(tx.retransTimer);
    if (tx.timeoutTimer) clearTimeout(tx.timeoutTimer);
  }

  /** Envoie une requête et rejoue automatiquement avec authentification Digest si demandé. */
  private sendWithAuth(
    req: SipMessage,
    attempt: number,
    onResponse: (res: SipMessage) => void,
    onResend?: (newReq: SipMessage) => void,
  ): void {
    this.sendRequest(req, (res) => {
      if ((res.status === 401 || res.status === 407) && req.method !== 'CANCEL' && req.method !== 'ACK') {
        const hdr = res.status === 401 ? res.get('www-authenticate') : res.get('proxy-authenticate');
        const ch = hdr ? parseChallenge(hdr) : null;
        if (ch && isSupportedAlgorithm(ch.algorithm) && (attempt < 1 || ch.stale) && attempt < 3) {
          const again = req.clone();
          again.remove('Via');
          const t = this.transport!;
          again.prepend('Via', `SIP/2.0/${t.viaProto} ${t.localIp}:${t.localPort};branch=${newBranch()};rport`);
          const { seq, method } = req.cseq();
          again.set('CSeq', `${seq + 1} ${method}`);
          if (method === 'REGISTER') this.regCseq = seq + 1;
          const user = this.cfg.authUsername.trim() || this.cfg.username;
          again.set(
            res.status === 401 ? 'Authorization' : 'Proxy-Authorization',
            buildAuthorization(ch, { username: user, password: this.cfg.password, method, uri: req.uri, nc: ++this.nc, body: req.body }),
          );
          onResend?.(again);
          this.sendWithAuth(again, attempt + 1, onResponse, onResend);
          return;
        }
      }
      onResponse(res);
    });
  }

  private sendResponse(req: SipMessage, status: number, dest: Endpoint, opts: { toTag?: string; body?: string; contact?: boolean; extra?: Array<[string, string]> } = {}): SipMessage {
    const res = SipMessage.response(status, REASONS[status] ?? 'Unknown');
    for (const v of req.getAll('via')) res.add('Via', v);
    if (status >= 101 && status < 300 && req.method === 'INVITE') for (const r of req.getAll('record-route')) res.add('Record-Route', r);
    res.add('From', req.get('from') ?? '');
    let to = req.get('to') ?? '';
    if (opts.toTag && !tagOf(to)) to += `;tag=${opts.toTag}`;
    res.add('To', to);
    res.add('Call-ID', req.callId());
    res.add('CSeq', req.get('cseq') ?? '');
    if (opts.contact) res.add('Contact', `<${this.contactUri()}>`);
    res.add('User-Agent', this.cfg.userAgent);
    if (status === 405 || status === 200) res.add('Allow', ALLOW);
    for (const [k, v] of opts.extra ?? []) res.add(k, v);
    if (opts.body) {
      res.add('Content-Type', 'application/sdp');
      res.body = opts.body;
    }
    this.transport?.send(res, dest).catch((e) => this.log(`Envoi réponse impossible: ${e.message}`));
    const key = req.branch() + req.method;
    this.serverTx.set(key, { lastResponse: res, dest, expires: Date.now() + TIMEOUT });
    return res;
  }

  // ───────────────────────────── Réception ─────────────────────────────

  private onMessage(msg: SipMessage, from: Endpoint): void {
    this.log(`<<< ${from.host}:${from.port}\n${maskSecrets(msg.toString())}`);
    if (msg.isRequest) this.onRequest(msg, from);
    else this.onResponse(msg);
  }

  private onResponse(res: SipMessage): void {
    const { method } = res.cseq();
    const tx = this.clientTx.get(res.branch() + method);
    if (!tx) {
      // Retransmission d'un 200 OK à un INVITE : on renvoie l'ACK.
      if (method === 'INVITE' && res.status >= 200 && res.status < 300) {
        const call = this.findCallByCallId(res.callId());
        if (call?.lastAck) this.transport?.send(call.lastAck, this.target!).catch(() => undefined);
      }
      return;
    }
    if (res.status < 200) {
      tx.provisional = true;
      tx.onResponse(res);
      return;
    }
    if (tx.final) {
      // Retransmission d'une réponse finale non-2xx : on renvoie l'ACK.
      if (tx.ack) this.transport?.send(tx.ack, this.target!).catch(() => undefined);
      return;
    }
    tx.final = true;
    this.clearTx(tx);
    if (method === 'INVITE' && res.status >= 300) {
      tx.ack = this.buildNon2xxAck(tx.msg, res);
      this.transport?.send(tx.ack, this.target!).catch(() => undefined);
      setTimeout(() => this.clientTx.delete(tx.branch + tx.method), TIMEOUT);
    } else {
      this.clientTx.delete(tx.branch + tx.method);
    }
    tx.onResponse(res);
  }

  private buildNon2xxAck(invite: SipMessage, res: SipMessage): SipMessage {
    const ack = SipMessage.request('ACK', invite.uri);
    ack.add('Via', invite.topVia());
    ack.add('Max-Forwards', '70');
    for (const r of invite.getAll('route')) ack.add('Route', r);
    ack.add('From', invite.get('from')!);
    ack.add('To', res.get('to')!);
    ack.add('Call-ID', invite.callId());
    ack.add('CSeq', `${invite.cseq().seq} ACK`);
    return ack;
  }

  private onRequest(req: SipMessage, from: Endpoint): void {
    // Retransmission d'une requête déjà traitée : on rejoue la dernière réponse.
    const key = req.branch() + req.method;
    const st = this.serverTx.get(key);
    if (st && req.method !== 'ACK') {
      if (st.lastResponse) this.transport?.send(st.lastResponse, from).catch(() => undefined);
      return;
    }
    switch (req.method) {
      case 'INVITE':
        if (tagOf(req.get('to'))) this.onReInvite(req, from);
        else this.onInvite(req, from);
        break;
      case 'ACK':
        this.onAck(req);
        break;
      case 'BYE':
        this.onBye(req, from);
        break;
      case 'CANCEL':
        this.onCancel(req, from);
        break;
      case 'UPDATE':
        this.onReInvite(req, from);
        break;
      case 'OPTIONS':
        this.sendResponse(req, 200, from, { extra: [['Accept', 'application/sdp']] });
        break;
      case 'INFO':
      case 'NOTIFY':
      case 'MESSAGE':
        this.sendResponse(req, 200, from);
        break;
      default:
        this.sendResponse(req, 501, from);
    }
  }

  private findCallByCallId(callId: string): Call | undefined {
    for (const c of this.calls.values()) if (c.callId === callId) return c;
    return undefined;
  }

  // ───────────────────────────── Appels entrants ─────────────────────────────

  private async onInvite(req: SipMessage, from: Endpoint): Promise<void> {
    if (this.findCallByCallId(req.callId())) return; // INVITE fusionné / bouclé
    // Garde de retransmission immédiate pendant l'ouverture du port RTP.
    this.serverTx.set(req.branch() + 'INVITE', { dest: from, expires: Date.now() + TIMEOUT });
    const fromHdr = parseNameAddr(req.get('from') ?? '');
    const pai = req.get('p-asserted-identity');
    const idHdr = pai ? parseNameAddr(pai) : fromHdr;
    const uri = parseUri(idHdr.uri);
    const user = uri.user || parseUri(fromHdr.uri).user;
    const anonymous = !user || /^anonymous$/i.test(user) || /anonymous/i.test(uri.host);
    const number = anonymous ? '' : user;
    const remoteName = idHdr.display || fromHdr.display || undefined;

    const offer = req.body ? parseSdp(req.body) : null;
    if (req.body && !offer) {
      this.sendResponse(req, 488, from, { toTag: randomToken(10) });
      return;
    }
    if (offer && !negotiateCodec(offer, CODECS)) {
      this.sendResponse(req, 488, from, { toTag: randomToken(10) });
      return;
    }
    // 100 Trying immédiat : évite les retransmissions pendant la préparation audio (STUN).
    this.sendResponse(req, 100, from);
    this.pendingInvites.set(req.branch(), req);
    const rtp = new RtpSession();
    try {
      await rtp.open(this.cfg.rtpPortMin, this.cfg.rtpPortMax);
    } catch {
      this.sendResponse(req, 500, from, { toTag: randomToken(10) });
      return;
    }
    const sdpAddr = await this.mediaAddress(rtp);
    if (!this.pendingInvites.delete(req.branch())) {
      rtp.close(); // annulé (CANCEL) pendant la préparation
      return;
    }
    const id = randomUUID();
    const call: Call = {
      info: {
        id,
        direction: 'incoming',
        number,
        remoteName: anonymous ? 'Numéro masqué' : remoteName,
        contactName: number ? this.lookupName(number) : undefined,
        state: 'incoming',
        startedAt: Date.now(),
        muted: false,
        held: false,
        remoteHeld: false,
        demo: false,
      },
      callId: req.callId(),
      localTag: randomToken(10),
      remoteTag: tagOf(req.get('from')),
      localUri: parseNameAddr(req.get('to') ?? '').uri,
      remoteUri: fromHdr.uri,
      localDisplay: '',
      localCseq: Math.floor(Math.random() * 10000) + 1,
      remoteCseq: req.cseq().seq,
      remoteTarget: parseNameAddr(req.get('contact') ?? req.get('from') ?? '').uri,
      routeSet: req.getAll('record-route'),
      invite: req,
      inviteSource: from,
      provisionalReceived: false,
      cancelRequested: false,
      userEnded: false,
      rtp,
      sdpAddress: sdpAddr.address,
      sdpPort: sdpAddr.port,
      sdpSessionId: Math.floor(Date.now() / 1000),
      sdpVersion: 1,
      remoteMedia: offer ?? undefined,
      remoteDtmf: !!offer?.dtmfPt,
      reinviteBusy: false,
      lateOffer: !offer,
      mediaStarted: false,
    };
    this.calls.set(id, call);
    this.sendResponse(req, 180, from, { toTag: call.localTag, contact: true });
    this.log(`Appel entrant de ${number || 'numéro masqué'}`);
    this.emit('incoming', { ...call.info });
    this.emitCalls();
  }

  answer(id: string): void {
    const call = this.calls.get(id);
    if (!call || call.info.state !== 'incoming' || !call.invite) return;
    // Un seul appel audio à la fois : les autres appels actifs passent en attente.
    for (const other of this.calls.values()) {
      if (other !== call && other.info.state === 'active') this.setHold(other.info.id, true);
    }
    let body: string;
    if (call.remoteMedia) {
      const codec = negotiateCodec(call.remoteMedia, CODECS)!;
      call.rtp.setCodec(codec.pt, codec.name);
      call.rtp.setDtmfPt(call.remoteMedia.dtmfPt);
      call.rtp.setRemote(call.remoteMedia.address, call.remoteMedia.port);
      call.info.codec = codec.name;
      body = this.localSdp(call, [codec], call.remoteMedia.direction === 'sendonly' ? 'recvonly' : 'sendrecv');
    } else {
      body = this.localSdp(call, CODECS, 'sendrecv');
    }
    call.info.state = 'connecting';
    call.ok200 = this.sendResponse(call.invite, 200, call.inviteSource!, { toTag: call.localTag, contact: true, body });
    // Retransmission du 200 OK jusqu'à réception de l'ACK (RFC 3261 §13.3.1.4).
    let interval = T1;
    const retrans = () => {
      if (!call.ok200) return;
      this.transport?.send(call.ok200, call.inviteSource!).catch(() => undefined);
      interval = Math.min(interval * 2, T2);
      call.ok200Timer = setTimeout(retrans, interval);
    };
    if (!this.transport!.reliable) call.ok200Timer = setTimeout(retrans, interval);
    call.ok200Deadline = setTimeout(() => {
      if (call.ok200) {
        call.ok200 = undefined;
        this.log('ACK jamais reçu : fin de l’appel');
        this.sendBye(call);
        this.endCall(call, 'failed', 'Confirmation réseau non reçue', 408);
      }
    }, TIMEOUT);
    // L'audio démarre immédiatement (le distant peut envoyer avant l'ACK).
    if (!call.lateOffer) this.activate(call);
    this.emitCalls();
  }

  reject(id: string): void {
    const call = this.calls.get(id);
    if (!call || call.info.state !== 'incoming' || !call.invite) return;
    call.userEnded = true;
    this.sendResponse(call.invite, 486, call.inviteSource!, { toTag: call.localTag });
    this.endCall(call, 'rejected', 'Appel refusé', 486);
  }

  private onAck(req: SipMessage): void {
    const call = this.findCallByCallId(req.callId());
    if (!call) return;
    if (call.ok200 && req.cseq().seq === call.invite?.cseq().seq) {
      call.ok200 = undefined;
      if (call.ok200Timer) clearTimeout(call.ok200Timer);
      if (call.ok200Deadline) clearTimeout(call.ok200Deadline);
      if (call.lateOffer && req.body) {
        const answer = parseSdp(req.body);
        const codec = answer ? negotiateCodec(answer, CODECS) : null;
        if (!answer || !codec) {
          this.sendBye(call);
          this.endCall(call, 'failed', 'Négociation audio impossible', 488);
          return;
        }
        call.remoteMedia = answer;
        call.lateOffer = false;
        call.rtp.setCodec(codec.pt, codec.name);
        call.rtp.setDtmfPt(answer.dtmfPt);
        call.remoteDtmf = !!answer.dtmfPt;
        call.rtp.setRemote(answer.address, answer.port);
        call.info.codec = codec.name;
      }
      if (call.info.state === 'connecting') this.activate(call);
    }
  }

  private onCancel(req: SipMessage, from: Endpoint): void {
    const pending = this.pendingInvites.get(req.branch());
    if (pending) {
      this.pendingInvites.delete(req.branch());
      this.sendResponse(req, 200, from);
      this.sendResponse(pending, 487, from, { toTag: randomToken(10) });
      return;
    }
    const call = this.findCallByCallId(req.callId());
    if (!call || !call.invite || call.invite.branch() !== req.branch()) {
      this.sendResponse(req, 481, from);
      return;
    }
    this.sendResponse(req, 200, from);
    if (call.info.state === 'incoming') {
      this.sendResponse(call.invite, 487, call.inviteSource!, { toTag: call.localTag });
      const reason = req.get('reason') ?? '';
      const elsewhere = /answered elsewhere|cause=200/i.test(reason);
      this.endCall(call, elsewhere ? 'answered' : 'missed', elsewhere ? 'Répondu sur un autre poste' : 'Appel manqué');
    }
  }

  private onBye(req: SipMessage, from: Endpoint): void {
    const call = this.findCallByCallId(req.callId());
    if (!call) {
      this.sendResponse(req, 481, from);
      return;
    }
    this.sendResponse(req, 200, from);
    this.endCall(call, call.info.answeredAt ? 'answered' : call.info.direction === 'incoming' ? 'missed' : 'failed', 'Le correspondant a raccroché');
  }

  private onReInvite(req: SipMessage, from: Endpoint): void {
    const call = this.findCallByCallId(req.callId());
    if (!call || call.info.state === 'ended') {
      this.sendResponse(req, 481, from);
      return;
    }
    const remoteContact = req.get('contact');
    if (remoteContact) call.remoteTarget = parseNameAddr(remoteContact).uri;
    if (req.method === 'INVITE') call.invite = req;
    let body: string | undefined;
    if (req.body) {
      const offer = parseSdp(req.body);
      const codec = offer ? negotiateCodec(offer, CODECS) : null;
      if (!offer || !codec) {
        this.sendResponse(req, 488, from);
        return;
      }
      call.remoteMedia = offer;
      call.rtp.setRemote(offer.address, offer.port);
      call.rtp.setCodec(codec.pt, codec.name);
      call.rtp.setDtmfPt(offer.dtmfPt);
      call.remoteDtmf = !!offer.dtmfPt;
      call.info.codec = codec.name;
      call.info.remoteHeld = offer.direction === 'sendonly' || offer.direction === 'inactive';
      this.applyDirection(call);
      call.sdpVersion++;
      body = this.localSdp(call, [codec], this.answerDirection(call, offer.direction));
    } else if (req.method === 'INVITE') {
      call.sdpVersion++;
      body = this.localSdp(call, CODECS, call.info.held ? 'sendonly' : 'sendrecv');
    }
    this.sendResponse(req, 200, from, { contact: true, body });
    this.emitCalls();
  }

  private answerDirection(call: Call, offered: Direction): Direction {
    const local: Direction = call.info.held ? 'sendonly' : 'sendrecv';
    if (offered === 'inactive') return 'inactive';
    if (offered === 'sendonly') return local === 'sendrecv' ? 'recvonly' : 'inactive';
    if (offered === 'recvonly') return 'sendonly';
    return local;
  }

  // ───────────────────────────── Appels sortants ─────────────────────────────

  async call(rawNumber: string): Promise<string> {
    if (!this.transport || this.status.state !== 'registered') {
      throw new Error("Ligne non connectée au fournisseur SIP. Vérifiez la configuration du compte.");
    }
    const number = formatForDialing(rawNumber, this.cfg.dialFormat, this.cfg.countryCode);
    const rtp = new RtpSession();
    await rtp.open(this.cfg.rtpPortMin, this.cfg.rtpPortMax);
    const sdpAddr = await this.mediaAddress(rtp);
    const id = randomUUID();
    const ruri = `sip:${encodeUser(number)}@${this.domain}`;
    const call: Call = {
      info: {
        id,
        direction: 'outgoing',
        number: rawNumber,
        contactName: this.lookupName(rawNumber),
        state: 'dialing',
        startedAt: Date.now(),
        muted: false,
        held: false,
        remoteHeld: false,
        demo: false,
      },
      callId: `${randomToken(20)}@calldesk`,
      localTag: randomToken(10),
      localUri: this.aor(),
      remoteUri: ruri,
      localDisplay: this.fromDisplay(),
      localCseq: 1,
      remoteCseq: 0,
      remoteTarget: ruri,
      routeSet: [],
      provisionalReceived: false,
      cancelRequested: false,
      userEnded: false,
      rtp,
      sdpAddress: sdpAddr.address,
      sdpPort: sdpAddr.port,
      sdpSessionId: Math.floor(Date.now() / 1000),
      sdpVersion: 1,
      remoteDtmf: false,
      reinviteBusy: false,
      lateOffer: false,
      mediaStarted: false,
    };
    this.calls.set(id, call);
    const invite = this.baseRequest('INVITE', ruri, call.localCseq, call.callId);
    invite.set('From', `${call.localDisplay}<${call.localUri}>;tag=${call.localTag}`);
    invite.set('To', `<${ruri}>`);
    invite.set('Contact', `<${this.contactUri()}>`);
    invite.set('Allow', ALLOW);
    invite.set('Content-Type', 'application/sdp');
    invite.body = this.localSdp(call, CODECS, 'sendrecv');
    call.invite = invite;
    this.log(`Appel sortant vers ${number}`);
    this.emitCalls();
    this.sendWithAuth(
      invite,
      0,
      (res) => this.onInviteResponse(call, res),
      (again) => {
        call.invite = again;
        call.localCseq = again.cseq().seq;
      },
    );
    return id;
  }

  private onInviteResponse(call: Call, res: SipMessage): void {
    if (res.status === 100) {
      // Le CANCEL est autorisé dès la première réponse provisoire (RFC 3261 §9.1).
      call.provisionalReceived = true;
      if (call.cancelRequested) this.sendCancel(call);
      return;
    }
    if (res.status < 200) {
      call.provisionalReceived = true;
      this.updateDialogFrom(call, res);
      if (call.cancelRequested) {
        this.sendCancel(call);
        return;
      }
      if (call.info.state === 'ended') return;
      if (res.body) {
        const media = parseSdp(res.body);
        const codec = media ? negotiateCodec(media, CODECS) : null;
        if (media && codec) {
          this.applyRemoteMedia(call, media, codec);
          call.info.state = 'early';
          this.emit('media', { type: 'ringback', on: false });
          this.startMedia(call);
        }
      } else if (call.info.state === 'dialing' || call.info.state === 'ringing') {
        if (res.status === 180) {
          call.info.state = 'ringing';
          this.emit('media', { type: 'ringback', on: true });
        }
      }
      this.emitCalls();
      return;
    }
    if (res.status < 300) {
      this.updateDialogFrom(call, res);
      call.lastAck = this.buildAck(call, res.cseq().seq);
      this.transport?.send(call.lastAck, this.target!).catch(() => undefined);
      if (call.cancelRequested || call.info.state === 'ended') {
        // Le correspondant a décroché alors que l'on venait d'annuler : on raccroche proprement.
        this.sendBye(call);
        return;
      }
      if (res.body) {
        const media = parseSdp(res.body);
        const codec = media ? negotiateCodec(media, CODECS) : null;
        if (!media || !codec) {
          this.sendBye(call);
          this.endCall(call, 'failed', 'Négociation audio impossible', 488);
          return;
        }
        this.applyRemoteMedia(call, media, codec);
      } else if (!call.remoteMedia) {
        this.sendBye(call);
        this.endCall(call, 'failed', 'Réponse sans description audio', 488);
        return;
      }
      this.emit('media', { type: 'ringback', on: false });
      this.activate(call);
      return;
    }
    // Échec définitif.
    if (call.info.state === 'ended') return;
    const outcome: CallOutcome = call.cancelRequested || res.status === 487 ? 'cancelled' : res.status === 486 || res.status === 600 ? 'busy' : 'failed';
    this.emit('media', { type: 'ringback', on: false });
    if (outcome === 'busy') this.emit('media', { type: 'tone', kind: 'busy' });
    else if (outcome === 'failed') this.emit('media', { type: 'tone', kind: 'error' });
    this.endCall(call, outcome, outcome === 'cancelled' ? 'Appel annulé' : failureText(res.status, res.reason), res.status);
  }

  private updateDialogFrom(call: Call, res: SipMessage): void {
    const toTag = tagOf(res.get('to'));
    if (!toTag) return;
    call.remoteTag = toTag;
    const contact = res.get('contact');
    if (contact) call.remoteTarget = parseNameAddr(contact).uri;
    const rr = res.getAll('record-route');
    if (rr.length) call.routeSet = rr.reverse();
  }

  private applyRemoteMedia(call: Call, media: RemoteMedia, codec: CodecChoice): void {
    call.remoteMedia = media;
    call.rtp.setRemote(media.address, media.port);
    call.rtp.setCodec(codec.pt, codec.name);
    call.rtp.setDtmfPt(media.dtmfPt);
    call.remoteDtmf = !!media.dtmfPt;
    call.info.codec = codec.name;
  }

  private buildAck(call: Call, seq: number): SipMessage {
    const ack = this.inDialogRequest(call, 'ACK', seq);
    return ack;
  }

  private inDialogRequest(call: Call, method: string, seq?: number): SipMessage {
    const cseq = seq ?? ++call.localCseq;
    const req = this.baseRequest(method, call.remoteTarget, cseq, call.callId);
    for (const r of call.routeSet) req.add('Route', r);
    const local = `${call.localDisplay}<${call.localUri}>;tag=${call.localTag}`;
    const remote = `<${call.remoteUri}>${call.remoteTag ? ';tag=' + call.remoteTag : ''}`;
    req.set('From', local);
    req.set('To', remote);
    return req;
  }

  private sendCancel(call: Call): void {
    const inv = call.invite;
    if (!inv || call.cancelSent === inv.branch()) return;
    call.cancelSent = inv.branch();
    const cancel = SipMessage.request('CANCEL', inv.uri);
    cancel.add('Via', inv.topVia());
    cancel.add('Max-Forwards', '70');
    for (const r of inv.getAll('route')) cancel.add('Route', r);
    cancel.add('From', inv.get('from')!);
    cancel.add('To', inv.get('to')!);
    cancel.add('Call-ID', inv.callId());
    cancel.add('CSeq', `${inv.cseq().seq} CANCEL`);
    cancel.add('User-Agent', this.cfg.userAgent);
    this.sendRequest(cancel, () => undefined);
  }

  private sendBye(call: Call): void {
    if (!call.remoteTag && call.info.direction === 'outgoing') return;
    const bye = this.inDialogRequest(call, 'BYE');
    this.sendWithAuth(bye, 0, () => undefined, (again) => (call.localCseq = again.cseq().seq));
  }

  hangup(id: string): void {
    const call = this.calls.get(id);
    if (!call || call.info.state === 'ended') return;
    call.userEnded = true;
    if (call.info.direction === 'incoming' && call.info.state === 'incoming') {
      this.reject(id);
      return;
    }
    if (call.info.answeredAt || call.info.state === 'connecting') {
      if (call.ok200) {
        // Raccroché avant l'ACK : on attend brièvement puis BYE.
        call.ok200 = undefined;
        if (call.ok200Timer) clearTimeout(call.ok200Timer);
        if (call.ok200Deadline) clearTimeout(call.ok200Deadline);
      }
      this.sendBye(call);
      this.emit('media', { type: 'tone', kind: 'end' });
      this.endCall(call, 'answered', 'Vous avez raccroché');
      return;
    }
    // Appel sortant pas encore décroché : CANCEL.
    call.cancelRequested = true;
    if (call.provisionalReceived) this.sendCancel(call);
    this.emit('media', { type: 'ringback', on: false });
    this.endCall(call, 'cancelled', 'Appel annulé');
  }

  // ───────────────────────────── Média ─────────────────────────────

  private async mediaAddress(rtp: RtpSession): Promise<{ address: string; port: number }> {
    const stun = this.cfg.stunServer.trim() ? parseHostPort(this.cfg.stunServer, 3478) : null;
    if (stun) {
      const r = await rtp.discoverPublic(stun);
      if (r) return r;
      this.log('STUN sans réponse : utilisation de l’adresse locale pour l’audio.');
    }
    return { address: this.transport!.localIp, port: rtp.localPort };
  }

  private localSdp(call: Call, codecs: CodecChoice[], direction: Direction): string {
    return buildSdp({
      address: call.sdpAddress,
      port: call.sdpPort,
      sessionId: call.sdpSessionId,
      version: call.sdpVersion,
      codecs,
      dtmfPt: DTMF_PT,
      direction,
    });
  }

  private activate(call: Call): void {
    if (call.info.state === 'ended') return;
    call.info.state = 'active';
    call.info.answeredAt = call.info.answeredAt ?? Date.now();
    this.applyDirection(call);
    this.startMedia(call);
    call.rtp.lastRxAt = Date.now();
    if (!call.watchdog) {
      call.watchdog = setInterval(() => {
        if (call.info.state !== 'active' || call.info.held || call.info.remoteHeld) return;
        if (Date.now() - call.rtp.lastRxAt > RTP_INACTIVITY_MS) {
          this.log('Aucun flux audio reçu depuis 60 s : fin de l’appel.');
          this.sendBye(call);
          this.emit('media', { type: 'tone', kind: 'error' });
          this.endCall(call, 'answered', 'Coupure réseau : plus de flux audio');
        }
      }, 5000);
    }
    this.emitCalls();
  }

  private startMedia(call: Call): void {
    if (call.mediaStarted) return;
    call.mediaStarted = true;
    call.rtp.on('audio', (pcm: Int16Array) => {
      if (this.audioCall() === call) this.emit('audio', pcm);
    });
    this.emit('media', { type: 'start' });
  }

  private applyDirection(call: Call): void {
    const held = call.info.held;
    call.rtp.setDirection(!held && !call.info.remoteHeld, !held);
  }

  /** Appel dont l'audio est actuellement routé vers le micro/haut-parleurs. */
  private audioCall(): Call | undefined {
    for (const c of this.calls.values()) {
      if ((c.info.state === 'active' || c.info.state === 'early' || c.info.state === 'connecting') && !c.info.held) return c;
    }
    return undefined;
  }

  /** Trame micro (PCM 8 kHz, 160 échantillons). */
  pushAudio(pcm: Int16Array): void {
    const call = this.audioCall();
    if (!call || !call.mediaStarted) return;
    call.rtp.sendAudio(call.info.muted ? new Int16Array(pcm.length) : pcm);
  }

  setMute(id: string, muted: boolean): void {
    const call = this.calls.get(id);
    if (!call) return;
    call.info.muted = muted;
    this.emitCalls();
  }

  setHold(id: string, held: boolean): void {
    const call = this.calls.get(id);
    if (!call || !call.info.answeredAt || call.info.state === 'ended' || call.reinviteBusy) return;
    if (call.info.held === held) return;
    if (!held) {
      // Reprise : les autres appels passent en attente.
      for (const other of this.calls.values()) if (other !== call && other.info.state === 'active' && !other.info.held) this.setHold(other.info.id, true);
    }
    call.reinviteBusy = true;
    call.sdpVersion++;
    const req = this.inDialogRequest(call, 'INVITE');
    req.set('Contact', `<${this.contactUri()}>`);
    req.set('Content-Type', 'application/sdp');
    const codec = call.info.codec === 'PCMU' ? CODECS[1] : CODECS[0];
    req.body = this.localSdp(call, [{ pt: call.rtp.codecName === codec.name ? codec.pt : codec.pt, name: codec.name }], held ? 'sendonly' : 'sendrecv');
    this.sendWithAuth(
      req,
      0,
      (res) => {
        if (res.status < 200) return;
        call.reinviteBusy = false;
        if (res.status < 300) {
          call.lastAck = this.buildAck(call, res.cseq().seq);
          this.transport?.send(call.lastAck, this.target!).catch(() => undefined);
          call.info.held = held;
          call.info.state = held ? 'held' : 'active';
          if (res.body) {
            const m = parseSdp(res.body);
            if (m) call.rtp.setRemote(m.address, m.port);
          }
          this.applyDirection(call);
          this.emitCalls();
        } else if (res.status === 481 || res.status === 408) {
          this.endCall(call, 'answered', 'Appel perdu');
        } else {
          this.log(`Mise en attente refusée (${res.status})`);
        }
      },
      (again) => (call.localCseq = again.cseq().seq),
    );
  }

  async sendDtmf(id: string, digit: string): Promise<void> {
    const call = this.calls.get(id);
    if (!call || (call.info.state !== 'active' && call.info.state !== 'early')) return;
    if (call.remoteDtmf) {
      await call.rtp.sendDtmf(digit);
    } else {
      const info = this.inDialogRequest(call, 'INFO');
      info.set('Content-Type', 'application/dtmf-relay');
      info.body = `Signal=${digit}\r\nDuration=160\r\n`;
      this.sendWithAuth(info, 0, () => undefined, (again) => (call.localCseq = again.cseq().seq));
    }
  }

  // ───────────────────────────── Fin d'appel ─────────────────────────────

  private endCall(call: Call, outcome: CallOutcome, reason: string, code?: number): void {
    if (call.info.state === 'ended') return;
    const wasAudio = this.audioCall() === call;
    call.info.state = 'ended';
    call.info.endedAt = Date.now();
    call.info.outcome = outcome;
    call.info.endReason = reason;
    call.info.statusCode = code;
    this.disposeCall(call);
    const st = call.rtp.stats;
    this.log(`Fin d'appel (${outcome}) : ${reason} — RTP envoyés ${st.sent} (micro ${st.micFrames}), reçus ${st.received}, perdus ${st.lost}`);
    this.emit('call-ended', { ...call.info });
    this.emitCalls();
    if (wasAudio && !this.audioCall()) this.emit('media', { type: 'stop' });
    // On conserve la structure brièvement pour absorber les retransmissions.
    setTimeout(() => {
      this.calls.delete(call.info.id);
      this.emitCalls();
    }, 4000);
  }

  private disposeCall(call: Call): void {
    if (call.ok200Timer) clearTimeout(call.ok200Timer);
    if (call.ok200Deadline) clearTimeout(call.ok200Deadline);
    if (call.watchdog) clearInterval(call.watchdog);
    call.rtp.close();
  }

  getCalls(): CallInfo[] {
    return [...this.calls.values()].map((c) => ({ ...c.info }));
  }

  private emitCalls(): void {
    this.emit('calls', this.getCalls());
  }
}

function encodeUser(u: string): string {
  return u.replace(/[^A-Za-z0-9\-_.!~*'()&=+$,;?/]/g, (c) => encodeURIComponent(c));
}

function parseHostPortOptional(s: string): { host: string; port?: number } {
  const hp = parseHostPort(s, -1);
  return { host: hp.host, port: hp.port === -1 ? undefined : hp.port };
}

/** Masque les éléments sensibles dans les journaux (réponses digest). */
export function maskSecrets(raw: string): string {
  return raw.replace(/(response=")[^"]*"/gi, '$1***"').replace(/(cnonce=")[^"]*"/gi, '$1***"');
}
