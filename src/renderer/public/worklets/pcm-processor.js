// AudioWorklet CALLDESK PRO : capture micro et lecture réseau en PCM 16 bits, 8 kHz, trames de 20 ms.
const FRAME = 160;

class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Int16Array(FRAME);
    this.pos = 0;
    this.level = 0;
    this.n = 0;
  }
  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input) return true;
    let peak = 0;
    for (let i = 0; i < input.length; i++) {
      let s = input[i];
      if (s > 1) s = 1;
      else if (s < -1) s = -1;
      const a = s < 0 ? -s : s;
      if (a > peak) peak = a;
      this.buf[this.pos++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.pos === FRAME) {
        this.port.postMessage(this.buf.buffer, [this.buf.buffer]);
        this.buf = new Int16Array(FRAME);
        this.pos = 0;
      }
    }
    this.level = Math.max(peak, this.level * 0.92);
    if (++this.n % 8 === 0) this.port.postMessage({ level: this.level });
    return true;
  }
}

class PlaybackProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = [];
    this.current = null;
    this.offset = 0;
    this.buffered = 0;
    this.started = false;
    this.target = FRAME * 3; // ~60 ms de tampon de gigue
    this.max = FRAME * 12; // au-delà de 240 ms on rattrape le retard
    this.level = 0;
    this.n = 0;
    this.port.onmessage = (e) => {
      if (e.data === 'flush') {
        this.queue = [];
        this.current = null;
        this.buffered = 0;
        this.started = false;
        return;
      }
      const frame = new Int16Array(e.data);
      this.queue.push(frame);
      this.buffered += frame.length;
      while (this.buffered > this.max && this.queue.length > 1) {
        this.buffered -= this.queue.shift().length;
      }
    };
  }
  process(_inputs, outputs) {
    const out = outputs[0][0];
    if (!this.started && this.buffered < this.target) {
      out.fill(0);
      return true;
    }
    this.started = true;
    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      if (!this.current || this.offset >= this.current.length) {
        this.current = this.queue.shift() || null;
        this.offset = 0;
        if (!this.current) {
          // Sous-alimentation : silence et on reconstitue le tampon.
          out.fill(0, i);
          this.started = false;
          this.buffered = 0;
          break;
        }
      }
      const v = this.current[this.offset++] / 32768;
      this.buffered--;
      out[i] = v;
      const a = v < 0 ? -v : v;
      if (a > peak) peak = a;
    }
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out);
    this.level = Math.max(peak, this.level * 0.92);
    if (++this.n % 8 === 0) this.port.postMessage({ level: this.level });
    return true;
  }
}

registerProcessor('calldesk-capture', CaptureProcessor);
registerProcessor('calldesk-playback', PlaybackProcessor);
