// Moteur audio de l'interface : micro -> réseau, réseau -> haut-parleurs, sonneries et tonalités.
// Le traitement réseau (RTP/G.711) est fait dans le processus principal ; ici on gère les périphériques Windows.
import type { AppSettings, MediaCommand } from '../../shared/types';
import { builtinRingtone, CUSTOM_RINGTONE } from './ringtones';

type SinkCtx = AudioContext & { setSinkId?: (id: string | { type: 'none' }) => Promise<void> };

const WORKLET_URL = new URL('./worklets/pcm-processor.js', document.baseURI).toString();

const DTMF_FREQS: Record<string, [number, number]> = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477], A: [697, 1633],
  '4': [770, 1209], '5': [770, 1336], '6': [770, 1477], B: [770, 1633],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477], C: [852, 1633],
  '*': [941, 1209], '0': [941, 1336], '#': [941, 1477], D: [941, 1633],
};

async function applySink(ctx: SinkCtx, deviceId: string): Promise<void> {
  if (!ctx.setSinkId) return;
  try {
    await ctx.setSinkId(deviceId === 'default' ? '' : deviceId);
  } catch (e) {
    console.warn('Sortie audio indisponible, utilisation de la sortie par défaut', e);
    try {
      await ctx.setSinkId('');
    } catch {
      /* ignoré */
    }
  }
}

export class AudioEngine {
  private settings: AppSettings;
  private callCtx: SinkCtx | null = null;
  private micStream: MediaStream | null = null;
  private capture: AudioWorkletNode | null = null;
  private playback: AudioWorkletNode | null = null;
  private micGain: GainNode | null = null;
  private spkGain: GainNode | null = null;
  private toneCtx: SinkCtx | null = null;
  private ringCtx: SinkCtx | null = null;
  private ringTimer: number | null = null;
  private ringbackTimer: number | null = null;
  private starting: Promise<void> | null = null;
  private active = false;
  micLevel = 0;
  spkLevel = 0;
  onError: (msg: string) => void = () => undefined;
  onFrame: (f: Int16Array) => void = () => undefined;

  constructor(settings: AppSettings) {
    this.settings = settings;
  }

  async updateSettings(s: AppSettings): Promise<void> {
    const prev = this.settings;
    this.settings = s;
    if (this.micGain) this.micGain.gain.value = s.micVolume;
    if (this.spkGain) this.spkGain.gain.value = s.speakerVolume;
    if (this.callCtx && prev.outputDeviceId !== s.outputDeviceId) await applySink(this.callCtx, s.outputDeviceId);
    if (this.toneCtx && prev.outputDeviceId !== s.outputDeviceId) await applySink(this.toneCtx, s.outputDeviceId);
    if (this.ringCtx && prev.ringDeviceId !== s.ringDeviceId) await applySink(this.ringCtx, s.ringDeviceId);
    const micChanged =
      prev.inputDeviceId !== s.inputDeviceId ||
      prev.echoCancellation !== s.echoCancellation ||
      prev.noiseSuppression !== s.noiseSuppression ||
      prev.autoGainControl !== s.autoGainControl;
    if (this.active && micChanged) await this.openMic();
  }

  handle(cmd: MediaCommand): void {
    switch (cmd.type) {
      case 'start':
        this.start();
        break;
      case 'stop':
        this.stop();
        break;
      case 'ringback':
        this.setRingback(cmd.on);
        break;
      case 'ringtone':
        this.setRingtone(cmd.on);
        break;
      case 'tone':
        this.playTone(cmd.kind);
        break;
      case 'dtmf':
        this.playDtmf(cmd.digit);
        break;
    }
  }

  // ───────────── Flux d'appel ─────────────

  start(): Promise<void> {
    if (this.active) return Promise.resolve();
    if (this.starting) return this.starting;
    this.starting = this.doStart().finally(() => (this.starting = null));
    return this.starting;
  }

  private async doStart(): Promise<void> {
    this.setRingback(false);
    const ctx = new AudioContext({ sampleRate: 8000, latencyHint: 'interactive' }) as SinkCtx;
    this.callCtx = ctx;
    await applySink(ctx, this.settings.outputDeviceId);
    await ctx.audioWorklet.addModule(WORKLET_URL);
    this.spkGain = new GainNode(ctx, { gain: this.settings.speakerVolume });
    this.playback = new AudioWorkletNode(ctx, 'calldesk-playback', { numberOfInputs: 0, outputChannelCount: [1] });
    this.playback.port.onmessage = (e) => {
      if (e.data?.level !== undefined) this.spkLevel = e.data.level;
    };
    this.playback.connect(this.spkGain).connect(ctx.destination);
    this.capture = new AudioWorkletNode(ctx, 'calldesk-capture', { numberOfOutputs: 1, outputChannelCount: [1] });
    this.capture.port.onmessage = (e) => {
      if (e.data instanceof ArrayBuffer) this.onFrame(new Int16Array(e.data));
      else if (e.data?.level !== undefined) this.micLevel = e.data.level;
    };
    // Le nœud de capture doit être relié à la destination pour être cadencé (sortie muette).
    const sink = new GainNode(ctx, { gain: 0 });
    this.capture.connect(sink).connect(ctx.destination);
    this.micGain = new GainNode(ctx, { gain: this.settings.micVolume });
    this.micGain.connect(this.capture);
    this.active = true;
    await this.openMic();
    if (ctx.state === 'suspended') await ctx.resume();
  }

