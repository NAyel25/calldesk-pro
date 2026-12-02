// Codecs G.711 A-law (PCMA) et µ-law (PCMU), ITU-T G.711.

function linearToAlaw(sample: number): number {
  let pcm = sample >> 3; // 13 bits
  let mask: number;
  if (pcm >= 0) mask = 0xd5;
  else {
    mask = 0x55;
    pcm = -pcm - 1;
  }
  const segEnd = [0x1f, 0x3f, 0x7f, 0xff, 0x1ff, 0x3ff, 0x7ff, 0xfff];
  let seg = 0;
  while (seg < 8 && pcm > segEnd[seg]) seg++;
  if (seg >= 8) return 0x7f ^ mask;
  let aval = seg << 4;
  aval |= seg < 2 ? (pcm >> 1) & 0x0f : (pcm >> seg) & 0x0f;
  return aval ^ mask;
}

function alawToLinear(a: number): number {
  a ^= 0x55;
  let t = (a & 0x0f) << 4;
  const seg = (a & 0x70) >> 4;
  if (seg === 0) t += 8;
  else if (seg === 1) t += 0x108;
  else {
    t += 0x108;
    t <<= seg - 1;
  }
  return a & 0x80 ? t : -t;
}

const BIAS = 0x84;
const CLIP = 32635;

function linearToUlaw(sample: number): number {
  let sign = (sample >> 8) & 0x80;
  if (sign) sample = -sample;
  if (sample > CLIP) sample = CLIP;
  sample += BIAS;
  let exponent = 7;
  for (let mask = 0x4000; (sample & mask) === 0 && exponent > 0; mask >>= 1) exponent--;
  const mantissa = (sample >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

function ulawToLinear(u: number): number {
  u = ~u & 0xff;
  const sign = u & 0x80;
  const exponent = (u >> 4) & 0x07;
  const mantissa = u & 0x0f;
  let sample = ((mantissa << 3) + BIAS) << exponent;
  sample -= BIAS;
  return sign ? -sample : sample;
}

// Tables précalculées pour le décodage.
const ALAW_DEC = new Int16Array(256);
const ULAW_DEC = new Int16Array(256);
for (let i = 0; i < 256; i++) {
  ALAW_DEC[i] = alawToLinear(i);
  ULAW_DEC[i] = ulawToLinear(i);
}
// Tables d'encodage sur 16 bits (indexées par échantillon + 32768).
const ALAW_ENC = new Uint8Array(65536);
const ULAW_ENC = new Uint8Array(65536);
for (let i = 0; i < 65536; i++) {
  ALAW_ENC[i] = linearToAlaw(i - 32768);
  ULAW_ENC[i] = linearToUlaw(i - 32768);
}

export type G711Kind = 'PCMA' | 'PCMU';

export function encodeG711(kind: G711Kind, pcm: Int16Array): Buffer {
  const out = Buffer.allocUnsafe(pcm.length);
  const t = kind === 'PCMA' ? ALAW_ENC : ULAW_ENC;
  for (let i = 0; i < pcm.length; i++) out[i] = t[pcm[i] + 32768];
  return out;
}

export function decodeG711(kind: G711Kind, data: Uint8Array): Int16Array {
  const out = new Int16Array(data.length);
  const t = kind === 'PCMA' ? ALAW_DEC : ULAW_DEC;
  for (let i = 0; i < data.length; i++) out[i] = t[data[i]];
  return out;
}

/** Octet représentant le silence. */
export function silenceByte(kind: G711Kind): number {
  return kind === 'PCMA' ? 0xd5 : 0xff;
}
