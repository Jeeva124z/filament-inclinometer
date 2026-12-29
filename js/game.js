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
    angleVal: document.getElementById('angleVal'),
    livesWrap: document.getElementById('livesWrap'),
    muteBtn: document.getElementById('muteBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    touchControls: document.getElementById('touchControls'),
    tiltLeftBtn: document.getElementById('tiltLeftBtn'),
    tiltRightBtn: document.getElementById('tiltRightBtn'),
    startOverlay: document.getElementById('startOverlay'),
    pauseOverlay: document.getElementById('pauseOverlay'),
    gameOverOverlay: document.getElementById('gameOverOverlay'),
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
      this.state.popups.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
    }

    handleCollector(orb, side) {
      const s = this.state;
      const center = this.renderer.getBeamCenter();
      const ex = center.x + side * CONFIG.BEAM_HALF * Math.cos(s.angle);
      const ey = center.y + side * CONFIG.BEAM_HALF * Math.sin(s.angle);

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

    // Fixed-timestep simulation step
    stepPhysics(dt) {
      const s = this.state;
      s.envTime += dt;
      s.shake = Math.max(0, s.shake - dt * 28);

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

      const center = this.renderer.getBeamCenter();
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
          orb.v += CONFIG.GRAVITY * 0.72 * Math.sin(s.angle) * dt;
          orb.v *= Math.pow(0.62, dt);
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

      global.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          s.keys.left = true;
          dom.tiltLeftBtn.classList.add('pressed');
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          s.keys.right = true;
          dom.tiltRightBtn.classList.add('pressed');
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
        }
      });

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
      dom.resumeBtn.addEventListener('click', () => this.togglePause());
      dom.restartFromPauseBtn.addEventListener('click', () => this.startGame());
      dom.pauseBtn.addEventListener('click', () => this.togglePause());
      dom.muteBtn.addEventListener('click', () => this.toggleMute());
    }
  }

  new GameController().init();
})(window);
