/**
 * renderer.js
 * WHAT: Read-only Canvas 2D renderer for Microbe Lab (Slice 1B+).
 * HOW:  Draws the dark-field microscope background, subtle calibrated zoom grid,
 *       3-layer parallax debris, zoom-compensated food microbes, Petri dish rim,
 *       and a continuous double-walled cell with smooth non-folding engulfment,
 *       progressive flagella, bean-shaped mitochondria, folded ER ribbons,
 *       and eyepiece vignette.
 * WHY:  Keeping drawing completely separate from `simulation.js` lets us swap
 *       visual themes or upgrade visuals without touching physics.
 */

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Compute the base soft-body membrane point at any angle `theta`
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

// Build the continuous double-walled membrane loop.
// Uses a strictly outward-monotonic polar bulge that relaxes smoothly to 0
// *before* the food crosses inside, so the wall never folds over itself or
// creates a flat geometric chord across the cell.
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
      // Finish the membrane deformation smoothly before the food settles inside
      if (p >= 0.92) continue;

      const ad = wrapAngle(theta - e.angle);
      const lobeWidth = 0.65;
      if (Math.abs(ad) >= lobeWidth) continue;

      const u = ad / lobeWidth; // -1..1
      const bell = Math.cos(u * (Math.PI / 2));
      const smoothBell = bell * bell; // C1-continuous, 0 slope at edges

      // Smooth rise-and-relax envelope across 0..0.92
      const env = Math.sin((p / 0.92) * Math.PI);
      const smoothEnv = env * env;

      const foodDist = e.dist * player.radius;
      // Only push outward while food is near or outside the membrane
      const ext = Math.max(0, foodDist + e.radius * 0.7 - player.radius);
      const reach = Math.min(e.radius * 2.1, ext * 0.85 + e.radius * 0.55) * smoothEnv;

      // Gentle rounded center dip to hint at the enveloping pocket without folding
      const dipBell = Math.cos(Math.min(1, Math.abs(u) / 0.48) * (Math.PI / 2));
      const dip = (p < 0.65 ? dipBell * dipBell * (e.radius * 0.45) * smoothEnv : 0);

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

// Compute the inner bacterial membrane wall by stepping inward along each
// vertex's local curve normal (keeps the double wall crisp & parallel).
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

// Subtle world-space dark-field microscope rings/grid so zoom-out is unmistakably clear
function drawMicroscopeScaleGrid(ctx, worldRadius, camera) {
  const ringStep = 240;
  ctx.save();
  ctx.strokeStyle = "rgba(170, 220, 210, 0.055)";
  ctx.lineWidth = Math.max(1, 1.1 / camera.zoom);

  for (let r = ringStep; r < worldRadius; r += ringStep) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Faint radial crosshair axes through dish center
  ctx.strokeStyle = "rgba(170, 220, 210, 0.04)";
  ctx.beginPath();
  ctx.moveTo(-worldRadius, 0);
  ctx.lineTo(worldRadius, 0);
  ctx.moveTo(0, -worldRadius);
  ctx.lineTo(0, worldRadius);
  ctx.stroke();

  ctx.restore();
}

