// MODE DÉMONSTRATION — strictement séparé du moteur SIP réel.
// Aucun appel n'est émis sur le réseau : les appels sont simulés localement pour découvrir l'interface.
// L'audio de votre micro vous est renvoyé (écho) afin de tester micro et haut-parleurs.
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { CallInfo, RegistrationStatus } from '../../shared/types';

interface DemoCall {
  info: CallInfo;
  timers: NodeJS.Timeout[];
}

const DEMO_CALLERS = [
  { number: '0612345678', name: 'Client démo' },
  { number: '0145678901', name: 'Standard démo' },
  { number: '0798765432', name: '' },
];

export class DemoEngine extends EventEmitter {
  status: RegistrationStatus = { state: 'demo', detail: 'Mode démonstration — aucun appel réel', since: Date.now() };
  lookupName: (num: string) => string | undefined = () => undefined;
  private calls = new Map<string, DemoCall>();
  private echo: Int16Array[] = [];

  async start(): Promise<void> {
    this.emit('registration', this.status);
  }

  async stop(): Promise<void> {
    for (const c of this.calls.values()) c.timers.forEach(clearTimeout);
    this.calls.clear();
  }

  async restart(): Promise<void> {
    this.emit('registration', this.status);
  }

  private emitCalls(): void {
    this.emit('calls', this.getCalls());
  }

  getCalls(): CallInfo[] {
    return [...this.calls.values()].map((c) => ({ ...c.info }));
  }

  async call(number: string): Promise<string> {
    const id = randomUUID();
    const c: DemoCall = {
      info: {
        id,
        direction: 'outgoing',
        number,
        contactName: this.lookupName(number),
        state: 'dialing',
        startedAt: Date.now(),
        muted: false,
        held: false,
        remoteHeld: false,
        demo: true,
        codec: 'DÉMO',
      },
      timers: [],
    };
    this.calls.set(id, c);
    this.emitCalls();
    // Numéros spéciaux de démonstration : se terminant par 486 = occupé, 404 = inexistant.
    const busy = /486$/.test(number.replace(/\D/g, ''));
    const missing = /404$/.test(number.replace(/\D/g, ''));
    c.timers.push(
      setTimeout(() => {
        if (c.info.state === 'ended') return;
        if (busy || missing) {
          this.emit('media', { type: 'tone', kind: busy ? 'busy' : 'error' });
          this.end(c, busy ? 'busy' : 'failed', busy ? 'Ligne occupée (démo)' : 'Numéro inexistant (démo)', busy ? 486 : 404);
          return;
        }
        c.info.state = 'ringing';
        this.emit('media', { type: 'ringback', on: true });
        this.emitCalls();
      }, 900),
    );
    if (!busy && !missing) {
      c.timers.push(
        setTimeout(() => {
          if (c.info.state === 'ended') return;
          this.emit('media', { type: 'ringback', on: false });
          this.activate(c);
        }, 4500),
      );
    }
    return id;
  }

  simulateIncoming(): void {
    const who = DEMO_CALLERS[Math.floor(Math.random() * DEMO_CALLERS.length)];
    const id = randomUUID();
    const c: DemoCall = {
      info: {
        id,
        direction: 'incoming',
        number: who.number,
        remoteName: who.name || undefined,
        contactName: this.lookupName(who.number),
        state: 'incoming',
        startedAt: Date.now(),
        muted: false,
        held: false,
        remoteHeld: false,
        demo: true,
        codec: 'DÉMO',
      },
      timers: [],
    };
    this.calls.set(id, c);
    // Sans réponse au bout de 25 s : appel manqué.
    c.timers.push(setTimeout(() => c.info.state === 'incoming' && this.end(c, 'missed', 'Appel manqué (démo)'), 25000));
    this.emit('incoming', { ...c.info });
    this.emitCalls();
  }

  private activate(c: DemoCall): void {
    for (const o of this.calls.values()) if (o !== c && o.info.state === 'active') this.setHold(o.info.id, true);
    c.info.state = 'active';
    c.info.answeredAt = Date.now();
    this.echo = [];
    this.emit('media', { type: 'start' });
    this.emitCalls();
  }

  answer(id: string): void {
    const c = this.calls.get(id);
    if (c && c.info.state === 'incoming') this.activate(c);
  }

  reject(id: string): void {
    const c = this.calls.get(id);
    if (c && c.info.state === 'incoming') this.end(c, 'rejected', 'Appel refusé (démo)');
  }

  hangup(id: string): void {
    const c = this.calls.get(id);
    if (!c || c.info.state === 'ended') return;
    if (c.info.state === 'incoming') return this.reject(id);
    this.emit('media', { type: 'ringback', on: false });
    if (c.info.answeredAt) this.emit('media', { type: 'tone', kind: 'end' });
    this.end(c, c.info.answeredAt ? 'answered' : 'cancelled', c.info.answeredAt ? 'Vous avez raccroché' : 'Appel annulé');
  }

  setMute(id: string, muted: boolean): void {
    const c = this.calls.get(id);
    if (!c) return;
    c.info.muted = muted;
    this.emitCalls();
  }

  setHold(id: string, held: boolean): void {
    const c = this.calls.get(id);
    if (!c || !c.info.answeredAt || c.info.state === 'ended') return;
    c.info.held = held;
    c.info.state = held ? 'held' : 'active';
    this.emitCalls();
  }

  async sendDtmf(): Promise<void> {
    /* rien à transmettre en démonstration */
  }

  /** Écho local retardé (~300 ms) pour tester le micro et les haut-parleurs. */
  pushAudio(pcm: Int16Array): void {
    const active = [...this.calls.values()].find((c) => c.info.state === 'active');
    if (!active) return;
    this.echo.push(active.info.muted ? new Int16Array(pcm.length) : Int16Array.from(pcm));
    if (this.echo.length > 15) this.emit('audio', this.echo.shift()!);
  }

  private end(c: DemoCall, outcome: CallInfo['outcome'], reason: string, code?: number): void {
    c.timers.forEach(clearTimeout);
    const wasActive = !!c.info.answeredAt;
    c.info.state = 'ended';
    c.info.endedAt = Date.now();
    c.info.outcome = outcome;
    c.info.endReason = reason;
    c.info.statusCode = code;
    this.emit('call-ended', { ...c.info });
    this.emitCalls();
    if (wasActive && ![...this.calls.values()].some((o) => o.info.state === 'active')) this.emit('media', { type: 'stop' });
    setTimeout(() => {
      this.calls.delete(c.info.id);
      this.emitCalls();
    }, 4000);
  }
}
