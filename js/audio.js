'use strict';

/* All audio is synthesised on the fly with WebAudio — no asset files.
   The mood is "sunny forest": soft breeze, birds, cartoon bonks and pops. */
class Sfx {
  constructor(){
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.volume = 0.7;
    this.ambientOn = false;
    this.noiseBuf = null;
    this.timers = [];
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
    this.applyGain();
    this.master.connect(this.ctx.destination);

    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return true;
  }

  applyGain(){
    if (this.master) this.master.gain.value = this.muted ? 0 : U.clamp(this.volume, 0, 1) * 0.85;
  }

  setVolume(v){
    this.volume = U.clamp(v, 0, 1);
    this.applyGain();
  }

  setMuted(m){
    this.muted = !!m;
    this.applyGain();
  }

  toggleMute(){
    this.setMuted(!this.muted);
    return this.muted;
  }

  resume(){
    if (this.ctx && this.ctx.state === 'suspended'){
      this.ctx.resume().catch(() => {});
    }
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
    g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(opts.attack || 0.02, dur * 0.3));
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
      case 'ui':
        this.tone(520, 0.09, { type: 'sine', to: 820, vol: 0.09 * v });
        break;
      case 'uiBig':
        this.tone(440, 0.1, { type: 'triangle', to: 660, vol: 0.11 * v });
        this.tone(660, 0.16, { type: 'triangle', to: 990, vol: 0.09 * v, delay: 0.07 });
        break;
      case 'start':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.32, { type: 'triangle', vol: 0.085 * v, delay: i * 0.07 }));
        break;
      case 'deny':
        this.tone(180, 0.12, { type: 'square', vol: 0.05 * v });
        this.tone(140, 0.16, { type: 'square', vol: 0.05 * v, delay: 0.1 });
        break;
      case 'step':
        this.noise(0.07, { freq: 420, to: 180, vol: 0.035 * v, q: 0.6, filter: 'lowpass' });
        break;
      case 'dash':
        this.noise(0.24, { freq: 700, to: 2600, vol: 0.12 * v, q: 0.7 });
        this.tone(300, 0.2, { type: 'sine', to: 720, vol: 0.05 * v });
        break;
      case 'hurt':
        this.tone(380, 0.2, { type: 'square', to: 110, vol: 0.11 * v });
        this.noise(0.18, { freq: 900, to: 240, vol: 0.14 * v, q: 0.7, filter: 'lowpass' });
        this.tone(120, 0.22, { type: 'sine', to: 52, vol: 0.16 * v, delay: 0.01 });
        break;
      case 'death':
        [392, 370, 349, 311, 262, 196].forEach((f, i) => {
          this.tone(f, 0.34, { type: 'triangle', to: f * 0.94, vol: 0.12 * v, delay: i * 0.16 });
        });
        this.noise(0.9, { freq: 500, to: 120, vol: 0.08 * v, q: 0.5, filter: 'lowpass', delay: 0.75 });
        break;
      case 'smashWind':
        this.noise(0.62, { freq: 180, to: 520, vol: 0.07 * v, q: 2.2, attack: 0.3 });
        this.tone(110, 0.6, { type: 'sawtooth', to: 220, vol: 0.035 * v, attack: 0.3 });
        break;
      case 'smash':
        this.tone(130, 0.32, { type: 'sine', to: 42, vol: 0.3 * v });
        this.noise(0.3, { freq: 620, to: 110, vol: 0.24 * v, q: 0.6, filter: 'lowpass' });
        this.noise(0.08, { freq: 2400, to: 700, vol: 0.1 * v, q: 0.8, delay: 0.005 });
        break;
      case 'aim':
        this.tone(1200, 0.05, { type: 'square', vol: 0.035 * v });
        this.tone(1600, 0.05, { type: 'square', vol: 0.03 * v, delay: 0.06 });
        break;
      case 'shot':
        this.noise(0.16, { freq: 1900, to: 300, vol: 0.24 * v, q: 0.5 });
        this.tone(520, 0.13, { type: 'square', to: 90, vol: 0.14 * v });
        this.tone(140, 0.2, { type: 'sine', to: 50, vol: 0.18 * v });
        break;
      case 'thock':
        this.noise(0.07, { freq: 1100, to: 380, vol: 0.13 * v, q: 1.4 });
        this.tone(260, 0.08, { type: 'triangle', to: 130, vol: 0.08 * v });
        break;
      case 'rustle':
        this.noise(0.35, { freq: 2600, to: 1400, vol: 0.07 * v, q: 0.6, attack: 0.12 });
        break;
      case 'whirl':
        this.noise(0.42, { freq: 380, to: 1900, vol: 0.12 * v, q: 1.1, attack: 0.1 });
        this.noise(0.5, { freq: 1700, to: 420, vol: 0.11 * v, q: 1.1, delay: 0.36 });
        break;
      case 'lob':
        this.tone(1300, 0.75, { type: 'sine', to: 320, vol: 0.045 * v, attack: 0.05 });
        break;
      case 'coneHit':
        this.tone(160, 0.22, { type: 'sine', to: 56, vol: 0.24 * v });
        this.noise(0.2, { freq: 800, to: 160, vol: 0.18 * v, q: 0.6, filter: 'lowpass' });
        break;
      case 'whipWind':
        this.noise(0.7, { freq: 140, to: 420, vol: 0.08 * v, q: 1.8, attack: 0.3 });
        this.tone(92, 0.7, { type: 'triangle', to: 150, vol: 0.05 * v, attack: 0.3 });
        break;
      case 'whip':
        this.noise(0.34, { freq: 300, to: 2600, vol: 0.2 * v, q: 0.7 });
        this.noise(0.3, { freq: 240, to: 90, vol: 0.2 * v, q: 0.6, filter: 'lowpass', delay: 0.04 });
        this.tone(180, 0.25, { type: 'sawtooth', to: 70, vol: 0.08 * v });
        break;
      case 'win':
        [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', vol: 0.1 * v, delay: i * 0.1 }));
        [262, 330, 392, 523].forEach((f) => this.tone(f, 1.1, { type: 'sine', vol: 0.07 * v, delay: 0.7 }));
        break;
      case 'checkpoint':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.1 * v, delay: i * 0.065 }));
        this.tone(392, 0.4, { type: 'sine', vol: 0.06 * v });
        break;
      case 'respawn':
        this.tone(440, 0.2, { type: 'sine', to: 660, vol: 0.08 * v });
        this.tone(660, 0.26, { type: 'triangle', to: 880, vol: 0.07 * v, delay: 0.1 });
        break;
      case 'fallWhoosh':
        this.noise(0.9, { freq: 2600, to: 260, vol: 0.16 * v, q: 1.1, attack: 0.15 });
        this.tone(900, 0.9, { type: 'sine', to: 120, vol: 0.05 * v, attack: 0.1 });
        break;
      case 'treeCrash':
        this.tone(110, 0.5, { type: 'sine', to: 30, vol: 0.38 * v });
        this.noise(0.55, { freq: 700, to: 80, vol: 0.32 * v, q: 0.6, filter: 'lowpass' });
        this.noise(0.25, { freq: 3200, to: 900, vol: 0.12 * v, q: 0.7, delay: 0.02 });
        break;
      case 'horn':
        for (const d of [0, 0.7]){
          this.tone(174, 0.42, { type: 'sawtooth', vol: 0.13 * v, delay: d });
          this.tone(220, 0.42, { type: 'sawtooth', vol: 0.11 * v, delay: d });
        }
        break;
      case 'engine':
        this.noise(1.2, { freq: 90, to: 150, vol: 0.14 * v, q: 0.7, filter: 'lowpass', attack: 0.2 });
        this.tone(58, 1.1, { type: 'sawtooth', to: 82, vol: 0.05 * v, attack: 0.2 });
        break;
      case 'skid':
        this.noise(0.7, { freq: 1800, to: 420, vol: 0.16 * v, q: 2.2, attack: 0.03 });
        break;
      case 'boing':
        this.tone(210, 0.28, { type: 'square', to: 760, vol: 0.11 * v });
        this.tone(760, 0.3, { type: 'triangle', to: 180, vol: 0.08 * v, delay: 0.24 });
        break;
      case 'cutscene':
        [262, 247, 220, 196, 165].forEach((f, i) => this.tone(f, 0.42, { type: 'triangle', to: f * 0.94, vol: 0.09 * v, delay: i * 0.2 }));
        break;
      case 'bird':
        this.chirp(v);
        break;
    }
  }

  chirp(v){
    if (!this.ctx || this.muted) return;
    const base = 2100 + Math.random() * 1500;
    const n = 2 + Math.floor(Math.random() * 3);
    const vol = (0.028 + Math.random() * 0.02) * (v == null ? 1 : v);
    for (let i = 0; i < n; i++){
      const f = base * (0.9 + Math.random() * 0.25);
      this.tone(f, 0.075, { type: 'sine', to: f * (1.25 + Math.random() * 0.3), vol, delay: i * 0.115 });
      this.tone(f * 1.2, 0.05, { type: 'sine', to: f * 0.95, vol: vol * 0.7, delay: i * 0.115 + 0.08 });
    }
  }

  startAmbient(){
    if (!this.ctx || this.ambientOn) return;
    this.ambientOn = true;
    const t0 = this.ctx.currentTime;

    /* soft breeze */
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    lp.Q.value = 0.4;
    const g = this.ctx.createGain();
    g.gain.value = 0.035;
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    const lfoG = this.ctx.createGain();
    lfoG.gain.value = 0.018;
    lfo.connect(lfoG);
    lfoG.connect(g.gain);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start(t0);
    lfo.start(t0);

    /* leaves whispering in the crown */
    const src2 = this.ctx.createBufferSource();
    src2.buffer = this.noiseBuf;
    src2.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.Q.value = 0.5;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.011;
    const lfo2 = this.ctx.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.value = 0.23;
    const lfo2G = this.ctx.createGain();
    lfo2G.gain.value = 0.007;
    lfo2.connect(lfo2G);
    lfo2G.connect(g2.gain);
    src2.connect(bp);
    bp.connect(g2);
    g2.connect(this.master);
    src2.start(t0);
    lfo2.start(t0);

    /* birdsong */
    this.timers.push(setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      if (Math.random() < 0.75) this.chirp(0.9 + Math.random() * 0.5);
    }, 2100));
  }
}
