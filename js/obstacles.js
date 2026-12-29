(function (global) {
  'use strict';

  const Filament = (global.Filament = global.Filament || {});
  const { CONFIG } = Filament;

  function createObstacle(type, opts = {}) {
    return {
      type, // 'gate' | 'surge' | 'valve'
      s: opts.s || 0,
      baseS: opts.s || 0,
      amplitude: opts.amplitude || 95,
      speed: opts.speed || 1.2,
      phase: opts.phase || 0,
      radius: opts.radius || 22,
      status: 'cooldown', // 'cooldown' | 'warning' | 'active'
      timer: opts.cooldown || 2.5,
      cooldownDur: opts.cooldown || 3.4,
      warnDur: opts.warn || 1.2,
      activeDur: opts.active || 2.8,
      hitCooldown: 0,
    };
  }

  function createWaveForEnv(envIndex) {
    if (envIndex === 0) {
      return [createObstacle('gate', { s: -110, amplitude: 60, speed: 0.9, cooldown: 3.5, active: 2.4 })];
    }
    if (envIndex === 1) {
      return [
        createObstacle('gate', { s: 0, amplitude: 110, speed: 1.35, cooldown: 2.8, active: 2.8 }),
        createObstacle('valve', { s: -170, radius: 24, cooldown: 3.2, active: 2.2, phase: 1.2 }),
      ];
    }
    return [
      createObstacle('gate', { s: -90, amplitude: 105, speed: 1.95, cooldown: 1.9, warn: 1.0, active: 2.8 }),
      createObstacle('surge', { s: 150, radius: 28, cooldown: 2.1, warn: 0.95, active: 2.5, phase: 0.7 }),
      createObstacle('valve', { s: 0, radius: 22, cooldown: 2.4, warn: 0.95, active: 1.9, phase: 2.1 }),
      createObstacle('collapse', { s: -165, radius: 26, cooldown: 3.4, warn: 1.1, active: 2.0, phase: 0.4 }),
    ];
  }

  function suppressAll(obstacles, duration = 1.8) {
    for (let i = 0; i < obstacles.length; i++) {
      obstacles[i].status = 'cooldown';
      obstacles[i].timer = Math.max(obstacles[i].timer, duration);
    }
  }

  function update(state, dt, onEffect) {
    if (!state.obstacles || state.mode !== 'playing') return;
    const centerX = state.carriageX;
    const centerY = CONFIG.STAGE_H * 0.62;
    const cos = Math.cos(state.angle);
    const sin = Math.sin(state.angle);

    for (let i = 0; i < state.obstacles.length; i++) {
      const ob = state.obstacles[i];
      ob.phase += dt * ob.speed;
      ob.hitCooldown = Math.max(0, ob.hitCooldown - dt);

      // Movement pattern along the beam
      if (ob.type === 'gate') {
        ob.s = ob.baseS + Math.sin(ob.phase) * ob.amplitude;
      }

      // Lifecycle state machine: cooldown -> warning -> active
      ob.timer -= dt;
      if (ob.timer <= 0) {
        if (ob.status === 'cooldown') {
          ob.status = 'warning';
          ob.timer = ob.warnDur;
        } else if (ob.status === 'warning') {
          ob.status = 'active';
          ob.timer = ob.activeDur;
        } else {
          ob.status = 'cooldown';
          ob.timer = ob.cooldownDur;
        }
      }

      if (ob.status !== 'active') continue;

      const ox = centerX + ob.s * cos;
      const oy = centerY + ob.s * sin - 20;

      // Surge obstacle directly perturbs beam balance
      if (ob.type === 'surge') {
        const dir = ob.s >= 0 ? 1 : -1;
        state.angularVel += dir * 0.32 * dt;
      }

      // Collision with orbs
      if (ob.hitCooldown <= 0) {
        for (let j = 0; j < state.orbs.length; j++) {
          const orb = state.orbs[j];
          const dist = Math.hypot(orb.x - ox, orb.y - oy);
          if (dist < ob.radius + orb.r) {
            ob.hitCooldown = 0.35;
            if (ob.type === 'gate') {
              const push = orb.s >= ob.s ? 1 : -1;
              orb.v = push * 260;
              orb.s += push * 14;
            } else if (ob.type === 'valve') {
              orb.grounded = false;
              orb.vy = -290;
              orb.vx = (orb.s >= 0 ? -1 : 1) * 90;
            } else if (ob.type === 'collapse') {
              orb.grounded = false;
              orb.vy = 190;
            } else {
              state.angularVel += (orb.s >= 0 ? 1 : -1) * 0.45;
            }
            state.shake = Math.min(8, state.shake + 3.5);
            if (onEffect) onEffect(ox, oy, ob.type);
            break;
          }
        }
      }
    }
  }

  function draw(ctx, state) {
    if (!state.obstacles || !state.obstacles.length) return;
    const centerX = state.carriageX;
    const centerY = CONFIG.STAGE_H * 0.62;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(state.angle);

    for (let i = 0; i < state.obstacles.length; i++) {
      const ob = state.obstacles[i];
      if (ob.status === 'cooldown') continue;

      const isWarn = ob.status === 'warning';
      const color = isWarn
        ? '#fde047'
        : ob.type === 'gate'
        ? '#fb7185'
        : ob.type === 'surge'
        ? '#a78bfa'
        : '#fb923c';

      ctx.save();
      ctx.translate(ob.s, -22);

      // Warning ring / active glow
      ctx.strokeStyle = color;
      ctx.globalAlpha = isWarn ? 0.4 + Math.abs(Math.sin(state.envTime * 10)) * 0.5 : 0.9;
      ctx.lineWidth = isWarn ? 2 : 3;
      ctx.setLineDash(isWarn ? [4, 4] : []);
      ctx.beginPath();
      ctx.arc(0, 0, ob.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!isWarn) {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.24;
        ctx.beginPath();
        ctx.arc(0, 0, ob.radius - 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Label
      ctx.fillStyle = color;
      ctx.font = '800 8px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ob.type.toUpperCase(), 0, 1);

      ctx.restore();
    }

    ctx.restore();
  }

  Filament.Obstacles = {
    createObstacle,
    createWaveForEnv,
    suppressAll,
    update,
    draw,
  };
})(window);
