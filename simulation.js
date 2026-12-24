/**
 * simulation.js
 * WHAT: Pure physics, world state, and update loop for Microbe Lab (Slice 1B+).
 * HOW:  Updates player position, velocity, spring-damped soft-body membrane
 *       with volume-preserving wall squish and pseudopod reach lobes,
 *       physics-driven flagella chains, drifting food microbes, grab-range
 *       phagocytosis, stomach capacity limits, visible digestion vacuoles,
 *       incremental growth, camera zoom-out, and ambient parallax debris.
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

// Create a flexible trailing flagellum chain anchored in world space
function createFlagellum(anchorOffset, segments = 12) {
  const nodes = [];
  for (let i = 0; i < segments; i++) {
    nodes.push({ x: 0, y: i * 4 });
  }
  return {
    anchorOffset, // Lateral offset on rear membrane (-1..1 relative to radius)
    nodes,
  };
}

// Spawn a single drifting food microbe safely inside the Petri dish
function createFoodMicrobe(world, foodCfg, minDistFromPlayer = 0, playerX = 0, playerY = 0) {
  let x = 0;
  let y = 0;
  const maxR = world.radius - foodCfg.maxRadius - 60;

  for (let tries = 0; tries < 10; tries++) {
    const p = randomPointInCircle(maxR);
    x = p.x;
    y = p.y;
    if (Math.hypot(x - playerX, y - playerY) >= minDistFromPlayer) break;
  }

  const radius =
    foodCfg.minRadius + Math.random() * (foodCfg.maxRadius - foodCfg.minRadius);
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

// Helper: shortest signed angle difference in [-PI, PI]
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createInitialState(config) {
  const { world, player, food: foodCfg, parallaxLayers, camera } = config;

  // Internal drifting granules & structural vacuoles
  const granules = [];
  for (let i = 0; i < 14; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * 0.68;
    granules.push({
      angle,
      dist,
      radius: 1.4 + Math.random() * 2.6,
      alpha: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.1,
    });
  }

  const vacuoles = [];
  for (let i = 0; i < 4; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.25 + Math.random() * 0.4;
    vacuoles.push({
      angle,
      dist,
      radius: 4.0 + Math.random() * 4.5,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // Spawn initial drifting food microbes around the Petri dish
  const foods = [];
  for (let i = 0; i < foodCfg.count; i++) {
    foods.push(createFoodMicrobe(world, foodCfg, player.baseRadius * 2.4, 0, 0));
  }

  // Ambient parallax debris layers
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
      speedRatio: 0,
      maxStomachs: foodCfg.baseStomachs, // Dynamically grows with camera zoom-out milestones
      granules,
      vacuoles,
      engulfing: [], // Food currently being reached for / pulled in by pseudopods
      digesting: [], // Active engulfed food vacuoles slowly dissolving inside
      membraneOffsets: new Array(player.membranePoints).fill(0),
      membraneVel: new Array(player.membranePoints).fill(0),
      flagella: [createFlagellum(-0.22, 12), createFlagellum(0.22, 12)],
    },
    foods,
    camera: {
      x: 0,
      y: 0,
      zoom: camera.baseZoom,
    },
    layers,
  };
}

export function updateSimulation(state, input, config, dt) {
  const { world, player: pCfg, food: fCfg, camera: cCfg } = config;
  const p = state.player;
  state.time += dt;

  // 1. Steering thrust from touch/mouse input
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

  // Smoothly turn heading toward velocity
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

  // 6. Compute current stomach capacity from zoom-out milestones
  const zoomLost = Math.max(0, cCfg.baseZoom - state.camera.zoom);
  const bonusStomachs = Math.floor(zoomLost / fCfg.zoomStepPerStomach);
  p.maxStomachs = fCfg.baseStomachs + bonusStomachs;

  // 7. Update drifting food microbes & initiate pseudopod grab if stomach has room
  const grabLimit = p.radius + fCfg.grabRange;

  for (let i = state.foods.length - 1; i >= 0; i--) {
    const f = state.foods[i];

    // Gentle ambient drift
    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Soft bounce off the Petri dish rim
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

    // Check if the player has a free stomach slot and food is within grabRange
    const activeCount = p.digesting.length + p.engulfing.length;
    if (activeCount < p.maxStomachs) {
      const dx = f.x - p.x;
      const dy = f.y - p.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= grabLimit + f.radius * 0.4) {
        const angle = Math.atan2(dy, dx);
        const startRelDist = dist / Math.max(p.radius, 1);

        // Move food from free-floating dish into active pseudopod engulfment
        p.engulfing.push({
          angle,
          startDist: startRelDist,
          dist: startRelDist,
          radius: f.radius,
          progress: 0, // 0 = reaching out, 1 = pulled inside cytoplasm
          phase: f.phase,
          mass: f.radius * f.radius * 0.14,
        });

        state.foods.splice(i, 1);
      }
    }
  }

  // Keep the Petri dish populated up to target food count
  while (state.foods.length < fCfg.count) {
    state.foods.push(createFoodMicrobe(world, fCfg, p.radius * 3.5, p.x, p.y));
  }

  // 8. Advance active pseudopod engulfment (stretch membrane out, pull food in)
  for (let i = p.engulfing.length - 1; i >= 0; i--) {
    const e = p.engulfing[i];
    e.progress += dt / fCfg.engulfDuration;

    // Ease-in-out curve so the arm smoothly grabs and retracts the microbe inside
    const t = Math.min(1, e.progress);
    const smoothT = t * t * (3 - 2 * t);
    const targetInsideDist = 0.52;
    e.dist = e.startDist + (targetInsideDist - e.startDist) * smoothT;

    if (e.progress >= 1) {
      // Transition cleanly into an internal digesting food vacuole
      p.digesting.push({
        angle: e.angle,
        dist: targetInsideDist,
        initialRadius: e.radius,
        radius: e.radius,
        progress: 0,
        phase: e.phase,
        mass: e.mass,
      });

      // Soft rebound kick as the membrane pinches shut
      const count = pCfg.membranePoints;
      for (let m = 0; m < count; m++) {
        const theta = (m / count) * Math.PI * 2;
        const ad = wrapAngle(theta - e.angle);
        if (Math.abs(ad) < 0.7) {
          p.membraneVel[m] -= Math.cos(ad) * 1.1;
        }
      }

      p.engulfing.splice(i, 1);
    }
  }

  // 9. Digest engulfed food vacuoles and grow the player cell incrementally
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

  // Smoothly interpolate visible cell radius toward targetRadius
  p.radius += (p.targetRadius - p.radius) * Math.min(1, dt * 3.2);

  // 10. Spring-damped squishy soft-body membrane (volume-preserving wall + pseudopod arms)
  const count = pCfg.membranePoints;
  const wallDist = world.radius - distFromCenter;

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;

    const wave =
      Math.sin(theta * 3 + state.time * pCfg.wobbleSpeed) * pCfg.wobbleAmplitude +
      Math.cos(theta * 5 - state.time * (pCfg.wobbleSpeed * 0.7)) * (pCfg.wobbleAmplitude * 0.5);

    let targetOffset = wave;

    // Stretch outward into a pseudopod lobe toward any food being engulfed
    for (const e of p.engulfing) {
      const ad = wrapAngle(theta - e.angle);
      if (Math.abs(ad) < 0.65) {
        // Bell-curve lobe centered on the food's angle
        const lobeProfile = Math.cos((ad / 0.65) * (Math.PI / 2));
        // Reach peak extension quickly, then retract smoothly as the food enters
        const reachEnvelope = Math.sin(Math.min(1, e.progress) * Math.PI);
        const reachNeeded = Math.max(0, e.dist - 0.88);
        targetOffset += lobeProfile * lobeProfile * (reachNeeded + 0.14 * reachEnvelope);
      }
    }

    // Petri dish wall squish & volume-preserving side bulge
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

  // 11. Physics-driven flexible flagella chains
  const backX = -Math.cos(p.heading);
  const backY = -Math.sin(p.heading);
  const perpX = -backY;
  const perpY = backX;
  const segLen = (p.radius * 0.105) + p.speedRatio * 0.9;
  const beatFreq = 6 + p.speedRatio * 15;
  const beatAmp = 0.8 + p.speedRatio * 2.2;

  for (let f = 0; f < p.flagella.length; f++) {
    const flag = p.flagella[f];
    const nodes = flag.nodes;
    const phaseShift = f * Math.PI * 0.85;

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

  // 12. Smooth camera follow & progressive zoom-out as cell grows
  const camLerp = 1 - Math.exp(-cCfg.smoothing * dt);
  state.camera.x += (p.x - state.camera.x) * camLerp;
  state.camera.y += (p.y - state.camera.y) * camLerp;

  const growthT = Math.min(
    1,
    Math.max(0, (p.radius - pCfg.baseRadius) / (pCfg.maxRadius - pCfg.baseRadius))
  );
  const targetZoom = cCfg.baseZoom - growthT * (cCfg.baseZoom - cCfg.minZoom);
  const zoomLerp = 1 - Math.exp(-cCfg.zoomSmoothing * dt);
  state.camera.zoom += (targetZoom - state.camera.zoom) * zoomLerp;

  // 13. Gently drift ambient parallax debris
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
