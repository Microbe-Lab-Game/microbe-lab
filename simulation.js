/**
 * simulation.js
 * WHAT: Pure physics, world state, and update loop for Microbe Lab (Slice 2).
 * HOW:  Updates player position, velocity, spring-damped soft-body membrane,
 *       progressive flagella chains (growing from 2 -> 5 with cell size),
 *       organelles (mitochondria, vacuoles, granules), drifting food microbes
 *       with zoom-compensated spawning, grab-range phagocytosis, stomach limits,
 *       incremental growth, patrolling/chasing macro-predators with knockback
 *       and invulnerability cooldown, camera zoom-out, and parallax debris.
 * WHY:  Keeping ZERO `document`, `window`, or `canvas` references here makes
 *       the core simulation completely portable, predictable, and easy to test.
 */

function randomPointInCircle(maxRadius) {
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.sqrt(Math.random()) * maxRadius;
  return {
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
  };
}

function createFlagellum(anchorOffset, segments = 12) {
  const nodes = [];
  for (let i = 0; i < segments; i++) {
    nodes.push({ x: 0, y: i * 4 });
  }
  return {
    anchorOffset,
    nodes,
  };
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

  const zoomScale = 1 / Math.max(0.65, zoom);
  const baseRadius =
    foodCfg.minRadius + Math.random() * (foodCfg.maxRadius - foodCfg.minRadius);
  const radius = baseRadius * (0.7 + 0.3 * zoomScale);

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
  };
}

