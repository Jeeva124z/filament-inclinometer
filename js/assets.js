(function (global) {
  'use strict';

  const Filament = (global.Filament = global.Filament || {});
  const { CONFIG } = Filament;

  function createOffscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function makeOrbSprite(color, glyph) {
    const size = 96;
    const half = size / 2;
    const r = CONFIG.ORB_RADIUS;
    const c = createOffscreen(size, size);
    const g = c.getContext('2d');

    // Pre-baked glow halo
    const halo = g.createRadialGradient(half, half, r * 0.4, half, half, r * 2.1);
    halo.addColorStop(0, color);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.42;
    g.fillStyle = halo;
    g.beginPath();
    g.arc(half, half, r * 2.1, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;

    // Sphere body
    const body = g.createRadialGradient(half - 5, half - 5, 2, half, half, r);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.36, color);
    body.addColorStop(1, '#0f172a');
    g.fillStyle = body;
    g.beginPath();
    g.arc(half, half, r, 0, Math.PI * 2);
    g.fill();

    if (glyph) {
      g.fillStyle = '#0f172a';
      g.font = '800 13px ui-sans-serif, system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(glyph, half, half + 1);
    }

    return c;
  }

  function makeCollectorSprite(color, label) {
    const size = 96;
    const half = size / 2;
    const c = createOffscreen(size, size);
    const g = c.getContext('2d');

    const glow = g.createRadialGradient(half, half, 14, half, half, 42);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.45;
    g.fillStyle = glow;
    g.beginPath();
    g.arc(half, half, 42, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;

    g.fillStyle = 'rgba(7, 11, 20, 0.9)';
    g.strokeStyle = color;
    g.lineWidth = 3.5;
    g.beginPath();
    g.arc(half, half, 24, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    g.fillStyle = color;
    g.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, half, half + 1);

    return c;
  }

  class AssetManager {
    constructor() {
      this.sprites = {};
      this.colors = {
        cyan: '#38bdf8',
        amber: '#fbbf24',
        gold: '#fde047',
        danger: '#fb7185',
      };
      this.ready = false;
      this.audioCtx = null;
    }

    preload() {
      this.sprites.orbCyan = makeOrbSprite(this.colors.cyan, '');
      this.sprites.orbAmber = makeOrbSprite(this.colors.amber, '');
      this.sprites.orbGold = makeOrbSprite(this.colors.gold, '+');
      this.sprites.coilLeft = makeCollectorSprite(this.colors.cyan, 'C');
      this.sprites.coilRight = makeCollectorSprite(this.colors.amber, 'A');
      this.ready = true;
      return Promise.resolve(this);
    }

    getOrbSprite(type) {
      if (type === 'cyan') return this.sprites.orbCyan;
      if (type === 'amber') return this.sprites.orbAmber;
      return this.sprites.orbGold;
    }

    getColor(type) {
      return this.colors[type] || this.colors.gold;
    }

    unlockAudio() {
      if (!this.audioCtx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (AC) this.audioCtx = new AC();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
    }

    playTone(muted, freq, dur, type = 'sine', vol = 0.08, slide = 0) {
      if (muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slide) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    playCatch(muted, isGold, combo) {
      const base = isGold ? 587 : 440 + Math.min(combo, 10) * 32;
      this.playTone(muted, base, 0.16, 'triangle', 0.09, base * 0.25);
      if (isGold) {
        global.setTimeout(() => this.playTone(muted, 880, 0.22, 'sine', 0.08, 120), 60);
      }
    }

    playMiss(muted) {
      this.playTone(muted, 155, 0.26, 'sawtooth', 0.075, -75);
    }

    playBounce(muted) {
      this.playTone(muted, 240 + Math.random() * 60, 0.06, 'sine', 0.03, -40);
    }

    playOverheatAlarm(muted) {
      this.playTone(muted, 780, 0.14, 'square', 0.045, -180);
    }

    playMechanicalTick(muted) {
      this.playTone(muted, 160, 0.04, 'triangle', 0.025, -40);
    }
  }

  Filament.AssetManager = AssetManager;
})(window);
