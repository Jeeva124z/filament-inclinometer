(function (global) {
  'use strict';

  const Filament = (global.Filament = global.Filament || {});
  const { CONFIG } = Filament;

  const ENVIRONMENTS = Object.freeze([
    {
      id: 0,
      code: 'SECTOR 01',
      name: 'GLASSHOUSE LAB',
      unlockSorted: 0,
      bgTop: '#0b1220',
      bgBottom: '#070b14',
      accent: '#38bdf8',
      warm: '#fbbf24',
      steel: '#334155',
      brass: '#a16207',
      gearSpeed: 0.45,
      conveyorSpeed: 48,
      complexity: 1,
    },
    {
      id: 1,
      code: 'SECTOR 02',
      name: 'CONVEYOR FOUNDRY',
      unlockSorted: 6,
      bgTop: '#16110e',
      bgBottom: '#08070a',
      accent: '#f59e0b',
      warm: '#fb923c',
      steel: '#44403c',
      brass: '#b45309',
      gearSpeed: 0.9,
      conveyorSpeed: 96,
      complexity: 2,
    },
    {
      id: 2,
      code: 'SECTOR 03',
      name: 'SWITCHBACK CORE',
      unlockSorted: 14,
      bgTop: '#0f1024',
      bgBottom: '#05060d',
      accent: '#22d3ee',
      warm: '#f43f5e',
      steel: '#312e81',
      brass: '#d97706',
      gearSpeed: 1.55,
      conveyorSpeed: 148,
      complexity: 3,
    },
  ]);

  function drawGear(ctx, x, y, outerR, teeth, angle, fill, stroke) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;

    const innerR = outerR - 9;
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = ((i + 0.35) / teeth) * Math.PI * 2;
      const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
      const a3 = ((i + 0.85) / teeth) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner hub cutout
    ctx.fillStyle = 'rgba(5, 8, 16, 0.82)';
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawGlassAnode(ctx, x, y, w, h, time, color, warm, intensity) {
    ctx.save();
    ctx.translate(x, y);

    // Metallic tungsten caps
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-w / 2 - 4, -h / 2 - 8, w + 8, 12);
    ctx.strokeRect(-w / 2 - 4, -h / 2 - 8, w + 8, 12);
    ctx.fillRect(-w / 2 - 4, h / 2 - 4, w + 8, 12);
    ctx.strokeRect(-w / 2 - 4, h / 2 - 4, w + 8, 12);

    // Glass body
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.12)');
    g.addColorStop(0.25, 'rgba(15,23,42,0.55)');
    g.addColorStop(0.75, 'rgba(15,23,42,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = g;
    ctx.fillRect(-w / 2, -h / 2 + 4, w, h - 8);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
    ctx.strokeRect(-w / 2, -h / 2 + 4, w, h - 8);

    // Glowing tungsten coil filament inside
    const pulse = 0.65 + Math.sin(time * (2.6 + intensity)) * 0.3;
    ctx.strokeStyle = intensity >= 3 ? color : warm;
    ctx.globalAlpha = 0.45 + pulse * 0.45;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const coils = 5 + intensity;
    for (let i = 0; i <= coils; i++) {
      const py = -h / 2 + 22 + (i / coils) * (h - 44);
      const px = (i % 2 === 0 ? -1 : 1) * (w * 0.24);
      if (i === 0) ctx.moveTo(0, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Rising ionized bubbles inside vacuum tube
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.35;
    for (let b = 0; b < 4; b++) {
      const progress = ((time * (0.35 + intensity * 0.12) + b * 0.25 + x * 0.01) % 1);
      const by = h / 2 - 14 - progress * (h - 28);
      const bx = Math.sin(time * 2 + b * 2.1) * (w * 0.2);
      ctx.beginPath();
      ctx.arc(bx, by, 2 + (b % 2), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawConveyor(ctx, x, y, w, time, speed, color, carryBulbs) {
    ctx.save();
    ctx.translate(x, y);

    const h = 16;
    // Frame rail
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(0, -h / 2, w, h, h / 2);
    ctx.fill();
    ctx.stroke();

    // Moving belt slats
    const spacing = 26;
    const offset = ((time * speed) % spacing + spacing) % spacing;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
    ctx.lineWidth = 2;
    for (let sx = offset; sx < w - 12; sx += spacing) {
      ctx.beginPath();
      ctx.moveTo(sx + 6, -h / 2 + 2);
      ctx.lineTo(sx + 6, h / 2 - 2);
      ctx.stroke();
    }

    // End rollers
    const rollerAngle = time * (speed * 0.08);
    for (const rx of [10, w - 10]) {
      ctx.save();
      ctx.translate(rx, 0);
      ctx.rotate(rollerAngle);
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Optional glowing filament bulbs riding the conveyor
    if (carryBulbs) {
      const bulbGap = 110;
      const bOff = ((time * speed) % bulbGap + bulbGap) % bulbGap;
      for (let bx = bOff; bx < w - 20; bx += bulbGap) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(bx - 4, -h / 2 - 6, 8, 6);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(bx, -h / 2 - 11, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    ctx.restore();
  }

  function drawSwitchbackTracks(ctx, time, accent, warm) {
    const paths = [
      [
        { x: 40, y: 120 },
        { x: 240, y: 205 },
        { x: 75, y: 295 },
        { x: 265, y: 385 },
        { x: 60, y: 470 },
      ],
      [
        { x: 960, y: 120 },
        { x: 760, y: 205 },
        { x: 925, y: 295 },
        { x: 735, y: 385 },
        { x: 940, y: 470 },
      ],
    ];

    ctx.save();
    paths.forEach((pts, sideIdx) => {
      // Steel rail shadow
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.9)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Glowing inner filament rail
      ctx.strokeStyle = sideIdx === 0 ? accent : warm;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Animated shuttles racing down the switchback track
      const segCount = pts.length - 1;
      for (let s = 0; s < 2; s++) {
        const t = (time * 0.28 + s * 0.5 + sideIdx * 0.2) % 1;
        const f = t * segCount;
        const idx = Math.min(segCount - 1, Math.floor(f));
        const local = f - idx;
        const p0 = pts[idx];
        const p1 = pts[idx + 1];
        const sx = p0.x + (p1.x - p0.x) * local;
        const sy = p0.y + (p1.y - p0.y) * local;

        ctx.fillStyle = sideIdx === 0 ? accent : warm;
        ctx.beginPath();
        ctx.arc(sx, sy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  function drawBackground(ctx, state) {
    const env = ENVIRONMENTS[state.envIndex] || ENVIRONMENTS[0];
    const t = state.envTime;

    // Gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, CONFIG.STAGE_H);
    bg.addColorStop(0, env.bgTop);
    bg.addColorStop(1, env.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CONFIG.STAGE_W, CONFIG.STAGE_H);

    // Subtle laboratory grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= CONFIG.STAGE_W; x += 50) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CONFIG.STAGE_H);
    }
    for (let y = 0; y <= CONFIG.STAGE_H; y += 50) {
      ctx.moveTo(0, y);
      ctx.lineTo(CONFIG.STAGE_W, y);
    }
    ctx.stroke();

    // Overhead glowing tungsten filament wire
    ctx.save();
    ctx.strokeStyle = env.warm;
    ctx.globalAlpha = 0.28 + Math.sin(t * 3.1) * 0.08;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.quadraticCurveTo(CONFIG.STAGE_W * 0.25, 76, CONFIG.STAGE_W * 0.5, 58);
    ctx.quadraticCurveTo(CONFIG.STAGE_W * 0.75, 76, CONFIG.STAGE_W, 56);
    ctx.stroke();
    ctx.restore();

    // Environment-specific architecture
    if (env.id === 0) {
      // SECTOR 01: Beginner Glasshouse Lab — 2 glass anodes, 4 switchback sections, conveyors & flywheels
      const bPts = [
        { x: 52, y: 180 },
        { x: 185, y: 245 },
        { x: 65, y: 315 },
        { x: 195, y: 380 },
        { x: 60, y: 445 },
      ];
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      bPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.beginPath();
      bPts.forEach((p, i) => (i === 0 ? ctx.moveTo(CONFIG.STAGE_W - p.x, p.y) : ctx.lineTo(CONFIG.STAGE_W - p.x, p.y)));
      ctx.stroke();
      ctx.restore();

      drawGlassAnode(ctx, 130, 290, 44, 210, t, env.accent, env.warm, 1);
      drawGlassAnode(ctx, 870, 290, 44, 210, t + 1.2, env.accent, env.warm, 1);
      drawConveyor(ctx, 90, 520, 260, t, env.conveyorSpeed, env.warm, true);
      drawConveyor(ctx, 650, 520, 260, t, -env.conveyorSpeed, env.accent, true);
      drawGear(ctx, 82, 540, 42, 10, t * env.gearSpeed, 'rgba(30,41,59,0.7)', 'rgba(148,163,184,0.28)');
      drawGear(ctx, 918, 540, 42, 10, -t * env.gearSpeed, 'rgba(30,41,59,0.7)', 'rgba(148,163,184,0.28)');
    } else if (env.id === 1) {
      // SECTOR 02: Conveyor Foundry — 6 split-lane switchbacks, quad anodes, counter-running conveyors
      const splitPts = [
        [
          { x: 35, y: 175 },
          { x: 190, y: 225 },
          { x: 55, y: 275 },
          { x: 205, y: 325 },
          { x: 50, y: 375 },
          { x: 195, y: 425 },
          { x: 45, y: 475 },
        ],
      ];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      splitPts.forEach((pts) => {
        for (const offset of [-6, 6]) {
          ctx.strokeStyle = offset < 0 ? 'rgba(245, 158, 11, 0.25)' : 'rgba(56, 189, 248, 0.22)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y + offset) : ctx.lineTo(p.x, p.y + offset)));
          ctx.stroke();
          ctx.beginPath();
          pts.forEach((p, i) => (i === 0 ? ctx.moveTo(CONFIG.STAGE_W - p.x, p.y + offset) : ctx.lineTo(CONFIG.STAGE_W - p.x, p.y + offset)));
          ctx.stroke();
        }
      });
      ctx.restore();

      drawGlassAnode(ctx, 105, 250, 38, 170, t, env.accent, env.warm, 2);
      drawGlassAnode(ctx, 210, 280, 30, 130, t + 0.8, env.warm, env.accent, 2);
      drawGlassAnode(ctx, 790, 280, 30, 130, t + 1.6, env.warm, env.accent, 2);
      drawGlassAnode(ctx, 895, 250, 38, 170, t + 2.4, env.accent, env.warm, 2);

      // Synchronized reversing conveyor belts & moving flank platforms
      const revDir = Math.sin(t * 0.78) >= 0 ? 1 : -1;
      const syncSpeed = env.conveyorSpeed * revDir;
      const platY = Math.sin(t * 1.56) * 24;

      drawConveyor(ctx, 60, 145, 280, t, syncSpeed, env.warm, true);
      drawConveyor(ctx, 660, 145, 280, t, -syncSpeed, env.warm, true);
      drawConveyor(ctx, 60, 525, 320, t, -syncSpeed * 1.1, env.accent, true);
      drawConveyor(ctx, 620, 525, 320, t, syncSpeed * 1.1, env.accent, true);

      // Moving synchronized platforms
      ctx.fillStyle = 'rgba(180, 83, 9, 0.72)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.fillRect(118, 360 + platY, 74, 12);
      ctx.strokeRect(118, 360 + platY, 74, 12);
      ctx.fillRect(808, 360 - platY, 74, 12);
      ctx.strokeRect(808, 360 - platY, 74, 12);

      // Reciprocating pistons
      const pOff = Math.sin(t * 3.4) * 18;
      ctx.fillStyle = 'rgba(68, 64, 60, 0.78)';
      ctx.fillRect(148, 390 + pOff, 14, 70);
      ctx.fillRect(838, 390 - pOff, 14, 70);

      drawGear(ctx, 76, 460, 48, 12, t * env.gearSpeed, 'rgba(41,37,36,0.85)', 'rgba(251,146,60,0.35)');
      drawGear(ctx, 146, 512, 30, 8, -t * env.gearSpeed * 1.5, 'rgba(41,37,36,0.85)', 'rgba(251,146,60,0.35)');
      drawGear(ctx, 924, 460, 48, 12, -t * env.gearSpeed, 'rgba(41,37,36,0.85)', 'rgba(251,146,60,0.35)');
      drawGear(ctx, 854, 512, 30, 8, t * env.gearSpeed * 1.5, 'rgba(41,37,36,0.85)', 'rgba(251,146,60,0.35)');
    } else {
      // SECTOR 03: Switchback Core — steep switchback tracks, triple anodes, turbine halo, high-speed gears
      drawSwitchbackTracks(ctx, t, env.accent, env.warm);
      drawGlassAnode(ctx, 155, 195, 34, 150, t, env.accent, env.warm, 3);
      drawGlassAnode(ctx, 845, 195, 34, 150, t + 1.1, env.warm, env.accent, 3);
      drawGlassAnode(ctx, 500, 220, 40, 140, t + 2.2, env.accent, env.warm, 3);

      // Rotating turbine ring behind the inclinometer pivot
      ctx.save();
      ctx.translate(CONFIG.STAGE_W * 0.5, CONFIG.STAGE_H * 0.62);
      ctx.rotate(t * 0.55);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.lineWidth = 3;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.arc(0, 0, 165, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      drawConveyor(ctx, 55, 535, 330, t, env.conveyorSpeed, env.accent, true);
      drawConveyor(ctx, 615, 535, 330, t, -env.conveyorSpeed, env.warm, true);

      drawGear(ctx, 74, 520, 50, 14, t * env.gearSpeed, 'rgba(30,27,75,0.82)', 'rgba(34,211,238,0.45)');
      drawGear(ctx, 148, 548, 32, 9, -t * env.gearSpeed * 1.55, 'rgba(30,27,75,0.82)', 'rgba(244,63,94,0.45)');
      drawGear(ctx, 926, 520, 50, 14, -t * env.gearSpeed, 'rgba(30,27,75,0.82)', 'rgba(244,63,94,0.45)');
      drawGear(ctx, 852, 548, 32, 9, t * env.gearSpeed * 1.55, 'rgba(30,27,75,0.82)', 'rgba(34,211,238,0.45)');
    }
  }

  Filament.Environments = {
    list: ENVIRONMENTS,
    drawBackground,
  };
})(window);
