(function (global) {
  'use strict';

  const Filament = (global.Filament = global.Filament || {});

  const CONFIG = Object.freeze({
    STAGE_W: 1000,
    STAGE_H: 620,
    MAX_TILT: 0.56, // ~32 degrees
    BEAM_HALF: 320,
    BEAM_THICK: 14,
    GRAVITY: 880,
    ORB_RADIUS: 16,
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.05,
    MAX_ORBS: 7,
    MAX_LIVES: 3,
    MAX_COMBO: 12,
    CARRIAGE_MIN_X: 310,
    CARRIAGE_MAX_X: 690,
    CARRIAGE_SPEED: 340,
    PULSE_COOLDOWN: 0.9,
    STORAGE_KEY: 'filament_inclinometer_best_v1',
  });

  function readBestScore() {
    try {
      return Number(global.localStorage.getItem(CONFIG.STORAGE_KEY) || 0);
    } catch {
      return 0;
    }
  }

  function saveBestScore(score) {
    try {
      global.localStorage.setItem(CONFIG.STORAGE_KEY, String(score));
    } catch {
      // Ignore storage errors (private mode / restricted context)
    }
  }

  function createInitialState() {
    return {
      mode: 'title', // 'title' | 'playing' | 'paused' | 'gameover'
      score: 0,
      best: readBestScore(),
      combo: 1,
      maxCombo: 1,
      sorted: 0,
      lives: CONFIG.MAX_LIVES,
      maxLives: CONFIG.MAX_LIVES,
      elapsed: 0,
      spawnTimer: 0.55,
      angle: 0,
      angularVel: 0,
      targetAngle: null,
      // Movable pivot carriage & node selection
      carriageX: CONFIG.STAGE_W * 0.5,
      carriageVx: 0,
      selectedNode: 0, // -1 = left coil, 0 = center pivot, 1 = right coil
      pulseCooldown: 0,
      pulseWave: 0,
      shake: 0,
      muted: false,
      orbs: [],
      particles: [],
      popups: [],
      keys: { left: false, right: false, up: false, down: false },
      pointerActive: false,
      pointerStartX: 0,
      pointerStartAngle: 0,
      // Viewport / HiDPI metrics
      width: global.innerWidth,
      height: global.innerHeight,
      dpr: Math.min(global.devicePixelRatio || 1, 2),
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      // Performance telemetry
      fps: 60,
      frameCount: 0,
      // Environment state
      envIndex: 0,
      envTime: 0,
      envManualLock: false,
      unlockedEnv: 0,
      calibratedOnce: false,
      // Inclinometer array & stability telemetry
      netTorque: 0,
      leftWeight: 0,
      rightWeight: 0,
      centerOfMass: 0,
      angularMomentum: 0,
      stability: 1,
      tipping: false,
      tipTimer: 0,
      tipGraceLimit: 1.6,
      recovering: false,
      calibrationOffset: 0,
      calFlash: 0,
      plumbAngle: 0,
      plumbVel: 0,
      // Real-time glass anode thermal system
      anodeTemp: 280,
      overheated: false,
      // Output chutes & balanced delivery state
      chutes: Filament.Chutes ? Filament.Chutes.createChutes(1) : null,
      obstacles: Filament.Obstacles ? Filament.Obstacles.createWaveForEnv(0) : [],
    };
  }

  function resetRunState(state) {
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
    state.carriageX = CONFIG.STAGE_W * 0.5;
    state.carriageVx = 0;
    state.selectedNode = 0;
    state.pulseCooldown = 0;
    state.pulseWave = 0;
    state.shake = 0;
    state.orbs.length = 0;
    state.particles.length = 0;
    state.popups.length = 0;
    if (!state.envManualLock) {
      state.envIndex = 0;
    }
    if (Filament.Chutes && state.chutes) {
      state.chutes = Filament.Chutes.createChutes(1);
    }
    if (Filament.Obstacles) {
      state.obstacles = Filament.Obstacles.createWaveForEnv(state.envIndex);
    }
  }

  Filament.CONFIG = CONFIG;
  Filament.State = {
    createInitialState,
    resetRunState,
    saveBestScore,
  };
})(window);
