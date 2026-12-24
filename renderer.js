/**
 * renderer.js
 * WHAT: Read-only Canvas 2D renderer for Microbe Lab (Slice 1A).
 * HOW:  Draws the dark-field microscope background, 3-layer parallax debris,
 *       Petri dish rim, continuous soft-body player cell, and eyepiece vignette
 *       using colors from `config.theme`.
 * WHY:  Keeping drawing completely separate from `simulation.js` lets us swap
 *       visual themes (or even upgrade to WebGL later) without touching physics.
 */

// Compute the world-space vertices of the player's deformable circular membrane
function getMembranePoints(player, pCfg) {
  const count = pCfg.membranePoints;
  const offsets = player.membraneOffsets;
  const pts = [];

  // Elongate gently along the heading vector when moving fast
  const stretch = player.speedRatio * pCfg.stretchFactor;
  const cosH = Math.cos(player.heading);
  const sinH = Math.sin(player.heading);

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const r = player.radius * (1 + offsets[i]);

    // Base circular point relative to cell center
    const lx = Math.cos(theta) * r;
    const ly = Math.sin(theta) * r;

    // Project into heading-aligned space to apply subtle velocity stretch
    const along = lx * cosH + ly * sinH;
    const perp = -lx * sinH + ly * cosH;

    // Slightly lengthen front/back and gently narrow sides
    const stretchedAlong = along * (1 + stretch);
    const stretchedPerp = perp * (1 - stretch * 0.38);

    // Rotate back to world coordinates
    pts.push({
      x: player.x + stretchedAlong * cosH - stretchedPerp * sinH,
      y: player.y + stretchedAlong * sinH + stretchedPerp * cosH,
    });
  }

  return pts;
}

// Trace a smooth closed organic loop through the membrane points using midpoints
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

// Draw one parallax debris layer relative to the camera position and depth
function drawParallaxLayer(ctx, layer, camera, viewW, viewH) {
  const halfW = viewW / 2;
  const halfH = viewH / 2;
  const zoom = camera.zoom;

  ctx.fillStyle = layer.color;

  for (const pt of layer.particles) {
    const screenX = halfW + (pt.x - camera.x * layer.depth) * zoom;
    const screenY = halfH + (pt.y - camera.y * layer.depth) * zoom;

    // Skip particles that are safely off-screen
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

// Draw the single-cell protozoan organism
function drawPlayerCell(ctx, state, config) {
  const { player, time } = state;
  const { player: pCfg, theme } = config;
  const pts = getMembranePoints(player, pCfg);

  // 1. Fine radiating cilia fringe along the outer membrane
  ctx.strokeStyle = theme.cellCiliaStroke;
  ctx.lineWidth = 1;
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

    // Gentle rippling wave along the bristles
    const ripple = Math.sin(time * 5 + i * 0.6) * 2.2;
    const ciliaLen = 5 + ripple;

    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + nx * ciliaLen, pt.y + ny * ciliaLen);
  }
  ctx.stroke();

  // 2. Continuous translucent cytoplasm fill
  traceSmoothClosedLoop(ctx, pts);
  const grad = ctx.createRadialGradient(
    player.x - player.radius * 0.15,
    player.y - player.radius * 0.15,
    player.radius * 0.1,
    player.x,
    player.y,
    player.radius * 1.25
  );
  grad.addColorStop(0, theme.cellCoreGlow);
  grad.addColorStop(1, theme.cellEdgeFill);
  ctx.fillStyle = grad;
  ctx.fill();

  // 3. Bright outer membrane edge
  ctx.strokeStyle = theme.cellMembraneStroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 4. Subtle internal vacuoles (soft translucent rings)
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

  // 5. Tiny drifting internal cytoplasmic granules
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

  // 6. Prominent glowing central nucleus (slightly forward along heading)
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

// Main frame render function
export function renderFrame(ctx, viewW, viewH, state, config) {
  const { camera, layers } = state;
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

  // 4. World-space camera transform for Petri dish rim & player cell
  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Petri dish outer glass rim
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

  // Player single-cell protozoan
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
