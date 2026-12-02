// Tests d'intégration contre un vrai serveur SIP (Asterisk) : enregistrement, appels, audio, DTMF.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SipUserAgent, type UaConfig } from '../src/main/sip/userAgent';
import type { CallInfo, TransportKind } from '../src/shared/types';
import { asteriskAvailable, startAsterisk, type Pbx } from './asterisk/harness';

const enabled = asteriskAvailable();
let pbx: Pbx;

function cfg(user: string, transport: TransportKind = 'udp', password = `s3cret-${user}`): UaConfig {
  return {
    displayName: user,
    server: '127.0.0.1:5070',
    outboundProxy: '',
    username: user,
    authUsername: '',
    number: '',
    transport,
    localPort: 0,
    expires: 120,
    stunServer: '',
    dialFormat: 'raw',
    countryCode: '33',
    rtpPortMin: 30000,
    rtpPortMax: 30999,
    enabled: true,
    password,
    userAgent: 'CALLDESK-PRO-test',
  };
}

function waitFor<T>(fn: () => T | undefined | false, ms = 10000, label = 'condition'): Promise<T> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const iv = setInterval(() => {
      const v = fn();
      if (v) {
        clearInterval(iv);
        resolve(v as T);
      } else if (Date.now() - start > ms) {
        clearInterval(iv);
        reject(new Error(`Délai dépassé : ${label}`));
      }
    }, 50);
  });
}

async function registered(ua: SipUserAgent): Promise<void> {
  await ua.start();
  await waitFor(() => ua.status.state === 'registered' || ua.status.state === 'failed', 10000, 'enregistrement');
  expect(ua.status.state).toBe('registered');
}

function tone(freq: number, n = 160, phase = { v: 0 }): Int16Array {
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = Math.round(Math.sin(phase.v) * 8000);
    phase.v += (2 * Math.PI * freq) / 8000;
  }
  return out;
}

function energy(frames: Int16Array[]): number {
  let s = 0;
  let n = 0;
  for (const f of frames) for (const x of f) {
    s += x * x;
    n++;
  }
  return n ? Math.sqrt(s / n) : 0;
}

