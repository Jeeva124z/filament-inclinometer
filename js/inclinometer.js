(function (global) {
  'use strict';

  const Filament = (global.Filament = global.Filament || {});
  const { CONFIG } = Filament;

  function updateBalance(state, dt) {
    // Compute left/right weight distribution, net torque & center of mass
    let torque = 0;
    let leftW = 0;
    let rightW = 0;
    let totalWeight = 0;
    let com = 0;

    for (let i = 0; i < state.orbs.length; i++) {
      const orb = state.orbs[i];
      if (!orb.grounded) continue;
      const w = orb.type === 'gold' ? 1.35 : 1.0;
      if (orb.s < 0) leftW += w;
      else rightW += w;
      torque += (orb.s / CONFIG.BEAM_HALF) * w;
      com += orb.s * w;
      totalWeight += w;
    }

    state.leftWeight = leftW;
    state.rightWeight = rightW;
    state.netTorque = torque;
    state.centerOfMass = totalWeight > 0 ? com / totalWeight : 0;

    // Effective inertia increases with load weight on the beam
    const inertia = 1 + totalWeight * 0.22;
    state.angularMomentum = state.angularVel * inertia;

    // Stability index: 1.0 (balanced) -> 0.0 (critical tipping)
    const anglePenalty = Math.abs(state.angle) / CONFIG.MAX_TILT;
    const torquePenalty = Math.min(1, Math.abs(torque) * 0.55);
    const momentumPenalty = Math.min(0.35, Math.abs(state.angularMomentum) * 0.14);
    const rawStability = 1 - (anglePenalty * 0.5 + torquePenalty * 0.38 + momentumPenalty);
    state.stability = Math.max(0, Math.min(1, rawStability));
    // Progressive balance tolerance & tipping grace window across sectors
    const tipThreshold = state.envIndex === 0 ? 0.35 : state.envIndex === 1 ? 0.4 : 0.45;
    state.tipGraceLimit = state.envIndex === 0 ? 1.6 : state.envIndex === 1 ? 1.35 : 1.1;
    state.tipping = state.stability < tipThreshold;

    // Tipping threshold accumulator (grace period before overload recovery)
    if (state.tipping && state.mode === 'playing') {
      state.tipTimer = Math.min(state.tipGraceLimit, state.tipTimer + dt);
    } else {
      state.tipTimer = Math.max(0, state.tipTimer - dt * 1.35);
    }

    // Magnetic disturbance zones in Sector 03 shift plumb-bob alignment & inclinometer readings
    state.magActive = false;
    if (state.mode === 'playing' && state.envIndex >= 2) {
      const magWave = Math.sin(state.envTime * 0.55);
      if (magWave > 0.55) {
        state.magActive = true;
        const jitter = Math.sin(state.envTime * 7.3) * 0.08 * dt;
        state.calibrationOffset = Math.max(-0.28, Math.min(0.28, state.calibrationOffset + jitter));
        state.plumbVel += Math.cos(state.envTime * 5.9) * 1.4 * dt;
        state.angularVel += Math.sin(state.envTime * 4.7) * 0.16 * dt;
      }
    }

    // Loose plumb-bob drift in higher sectors requiring periodic recalibration (C)
    if (state.mode === 'playing' && state.envIndex >= 1) {
      const drift = Math.sin(state.envTime * 0.9) * 0.014 * state.envIndex * dt;
      state.calibrationOffset = Math.max(-0.22, Math.min(0.22, state.calibrationOffset + drift));
    }

    // True gravity-based pendulum plumb-bob physics: alpha = -(g/L)*sin(theta - eq) - d*omega
    const gOverL = 26;
    const looseness = state.envIndex >= 1 ? 2.4 : 3.6;
    const eq = -state.angle + Math.max(-0.24, Math.min(0.24, torque * 0.09));
    const bobAccel = -gOverL * Math.sin(state.plumbAngle - eq) - looseness * state.plumbVel;
    state.plumbVel = Math.max(-6, Math.min(6, state.plumbVel + bobAccel * dt));
    state.plumbAngle = Math.max(-1.05, Math.min(1.05, state.plumbAngle + state.plumbVel * dt));

    // Calibration flash decay
    state.calFlash = Math.max(0, state.calFlash - dt * 2.2);
  }

  function recover(state) {
    state.angularVel *= 0.2;
    state.angle *= 0.55;
    state.tipTimer = 0;
    state.recovering = false;
    state.calFlash = 0.8;
  }

  function calibrate(state) {
    state.calibrationOffset = state.angle;
    state.plumbVel = 0;
    state.angularVel *= 0.25;
    state.calFlash = 1;
  }

  function drawDial(ctx, x, y, r, label, angleRad, accent, isCritical, plumbAngle) {
    ctx.save();
    ctx.translate(x, y);

    // Outer tungsten housing ring
    ctx.fillStyle = 'rgba(10, 15, 28, 0.82)';
    ctx.strokeStyle = isCritical ? '#fb7185' : 'rgba(217, 119, 6, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner glow ring
    ctx.strokeStyle = isCritical ? 'rgba(251, 113, 133, 0.55)' : accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r - 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Scale tick marks (-40 to +40 deg)
    for (let d = -40; d <= 40; d += 10) {
      const a = -Math.PI / 2 + (d * Math.PI) / 180;
      const major = d % 20 === 0;
      const len = major ? 8 : 4;
      ctx.strokeStyle = d === 0 ? '#e2e8f0' : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = major ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 8 - len), Math.sin(a) * (r - 8 - len));
      ctx.lineTo(Math.cos(a) * (r - 8), Math.sin(a) * (r - 8));
      ctx.stroke();
    }

    // Plumb-bob pendulum string & brass weight
    const bobLen = r - 12;
    const bx = Math.sin(plumbAngle) * bobLen;
    const by = Math.cos(plumbAngle) * bobLen * 0.82;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -r + 12);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(bx, by, 4, 0, Math.PI * 2);
    ctx.fill();

    // Rotating glowing tungsten indicator needle
    const nAngle = -Math.PI / 2 + Math.max(-0.75, Math.min(0.75, angleRad));
    ctx.strokeStyle = isCritical ? '#fb7185' : '#fde047';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(nAngle) * (r - 12), Math.sin(nAngle) * (r - 12));
    ctx.stroke();

    // Center cap
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Readout label
    const deg = (angleRad * 180) / Math.PI;
    ctx.fillStyle = isCritical ? '#fb7185' : '#cbd5e1';
    ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, r + 13);
    ctx.fillStyle = isCritical ? '#fb7185' : accent;
    ctx.fillText(`${deg >= 0 ? '+' : ''}${deg.toFixed(1)}°`, 0, r + 24);

    ctx.restore();
  }

  function drawArray(ctx, state) {
    const measuredAngle = state.angle - state.calibrationOffset;
    const stabilityPct = Math.round(state.stability * 100);
    const barW = 140;
    const barX = CONFIG.STAGE_W * 0.5 - barW / 2;
    const barY = 556;

    // Left / Right tungsten inclinometer dials (3 nodes in Sector 02, 4 nodes in Sector 03)
    drawDial(ctx, 92, 130, 38, 'INCL-L', measuredAngle + state.netTorque * 0.08, '#38bdf8', state.tipping, state.plumbAngle);
    drawDial(ctx, 908, 130, 38, 'INCL-R', measuredAngle - state.netTorque * 0.08, '#fbbf24', state.tipping, state.plumbAngle);
    if (state.envIndex === 1) {
      drawDial(ctx, CONFIG.STAGE_W * 0.5, 130, 30, 'INCL-C', measuredAngle, '#a78bfa', state.tipping, state.plumbAngle);
    } else if (state.envIndex >= 2) {
      drawDial(ctx, CONFIG.STAGE_W * 0.34, 130, 28, 'INCL-1', measuredAngle + state.netTorque * 0.04, '#22d3ee', state.tipping, state.plumbAngle);
      drawDial(ctx, CONFIG.STAGE_W * 0.66, 130, 28, 'INCL-2', measuredAngle - state.netTorque * 0.04, '#f43f5e', state.tipping, state.plumbAngle);
    }

    // Real-time stability meter bar
    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 28, 0.8)';
    ctx.strokeStyle = state.tipping ? '#fb7185' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 12, 6);
    ctx.fill();
    ctx.stroke();

    const fillColor = state.tipping ? '#fb7185' : state.stability < 0.6 ? '#fbbf24' : '#38bdf8';
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(barX + 2, barY + 2, Math.max(4, (barW - 4) * state.stability), 8, 4);
    ctx.fill();

    ctx.fillStyle = state.tipping ? '#fb7185' : '#cbd5e1';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    const statusText = state.tipping ? `TIPPING · ${stabilityPct}%` : `STABILITY · ${stabilityPct}%`;
    ctx.fillText(statusText, CONFIG.STAGE_W * 0.5, barY - 8);

    // Center-of-mass balance diamond indicator beneath the beam
    const comX = CONFIG.STAGE_W * 0.5 + (state.centerOfMass / CONFIG.BEAM_HALF) * (barW * 0.46);
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.moveTo(comX, barY + 14);
    ctx.lineTo(comX - 4, barY + 20);
    ctx.lineTo(comX, barY + 26);
    ctx.lineTo(comX + 4, barY + 20);
    ctx.closePath();
    ctx.fill();

    // Left / Right weight distribution readout
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`L ${state.leftWeight.toFixed(1)}`, barX - 8, barY + 9);
    ctx.textAlign = 'left';
    ctx.fillText(`${state.rightWeight.toFixed(1)} R`, barX + barW + 8, barY + 9);
    ctx.textAlign = 'center';

    // Calibration confirmation pulse
    if (state.magActive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(CONFIG.STAGE_W * 0.5, CONFIG.STAGE_H * 0.62, 118, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#c4b5fd';
      ctx.font = '800 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('MAG DISTURBANCE · RECALIBRATE (C)', CONFIG.STAGE_W * 0.5, barY - 26);
      ctx.restore();
    } else if (state.calFlash > 0.01) {
      ctx.globalAlpha = state.calFlash;
      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('CALIBRATED', CONFIG.STAGE_W * 0.5, barY - 24);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  Filament.Inclinometer = {
    updateBalance,
    calibrate,
    recover,
    drawArray,
  };
})(window);
