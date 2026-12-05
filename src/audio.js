/** Lightweight Web Audio SFX + ambient bed (original procedural sounds). */

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ready = false;
    this._bgNodes = null;
    this._unlocked = false;
  }

  async init(onProgress) {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(this.ctx.destination);
    this.ready = true;
    onProgress?.();
  }

  async unlock() {
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") await this.ctx.resume();
    this._unlocked = true;
    this.playBg();
  }

  playBg() {
    if (!this.ready || this._bgNodes) return;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.045;
    gain.connect(this.master);

    // Soft wind-ish noise bed
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 2.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 600;
    noise.connect(filter);
    filter.connect(gain);
    noise.start();

    // Distant cricket / night chirp layer (always low; louder at night via external setNight)
    const chirpGain = ctx.createGain();
    chirpGain.gain.value = 0.0;
    chirpGain.connect(this.master);
    this._bgNodes = { noise, gain, chirpGain, filter };
    this._scheduleChirps();
  }

  setNightMix(nightAmount) {
    if (!this._bgNodes) return;
    this._bgNodes.gain.gain.value = 0.035 + nightAmount * 0.025;
    this._bgNodes.filter.frequency.value = 550 + nightAmount * 400;
    this._bgNodes.chirpGain.gain.value = nightAmount * 0.04;
  }

  _scheduleChirps() {
    if (!this._bgNodes) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 3200 + Math.random() * 900;
    g.gain.value = 0;
    osc.connect(g);
    g.connect(this._bgNodes.chirpGain);
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.7, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.start(t);
    osc.stop(t + 0.1);
    const delay = 0.4 + Math.random() * 1.8;
    setTimeout(() => this._scheduleChirps(), delay * 1000);
  }

  playSplit() {
    if (!this.ready || !this._unlocked) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // Sharp crack
    const bufferSize = Math.floor(ctx.sampleRate * 0.18);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 900 + Math.random() * 700;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.value = 0.9;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(t);

    // Low thud
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    og.gain.setValueAtTime(0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(og);
    og.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  playDrop() {
    if (!this.ready || !this._unlocked) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playStack() {
    if (!this.ready || !this._unlocked) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.08);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = 0.35;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 700;
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start(t);
  }
}
