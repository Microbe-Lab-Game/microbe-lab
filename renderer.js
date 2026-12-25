/**
 * renderer.js
 * WHAT: Read-only Canvas 2D renderer for Microbe Lab.
 * HOW:  Draws the dark-field microscope view, 3-layer parallax debris,
 *       drifting food microbes, glowing hexagonal Growth Accelerator molecules,
 *       pulsing exploding DNA/RNA fragments, the Apex Pathogen boss (with
 *       structural membrane/spike/organelle health), 2D elastic spiked viruses
 *       (with floating capsid & coiled RNA chains), double-walled bacteria &
 *       parasites with cilia/flagella/internals, follow-the-leader organic worm
 *       spines, preserved shapes during phagocytosis & digestion, player cell
 *       with smooth U-shaped phagocytic cup & front-90° deliberate grab arc,
 *       cytokine spore clouds, all visual mutations, Brownian enzyme clouds,
 *       immune boost halo, and microscope HUD.
 * WHY:  Keeping drawing separate from simulation lets us tune visuals cleanly.
 */

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function getBaseMembranePoint(player, pCfg, theta) {
  const count = pCfg.membranePoints;
  const offsets = player.membraneOffsets;

  const norm = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const fIdx = (norm / (Math.PI * 2)) * count;
  const i0 = Math.floor(fIdx) % count;
  const i1 = (i0 + 1) % count;
  const frac = fIdx - Math.floor(fIdx);
  const offset = offsets[i0] + (offsets[i1] - offsets[i0]) * frac;

  const r = player.radius * (1 + offset);
  const stretch = player.speedRatio * pCfg.stretchFactor;
  const cosH = Math.cos(player.heading);
  const sinH = Math.sin(player.heading);

  const lx = Math.cos(theta) * r;
  const ly = Math.sin(theta) * r;

  const along = lx * cosH + ly * sinH;
  const perp = -lx * sinH + ly * cosH;

  const stretchedAlong = along * (1 + stretch);
  const stretchedPerp = perp * (1 - stretch * 0.38);

  return {
    x: player.x + stretchedAlong * cosH - stretchedPerp * sinH,
    y: player.y + stretchedAlong * sinH + stretchedPerp * cosH,
  };
}

function getMembranePoints(player, pCfg) {
  const drawCount = 68;
  const pts = [];

  for (let i = 0; i < drawCount; i++) {
    const theta = (i / drawCount) * Math.PI * 2;
    const base = getBaseMembranePoint(player, pCfg, theta);

    let px = base.x;
    let py = base.y;

    for (const e of player.engulfing) {
      const p = Math.min(1, Math.max(0, e.progress));
      if (p >= 0.88) continue;

      const rx = e.rx ?? Math.cos(e.angle) * e.dist * player.radius;
      const ry = e.ry ?? Math.sin(e.angle) * e.dist * player.radius;
      const cupAngle = Math.atan2(ry, rx);

      const ad = wrapAngle(theta - cupAngle);
      const absAd = Math.abs(ad);
      const wedgeWidth = 0.72;
      if (absAd >= wedgeWidth) continue;

      const u = ad / wedgeWidth;
      const cosE = Math.cos(cupAngle);
      const sinE = Math.sin(cupAngle);
      const perpX = -sinE;
      const perpY = cosE;

      const openEnv = Math.sin((p / 0.88) * Math.PI);
      const smoothEnv = openEnv * openEnv;

      const wrapT = Math.min(1, Math.max(0, (p - 0.15) / 0.56));
      const smoothWrap = wrapT * wrapT * (3 - 2 * wrapT);

      const foodX = player.x + rx;
      const foodY = player.y + ry;
      const foodDist = Math.hypot(rx, ry);

      const bayR = Math.max(e.radius + 5.0, player.radius * 0.22);
      const cupCenterDist = Math.max(
        player.radius * 0.66,
        Math.min(player.radius * 1.12, foodDist)
      );
      const cx = player.x + cosE * cupCenterDist;
      const cy = player.y + sinE * cupCenterDist;

      const sweepMax = Math.PI * (0.58 + 0.36 * smoothWrap);
      const localAngle = u * sweepMax;

      const armOffset = bayR * (0.92 + 0.12 * smoothEnv);
      const tx =
        cx - cosE * Math.cos(localAngle) * armOffset +
        perpX * Math.sin(localAngle) * armOffset;
      const ty =
        cy - sinE * Math.cos(localAngle) * armOffset +
        perpY * Math.sin(localAngle) * armOffset;

      const edgeFade = Math.cos(u * (Math.PI / 2));
      const blend = edgeFade * edgeFade * smoothEnv;

      const trackX = tx + (foodX - cx) * 0.35 * smoothEnv;
      const trackY = ty + (foodY - cy) * 0.35 * smoothEnv;

      px = px + (trackX - px) * blend;
      py = py + (trackY - py) * blend;
    }

    pts.push({ x: px, y: py });
  }

  return pts;
}

function getInsetPoints(pts, insetPx) {
  const len = pts.length;
  const inner = [];

  for (let i = 0; i < len; i++) {
    const prev = pts[(i - 1 + len) % len];
    const curr = pts[i];
    const next = pts[(i + 1) % len];

    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;

    const nx = ty / tLen;
    const ny = -tx / tLen;

    inner.push({
      x: curr.x + nx * insetPx,
      y: curr.y + ny * insetPx,
    });
  }

  return inner;
}

