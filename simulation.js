/**
 * simulation.js
 * WHAT: Pure physics, world state, and update loop for Microbe Lab (Slice 1A).
 * HOW:  Updates player position, velocity, spring-damped soft-body membrane
 *       with volume-preserving wall squish, physics-driven flagella chains,
 *       camera follow, and ambient parallax debris using fixed math only.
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

export function createInitialState(config) {
  const { world, player, parallaxLayers, camera } = config;

  // Internal drifting granules & vacuoles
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
      speedRatio: 0,
      granules,
      vacuoles,
      membraneOffsets: new Array(player.membranePoints).fill(0),
      membraneVel: new Array(player.membranePoints).fill(0), // Spring velocity for jelly rebound
      flagella: [createFlagellum(-0.22, 12), createFlagellum(0.22, 12)],
    },
    camera: {
      x: 0,
      y: 0,
      zoom: camera.baseZoom,
    },
    layers,
  };
}

export function updateSimulation(state, input, config, dt) {
  const { world, player: pCfg, camera: cCfg } = config;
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
    let diff = targetHeading - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.heading += diff * Math.min(1, dt * 8.5);
  }

  // 4. Integrate position
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // 5. Soft elastic Petri dish wall containment
  const distFromCenter = Math.hypot(p.x, p.y);
  const softStart = world.radius - world.wallSoftness - p.radius;
  const hardLimit = world.radius - p.radius * 0.72; // Allow real squish before hard stop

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

  // 6. Spring-damped squishy soft-body membrane (volume-preserving bulge)
  const count = pCfg.membranePoints;
  const wallDist = world.radius - distFromCenter;

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;

    // Gentle resting organic breathing wave
    const wave =
      Math.sin(theta * 3 + state.time * pCfg.wobbleSpeed) * pCfg.wobbleAmplitude +
      Math.cos(theta * 5 - state.time * (pCfg.wobbleSpeed * 0.7)) * (pCfg.wobbleAmplitude * 0.5);

    let targetOffset = wave;

    // Flatten deeply against the wall AND bulge out at the sides (~90° away)
    if (wallDist < p.radius + 40) {
      let angleDiff = theta - wallNormalAngle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      const cosDiff = Math.cos(angleDiff);
      const proximity = Math.max(wallCompression, Math.max(0, 1 - (wallDist - p.radius * 0.7) / 40));

      if (cosDiff > 0) {
        // Side pressing into the glass wall flattens inward
        targetOffset -= proximity * Math.pow(cosDiff, 1.4) * 0.36;
      }
      // Sides perpendicular to the impact bulge outward to preserve cell volume
      const sideFactor = Math.sin(angleDiff) * Math.sin(angleDiff);
      targetOffset += proximity * sideFactor * 0.20;
    }

    // Spring-damper physics gives a soft jelly rebound when pulling away
    const stiffness = 95;
    const damping = 9.5;
    const force = (targetOffset - p.membraneOffsets[i]) * stiffness;
    p.membraneVel[i] += force * dt;
    p.membraneVel[i] *= Math.max(0, 1 - damping * dt);
    p.membraneOffsets[i] += p.membraneVel[i] * dt;
  }

  // 7. Physics-driven flexible flagella chains (react to inertia, turns, and wall stops)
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

    // Anchor node 0 directly to the rear membrane
    const sideOffset = flag.anchorOffset * p.radius;
    nodes[0].x = p.x + backX * (p.radius * 0.88) + perpX * sideOffset;
    nodes[0].y = p.y + backY * (p.radius * 0.88) + perpY * sideOffset;

    // Each subsequent node trails naturally using distance constraints + soft propulsion wave
    for (let i = 1; i < nodes.length; i++) {
      const prev = nodes[i - 1];
      const curr = nodes[i];
      const t = i / (nodes.length - 1);

      // Gentle swimming whip force applied perpendicular to the body's heading
      const wave = Math.sin(t * 5.0 - state.time * beatFreq + phaseShift) * beatAmp * t;
      curr.x += (perpX * wave + backX * (0.4 + p.speedRatio * 1.2)) * dt * 28;
      curr.y += (perpY * wave + backY * (0.4 + p.speedRatio * 1.2)) * dt * 28;

      // Constrain segment length so it never stretches or snaps rigidly
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const scale = segLen / dist;
      curr.x = prev.x + dx * scale;
      curr.y = prev.y + dy * scale;
    }
  }

  // 8. Smooth camera follow
  const camLerp = 1 - Math.exp(-cCfg.smoothing * dt);
  state.camera.x += (p.x - state.camera.x) * camLerp;
  state.camera.y += (p.y - state.camera.y) * camLerp;

  // 9. Gently drift ambient parallax debris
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
