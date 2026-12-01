'use strict';

/** Tiny synthesiser: all sounds and music are generated with Web Audio, no files needed. */
const Sound = {
  ctx: null,
  master: null,
  musicGain: null,
  muted: (() => {
    try {
      return localStorage.getItem('fishEscapeMuted') === '1';
    } catch (e) {
      return false; // storage can be blocked on some file:// setups
    }
  })(),
  musicTimer: null,
  nextNoteTime: 0,
  step: 0,

  /** Must be called from a user gesture (click/key) because browsers block autoplay. */
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.5;
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },

  tone(freq, dur, { type = 'sine', vol = 0.2, to = null, at = null, delay = 0, dest = null } = {}) {
    if (!this.ctx) return;
    const t0 = (at ?? this.ctx.currentTime) + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(dest || this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  },

  click() { this.tone(700, 0.06, { type: 'triangle', vol: 0.12 }); },
  food() { this.tone(660, 0.1, { to: 1320, vol: 0.15 }); },
  hide() {
    this.tone(500, 0.16, { type: 'triangle', to: 900, vol: 0.14 });
    this.tone(750, 0.16, { type: 'triangle', to: 1200, vol: 0.1, delay: 0.08 });
  },
  hit() { this.tone(260, 0.35, { type: 'square', to: 90, vol: 0.1 }); },
  bump() { this.tone(900, 0.08, { to: 1300, vol: 0.03 }); },
  alert() {
    this.tone(988, 0.09, { type: 'triangle', vol: 0.12 });
    this.tone(988, 0.09, { type: 'triangle', vol: 0.12, delay: 0.12 });
  },
  spawn() { this.tone(160, 0.6, { type: 'sawtooth', to: 90, vol: 0.06 }); },
  start() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.14, delay: i * 0.1 }));
  },
  gameOver() {
    [523, 440, 349, 262].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.14, delay: i * 0.2 }));
  },

  // Gentle looping pentatonic tune, scheduled slightly ahead of time.
  MELODY: [523, 659, 784, 880, 784, 659, 587, null, 659, 784, 880, 1047, 880, 784, 659, null],
  BASS: [131, null, null, null, 110, null, null, null, 87, null, null, null, 98, null, null, null],

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 100);
  },

  scheduleMusic() {
    const beat = 0.3;
    // Don't play a backlog of notes if the timer was throttled (e.g. background tab).
    if (this.nextNoteTime < this.ctx.currentTime) this.nextNoteTime = this.ctx.currentTime + 0.05;
    while (this.nextNoteTime < this.ctx.currentTime + 0.4) {
      const i = this.step % this.MELODY.length;
      const m = this.MELODY[i];
      const b = this.BASS[i];
      if (m) this.tone(m, 0.25, { type: 'triangle', vol: 0.06, at: this.nextNoteTime, dest: this.musicGain });
      if (b) this.tone(b, 1.0, { type: 'sine', vol: 0.1, at: this.nextNoteTime, dest: this.musicGain });
      this.nextNoteTime += beat;
      this.step++;
    }
  },

  stopMusic() {
    clearInterval(this.musicTimer);
    this.musicTimer = null;
  },

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('fishEscapeMuted', this.muted ? '1' : '0');
    } catch (e) { /* ignore */ }
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.6, this.ctx.currentTime, 0.02);
  },
};
