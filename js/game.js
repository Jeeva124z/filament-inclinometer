(function (global) {
  'use strict';

  const Filament = (global.Filament = global.Filament || {});
  const { CONFIG, State, AssetManager, Renderer } = Filament;

  // DOM references
  const dom = {
    canvas: document.getElementById('gameCanvas'),
    hud: document.getElementById('hud'),
    scoreVal: document.getElementById('scoreVal'),
    bestVal: document.getElementById('bestVal'),
    comboVal: document.getElementById('comboVal'),
    timerVal: document.getElementById('timerVal'),
    angleVal: document.getElementById('angleVal'),
    stabVal: document.getElementById('stabVal'),
    tempVal: document.getElementById('tempVal'),
    loadVal: document.getElementById('loadVal'),
    rateVal: document.getElementById('rateVal'),
    warnPill: document.getElementById('warnPill'),
    warnText: document.getElementById('warnText'),
    livesWrap: document.getElementById('livesWrap'),
    muteBtn: document.getElementById('muteBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    touchControls: document.getElementById('touchControls'),
    tiltLeftBtn: document.getElementById('tiltLeftBtn'),
    tiltRightBtn: document.getElementById('tiltRightBtn'),
    startOverlay: document.getElementById('startOverlay'),
    pauseOverlay: document.getElementById('pauseOverlay'),
    victoryOverlay: document.getElementById('victoryOverlay'),
    gameOverOverlay: document.getElementById('gameOverOverlay'),
    winRetryBtn: document.getElementById('winRetryBtn'),
    winScore: document.getElementById('winScore'),
    winBest: document.getElementById('winBest'),
    winSorted: document.getElementById('winSorted'),
    winCombo: document.getElementById('winCombo'),
    startBtn: document.getElementById('startBtn'),
    resumeBtn: document.getElementById('resumeBtn'),
    restartFromPauseBtn: document.getElementById('restartFromPauseBtn'),
    retryBtn: document.getElementById('retryBtn'),
    finalScore: document.getElementById('finalScore'),
    finalBest: document.getElementById('finalBest'),
    finalSorted: document.getElementById('finalSorted'),
    finalCombo: document.getElementById('finalCombo'),
  };

  class GameController {
    constructor() {
      this.state = State.createInitialState();
      this.assets = new AssetManager();
      this.renderer = new Renderer(dom.canvas, this.assets);
      this.rafId = 0;
      this.lastTime = 0;
      this.accumulator = 0;
      this.fpsTimer = 0;
      this.fpsFrames = 0;
    }

    init() {
      this.assets.preload().then(() => {
        this.renderer.resize(this.state);
        this.updateHud();
        this.bindEvents();
        this.setMode('title');
        this.lastTime = performance.now();
        this.rafId = global.requestAnimationFrame((t) => this.loop(t));
      });
    }

    setMode(mode) {
      this.state.mode = mode;
      dom.startOverlay.classList.toggle('hidden', mode !== 'title');
      dom.pauseOverlay.classList.toggle('hidden', mode !== 'paused');
      if (dom.victoryOverlay) dom.victoryOverlay.classList.toggle('hidden', mode !== 'victory');
      dom.gameOverOverlay.classList.toggle('hidden', mode !== 'gameover');
      dom.hud.classList.toggle('hidden', mode === 'title');
      dom.touchControls.classList.toggle('hidden', mode !== 'playing');
    }

    startGame() {
      this.assets.unlockAudio();
      State.resetRunState(this.state);
      this.setMode('playing');
      this.spawnOrb();
      this.updateHud();
    }

    togglePause() {
      if (this.state.mode === 'playing') {
        this.setMode('paused');
      } else if (this.state.mode === 'paused') {
        this.lastTime = performance.now();
        this.accumulator = 0;
        this.setMode('playing');
      }
    }

    toggleMute() {
      this.state.muted = !this.state.muted;
      dom.muteBtn.textContent = this.state.muted ? '🔇' : '🔊';
    }

    updateHud() {
      const s = this.state;
      dom.scoreVal.textContent = String(s.score);
      dom.bestVal.textContent = String(s.best);
      dom.comboVal.textContent = `x${s.combo}`;
      const deg = (s.angle * 180) / Math.PI;
      dom.angleVal.textContent = `${deg > 0.05 ? '+' : ''}${deg.toFixed(1)}°`;

      // Timer (MM:SS)
      const totalSec = Math.floor(s.elapsed);
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      if (dom.timerVal) dom.timerVal.textContent = `${mins}:${secs}`;

      // Stability, simulated anode temperature, load & throughput
      if (dom.stabVal) dom.stabVal.textContent = `${Math.round(s.stability * 100)}%`;
      if (dom.tempVal) {
        const temp = Math.round(s.anodeTemp || 280);
        dom.tempVal.textContent = `${temp}°C`;
        dom.tempVal.style.color = temp >= 520 ? '#fb7185' : temp >= 440 ? '#fbbf24' : '';
      }
      if (dom.loadVal) dom.loadVal.textContent = `${s.orbs.length}/${CONFIG.MAX_ORBS}`;
      if (dom.rateVal && Filament.Chutes && s.chutes) {
        dom.rateVal.textContent = `${Filament.Chutes.getThroughput(s)}/m`;
      }

      // Live obstacle warning indicator
      if (dom.warnPill && dom.warnText && s.obstacles) {
        const alertOb = s.obstacles.find((o) => o.status === 'warning' || o.status === 'active');
        dom.warnPill.classList.toggle('hidden', !alertOb);
        if (alertOb) {
          dom.warnText.textContent = `${alertOb.type.toUpperCase()} ${alertOb.status === 'warning' ? '!' : 'ON'}`;
        }
      }

      const dots = dom.livesWrap.querySelectorAll('.life-dot');
      dots.forEach((dot, i) => {
        dot.classList.toggle('active', i < s.lives);
      });
    }

    spawnOrb() {
      const s = this.state;
      const roll = Math.random();
      let type = 'cyan';
      if (roll > 0.91 && s.elapsed > 6) {
        type = 'gold';
      } else if (roll > 0.46) {
        type = 'amber';
      }
      const x = (Math.random() - 0.5) * 180;
      const maxLife = Math.max(4.6, 8.2 - s.elapsed * 0.045);

      s.orbs.push({
        type,
        s: x,
        v: (Math.random() - 0.5) * 28,
        x: CONFIG.STAGE_W / 2 + x,
        y: 120,
        vx: 0,
        vy: 0,
        r: CONFIG.ORB_RADIUS,
        grounded: false,
        life: maxLife,
        maxLife,
        pulse: Math.random() * Math.PI * 2,
      });
    }

    emitParticles(x, y, color, count = 16, speed = 220) {
      // Cap particle pool to prevent unbounded memory growth
      if (this.state.particles.length > 140) {
        this.state.particles.splice(0, this.state.particles.length - 120);
      }
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (0.3 + Math.random() * 0.7) * speed;
        this.state.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          r: 2 + Math.random() * 3.5,
          color,
          life: 0.4 + Math.random() * 0.35,
          maxLife: 0.75,
        });
      }
    }

    addPopup(x, y, text, color) {
      if (this.state.popups.length > 18) this.state.popups.shift();
      this.state.popups.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
    }

    handleCollector(orb, side) {
      const s = this.state;
      const center = this.renderer.getBeamCenter(s);
      const ex = center.x + side * CONFIG.BEAM_HALF * Math.cos(s.angle);
      const ey = center.y + side * CONFIG.BEAM_HALF * Math.sin(s.angle);

      // Prevent load delivery when balance exceeds safe tipping limits
      if (s.tipping) {
        orb.s = side * (CONFIG.BEAM_HALF - 34);
        orb.v = -side * Math.max(180, Math.abs(orb.v) * 0.75);
        s.orbs.push(orb);
        s.shake = Math.min(8, s.shake + 3);
        this.emitParticles(ex, ey, this.assets.colors.danger, 10, 180);
        this.addPopup(ex, ey - 26, 'UNSAFE · STABILIZE', this.assets.colors.danger);
        this.assets.playMiss(s.muted);
        return;
      }

      // Output chute capacity & local routing validation
      if (Filament.Chutes && s.chutes) {
        const check = Filament.Chutes.canAccept(s, side);
        if (!check.ok) {
          orb.s = side * (CONFIG.BEAM_HALF - 34);
          orb.v = -side * Math.max(170, Math.abs(orb.v) * 0.72);
          s.orbs.push(orb);
          this.addPopup(ex, ey - 26, check.reason, '#fbbf24');
          this.assets.playBounce(s.muted);
          return;
        }
      }

      const correct =
        orb.type === 'gold' ||
        (orb.type === 'cyan' && side === -1) ||
        (orb.type === 'amber' && side === 1);

      if (correct) {
        const pts = (orb.type === 'gold' ? 250 : 100) * s.combo;
        s.score += pts;
        s.sorted += 1;
        s.combo = Math.min(CONFIG.MAX_COMBO, s.combo + 1);
        s.maxCombo = Math.max(s.maxCombo, s.combo);
        if (orb.type === 'gold' && s.lives < s.maxLives) {
          s.lives += 1;
        }
        if (s.score > s.best) {
          s.best = s.score;
          State.saveBestScore(s.best);
        }
        const color = this.assets.getColor(orb.type);
        this.emitParticles(ex, ey, color, orb.type === 'gold' ? 26 : 18, 250);
        this.addPopup(ex, ey - 26, `+${pts}`, color);
        s.shake = Math.min(8, s.shake + (orb.type === 'gold' ? 5 : 2.5));
        this.assets.playCatch(s.muted, orb.type === 'gold', s.combo);

        if (Filament.Chutes && s.chutes) {
          const levelDone = Filament.Chutes.recordDelivery(s, side);
          if (levelDone) {
            if (s.chutes.level === 1 && !s.calibratedOnce) {
              this.addPopup(CONFIG.STAGE_W * 0.5, 195, 'CALIBRATE (C) TO UNLOCK LVL 2!', '#fde047');
            } else if (s.chutes.level >= 3 && !s.overheated) {
              s.score += 1000;
              if (s.score > s.best) {
                s.best = s.score;
                State.saveBestScore(s.best);
              }
              if (dom.winScore) dom.winScore.textContent = String(s.score);
              if (dom.winBest) dom.winBest.textContent = String(s.best);
              if (dom.winSorted) dom.winSorted.textContent = String(s.sorted);
              if (dom.winCombo) dom.winCombo.textContent = `x${s.maxCombo}`;
              this.updateHud();
              this.setMode('victory');
            } else {
              const nextLevel = s.chutes.level + 1;
              s.score += 500;
              s.unlockedEnv = Math.max(s.unlockedEnv, Math.min(2, nextLevel - 1));
              Filament.Chutes.resetForLevel(s, nextLevel);
              this.addPopup(CONFIG.STAGE_W * 0.5, 195, `LEVEL ${nextLevel} UNLOCKED (+500)`, '#4ade80');
            }
          }
        }
      } else {
        this.loseLife(ex, ey, 'WRONG COIL');
      }
    }

    loseLife(x, y, label) {
      const s = this.state;
      s.lives -= 1;
      s.combo = 1;
      s.shake = 10;
      this.emitParticles(x, y, this.assets.colors.danger, 22, 260);
      this.addPopup(x, y - 24, label, this.assets.colors.danger);
      this.assets.playMiss(s.muted);

      if (s.lives <= 0) {
        if (s.score > s.best) {
          s.best = s.score;
          State.saveBestScore(s.best);
        }
        dom.finalScore.textContent = String(s.score);
        dom.finalBest.textContent = String(s.best);
        dom.finalSorted.textContent = String(s.sorted);
        dom.finalCombo.textContent = `x${s.maxCombo}`;
        this.updateHud();
        this.setMode('gameover');
      }
    }

    triggerLoadPulse() {
      const s = this.state;
      if (s.mode !== 'playing' || s.pulseCooldown > 0) return;
      s.pulseCooldown = CONFIG.PULSE_COOLDOWN;
      s.pulseWave = 1;
      const center = this.renderer.getBeamCenter(s);
      const nx = center.x + s.selectedNode * CONFIG.BEAM_HALF * Math.cos(s.angle);
      const ny = center.y + s.selectedNode * CONFIG.BEAM_HALF * Math.sin(s.angle);

      this.assets.playBounce(s.muted);
      this.emitParticles(nx, ny, '#fde047', 12, 180);

      for (let i = 0; i < s.orbs.length; i++) {
        const orb = s.orbs[i];
        const dx = orb.x - nx;
        const dy = orb.y - ny;
        const dist = Math.hypot(dx, dy);
        if (dist < 170) {
          const force = (1 - dist / 170) * 320;
          const dir = dx >= 0 ? 1 : -1;
          if (orb.grounded) {
            orb.v = Math.max(-520, Math.min(520, orb.v + dir * force));
          } else {
            orb.vx = Math.max(-420, Math.min(420, orb.vx + dir * force * 0.6));
            orb.vy = Math.max(-420, orb.vy - force * 0.45);
          }
        }
      }
    }

    resolveOrbCollisions() {
      const orbs = this.state.orbs;
      const minDist = CONFIG.ORB_RADIUS * 2;
      for (let i = 0; i < orbs.length; i++) {
        for (let j = i + 1; j < orbs.length; j++) {
          const a = orbs[i];
          const b = orbs[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.001 && dist < minDist) {
            const overlap = (minDist - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            if (a.grounded && b.grounded) {
              const avg = (a.v + b.v) * 0.5;
              const diff = (a.v - b.v) * 0.45;
              a.v = Math.max(-520, Math.min(520, avg - diff));
              b.v = Math.max(-520, Math.min(520, avg + diff));
              const ds = b.s >= a.s ? 1 : -1;
              a.s -= ds * overlap * 0.5;
              b.s += ds * overlap * 0.5;
            }
          }
        }
      }
    }

    // Fixed-timestep simulation step
    stepPhysics(dt) {
      const s = this.state;
      s.envTime += dt;
      s.shake = Math.max(0, s.shake - dt * 28);
      s.pulseCooldown = Math.max(0, s.pulseCooldown - dt);
      s.pulseWave = Math.max(0, s.pulseWave - dt * 2.4);
      s.recoverCooldown = Math.max(0, (s.recoverCooldown || 0) - dt);
      if (Filament.Chutes) Filament.Chutes.update(s, dt);

      // Auto-progress vacuum-tube environment with sorted count
      if (s.mode === 'playing' && !s.envManualLock && Filament.Environments) {
        const list = Filament.Environments.list;
        let nextIdx = 0;
        for (let i = 0; i < list.length; i++) {
          if (s.sorted >= list[i].unlockSorted) nextIdx = i;
        }
        if (nextIdx !== s.envIndex) {
          s.envIndex = nextIdx;
          const env = list[nextIdx];
          if (Filament.Obstacles) s.obstacles = Filament.Obstacles.createWaveForEnv(nextIdx);
          this.addPopup(CONFIG.STAGE_W / 2, 165, `${env.code} · ${env.name}`, env.accent);
        }
      }

      if (s.mode !== 'playing') {
        if (s.mode === 'title') {
          s.angle = Math.sin(performance.now() * 0.0009) * 0.14;
        }
        return;
      }

      s.elapsed += dt;

      // Connect inclinometer balance/torque directly to beam tilt physics
      if (Filament.Inclinometer) {
        Filament.Inclinometer.updateBalance(s, dt);
        s.angularVel += s.netTorque * 0.42 * dt;
        if (s.mode === 'playing' && s.tipTimer >= s.tipGraceLimit) {
          const c = this.renderer.getBeamCenter(s);
          Filament.Inclinometer.recover(s);
          this.loseLife(c.x, c.y - 30, 'TIPPED!');
        }
      }

      // Unstable platform oscillation & intermittent pressure pulses in higher sectors
      if (s.mode === 'playing' && s.envIndex >= 1) {
        const wobble = Math.sin(s.elapsed * 2.4) * 0.08 * s.envIndex;
        s.angularVel += wobble * dt;

        // Intermittent pressure pulse every ~7s
        const pulseCycle = s.elapsed % 7;
        if (pulseCycle > 5.8 && pulseCycle < 6.05 && (!s.lastPulseSec || Math.floor(s.elapsed) !== s.lastPulseSec)) {
          s.lastPulseSec = Math.floor(s.elapsed);
          const dir = Math.random() > 0.5 ? 1 : -1;
          s.angularVel += dir * 0.65;
          s.shake = Math.min(10, s.shake + 5);
          this.addPopup(CONFIG.STAGE_W * 0.5, 132, 'PRESSURE PULSE!', '#fb7185');
          this.assets.playMiss(s.muted);
        }
      }

      // Real-time glass anode thermal simulation, synchronized surges & cooling windows
      const surgePhase = Math.sin(s.envTime * 0.45);
      const isThermalSurge = s.envIndex >= 1 && surgePhase > 0.6;
      const isCoolingWindow = s.envIndex >= 1 && surgePhase < -0.55;
      const surgeBoost = isThermalSurge ? 90 + s.envIndex * 25 : isCoolingWindow ? -65 : 0;
      const targetTemp = 280 + s.envIndex * 85 + s.orbs.length * 26 + (s.tipping ? 95 : 0) + surgeBoost;
      const heatRate = targetTemp > s.anodeTemp ? 0.55 : isCoolingWindow ? 1.35 : 0.9;
      s.anodeTemp = Math.max(240, Math.min(700, s.anodeTemp + (targetTemp - s.anodeTemp) * heatRate * dt));
      s.overheated = s.anodeTemp >= 520;
      s.thermalState = isThermalSurge ? 'SURGE' : isCoolingWindow ? 'COOLING' : 'NORMAL';
      if (s.mode === 'playing' && s.anodeTemp >= 640) {
        const c = this.renderer.getBeamCenter(s);
        s.anodeTemp = 440;
        if (Filament.Inclinometer) Filament.Inclinometer.recover(s);
        if (Filament.Obstacles) Filament.Obstacles.suppressAll(s.obstacles, 2.0);
        this.loseLife(c.x, c.y - 45, 'THERMAL SHUTDOWN');
      }

      // Tilt dynamics
      const input = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
      if (input !== 0) {
        s.targetAngle = null;
        s.angularVel += input * 3.8 * dt;
      } else if (s.targetAngle !== null) {
        const diff = s.targetAngle - s.angle;
        s.angularVel += diff * 26 * dt;
        s.angularVel *= Math.pow(0.08, dt);
      } else {
        s.angularVel += -s.angle * 5.2 * dt;
        s.angularVel *= Math.pow(0.06, dt);
      }

      s.angularVel = Math.max(-2.6, Math.min(2.6, s.angularVel));
      s.angle += s.angularVel * dt;
      if (s.angle > CONFIG.MAX_TILT) {
        s.angle = CONFIG.MAX_TILT;
        s.angularVel *= -0.18;
      } else if (s.angle < -CONFIG.MAX_TILT) {
        s.angle = -CONFIG.MAX_TILT;
        s.angularVel *= -0.18;
      }

      // Spawner
      const spawnInterval = Math.max(0.95, 2.25 - s.elapsed * 0.022);
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0 && s.orbs.length < CONFIG.MAX_ORBS) {
        this.spawnOrb();
        s.spawnTimer = spawnInterval;
      }

      // Movable pivot carriage with boundary clamping
      const moveInput = (s.keys.up ? 1 : 0) - (s.keys.down ? 1 : 0);
      if (moveInput !== 0) {
        s.carriageVx = moveInput * CONFIG.CARRIAGE_SPEED;
      } else {
        s.carriageVx *= Math.pow(0.04, dt);
      }
      s.carriageX = Math.max(
        CONFIG.CARRIAGE_MIN_X,
        Math.min(CONFIG.CARRIAGE_MAX_X, s.carriageX + s.carriageVx * dt)
      );

      const center = this.renderer.getBeamCenter(s);
      const cos = Math.cos(s.angle);
      const sin = Math.sin(s.angle);

      // Update orbs
      for (let i = s.orbs.length - 1; i >= 0; i--) {
        const orb = s.orbs[i];
        orb.pulse += dt * 5;
        orb.life -= dt;

        if (!orb.grounded) {
          orb.vy += CONFIG.GRAVITY * dt;
          orb.x += orb.vx * dt;
          orb.y += orb.vy * dt;

          const dx = orb.x - center.x;
          const dy = orb.y - center.y;
          const projS = dx * cos + dy * sin;
          const projN = -dx * sin + dy * cos;
          const contactDist = -(CONFIG.BEAM_THICK * 0.5 + orb.r);

          if (Math.abs(projS) <= CONFIG.BEAM_HALF && projN >= contactDist && projN <= 26) {
            orb.grounded = true;
            orb.s = projS;
            orb.v = orb.vx * cos + orb.vy * sin;
            if (Math.abs(orb.vy) > 90) this.assets.playBounce(s.muted);
          } else if (orb.y > CONFIG.STAGE_H + 80) {
            s.orbs.splice(i, 1);
            this.loseLife(Math.max(60, Math.min(CONFIG.STAGE_W - 60, orb.x)), CONFIG.STAGE_H - 40, 'DROPPED');
            continue;
          }
        } else {
          // Angle-dependent slope acceleration, normal-force friction & synchronized belt reversal in Sector 02+
          const slopeAccel = CONFIG.GRAVITY * 0.78 * Math.sin(s.angle);
          const beltDrift = s.envIndex >= 1 ? (Math.sin(s.envTime * 0.78) >= 0 ? 1 : -1) * (18 + s.envIndex * 8) : 0;
          const normalFactor = Math.max(0.35, Math.cos(s.angle));
          const friction = Math.pow(0.54 + (1 - normalFactor) * 0.36, dt);
          orb.v += (slopeAccel + beltDrift) * dt;
          orb.v *= friction;
          orb.v = Math.max(-520, Math.min(520, orb.v));
          orb.s += orb.v * dt;

          orb.x = center.x + orb.s * cos + (-(CONFIG.BEAM_THICK * 0.5 + orb.r)) * -sin;
          orb.y = center.y + orb.s * sin + (-(CONFIG.BEAM_THICK * 0.5 + orb.r)) * cos;

          if (orb.s <= -CONFIG.BEAM_HALF + 16) {
            s.orbs.splice(i, 1);
            this.handleCollector(orb, -1);
            continue;
          }
          if (orb.s >= CONFIG.BEAM_HALF - 16) {
            s.orbs.splice(i, 1);
            this.handleCollector(orb, 1);
            continue;
          }
        }

        if (orb.life <= 0) {
          s.orbs.splice(i, 1);
          this.loseLife(orb.x, orb.y, 'EXPIRED');
        }
      }

      // Orb-to-orb sprite collision resolution
      this.resolveOrbCollisions();

      // Reusable obstacles update & collision
      if (Filament.Obstacles) {
        Filament.Obstacles.update(s, dt, (ox, oy, type) => {
          this.emitParticles(ox, oy, '#fb923c', 12, 190);
          this.addPopup(ox, oy - 24, type.toUpperCase() + '!', '#fb923c');
          this.assets.playBounce(s.muted);
        });
      }

      // Particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.18, dt);
        p.vy = p.vy * Math.pow(0.18, dt) + 180 * dt;
      }

      // Popups
      for (let i = s.popups.length - 1; i >= 0; i--) {
        const pop = s.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          s.popups.splice(i, 1);
          continue;
        }
        pop.y -= 42 * dt;
      }
    }

    loop(now) {
      const frameDt = Math.min(CONFIG.MAX_FRAME_DT, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;

      // FPS tracking
      this.fpsFrames += 1;
      this.fpsTimer += frameDt;
      if (this.fpsTimer >= 0.5) {
        this.state.fps = Math.round(this.fpsFrames / this.fpsTimer);
        this.fpsFrames = 0;
        this.fpsTimer = 0;
      }

      // Fixed-timestep accumulator for deterministic physics across refresh rates
      this.accumulator += frameDt;
      while (this.accumulator >= CONFIG.FIXED_DT) {
        this.stepPhysics(CONFIG.FIXED_DT);
        this.accumulator -= CONFIG.FIXED_DT;
      }

      this.renderer.render(this.state);
      if (this.state.mode === 'playing') {
        this.updateHud();
      }
      this.state.frameCount += 1;
      this.rafId = global.requestAnimationFrame((t) => this.loop(t));
    }

    bindEvents() {
      const s = this.state;

      global.addEventListener('resize', () => this.renderer.resize(s));

      // Auto-pause when switching Chrome tabs
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && s.mode === 'playing') {
          this.setMode('paused');
        } else if (!document.hidden) {
          this.lastTime = performance.now();
        }
      });

      global.addEventListener('blur', () => {
        s.keys.left = false;
        s.keys.right = false;
        s.keys.up = false;
        s.keys.down = false;
        s.pointerActive = false;
        s.targetAngle = null;
        dom.tiltLeftBtn.classList.remove('pressed');
        dom.tiltRightBtn.classList.remove('pressed');
      });

      global.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          s.keys.left = true;
          dom.tiltLeftBtn.classList.add('pressed');
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          s.keys.right = true;
          dom.tiltRightBtn.classList.add('pressed');
        } else if (e.key === 'q' || e.key === 'Q' || e.key === 'ArrowDown') {
          s.keys.down = true;
        } else if (e.key === 'e' || e.key === 'E' || e.key === 'ArrowUp') {
          s.keys.up = true;
        } else if (e.key === 'j' || e.key === 'J') {
          s.selectedNode = -1;
        } else if (e.key === 'k' || e.key === 'K') {
          s.selectedNode = 0;
        } else if (e.key === 'l' || e.key === 'L') {
          s.selectedNode = 1;
        } else if (e.key === 'c' || e.key === 'C') {
          s.calibratedOnce = true;
          s.anodeTemp = Math.max(240, s.anodeTemp - 35);
          if (Filament.Inclinometer) Filament.Inclinometer.calibrate(s);
          this.assets.playTone(s.muted, 660, 0.14, 'sine', 0.06, 140);
        } else if (e.key === 'r' || e.key === 'R') {
          if ((s.recoverCooldown || 0) > 0) {
            this.addPopup(CONFIG.STAGE_W * 0.5, 495, `RECOVERY ${s.recoverCooldown.toFixed(1)}s`, '#fbbf24');
          } else {
            s.recoverCooldown = 4.5;
            s.anodeTemp = Math.max(240, s.anodeTemp - 75);
            if (Filament.Inclinometer) Filament.Inclinometer.recover(s);
            if (Filament.Obstacles) Filament.Obstacles.suppressAll(s.obstacles, 1.8);
            this.assets.playTone(s.muted, 520, 0.14, 'triangle', 0.06, -90);
          }
        } else if (e.key === 'z' || e.key === 'Z') {
          if (Filament.Chutes && s.chutes) {
            const mode = Filament.Chutes.cycleRoute(s);
            this.addPopup(CONFIG.STAGE_W * 0.5, 515, `ROUTE: ${mode}`, '#fde047');
          }
        } else if (e.key === ' ') {
          e.preventDefault();
          this.triggerLoadPulse();
        } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
          this.togglePause();
        } else if (e.key === 'm' || e.key === 'M') {
          this.toggleMute();
        } else if (e.key === '1' || e.key === '2' || e.key === '3') {
          s.envIndex = Number(e.key) - 1;
          s.envManualLock = true;
        } else if (e.key === 'Enter' && (s.mode === 'title' || s.mode === 'gameover')) {
          this.startGame();
        }
      });

      global.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          s.keys.left = false;
          dom.tiltLeftBtn.classList.remove('pressed');
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          s.keys.right = false;
          dom.tiltRightBtn.classList.remove('pressed');
        } else if (e.key === 'q' || e.key === 'Q' || e.key === 'ArrowDown') {
          s.keys.down = false;
        } else if (e.key === 'e' || e.key === 'E' || e.key === 'ArrowUp') {
          s.keys.up = false;
        }
      });

      // Mouse wheel fine angle adjustment
      dom.canvas.addEventListener(
        'wheel',
        (e) => {
          if (s.mode !== 'playing' || !Number.isFinite(e.deltaY)) return;
          e.preventDefault();
          const step = Math.sign(e.deltaY) * 0.045;
          s.targetAngle = Math.max(-CONFIG.MAX_TILT, Math.min(CONFIG.MAX_TILT, s.angle + step));
        },
        { passive: false }
      );

      dom.canvas.addEventListener('pointerdown', (e) => {
        if (s.mode !== 'playing') return;
        this.assets.unlockAudio();
        s.pointerActive = true;
        s.pointerStartX = e.clientX;
        s.pointerStartAngle = s.angle;
      });

      global.addEventListener('pointermove', (e) => {
        if (!s.pointerActive || s.mode !== 'playing') return;
        const dx = e.clientX - s.pointerStartX;
        const sensitivity = Math.max(180, s.width * 0.32);
        s.targetAngle = Math.max(
          -CONFIG.MAX_TILT,
          Math.min(CONFIG.MAX_TILT, s.pointerStartAngle + (dx / sensitivity) * CONFIG.MAX_TILT * 1.4)
        );
      });

      global.addEventListener('pointerup', () => {
        s.pointerActive = false;
        s.targetAngle = null;
      });

      const bindTilt = (btn, key) => {
        const down = (e) => {
          e.preventDefault();
          this.assets.unlockAudio();
          s.keys[key] = true;
          btn.classList.add('pressed');
        };
        const up = (e) => {
          e.preventDefault();
          s.keys[key] = false;
          btn.classList.remove('pressed');
        };
        btn.addEventListener('pointerdown', down);
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointerleave', up);
        btn.addEventListener('pointercancel', up);
      };

      bindTilt(dom.tiltLeftBtn, 'left');
      bindTilt(dom.tiltRightBtn, 'right');

      dom.startBtn.addEventListener('click', () => this.startGame());
      dom.retryBtn.addEventListener('click', () => this.startGame());
      if (dom.winRetryBtn) dom.winRetryBtn.addEventListener('click', () => this.startGame());
      dom.resumeBtn.addEventListener('click', () => this.togglePause());
      dom.restartFromPauseBtn.addEventListener('click', () => this.startGame());
      dom.pauseBtn.addEventListener('click', () => this.togglePause());
      dom.muteBtn.addEventListener('click', () => this.toggleMute());

      // Level / sector navigation buttons in Pause overlay (respects unlock gating)
      document.querySelectorAll('.lvl-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const envIdx = Number(btn.dataset.env || 0);
          if (envIdx > s.unlockedEnv) {
            this.addPopup(CONFIG.STAGE_W * 0.5, 220, `COMPLETE LEVEL ${envIdx} OBJECTIVES FIRST`, '#fb7185');
            return;
          }
          s.envIndex = Math.max(0, Math.min(2, envIdx));
          s.envManualLock = true;
          if (Filament.Obstacles) s.obstacles = Filament.Obstacles.createWaveForEnv(s.envIndex);
          if (Filament.Chutes) Filament.Chutes.resetForLevel(s, s.envIndex + 1);
          this.togglePause();
        });
      });
    }
  }

  new GameController().init();
})(window);