function createPredator(world, predCfg, minDistFromPlayer = 420, playerX = 0, playerY = 0) {
  let x = 0;
  let y = 0;
  const maxR = world.radius - predCfg.maxRadius - 90;

  for (let tries = 0; tries < 16; tries++) {
    const p = randomPointInCircle(maxR);
    x = p.x;
    y = p.y;
    if (Math.hypot(x - playerX, y - playerY) >= minDistFromPlayer) break;
  }

  const radius =
    predCfg.minRadius + Math.random() * (predCfg.maxRadius - predCfg.minRadius);
  const heading = Math.random() * Math.PI * 2;
  const speed = predCfg.patrolSpeed * (0.75 + Math.random() * 0.5);

  return {
    x,
    y,
    vx: Math.cos(heading) * speed,
    vy: Math.sin(heading) * speed,
    heading,
    radius,
    phase: Math.random() * Math.PI * 2,
    state: "patrol", // "patrol" | "chase"
    wanderTimer: 1.5 + Math.random() * 2.5,
    wanderAngle: heading,
    spikeCount: 9 + Math.floor(Math.random() * 4),
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createInitialState(config) {
  const {
    world,
    player,
    food: foodCfg,
    predators: predCfg,
    parallaxLayers,
    camera,
  } = config;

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
  for (let i = 0; i < foodCfg.count; i++) {
    foods.push(createFoodMicrobe(world, foodCfg, player.baseRadius * 2.4, 0, 0, camera.baseZoom));
  }

  const predators = [];
  if (predCfg) {
    for (let i = 0; i < predCfg.count; i++) {
      predators.push(createPredator(world, predCfg, 460, 0, 0));
    }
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

  return {
    time: 0,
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
      maxStomachs: foodCfg.baseStomachs,
      hitCooldown: 0, // Invulnerability timer after predator collision
      hitFlash: 0,    // Visual flash intensity (0..1)
      granules,
      vacuoles,
      mitochondria,
      engulfing: [],
      digesting: [],
      membraneOffsets: new Array(player.membranePoints).fill(0),
      membraneVel: new Array(player.membranePoints).fill(0),
      flagella: [createFlagellum(-0.22, 12), createFlagellum(0.22, 12)],
    },
    foods,
    predators,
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
    predators: predCfg,
    camera: cCfg,
  } = config;
  const p = state.player;
  state.time += dt;

  // Decay hit cooldown & flash
  if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);
  if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 3.0);

  // 1. Steering thrust from floating-origin touch/mouse input
  if (input.active) {
    p.vx += input.dirX * pCfg.acceleration * dt;
    p.vy += input.dirY * pCfg.acceleration * dt;
  }

  // 2. Fluid agar drag
  const dragFactor = Math.max(0, 1 - pCfg.drag * dt);
  p.vx *= dragFactor;
  p.vy *= dragFactor;

  // 3. Clamp speed and compute speedRatio (0..1)
  let speed = Math.hypot(p.vx, p.vy);
  if (speed > pCfg.maxSpeed) {
    const scale = pCfg.maxSpeed / speed;
    p.vx *= scale;
    p.vy *= scale;
    speed = pCfg.maxSpeed;
  }
  p.speedRatio = speed / pCfg.maxSpeed;

  if (speed > 8) {
    const targetHeading = Math.atan2(p.vy, p.vx);
    const diff = wrapAngle(targetHeading - p.heading);
    p.heading += diff * Math.min(1, dt * 8.5);
  }

  // 4. Integrate position
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // 5. Soft elastic Petri dish wall containment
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

  // 6. Compute stomach capacity & growth progress (0..1)
  const zoomLost = Math.max(0, cCfg.baseZoom - state.camera.zoom);
  const bonusStomachs = Math.floor(zoomLost / fCfg.zoomStepPerStomach);
  p.maxStomachs = fCfg.baseStomachs + bonusStomachs;

  p.growthProgress = Math.min(
    1,
    Math.max(0, (p.radius - pCfg.baseRadius) / (pCfg.maxRadius - pCfg.baseRadius))
  );

  // Unlock additional trailing flagella as the cell grows
  const desiredFlagella = Math.min(5, 2 + Math.floor(p.growthProgress * 3.4));
  while (p.flagella.length < desiredFlagella) {
    const idx = p.flagella.length;
    const spread = idx === 2 ? 0 : idx === 3 ? -0.44 : 0.44;
    const flag = createFlagellum(spread, 12);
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

  // 7. Update drifting food microbes & initiate engulfment if stomach has room
  const grabLimit = p.radius + fCfg.grabRange;

  for (let i = state.foods.length - 1; i >= 0; i--) {
    const f = state.foods[i];

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    const fd = Math.hypot(f.x, f.y);
    const fLimit = world.radius - f.radius - 20;
    if (fd > fLimit && fd > 0.0001) {
      const nx = f.x / fd;
      const ny = f.y / fd;
      f.x = nx * fLimit;
      f.y = ny * fLimit;
      const dot = f.vx * nx + f.vy * ny;
      if (dot > 0) {
        f.vx -= 2 * dot * nx;
        f.vy -= 2 * dot * ny;
      }
    }

    const activeCount = p.digesting.length + p.engulfing.length;
    if (activeCount < p.maxStomachs) {
      const dx = f.x - p.x;
      const dy = f.y - p.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= grabLimit + f.radius * 0.4) {
        const angle = Math.atan2(dy, dx);
        const startRelDist = Math.max(1.08, dist / Math.max(p.radius, 1));

        p.engulfing.push({
          angle,
          startDist: startRelDist,
          dist: startRelDist,
          radius: f.radius,
          progress: 0,
          phase: f.phase,
          mass: f.radius * f.radius * 0.14,
        });

        state.foods.splice(i, 1);
      }
    }
  }

  while (state.foods.length < fCfg.count) {
    state.foods.push(
      createFoodMicrobe(world, fCfg, p.radius * 3.5, p.x, p.y, state.camera.zoom)
    );
  }

  // 8. Slice 2: Update patrolling/chasing macro-predators & player collisions
  if (predCfg && state.predators) {
    for (const pred of state.predators) {
      const dx = p.x - pred.x;
      const dy = p.y - pred.y;
      const distToPlayer = Math.hypot(dx, dy) || 0.0001;

      if (pred.state === "patrol") {
        if (distToPlayer < predCfg.detectRange) {
          pred.state = "chase";
        } else {
          pred.wanderTimer -= dt;
          if (pred.wanderTimer <= 0) {
            pred.wanderTimer = 1.8 + Math.random() * 2.6;
            pred.wanderAngle = pred.heading + (Math.random() - 0.5) * 1.8;
          }
          const targetSpeed = predCfg.patrolSpeed;
          const tx = Math.cos(pred.wanderAngle) * targetSpeed;
          const ty = Math.sin(pred.wanderAngle) * targetSpeed;
          pred.vx += (tx - pred.vx) * Math.min(1, dt * 1.8);
          pred.vy += (ty - pred.vy) * Math.min(1, dt * 1.8);
        }
      } else if (pred.state === "chase") {
        if (distToPlayer > predCfg.loseRange) {
          pred.state = "patrol";
          pred.wanderAngle = pred.heading;
        } else {
          const nx = dx / distToPlayer;
          const ny = dy / distToPlayer;
          pred.vx += nx * predCfg.acceleration * dt;
          pred.vy += ny * predCfg.acceleration * dt;
        }
      }

      // Clamp predator speed based on state
      const maxPredSpeed =
        pred.state === "chase" ? predCfg.chaseSpeed : predCfg.patrolSpeed;
      const ps = Math.hypot(pred.vx, pred.vy);
      if (ps > maxPredSpeed) {
        pred.vx = (pred.vx / ps) * maxPredSpeed;
        pred.vy = (pred.vy / ps) * maxPredSpeed;
      }

      if (ps > 5) {
        const targetHeading = Math.atan2(pred.vy, pred.vx);
        pred.heading += wrapAngle(targetHeading - pred.heading) * Math.min(1, dt * 5.0);
      }

      pred.x += pred.vx * dt;
      pred.y += pred.vy * dt;

      // Keep predators inside the Petri dish
      const pd = Math.hypot(pred.x, pred.y);
      const pLimit = world.radius - pred.radius - 35;
      if (pd > pLimit && pd > 0.0001) {
        const nx = pred.x / pd;
        const ny = pred.y / pd;
        pred.x = nx * pLimit;
        pred.y = ny * pLimit;
        const dot = pred.vx * nx + pred.vy * ny;
        if (dot > 0) {
          pred.vx -= 2 * dot * nx;
          pred.vy -= 2 * dot * ny;
        }
        pred.wanderAngle = Math.atan2(-ny, -nx);
      }

      // Collision with player: elastic knockback + biomass loss + cooldown
      const minDist = p.radius + pred.radius * 0.88;
      if (distToPlayer < minDist) {
        const nx = dx / distToPlayer;
        const ny = dy / distToPlayer;

        // Separate immediately so cells don't overlap endlessly
        const overlap = minDist - distToPlayer;
        p.x += nx * overlap * 0.85;
        p.y += ny * overlap * 0.85;

        if (p.hitCooldown <= 0) {
          p.hitCooldown = predCfg.hitCooldown;
          p.hitFlash = 1.0;

          // Knock player away cleanly
          p.vx = nx * predCfg.knockbackSpeed;
          p.vy = ny * predCfg.knockbackSpeed;

          // Recoil predator slightly
          pred.vx -= nx * 90;
          pred.vy -= ny * 90;

          // Shave biomass (never drops below baseRadius)
          p.targetRadius = Math.max(
            pCfg.baseRadius,
            p.targetRadius - predCfg.damageRadiusLoss
          );

          // Squash the player membrane at the impact angle
          const hitAngle = Math.atan2(-ny, -nx);
          for (let m = 0; m < pCfg.membranePoints; m++) {
            const theta = (m / pCfg.membranePoints) * Math.PI * 2;
            const ad = wrapAngle(theta - hitAngle);
            if (Math.abs(ad) < 0.85) {
              p.membraneVel[m] -= Math.cos(ad) * 2.4;
            }
          }
        }
      }
    }
  }

  // 9. Advance engulfment progress
  for (let i = p.engulfing.length - 1; i >= 0; i--) {
    const e = p.engulfing[i];
    e.progress += dt / Math.max(0.75, fCfg.engulfDuration);

    const t = Math.min(1, e.progress);
    const glideT = t * t * (3 - 2 * t);
    e.dist = e.startDist + (0.52 - e.startDist) * glideT;

    if (e.progress >= 1) {
      p.digesting.push({
        angle: e.angle,
        dist: 0.52,
        initialRadius: e.radius,
        radius: e.radius,
        progress: 0,
        phase: e.phase,
        mass: e.mass,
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

  // 10. Digest engulfed food vacuoles and grow the player cell incrementally
  for (let i = p.digesting.length - 1; i >= 0; i--) {
    const v = p.digesting[i];
    const prevProgress = v.progress;
    v.progress += dt / fCfg.digestDuration;

    v.dist = Math.max(0.18, v.dist - dt * 0.08);
    v.angle += dt * 0.35;
    v.radius = v.initialRadius * Math.max(0, 1 - v.progress * 0.85);

    const deltaProgress = Math.min(1, v.progress) - prevProgress;
    if (deltaProgress > 0 && p.targetRadius < pCfg.maxRadius) {
      p.targetRadius = Math.min(
        pCfg.maxRadius,
        p.targetRadius + v.mass * fCfg.growthPerMass * deltaProgress * 4.5
      );
    }

    if (v.progress >= 1) {
      p.digesting.splice(i, 1);
    }
  }

  p.radius += (p.targetRadius - p.radius) * Math.min(1, dt * 3.2);

  // 11. Spring-damped squishy soft-body membrane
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

  // 12. Physics-driven flexible flagella chains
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
    const phaseShift = f * Math.PI * 0.65;

    const sideOffset = flag.anchorOffset * p.radius;
    nodes[0].x = p.x + backX * (p.radius * 0.88) + perpX * sideOffset;
    nodes[0].y = p.y + backY * (p.radius * 0.88) + perpY * sideOffset;

    for (let i = 1; i < nodes.length; i++) {
      const prev = nodes[i - 1];
      const curr = nodes[i];
      const t = i / (nodes.length - 1);

      const wave = Math.sin(t * 5.0 - state.time * beatFreq + phaseShift) * beatAmp * t;
      curr.x += (perpX * wave + backX * (0.4 + p.speedRatio * 1.2)) * dt * 28;
      curr.y += (perpY * wave + backY * (0.4 + p.speedRatio * 1.2)) * dt * 28;

      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const scale = segLen / dist;
      curr.x = prev.x + dx * scale;
      curr.y = prev.y + dy * scale;
    }
  }

  // 13. Smooth camera follow & progressive zoom-out as cell grows
  const camLerp = 1 - Math.exp(-cCfg.smoothing * dt);
  state.camera.x += (p.x - state.camera.x) * camLerp;
  state.camera.y += (p.y - state.camera.y) * camLerp;

  const targetZoom = cCfg.baseZoom - p.growthProgress * (cCfg.baseZoom - cCfg.minZoom);
  const zoomLerp = 1 - Math.exp(-cCfg.zoomSmoothing * dt);
  state.camera.zoom += (targetZoom - state.camera.zoom) * zoomLerp;

  // 14. Gently drift ambient parallax debris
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
