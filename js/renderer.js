(function (global) {
  'use strict';

  const Filament = (global.Filament = global.Filament || {});
  const { CONFIG } = Filament;

  // Polyfill fallback for older browsers (Chrome supports roundRect natively since v99)
  function drawRoundRect(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  class Renderer {
    constructor(canvas, assets) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
      this.assets = assets;
      this.arcLayer = document.createElement('canvas');
      this.arcLayer.width = CONFIG.STAGE_W;
      this.arcLayer.height = CONFIG.STAGE_H;
      this.buildStaticArcLayer();
    }

    getBeamCenter(state) {
      const x = state && Number.isFinite(state.carriageX) ? state.carriageX : CONFIG.STAGE_W * 0.5;
      return { x, y: CONFIG.STAGE_H * 0.62 };
    }

    buildStaticArcLayer() {
      const ctx = this.arcLayer.getContext('2d');
      const { x: cx, y: cy } = this.getBeamCenter();
      const arcR = CONFIG.BEAM_HALF + 52;

      ctx.clearRect(0, 0, CONFIG.STAGE_W, CONFIG.STAGE_H);
      ctx.save();
      ctx.translate(cx, cy);

      // Outer gauge arcs
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, arcR, Math.PI - CONFIG.MAX_TILT - 0.08, Math.PI + CONFIG.MAX_TILT + 0.08);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, arcR, -CONFIG.MAX_TILT - 0.08, CONFIG.MAX_TILT + 0.08);
      ctx.stroke();

      // Degree tick marks
      for (let deg = -30; deg <= 30; deg += 5) {
        const rad = (deg * Math.PI) / 180;
        const major = deg % 15 === 0;
        const len = major ? 12 : 6;
        ctx.strokeStyle = deg === 0 ? 'rgba(226, 232, 240, 0.55)' : 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = major ? 2 : 1;

        ctx.beginPath();
        ctx.moveTo(Math.cos(rad) * (arcR - len), Math.sin(rad) * (arcR - len));
        ctx.lineTo(Math.cos(rad) * arcR, Math.sin(rad) * arcR);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-Math.cos(rad) * (arcR - len), -Math.sin(rad) * (arcR - len));
        ctx.lineTo(-Math.cos(rad) * arcR, -Math.sin(rad) * arcR);
        ctx.stroke();
      }

      // Center plumb line
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -190);
      ctx.lineTo(0, 150);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();

      // Spawn emitter bar
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      drawRoundRect(ctx, CONFIG.STAGE_W / 2 - 70, 88, 140, 6, 3);
      ctx.fill();
    }

    resize(state) {
      state.dpr = Math.min(global.devicePixelRatio || 1, 2);
      state.width = global.innerWidth;
      state.height = global.innerHeight;
      this.canvas.width = Math.round(state.width * state.dpr);
      this.canvas.height = Math.round(state.height * state.dpr);
      this.ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

      const sx = state.width / CONFIG.STAGE_W;
      const sy = state.height / CONFIG.STAGE_H;
      state.scale = Math.min(sx, sy);
      state.offsetX = (state.width - CONFIG.STAGE_W * state.scale) * 0.5;
      state.offsetY = (state.height - CONFIG.STAGE_H * state.scale) * 0.5;
    }

    drawBeam(ctx, cx, cy, angle, selectedNode = 0, pulseWave = 0) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      const grad = ctx.createLinearGradient(-CONFIG.BEAM_HALF, 0, CONFIG.BEAM_HALF, 0);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.25, '#334155');
      grad.addColorStop(0.5, '#cbd5e1');
      grad.addColorStop(0.75, '#334155');
      grad.addColorStop(1, '#fbbf24');

      ctx.fillStyle = grad;
      drawRoundRect(ctx, -CONFIG.BEAM_HALF, -CONFIG.BEAM_THICK / 2, CONFIG.BEAM_HALF * 2, CONFIG.BEAM_THICK, 7);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(-CONFIG.BEAM_HALF + 32, -2, CONFIG.BEAM_HALF * 2 - 64, 2);

      // Narrow switchback slope markers along the beam
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
      ctx.lineWidth = 1.5;
      for (let x = -CONFIG.BEAM_HALF + 64; x <= CONFIG.BEAM_HALF - 64; x += 64) {
        if (Math.abs(x) < 24) continue;
        const dir = x < 0 ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(x - dir * 5, -5);
        ctx.lineTo(x + dir * 2, 0);
        ctx.lineTo(x - dir * 5, 5);
        ctx.stroke();
      }

      // Pre-rendered collector coil sprites (zero shadowBlur cost per frame)
      const coilLeft = this.assets.sprites.coilLeft;
      const coilRight = this.assets.sprites.coilRight;
      ctx.drawImage(coilLeft, -CONFIG.BEAM_HALF - 48, -48);
      ctx.drawImage(coilRight, CONFIG.BEAM_HALF - 48, -48);

      // Pivot hub
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();

      // Selected node reticle
      const nodeX = selectedNode * CONFIG.BEAM_HALF;
      ctx.strokeStyle = selectedNode === -1 ? '#38bdf8' : selectedNode === 1 ? '#fbbf24' : '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(nodeX, 0, 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Expanding load pulse ring
      if (pulseWave > 0.01) {
        ctx.strokeStyle = '#fde047';
        ctx.globalAlpha = pulseWave;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(nodeX, 0, 30 + (1 - pulseWave) * 110, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    drawOrb(ctx, orb) {
      const color = this.assets.getColor(orb.type);
      const ratio = Math.max(0, orb.life / orb.maxLife);
      const sprite = this.assets.getOrbSprite(orb.type);

      // Lifetime ring
      ctx.save();
      ctx.strokeStyle = ratio < 0.3 ? '#fb7185' : color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
      ctx.restore();

      // Blit pre-rendered sprite with subtle breathing pulse
      const pulseScale = 1 + Math.sin(orb.pulse) * 0.04;
      const drawSize = 96 * pulseScale;
      ctx.drawImage(sprite, orb.x - drawSize / 2, orb.y - drawSize / 2, drawSize, drawSize);
    }

    render(state) {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, state.width, state.height);

      ctx.save();
      const sx = state.shake ? (Math.random() - 0.5) * state.shake : 0;
      const sy = state.shake ? (Math.random() - 0.5) * state.shake : 0;
      ctx.translate(state.offsetX + sx, state.offsetY + sy);
      ctx.scale(state.scale, state.scale);

      // Animated vacuum-tube laboratory background
      if (Filament.Environments) {
        Filament.Environments.drawBackground(ctx, state);
      }

      // Tungsten glow inclinometer array, plumb-bobs & stability meter
      if (Filament.Inclinometer) {
        Filament.Inclinometer.drawArray(ctx, state);
      }

      // Interactive output chutes with capacity & throughput tracking
      if (Filament.Chutes && state.chutes) {
        Filament.Chutes.draw(ctx, state);
      }

      // Cached static gauge + emitter layer
      ctx.drawImage(this.arcLayer, 0, 0);

      const center = this.getBeamCenter(state);
      // Horizontal guide rail for movable pivot carriage
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(CONFIG.CARRIAGE_MIN_X, center.y);
      ctx.lineTo(CONFIG.CARRIAGE_MAX_X, center.y);
      ctx.stroke();

      this.drawBeam(ctx, center.x, center.y, state.angle, state.selectedNode, state.pulseWave);

      // Reusable obstacles along the beam
      if (Filament.Obstacles) {
        Filament.Obstacles.draw(ctx, state);
      }

      // Orbs
      for (let i = 0; i < state.orbs.length; i++) {
        this.drawOrb(ctx, state.orbs[i]);
      }

      // Particles
      for (let i = 0; i < state.particles.length; i++) {
        const p = state.particles[i];
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating score popups
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      for (let i = 0; i < state.popups.length; i++) {
        const pop = state.popups[i];
        ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;

      // Guided beginner objective banner on Level 1
      if (state.mode === 'playing' && state.chutes && state.chutes.level === 1) {
        const l = state.chutes.left.delivered;
        const r = state.chutes.right.delivered;
        let guide = `OBJECTIVE: Balance 6 deliveries (L: ${l}/3 · R: ${r}/3)`;
        if (l === 0) guide = 'STEP 1/4: Tilt (←/→ or Drag) to send a Cyan orb to CHUTE-L';
        else if (r === 0) guide = 'STEP 2/4: Tilt right to send an Amber orb to CHUTE-R';
        else if (!state.calibratedOnce) guide = 'STEP 3/4: Press C to calibrate the 2 inclinometer dials';

        ctx.save();
        ctx.fillStyle = 'rgba(10, 15, 28, 0.78)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(CONFIG.STAGE_W / 2 - 220, 62, 440, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(guide, CONFIG.STAGE_W / 2, 74);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  Filament.Renderer = Renderer;
})(window);
