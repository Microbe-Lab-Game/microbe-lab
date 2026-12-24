/**
 * renderer.js
 * WHAT: Read-only Canvas 2D renderer for Microbe Lab (Slice 2).
 * HOW:  Draws the deep indigo-black dark-field pond-water microscope view,
 *       calibrated zoom grid, soft bokeh depth-of-field parallax debris,
 *       undulating background Spirostomum strands, zoom-compensated food
 *       microbes, Petri dish rim, spiky crimson-amber macro-predators with
 *       chase auras, continuous double-walled player cell with mottled
 *       cytoplasm, varied tapering flagella, organelles, hit flash, eyepiece
 *       vignette, and a minimal dark-field microscope HUD.
 * WHY:  Keeping drawing completely separate from `simulation.js` lets us swap
 *       visual themes or add HUD elements without touching physics.
 */

let cytoplasmPattern = null;

function getCytoplasmPattern(ctx) {
  if (cytoplasmPattern) return cytoplasmPattern;

  const tile = document.createElement("canvas");
  tile.width = 96;
  tile.height = 96;
  const tctx = tile.getContext("2d");

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 140; i++) {
    const x = rand() * tile.width;
    const y = rand() * tile.height;
    const r = 0.7 + rand() * 2.1;
    const alpha = 0.03 + rand() * 0.07;
    tctx.fillStyle = rand() > 0.35
      ? `rgba(170, 230, 245, ${alpha})`
      : `rgba(110, 200, 175, ${alpha * 0.9})`;
    tctx.beginPath();
    tctx.arc(x, y, r, 0, Math.PI * 2);
    tctx.fill();
  }

  cytoplasmPattern = ctx.createPattern(tile, "repeat");
  return cytoplasmPattern;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function getBaseMembranePoint(player, pCfg, theta) {
  const physCount = pCfg.membranePoints;
  const offsets = player.membraneOffsets;

  const norm = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const fIdx = (norm / (Math.PI * 2)) * physCount;
  const i0 = Math.floor(fIdx) % physCount;
  const i1 = (i0 + 1) % physCount;
  const frac = fIdx - Math.floor(fIdx);
  const baseOffset = offsets[i0] + (offsets[i1] - offsets[i0]) * frac;

  const r = player.radius * (1 + baseOffset);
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
  const drawCount = 64;
  const pts = [];

  for (let i = 0; i < drawCount; i++) {
    const theta = (i / drawCount) * Math.PI * 2;
    const base = getBaseMembranePoint(player, pCfg, theta);

    let dxTotal = 0;
    let dyTotal = 0;

    for (const e of player.engulfing) {
      const p = Math.min(1, Math.max(0, e.progress));
      if (p >= 0.92) continue;

      const ad = wrapAngle(theta - e.angle);
      const lobeWidth = 0.65;
      if (Math.abs(ad) >= lobeWidth) continue;

      const u = ad / lobeWidth;
      const bell = Math.cos(u * (Math.PI / 2));
      const smoothBell = bell * bell;

      const env = Math.sin((p / 0.92) * Math.PI);
      const smoothEnv = env * env;

      const foodDist = e.dist * player.radius;
      const ext = Math.max(0, foodDist + e.radius * 0.7 - player.radius);
      const reach = Math.min(e.radius * 2.1, ext * 0.85 + e.radius * 0.55) * smoothEnv;

      const dipBell = Math.cos(Math.min(1, Math.abs(u) / 0.48) * (Math.PI / 2));
      const dip = p < 0.65 ? dipBell * dipBell * (e.radius * 0.45) * smoothEnv : 0;

      const push = (reach - dip) * smoothBell;
      dxTotal += Math.cos(theta) * push;
      dyTotal += Math.sin(theta) * push;
    }

    pts.push({
      x: base.x + dxTotal,
      y: base.y + dyTotal,
    });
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

function drawMicroscopeScaleGrid(ctx, worldRadius, camera) {
  const ringStep = 240;
  ctx.save();
  ctx.strokeStyle = "rgba(150, 200, 240, 0.045)";
  ctx.lineWidth = Math.max(1, 1.05 / camera.zoom);

  for (let r = ringStep; r < worldRadius; r += ringStep) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(150, 200, 240, 0.032)";
  ctx.beginPath();
  ctx.moveTo(-worldRadius, 0);
  ctx.lineTo(worldRadius, 0);
  ctx.moveTo(0, -worldRadius);
  ctx.lineTo(0, worldRadius);
  ctx.stroke();

  ctx.restore();
}

function drawAmbientStrands(ctx, time, camera, viewW, viewH) {
  const strands = [
    { x: -320, y: -180, len: 135, angle: 0.4, speed: 0.65, phase: 0.2 },
    { x: 410, y: 260, len: 160, angle: 2.3, speed: 0.52, phase: 1.9 },
    { x: -190, y: 420, len: 115, angle: -0.9, speed: 0.78, phase: 3.7 },
  ];

  const halfW = viewW / 2;
  const halfH = viewH / 2;
  const zoom = camera.zoom;

  ctx.save();
  ctx.strokeStyle = "rgba(115, 165, 205, 0.10)";
  ctx.lineCap = "round";

  for (const s of strands) {
    const cx = halfW + (s.x - camera.x * 0.42) * zoom;
    const cy = halfH + (s.y - camera.y * 0.42) * zoom;
    if (cx < -220 || cx > viewW + 220 || cy < -220 || cy > viewH + 220) continue;

    ctx.lineWidth = Math.max(2, 5.5 * zoom);
    ctx.beginPath();
    const segs = 10;
    const dx = Math.cos(s.angle);
    const dy = Math.sin(s.angle);
    const px = -dy;
    const py = dx;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs - 0.5;
      const sway = Math.sin(t * 5.2 + time * s.speed + s.phase) * 14 * zoom;
      const x = cx + dx * (t * s.len * zoom) + px * sway;
      const y = cy + dy * (t * s.len * zoom) + py * sway;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawParallaxLayer(ctx, layer, camera, viewW, viewH) {
  const halfW = viewW / 2;
  const halfH = viewH / 2;
  const zoom = camera.zoom;
  const isBlurred = layer.depth < 1 || layer.depth > 1;

  for (const pt of layer.particles) {
    const screenX = halfW + (pt.x - camera.x * layer.depth) * zoom;
    const screenY = halfH + (pt.y - camera.y * layer.depth) * zoom;
    const r = Math.max(0.8, pt.radius * zoom);

    if (screenX < -30 || screenX > viewW + 30 || screenY < -30 || screenY > viewH + 30) {
      continue;
    }

    ctx.globalAlpha = pt.alpha;
    if (isBlurred && r > 2.2) {
      const grad = ctx.createRadialGradient(screenX, screenY, r * 0.1, screenX, screenY, r * 1.45);
      grad.addColorStop(0, layer.color);
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(screenX, screenY, r * 1.45, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.arc(screenX, screenY, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
}

function drawSingleFood(ctx, x, y, radius, phase, wobbleSpeed, time, theme, zoom = 1) {
  const pulse = 1 + Math.sin(time * wobbleSpeed + phase) * 0.08;
  const minWorldRadius = 3.2 / Math.max(0.45, zoom);
  const r = Math.max(minWorldRadius, radius * pulse);

  const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 2.2);
  grad.addColorStop(0, theme.foodGlow);
  grad.addColorStop(1, "rgba(228, 165, 72, 0)");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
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
}

function drawFoodMicrobes(ctx, foods, time, theme, zoom) {
  for (const f of foods) {
    drawSingleFood(ctx, f.x, f.y, f.radius, f.phase, f.wobbleSpeed, time, theme, zoom);
  }
}

// Slice 2: Draw spiky crimson-amber macro-predators with pulsing chase aura
function drawPredators(ctx, predators, time, theme) {
  if (!predators || predators.length === 0) return;

  for (const pred of predators) {
    const isChasing = pred.state === "chase";
    const pulseSpeed = isChasing ? 7.5 : 2.6;
    const pulse = 1 + Math.sin(time * pulseSpeed + pred.phase) * 0.04;

    // Subtle pulsing threat aura when locked on and chasing the player
    if (isChasing) {
      const auraR = pred.radius * (1.55 + Math.sin(time * 9 + pred.phase) * 0.1);
      const aura = ctx.createRadialGradient(
        pred.x,
        pred.y,
        pred.radius * 0.6,
        pred.x,
        pred.y,
        auraR
      );
      aura.addColorStop(0, "rgba(255, 75, 55, 0.22)");
      aura.addColorStop(1, "rgba(255, 45, 35, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(pred.x, pred.y, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spiky jagged dark-field membrane silhouette
    const pts = [];
    const totalVerts = pred.spikeCount * 2;
    for (let i = 0; i < totalVerts; i++) {
      const theta = pred.heading + (i / totalVerts) * Math.PI * 2;
      const isSpike = i % 2 === 0;
      const spikeWobble = Math.sin(time * 3.8 + i * 1.3 + pred.phase) * 0.04;
      const r =
        pred.radius *
        pulse *
        (isSpike ? 1.14 + spikeWobble : 0.88 - spikeWobble * 0.5);
      pts.push({
        x: pred.x + Math.cos(theta) * r,
        y: pred.y + Math.sin(theta) * r,
      });
    }

    traceSmoothClosedLoop(ctx, pts);
    const fillGrad = ctx.createRadialGradient(
      pred.x,
      pred.y,
      pred.radius * 0.12,
      pred.x,
      pred.y,
      pred.radius * 1.25
    );
    fillGrad.addColorStop(0, theme.predatorCoreGlow);
    fillGrad.addColorStop(1, theme.predatorEdgeFill);
    ctx.fillStyle = fillGrad;
    ctx.fill();

    ctx.strokeStyle = theme.predatorMembraneStroke;
    ctx.lineWidth = isChasing ? 1.8 : 1.35;
    ctx.stroke();

    // Glowing amber-red eye-spot nucleus shifted forward along heading
    const nucX = pred.x + Math.cos(pred.heading) * (pred.radius * 0.24);
    const nucY = pred.y + Math.sin(pred.heading) * (pred.radius * 0.24);
    const nucR = pred.radius * 0.24;

    const nucGrad = ctx.createRadialGradient(nucX, nucY, nucR * 0.1, nucX, nucY, nucR * 1.5);
    nucGrad.addColorStop(0, theme.predatorNucleusCore);
    nucGrad.addColorStop(0.5, theme.predatorNucleusGlow);
    nucGrad.addColorStop(1, "rgba(255, 85, 55, 0)");

    ctx.fillStyle = nucGrad;
    ctx.beginPath();
    ctx.arc(nucX, nucY, nucR * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrailingFlagella(ctx, player, theme) {
  const lengthScales = [1.0, 0.74, 1.18, 0.86, 0.65];
  const baseWidths = [1.55, 1.15, 1.70, 1.05, 0.92];
  const alphas = [0.46, 0.34, 0.50, 0.32, 0.28];

  ctx.save();
  ctx.strokeStyle = theme.cellCiliaStroke;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let f = 0; f < player.flagella.length; f++) {
    const nodes = player.flagella[f].nodes;
    if (nodes.length < 3) continue;

    const lenScale = lengthScales[f % lengthScales.length];
    const startW = baseWidths[f % baseWidths.length];
    const alpha = alphas[f % alphas.length];
    const activeNodes = Math.max(4, Math.round(nodes.length * Math.min(1, lenScale)));

    ctx.globalAlpha = alpha;

    for (let i = 0; i < activeNodes - 1; i++) {
      const t = i / (activeNodes - 1);
      ctx.lineWidth = Math.max(0.45, startW * (1 - t * 0.72));

      const p0 = nodes[i];
      const p1 = nodes[i + 1];
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawMitochondria(ctx, player, time, theme) {
  if (!player.mitochondria) return;

  ctx.save();
  ctx.strokeStyle = theme.vacuoleStroke;
  ctx.fillStyle = "rgba(155, 225, 240, 0.14)";
  ctx.lineWidth = 1;

  for (const m of player.mitochondria) {
    if (player.growthProgress < m.unlockAt) continue;

    const fade = Math.min(1, (player.growthProgress - m.unlockAt) / 0.15);
    const angle = m.angle + Math.sin(time * 0.25 + m.phase) * 0.08;
    const dist = m.dist * player.radius;
    const mx = player.x + Math.cos(angle) * dist;
    const my = player.y + Math.sin(angle) * dist;
    const rot = m.rot + time * 0.1;

    ctx.save();
    ctx.globalAlpha = fade * 0.74;
    ctx.translate(mx, my);
    ctx.rotate(rot);

    ctx.beginPath();
    ctx.ellipse(0, 0, m.length * 0.5, m.width * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = fade * 0.48;
    ctx.beginPath();
    ctx.moveTo(-m.length * 0.28, 0);
    ctx.quadraticCurveTo(-m.length * 0.1, -m.width * 0.28, 0, 0);
    ctx.quadraticCurveTo(m.length * 0.1, m.width * 0.28, m.length * 0.28, 0);
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

function drawInternalRibbons(ctx, player, nucX, nucY, nucR, time, theme) {
  if (player.growthProgress < 0.2) return;
  const fade = Math.min(1, (player.growthProgress - 0.2) / 0.3);

  ctx.save();
  ctx.globalAlpha = fade * 0.34;
  ctx.strokeStyle = theme.cellMembraneStroke;
  ctx.lineWidth = 1;
  ctx.lineCap = "round";

  const arcs = Math.min(3, 1 + Math.floor(player.growthProgress * 2.5));
  for (let i = 0; i < arcs; i++) {
    const r = nucR * (1.55 + i * 0.35);
    const start = player.heading + i * 1.9 + Math.sin(time * 0.5 + i) * 0.12;
    ctx.beginPath();
    ctx.arc(nucX, nucY, r, start, start + 1.65);
    ctx.stroke();
  }

  ctx.restore();
}

function drawPlayerCell(ctx, state, config) {
  const { player, time, camera } = state;
  const { player: pCfg, food: fCfg, theme } = config;
  const pts = getMembranePoints(player, pCfg);
  const speed = player.speedRatio;
  const hitFlash = player.hitFlash || 0;

  const activeCount = player.digesting.length + player.engulfing.length;
  if (activeCount < player.maxStomachs) {
    ctx.save();
    ctx.strokeStyle = theme.cellCiliaStroke;
    ctx.globalAlpha = 0.20;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + fCfg.grabRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawTrailingFlagella(ctx, player, theme);

  const backX = -Math.cos(player.heading);
  const backY = -Math.sin(player.heading);
  const beatSpeed = 5 + speed * 14;

  ctx.strokeStyle = theme.cellCiliaStroke;
  ctx.lineWidth = 1;
  ctx.lineCap = "round";
  ctx.beginPath();

  const ciliaStep = pts.length / pCfg.ciliaCount;
  for (let i = 0; i < pCfg.ciliaCount; i++) {
    const idx = Math.floor(i * ciliaStep) % pts.length;
    const pt = pts[idx];
    const dx = pt.x - player.x;
    const dy = pt.y - player.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;

    const tx = -ny;
    const ty = nx;
    const sideDot = tx * backX + ty * backY;
    const sweepSign = sideDot >= 0 ? 1 : -1;

    const wave = Math.sin(time * beatSpeed - i * 0.55);
    const strokeSweep = sweepSign * (0.35 + speed * 0.75) * (0.65 + wave * 0.45);
    const ciliaLen = 5.5 + wave * (1.4 + speed * 1.6);

    const midX = pt.x + nx * (ciliaLen * 0.55) + tx * (strokeSweep * 2.1);
    const midY = pt.y + ny * (ciliaLen * 0.55) + ty * (strokeSweep * 2.1);
    const tipX = pt.x + nx * ciliaLen + tx * (strokeSweep * 4.2) + backX * (speed * 2.2);
    const tipY = pt.y + ny * ciliaLen + ty * (strokeSweep * 4.2) + backY * (speed * 2.2);

    ctx.moveTo(pt.x, pt.y);
    ctx.quadraticCurveTo(midX, midY, tipX, tipY);
  }
  ctx.stroke();

  for (const e of player.engulfing) {
    const dist = e.dist * player.radius;
    const ex = player.x + Math.cos(e.angle) * dist;
    const ey = player.y + Math.sin(e.angle) * dist;

    drawSingleFood(ctx, ex, ey, e.radius, e.phase, 3.2, time, theme, camera.zoom);

    if (e.progress > 0.5) {
      const vacT = Math.min(1, (e.progress - 0.5) / 0.45);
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
    player.x - player.radius * 0.15,
    player.y - player.radius * 0.15,
    player.radius * 0.1,
    player.x,
    player.y,
    player.radius * 1.35
  );
  grad.addColorStop(0, hitFlash > 0.1 ? `rgba(255, 110, 95, ${0.28 + hitFlash * 0.35})` : theme.cellCoreGlow);
  grad.addColorStop(1, theme.cellEdgeFill);
  ctx.fillStyle = grad;
  ctx.fill();

  const pattern = getCytoplasmPattern(ctx);
  if (pattern) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = pattern;
    ctx.fillRect(
      player.x - player.radius * 1.8,
      player.y - player.radius * 1.8,
      player.radius * 3.6,
      player.radius * 3.6
    );
    ctx.restore();
  }

  traceSmoothClosedLoop(ctx, pts);
  ctx.strokeStyle = hitFlash > 0.15 ? "rgba(255, 165, 145, 0.96)" : theme.cellMembraneStroke;
  ctx.lineWidth = hitFlash > 0.15 ? 2.1 : 1.35;
  ctx.stroke();

  const innerPts = getInsetPoints(pts, 2.3);
  traceSmoothClosedLoop(ctx, innerPts);
  ctx.save();
  ctx.globalAlpha = 0.48;
  ctx.strokeStyle = theme.cellMembraneStroke;
  ctx.lineWidth = 0.85;
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = theme.vacuoleStroke;
  ctx.lineWidth = 1;
  for (const v of player.vacuoles) {
    if (player.growthProgress < (v.unlockAt || 0)) continue;
    const angle = v.angle + time * 0.08;
    const dist = v.dist * player.radius;
    const vx = player.x + Math.cos(angle) * dist;
    const vy = player.y + Math.sin(angle) * dist;
    const vr = v.radius + Math.sin(time * 1.4 + v.phase) * 0.6;

    ctx.beginPath();
    ctx.arc(vx, vy, vr, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawMitochondria(ctx, player, time, theme);

  const digestHues = theme.digestHues || [theme.foodCore];
  for (let i = 0; i < player.digesting.length; i++) {
    const d = player.digesting[i];
    const dist = d.dist * player.radius;
    const dx = player.x + Math.cos(d.angle) * dist;
    const dy = player.y + Math.sin(d.angle) * dist;
    const alpha = Math.max(0.18, 1 - d.progress * 0.82);
    const pulse = 1 + Math.sin(time * 4 + d.phase) * 0.06;
    const hueIndex = Math.floor(d.phase * 10) % digestHues.length;

    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.strokeStyle = theme.digestVacuoleRing;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(dx, dy, (d.radius + 3.2) * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = digestHues[hueIndex];
    ctx.beginPath();
    ctx.arc(dx, dy, Math.max(1, d.radius * 0.72), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  ctx.fillStyle = theme.granuleColor;
  for (const g of player.granules) {
    if (player.growthProgress < (g.unlockAt || 0)) continue;
    const angle = g.angle + Math.sin(time * g.speed + g.phase) * 0.12;
    const dist = g.dist * player.radius;
    const gx = player.x + Math.cos(angle) * dist;
    const gy = player.y + Math.sin(angle) * dist;

    ctx.globalAlpha = g.alpha;
    ctx.beginPath();
    ctx.arc(gx, gy, g.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const nucX = player.x + Math.cos(player.heading) * (player.radius * 0.14);
  const nucY = player.y + Math.sin(player.heading) * (player.radius * 0.14);
  const nucR = player.radius * 0.28;

  drawInternalRibbons(ctx, player, nucX, nucY, nucR, time, theme);

  const nucGrad = ctx.createRadialGradient(nucX, nucY, nucR * 0.1, nucX, nucY, nucR * 1.45);
  nucGrad.addColorStop(0, theme.nucleusCore);
  nucGrad.addColorStop(0.55, theme.nucleusGlow);
  nucGrad.addColorStop(1, "rgba(170, 238, 255, 0)");

  ctx.fillStyle = nucGrad;
  ctx.beginPath();
  ctx.arc(nucX, nucY, nucR * 1.45, 0, Math.PI * 2);
  ctx.fill();
}

function drawHUD(ctx, viewW, viewH, state) {
  const { player, camera } = state;
  const pad = Math.max(16, Math.min(26, viewW * 0.03));

  ctx.save();
  ctx.font = "500 11px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textBaseline = "middle";

  const diameterUm = Math.round(player.radius * 2);
  const barW = 104;
  const barH = 3.5;

  ctx.fillStyle = "rgba(210, 238, 255, 0.72)";
  ctx.fillText(`CELL  ${diameterUm} µm`, pad, pad + 6);

  const barY = pad + 18;
  ctx.fillStyle = "rgba(150, 200, 240, 0.18)";
  ctx.fillRect(pad, barY, barW, barH);

  ctx.fillStyle = "rgba(165, 235, 250, 0.78)";
  ctx.fillRect(pad, barY, barW * player.growthProgress, barH);

  const digestCount = player.digesting.length;
  const engulfCount = player.engulfing.length;
  const maxSlots = player.maxStomachs;
  const activeTotal = digestCount + engulfCount;

  const pipY = viewH - pad - 4;
  const pipR = 4.5;
  const pipGap = 14;

  ctx.fillStyle = "rgba(210, 238, 255, 0.58)";
  ctx.fillText(`VACUOLES ${activeTotal}/${maxSlots}`, pad, pipY - 15);

  for (let i = 0; i < maxSlots; i++) {
    const px = pad + pipR + i * pipGap;
    ctx.beginPath();
    ctx.arc(px, pipY, pipR, 0, Math.PI * 2);

    if (i < digestCount) {
      ctx.fillStyle = "rgba(245, 195, 95, 0.88)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 232, 175, 0.90)";
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (i < activeTotal) {
      ctx.fillStyle = "rgba(165, 235, 250, 0.55)";
      ctx.fill();
      ctx.strokeStyle = "rgba(215, 245, 255, 0.85)";
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(180, 225, 245, 0.38)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }

  const scaleUm = 100;
  const scalePx = scaleUm * camera.zoom;
  const sx = viewW - pad - scalePx;
  const sy = viewH - pad - 2;

  ctx.strokeStyle = "rgba(210, 238, 255, 0.55)";
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + scalePx, sy);
  ctx.moveTo(sx, sy - 4);
  ctx.lineTo(sx, sy + 2);
  ctx.moveTo(sx + scalePx, sy - 4);
  ctx.lineTo(sx + scalePx, sy + 2);
  ctx.stroke();

  ctx.fillStyle = "rgba(210, 238, 255, 0.58)";
  ctx.textAlign = "right";
  ctx.fillText(`${scaleUm} µm  ·  ${camera.zoom.toFixed(2)}×`, viewW - pad, sy - 12);

  ctx.restore();
}

export function renderFrame(ctx, viewW, viewH, state, config) {
  const { camera, layers, foods, predators, time } = state;
  const { world, theme } = config;

  // 1. Deep indigo-black dark-field microscope background
  const bgGrad = ctx.createRadialGradient(
    viewW / 2,
    viewH / 2,
    Math.min(viewW, viewH) * 0.05,
    viewW / 2,
    viewH / 2,
    Math.max(viewW, viewH) * 0.72
  );
  bgGrad.addColorStop(0, theme.backgroundInner);
  bgGrad.addColorStop(1, theme.backgroundOuter);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Deep background parallax layer + softly blurred Spirostomum strands
  for (const layer of layers) {
    if (layer.depth < 1) {
      drawParallaxLayer(ctx, layer, camera, viewW, viewH);
    }
  }
  drawAmbientStrands(ctx, time, camera, viewW, viewH);

  // 3. Focal-plane parallax layer (depth === 1)
  for (const layer of layers) {
    if (layer.depth === 1) {
      drawParallaxLayer(ctx, layer, camera, viewW, viewH);
    }
  }

  // 4. World-space camera transform for scale grid, Petri dish rim, food, predators & player
  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  drawMicroscopeScaleGrid(ctx, world.radius, camera);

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

  drawFoodMicrobes(ctx, foods, time, theme, camera.zoom);
  drawPredators(ctx, predators, time, theme);
  drawPlayerCell(ctx, state, config);

  ctx.restore();

  // 5. Foreground soft bokeh parallax layer (depth > 1)
  for (const layer of layers) {
    if (layer.depth > 1) {
      drawParallaxLayer(ctx, layer, camera, viewW, viewH);
    }
  }

  // 6. Circular microscope eyepiece vignette
  const outerR = Math.hypot(viewW, viewH) * 0.56;
  const vigGrad = ctx.createRadialGradient(
    viewW / 2,
    viewH / 2,
    Math.min(viewW, viewH) * 0.36,
    viewW / 2,
    viewH / 2,
    outerR
  );
  vigGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
  vigGrad.addColorStop(1, theme.eyepieceVignette);
  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  // 7. Subtle dark-field microscope HUD
  drawHUD(ctx, viewW, viewH, state);
}
