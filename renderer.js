/**
 * renderer.js
 * WHAT: Read-only Canvas 2D renderer for Microbe Lab.
 * HOW:  Draws the dark-field microscope view, 3-layer parallax debris,
 *       food microbes & weakened enemies with smooth membrane-crossing blur,
 *       matching-aesthetic enemy cells WITH independently sloshing internals,
 *       player cell with a smooth U-shaped phagocytic cup (inspired by real
 *       white-blood-cell phagocytosis), varied tapering flagella, independent
 *       organelles, random Brownian enzyme clouds, immune boost halo, and
 *       microscope magnification HUD.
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

// Smooth, continuous double-walled membrane loop featuring a rounded
// U-shaped phagocytic cup that flows around food/enemies and pinches shut.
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
      // Relax the cup smoothly back to a circle as the vacuole finishes sealing
      if (p >= 0.96) continue;

      const rx = e.rx ?? Math.cos(e.angle) * e.dist * player.radius;
      const ry = e.ry ?? Math.sin(e.angle) * e.dist * player.radius;
      const cupAngle = Math.atan2(ry, rx);

      const ad = wrapAngle(theta - cupAngle);
      const absAd = Math.abs(ad);
      const wedgeWidth = 0.72;
      if (absAd >= wedgeWidth) continue;

      const u = ad / wedgeWidth; // -1 (left arm) .. 0 (bay back) .. +1 (right arm)
      const cosE = Math.cos(cupAngle);
      const sinE = Math.sin(cupAngle);
      const perpX = -sinE;
      const perpY = cosE;

      // Smooth rise -> hold wrap -> pinch close -> relax back into circle
      const openEnv = Math.sin((p / 0.96) * Math.PI);
      const smoothEnv = openEnv * openEnv;

      // As p goes 0 -> 0.75, the two rounded arms curl inward to seal the mouth
      const wrapT = Math.min(1, Math.max(0, (p - 0.15) / 0.60));
      const smoothWrap = wrapT * wrapT * (3 - 2 * wrapT);

      const foodX = player.x + rx;
      const foodY = player.y + ry;
      const foodDist = Math.hypot(rx, ry);

      // Radius of the inner U-shaped bay hugging the prey
      const bayR = Math.max(e.radius + 5.0, player.radius * 0.22);

      // Center of the bay sits around the prey when reaching, then pulls inward
      const cupCenterDist = Math.max(
        player.radius * 0.66,
        Math.min(player.radius * 1.12, foodDist)
      );
      const cx = player.x + cosE * cupCenterDist;
      const cy = player.y + sinE * cupCenterDist;

      // Build a continuous rounded C/U curve around the prey:
      // u = 0 sits at the back of the bay; u = +/-1 sweep around the outer flanks
      // and curve toward each other at the front as smoothWrap approaches 1.
      const sweepMax = Math.PI * (0.58 + 0.36 * smoothWrap);
      const localAngle = u * sweepMax;

      // Radial thickness of the curving cup arms
      const armOffset = bayR * (0.92 + 0.12 * smoothEnv);
      const tx =
        cx - cosE * Math.cos(localAngle) * armOffset +
        perpX * Math.sin(localAngle) * armOffset;
      const ty =
        cy - sinE * Math.cos(localAngle) * armOffset +
        perpY * Math.sin(localAngle) * armOffset;

      // Smoothly blend the cup edges back into the main circular membrane
      const edgeFade = Math.cos(u * (Math.PI / 2));
      const blend = edgeFade * edgeFade * smoothEnv;

      // Nudge slightly toward the actual prey center so the cup tracks inertia
      const trackX = tx + (foodX - cx) * 0.35 * smoothEnv;
      const trackY = ty + (foodY - cy) * 0.35 * smoothEnv;

      px = px + (trackX - px) * blend;
      py = py + (trackY - py) * blend;
    }

    pts.push({ x: px, y: py });
  }

  return pts;
}

// Normal-based inset keeps the double-walled membrane smooth and parallel
// even around the curved arms of the phagocytic cup.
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

function drawEnemyCell(ctx, e, time, theme) {
  const pal = theme.enemyPalettes[e.paletteIndex % theme.enemyPalettes.length];
  const r = e.radius;
  const pts = [];
  const count = 24;

  const blurAmount = e.underCellAlpha ?? 0;
  ctx.save();
  if (blurAmount > 0.01) {
    ctx.globalAlpha = 1 - blurAmount * 0.58;
    if ("filter" in ctx) ctx.filter = `blur(${(blurAmount * 3.0).toFixed(2)}px)`;
  }

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const wobble =
      Math.sin(theta * 3 + time * 2.1 + e.phase) * 0.04 +
      Math.cos(theta * 5 - time * 1.4 + e.phase) * 0.02;
    const lr = r * (1 + wobble);
    pts.push({
      x: e.x + Math.cos(theta) * lr,
      y: e.y + Math.sin(theta) * lr,
    });
  }

  drawTrailingFlagella(ctx, e.flagella, pal.ciliaStroke);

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

  traceSmoothClosedLoop(ctx, pts);
  const grad = ctx.createRadialGradient(e.x - r * 0.15, e.y - r * 0.15, r * 0.1, e.x, e.y, r * 1.25);
  grad.addColorStop(0, pal.coreGlow);
  grad.addColorStop(1, pal.edgeFill);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = e.hitFlash > 0.1 ? "rgba(255, 255, 255, 0.95)" : pal.membraneStroke;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const innerPts = getInsetPoints(pts, 2.0);
  traceSmoothClosedLoop(ctx, innerPts);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = pal.membraneStroke;
  ctx.lineWidth = 0.85;
  ctx.stroke();
  ctx.restore();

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

  ctx.restore();
}

function drawPlayerCell(ctx, state, config) {
  const { player, time } = state;
  const { player: pCfg, food: fCfg, theme } = config;
  const pts = getMembranePoints(player, pCfg);
  const speed = player.speedRatio;
  const glowX = player.internalOffsetX ?? 0;
  const glowY = player.internalOffsetY ?? 0;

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

  drawTrailingFlagella(ctx, player.flagella, theme.cellCiliaStroke);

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
    const sweepSign = tx * backX + ty * backY >= 0 ? 1 : -1;
    const wave = Math.sin(time * beatSpeed - i * 0.55);
    const ciliaLen = 5.5 + wave * (1.4 + speed * 1.6);

    ctx.moveTo(pt.x, pt.y);
    ctx.quadraticCurveTo(
      pt.x + nx * (ciliaLen * 0.55) + tx * sweepSign * 2.1,
      pt.y + ny * (ciliaLen * 0.55) + ty * sweepSign * 2.1,
      pt.x + nx * ciliaLen + tx * sweepSign * 4.2 + backX * (speed * 2.2),
      pt.y + ny * ciliaLen + ty * sweepSign * 4.2 + backY * (speed * 2.2)
    );
  }
  ctx.stroke();

  // Prey sitting inside the U-shaped phagocytic cup, plus emerging vacuole ring
  for (const e of player.engulfing) {
    const ex = player.x + (e.rx ?? Math.cos(e.angle) * e.dist * player.radius);
    const ey = player.y + (e.ry ?? Math.sin(e.angle) * e.dist * player.radius);

    if (e.kind === "enemy") {
      const pal = theme.enemyPalettes[(e.paletteIndex ?? 0) % theme.enemyPalettes.length];
      ctx.save();
      ctx.fillStyle = pal.coreGlow;
      ctx.strokeStyle = pal.membraneStroke;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(2, e.radius * 0.85), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.nucleusCore;
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(1, e.radius * 0.28), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
  grad.addColorStop(0, theme.cellCoreGlow);
  grad.addColorStop(1, theme.cellEdgeFill);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle =
    player.hitFlash > 0.1 ? "rgba(255, 160, 140, 0.95)" : theme.cellMembraneStroke;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Normal-based inset keeps the double wall smooth along the curved cup arms
  const innerPts = getInsetPoints(pts, 2.3);
  traceSmoothClosedLoop(ctx, innerPts);
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = theme.cellMembraneStroke;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();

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
      ctx.fillStyle = pal.coreGlow;
      ctx.strokeStyle = pal.membraneStroke;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(1.6, d.radius * 0.82), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = pal.nucleusCore;
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(0.9, d.radius * 0.28), 0, Math.PI * 2);
      ctx.fill();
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

function drawHUD(ctx, viewW, viewH, state) {
  const { player, microscope: scope } = state;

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
  const { camera, layers, foods, enemies, time } = state;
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
  for (const e of enemies) {
    drawEnemyCell(ctx, e, time, theme);
  }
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
