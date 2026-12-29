(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const hud = document.getElementById('hud');
  const scoreVal = document.getElementById('scoreVal');
  const bestVal = document.getElementById('bestVal');
  const comboVal = document.getElementById('comboVal');
  const angleVal = document.getElementById('angleVal');
  const livesWrap = document.getElementById('livesWrap');
  const muteBtn = document.getElementById('muteBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const touchControls = document.getElementById('touchControls');
  const tiltLeftBtn = document.getElementById('tiltLeftBtn');
  const tiltRightBtn = document.getElementById('tiltRightBtn');

  const startOverlay = document.getElementById('startOverlay');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');
  const startBtn = document.getElementById('startBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const restartFromPauseBtn = document.getElementById('restartFromPauseBtn');
  const retryBtn = document.getElementById('retryBtn');

  const finalScore = document.getElementById('finalScore');
  const finalBest = document.getElementById('finalBest');
  const finalSorted = document.getElementById('finalSorted');
  const finalCombo = document.getElementById('finalCombo');

  const STORAGE_KEY = 'filament_inclinometer_best_v1';

  // Logical stage dimensions (scaled cleanly to any viewport)
  const STAGE_W = 1000;
  const STAGE_H = 620;
  const MAX_TILT = 0.56; // ~32 deg
  const BEAM_HALF = 320;
  const BEAM_THICK = 14;
  const GRAVITY = 880;
  const ORB_RADIUS = 16;

  // Game state
  const state = {
    mode: 'title', // 'title' | 'playing' | 'paused' | 'gameover'
    score: 0,
    best: Number(localStorage.getItem(STORAGE_KEY) || 0),
    combo: 1,
    maxCombo: 1,
    sorted: 0,
    lives: 3,
    maxLives: 3,
    elapsed: 0,
    spawnTimer: 0.7,
    angle: 0,
    angularVel: 0,
    targetAngle: null,
    shake: 0,
    muted: false,
    orbs: [],
    particles: [],
    popups: [],
    keys: { left: false, right: false },
    pointerActive: false,
    pointerStartX: 0,
    pointerStartAngle: 0,
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  bestVal.textContent = String(state.best);

  // Audio synthesizer (Web Audio API)
  const audio = {
    ctx: null,
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },
    tone(freq, dur, type = 'sine', vol = 0.08, slide = 0) {
      if (state.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), now + dur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    },
    catch(isGold, combo) {
      const base = isGold ? 587 : 440 + Math.min(combo, 10) * 32;
      this.tone(base, 0.16, 'triangle', 0.09, base * 0.25);
      if (isGold) {
        setTimeout(() => this.tone(880, 0.22, 'sine', 0.08, 120), 60);
      }
    },
    miss() {
      this.tone(155, 0.26, 'sawtooth', 0.075, -75);
    },
    bounce() {
      this.tone(240 + Math.random() * 60, 0.06, 'sine', 0.03, -40);
    },
  };

  function resize() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    canvas.width = Math.round(state.width * state.dpr);
    canvas.height = Math.round(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    const sx = state.width / STAGE_W;
    const sy = state.height / STAGE_H;
    state.scale = Math.min(sx, sy);
    state.offsetX = (state.width - STAGE_W * state.scale) * 0.5;
    state.offsetY = (state.height - STAGE_H * state.scale) * 0.5;
  }

  function updateHud() {
    scoreVal.textContent = String(state.score);
    bestVal.textContent = String(state.best);
    comboVal.textContent = `x${state.combo}`;
    const deg = (state.angle * 180) / Math.PI;
    const sign = deg > 0.05 ? '+' : '';
    angleVal.textContent = `${sign}${deg.toFixed(1)}°`;

    const dots = livesWrap.querySelectorAll('.life-dot');
    dots.forEach((dot, i) => {
      dot.classList.toggle('active', i < state.lives);
    });
  }

  function resetGame() {
    state.score = 0;
    state.combo = 1;
    state.maxCombo = 1;
    state.sorted = 0;
    state.lives = state.maxLives;
    state.elapsed = 0;
    state.spawnTimer = 0.55;
    state.angle = 0;
    state.angularVel = 0;
    state.targetAngle = null;
    state.shake = 0;
    state.orbs = [];
    state.particles = [];
    state.popups = [];
    updateHud();
  }

  function setMode(mode) {
    state.mode = mode;
    startOverlay.classList.toggle('hidden', mode !== 'title');
    pauseOverlay.classList.toggle('hidden', mode !== 'paused');
    gameOverOverlay.classList.toggle('hidden', mode !== 'gameover');
    hud.classList.toggle('hidden', mode === 'title');
    touchControls.classList.toggle('hidden', mode !== 'playing');
  }

  function startGame() {
    audio.unlock();
    resetGame();
    setMode('playing');
    spawnOrb();
  }

  function togglePause() {
    if (state.mode === 'playing') {
      setMode('paused');
    } else if (state.mode === 'paused') {
      setMode('playing');
    }
  }

  function triggerGameOver() {
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(STORAGE_KEY, String(state.best));
    }
    finalScore.textContent = String(state.score);
    finalBest.textContent = String(state.best);
    finalSorted.textContent = String(state.sorted);
    finalCombo.textContent = `x${state.maxCombo}`;
    setMode('gameover');
  }

  function spawnOrb() {
    const roll = Math.random();
    let type = 'cyan';
    if (roll > 0.91 && state.elapsed > 6) {
      type = 'gold';
    } else if (roll > 0.46) {
      type = 'amber';
    }

    // Spawn near the center with slight randomness
    const x = (Math.random() - 0.5) * 180;
    const maxLife = Math.max(4.6, 8.2 - state.elapsed * 0.045);

    state.orbs.push({
      type,
      s: x, // position along beam if grounded
      v: (Math.random() - 0.5) * 28,
      x: STAGE_W / 2 + x,
      y: 120,
      vx: 0,
      vy: 0,
      r: ORB_RADIUS,
      grounded: false,
      life: maxLife,
      maxLife,
      pulse: Math.random() * Math.PI * 2,
    });
  }

  function emitParticles(x, y, color, count = 16, speed = 220) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * speed;
      state.particles.push({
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

  function addPopup(x, y, text, color) {
    state.popups.push({
      x,
      y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  function getBeamCenter() {
    return { x: STAGE_W * 0.5, y: STAGE_H * 0.62 };
  }

  function getColor(type) {
    if (type === 'cyan') return '#38bdf8';
    if (type === 'amber') return '#fbbf24';
    return '#fde047';
  }

  function handleCollector(orb, side) {
    const center = getBeamCenter();
    const cos = Math.cos(state.angle);
    const sin = Math.sin(state.angle);
    const ex = center.x + side * BEAM_HALF * cos;
    const ey = center.y + side * BEAM_HALF * sin;

    const correct =
      orb.type === 'gold' ||
      (orb.type === 'cyan' && side === -1) ||
      (orb.type === 'amber' && side === 1);

    if (correct) {
      const pts = (orb.type === 'gold' ? 250 : 100) * state.combo;
      state.score += pts;
      state.sorted += 1;
      state.combo = Math.min(12, state.combo + 1);
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      if (orb.type === 'gold' && state.lives < state.maxLives) {
        state.lives += 1;
      }
      if (state.score > state.best) {
        state.best = state.score;
        localStorage.setItem(STORAGE_KEY, String(state.best));
      }
      emitParticles(ex, ey, getColor(orb.type), orb.type === 'gold' ? 26 : 18, 250);
      addPopup(ex, ey - 26, `+${pts}`, getColor(orb.type));
      state.shake = Math.min(8, state.shake + (orb.type === 'gold' ? 5 : 2.5));
      audio.catch(orb.type === 'gold', state.combo);
    } else {
      loseLife(ex, ey, 'WRONG COIL');
    }
  }

  function loseLife(x, y, label) {
    state.lives -= 1;
    state.combo = 1;
    state.shake = 10;
    emitParticles(x, y, '#fb7185', 22, 260);
    addPopup(x, y - 24, label, '#fb7185');
    audio.miss();
    if (state.lives <= 0) {
      updateHud();
      triggerGameOver();
    }
  }

  function update(dt) {
    // Decay screen shake even during brief transitions
    state.shake = Math.max(0, state.shake - dt * 28);

    if (state.mode !== 'playing') {
      // Gentle idle animation on title screen
      if (state.mode === 'title') {
        state.angle = Math.sin(performance.now() * 0.0009) * 0.14;
      }
      return;
    }

    state.elapsed += dt;

    // Tilt control
    const input = (state.keys.right ? 1 : 0) - (state.keys.left ? 1 : 0);
    if (input !== 0) {
      state.targetAngle = null;
      state.angularVel += input * 3.8 * dt;
    } else if (state.targetAngle !== null) {
      const diff = state.targetAngle - state.angle;
      state.angularVel += diff * 26 * dt;
      state.angularVel *= Math.pow(0.08, dt);
    } else {
      // Soft spring return toward level (0 deg)
      state.angularVel += -state.angle * 5.2 * dt;
      state.angularVel *= Math.pow(0.06, dt);
    }

    state.angularVel = Math.max(-2.6, Math.min(2.6, state.angularVel));
    state.angle += state.angularVel * dt;
    if (state.angle > MAX_TILT) {
      state.angle = MAX_TILT;
      state.angularVel *= -0.18;
    } else if (state.angle < -MAX_TILT) {
      state.angle = -MAX_TILT;
      state.angularVel *= -0.18;
    }

    // Spawner
    const spawnInterval = Math.max(0.95, 2.25 - state.elapsed * 0.022);
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.orbs.length < 7) {
      spawnOrb();
      state.spawnTimer = spawnInterval;
    }

    const center = getBeamCenter();
    const cos = Math.cos(state.angle);
    const sin = Math.sin(state.angle);

    // Update orbs
    for (let i = state.orbs.length - 1; i >= 0; i--) {
      const orb = state.orbs[i];
      orb.pulse += dt * 5;
      orb.life -= dt;

      if (!orb.grounded) {
        orb.vy += GRAVITY * dt;
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;

        // Distance in beam-local coordinates
        const dx = orb.x - center.x;
        const dy = orb.y - center.y;
        const s = dx * cos + dy * sin;
        const n = -dx * sin + dy * cos; // signed normal distance (negative is above beam)
        const contactDist = -(BEAM_THICK * 0.5 + orb.r);

        if (Math.abs(s) <= BEAM_HALF && n >= contactDist && n <= 26) {
          orb.grounded = true;
          orb.s = s;
          // Project velocity onto beam tangent
          orb.v = orb.vx * cos + orb.vy * sin;
          if (Math.abs(orb.vy) > 90) audio.bounce();
        } else if (orb.y > STAGE_H + 80) {
          state.orbs.splice(i, 1);
          loseLife(Math.max(60, Math.min(STAGE_W - 60, orb.x)), STAGE_H - 40, 'DROPPED');
          continue;
        }
      } else {
        // Rolling along the inclined beam
        const accel = GRAVITY * 0.72 * Math.sin(state.angle);
        orb.v += accel * dt;
        orb.v *= Math.pow(0.62, dt); // subtle rolling friction
        orb.s += orb.v * dt;

        orb.x = center.x + orb.s * cos + (-(BEAM_THICK * 0.5 + orb.r)) * -sin;
        orb.y = center.y + orb.s * sin + (-(BEAM_THICK * 0.5 + orb.r)) * cos;

        if (orb.s <= -BEAM_HALF + 16) {
          state.orbs.splice(i, 1);
          handleCollector(orb, -1);
          continue;
        }
        if (orb.s >= BEAM_HALF - 16) {
          state.orbs.splice(i, 1);
          handleCollector(orb, 1);
          continue;
        }
      }

      if (orb.life <= 0) {
        state.orbs.splice(i, 1);
        loseLife(orb.x, orb.y, 'EXPIRED');
      }
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.18, dt);
      p.vy = p.vy * Math.pow(0.18, dt) + 180 * dt;
    }

    // Update popups
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        state.popups.splice(i, 1);
        continue;
      }
      pop.y -= 42 * dt;
    }

    updateHud();
  }

  function drawInclinometerArc(cx, cy) {
    const arcR = BEAM_HALF + 52;
    ctx.save();
    ctx.translate(cx, cy);

    // Subtle outer gauge rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, arcR, Math.PI - MAX_TILT - 0.08, Math.PI + MAX_TILT + 0.08);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, arcR, -MAX_TILT - 0.08, MAX_TILT + 0.08);
    ctx.stroke();

    // Degree tick marks on both sides
    for (let deg = -30; deg <= 30; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const major = deg % 15 === 0;
      const len = major ? 12 : 6;

      ctx.strokeStyle = deg === 0 ? 'rgba(226, 232, 240, 0.55)' : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = major ? 2 : 1;

      // Right side
      ctx.beginPath();
      ctx.moveTo(Math.cos(rad) * (arcR - len), Math.sin(rad) * (arcR - len));
      ctx.lineTo(Math.cos(rad) * arcR, Math.sin(rad) * arcR);
      ctx.stroke();

      // Left side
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
  }

  function drawBeam(cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.angle);

    // Beam shadow/glow
    ctx.shadowColor = 'rgba(56, 189, 248, 0.22)';
    ctx.shadowBlur = 18;

    // Gradient filament bar (cyan -> steel -> amber)
    const grad = ctx.createLinearGradient(-BEAM_HALF, 0, BEAM_HALF, 0);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.25, '#334155');
    grad.addColorStop(0.5, '#cbd5e1');
    grad.addColorStop(0.75, '#334155');
    grad.addColorStop(1, '#fbbf24');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-BEAM_HALF, -BEAM_THICK / 2, BEAM_HALF * 2, BEAM_THICK, 7);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Top inner filament strip
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(-BEAM_HALF + 32, -2, BEAM_HALF * 2 - 64, 2);

    // Left Collector Coil (Cyan)
    drawCollector(-BEAM_HALF, 0, '#38bdf8', 'C');
    // Right Collector Coil (Amber)
    drawCollector(BEAM_HALF, 0, '#fbbf24', 'A');

    // Center pivot hub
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

    ctx.restore();
  }

  function drawCollector(x, y, color, label) {
    ctx.save();
    ctx.translate(x, y);

    ctx.shadowColor = color;
    ctx.shadowBlur = 22;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(7, 11, 20, 0.88)';
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = color;
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 1);

    ctx.restore();
  }

  function drawOrb(orb) {
    const color = getColor(orb.type);
    const ratio = Math.max(0, orb.life / orb.maxLife);

    ctx.save();
    ctx.translate(orb.x, orb.y);

    // Lifetime countdown ring
    ctx.strokeStyle = ratio < 0.3 ? '#fb7185' : color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, orb.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Glow
    ctx.shadowColor = color;
    ctx.shadowBlur = 16 + Math.sin(orb.pulse) * 4;

    // Sphere body
    const g = ctx.createRadialGradient(-5, -5, 2, 0, 0, orb.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, color);
    g.addColorStop(1, '#0f172a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, orb.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (orb.type === 'gold') {
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', 0, 1);
    }

    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, state.width, state.height);

    ctx.save();
    const sx = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    const sy = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    ctx.translate(state.offsetX + sx, state.offsetY + sy);
    ctx.scale(state.scale, state.scale);

    // Subtle spawn emitter at top center
    ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.beginPath();
    ctx.roundRect(STAGE_W / 2 - 70, 88, 140, 6, 3);
    ctx.fill();

    const center = getBeamCenter();
    drawInclinometerArc(center.x, center.y);
    drawBeam(center.x, center.y);

    for (const orb of state.orbs) {
      drawOrb(orb);
    }

    // Particles
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Popups
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of state.popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = pop.color;
      ctx.font = '800 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  // Main loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Events
  window.addEventListener('resize', resize);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      state.keys.left = true;
      tiltLeftBtn.classList.add('pressed');
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      state.keys.right = true;
      tiltRightBtn.classList.add('pressed');
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      togglePause();
    } else if (e.key === 'm' || e.key === 'M') {
      toggleMute();
    } else if (e.key === 'Enter' && (state.mode === 'title' || state.mode === 'gameover')) {
      startGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      state.keys.left = false;
      tiltLeftBtn.classList.remove('pressed');
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      state.keys.right = false;
      tiltRightBtn.classList.remove('pressed');
    }
  });

  // Pointer drag directly on canvas to tilt
  canvas.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'playing') return;
    audio.unlock();
    state.pointerActive = true;
    state.pointerStartX = e.clientX;
    state.pointerStartAngle = state.angle;
  });

  window.addEventListener('pointermove', (e) => {
    if (!state.pointerActive || state.mode !== 'playing') return;
    const dx = e.clientX - state.pointerStartX;
    const sensitivity = Math.max(180, state.width * 0.32);
    state.targetAngle = Math.max(-MAX_TILT, Math.min(MAX_TILT, state.pointerStartAngle + (dx / sensitivity) * MAX_TILT * 1.4));
  });

  window.addEventListener('pointerup', () => {
    state.pointerActive = false;
    state.targetAngle = null;
  });

  // Touch buttons
  function bindTiltButton(btn, key) {
    const down = (e) => {
      e.preventDefault();
      audio.unlock();
      state.keys[key] = true;
      btn.classList.add('pressed');
    };
    const up = (e) => {
      e.preventDefault();
      state.keys[key] = false;
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  }

  bindTiltButton(tiltLeftBtn, 'left');
  bindTiltButton(tiltRightBtn, 'right');

  function toggleMute() {
    state.muted = !state.muted;
    muteBtn.textContent = state.muted ? '🔇' : '🔊';
  }

  startBtn.addEventListener('click', startGame);
  retryBtn.addEventListener('click', startGame);
  resumeBtn.addEventListener('click', togglePause);
  restartFromPauseBtn.addEventListener('click', startGame);
  pauseBtn.addEventListener('click', togglePause);
  muteBtn.addEventListener('click', toggleMute);

  // Initialize
  resize();
  setMode('title');
  requestAnimationFrame(loop);
})();
