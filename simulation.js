/**
 * simulation.js
 * WHAT: Pure physics, microscope step-zoom, volume-based growth, relative
 *       enemy scaling, proportional chipping/edible threshold, enzyme
 *       swarm particles, smooth under-cell blur alpha, varied flagella,
 *       immune boost, and in-place phagocytosis.
 * HOW:  Updates player, enemies, food, camera, and magnification tier with
 *       zero DOM or Canvas references.
 * WHY:  Keeps game logic clean, portable, and completely decoupled from rendering.
 */

function randomPointInCircle(maxRadius) {
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.sqrt(Math.random()) * maxRadius;
  return {
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
  };
}

function createFlagellum(anchorOffset, index = 0, segments = 15) {
  const nodes = [];
  for (let i = 0; i < segments; i++) {
    nodes.push({ x: 0, y: i * 4.5 });
  }
  // Deterministic per-flagellum variation (no flickering frame-to-frame)
  const lengthVars = [1.35, 1.75, 1.2, 1.6, 1.45];
  const widthVars = [1.45, 1.15, 1.75, 1.0, 1.3];
  const freqVars = [1.0, 0.78, 1.22, 0.88, 1.12];
  const ampVars = [1.0, 1.28, 0.85, 1.15, 1.08];

  const v = index % lengthVars.length;
  return {
    anchorOffset,
    lengthMult: lengthVars[v],
    baseWidth: widthVars[v],
    beatFreqMult: freqVars[v],
    beatAmpMult: ampVars[v],
    nodes,
  };
}

function createEnzymes(count = 6) {
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      angle: Math.random() * Math.PI * 2,
      speed: (Math.random() > 0.5 ? 1 : -1) * (3.2 + Math.random() * 4.5),
      orbitMult: 0.9 + Math.random() * 0.65,
      size: 1.1 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return list;
}

function createFoodMicrobe(world, foodCfg, minDistFromPlayer = 0, playerX = 0, playerY = 0, zoom = 1.0) {
  let x = 0;
  let y = 0;
  const maxR = world.radius - foodCfg.maxRadius - 60;

  for (let tries = 0; tries < 10; tries++) {
    const p = randomPointInCircle(maxR);
    x = p.x;
    y = p.y;
    if (Math.hypot(x - playerX, y - playerY) >= minDistFromPlayer) break;
  }

  const zoomScale = 1 / Math.max(0.45, zoom);
  const baseRadius =
    foodCfg.minRadius + Math.random() * (foodCfg.maxRadius - foodCfg.minRadius);
  const radius = baseRadius * (0.65 + 0.35 * zoomScale);

  const driftAngle = Math.random() * Math.PI * 2;
  const speed = foodCfg.driftSpeed * (0.45 + Math.random() * 0.75);

  return {
    x,
    y,
    vx: Math.cos(driftAngle) * speed,
    vy: Math.sin(driftAngle) * speed,
    radius,
    phase: Math.random() * Math.PI * 2,
    wobbleSpeed: 2.0 + Math.random() * 2.2,
    underCellAlpha: 0,
  };
}

