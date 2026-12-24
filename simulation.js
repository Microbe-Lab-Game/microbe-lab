/**
 * simulation.js
 * WHAT: Pure physics, world state, and update loop for Microbe Lab (Slice 1A).
 * HOW:  Updates player position, velocity, circular soft-body membrane points,
 *       camera follow, and ambient parallax debris using fixed math only.
 * WHY:  Keeping ZERO `document`, `window`, or `canvas` references here makes
 *       the core simulation completely portable, predictable, and easy to test.
 */

// Seeded-style helper for placing particles evenly inside a circle
function randomPointInCircle(maxRadius) {
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.sqrt(Math.random()) * maxRadius;
  return {
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
  };
}

// Create the initial game world state from CONFIG
export function createInitialState(config) {
  const { world, player, parallaxLayers, camera } = config;

  // Generate internal drifting granules & vacuoles inside the single cell
  const granules = [];
  for (let i = 0; i < 14; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * 0.68; // Relative to cell radius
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

  // Generate ambient particles for each parallax depth layer
  const layers = parallaxLayers.map((layer) => {
    const particles = [];
    // Deeper/foreground layers spread slightly wider so the screen stays full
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
      heading: -Math.PI / 2, // Facing up initially
      radius: player.baseRadius,
      speedRatio: 0,         // 0 when still, 1 at top speed (used for stretch)
      granules,
      vacuoles,
      membraneOffsets: new Array(player.membranePoints).fill(0),
    },
    camera: {
      x: 0,
      y: 0,
      zoom: camera.baseZoom,
    },
    layers,
  };
}

// Advance the simulation by `dt` seconds (clamped for stability)
export function updateSimulation(state, input, config, dt) {
  const { world, player: pCfg, camera: cCfg } = config;
  const p = state.player;
  state.time += dt;

  // 1. Apply steering thrust from touch/mouse input
  if (input.active) {
    const accelX = input.dirX * pCfg.acceleration;
    const accelY = input.dirY * pCfg.acceleration;
    p.vx += accelX * dt;
    p.vy += accelY * dt;
  }

  // 2. Apply fluid agar drag so the cell glides smoothly and settles to a stop
  const dragFactor = Math.max(0, 1 - pCfg.drag * dt);
  p.vx *= dragFactor;
  p.vy *= dragFactor;

  // 3. Clamp to max speed and compute speedRatio (0..1)
  let speed = Math.hypot(p.vx, p.vy);
  if (speed > pCfg.maxSpeed) {
    const scale = pCfg.maxSpeed / speed;
    p.vx *= scale;
    p.vy *= scale;
    speed = pCfg.maxSpeed;
  }
  p.speedRatio = speed / pCfg.maxSpeed;

  // Smoothly turn heading toward velocity when moving
  if (speed > 8) {
    const targetHeading = Math.atan2(p.vy, p.vx);
    let diff = targetHeading - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.heading += diff * Math.min(1, dt * 8);
  }

  // 4. Integrate position
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // 5. Soft elastic Petri dish wall containment
  const distFromCenter = Math.hypot(p.x, p.y);
  const softStart = world.radius - world.wallSoftness - p.radius;
  const hardLimit = world.radius - p.radius;

  if (distFromCenter > softStart && distFromCenter > 0.0001) {
    const nx = p.x / distFromCenter;
    const ny = p.y / distFromCenter;
    const penetration = distFromCenter - softStart;
    const push = penetration * world.wallStiffness * dt;
    p.vx -= nx * push * 8;
    p.vy -= ny * push * 8;

    // Gentle hard clamp so the cell can never escape the dish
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

  // 6. Compute gentle circular soft-body membrane offsets (resting ripple + wall squish)
  const count = pCfg.membranePoints;
  const wallDist = world.radius - distFromCenter;
  const wallNormalAngle = distFromCenter > 0.0001 ? Math.atan2(p.y, p.x) : 0;

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    // Subtle organic breathing wave around the circumference
    const wave =
      Math.sin(theta * 3 + state.time * pCfg.wobbleSpeed) * pCfg.wobbleAmplitude +
      Math.cos(theta * 5 - state.time * (pCfg.wobbleSpeed * 0.7)) * (pCfg.wobbleAmplitude * 0.5);

    // Flatten the side of the membrane touching the Petri dish rim
    let squish = 0;
    if (wallDist < p.radius + 24) {
      let angleDiff = theta - wallNormalAngle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      if (Math.abs(angleDiff) < 1.1) {
        const proximity = Math.max(0, 1 - (wallDist - p.radius) / 24);
        squish = -proximity * Math.cos(angleDiff) * 0.22;
      }
    }

    p.membraneOffsets[i] = wave + squish;
  }

  // 7. Smooth camera follow
  const camLerp = 1 - Math.exp(-cCfg.smoothing * dt);
  state.camera.x += (p.x - state.camera.x) * camLerp;
  state.camera.y += (p.y - state.camera.y) * camLerp;

  // 8. Gently drift ambient parallax debris
  for (const layer of state.layers) {
    const r = layer.spread;
    for (const pt of layer.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      // Soft wrap back inside the layer circle
      const d = Math.hypot(pt.x, pt.y);
      if (d > r) {
        pt.x = (-pt.x / d) * (r * 0.98);
        pt.y = (-pt.y / d) * (r * 0.98);
      }
    }
  }
}
