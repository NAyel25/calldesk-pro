// Sonneries intégrées, synthétisées en temps réel (aucun fichier audio embarqué).
// Chaque sonnerie joue un « cycle » répété toutes les `period` millisecondes.

export interface Ringtone {
  id: string;
  label: string;
  period: number;
  play(ctx: AudioContext, t: number, vol: number): void;
}

/** Note brève à enveloppe rectangulaire adoucie (bips, sonneries électroniques). */
function tone(ctx: AudioContext, freqs: number[], start: number, dur: number, vol: number, type: OscillatorType = 'sine'): void {
  const g = new GainNode(ctx, { gain: 0 });
  g.connect(ctx.destination);
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(vol, start + 0.01);
  g.gain.setValueAtTime(vol, Math.max(start + 0.011, start + dur - 0.015));
  g.gain.linearRampToValueAtTime(0, start + dur);
  for (const f of freqs) {
    const o = new OscillatorNode(ctx, { frequency: f, type });
    o.connect(g);
    o.start(start);
    o.stop(start + dur + 0.02);
  }
}

/** Note percussive à décroissance exponentielle avec harmoniques (cloche, marimba). */
function struck(ctx: AudioContext, freq: number, start: number, decay: number, vol: number, partials: Array<[number, number]>): void {
  const g = new GainNode(ctx, { gain: 0 });
  g.connect(ctx.destination);
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(vol, start + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, start + decay);
  for (const [ratio, amp] of partials) {
    const pg = new GainNode(ctx, { gain: amp });
    pg.connect(g);
    const o = new OscillatorNode(ctx, { frequency: freq * ratio, type: 'sine' });
    o.connect(pg);
    o.start(start);
    o.stop(start + decay + 0.05);
  }
}

const BELL: Array<[number, number]> = [[1, 0.6], [2.76, 0.25], [5.4, 0.1], [8.93, 0.05]];
const MARIMBA: Array<[number, number]> = [[1, 0.8], [4, 0.15], [10, 0.04]];

export const RINGTONES: Ringtone[] = [
  {
    id: 'trille',
    label: 'Trille (par défaut)',
    period: 3000,
    play(ctx, t, v) {
      for (let burst = 0; burst < 2; burst++) for (let i = 0; i < 8; i++) tone(ctx, [i % 2 ? 1046.5 : 784], t + burst * 0.7 + i * 0.06, 0.055, v);
    },
  },
  {
    id: 'classique',
    label: 'Téléphone classique',
    period: 4000,
    play(ctx, t, v) {
      // Timbre de sonnerie mécanique : battement rapide entre deux fréquences.
      for (let burst = 0; burst < 2; burst++) for (let i = 0; i < 20; i++) tone(ctx, [i % 2 ? 1300 : 1150, 2400], t + burst * 1.4 + i * 0.05, 0.045, v * 0.55, 'triangle');
    },
  },
  {
    id: 'carillon',
    label: 'Carillon',
    period: 4000,
    play(ctx, t, v) {
      [659.25, 523.25, 587.33, 392].forEach((f, i) => struck(ctx, f, t + i * 0.45, 1.6, v, BELL));
    },
  },
  {
    id: 'marimba',
    label: 'Marimba',
    period: 3000,
    play(ctx, t, v) {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25];
      for (let rep = 0; rep < 2; rep++) notes.forEach((f, i) => struck(ctx, f, t + rep * 1.1 + i * 0.13, 0.5, v, MARIMBA));
    },
  },
  {
    id: 'douce',
    label: 'Douce',
    period: 4500,
    play(ctx, t, v) {
      [440, 554.37, 659.25].forEach((f, i) => struck(ctx, f, t + i * 0.35, 2.2, v * 0.8, [[1, 0.8], [2, 0.12]]));
    },
  },
  {
    id: 'numerique',
    label: 'Numérique',
    period: 2500,
    play(ctx, t, v) {
      for (let burst = 0; burst < 2; burst++) for (let i = 0; i < 3; i++) tone(ctx, [1400], t + burst * 0.6 + i * 0.13, 0.08, v * 0.45, 'square');
    },
  },
  {
    id: 'pulsation',
    label: 'Pulsation',
    period: 2000,
    play(ctx, t, v) {
      tone(ctx, [880], t, 0.18, v);
      tone(ctx, [880], t + 0.3, 0.18, v);
    },
  },
];

export const CUSTOM_RINGTONE = 'custom';

export function builtinRingtone(id: string): Ringtone {
  return RINGTONES.find((r) => r.id === id) ?? RINGTONES[0];
}