function createEnemyCell(world, eCfg, paletteCount, playerX = 0, playerY = 0, playerRadius = 40, minDist = 280) {
  let x = 0;
  let y = 0;
  const maxR = world.radius - 120;

  for (let tries = 0; tries < 14; tries++) {
    const p = randomPointInCircle(maxR);
    x = p.x;
    y = p.y;
    if (Math.hypot(x - playerX, y - playerY) >= minDist) break;
  }

  // Dynamically scale enemy sizes relative to the player's current radius
  const largerChance = eCfg.largerSpawnChance ?? 0.56;
  let radius;
  if (Math.random() < largerChance) {
    const scale = 1.08 + Math.random() * (eCfg.maxScaleVsPlayer - 1.08);
    radius = playerRadius * scale;
  } else {
    const scale = eCfg.minScaleVsPlayer + Math.random() * (0.94 - eCfg.minScaleVsPlayer);
    radius = Math.max(18, playerRadius * scale);
  }

  const angle = Math.random() * Math.PI * 2;

  return {
    x,
    y,
    vx: Math.cos(angle) * eCfg.patrolSpeed * 0.6,
    vy: Math.sin(angle) * eCfg.patrolSpeed * 0.6,
    heading: angle,
    radius,
    targetRadius: radius,
    paletteIndex: Math.floor(Math.random() * paletteCount),
    state: "patrol",
    turnTimer: 1.5 + Math.random() * 2.5,
    patrolAngle: angle,
    chipCooldown: 0,
    hitFlash: 0,
    phase: Math.random() * Math.PI * 2,
    underCellAlpha: 0,
    flagella: [createFlagellum(-0.22, 0, 10), createFlagellum(0.22, 1, 10)],
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createInitialState(config) {
  const { world, player, food: fCfg, enemies: eCfg, parallaxLayers, camera, microscope: mCfg, theme } = config;

  const granules = [];
  for (let i = 0; i < 28; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.15 + Math.random() * 0.62;
    granules.push({
      angle,
      dist,
      radius: 1.4 + Math.random() * 2.6,
      alpha: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      speed: 0.5 + Math.random() * 1.1,
      unlockAt: i < 14 ? 0 : (i - 14) / 14,
    });
  }

  const vacuoles = [];
  for (let i = 0; i < 8; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.26 + Math.random() * 0.42;
    vacuoles.push({
      angle,
      dist,
      radius: 4.0 + Math.random() * 4.5,
      phase: Math.random() * Math.PI * 2,
      unlockAt: i < 4 ? 0 : (i - 4) / 4,
    });
  }

  const mitochondria = [];
  for (let i = 0; i < 6; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.34 + Math.random() * 0.34;
    mitochondria.push({
      angle,
      dist,
      length: 6.5 + Math.random() * 4.0,
      width: 2.8 + Math.random() * 1.4,
      rot: Math.random() * Math.PI * 2,
      phase: Math.random() * Math.PI * 2,
      unlockAt: 0.12 + i * 0.14,
    });
  }

  const foods = [];
  for (let i = 0; i < fCfg.count; i++) {
    foods.push(createFoodMicrobe(world, fCfg, player.baseRadius * 2.4, 0, 0, camera.baseZoom));
  }

  const paletteCount = theme.enemyPalettes ? theme.enemyPalettes.length : 1;
  const enemies = [];
  for (let i = 0; i < eCfg.count; i++) {
    enemies.push(createEnemyCell(world, eCfg, paletteCount, 0, 0, player.baseRadius, 280));
  }

  const layers = parallaxLayers.map((layer) => {
    const particles = [];
    const spread = world.radius * (layer.depth < 1 ? 1.2 : 1.05);
    for (let i = 0; i < layer.count; i++) {
      const p = randomPointInCircle(spread);
      const driftAngle = Math.random() * Math.PI * 2;
      particles.push({
        x: p.x,
        y: p.y,
        radius: layer.minRadius + Math.random() * (layer.maxRadius - layer.minRadius),
        vx: Math.cos(driftAngle) * layer.driftSpeed * (0.4 + Math.random() * 0.6),
        vy: Math.sin(driftAngle) * layer.driftSpeed * (0.4 + Math.random() * 0.6),
        alpha: 0.4 + Math.random() * 0.6,
      });
    }
    return {
      depth: layer.depth,
      color: layer.color,
      spread,
      particles,
    };
  });

  const startMagIndex = Math.max(
    0,
    Math.min(mCfg.magnifications.length - 1, mCfg.startMagIndex)
  );

  return {
    time: 0,
    microscope: {
      magIndex: startMagIndex,
      magnification: mCfg.magnifications[startMagIndex],
      tierBaseRadius: player.baseRadius,
      targetZoom: camera.baseZoom,
      transitionPulse: 0,
    },
    player: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      heading: -Math.PI / 2,
      radius: player.baseRadius,
      targetRadius: player.baseRadius,
      growthProgress: 0,
      speedRatio: 0,
      maxStomachs: fCfg.baseStomachs,
      hitCooldown: 0,
      immuneBoostTimer: 0,
      hitFlash: 0,
      granules,
      vacuoles,
      mitochondria,
      engulfing: [],
      digesting: [],
      membraneOffsets: new Array(player.membranePoints).fill(0),
      membraneVel: new Array(player.membranePoints).fill(0),
      flagella: [createFlagellum(-0.22, 0, 15), createFlagellum(0.22, 1, 15)],
    },
    foods,
    enemies,
    camera: {
      x: 0,
      y: 0,
      zoom: camera.baseZoom,
    },
    layers,
  };
}

export function updateSimulation(state, input, config, dt) {
  const {
    world,
    player: pCfg,
    food: fCfg,
    enemies: eCfg,
    camera: cCfg,
    microscope: mCfg,
    theme,
  } = config;
  const p = state.player;
  const scope = state.microscope;
  state.time += dt;

  if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);
  if (p.immuneBoostTimer > 0) p.immuneBoostTimer = Math.max(0, p.immuneBoostTimer - dt);
  if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 3.0);
  if (scope.transitionPulse > 0) scope.transitionPulse = Math.max(0, scope.transitionPulse - dt * 1.8);

  const boostMult = p.immuneBoostTimer > 0 ? pCfg.immuneBoostMultiplier : 1.0;

  if (input.active) {
    p.vx += input.dirX * pCfg.acceleration * boostMult * dt;
    p.vy += input.dirY * pCfg.acceleration * boostMult * dt;
  }

  const dragFactor = Math.max(0, 1 - pCfg.drag * dt);
  p.vx *= dragFactor;
  p.vy *= dragFactor;

  const effectiveMaxSpeed = pCfg.maxSpeed * boostMult;
  let speed = Math.hypot(p.vx, p.vy);
  if (speed > effectiveMaxSpeed) {
    const scale = effectiveMaxSpeed / speed;
    p.vx *= scale;
    p.vy *= scale;
    speed = effectiveMaxSpeed;
  }
  p.speedRatio = Math.min(1, speed / pCfg.maxSpeed);

  if (speed > 8) {
    const targetHeading = Math.atan2(p.vy, p.vx);
    const diff = wrapAngle(targetHeading - p.heading);
    p.heading += diff * Math.min(1, dt * 8.5);
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  const distFromCenter = Math.hypot(p.x, p.y);
  const softStart = world.radius - world.wallSoftness - p.radius;
  const hardLimit = world.radius - p.radius * 0.72;

  let wallCompression = 0;
  const wallNormalAngle = distFromCenter > 0.0001 ? Math.atan2(p.y, p.x) : 0;

  if (distFromCenter > softStart && distFromCenter > 0.0001) {
    const nx = p.x / distFromCenter;
    const ny = p.y / distFromCenter;
    const penetration = distFromCenter - softStart;
    wallCompression = Math.min(1, penetration / (world.wallSoftness + p.radius * 0.3));

    const push = penetration * world.wallStiffness * dt;
    p.vx -= nx * push * 7.5;
    p.vy -= ny * push * 7.5;

    if (distFromCenter > hardLimit) {
      p.x = nx * hardLimit;
      p.y = ny * hardLimit;
      const outwardVel = p.vx * nx + p.vy * ny;
      if (outwardVel > 0) {
        p.vx -= outwardVel * nx * 1.15;
        p.vy -= outwardVel * ny * 1.15;
      }
    }
  }

  // Discrete Microscope Step-Zoom (Zoom OUT on growth, Zoom IN on shrink)
  const zoomOutRadius = scope.tierBaseRadius * mCfg.zoomOutTriggerRatio;
  const zoomInRadius = scope.tierBaseRadius * mCfg.zoomInTriggerRatio;
  const stepsFromStart = scope.magIndex - mCfg.startMagIndex;

  if (p.radius >= zoomOutRadius && scope.magIndex < mCfg.maxZoomOutIndex) {
    scope.magIndex += 1;
    scope.magnification = mCfg.magnifications[scope.magIndex];
    scope.tierBaseRadius = p.radius;
    scope.targetZoom =
      cCfg.baseZoom * Math.pow(mCfg.zoomRatioPerStep, scope.magIndex - mCfg.startMagIndex);
    scope.transitionPulse = 1.0;
  } else if (p.radius <= zoomInRadius && scope.magIndex > mCfg.startMagIndex) {
    scope.magIndex -= 1;
    scope.magnification = mCfg.magnifications[scope.magIndex];
    scope.tierBaseRadius = scope.tierBaseRadius / mCfg.zoomOutTriggerRatio;
    scope.targetZoom =
      cCfg.baseZoom * Math.pow(mCfg.zoomRatioPerStep, scope.magIndex - mCfg.startMagIndex);
    scope.transitionPulse = 1.0;
  }

  p.maxStomachs = Math.max(1, fCfg.baseStomachs + Math.max(0, stepsFromStart));
  p.growthProgress = Math.min(
    1,
    Math.max(0, (p.radius - scope.tierBaseRadius) / (zoomOutRadius - scope.tierBaseRadius))
  );

  const desiredFlagella = Math.min(5, 2 + Math.max(0, stepsFromStart));
  while (p.flagella.length < desiredFlagella) {
    const idx = p.flagella.length;
    const spread = idx === 2 ? 0 : idx === 3 ? -0.44 : 0.44;
    const flag = createFlagellum(spread, idx, 15);
    const backX = -Math.cos(p.heading);
    const backY = -Math.sin(p.heading);
    const perpX = -backY;
    const perpY = backX;
    for (let n = 0; n < flag.nodes.length; n++) {
      flag.nodes[n].x = p.x + backX * (p.radius * 0.9 + n * 3) + perpX * (spread * p.radius);
      flag.nodes[n].y = p.y + backY * (p.radius * 0.9 + n * 3) + perpY * (spread * p.radius);
    }
    p.flagella.push(flag);
  }

  // Enemy cells with proportional edible threshold & smooth chipping
  const paletteCount = theme.enemyPalettes ? theme.enemyPalettes.length : 1;
  const edibleThreshold = p.radius * (eCfg.edibleRatio ?? 0.62);

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.chipCooldown > 0) e.chipCooldown = Math.max(0, e.chipCooldown - dt);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 3.5);

    e.radius += (e.targetRadius - e.radius) * Math.min(1, dt * 6.5);

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const nx = dx / dist;
    const ny = dy / dist;

    // Smooth 0..1 transition as an edible enemy crosses the player membrane
    if (e.state === "edible") {
      const band = Math.max(8, e.radius * 1.4);
      const raw = (p.radius + band * 0.5 - dist) / band;
      e.underCellAlpha = Math.max(0, Math.min(1, raw));
    } else {
      e.underCellAlpha = 0;
    }

    if (e.targetRadius <= edibleThreshold) {
      e.state = "edible";
    } else if (e.radius < p.radius * 0.96) {
      e.state = dist < eCfg.detectRange * 0.85 ? "flee" : "patrol";
    } else if (e.radius > p.radius * 1.06) {
      if (e.state !== "chase" && dist < eCfg.detectRange) {
        e.state = "chase";
      } else if (e.state === "chase" && dist > eCfg.loseRange) {
        e.state = "patrol";
      }
    } else {
      e.state = "patrol";
    }

    let targetSpeed = eCfg.patrolSpeed;
    if (e.state === "chase") {
      targetSpeed = eCfg.chaseSpeed;
      e.vx += nx * eCfg.acceleration * dt;
      e.vy += ny * eCfg.acceleration * dt;
    } else if (e.state === "flee") {
      targetSpeed = eCfg.fleeSpeed;
      e.vx -= nx * eCfg.acceleration * 0.85 * dt;
      e.vy -= ny * eCfg.acceleration * 0.85 * dt;
    } else if (e.state === "edible") {
      targetSpeed = fCfg.driftSpeed * 1.25;
      e.turnTimer -= dt;
      if (e.turnTimer <= 0) {
        e.patrolAngle += (Math.random() - 0.5) * 1.6;
        e.turnTimer = 2.0 + Math.random() * 2.0;
      }
      e.vx += Math.cos(e.patrolAngle) * 45 * dt;
      e.vy += Math.sin(e.patrolAngle) * 45 * dt;
    } else {
      e.turnTimer -= dt;
      if (e.turnTimer <= 0) {
        e.patrolAngle += (Math.random() - 0.5) * 1.4;
        e.turnTimer = 2.0 + Math.random() * 3.0;
      }
      e.vx += Math.cos(e.patrolAngle) * 90 * dt;
      e.vy += Math.sin(e.patrolAngle) * 90 * dt;
    }

    e.vx *= Math.max(0, 1 - 1.9 * dt);
    e.vy *= Math.max(0, 1 - 1.9 * dt);
    const eSpeed = Math.hypot(e.vx, e.vy);
    if (eSpeed > targetSpeed) {
      e.vx = (e.vx / eSpeed) * targetSpeed;
      e.vy = (e.vy / eSpeed) * targetSpeed;
    }
    if (eSpeed > 6) {
      const targetH = Math.atan2(e.vy, e.vx);
      e.heading += wrapAngle(targetH - e.heading) * Math.min(1, dt * 6);
    }

    e.x += e.vx * dt;
    e.y += e.vy * dt;

    const ed = Math.hypot(e.x, e.y);
    const eLimit = world.radius - e.radius - 35;
    if (ed > eLimit && ed > 0.0001) {
      const enx = e.x / ed;
      const eny = e.y / ed;
      e.x = enx * eLimit;
      e.y = eny * eLimit;
      const dot = e.vx * enx + e.vy * eny;
      if (dot > 0) {
        e.vx -= 2 * dot * enx;
        e.vy -= 2 * dot * eny;
        e.patrolAngle = Math.atan2(-eny, -enx);
      }
    }

    const eBackX = -Math.cos(e.heading);
    const eBackY = -Math.sin(e.heading);
    const ePerpX = -eBackY;
    const ePerpY = eBackX;
    const eSegLen = Math.max(2.5, e.radius * 0.11);
    const eSpeedRatio = Math.min(1, eSpeed / eCfg.chaseSpeed);

    for (let f = 0; f < e.flagella.length; f++) {
      const flag = e.flagella[f];
      const nodes = flag.nodes;
      const phaseShift = f * Math.PI * 0.7 + e.phase;
      const sideOffset = flag.anchorOffset * e.radius;
      nodes[0].x = e.x + eBackX * (e.radius * 0.88) + ePerpX * sideOffset;
      nodes[0].y = e.y + eBackY * (e.radius * 0.88) + ePerpY * sideOffset;

      for (let n = 1; n < nodes.length; n++) {
        const prev = nodes[n - 1];
        const curr = nodes[n];
        const t = n / (nodes.length - 1);
        const wave = Math.sin(t * 4.5 - state.time * (5 + eSpeedRatio * 10) + phaseShift) * (0.7 + eSpeedRatio * 1.6) * t;
        curr.x += (ePerpX * wave + eBackX * 0.6) * dt * 22;
        curr.y += (ePerpY * wave + eBackY * 0.6) * dt * 22;

        const fdx = curr.x - prev.x;
        const fdy = curr.y - prev.y;
        const fdist = Math.hypot(fdx, fdy) || 0.0001;
        const sc = eSegLen / fdist;
        curr.x = prev.x + fdx * sc;
        curr.y = prev.y + fdy * sc;
      }
    }

    // Absorb edible enemy proportionally right from its current position
    const activeCount = p.digesting.length + p.engulfing.length;
    if (e.state === "edible" && activeCount < p.maxStomachs) {
      if (dist <= p.radius + fCfg.grabRange + e.radius * 0.45) {
        const angle = Math.atan2(e.y - p.y, e.x - p.x);
        const startRelDist = dist / Math.max(p.radius, 1);
        p.engulfing.push({
          kind: "enemy",
          paletteIndex: e.paletteIndex,
          angle,
          startDist: startRelDist,
          dist: startRelDist,
          radius: Math.min(e.radius * 0.85, p.radius * 0.42),
          progress: 0,
          phase: e.phase,
          volume: Math.pow(e.radius, 3) * (fCfg.volumeGainScale ?? 0.95),
        });
        state.enemies.splice(i, 1);
        continue;
      }
    }

    // Smooth proportional chipping combat
    if (e.state !== "edible" && dist < p.radius + e.radius) {
      if (p.radius >= e.radius && e.chipCooldown <= 0) {
        const loss = e.targetRadius * (eCfg.chipFraction ?? 0.14);
        e.targetRadius = Math.max(edibleThreshold * 0.92, e.targetRadius - loss);
        e.chipCooldown = eCfg.chipCooldown;
        e.hitFlash = 1.0;
        e.vx -= nx * eCfg.knockbackSpeed;
        e.vy -= ny * eCfg.knockbackSpeed;
        p.vx += nx * 70;
        p.vy += ny * 70;
      } else if (e.radius > p.radius && p.hitCooldown <= 0) {
        const playerLoss = p.targetRadius * (pCfg.damageRadiusLoss ?? 0.11);
        p.targetRadius = Math.max(pCfg.minRadius, p.targetRadius - playerLoss);
        p.hitCooldown = pCfg.hitCooldown;
        p.immuneBoostTimer = pCfg.immuneBoostDuration;
        p.hitFlash = 1.0;
        p.vx += nx * pCfg.knockbackSpeed;
        p.vy += ny * pCfg.knockbackSpeed;
      }
    }
  }

  while (state.enemies.length < eCfg.count) {
    state.enemies.push(createEnemyCell(world, eCfg, paletteCount, p.x, p.y, p.radius, 380));
  }

  // Update drifting food microbes
  const grabLimit = p.radius + fCfg.grabRange;
  for (let i = state.foods.length - 1; i >= 0; i--) {
    const f = state.foods[i];
    f.x += f.vx * dt;
    f.y += f.vy * dt;

    const fd = Math.hypot(f.x, f.y);
    const fLimit = world.radius - f.radius - 20;
    if (fd > fLimit && fd > 0.0001) {
      const fnx = f.x / fd;
      const fny = f.y / fd;
      f.x = fnx * fLimit;
      f.y = fny * fLimit;
      const dot = f.vx * fnx + f.vy * fny;
      if (dot > 0) {
        f.vx -= 2 * dot * fnx;
        f.vy -= 2 * dot * fny;
      }
    }

    const dx = f.x - p.x;
    const dy = f.y - p.y;
    const dist = Math.hypot(dx, dy);

    // Smooth 0..1 transition as food crosses the player membrane
    const foodBand = Math.max(10, f.radius * 2.2);
    const rawUnder = (p.radius + foodBand * 0.5 - dist) / foodBand;
    f.underCellAlpha = Math.max(0, Math.min(1, rawUnder));

    const activeCount = p.digesting.length + p.engulfing.length;
    if (activeCount < p.maxStomachs && dist <= grabLimit + f.radius * 0.4) {
      const angle = Math.atan2(dy, dx);
      const startRelDist = dist / Math.max(p.radius, 1);
      p.engulfing.push({
        kind: "food",
        angle,
        startDist: startRelDist,
        dist: startRelDist,
        radius: f.radius,
        progress: 0,
        phase: f.phase,
        volume: Math.pow(f.radius * 1.45, 3) * (fCfg.volumeGainScale ?? 0.95),
      });
      state.foods.splice(i, 1);
    }
  }

  while (state.foods.length < fCfg.count) {
    state.foods.push(
      createFoodMicrobe(world, fCfg, p.radius * 3.5, p.x, p.y, state.camera.zoom)
    );
  }

  // Advance engulfment progress
  for (let i = p.engulfing.length - 1; i >= 0; i--) {
    const e = p.engulfing[i];
    e.progress += dt / Math.max(0.55, fCfg.engulfDuration);
    const t = Math.min(1, e.progress);
    const glideT = t * t * (3 - 2 * t);
    const targetDist = e.startDist < 0.52 ? e.startDist : 0.52;
    e.dist = e.startDist + (targetDist - e.startDist) * glideT;

    if (e.progress >= 1) {
      p.digesting.push({
        kind: e.kind || "food",
        paletteIndex: e.paletteIndex ?? 0,
        angle: e.angle,
        dist: targetDist,
        initialRadius: e.radius,
        radius: e.radius,
        progress: 0,
        phase: e.phase,
        volume: e.volume,
        enzymes: createEnzymes(e.kind === "enemy" ? 9 : 5),
      });

      const count = pCfg.membranePoints;
      for (let m = 0; m < count; m++) {
        const theta = (m / count) * Math.PI * 2;
        const ad = wrapAngle(theta - e.angle);
        if (Math.abs(ad) < 0.55) {
          p.membraneVel[m] -= Math.cos(ad) * 1.1;
        }
      }
      p.engulfing.splice(i, 1);
    }
  }

  // Volume-based digestion: r_new = cbrt(r_old^3 + dV)
  for (let i = p.digesting.length - 1; i >= 0; i--) {
    const v = p.digesting[i];
    const prevProgress = v.progress;
    v.progress += dt / fCfg.digestDuration;

    v.dist = Math.max(0.18, v.dist - dt * 0.08);
    v.angle += dt * 0.35;
    v.radius = v.initialRadius * Math.max(0, 1 - v.progress * 0.85);

    if (v.enzymes) {
      for (const ez of v.enzymes) {
        ez.angle += ez.speed * dt;
      }
    }

    const deltaProgress = Math.min(1, v.progress) - prevProgress;
    if (deltaProgress > 0 && p.targetRadius < pCfg.maxRadius) {
      const currentVol = Math.pow(p.targetRadius, 3);
      const nextVol = currentVol + v.volume * deltaProgress;
      p.targetRadius = Math.min(pCfg.maxRadius, Math.cbrt(nextVol));
    }

    if (v.progress >= 1) {
      p.digesting.splice(i, 1);
    }
  }

  p.radius += (p.targetRadius - p.radius) * Math.min(1, dt * 5.2);

  // Spring-damped squishy soft-body membrane
  const count = pCfg.membranePoints;
  const wallDist = world.radius - distFromCenter;

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const wave =
      Math.sin(theta * 3 + state.time * pCfg.wobbleSpeed) * pCfg.wobbleAmplitude +
      Math.cos(theta * 5 - state.time * (pCfg.wobbleSpeed * 0.7)) * (pCfg.wobbleAmplitude * 0.5);

    let targetOffset = wave;

    if (wallDist < p.radius + 40) {
      const angleDiff = wrapAngle(theta - wallNormalAngle);
      const cosDiff = Math.cos(angleDiff);
      const proximity = Math.max(wallCompression, Math.max(0, 1 - (wallDist - p.radius * 0.7) / 40));
      if (cosDiff > 0) {
        targetOffset -= proximity * Math.pow(cosDiff, 1.4) * 0.36;
      }
      const sideFactor = Math.sin(angleDiff) * Math.sin(angleDiff);
      targetOffset += proximity * sideFactor * 0.20;
    }

    const stiffness = 95;
    const damping = 9.5;
    const force = (targetOffset - p.membraneOffsets[i]) * stiffness;
    p.membraneVel[i] += force * dt;
    p.membraneVel[i] *= Math.max(0, 1 - damping * dt);
    p.membraneOffsets[i] += p.membraneVel[i] * dt;
  }

  // Physics-driven flexible player flagella chains (varied lengths & beat rhythms)
  const backX = -Math.cos(p.heading);
  const backY = -Math.sin(p.heading);
  const perpX = -backY;
  const perpY = backX;
  const segLen = p.radius * 0.105 + p.speedRatio * 0.9;
  const beatFreq = 6 + p.speedRatio * 15;
  const beatAmp = 0.8 + p.speedRatio * 2.2;

  for (let f = 0; f < p.flagella.length; f++) {
    const flag = p.flagella[f];
    const nodes = flag.nodes;
    const phaseShift = f * Math.PI * 0.72;

    const flagSegLen = segLen * (flag.lengthMult ?? 1.35);
    const flagFreq = beatFreq * (flag.beatFreqMult ?? 1.0);
    const flagAmp = beatAmp * (flag.beatAmpMult ?? 1.0);

    const sideOffset = flag.anchorOffset * p.radius;
    nodes[0].x = p.x + backX * (p.radius * 0.88) + perpX * sideOffset;
    nodes[0].y = p.y + backY * (p.radius * 0.88) + perpY * sideOffset;

    for (let i = 1; i < nodes.length; i++) {
      const prev = nodes[i - 1];
      const curr = nodes[i];
      const t = i / (nodes.length - 1);

      const wave = Math.sin(t * 5.2 - state.time * flagFreq + phaseShift) * flagAmp * t;
      curr.x += (perpX * wave + backX * (0.4 + p.speedRatio * 1.2)) * dt * 28;
      curr.y += (perpY * wave + backY * (0.4 + p.speedRatio * 1.2)) * dt * 28;

      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const scale = flagSegLen / dist;
      curr.x = prev.x + dx * scale;
      curr.y = prev.y + dy * scale;
    }
  }

  const camLerp = 1 - Math.exp(-cCfg.smoothing * dt);
  state.camera.x += (p.x - state.camera.x) * camLerp;
  state.camera.y += (p.y - state.camera.y) * camLerp;

  const zoomLerp = 1 - Math.exp(-mCfg.zoomSmoothing * dt);
  state.camera.zoom += (scope.targetZoom - state.camera.zoom) * zoomLerp;

  for (const layer of state.layers) {
    const r = layer.spread;
    for (const pt of layer.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const d = Math.hypot(pt.x, pt.y);
      if (d > r) {
        pt.x = (-pt.x / d) * (r * 0.98);
        pt.y = (-pt.y / d) * (r * 0.98);
      }
    }
  }
}
