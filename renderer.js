/**
 * renderer.js
 * WHAT: Read-only Canvas 2D renderer for Microbe Lab (Slice 1B+).
 * HOW:  Draws the dark-field microscope background, 3-layer parallax debris,
 *       drifting food microbes, Petri dish rim, and a single continuous
 *       double-walled membrane that organically deforms into a pseudopod cup
 *       to envelop food, plus propulsive cilia, physics-driven flagella,
 *       digesting vacuoles, and eyepiece vignette.
 * WHY:  Keeping drawing completely separate from `simulation.js` lets us swap
 *       visual themes or upgrade visuals without touching physics.
 */

// Helper: shortest signed angle difference in [-PI, PI]
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Compute the continuous membrane loop, including organic pseudopod deformation
function getMembranePoints(player, pCfg) {
  const count = pCfg.membranePoints;
  const offsets = player.membraneOffsets;
  const pts = [];

  const stretch = player.speedRatio * pCfg.stretchFactor;
  const cosH = Math.cos(player.heading);
  const sinH = Math.sin(player.heading);

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    let r = player.radius * (1 + offsets[i]);

    // Base circular point relative to cell center
    const lx = Math.cos(theta) * r;
    const ly = Math.sin(theta) * r;

    // Velocity-aligned stretch (teardrop shape at top speed)
    const along = lx * cosH + ly * sinH;
    const perp = -lx * sinH + ly * cosH;
    const stretchedAlong = along * (1 + stretch);
    const stretchedPerp = perp * (1 - stretch * 0.38);

    let px = player.x + stretchedAlong * cosH - stretchedPerp * sinH;
    let py = player.y + stretchedAlong * sinH + stretchedPerp * cosH;

    // Organically deform the membrane itself toward any active engulfment
    for (const e of player.engulfing) {
      const ad = wrapAngle(theta - e.angle);
      const absAd = Math.abs(ad);

      // Only deform vertices in the angular wedge facing the food
      const wedgeWidth = 0.58;
      if (absAd < wedgeWidth) {
        const p = e.progress;
        const foodDist = e.dist * player.radius;

        // Only push outward while food is outside/crossing the membrane
        if (foodDist > player.radius * 0.72) {
          const cosE = Math.cos(e.angle);
          const sinE = Math.sin(e.angle);
          const perpEX = -sinE;
          const perpEY = cosE;

          const foodX = player.x + cosE * foodDist;
          const foodY = player.y + sinE * foodDist;

          // Smooth extension (0..0.38) and wrap (0.38..0.68)
          const extendT = Math.min(1, p / 0.38);
          const smoothExtend = 1 - Math.pow(1 - extendT, 3);
          const wrapT = p <= 0.38 ? 0 : Math.min(1, (p - 0.38) / 0.30);
          const smoothWrap = wrapT * wrapT * (3 - 2 * wrapT);

          // Normalized position across the wedge: -1 (left), 0 (center), +1 (right)
          const u = ad / wedgeWidth;
          // Bell-curve weight that smoothly blends into the main cell membrane at edges
          const blend = Math.cos(u * (Math.PI / 2));
          const smoothBlend = blend * blend;

          // Neck target just behind the food microbe
          const collarR = e.radius + 3.2;
          const neckDist = Math.max(player.radius * 0.96, foodDist - collarR * 0.85);
          const targetCenterDist =
            player.radius + (neckDist - player.radius) * smoothExtend;

          // Center of the wedge forms a slender organic neck; flanks flare out
          // slightly to wrap around the food microbe like a macrophage cup
          const wrapAngleAroundFood = u * Math.PI * 0.92 * smoothWrap;
          const sideSign = u >= 0 ? 1 : -1;

          let tx = player.x + cosE * targetCenterDist;
          let ty = player.y + sinE * targetCenterDist;

          if (wrapT > 0) {
            // Pull the outer vertices smoothly around the sides of the food
            const aroundDist =
              collarR * (0.45 + 0.55 * smoothWrap);
            tx =
              foodX -
              cosE * Math.cos(wrapAngleAroundFood) * aroundDist +
              perpEX * Math.sin(wrapAngleAroundFood) * aroundDist;
            ty =
              foodY -
              sinE * Math.cos(wrapAngleAroundFood) * aroundDist +
              perpEY * Math.sin(wrapAngleAroundFood) * aroundDist;
          } else {
            // While extending, pinch the wedge slightly inward for a sleek neck
            const pinchWidth = Math.max(2.5, e.radius * 0.55) * u;
            tx += perpEX * pinchWidth * sideSign * (1 - Math.abs(u) * 0.25);
            ty += perpEY * pinchWidth * sideSign * (1 - Math.abs(u) * 0.25);
          }

          // Smoothly blend this vertex from its base membrane spot to the pseudopod shape
          px = px + (tx - px) * smoothBlend;
          py = py + (ty - py) * smoothBlend;
        }
      }
    }

    pts.push({ x: px, y: py });
  }

  return pts;
}

function getInsetPoints(pts, centerX, centerY, insetPx) {
  return pts.map((pt) => {
    const dx = pt.x - centerX;
    const dy = pt.y - centerY;
    const len = Math.hypot(dx, dy) || 1;
    const newLen = Math.max(2, len - insetPx);
    const scale = newLen / len;
    return {
      x: centerX + dx * scale,
      y: centerY + dy * scale,
    };
  });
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

  // 3. Draw food microbes being actively enveloped (sits inside the deforming membrane)
  for (const e of player.engulfing) {
    const dist = e.dist * player.radius;
    const ex = player.x + Math.cos(e.angle) * dist;
    const ey = player.y + Math.sin(e.angle) * dist;
    drawSingleFood(ctx, ex, ey, e.radius, e.phase, 3.2, time, theme);
  }

  // 4. Continuous translucent cytoplasm fill (flows seamlessly into the pseudopod cup)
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

  // 6. Tightly spaced inner membrane wall (deforms smoothly right along with the outer wall)
  const innerPts = getInsetPoints(pts, player.x, player.y, 2.3);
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