  private async openMic(): Promise<void> {
    if (!this.callCtx || !this.micGain) return;
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    try {
      const s = this.settings;
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: s.inputDeviceId && s.inputDeviceId !== 'default' ? { exact: s.inputDeviceId } : undefined,
          echoCancellation: s.echoCancellation,
          noiseSuppression: s.noiseSuppression,
          autoGainControl: s.autoGainControl,
          channelCount: 1,
        },
        video: false,
      });
    } catch (e) {
      // Repli sur le micro par défaut si le périphérique choisi a été débranché.
      try {
        this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        this.onError('Microphone sélectionné indisponible : utilisation du micro par défaut.');
      } catch {
        this.onError(`Microphone inaccessible : ${(e as Error).message}. Vérifiez les autorisations Windows (Paramètres > Confidentialité > Microphone).`);
        return;
      }
    }
    const src = this.callCtx.createMediaStreamSource(this.micStream);
    src.connect(this.micGain);
    this.micStream.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (this.active) this.onError('Microphone déconnecté.');
    });
  }

  /** Trame reçue du réseau. */
  play(frame: Int16Array): void {
    if (!this.playback) return;
    const copy = frame.slice();
    this.playback.port.postMessage(copy.buffer, [copy.buffer]);
  }

  stop(): void {
    this.active = false;
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    this.capture?.disconnect();
    this.playback?.disconnect();
    this.capture = null;
    this.playback = null;
    this.callCtx?.close().catch(() => undefined);
    this.callCtx = null;
    this.micLevel = 0;
    this.spkLevel = 0;
  }

  get running(): boolean {
    return this.active;
  }

  // ───────────── Tonalités ─────────────

  private async toneContext(): Promise<SinkCtx> {
    if (!this.toneCtx || this.toneCtx.state === 'closed') {
      this.toneCtx = new AudioContext() as SinkCtx;
      await applySink(this.toneCtx, this.settings.outputDeviceId);
    }
    if (this.toneCtx.state === 'suspended') await this.toneCtx.resume();
    return this.toneCtx;
  }

  private beep(ctx: AudioContext, freqs: number[], start: number, dur: number, vol = 0.18): void {
    const g = new GainNode(ctx, { gain: 0 });
    g.connect(ctx.destination);
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.01);
    g.gain.setValueAtTime(vol, start + dur - 0.015);
    g.gain.linearRampToValueAtTime(0, start + dur);
    for (const f of freqs) {
      const o = new OscillatorNode(ctx, { frequency: f, type: 'sine' });
      o.connect(g);
      o.start(start);
      o.stop(start + dur + 0.02);
    }
  }

  /** Tonalité de retour d'appel française : 440 Hz, 1,5 s / 3,5 s. */
  private setRingback(on: boolean): void {
    if (this.ringbackTimer) {
      window.clearInterval(this.ringbackTimer);
      this.ringbackTimer = null;
    }
    if (!on) return;
    const cycle = async () => {
      const ctx = await this.toneContext();
      this.beep(ctx, [440], ctx.currentTime + 0.02, 1.5, 0.12 * this.settings.speakerVolume);
    };
    cycle();
    this.ringbackTimer = window.setInterval(cycle, 5000);
  }

  async playTone(kind: 'busy' | 'error' | 'end'): Promise<void> {
    const ctx = await this.toneContext();
    const t = ctx.currentTime + 0.05;
    const v = 0.14 * this.settings.speakerVolume;
    if (kind === 'busy') for (let i = 0; i < 4; i++) this.beep(ctx, [440], t + i, 0.5, v);
    else if (kind === 'error') [950, 1400, 1800].forEach((f, i) => this.beep(ctx, [f], t + i * 0.34, 0.33, v));
    else {
      this.beep(ctx, [620], t, 0.12, v);
      this.beep(ctx, [480], t + 0.16, 0.16, v);
    }
  }

  async playDtmf(digit: string): Promise<void> {
    const f = DTMF_FREQS[digit.toUpperCase()];
    if (!f) return;
    const ctx = await this.toneContext();
    this.beep(ctx, f, ctx.currentTime + 0.005, 0.11, 0.08 * this.settings.speakerVolume);
  }

  /** Fichier de sonnerie personnel décodé (mis en cache tant que le nom ne change pas). */
  private customCache: { name: string; buffer: AudioBuffer } | null = null;
  private previewCtx: SinkCtx | null = null;

  private async loadCustom(ctx: AudioContext): Promise<AudioBuffer | null> {
    const name = this.settings.customRingtoneName;
    if (!name) return null;
    if (this.customCache?.name === name) return this.customCache.buffer;
    try {
      const data = await window.calldesk.getCustomRingtone();
      if (!data || !data.byteLength) return null;
      const copy = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
      const buffer = await ctx.decodeAudioData(copy);
      this.customCache = { name, buffer };
      return buffer;
    } catch (e) {
      console.warn('Sonnerie personnelle illisible, sonnerie par défaut utilisée', e);
      return null;
    }
  }

  /**
   * Joue la sonnerie configurée sur `ctx`. Retourne une fonction d'arrêt.
   * `once` : un seul cycle (pré-écoute) ; sinon répétition jusqu'à l'arrêt.
   */
  private async playRingtone(ctx: AudioContext, once: boolean): Promise<() => void> {
    const vol = this.settings.ringVolume;
    if (this.settings.ringtone === CUSTOM_RINGTONE) {
      const buffer = await this.loadCustom(ctx);
      if (buffer) {
        const g = new GainNode(ctx, { gain: 0.9 * vol });
        g.connect(ctx.destination);
        const src = new AudioBufferSourceNode(ctx, { buffer, loop: !once });
        src.connect(g);
        src.start(ctx.currentTime + 0.05);
        if (once) src.stop(ctx.currentTime + 0.05 + Math.min(buffer.duration, 6));
        return () => {
          try {
            src.stop();
          } catch {
            /* déjà arrêtée */
          }
        };
      }
    }
    const rt = builtinRingtone(this.settings.ringtone);
    const v = 0.22 * vol;
    rt.play(ctx, ctx.currentTime + 0.05, v);
    if (once) return () => undefined;
    const timer = window.setInterval(() => rt.play(ctx, ctx.currentTime + 0.05, 0.22 * this.settings.ringVolume), rt.period);
    return () => window.clearInterval(timer);
  }

  private stopRing: (() => void) | null = null;

  /** Sonnerie d'appel entrant, jouée sur le périphérique de sonnerie choisi. */
  private async setRingtone(on: boolean): Promise<void> {
    this.stopRing?.();
    this.stopRing = null;
    if (this.ringTimer) {
      window.clearInterval(this.ringTimer);
      this.ringTimer = null;
    }
    if (!on) {
      this.ringCtx?.close().catch(() => undefined);
      this.ringCtx = null;
      return;
    }
    this.stopPreview();
    const ctx = new AudioContext() as SinkCtx;
    this.ringCtx = ctx;
    await applySink(ctx, this.settings.ringDeviceId);
    const stop = await this.playRingtone(ctx, false);
    if (this.ringCtx !== ctx) stop();
    else this.stopRing = stop;
  }

  private stopPreview(): void {
    this.previewCtx?.close().catch(() => undefined);
    this.previewCtx = null;
  }

  /** Pré-écoute de la sonnerie choisie (page Paramètres). */
  async previewRingtone(): Promise<void> {
    this.stopPreview();
    const ctx = new AudioContext() as SinkCtx;
    this.previewCtx = ctx;
    await applySink(ctx, this.settings.ringDeviceId);
    await this.playRingtone(ctx, true);
    const custom = this.settings.ringtone === CUSTOM_RINGTONE ? this.customCache?.buffer.duration ?? 0 : 0;
    const ms = custom ? Math.min(custom, 6) * 1000 + 300 : builtinRingtone(this.settings.ringtone).period;
    setTimeout(() => {
      if (this.previewCtx === ctx) this.stopPreview();
    }, ms);
  }

  /** Oublie le fichier personnel en cache (après import d'un nouveau fichier). */
  resetCustomRingtone(): void {
    this.customCache = null;
  }

  /** Test du haut-parleur depuis les paramètres. */
  async testSpeaker(deviceId: string): Promise<void> {
    const ctx = new AudioContext() as SinkCtx;
    await applySink(ctx, deviceId);
    const v = 0.15 * this.settings.speakerVolume;
    const t = ctx.currentTime + 0.05;
    [523.25, 659.25, 783.99].forEach((f, i) => this.beep(ctx, [f], t + i * 0.22, 0.2, v));
    setTimeout(() => ctx.close(), 1200);
  }
}

/** Mesure de niveau micro pour la page Paramètres. */
export class MicMeter {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private data = new Float32Array(1024);

  async start(s: AppSettings): Promise<void> {
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: s.inputDeviceId && s.inputDeviceId !== 'default' ? { exact: s.inputDeviceId } : undefined,
        echoCancellation: s.echoCancellation,
        noiseSuppression: s.noiseSuppression,
        autoGainControl: s.autoGainControl,
      },
    });
    this.ctx = new AudioContext();
    this.analyser = new AnalyserNode(this.ctx, { fftSize: 1024 });
    const g = new GainNode(this.ctx, { gain: s.micVolume });
    this.ctx.createMediaStreamSource(this.stream).connect(g).connect(this.analyser);
  }

  level(): number {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.data);
    let peak = 0;
    for (const v of this.data) peak = Math.max(peak, Math.abs(v));
    return Math.min(1, peak);
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => undefined);
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
  }
}
