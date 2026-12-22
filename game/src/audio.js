// Procedural WebAudio: engine hum, countdown beeps, pickups and fanfare.
// No audio files, created lazily on the first key press or click so the
// browser's autoplay rules are respected. Everything is best-effort: if
// WebAudio is missing the game simply plays silent.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    // Two detuned saws through a lowpass make a passable little engine.
    this.engine = this.ctx.createOscillator();
    this.engine.type = 'sawtooth';
    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engine.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engine.start();
    sub.start();
    this.sub = sub;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  engineAt(speedFrac, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 62 + Math.abs(speedFrac) * 210;
    this.engine.frequency.setTargetAtTime(freq, t, 0.05);
    this.sub.frequency.setTargetAtTime(freq * 0.5 + 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 : 0.0, t, 0.09);
  }

  tone(freq, dur = 0.16, type = 'sine', gain = 0.22, delay = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur = 0.25, gain = 0.16, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  play(event) {
    if (!this.ctx) return;
    switch (event.type) {
      case 'count':
        this.tone(event.n === 0 ? 880 : 440, event.n === 0 ? 0.4 : 0.18, 'square', 0.16);
        break;
      case 'go':
        this.tone(880, 0.45, 'square', 0.18);
        this.tone(1320, 0.45, 'sine', 0.14, 0.02);
        break;
      case 'pickup':
        this.tone(784, 0.12, 'sine', 0.2);
        this.tone(1175, 0.18, 'sine', 0.2, 0.09);
        break;
      case 'item':
        if (event.item === 'turbo' || event.item === 'star') {
          this.noise(0.5, 0.14);
          this.tone(320, 0.5, 'sawtooth', 0.08, 0, 980);
        } else if (event.item === 'shield') {
          this.tone(520, 0.35, 'sine', 0.16, 0, 780);
        } else {
          this.tone(660, 0.14, 'triangle', 0.18, 0, 440);
        }
        break;
      case 'miniTurbo':
        this.noise(0.32, 0.12);
        this.tone(420, 0.32, 'sawtooth', 0.07, 0, 900);
        break;
      case 'spin':
        this.tone(700, 0.55, 'triangle', 0.18, 0, 160);
        break;
      case 'bump':
        this.noise(0.14, 0.2);
        this.tone(120, 0.16, 'sine', 0.24, 0, 70);
        break;
      case 'shieldPop':
        this.tone(980, 0.22, 'sine', 0.18, 0, 1400);
        break;
      case 'lap':
        this.tone(659, 0.14, 'triangle', 0.18);
        this.tone(880, 0.2, 'triangle', 0.18, 0.12);
        break;
      case 'finish':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.2, i * 0.16));
        break;
      default:
        break;
    }
  }
}
