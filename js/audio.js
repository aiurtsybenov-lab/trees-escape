'use strict';

/* All audio is synthesised on the fly with WebAudio — no asset files. */
class Sfx {
  constructor(){
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambient = null;
    this.ambientOn = false;
    this.noiseBuf = null;
    this.creakTimer = null;
  }

  init(){
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
    } catch (e){
      return false;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(this.ctx.destination);

    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return true;
  }

  resume(){
    if (this.ctx && this.ctx.state === 'suspended'){
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute(){
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.6;
    return this.muted;
  }

  tone(freq, dur, opts){
    if (!this.ctx || this.muted) return;
    opts = opts || {};
    const t0 = this.ctx.currentTime + (opts.delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + dur);
    const peak = Math.max(0.0002, opts.vol == null ? 0.12 : opts.vol);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  noise(dur, opts){
    if (!this.ctx || this.muted) return;
    opts = opts || {};
    const t0 = this.ctx.currentTime + (opts.delay || 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = opts.filter || 'bandpass';
    filt.frequency.setValueAtTime(Math.max(30, opts.freq || 800), t0);
    if (opts.to) filt.frequency.exponentialRampToValueAtTime(Math.max(30, opts.to), t0 + dur);
    filt.Q.value = opts.q == null ? 0.8 : opts.q;
    const g = this.ctx.createGain();
    const peak = Math.max(0.0002, opts.vol == null ? 0.12 : opts.vol);
    const atk = Math.min(opts.attack || 0.012, dur * 0.4);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.06);
  }

  play(name, opts){
    if (!this.ctx) return;
    this.resume();
    opts = opts || {};
    const v = opts.vol == null ? 1 : opts.vol;
    switch (name){
      case 'wake':
        this.noise(0.75, { freq: 460, to: 110, vol: 0.15 * v, q: 1.3 });
        this.tone(84, 0.8, { type: 'sawtooth', to: 44, vol: 0.10 * v });
        this.tone(198, 0.3, { type: 'triangle', to: 88, vol: 0.05 * v, delay: 0.02 });
        break;
      case 'poke':
        this.noise(0.1, { freq: 1700, to: 380, vol: 0.13 * v, q: 0.7 });
        this.tone(215, 0.13, { type: 'triangle', to: 78, vol: 0.13 * v });
        break;
      case 'lure':
        this.tone(660, 0.24, { type: 'triangle', vol: 0.09 * v });
        this.tone(990, 0.32, { type: 'sine', vol: 0.07 * v, delay: 0.08 });
        this.tone(1320, 0.42, { type: 'sine', vol: 0.045 * v, delay: 0.16 });
        break;
      case 'eatStart':
        this.noise(0.5, { freq: 950, to: 240, vol: 0.19 * v, q: 0.9 });
        this.tone(150, 0.45, { type: 'sawtooth', to: 58, vol: 0.1 * v });
        break;
      case 'eaten':
        this.noise(0.55, { freq: 720, to: 110, vol: 0.21 * v, q: 0.7 });
        this.tone(340, 0.5, { type: 'triangle', to: 110, vol: 0.09 * v });
        break;
      case 'death':
        this.tone(310, 1.15, { type: 'sawtooth', to: 34, vol: 0.3 * v });
        this.noise(1.5, { freq: 1300, to: 90, vol: 0.27 * v, q: 0.5, filter: 'lowpass' });
        this.tone(72, 1.5, { type: 'sine', to: 26, vol: 0.2 * v });
        break;
      case 'dash':
        this.noise(0.22, { freq: 1900, to: 480, vol: 0.09 * v, q: 0.8 });
        break;
      case 'deny':
        this.tone(150, 0.13, { type: 'square', vol: 0.04 * v });
        break;
      case 'unlock':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.65, { type: 'sine', vol: 0.08 * v, delay: i * 0.11 }));
        this.noise(1.3, { freq: 500, to: 2600, vol: 0.045 * v, q: 0.6 });
        break;
      case 'win':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.95, { type: 'triangle', vol: 0.075 * v, delay: i * 0.13 }));
        break;
      case 'ui':
        this.tone(520, 0.09, { type: 'sine', to: 780, vol: 0.055 * v });
        break;
      case 'step':
        this.noise(0.11, { freq: 250, to: 110, vol: 0.045 * v, q: 0.6, filter: 'lowpass' });
        break;
      case 'creak': {
        const base = 88 + Math.random() * 90;
        this.tone(base, 1.35, { type: 'sawtooth', to: base * 0.62, vol: 0.03 * v });
        this.noise(1.1, { freq: 280 + Math.random() * 320, to: 130, vol: 0.024 * v, q: 3.2 });
        break;
      }
    }
  }

  startAmbient(){
    if (!this.ctx || this.ambientOn) return;
    this.ambientOn = true;
    const t0 = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 300;
    lp.Q.value = 0.5;
    const g = this.ctx.createGain();
    g.gain.value = 0.05;
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07;
    const lfoG = this.ctx.createGain();
    lfoG.gain.value = 0.028;
    lfo.connect(lfoG);
    lfoG.connect(g.gain);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start(t0);
    lfo.start(t0);

    const src2 = this.ctx.createBufferSource();
    src2.buffer = this.noiseBuf;
    src2.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2100;
    bp.Q.value = 0.7;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.0075;
    src2.connect(bp);
    bp.connect(g2);
    g2.connect(this.master);
    src2.start(t0);

    this.ambient = { src, src2, lfo, g };

    this.creakTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      if (Math.random() < 0.55) this.play('creak', { vol: 0.5 });
    }, 5200);
  }
}