function traceSmoothClosedLoop(ctx, pts) {
  const len = pts.length;
  if (len < 3) return;

  const firstMidX = (pts[len - 1].x + pts[0].x) / 2;
  const firstMidY = (pts[len - 1].y + pts[0].y) / 2;

  ctx.beginPath();
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < len; i++) {
    const next = pts[(i + 1) % len];
    const midX = (pts[i].x + next.x) / 2;
    const midY = (pts[i].y + next.y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  ctx.closePath();
}

function drawParallaxLayer(ctx, layer, camera, viewW, viewH) {
  const halfW = viewW / 2;
  const halfH = viewH / 2;
  const zoom = camera.zoom;

  ctx.fillStyle = layer.color;
  for (const pt of layer.particles) {
    const screenX = halfW + (pt.x - camera.x * layer.depth) * zoom;
    const screenY = halfH + (pt.y - camera.y * layer.depth) * zoom;
    if (screenX < -25 || screenX > viewW + 25 || screenY < -25 || screenY > viewH + 25) {
      continue;
    }
    ctx.globalAlpha = pt.alpha;
    ctx.beginPath();
    ctx.arc(screenX, screenY, Math.max(0.8, pt.radius * zoom), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSingleFood(ctx, x, y, radius, phase, wobbleSpeed, time, theme, zoom, blurAmount = 0) {
  const pulse = 1 + Math.sin(time * wobbleSpeed + phase) * 0.08;
  const r = Math.max(radius * pulse, 3.0 / Math.max(0.25, zoom));

  ctx.save();
  if (blurAmount > 0.01) {
    ctx.globalAlpha = 1 - blurAmount * 0.58;
    if ("filter" in ctx) ctx.filter = `blur(${(blurAmount * 3.0).toFixed(2)}px)`;
  }

  const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 2.1);
  grad.addColorStop(0, theme.foodGlow);
  grad.addColorStop(1, "rgba(235, 175, 80, 0)");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = theme.foodCore;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = theme.foodStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawAccelerator(ctx, a, time, theme, zoom) {
  const pulse = 1 + Math.sin(time * 3.6 + a.phase) * 0.1;
  const r = Math.max(a.radius * pulse, 6.5 / Math.max(0.3, zoom));

  ctx.save();
  ctx.translate(a.x, a.y);

  const grad = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.6);
  grad.addColorStop(0, theme.acceleratorGlow || "rgba(95, 245, 210, 0.42)");
  grad.addColorStop(1, "rgba(95, 245, 210, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(a.rot);

  ctx.strokeStyle = theme.acceleratorStroke || "rgba(165, 255, 235, 0.9)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const vx = Math.cos(ang) * r;
    const vy = Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.rotate(-a.rot * 2.1);
  ctx.fillStyle = theme.acceleratorCore || "rgba(215, 255, 245, 0.96)";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDnaHelixIcon(ctx, x, y, scale, rot, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  ctx.strokeStyle = "rgba(175, 255, 235, 0.98)";
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-10, -4);
  ctx.bezierCurveTo(-4, 6, 4, -6, 10, 4);
  ctx.stroke();

  ctx.strokeStyle = "rgba(120, 215, 255, 0.98)";
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.bezierCurveTo(-4, -6, 4, 6, 10, -4);
  ctx.stroke();

  ctx.restore();
}

function drawDnaDrop(ctx, d, time) {
  const pulse = 0.72 + Math.sin(time * 8 + d.rot) * 0.28;
  const glowR = 24 + pulse * 10;
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.globalAlpha = Math.min(1, d.life / 2.5);

  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, glowR);
  glow.addColorStop(0, `rgba(120, 255, 225, ${(0.85 * pulse).toFixed(2)})`);
  glow.addColorStop(0.5, `rgba(80, 215, 255, ${(0.35 * pulse).toFixed(2)})`);
  glow.addColorStop(1, "rgba(120, 255, 220, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, glowR, 0, Math.PI * 2);
  ctx.fill();

  drawDnaHelixIcon(ctx, 0, 0, 1.0 + pulse * 0.12, d.rot, 1);
  ctx.restore();
}

function drawTrailingFlagella(ctx, flagella, strokeColor) {
  ctx.strokeStyle = strokeColor;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let f = 0; f < flagella.length; f++) {
    const flag = flagella[f];
    const nodes = flag.nodes;
    if (nodes.length < 3) continue;

    const baseW = flag.baseWidth ?? (1.0 + (f % 3) * 0.3);
    const total = nodes.length - 1;

    for (let i = 0; i < total; i++) {
      const t = i / total;
      ctx.lineWidth = Math.max(0.35, baseW * (1 - t * 0.72));
      ctx.beginPath();
      ctx.moveTo(nodes[i].x, nodes[i].y);
      ctx.lineTo(nodes[i + 1].x, nodes[i + 1].y);
      ctx.stroke();
    }
  }
}

// 2D elastic circular virus envelope with outer spike glycoproteins,
// floating capsid shell, and coiled RNA chains (no nucleus/mitochondria)
function draw2DSphericalVirus(ctx, r, time, phase, pal, armored, hitFlash, extra) {
  const count = 24;
  const pts = [];
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    // Firmer than the player cell (~45% of normal wobble) without being rigid
    const rawWobble = extra?.membraneOffsets
      ? extra.membraneOffsets[i % extra.membraneOffsets.length] * 0.45
      : Math.sin(theta * 3 + time * 2.1 + phase) * 0.018;
    const lr = r * (1 + rawWobble);
    pts.push({
      x: Math.cos(theta) * lr,
      y: Math.sin(theta) * lr,
    });
  }

  const grad = ctx.createRadialGradient(-r * 0.15, -r * 0.15, r * 0.08, 0, 0, r * 1.15);
  grad.addColorStop(0, pal.coreGlow);
  grad.addColorStop(1, pal.edgeFill);
  ctx.fillStyle = grad;
  ctx.strokeStyle = hitFlash > 0.1 ? "rgba(255, 255, 255, 0.96)" : pal.membraneStroke;
  ctx.lineWidth = armored ? 2.2 : 1.35;

  // Club-shaped spike glycoproteins around the outer envelope
  const spikes = 14;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2 + Math.sin(time * 1.6 + phase + i) * 0.04;
    const x0 = Math.cos(a) * r * 0.98;
    const y0 = Math.sin(a) * r * 0.98;
    const x1 = Math.cos(a) * r * 1.24;
    const y1 = Math.sin(a) * r * 1.24;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x1, y1, Math.max(1.8, r * 0.095), 0, Math.PI * 2);
    ctx.fillStyle = hitFlash > 0.1 ? "rgba(255,255,255,0.95)" : pal.membraneStroke;
    ctx.fill();
  }

  // Outer & inner lipid envelope
  ctx.fillStyle = grad;
  traceSmoothClosedLoop(ctx, pts);
  ctx.fill();
  ctx.stroke();

  const innerPts = getInsetPoints(pts, 2.2);
  traceSmoothClosedLoop(ctx, innerPts);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();

  // Floating internal capsid + coiled RNA chains driven by spring inertia
  const ox = extra?.nucleus?.ox ?? 0;
  const oy = extra?.nucleus?.oy ?? 0;

  ctx.save();
  ctx.translate(ox * 0.85, oy * 0.85);
  ctx.rotate(time * 0.25 + phase);

  // Subtle hexagonal inner capsid
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = pal.nucleusCore;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ca = (i / 6) * Math.PI * 2;
    const cr = r * 0.48;
    if (i === 0) ctx.moveTo(Math.cos(ca) * cr, Math.sin(ca) * cr);
    else ctx.lineTo(Math.cos(ca) * cr, Math.sin(ca) * cr);
  }
  ctx.closePath();
  ctx.stroke();

  // 2 coiled single-strand RNA ribbons floating inside the capsid
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = Math.max(1.2, r * 0.055);
  ctx.lineCap = "round";
  for (let strand = 0; strand < 2; strand++) {
    ctx.strokeStyle = strand === 0 ? pal.nucleusCore : pal.nucleusGlow;
    ctx.beginPath();
    for (let t = -1; t <= 1; t += 0.14) {
      const rx = t * r * 0.36;
      const ry =
        Math.sin(t * 5.2 + time * 2.4 + strand * Math.PI + phase) * r * 0.18 +
        (strand === 0 ? -r * 0.08 : r * 0.08);
      if (t === -1) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// Shared silhouette renderer used for live enemies AND preserved inside player vacuoles
function drawEnemyShape(
  ctx,
  shapeType,
  x,
  y,
  r,
  heading,
  time,
  phase,
  pal,
  mitosis = null,
  armored = false,
  hitFlash = 0,
  extra = null
) {
  ctx.save();
  ctx.translate(x, y);

  if (shapeType === "spherical") {
    draw2DSphericalVirus(ctx, r, time, phase, pal, armored, hitFlash, extra);
    ctx.restore();
    return;
  }

  ctx.rotate(heading);

  const grad = ctx.createRadialGradient(-r * 0.15, -r * 0.15, r * 0.08, 0, 0, r * 1.25);
  grad.addColorStop(0, pal.coreGlow);
  grad.addColorStop(1, pal.edgeFill);
  ctx.fillStyle = grad;
  ctx.strokeStyle = hitFlash > 0.1 ? "rgba(255, 255, 255, 0.96)" : pal.membraneStroke;
  ctx.lineWidth = armored ? 2.1 : 1.25;

  if (shapeType === "giardia") {
    const outer = [];
    const count = 24;
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const wobble = extra?.membraneOffsets
        ? extra.membraneOffsets[i % extra.membraneOffsets.length]
        : Math.sin(t * 3 + time * 2.1 + phase) * 0.04;
      const lr = r * (1 + wobble);
      const gx = Math.cos(t) * lr * 1.15;
      const widthScale = Math.cos(t) > 0 ? 0.82 : 0.42 + 0.32 * (1 + Math.cos(t));
      const gy = Math.sin(t) * lr * widthScale;
      outer.push({ x: gx, y: gy });
    }
    traceSmoothClosedLoop(ctx, outer);
    ctx.fill();
    ctx.stroke();

    const inner = getInsetPoints(outer, 2.2);
    traceSmoothClosedLoop(ctx, inner);
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 1;

    for (const s of [-1, 1]) {
      const nx = r * 0.32 + (extra?.nucleus?.ox ?? 0) * 0.5;
      const ny = s * r * 0.25 + (extra?.nucleus?.oy ?? 0) * 0.5;
      const nr = Math.max(2.0, r * 0.19);
      const ng = ctx.createRadialGradient(nx, ny, nr * 0.1, nx, ny, nr * 1.4);
      ng.addColorStop(0, pal.nucleusCore);
      ng.addColorStop(0.55, pal.nucleusGlow);
      ng.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, ny, nr * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (shapeType === "microfilaria" || shapeType === "nematode") {
    ctx.restore();
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = hitFlash > 0.1 ? "rgba(255, 255, 255, 0.96)" : pal.membraneStroke;
    const isNem = shapeType === "nematode";
    const spine = extra?.spine;
    if (spine && spine.length > 1) {
      for (let i = 0; i < spine.length - 1; i++) {
        const t = i / (spine.length - 1);
        const taper = Math.sin(Math.max(0.08, Math.min(0.95, t)) * Math.PI);
        ctx.lineWidth = Math.max(1.2, r * (isNem ? 0.42 : 0.26) * taper);
        ctx.beginPath();
        ctx.moveTo(spine[i].x, spine[i].y);
        ctx.lineTo(spine[i + 1].x, spine[i + 1].y);
        ctx.stroke();
      }
    } else {
      ctx.translate(x, y);
      ctx.rotate(heading);
      ctx.lineWidth = Math.max(1.6, r * 0.26);
      ctx.beginPath();
      for (let t = -1; t <= 1; t += 0.16) {
        const sx = t * r * 1.1;
        const sy = Math.sin(t * 5 - time * 5 + phase) * r * 0.22;
        if (t === -1) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
  } else if (shapeType === "bacilli") {
    const hw = r * 1.15;
    const hh = r * 0.52;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, hw * 2, hh * 2, hh);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.roundRect(-hw + 2.5, -hh + 2.5, hw * 2 - 5, hh * 2 - 5, Math.max(1, hh - 2.5));
    ctx.stroke();
  } else if (shapeType === "polyhedral") {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
  } else {
    const pts = [];
    const count = 24;
    for (let i = 0; i < count; i++) {
      const theta = (i / count) * Math.PI * 2;
      const wobble = extra?.membraneOffsets
        ? extra.membraneOffsets[i % extra.membraneOffsets.length]
        : Math.sin(theta * 3 + time * 2.1 + phase) * 0.04;
      let lr = r * (1 + wobble);
      if (mitosis) {
        const mp = mitosis.progress ?? 0;
        const rel = theta - ((mitosis.axis ?? 0) - heading);
        const stretch = Math.cos(rel * 2) * (0.36 * mp);
        const pinch = -Math.pow(Math.abs(Math.sin(rel)), 2.2) * (0.58 * mp * mp);
        lr *= 1 + stretch + pinch;
      }
      pts.push({ x: Math.cos(theta) * lr, y: Math.sin(theta) * lr });
    }
    traceSmoothClosedLoop(ctx, pts);
    ctx.fill();
    ctx.stroke();

    const innerPts = getInsetPoints(pts, 2.0);
    traceSmoothClosedLoop(ctx, innerPts);
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }

  ctx.restore();
}

function drawBoss(ctx, b, time) {
  const r = b.radius;
  const hpRatio = Math.max(0, b.hp / b.maxHp);
  ctx.save();

  drawTrailingFlagella(ctx, b.flagella, `rgba(255, 130, 155, ${(0.25 + hpRatio * 0.45).toFixed(2)})`);

  const maxSpikes = b.isVirus ? 16 : 12;
  const activeSpikes = Math.max(2, Math.round(maxSpikes * hpRatio));
  ctx.strokeStyle = b.hitFlash > 0.1 ? "rgba(255,255,255,0.95)" : "rgba(255, 115, 145, 0.82)";
  ctx.fillStyle = "rgba(255, 95, 135, 0.42)";
  ctx.lineWidth = 1.1 + hpRatio * 1.1;
  for (let i = 0; i < activeSpikes; i++) {
    const a = (i / activeSpikes) * Math.PI * 2 + b.phase * 0.45;
    const bx = b.x + Math.cos(a) * r;
    const by = b.y + Math.sin(a) * r;
    const tx = b.x + Math.cos(a) * (r + (b.isVirus ? 18 : 12) * (0.65 + hpRatio * 0.35));
    const ty = b.y + Math.sin(a) * (r + (b.isVirus ? 18 : 12) * (0.65 + hpRatio * 0.35));
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx, ty, b.isVirus ? 3.8 : 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const pts = [];
  const count = 32;
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const wobble = Math.sin(theta * 4 + time * 3.1) * (0.04 + (1 - hpRatio) * 0.04);
    const lr = r * (1 + wobble);
    pts.push({
      x: b.x + Math.cos(theta) * lr,
      y: b.y + Math.sin(theta) * lr,
    });
  }

  traceSmoothClosedLoop(ctx, pts);
  const grad = ctx.createRadialGradient(b.x, b.y, r * 0.1, b.x, b.y, r * 1.25);
  grad.addColorStop(0, `rgba(255, 90, 125, ${(0.14 + hpRatio * 0.24).toFixed(2)})`);
  grad.addColorStop(1, "rgba(110, 22, 48, 0.24)");
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = b.hitFlash > 0.1 ? "rgba(255,255,255,0.98)" : "rgba(255, 165, 185, 0.92)";
  ctx.lineWidth = 1.1 + hpRatio * 3.2;
  ctx.stroke();

  const coreCount = Math.max(1, Math.round(b.hp));
  for (let i = 0; i < coreCount; i++) {
    const ca = (i / Math.max(1, coreCount)) * Math.PI * 2 + time * 0.55;
    const cd = coreCount === 1 ? 0 : r * 0.34;
    const cx = b.x + Math.cos(ca) * cd;
    const cy = b.y + Math.sin(ca) * cd;
    const cr = r * (0.16 + hpRatio * 0.08);
    const cg = ctx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr * 1.4);
    cg.addColorStop(0, "rgba(255, 225, 235, 0.95)");
    cg.addColorStop(0.6, "rgba(255, 90, 130, 0.7)");
    cg.addColorStop(1, "rgba(255, 90, 130, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawEnemyCell(ctx, e, time, theme) {
  const pal = theme.enemyPalettes[e.paletteIndex % theme.enemyPalettes.length];
  const r = e.radius;
  const blurAmount = e.underCellAlpha ?? 0;

  ctx.save();
  if (blurAmount > 0.01) {
    ctx.globalAlpha = 1 - blurAmount * 0.58;
    if ("filter" in ctx) ctx.filter = `blur(${(blurAmount * 3.0).toFixed(2)}px)`;
  }

  const isCellLike = e.shapeType === "cocci" || e.shapeType === "giardia" || !e.shapeType;

  if (isCellLike) {
    drawTrailingFlagella(ctx, e.flagella, pal.ciliaStroke);
  }

  if (e.state === "edible") {
    ctx.save();
    ctx.strokeStyle = pal.membraneStroke;
    ctx.globalAlpha = 0.45 + Math.sin(time * 6 + e.phase) * 0.25;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const mitosis = e.state === "mitosis" ? { progress: e.mitosisProgress, axis: e.mitosisAxis } : null;
  drawEnemyShape(
    ctx,
    e.shapeType || "cocci",
    e.x,
    e.y,
    r,
    e.heading,
    time,
    e.phase,
    pal,
    mitosis,
    e.armored,
    e.hitFlash,
    e
  );

  if (isCellLike) {
    const ciliaCount = 18;
    ctx.strokeStyle = pal.ciliaStroke;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let i = 0; i < ciliaCount; i++) {
      const a = (i / ciliaCount) * Math.PI * 2;
      const ox = e.x + Math.cos(a) * r;
      const oy = e.y + Math.sin(a) * r;
      const cl = 3.5 + Math.sin(time * (5 + e.speedRatio * 10) - i * 0.8) * 1.4;
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(a) * cl, oy + Math.sin(a) * cl);
    }
    ctx.stroke();

    if (e.vacuoles) {
      ctx.save();
      ctx.strokeStyle = pal.ciliaStroke;
      ctx.lineWidth = 0.9;
      for (const v of e.vacuoles) {
        const angle = v.angle + time * 0.08;
        const dist = v.dist * r;
        ctx.beginPath();
        ctx.arc(
          e.x + Math.cos(angle) * dist + (v.ox ?? 0),
          e.y + Math.sin(angle) * dist + (v.oy ?? 0),
          v.radius,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    if (e.granules) {
      ctx.save();
      ctx.fillStyle = pal.membraneStroke;
      for (const g of e.granules) {
        const angle = g.angle + Math.sin(time * g.speed + g.phase) * 0.12;
        const dist = g.dist * r;
        ctx.globalAlpha = g.alpha * 0.7;
        ctx.beginPath();
        ctx.arc(
          e.x + Math.cos(angle) * dist + (g.ox ?? 0),
          e.y + Math.sin(angle) * dist + (g.oy ?? 0),
          g.radius,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.restore();
    }

    if (e.shapeType !== "giardia") {
      if (e.state === "mitosis") {
        const mp = e.mitosisProgress ?? 0;
        const axis = e.mitosisAxis ?? 0;
        const offset = mp * r * 0.45;
        const nucR = r * 0.22;
        for (const sign of [-1, 1]) {
          const nx = e.x + Math.cos(axis) * offset * sign;
          const ny = e.y + Math.sin(axis) * offset * sign;
          const nucGrad = ctx.createRadialGradient(nx, ny, nucR * 0.1, nx, ny, nucR * 1.35);
          nucGrad.addColorStop(0, pal.nucleusCore);
          nucGrad.addColorStop(0.55, pal.nucleusGlow);
          nucGrad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = nucGrad;
          ctx.beginPath();
          ctx.arc(nx, ny, nucR * 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const nucOffX = e.nucleus ? e.nucleus.ox : 0;
        const nucOffY = e.nucleus ? e.nucleus.oy : 0;
        const nucX = e.x + Math.cos(e.heading) * (r * 0.12) + nucOffX;
        const nucY = e.y + Math.sin(e.heading) * (r * 0.12) + nucOffY;
        const nucR = r * 0.26;
        const nucGrad = ctx.createRadialGradient(nucX, nucY, nucR * 0.1, nucX, nucY, nucR * 1.35);
        nucGrad.addColorStop(0, pal.nucleusCore);
        nucGrad.addColorStop(0.55, pal.nucleusGlow);
        nucGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = nucGrad;
        ctx.beginPath();
        ctx.arc(nucX, nucY, nucR * 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

function drawMitochondria(ctx, player, time, theme, mitoLevel) {
  if (!player.mitochondria) return;
  const visibleLimit = 4 + mitoLevel * 2;

  ctx.save();
  ctx.strokeStyle = theme.vacuoleStroke;
  ctx.fillStyle = "rgba(180, 240, 225, 0.14)";
  ctx.lineWidth = 1;

  for (let i = 0; i < Math.min(player.mitochondria.length, visibleLimit); i++) {
    const m = player.mitochondria[i];
    const angle = m.angle + Math.sin(time * 0.25 + m.phase) * 0.08;
    const dist = m.dist * player.radius;
    const mx = player.x + Math.cos(angle) * dist + (m.ox ?? 0);
    const my = player.y + Math.sin(angle) * dist + (m.oy ?? 0);

    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.translate(mx, my);
    ctx.rotate(m.rot + time * 0.1);

    ctx.beginPath();
    ctx.ellipse(0, 0, m.length * 0.5, m.width * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(-m.length * 0.28, 0);
    ctx.quadraticCurveTo(-m.length * 0.1, -m.width * 0.28, 0, 0);
    ctx.quadraticCurveTo(m.length * 0.1, m.width * 0.28, m.length * 0.28, 0);
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

function drawInternalRibbons(ctx, player, nucX, nucY, nucR, time, theme, erLevel) {
  if (erLevel <= 0 && player.growthProgress < 0.25) return;
  const arcs = Math.min(5, 1 + erLevel + Math.floor(player.growthProgress * 1.5));

  ctx.save();
  ctx.globalAlpha = Math.min(0.65, 0.26 + erLevel * 0.1);
  ctx.strokeStyle = theme.cellMembraneStroke;
  ctx.lineWidth = 1.0 + erLevel * 0.15;
  ctx.lineCap = "round";

  for (let i = 0; i < arcs; i++) {
    const r = nucR * (1.45 + i * 0.28);
    const start = player.heading + i * 1.6 + Math.sin(time * 0.6 + i) * 0.14;
    ctx.beginPath();
    ctx.arc(nucX, nucY, r, start, start + 1.55);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCytokineClouds(ctx, clouds, time) {
  if (!clouds || clouds.length === 0) return;
  for (const c of clouds) {
    const alpha = Math.max(0, Math.min(1, c.life / c.maxLife));
    ctx.save();
    ctx.translate(c.x, c.y);

    const g = ctx.createRadialGradient(0, 0, c.radius * 0.1, 0, 0, c.radius);
    g.addColorStop(0, `rgba(120, 255, 220, ${(alpha * 0.22).toFixed(3)})`);
    g.addColorStop(0.7, `rgba(120, 240, 255, ${(alpha * 0.12).toFixed(3)})`);
    g.addColorStop(1, "rgba(120, 240, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(185, 255, 240, ${(alpha * 0.85).toFixed(3)})`;
    for (const s of c.spores) {
      const a = s.angle + time * s.speed * 0.45;
      const dist = c.radius * (s.dist + (1 - alpha) * 0.55);
      const sx = Math.cos(a) * dist + Math.sin(time * 3 + s.phase) * 3;
      const sy = Math.sin(a) * dist + Math.cos(time * 3 + s.phase) * 3;
      ctx.beginPath();
      ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPlayerCell(ctx, state, config) {
  const { player, time } = state;
  const { player: pCfg, food: fCfg, theme } = config;
  const u = player.upgrades || {};
  const pts = getMembranePoints(player, pCfg);
  const speed = player.speedRatio;
  const glowX = player.internalOffsetX ?? 0;
  const glowY = player.internalOffsetY ?? 0;

  const grabRange = fCfg.grabRange + (u.pseudopod_reach || 0) * 14;
  const ciliaCount = pCfg.ciliaCount + (u.dense_cilia || 0) * 14;
  const wallLevel = u.double_wall || 0;
  const spikeLevel = u.spiked_ectoplasm || 0;
  const biolumLevel = u.biolum_core || 0;
  const chromLevel = u.chromatic_shift || 0;
  const mitoLevel = u.mito_bloom || 0;
  const erLevel = u.er_ribbons || 0;
  const chemoLevel = u.chemo_sense || 0;

  if (biolumLevel > 0) {
    ctx.save();
    const bR = player.radius * (1.4 + biolumLevel * 0.35);
    const bGrad = ctx.createRadialGradient(player.x, player.y, player.radius * 0.4, player.x, player.y, bR);
    bGrad.addColorStop(0, `rgba(140, 248, 255, ${0.12 + biolumLevel * 0.05})`);
    bGrad.addColorStop(1, "rgba(140, 248, 255, 0)");
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.arc(player.x, player.y, bR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (player.immuneBoostTimer > 0) {
    const pulse = 1 + Math.sin(time * 18) * 0.08;
    ctx.save();
    ctx.strokeStyle = theme.immuneBoostGlow;
    ctx.globalAlpha = Math.min(0.75, player.immuneBoostTimer);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius * 1.24 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Front-facing ±90° deliberate phagocytosis arc
  const activeCount = player.digesting.length + player.engulfing.length;
  if (activeCount < player.maxStomachs) {
    ctx.save();
    ctx.strokeStyle = theme.cellCiliaStroke;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.arc(
      player.x,
      player.y,
      player.radius + grabRange,
      player.heading - Math.PI * 0.48,
      player.heading + Math.PI * 0.48
    );
    ctx.stroke();
    ctx.restore();
  }

  drawTrailingFlagella(ctx, player.flagella, theme.cellCiliaStroke);

  const backX = -Math.cos(player.heading);
  const backY = -Math.sin(player.heading);
  const beatSpeed = 5 + speed * 14;
  const ciliaBaseLen = 5.5 + (u.dense_cilia || 0) * 1.6;
  ctx.strokeStyle = theme.cellCiliaStroke;
  ctx.lineWidth = 1;
  ctx.lineCap = "round";
  ctx.beginPath();

  const ciliaStep = pts.length / ciliaCount;
  for (let i = 0; i < ciliaCount; i++) {
    const idx = Math.floor(i * ciliaStep) % pts.length;
    const pt = pts[idx];
    const dx = pt.x - player.x;
    const dy = pt.y - player.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const tx = -ny;
    const ty = nx;
    const sweepSign = tx * backX + ty * backY >= 0 ? 1 : -1;
    const wave = Math.sin(time * beatSpeed - i * 0.55);
    const ciliaLen = ciliaBaseLen + wave * (1.4 + speed * 1.6);

    ctx.moveTo(pt.x, pt.y);
    ctx.quadraticCurveTo(
      pt.x + nx * (ciliaLen * 0.55) + tx * sweepSign * 2.1,
      pt.y + ny * (ciliaLen * 0.55) + ty * sweepSign * 2.1,
      pt.x + nx * ciliaLen + tx * sweepSign * 4.2 + backX * (speed * 2.2),
      pt.y + ny * ciliaLen + ty * sweepSign * 4.2 + backY * (speed * 2.2)
    );
  }
  ctx.stroke();

  if (spikeLevel > 0) {
    const spikeCount = 10 + spikeLevel * 6;
    const spikeLen = 5.5 + spikeLevel * 2.5;
    ctx.save();
    ctx.fillStyle = "rgba(210, 248, 255, 0.28)";
    ctx.strokeStyle = "rgba(235, 252, 255, 0.55)";
    ctx.lineWidth = 0.85;
    const step = pts.length / spikeCount;
    for (let i = 0; i < spikeCount; i++) {
      const idx = Math.floor(i * step) % pts.length;
      const pt = pts[idx];
      const dx = pt.x - player.x;
      const dy = pt.y - player.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;
      const tx = -ny * 2.6;
      const ty = nx * 2.6;
      ctx.beginPath();
      ctx.moveTo(pt.x + tx, pt.y + ty);
      ctx.lineTo(pt.x + nx * spikeLen, pt.y + ny * spikeLen);
      ctx.lineTo(pt.x - tx, pt.y - ty);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const e of player.engulfing) {
    const ex = player.x + (e.rx ?? Math.cos(e.angle) * e.dist * player.radius);
    const ey = player.y + (e.ry ?? Math.sin(e.angle) * e.dist * player.radius);

    if (e.kind === "enemy") {
      const pal = theme.enemyPalettes[(e.paletteIndex ?? 0) % theme.enemyPalettes.length];
      drawEnemyShape(ctx, e.shapeType || "cocci", ex, ey, Math.max(2, e.radius * 0.9), e.angle, time, e.phase, pal, null, false, 0);
    } else if (e.kind === "dna_chunk") {
      drawDnaHelixIcon(ctx, ex, ey, 0.9, e.phase + time * 2, 0.95);
    } else {
      drawSingleFood(ctx, ex, ey, e.radius, e.phase, 3.2, time, theme, state.camera.zoom, 0);
    }

    if (e.progress > 0.62) {
      const vacT = Math.min(1, (e.progress - 0.62) / 0.35);
      ctx.save();
      ctx.globalAlpha = vacT * 0.85;
      ctx.strokeStyle = theme.digestVacuoleRing;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ex, ey, e.radius + 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  traceSmoothClosedLoop(ctx, pts);
  const grad = ctx.createRadialGradient(
    player.x - player.radius * 0.15 + glowX * 0.5,
    player.y - player.radius * 0.15 + glowY * 0.5,
    player.radius * 0.1,
    player.x,
    player.y,
    player.radius * 1.4
  );
  if (chromLevel > 0) {
    grad.addColorStop(0, "rgba(155, 225, 255, 0.30)");
    grad.addColorStop(0.55, "rgba(135, 115, 235, 0.18)");
    grad.addColorStop(1, theme.cellEdgeFill);
  } else {
    grad.addColorStop(0, theme.cellCoreGlow);
    grad.addColorStop(1, theme.cellEdgeFill);
  }
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle =
    player.hitFlash > 0.1
      ? "rgba(255, 160, 140, 0.95)"
      : chromLevel > 0
      ? "rgba(205, 225, 255, 0.92)"
      : theme.cellMembraneStroke;
  ctx.lineWidth = 1.25 + wallLevel * 0.35;
  ctx.stroke();

  const innerPts = getInsetPoints(pts, 2.3 + wallLevel * 0.9);
  traceSmoothClosedLoop(ctx, innerPts);
  ctx.save();
  ctx.globalAlpha = Math.min(0.92, 0.55 + wallLevel * 0.1);
  ctx.strokeStyle = theme.cellMembraneStroke;
  ctx.lineWidth = 0.9 + wallLevel * 0.25;
  ctx.stroke();
  ctx.restore();

  // Seamless glowing membrane chemo-sense painted directly along pts vertices
  if (chemoLevel > 0 && state.accelerators && state.accelerators.length > 0) {
    let nearest = null;
    let bestD = Infinity;
    for (const a of state.accelerators) {
      const d = Math.hypot(a.x - player.x, a.y - player.y);
      if (d < bestD) {
        bestD = d;
        nearest = a;
      }
    }
    if (nearest) {
      const dirAngle = Math.atan2(nearest.y - player.y, nearest.x - player.x);
      const maxSenseDist = 950 + chemoLevel * 200;
      const proximity = Math.max(0, Math.min(1, 1 - bestD / maxSenseDist));

      if (proximity > 0.04) {
        const pulse = 0.88 + Math.sin(time * (3.5 + proximity * 4.5)) * 0.12;
        const glowStrength = proximity * pulse;
        const span = 0.65 + proximity * 0.35;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.shadowColor = "rgba(120, 255, 220, 0.9)";
        ctx.shadowBlur = 8 + glowStrength * 16;

        for (let i = 0; i < pts.length; i++) {
          const p0 = pts[i];
          const p1 = pts[(i + 1) % pts.length];
          const midAng = Math.atan2(
            (p0.y + p1.y) * 0.5 - player.y,
            (p0.x + p1.x) * 0.5 - player.x
          );
          const diff = Math.abs(wrapAngle(midAng - dirAngle));
          if (diff >= span) continue;

          const weight = Math.pow(Math.cos((diff / span) * (Math.PI * 0.5)), 1.6);
          const alpha = glowStrength * weight * 0.88;
          if (alpha < 0.02) continue;

          ctx.strokeStyle = `rgba(155, 255, 230, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.4 + weight * (2.2 + glowStrength * 2.8);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  ctx.strokeStyle = theme.vacuoleStroke;
  ctx.lineWidth = 1;
  for (const v of player.vacuoles) {
    if (v.unlockAt > player.growthProgress && state.microscope.magIndex === config.microscope.startMagIndex) continue;
    const angle = v.angle + time * 0.08;
    const dist = v.dist * player.radius;
    ctx.beginPath();
    ctx.arc(
      player.x + Math.cos(angle) * dist + (v.ox ?? 0),
      player.y + Math.sin(angle) * dist + (v.oy ?? 0),
      v.radius,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }

  drawMitochondria(ctx, player, time, theme, mitoLevel);

  for (let idx = 0; idx < player.digesting.length; idx++) {
    const d = player.digesting[idx];
    const dx = player.x + (d.rx ?? Math.cos(d.angle) * d.dist * player.radius);
    const dy = player.y + (d.ry ?? Math.sin(d.angle) * d.dist * player.radius);
    const alpha = Math.max(0.18, 1 - d.progress * 0.82);

    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.strokeStyle = theme.digestVacuoleRing;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(dx, dy, d.radius + 3.2, 0, Math.PI * 2);
    ctx.stroke();

    if (d.kind === "enemy") {
      const pal = theme.enemyPalettes[d.paletteIndex % theme.enemyPalettes.length];
      drawEnemyShape(ctx, d.shapeType || "cocci", dx, dy, Math.max(1.8, d.radius * 0.86), d.driftSeed + time * 0.6, time, d.phase, pal, null, false, 0);
    } else if (d.kind === "dna_chunk") {
      drawDnaHelixIcon(ctx, dx, dy, Math.max(0.4, 0.88 * (1 - d.progress * 0.5)), d.driftSeed + time * 1.4, alpha);
    } else {
      ctx.fillStyle = theme.digestHues[idx % theme.digestHues.length];
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(1.2, d.radius * 0.72), 0, Math.PI * 2);
      ctx.fill();
    }

    if (d.enzymes) {
      const cloudR = d.radius + 3.8;
      ctx.fillStyle = theme.enzymeColor || "rgba(180, 255, 230, 0.95)";
      for (const ez of d.enzymes) {
        const ex = dx + ez.ox * cloudR;
        const ey = dy + ez.oy * cloudR;
        ctx.globalAlpha = alpha * (ez.alpha ?? 0.85);
        ctx.beginPath();
        ctx.arc(ex, ey, ez.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  ctx.fillStyle = theme.granuleColor;
  for (const g of player.granules) {
    const angle = g.angle + Math.sin(time * g.speed + g.phase) * 0.12;
    const dist = g.dist * player.radius;
    ctx.globalAlpha = g.alpha;
    ctx.beginPath();
    ctx.arc(
      player.x + Math.cos(angle) * dist + (g.ox ?? 0),
      player.y + Math.sin(angle) * dist + (g.oy ?? 0),
      g.radius,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const nucOffX = player.nucleus ? player.nucleus.ox : 0;
  const nucOffY = player.nucleus ? player.nucleus.oy : 0;
  const nucX = player.x + Math.cos(player.heading) * (player.radius * 0.14) + nucOffX;
  const nucY = player.y + Math.sin(player.heading) * (player.radius * 0.14) + nucOffY;
  const nucR = player.radius * (0.28 + biolumLevel * 0.03);

  drawInternalRibbons(ctx, player, nucX, nucY, nucR, time, theme, erLevel);

  const nucGrad = ctx.createRadialGradient(nucX, nucY, nucR * 0.1, nucX, nucY, nucR * 1.45);
  nucGrad.addColorStop(0, theme.nucleusCore);
  nucGrad.addColorStop(0.55, theme.nucleusGlow);
  nucGrad.addColorStop(1, "rgba(180, 245, 235, 0)");
  ctx.fillStyle = nucGrad;
  ctx.beginPath();
  ctx.arc(nucX, nucY, nucR * 1.45, 0, Math.PI * 2);
  ctx.fill();
}

function drawHUD(ctx, viewW, viewH, state) {
  const { player, microscope: scope, dna, boss, camera } = state;

  ctx.save();
  ctx.font = "500 12px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "rgba(215, 238, 255, 0.78)";

  const barX = 16;
  const barY = 34;
  const barW = 110;
  const barH = 5;
  ctx.fillText(`Diameter: ${Math.round(player.radius * 2)} px`, barX, barY - 6);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(barX, barY, barW, barH);
  ctx.fillStyle = "rgba(125, 230, 240, 0.85)";
  ctx.fillRect(barX, barY, barW * player.growthProgress, barH);

  if (dna && dna.goal > 0) {
    const dy = barY + 22;
    const ratio = Math.min(1, dna.collected / dna.goal);
    ctx.fillStyle = "rgba(175, 250, 230, 0.88)";
    ctx.fillText(
      `${dna.type}: ${dna.collected.toLocaleString()} / ${dna.goal.toLocaleString()} bp`,
      barX,
      dy
    );
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(barX, dy + 4, barW, barH);
    ctx.fillStyle = boss ? "rgba(255, 110, 145, 0.92)" : "rgba(110, 245, 205, 0.9)";
    ctx.fillRect(barX, dy + 4, barW * ratio, barH);
  }

  if (boss) {
    const sx = viewW / 2 + (boss.x - camera.x) * camera.zoom;
    const sy = viewH / 2 + (boss.y - camera.y) * camera.zoom;
    if (sx < 24 || sx > viewW - 24 || sy < 24 || sy > viewH - 24) {
      const ang = Math.atan2(sy - viewH / 2, sx - viewW / 2);
      const r = Math.min(viewW, viewH) * 0.42;
      const ix = viewW / 2 + Math.cos(ang) * r;
      const iy = viewH / 2 + Math.sin(ang) * r;
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(ang);
      ctx.fillStyle = "rgba(255, 105, 140, 0.92)";
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  const activeCount = player.digesting.length + player.engulfing.length;
  const pipY = viewH - 22;
  ctx.fillStyle = "rgba(215, 238, 255, 0.72)";
  ctx.fillText(`Stomachs ${activeCount}/${player.maxStomachs}`, 16, pipY - 12);
  for (let i = 0; i < player.maxStomachs; i++) {
    ctx.beginPath();
    ctx.arc(22 + i * 16, pipY, 4.5, 0, Math.PI * 2);
    if (i < activeCount) {
      ctx.fillStyle = "rgba(245, 210, 130, 0.9)";
      ctx.fill();
    } else {
      ctx.strokeStyle = "rgba(215, 238, 255, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  const magText = `x${scope.magnification}`;
  ctx.textAlign = "right";
  ctx.font = scope.transitionPulse > 0.1
    ? "600 18px system-ui, -apple-system, sans-serif"
    : "600 15px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = scope.transitionPulse > 0.1
    ? "rgba(140, 245, 255, 0.95)"
    : "rgba(215, 238, 255, 0.78)";
  ctx.fillText(magText, viewW - 18, viewH - 18);

  ctx.restore();
}

export function renderFrame(ctx, viewW, viewH, state, config) {
  const { camera, layers, foods, accelerators, dnaDrops, enemies, boss, time } = state;
  const { world, theme } = config;

  const bgGrad = ctx.createRadialGradient(
    viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.05,
    viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.72
  );
  bgGrad.addColorStop(0, theme.backgroundInner);
  bgGrad.addColorStop(1, theme.backgroundOuter);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  for (const layer of layers) {
    if (layer.depth <= 1) drawParallaxLayer(ctx, layer, camera, viewW, viewH);
  }

  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  ctx.strokeStyle = "rgba(165, 215, 250, 0.06)";
  ctx.lineWidth = 1.5 / Math.max(0.2, camera.zoom);
  for (let r = 300; r <= world.radius; r += 300) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = theme.dishRimGlow;
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(0, 0, world.radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = theme.dishRimStroke;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, world.radius, 0, Math.PI * 2);
  ctx.stroke();

  for (const f of foods) {
    drawSingleFood(ctx, f.x, f.y, f.radius, f.phase, f.wobbleSpeed, time, theme, camera.zoom, f.underCellAlpha ?? 0);
  }
  if (accelerators) {
    for (const a of accelerators) {
      drawAccelerator(ctx, a, time, theme, camera.zoom);
    }
  }
  if (dnaDrops) {
    for (const d of dnaDrops) {
      drawDnaDrop(ctx, d, time);
    }
  }
  for (const e of enemies) {
    drawEnemyCell(ctx, e, time, theme);
  }
  if (boss) {
    drawBoss(ctx, boss, time);
  }
  drawCytokineClouds(ctx, state.cytokineClouds, time);
  drawPlayerCell(ctx, state, config);

  ctx.restore();

  for (const layer of layers) {
    if (layer.depth > 1) drawParallaxLayer(ctx, layer, camera, viewW, viewH);
  }

  const outerR = Math.hypot(viewW, viewH) * 0.56;
  const vigGrad = ctx.createRadialGradient(
    viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.36,
    viewW / 2, viewH / 2, outerR
  );
  vigGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
  vigGrad.addColorStop(1, theme.eyepieceVignette);
  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  drawHUD(ctx, viewW, viewH, state);
}