function drawParallaxLayer(ctx, layer, camera, viewW, viewH) {
  const halfW = viewW / 2;
  const halfH = viewH / 2;
  const zoom = camera.zoom;

  ctx.fillStyle = layer.color;

  for (const pt of layer.particles) {
    const screenX = halfW + (pt.x - camera.x * layer.depth) * zoom;
    const screenY = halfH + (pt.y - camera.y * layer.depth) * zoom;

    if (screenX < -20 || screenX > viewW + 20 || screenY < -20 || screenY > viewH + 20) {
      continue;
    }

    ctx.globalAlpha = pt.alpha;
    ctx.beginPath();
    ctx.arc(screenX, screenY, Math.max(0.8, pt.radius * zoom), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
}

function drawSingleFood(ctx, x, y, radius, phase, wobbleSpeed, time, theme, zoom = 1) {
  const pulse = 1 + Math.sin(time * wobbleSpeed + phase) * 0.08;
  // Enforce a minimum screen-space size so food never collapses into 1px specks on zoom-out
  const minWorldRadius = 3.2 / Math.max(0.45, zoom);
  const r = Math.max(minWorldRadius, radius * pulse);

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
}

function drawFoodMicrobes(ctx, foods, time, theme, zoom) {
  for (const f of foods) {
    drawSingleFood(ctx, f.x, f.y, f.radius, f.phase, f.wobbleSpeed, time, theme, zoom);
  }
}

function drawTrailingFlagella(ctx, player, theme) {
  ctx.strokeStyle = theme.cellCiliaStroke;
  ctx.lineWidth = 1.25;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const flag of player.flagella) {
    const nodes = flag.nodes;
    if (nodes.length < 3) continue;

    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);

    for (let i = 1; i < nodes.length - 1; i++) {
      const midX = (nodes[i].x + nodes[i + 1].x) / 2;
      const midY = (nodes[i].y + nodes[i + 1].y) / 2;
      ctx.quadraticCurveTo(nodes[i].x, nodes[i].y, midX, midY);
    }

    const last = nodes[nodes.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
}

// Draw bean-shaped mitochondria organelles unlocked as the cell grows
function drawMitochondria(ctx, player, time, theme) {
  if (!player.mitochondria) return;

  ctx.save();
  ctx.strokeStyle = theme.vacuoleStroke;
  ctx.fillStyle = "rgba(180, 240, 225, 0.14)";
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
    ctx.globalAlpha = fade * 0.72;
    ctx.translate(mx, my);
    ctx.rotate(rot);

    // Outer bean capsule
    ctx.beginPath();
    ctx.ellipse(0, 0, m.length * 0.5, m.width * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner cristae squiggle
    ctx.globalAlpha = fade * 0.45;
    ctx.beginPath();
    ctx.moveTo(-m.length * 0.28, 0);
    ctx.quadraticCurveTo(-m.length * 0.1, -m.width * 0.28, 0, 0);
    ctx.quadraticCurveTo(m.length * 0.1, m.width * 0.28, m.length * 0.28, 0);
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

// Faint folded endoplasmic-reticulum ribbons hugging the nucleus as complexity grows
function drawInternalRibbons(ctx, player, nucX, nucY, nucR, time, theme) {
  if (player.growthProgress < 0.2) return;
  const fade = Math.min(1, (player.growthProgress - 0.2) / 0.3);

  ctx.save();
  ctx.globalAlpha = fade * 0.32;
  ctx.strokeStyle = theme.cellMembraneStroke;
  ctx.lineWidth = 1;
  ctx.lineCap = "round";

  const arcs = Math.min(3, 1 + Math.floor(player.growthProgress * 2.5));
  for (let i = 0; i < arcs; i++) {
    const r = nucR * (1.55 + i * 0.35);
    const start = player.heading + i * 1.9 + Math.sin(time * 0.5 + i) * 0.12;
    const span = 1.65;
    ctx.beginPath();
    ctx.arc(nucX, nucY, r, start, start + span);
    ctx.stroke();
  }

  ctx.restore();
}

function drawPlayerCell(ctx, state, config) {
  const { player, time, camera } = state;
  const { player: pCfg, food: fCfg, theme } = config;
  const pts = getMembranePoints(player, pCfg);
  const speed = player.speedRatio;

  // 0. Subtle faint grab-range ring when the cell has a free stomach slot
  const activeCount = player.digesting.length + player.engulfing.length;
  if (activeCount < player.maxStomachs) {
    ctx.save();
    ctx.strokeStyle = theme.cellCiliaStroke;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + fCfg.grabRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 1. Physics-driven trailing flagella (grows from 2 -> 5 with cell size)
  drawTrailingFlagella(ctx, player, theme);

  // 2. Functional outer cilia with traveling metachronal wave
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

  // 3. Draw food microbes moving smoothly inside the engulfment bulge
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

  // 4. Continuous translucent cytoplasm fill
  traceSmoothClosedLoop(ctx, pts);
  const grad = ctx.createRadialGradient(
    player.x - player.radius * 0.15,
    player.y - player.radius * 0.15,
    player.radius * 0.1,
    player.x,
    player.y,
    player.radius * 1.35
  );
  grad.addColorStop(0, theme.cellCoreGlow);
  grad.addColorStop(1, theme.cellEdgeFill);
  ctx.fillStyle = grad;
  ctx.fill();

  // 5. Outer membrane wall
  ctx.strokeStyle = theme.cellMembraneStroke;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // 6. Tightly spaced inner membrane wall (normal-based inset, stays silky smooth!)
  const innerPts = getInsetPoints(pts, 2.3);
  traceSmoothClosedLoop(ctx, innerPts);
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = theme.cellMembraneStroke;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();

  // 7. Subtle internal structural vacuoles (more unlock as cell grows)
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

  // 8. Bean-shaped mitochondria unlocked with growth
  drawMitochondria(ctx, player, time, theme);

  // 9. Visible engulfed food vacuoles slowly dissolving inside the cytoplasm
  for (const d of player.digesting) {
    const dist = d.dist * player.radius;
    const dx = player.x + Math.cos(d.angle) * dist;
    const dy = player.y + Math.sin(d.angle) * dist;
    const alpha = Math.max(0.15, 1 - d.progress * 0.85);
    const pulse = 1 + Math.sin(time * 4 + d.phase) * 0.06;

    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.strokeStyle = theme.digestVacuoleRing;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(dx, dy, (d.radius + 3.2) * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = theme.foodCore;
    ctx.beginPath();
    ctx.arc(dx, dy, Math.max(1, d.radius * 0.72), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 10. Tiny drifting internal cytoplasmic granules (more unlock as cell grows)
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

  // 11. Prominent glowing central nucleus + folded ER ribbons
  const nucX = player.x + Math.cos(player.heading) * (player.radius * 0.14);
  const nucY = player.y + Math.sin(player.heading) * (player.radius * 0.14);
  const nucR = player.radius * 0.28;

  drawInternalRibbons(ctx, player, nucX, nucY, nucR, time, theme);

  const nucGrad = ctx.createRadialGradient(nucX, nucY, nucR * 0.1, nucX, nucY, nucR * 1.4);
  nucGrad.addColorStop(0, theme.nucleusCore);
  nucGrad.addColorStop(0.55, theme.nucleusGlow);
  nucGrad.addColorStop(1, "rgba(180, 245, 235, 0)");

  ctx.fillStyle = nucGrad;
  ctx.beginPath();
  ctx.arc(nucX, nucY, nucR * 1.4, 0, Math.PI * 2);
  ctx.fill();
}

export function renderFrame(ctx, viewW, viewH, state, config) {
  const { camera, layers, foods, time } = state;
  const { world, theme } = config;

  // 1. Dark-field radial microscope background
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

  // 2. Deep background parallax layer (depth < 1)
  for (const layer of layers) {
    if (layer.depth < 1) {
      drawParallaxLayer(ctx, layer, camera, viewW, viewH);
    }
  }

  // 3. Focal-plane parallax layer (depth === 1)
  for (const layer of layers) {
    if (layer.depth === 1) {
      drawParallaxLayer(ctx, layer, camera, viewW, viewH);
    }
  }

  // 4. World-space camera transform for scale grid, Petri dish rim, food & player cell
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
  drawPlayerCell(ctx, state, config);

  ctx.restore();

  // 5. Foreground bokeh parallax layer (depth > 1)
  for (const layer of layers) {
    if (layer.depth > 1) {
      drawParallaxLayer(ctx, layer, camera, viewW, viewH);
    }
  }

  // 6. Subtle circular microscope eyepiece vignette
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
}
