(function (global) {
  'use strict';

  const Filament = (global.Filament = global.Filament || {});
  const { CONFIG } = Filament;

  function createChutes(level = 1) {
    const cap = 2 + Math.min(6, level);
    return {
      level,
      routeMode: 'AUTO', // 'AUTO' | 'LEFT' | 'RIGHT'
      left: { delivered: 0, capacity: cap, color: '#38bdf8', label: 'CHUTE-L', jamTimer: 0 },
      right: { delivered: 0, capacity: cap, color: '#fbbf24', label: 'CHUTE-R', jamTimer: 0 },
      lastSide: 0,
      streak: 0,
      history: [], // timestamps (seconds) for rolling throughput
    };
  }

  function resetForLevel(state, level) {
    // Level 1: 6 (3:3), Level 2: 10 (6:4 = 60:40), Level 3: 14 (7:7)
    const leftCap = level === 2 ? 6 : level === 3 ? 7 : 2 + Math.min(6, level);
    const rightCap = level === 2 ? 4 : level === 3 ? 7 : 2 + Math.min(6, level);
    state.chutes.level = level;
    state.chutes.left.delivered = 0;
    state.chutes.left.capacity = leftCap;
    state.chutes.right.delivered = 0;
    state.chutes.right.capacity = rightCap;
  }

  function cycleRoute(state) {
    const order = ['AUTO', 'LEFT', 'RIGHT'];
    const idx = order.indexOf(state.chutes.routeMode);
    state.chutes.routeMode = order[(idx + 1) % order.length];
    return state.chutes.routeMode;
  }

  function update(state, dt) {
    if (!state.chutes) return;
    state.chutes.left.jamTimer = Math.max(0, state.chutes.left.jamTimer - dt);
    state.chutes.right.jamTimer = Math.max(0, state.chutes.right.jamTimer - dt);
  }

  function canAccept(state, side) {
    const chute = side === -1 ? state.chutes.left : state.chutes.right;
    if (chute.jamTimer > 0) {
      return { ok: false, reason: 'CHUTE JAMMED' };
    }
    if (chute.delivered >= chute.capacity) {
      return { ok: false, reason: 'CHUTE FULL' };
    }
    if (state.chutes.routeMode === 'LEFT' && side === 1) {
      return { ok: false, reason: 'ROUTED LEFT' };
    }
    if (state.chutes.routeMode === 'RIGHT' && side === -1) {
      return { ok: false, reason: 'ROUTED RIGHT' };
    }
    return { ok: true, reason: '' };
  }

  function recordDelivery(state, side) {
    const chute = side === -1 ? state.chutes.left : state.chutes.right;
    chute.delivered = Math.min(chute.capacity, chute.delivered + 1);

    // Track consecutive same-side deliveries; trigger temporary jam on Sector 02+
    if (state.chutes.lastSide === side) {
      state.chutes.streak += 1;
      if (state.envIndex >= 1 && state.chutes.streak >= 3 && chute.delivered < chute.capacity) {
        chute.jamTimer = 3.2;
        state.chutes.streak = 0;
      }
    } else {
      state.chutes.lastSide = side;
      state.chutes.streak = 1;
    }

    state.chutes.history.push(state.elapsed);
    // Keep last 30s for throughput readout
    const cutoff = state.elapsed - 30;
    while (state.chutes.history.length && state.chutes.history[0] < cutoff) {
      state.chutes.history.shift();
    }
    const complete =
      state.chutes.left.delivered >= state.chutes.left.capacity &&
      state.chutes.right.delivered >= state.chutes.right.capacity;
    return complete;
  }

  function getThroughput(state) {
    const windowSec = Math.max(5, Math.min(30, state.elapsed || 5));
    return Math.round((state.chutes.history.length / windowSec) * 60);
  }

  function drawChutePanel(ctx, x, y, chute, isRouted) {
    const w = 112;
    const h = 44;
    const ratio = chute.capacity > 0 ? chute.delivered / chute.capacity : 0;

    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(10, 15, 28, 0.84)';
    ctx.strokeStyle = isRouted ? '#fde047' : chute.delivered >= chute.capacity ? '#4ade80' : chute.color;
    ctx.lineWidth = isRouted ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = chute.color;
    ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(chute.label, -w / 2 + 8, -7);

    ctx.fillStyle = chute.jamTimer > 0 ? '#fb7185' : '#e2e8f0';
    ctx.textAlign = 'right';
    ctx.fillText(chute.jamTimer > 0 ? `JAM ${chute.jamTimer.toFixed(1)}s` : `${chute.delivered}/${chute.capacity}`, w / 2 - 8, -7);

    // Capacity fill bar
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.fillRect(-w / 2 + 8, 5, w - 16, 7);
    ctx.fillStyle = chute.delivered >= chute.capacity ? '#4ade80' : chute.color;
    ctx.fillRect(-w / 2 + 8, 5, (w - 16) * ratio, 7);

    ctx.restore();
  }

  function draw(ctx, state) {
    const c = state.chutes;
    const y = 556;
    drawChutePanel(ctx, 180, y, c.left, c.routeMode === 'LEFT');
    drawChutePanel(ctx, 820, y, c.right, c.routeMode === 'RIGHT');

    // Level, route mode & throughput readout above center stability bar
    ctx.save();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    const rpm = getThroughput(state);
    ctx.fillText(`LVL ${c.level} · ROUTE: ${c.routeMode} (Z) · ${rpm}/MIN`, CONFIG.STAGE_W * 0.5, 594);
    ctx.restore();
  }

  Filament.Chutes = {
    createChutes,
    resetForLevel,
    cycleRoute,
    update,
    canAccept,
    recordDelivery,
    getThroughput,
    draw,
  };
})(window);