describe.skipIf(!enabled)('SIP contre Asterisk', () => {
  beforeAll(async () => {
    pbx = await startAsterisk();
  }, 30000);
  afterAll(async () => {
    await pbx?.stop();
  });

  it('refuse un mauvais mot de passe', async () => {
    const ua = new SipUserAgent(cfg('alice', 'udp', 'mauvais'));
    await ua.start();
    await waitFor(() => ua.status.state === 'failed', 10000, 'échec');
    expect(ua.status.detail).toMatch(/refusé/);
    await ua.stop();
  });

  it.each(['udp', 'tcp'] as TransportKind[])('s’enregistre en %s et passe un appel avec audio (echo)', async (tp) => {
    const ua = new SipUserAgent(cfg('alice', tp));
    await registered(ua);
    const received: Int16Array[] = [];
    ua.on('audio', (pcm) => received.push(pcm));
    const id = await ua.call('600');
    await waitFor(() => ua.getCalls().find((c) => c.id === id && c.state === 'active'), 10000, 'décroché');
    const phase = { v: 0 };
    const iv = setInterval(() => ua.pushAudio(tone(1000, 160, phase)), 20);
    await new Promise((r) => setTimeout(r, 2500));
    clearInterval(iv);
    // L'écho renvoie notre tonalité : il doit y avoir de l'énergie dans le signal reçu.
    expect(received.length).toBeGreaterThan(50);
    expect(energy(received.slice(-50))).toBeGreaterThan(1000);
    expect(ua.getCalls()[0].codec).toBe('PCMA');
    ua.hangup(id);
    await waitFor(() => ua.getCalls().find((c) => c.id === id)?.state === 'ended', 5000, 'raccroché');
    await ua.stop();
  });

  it('signale une ligne occupée', async () => {
    const ua = new SipUserAgent(cfg('alice'));
    await registered(ua);
    let ended: CallInfo | undefined;
    ua.on('call-ended', (c) => (ended = c));
    await ua.call('486');
    await waitFor(() => ended, 10000, 'fin');
    expect(ended!.outcome).toBe('busy');
    expect(ended!.endReason).toBe('Ligne occupée');
    await ua.stop();
  });

  it('envoie des DTMF RFC 4733 reconnus par le serveur', async () => {
    const ua = new SipUserAgent(cfg('alice'));
    await registered(ua);
    const id = await ua.call('900');
    await waitFor(() => ua.getCalls().find((c) => c.state === 'active'), 10000, 'décroché');
    await new Promise((r) => setTimeout(r, 600));
    for (const d of ['4', '2', '7']) {
      await ua.sendDtmf(id, d);
      await new Promise((r) => setTimeout(r, 150));
    }
    await waitFor(() => fs.existsSync(path.join(pbx.runDir, 'dtmf.txt')), 8000, 'dtmf.txt');
    await new Promise((r) => setTimeout(r, 200));
    expect(fs.readFileSync(path.join(pbx.runDir, 'dtmf.txt'), 'utf8').trim()).toBe('427');
    await ua.stop();
  });

  it('détecte le raccrochage distant', async () => {
    const ua = new SipUserAgent(cfg('alice'));
    await registered(ua);
    let ended: CallInfo | undefined;
    ua.on('call-ended', (c) => (ended = c));
    await ua.call('901');
    await waitFor(() => ended, 10000, 'BYE distant');
    expect(ended!.outcome).toBe('answered');
    expect(ended!.endReason).toMatch(/raccroché/);
    await ua.stop();
  });

  it('appel entrant : présentation du numéro, décroché, audio bidirectionnel, mise en attente et raccrochage', async () => {
    const alice = new SipUserAgent(cfg('alice'));
    const bob = new SipUserAgent(cfg('bob'));
    await registered(alice);
    await registered(bob);
    let incoming: CallInfo | undefined;
    bob.on('incoming', (c) => (incoming = c));
    const bobAudio: Int16Array[] = [];
    const aliceAudio: Int16Array[] = [];
    bob.on('audio', (p) => bobAudio.push(p));
    alice.on('audio', (p) => aliceAudio.push(p));

    const aid = await alice.call('06 12 34 56 78');
    await waitFor(() => alice.getCalls().find((c) => c.state === 'ringing'), 10000, 'sonnerie côté appelant');
    await waitFor(() => incoming, 10000, 'appel entrant');
    expect(incoming!.number).toBe('0145678901');
    expect(incoming!.remoteName).toBe('Alice Martin');

    bob.answer(incoming!.id);
    await waitFor(() => alice.getCalls().find((c) => c.state === 'active'), 10000, 'alice active');
    await waitFor(() => bob.getCalls().find((c) => c.state === 'active'), 10000, 'bob actif');

    const pa = { v: 0 };
    const pb = { v: 0 };
    const iv = setInterval(() => {
      alice.pushAudio(tone(800, 160, pa));
      bob.pushAudio(tone(1200, 160, pb));
    }, 20);
    await new Promise((r) => setTimeout(r, 2000));
    expect(energy(bobAudio.slice(-40))).toBeGreaterThan(1000);
    expect(energy(aliceAudio.slice(-40))).toBeGreaterThan(1000);

    // Mise en attente puis reprise.
    alice.setHold(aid, true);
    await waitFor(() => alice.getCalls().find((c) => c.state === 'held'), 5000, 'en attente');
    alice.setHold(aid, false);
    await waitFor(() => alice.getCalls().find((c) => c.state === 'active'), 5000, 'reprise');

    // Muet : bob ne doit plus recevoir de signal.
    alice.setMute(aid, true);
    await new Promise((r) => setTimeout(r, 800));
    const before = bobAudio.length;
    await new Promise((r) => setTimeout(r, 600));
    expect(energy(bobAudio.slice(before))).toBeLessThan(200);
    alice.setMute(aid, false);
    clearInterval(iv);

    let bobEnded: CallInfo | undefined;
    bob.on('call-ended', (c) => (bobEnded = c));
    alice.hangup(aid);
    await waitFor(() => bobEnded, 5000, 'BYE reçu par bob');
    expect(bobEnded!.outcome).toBe('answered');
    await alice.stop();
    await bob.stop();
  });

  it('appel entrant annulé par l’appelant = appel manqué', async () => {
    const alice = new SipUserAgent(cfg('alice'));
    const bob = new SipUserAgent(cfg('bob'));
    await registered(alice);
    await registered(bob);
    let incoming: CallInfo | undefined;
    let bobEnded: CallInfo | undefined;
    bob.on('incoming', (c) => (incoming = c));
    bob.on('call-ended', (c) => (bobEnded = c));
    const aid = await alice.call('0612345678');
    await waitFor(() => incoming, 10000, 'appel entrant');
    alice.hangup(aid);
    await waitFor(() => bobEnded, 8000, 'CANCEL');
    expect(bobEnded!.outcome).toBe('missed');
    await alice.stop();
    await bob.stop();
  });

  it('refus d’un appel entrant : l’appelant reçoit occupé', async () => {
    const alice = new SipUserAgent(cfg('alice'));
    const bob = new SipUserAgent(cfg('bob'));
    await registered(alice);
    await registered(bob);
    let incoming: CallInfo | undefined;
    let aliceEnded: CallInfo | undefined;
    bob.on('incoming', (c) => (incoming = c));
    alice.on('call-ended', (c) => (aliceEnded = c));
    await alice.call('0612345678');
    await waitFor(() => incoming, 10000, 'appel entrant');
    bob.reject(incoming!.id);
    await waitFor(() => aliceEnded, 10000, 'fin côté appelant');
    expect(['busy', 'failed']).toContain(aliceEnded!.outcome);
    await alice.stop();
    await bob.stop();
  });

  it('annulation pendant la préparation audio (STUN lent) : aucune sonnerie fantôme', async () => {
    const alice = new SipUserAgent(cfg('alice'));
    const bob = new SipUserAgent({ ...cfg('bob'), stunServer: '127.0.0.1:9' }); // STUN muet : 1,5 s d'attente
    await registered(alice);
    await registered(bob);
    let incoming: CallInfo | undefined;
    bob.on('incoming', (c) => (incoming = c));
    const aid = await alice.call('0612345678');
    await new Promise((r) => setTimeout(r, 500));
    alice.hangup(aid);
    await new Promise((r) => setTimeout(r, 2500));
    expect(incoming).toBeUndefined();
    expect(bob.getCalls()).toHaveLength(0);
    await alice.stop();
    await bob.stop();
  });
});
