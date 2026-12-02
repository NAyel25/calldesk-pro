// Orchestration téléphonie : choix du moteur (SIP réel ou démonstration), historique, notifications.
import { EventEmitter } from 'node:events';
import type { CallInfo, CallRecord, MediaCommand, RegistrationStatus } from '../shared/types';
import { isDialable } from '../shared/phone';
import { SipUserAgent } from './sip/userAgent';
import { DemoEngine } from './demo/demoEngine';
import type { AppDatabase } from './db';
import type { ConfigStore } from './config';
import type { SecretBox } from './secure';

export interface PhoneEngine extends EventEmitter {
  status: RegistrationStatus;
  lookupName: (n: string) => string | undefined;
  start(): Promise<void>;
  stop(): Promise<void>;
  restart(): Promise<void>;
  call(number: string): Promise<string>;
  answer(id: string): void;
  reject(id: string): void;
  hangup(id: string): void;
  setMute(id: string, muted: boolean): void;
  setHold(id: string, held: boolean): void;
  sendDtmf(id: string, digit: string): Promise<void>;
  pushAudio(pcm: Int16Array): void;
  getCalls(): CallInfo[];
}

export interface PhoneEvents {
  registration: (s: RegistrationStatus) => void;
  calls: (c: CallInfo[]) => void;
  audio: (pcm: Int16Array) => void;
  media: (m: MediaCommand) => void;
  incoming: (c: CallInfo) => void;
  historyChanged: () => void;
  log: (line: string, verbose: boolean) => void;
}

export class PhoneService extends EventEmitter {
  private engine: PhoneEngine | null = null;
  private ringing = false;
  status: RegistrationStatus = { state: 'unconfigured', detail: 'Aucun compte SIP configuré', since: Date.now() };

  constructor(
    private config: ConfigStore,
    private secrets: SecretBox,
    private db: AppDatabase,
    private userAgent: string,
  ) {
    super();
  }

  get isDemo(): boolean {
    return this.config.settings.mode === 'demo';
  }

  async start(): Promise<void> {
    await this.stopEngine();
    if (this.isDemo) {
      this.attach(new DemoEngine());
      await this.engine!.start();
      return;
    }
    const a = this.config.account;
    const password = this.secrets.getSecret('sip-password');
    if (!a.server || !a.username || !password) {
      this.setStatus({ state: 'unconfigured', detail: 'Aucun compte SIP configuré', since: Date.now() });
      return;
    }
    if (!a.enabled) {
      this.setStatus({ state: 'disabled', detail: 'Compte désactivé', since: Date.now() });
      return;
    }
    const ua = new SipUserAgent({ ...a, password, userAgent: this.userAgent });
    this.attach(ua);
    await ua.start();
  }

  private attach(engine: PhoneEngine): void {
    this.engine = engine;
    engine.lookupName = (n) => this.db.findName(n);
    engine.on('registration', (s: RegistrationStatus) => this.setStatus(s));
    engine.on('calls', (calls: CallInfo[]) => this.onCalls(calls));
    engine.on('audio', (pcm: Int16Array) => this.emit('audio', pcm));
    engine.on('media', (m: MediaCommand) => this.emit('media', m));
    engine.on('incoming', (c: CallInfo) => this.emit('incoming', c));
    engine.on('call-ended', (c: CallInfo) => this.record(c));
    engine.on('log', (line: string) => this.emit('log', line, line.startsWith('>>>') || line.startsWith('<<<')));
  }

  private async stopEngine(): Promise<void> {
    const e = this.engine;
    this.engine = null;
    if (e) {
      await e.stop().catch(() => undefined);
      e.removeAllListeners();
    }
    this.setRinging(false);
    this.emit('calls', []);
    this.emit('media', { type: 'stop' });
  }

  async stop(): Promise<void> {
    await this.stopEngine();
  }

  async restart(): Promise<void> {
    await this.engine?.restart();
  }

  private setStatus(s: RegistrationStatus): void {
    this.status = s;
    this.emit('registration', s);
  }

  private onCalls(calls: CallInfo[]): void {
    this.setRinging(calls.some((c) => c.state === 'incoming'));
    this.emit('calls', calls);
  }

  private setRinging(on: boolean): void {
    if (on === this.ringing) return;
    this.ringing = on;
    this.emit('media', { type: 'ringtone', on });
  }

  private record(c: CallInfo): void {
    const rec: CallRecord = {
      id: c.id,
      direction: c.direction,
      number: c.number,
      name: c.contactName ?? c.remoteName ?? null,
      startedAt: c.startedAt,
      answeredAt: c.answeredAt ?? null,
      endedAt: c.endedAt ?? Date.now(),
      duration: c.answeredAt ? Math.round(((c.endedAt ?? Date.now()) - c.answeredAt) / 1000) : 0,
      outcome: c.outcome ?? 'failed',
      reason: c.endReason ?? null,
      demo: c.demo,
    };
    try {
      this.db.addCall(rec);
      this.emit('historyChanged');
    } catch (e) {
      this.emit('log', `Erreur d'écriture de l'historique : ${(e as Error).message}`, false);
    }
    if (rec.outcome === 'missed') this.emit('missed', c);
  }

  getCalls(): CallInfo[] {
    return this.engine?.getCalls() ?? [];
  }

  async dial(number: string): Promise<{ ok: boolean; error?: string; callId?: string }> {
    if (!isDialable(number)) return { ok: false, error: 'Numéro invalide' };
    if (!this.engine) return { ok: false, error: this.status.detail || 'Ligne non disponible' };
    if (this.getCalls().some((c) => ['dialing', 'ringing', 'early', 'connecting'].includes(c.state))) {
      return { ok: false, error: 'Un appel est déjà en cours de numérotation' };
    }
    try {
      // L'appel en cours éventuel est mis en attente avant d'en lancer un nouveau.
      for (const c of this.getCalls()) if (c.state === 'active') this.engine.setHold(c.id, true);
      const callId = await this.engine.call(number);
      return { ok: true, callId };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  answer(id: string): void {
    this.engine?.answer(id);
  }
  reject(id: string): void {
    this.engine?.reject(id);
  }
  hangup(id: string): void {
    this.engine?.hangup(id);
  }
  setMute(id: string, m: boolean): void {
    this.engine?.setMute(id, m);
  }
  setHold(id: string, h: boolean): void {
    this.engine?.setHold(id, h);
  }
  async sendDtmf(id: string, d: string): Promise<void> {
    if (/^[0-9*#A-D]$/i.test(d)) await this.engine?.sendDtmf(id, d);
  }
  pushAudio(pcm: Int16Array): void {
    this.engine?.pushAudio(pcm);
  }
  simulateIncoming(): void {
    if (this.engine instanceof DemoEngine) this.engine.simulateIncoming();
  }
}
