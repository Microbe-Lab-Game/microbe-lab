/**
 * renderer.js
 * WHAT: Read-only Canvas 2D renderer for Microbe Lab (Slice 1B+).
 * HOW:  Draws the dark-field microscope background, 3-layer parallax debris,
 *       drifting food microbes, Petri dish rim, and a continuous double-walled
 *       membrane using normal-based insetting and a true 2D food-locked
 *       pseudopod bay (the membrane and food share the exact same motion curve).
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

// Single shared motion state for an active engulfment so the membrane pocket
// and the food microbe are 100% locked together from start to finish.
function getEngulfGeometry(player, e) {
  const p = Math.min(1, Math.max(0, e.progress));
  const cosE = Math.cos(e.angle);
  const sinE = Math.sin(e.angle);

  // Smoothly draw the food straight into the cytoplasm on one continuous curve
  const glideT = p * p * (3 - 2 * p);
  const foodDist = (e.startDist + (0.52 - e.startDist) * glideT) * player.radius;
  const foodX = player.x + cosE * foodDist;
  const foodY = player.y + sinE * foodDist;

  // One smooth open-to-closed envelope for the pseudopod arms wrapping the food:
  // Peaks around mid-grab (0.45..0.55) so the arms clearly hug the microbe,
  // then seamlessly relaxes as the pocket sinks inside the main cell body.
  const envelope = Math.sin(p * Math.PI);
  const wrapAmount = Math.pow(Math.max(0, envelope), 0.65);

  return { p, cosE, sinE, foodDist, foodX, foodY, wrapAmount };
}

// Build the continuous 2D membrane loop, splicing a true rounded U-shaped cup
// centered directly on each engulfed food microbe's coordinates.
function getMembranePoints(player, pCfg) {
  const drawCount = 64;
  const pts = [];
  const halfStep = Math.PI / drawCount;

  // Track which engulfments we've already spliced so each one inserts once
  const spliced = new Set();

  for (let i = 0; i < drawCount; i++) {
    const theta = (i / drawCount) * Math.PI * 2;

    // Check if this angle lies inside the shoulder wedge of an active engulfment
    let hitEngulf = null;
    for (const e of player.engulfing) {
      const ad = Math.abs(wrapAngle(theta - e.angle));
      const wedge = 0.56;
      if (ad < wedge) {
        hitEngulf = e;
        break;
      }
    }

    if (!hitEngulf) {
      pts.push(getBaseMembranePoint(player, pCfg, theta));
      continue;
    }

    if (spliced.has(hitEngulf)) {
      // Skip base vertices inside the wedge; the spliced 2D cup replaces them
      continue;
    }
    spliced.add(hitEngulf);

    const e = hitEngulf;
    const { p, cosE, sinE, foodDist, foodX, foodY, wrapAmount } =
      getEngulfGeometry(player, e);

    // If the food is already tucked well inside, let the outer wall sit normally
    if (foodDist <= player.radius * 0.72 && p > 0.78) {
      pts.push(getBaseMembranePoint(player, pCfg, theta));
      continue;
    }

    const backAngle = e.angle + Math.PI;
    const perpX = -sinE;
    const perpY = cosE;

    // Clear gap between the food microbe and the wrapping membrane wall
    const cupR = e.radius + 3.8;
    const shoulderAngle = 0.56;
    const baseL = getBaseMembranePoint(player, pCfg, e.angle - shoulderAngle);
    const baseR = getBaseMembranePoint(player, pCfg, e.angle + shoulderAngle);

    // How far around the food the two rounded arms reach (up to ~160° each side)
    const maxWrap = Math.PI * 0.88 * wrapAmount;

    // Left shoulder flows tangentially straight onto the outer edge of the cup
    const leftArmTipAngle = backAngle - maxWrap;
    const leftRimX = foodX + Math.cos(leftArmTipAngle) * cupR;
    const leftRimY = foodY + Math.sin(leftArmTipAngle) * cupR;

    pts.push(baseL);
    pts.push({
      x: (baseL.x + leftRimX) * 0.5 - perpX * (3.5 * wrapAmount),
      y: (baseL.y + leftRimY) * 0.5 - perpY * (3.5 * wrapAmount),
    });

    // Smooth semicircular/U-shaped bay wrapping *behind* and *around* the food
    const baySteps = 10;
    for (let s = 0; s <= baySteps; s++) {
      const t = s / baySteps; // 0 (left tip) -> 0.5 (back of food) -> 1 (right tip)
      const a = backAngle - maxWrap + t * (maxWrap * 2);
      pts.push({
        x: foodX + Math.cos(a) * cupR,
        y: foodY + Math.sin(a) * cupR,
      });
    }

    // Right shoulder flows smoothly back into the main cell membrane
    const rightArmTipAngle = backAngle + maxWrap;
    const rightRimX = foodX + Math.cos(rightArmTipAngle) * cupR;
    const rightRimY = foodY + Math.sin(rightArmTipAngle) * cupR;

    pts.push({
      x: (baseR.x + rightRimX) * 0.5 + perpX * (3.5 * wrapAmount),
      y: (baseR.y + rightRimY) * 0.5 + perpY * (3.5 * wrapAmount),
    });
    pts.push(baseR);
  }

  return pts;
}

// Compute the inner bacterial membrane wall by stepping inward along each
// vertex's local curve normal (keeps the double wall crisp & parallel everywhere).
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

    // Inward-pointing unit normal for our CCW loop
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

    if (screenX < -20 || screenX > viewW + 20 || screenY < -20 || screenY > viewH + 20) {
      continue;
    }

    ctx.globalAlpha = pt.alpha;
    ctx.beginPath();
    ctx.arc(screenX, screenY, pt.radius * zoom, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
}

function drawSingleFood(ctx, x, y, radius, phase, wobbleSpeed, time, theme) {
  const pulse = 1 + Math.sin(time * wobbleSpeed + phase) * 0.08;
  const r = radius * pulse;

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

function drawFoodMicrobes(ctx, foods, time, theme) {
  for (const f of foods) {
    drawSingleFood(ctx, f.x, f.y, f.radius, f.phase, f.wobbleSpeed, time, theme);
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

function drawPlayerCell(ctx, state, config) {
  const { player, time } = state;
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

  // 1. Physics-driven trailing flagella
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

  // 3. Draw food microbes locked inside the exact same `(foodX, foodY)` center
  // as the 2D membrane cup wrapping around them.
  for (const e of player.engulfing) {
    const { p, foodX, foodY } = getEngulfGeometry(player, e);
    drawSingleFood(ctx, foodX, foodY, e.radius, e.phase, 3.2, time, theme);

    if (p > 0.58) {
      const vacT = Math.min(1, (p - 0.58) / 0.42);
      ctx.save();
      ctx.globalAlpha = vacT * 0.85;
      ctx.strokeStyle = theme.digestVacuoleRing;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(foodX, foodY, e.radius + 3.2, 0, Math.PI * 2);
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
    player.radius * 1.45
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

  // 7. Subtle internal structural vacuoles
  ctx.strokeStyle = theme.vacuoleStroke;
  ctx.lineWidth = 1;
  for (const v of player.vacuoles) {
    const angle = v.angle + time * 0.08;
    const dist = v.dist * player.radius;
    const vx = player.x + Math.cos(angle) * dist;
    const vy = player.y + Math.sin(angle) * dist;
    const vr = v.radius + Math.sin(time * 1.4 + v.phase) * 0.6;

    ctx.beginPath();
    ctx.arc(vx, vy, vr, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 8. Visible engulfed food vacuoles slowly dissolving inside the cytoplasm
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

  // 9. Tiny drifting internal cytoplasmic granules
  ctx.fillStyle = theme.granuleColor;
  for (const g of player.granules) {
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

  // 10. Prominent glowing central nucleus
  const nucX = player.x + Math.cos(player.heading) * (player.radius * 0.14);
  const nucY = player.y + Math.sin(player.heading) * (player.radius * 0.14);
  const nucR = player.radius * 0.28;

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

  // 4. World-space camera transform for Petri dish rim, food & player cell
  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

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

  drawFoodMicrobes(ctx, foods, time, theme);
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
