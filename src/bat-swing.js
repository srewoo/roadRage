/* Takedown bat swing: the rider's arm and bat, drawn over the bike in both cameras. */
window.ApexBatSwing = (() => {
  'use strict';

  function draw(ctx, width, height, state) {
    ctx.save();
    const sw = state.batSwing;
    const p = Math.min(1, sw.age / sw.duration);
    const side = sw.side;
    const cockpit = state.camera === 'cockpit';
    const smooth = t => t * t * (3 - 2 * t);
    const lerp = (a, b, t) => a + (b - a) * t;
    const size = Math.min(width, height);
    const leanRad = (state.leanAngle || 0) * Math.PI / 180;

    // Chase: rider-relative proportions (the rider is ~24% of screen height).
    // Cockpit: the arm rises from below the view beside the tank, so the whole
    // swing crosses the visible road before the bat leaves at the screen edge.
    const cx = width * 0.5;
    const shoulderX = cx + side * size * (cockpit ? 0.12 : 0.056) + leanRad * size * (cockpit ? 0.04 : 0.03);
    const shoulderY = height * (cockpit ? 0.96 : 0.562);

    const upperLen = size * (cockpit ? 0.22 : 0.058);
    const foreLen = size * (cockpit ? 0.20 : 0.055);
    const batLen = size * (cockpit ? 0.42 : 0.118);

    // Joint angles for a right-hand swing (upper arm, forearm, bat), in turns
    // of pi. A left-hand swing mirrors the finished pose, never the keyframes:
    // interpolating mirrored keyframes would sweep the arm the long way round.
    const pose = cockpit
      ? {rest: [0.30, 0.25, 0.20], lift: [-0.42, -0.60, -0.55], hit: [-0.30, -0.12, -0.05], follow: [-0.12, 0.05, 0.15]}
      : {rest: [0.34, 0.22, 0.22 - 0.2 / Math.PI], lift: [-0.28, -0.58, -0.78], hit: [0.04, -0.05, -0.10], follow: [0.14, 0.18, 0.28]};
    const [restU, restF, restB] = pose.rest.map(turn => turn * Math.PI);
    const [liftU, liftF, liftB] = pose.lift.map(turn => turn * Math.PI);
    const [hitU, hitF, hitB] = pose.hit.map(turn => turn * Math.PI);
    const [followU, followF, followB] = pose.follow.map(turn => turn * Math.PI);

    let uA, fA, bA, batAlpha = 1, smear = 0;
    if (p < 0.22) {
      const t = smooth(p / 0.22);
      uA = lerp(restU, liftU, t);
      fA = lerp(restF, liftF, t);
      bA = lerp(restB, liftB, t);
      batAlpha = Math.min(1, t * 1.4);
    } else if (p < 0.48) {
      const raw = (p - 0.22) / 0.26;
      const t = 1 - Math.pow(1 - raw, 3);
      uA = lerp(liftU, hitU, t);
      fA = lerp(liftF, hitF, t);
      bA = lerp(liftB, hitB, t);
      smear = Math.sin(raw * Math.PI);
    } else if (p < 0.68) {
      const t = smooth((p - 0.48) / 0.20);
      uA = lerp(hitU, followU, t);
      fA = lerp(hitF, followF, t);
      bA = lerp(hitB, followB, t);
      smear = 0.25 * (1 - t);
    } else {
      const t = smooth((p - 0.68) / 0.32);
      uA = lerp(followU, restU, t);
      fA = lerp(followF, restF, t);
      bA = lerp(followB, restB, t);
      batAlpha = 1 - t;
    }
    if (side < 0) { uA = Math.PI - uA; fA = Math.PI - fA; bA = Math.PI - bA; }

    const elbowX = shoulderX + Math.cos(uA) * upperLen;
    const elbowY = shoulderY + Math.sin(uA) * upperLen;
    const wristX = elbowX + Math.cos(fA) * foreLen;
    const wristY = elbowY + Math.sin(fA) * foreLen;

    // Subtle directional speed blur ONLY along the bat barrel during the strike
    if (smear > 0.02 && batAlpha > 0.2) {
      ctx.save();
      ctx.translate(wristX, wristY);
      const arcSpan = side * 0.45 * smear;
      ctx.strokeStyle = sw.hit
        ? 'rgba(255, 224, 150, ' + (0.34 * smear).toFixed(2) + ')'
        : 'rgba(240, 244, 248, ' + (0.20 * smear).toFixed(2) + ')';
      ctx.lineWidth = Math.max(4, batLen * 0.14);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, batLen * 0.78, Math.min(bA, bA - arcSpan), Math.max(bA, bA - arcSpan));
      ctx.stroke();
      ctx.restore();
    }

    // Helper for 3D-shaded leather limb segment matching the rider's suit
    const drawLimb = (x0, y0, x1, y1, r0, r1) => {
      const dx = x1 - x0, dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const g = ctx.createLinearGradient(x0 + nx * r0, y0 + ny * r0, x0 - nx * r0, y0 - ny * r0);
      g.addColorStop(0, '#5a6066');   // sky-lit leather edge
      g.addColorStop(0.28, '#23262a'); // charcoal leather body
      g.addColorStop(0.72, '#141618'); // core shadow
      g.addColorStop(1, '#2d2f33');   // slight bounce light
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0 + nx * r0, y0 + ny * r0);
      ctx.lineTo(x1 + nx * r1, y1 + ny * r1);
      ctx.arc(x1, y1, r1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
      ctx.lineTo(x0 - nx * r0, y0 - ny * r0);
      ctx.arc(x0, y0, r0, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
      ctx.closePath();
      ctx.fill();
      // Subtle white/silver shoulder-seam accent matching the suit photo
      ctx.strokeStyle = 'rgba(215, 220, 224, 0.28)';
      ctx.lineWidth = Math.max(0.8, r0 * 0.14);
      ctx.beginPath();
      ctx.moveTo(x0 + nx * r0 * 0.65, y0 + ny * r0 * 0.65);
      ctx.lineTo(x1 + nx * r1 * 0.65, y1 + ny * r1 * 0.65);
      ctx.stroke();
    };

    const rShoulder = size * (cockpit ? 0.036 : 0.0155);
    const rElbow = size * (cockpit ? 0.028 : 0.012);
    const rWrist = size * (cockpit ? 0.022 : 0.0095);

    // Soft contact shadow under arm/bat
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = size * 0.012;
    ctx.shadowOffsetY = size * 0.005;

    // Upper arm & forearm
    drawLimb(shoulderX, shoulderY, elbowX, elbowY, rShoulder, rElbow);
    drawLimb(elbowX, elbowY, wristX, wristY, rElbow * 0.96, rWrist);

    // Elbow slider pad
    ctx.fillStyle = '#2c3035';
    ctx.beginPath();
    ctx.arc(elbowX, elbowY, rElbow * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Realistic ash-wood baseball bat
    if (batAlpha > 0.04) {
      ctx.save();
      ctx.globalAlpha = batAlpha;
      ctx.translate(wristX, wristY);
      ctx.rotate(bA);
      const bg = ctx.createLinearGradient(0, -batLen * 0.08, 0, batLen * 0.08);
      bg.addColorStop(0, '#f0d2a2');
      bg.addColorStop(0.28, '#cfa166');
      bg.addColorStop(0.68, '#9d6c37');
      bg.addColorStop(1, '#5e3b1b');
      // Knob + black taped handle
      ctx.fillStyle = '#1b1d1f';
      ctx.beginPath();
      ctx.arc(-batLen * 0.08, 0, batLen * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#222427';
      ctx.fillRect(-batLen * 0.07, -batLen * 0.026, batLen * 0.30, batLen * 0.052);
      // Tapered wooden barrel
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(batLen * 0.22, -batLen * 0.026);
      ctx.lineTo(batLen * 0.56, -batLen * 0.048);
      ctx.lineTo(batLen * 0.88, -batLen * 0.068);
      ctx.quadraticCurveTo(batLen * 1.01, 0, batLen * 0.88, batLen * 0.068);
      ctx.lineTo(batLen * 0.56, batLen * 0.048);
      ctx.lineTo(batLen * 0.22, batLen * 0.026);
      ctx.closePath();
      ctx.fill();
      // Specular wood highlight line
      ctx.strokeStyle = 'rgba(255, 244, 220, 0.55)';
      ctx.lineWidth = Math.max(0.8, batLen * 0.014);
      ctx.beginPath();
      ctx.moveTo(batLen * 0.28, -batLen * 0.022);
      ctx.lineTo(batLen * 0.86, -batLen * 0.044);
      ctx.stroke();
      // Hit spark burst
      if (sw.hit && p > 0.26 && p < 0.54) {
        const hp = (p - 0.26) / 0.28;
        const bx = batLen * 0.84;
        const sg = ctx.createRadialGradient(bx, 0, 0, bx, 0, batLen * (0.28 + hp * 0.25));
        sg.addColorStop(0, 'rgba(255, 248, 210, ' + (0.9 * (1 - hp)).toFixed(2) + ')');
        sg.addColorStop(0.5, 'rgba(255, 190, 90, ' + (0.45 * (1 - hp)).toFixed(2) + ')');
        sg.addColorStop(1, 'rgba(255, 160, 40, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(bx, 0, batLen * (0.28 + hp * 0.25), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Contoured racing glove wrapping around the bat handle
    ctx.save();
    ctx.translate(wristX, wristY);
    ctx.rotate(fA);
    ctx.fillStyle = '#181a1c';
    ctx.beginPath();
    ctx.ellipse(0, 0, rWrist * 1.25, rWrist * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    // Knuckle guard highlight
    ctx.fillStyle = 'rgba(130, 138, 145, 0.55)';
    ctx.beginPath();
    ctx.ellipse(rWrist * 0.25, -rWrist * 0.35, rWrist * 0.55, rWrist * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  return {draw};
})();
