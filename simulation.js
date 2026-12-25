/**
 * simulation.js
 * WHAT: Pure physics, microscope step-zoom, volume-based growth, relative
 *       enemy scaling, disease-specific fixed species, mitosis splitting,
 *       late-game size capping with flank combat & rear blind-spot delay,
 *       cytokine spike offense/defense scaling, edible threshold (80% of
 *       membrane-to-nucleus gap), enemy-to-enemy elastic bouncing, elastic
 *       soft-body membrane wobble & independent per-organelle inertia for
 *       BOTH player and enemy cells, organic follow-the-leader worm spines,
 *       deliberate front-90° phagocytosis cone (with stationary under-cell
 *       exception), Brownian enzyme swarms, Growth Accelerator molecules,
 *       18-mutation engine, base-pair DNA/RNA extraction, exploding
 *       phagocytosable DNA chunks, and Final Boss phase.
 * HOW:  Updates player, enemies, food, molecules, loose DNA strands, boss,
 *       camera, and magnification tier with zero DOM or Canvas references.
 * WHY:  Keeps game logic clean, portable, and completely decoupled from rendering
 *       and audio.
 */

const ENEMY_SHAPES = {
  virus: ["spherical", "polyhedral", "helical", "bacteriophage"],
  bacteria: ["cocci", "bacilli", "spiral"],
  parasite: ["giardia", "chilomastix", "microfilaria", "nematode"],
};

function pickEnemyShape(family = "bacteria", fixedShape = null) {
  if (fixedShape) return fixedShape;
  const pool = ENEMY_SHAPES[family] || ENEMY_SHAPES.bacteria;
  return pool[Math.floor(Math.random() * pool.length)];
}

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
  const lengthVars = [1.35, 1.75, 1.2, 1.6, 1.45, 1.55, 1.28];
  const widthVars = [1.45, 1.15, 1.75, 1.0, 1.3, 1.5, 1.1];
  const freqVars = [1.0, 0.78, 1.22, 0.88, 1.12, 0.94, 1.18];
  const ampVars = [1.0, 1.28, 0.85, 1.15, 1.08, 1.2, 0.92];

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

function createBodySpine(x, y, heading, radius, segments = 10) {
  const nodes = [];
  const segLen = Math.max(4, radius * 0.28);
  const bx = -Math.cos(heading);
  const by = -Math.sin(heading);
  for (let i = 0; i < segments; i++) {
    nodes.push({
      x: x + bx * i * segLen,
      y: y + by * i * segLen,
    });
  }
  return nodes;
}

function stepOrganelleInertia(item, ax, ay, dt, maxDist) {
  const m = item.mass ?? 1.0;
  const forceX = -ax * (0.016 + m * 0.014);
  const forceY = -ay * (0.016 + m * 0.014);

  const stiffness = item.stiffness ?? (48 / Math.sqrt(m));
  const damping = item.damping ?? 6.0;

  item.vx += (forceX - item.ox * stiffness) * dt;
  item.vy += (forceY - item.oy * stiffness) * dt;

  const dampFactor = Math.max(0, 1 - damping * dt);
  item.vx *= dampFactor;
  item.vy *= dampFactor;

  item.ox += item.vx * dt;
  item.oy += item.vy * dt;

  const len = Math.hypot(item.ox, item.oy);
  if (len > maxDist && len > 0.0001) {
    item.ox = (item.ox / len) * maxDist;
    item.oy = (item.oy / len) * maxDist;
  }
}

function createEnzymes(count = 6) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 0.5 + Math.random() * 0.9;
    list.push({
      ox: Math.cos(a) * d,
      oy: Math.sin(a) * d,
      vx: (Math.random() - 0.5) * 4,
      vy: (Math.random() - 0.5) * 4,
      size: 0.9 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      jitterTimer: Math.random() * 0.4,
      alpha: 0.55 + Math.random() * 0.45,
    });
  }
  return list;
}

function createAccelerator(world, aCfg, playerX = 0, playerY = 0, minDist = 260) {
  let x = 0;
  let y = 0;
  const maxR = world.radius - 140;

  for (let tries = 0; tries < 14; tries++) {
    const p = randomPointInCircle(maxR);
    x = p.x;
    y = p.y;
    if (Math.hypot(x - playerX, y - playerY) >= minDist) break;
  }

  const angle = Math.random() * Math.PI * 2;
  const speed = aCfg.driftSpeed * (0.6 + Math.random() * 0.6);

  return {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: aCfg.radius,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.4),
    phase: Math.random() * Math.PI * 2,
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

function createEnemyCell(
  world,
  eCfg,
  paletteCount,
  playerX = 0,
  playerY = 0,
  playerRadius = 40,
  minDist = 280,
  enemyFamily = "bacteria",
  fixedShape = null
) {
  let x = 0;
  let y = 0;
  const maxR = world.radius - 120;

  for (let tries = 0; tries < 14; tries++) {
    const p = randomPointInCircle(maxR);
    x = p.x;
    y = p.y;
    if (Math.hypot(x - playerX, y - playerY) >= minDist) break;
  }

  const largerChance = eCfg.largerSpawnChance ?? 0.56;
  let radius;
  if (Math.random() < largerChance) {
    const scale = 1.08 + Math.random() * (eCfg.maxScaleVsPlayer - 1.08);
    radius = playerRadius * scale;
  } else {
    const scale = eCfg.minScaleVsPlayer + Math.random() * (0.94 - eCfg.minScaleVsPlayer);
    radius = Math.max(18, playerRadius * scale);
  }

  const maxCap = eCfg.maxAbsoluteRadius ?? 138;
  if (radius > maxCap) {
    radius = maxCap;
  }

  const angle = Math.random() * Math.PI * 2;
  const initVx = Math.cos(angle) * eCfg.patrolSpeed * 0.6;
  const initVy = Math.sin(angle) * eCfg.patrolSpeed * 0.6;
  const shapeType = pickEnemyShape(enemyFamily, fixedShape);

  const granules = [];
  const gCount = 8 + Math.floor(Math.random() * 5);
  for (let i = 0; i < gCount; i++) {
    granules.push({
      angle: Math.random() * Math.PI * 2,
      dist: 0.18 + Math.random() * 0.56,
      radius: 1.0 + Math.random() * 1.9,
      alpha: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      speed: 0.5 + Math.random() * 1.0,
      mass: 0.45 + Math.random() * 1.25,
      stiffness: 24 + Math.random() * 36,
      damping: 4.5 + Math.random() * 3.8,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
    });
  }

  const vacuoles = [];
  const vCount = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < vCount; i++) {
    vacuoles.push({
      angle: Math.random() * Math.PI * 2,
      dist: 0.28 + Math.random() * 0.36,
      radius: 2.8 + Math.random() * 3.5,
      phase: Math.random() * Math.PI * 2,
      mass: 0.75 + Math.random() * 1.35,
      stiffness: 20 + Math.random() * 22,
      damping: 4.0 + Math.random() * 3.0,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
    });
  }

  return {
    x,
    y,
    vx: initVx,
    vy: initVy,
    prevVx: initVx,
    prevVy: initVy,
    heading: angle,
    speedRatio: 0,
    radius,
    targetRadius: radius,
    originalRadius: radius,
    shapeType,
    armored: radius >= maxCap * 0.9,
    noticeTimer: 0.65,
    paletteIndex: Math.floor(Math.random() * paletteCount),
    state: "patrol",
    mitosisProgress: 0,
    mitosisAxis: 0,
    turnTimer: 1.5 + Math.random() * 2.5,
    patrolAngle: angle,
    chipCooldown: 0,
    hitFlash: 0,
    phase: Math.random() * Math.PI * 2,
    rotY: Math.random() * Math.PI * 2,
    rotX: Math.random() * Math.PI * 2,
    underCellAlpha: 0,
    membraneOffsets: new Array(24).fill(0),
    membraneVel: new Array(24).fill(0),
    spine:
      shapeType === "microfilaria" || shapeType === "nematode"
        ? createBodySpine(x, y, angle, radius, 10)
        : null,
    nucleus: {
      mass: 1.85,
      stiffness: 16,
      damping: 4.8,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
    },
    granules,
    vacuoles,
    flagella: [createFlagellum(-0.22, 0, 10), createFlagellum(0.22, 1, 10)],
  };
}

function splitEnemyByMitosis(parent, enemies, maxCap = 138) {
  const halfVolRadius = Math.max(18, parent.radius / Math.cbrt(2));
  const axis = parent.mitosisAxis ?? Math.random() * Math.PI * 2;
  const px = Math.cos(axis);
  const py = Math.sin(axis);
  const sep = halfVolRadius * 0.65;

  const makeDaughter = (sign) => {
    const dx = parent.x + px * sep * sign;
    const dy = parent.y + py * sep * sign;
    return {
      ...parent,
      x: dx,
      y: dy,
      vx: parent.vx * 0.5 + px * sign * 55,
      vy: parent.vy * 0.5 + py * sign * 55,
      prevVx: parent.vx * 0.5,
      prevVy: parent.vy * 0.5,
      radius: halfVolRadius,
      targetRadius: halfVolRadius,
      originalRadius: halfVolRadius,
      shapeType: parent.shapeType,
      armored: halfVolRadius >= maxCap * 0.9,
      noticeTimer: 0.65,
      state: "patrol",
      mitosisProgress: 0,
      mitosisAxis: 0,
      chipCooldown: 0.4,
      hitFlash: 0,
      phase: Math.random() * Math.PI * 2,
      membraneOffsets: new Array(24).fill(0),
      membraneVel: new Array(24).fill(0),
      spine: parent.spine ? createBodySpine(dx, dy, parent.heading, halfVolRadius, 10) : null,
      granules: parent.granules.map((g) => ({ ...g, ox: 0, oy: 0, vx: 0, vy: 0 })),
      vacuoles: parent.vacuoles.map((v) => ({ ...v, ox: 0, oy: 0, vx: 0, vy: 0 })),
      nucleus: { ...parent.nucleus, ox: 0, oy: 0, vx: 0, vy: 0 },
      flagella: [createFlagellum(-0.22, 0, 10), createFlagellum(0.22, 1, 10)],
    };
  };

  enemies.push(makeDaughter(1), makeDaughter(-1));
}

function spawnBoss(state, config) {
  const p = state.player;
  const preset = config.activePreset || {};
  const maxCap = config.enemies.maxAbsoluteRadius ?? 138;
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.max(420, p.radius * 5.2);
  const x = Math.max(
    -config.world.radius + 200,
    Math.min(config.world.radius - 200, p.x + Math.cos(angle) * dist)
  );
  const y = Math.max(
    -config.world.radius + 200,
    Math.min(config.world.radius - 200, p.y + Math.sin(angle) * dist)
  );

  const bossRadius = Math.min(maxCap * 1.15, Math.max(92, p.radius * 1.25));
  const maxHp = preset.id === "virus" ? 5 : 6;

  state.boss = {
    x,
    y,
    vx: 0,
    vy: 0,
    heading: Math.atan2(p.y - y, p.x - x),
    radius: bossRadius,
    hp: maxHp,
    maxHp,
    dashCooldown: 3.0,
    dashTimer: 0,
    hitCooldown: 0,
    hitFlash: 0,
    phase: 0,
    enemyFamily: preset.enemyFamily || preset.id || "bacteria",
    isVirus: (preset.enemyFamily || preset.id) === "virus",
    flagella: [
      createFlagellum(-0.35, 0, 16),
      createFlagellum(0, 1, 18),
      createFlagellum(0.35, 2, 16),
    ],
  };
  state.mode = "boss";
  state.soundEvents.push({ type: "mutation_open" });
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Deliberate phagocytosis cone: tapers from full grabRange straight ahead down to 0 at 90°
// Stationary exception: blurred items underneath the cell can still be eaten from any angle
function canEngulfTarget(player, targetX, targetY, baseGrabRange, targetRadius, underCellAlpha = 0) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);

  const isStationary = player.speedRatio <= 0.12;
  if (isStationary && underCellAlpha > 0.15 && dist <= player.radius + targetRadius) {
    return true;
  }

  const targetAngle = Math.atan2(dy, dx);
  const angleDiff = Math.abs(wrapAngle(targetAngle - player.heading));
  if (angleDiff >= Math.PI * 0.5) return false; // 90° or further behind the front node

  const frontFactor = Math.cos(angleDiff); // 1.0 straight ahead -> 0.0 at 90°
  const effectiveReach = player.radius + baseGrabRange * frontFactor + targetRadius * 0.4;
  return dist <= effectiveReach;
}

function rollMutationChoices(upgrades, config) {
  const available = config.mutations.filter(
    (m) => (upgrades[m.id] || 0) < (m.maxStacks || 4)
  );
  if (available.length === 0) return [];

  const pool = [...available];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return pool.slice(0, 3).map((m) => ({
    ...m,
    currentLevel: upgrades[m.id] || 0,
  }));
}

export function applyMutation(state, mutationId) {
  const p = state.player;
  p.upgrades[mutationId] = (p.upgrades[mutationId] || 0) + 1;

  if (mutationId === "extra_flagella" && p.flagella.length < 7) {
    const idx = p.flagella.length;
    const spread = idx % 2 === 0 ? -(0.18 + idx * 0.08) : (0.18 + idx * 0.08);
    const flag = createFlagellum(Math.max(-0.65, Math.min(0.65, spread)), idx, 15);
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

  state.mutationPicker.active = false;
  state.mutationPicker.choices = [];
  state.soundEvents.push({ type: "mutation_pick" });
}

export function createInitialState(config) {
  const {
    world,
    player,
    food: fCfg,
    accelerator: aCfg,
    enemies: eCfg,
    parallaxLayers,
    camera,
    microscope: mCfg,
    theme,
  } = config;
  const preset = config.activePreset || {};
  const enemyFamily = preset.enemyFamily || preset.id || "bacteria";
  const fixedShape = preset.fixedShape || null;

  const granules = [];
  for (let i = 0; i < 28; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.15 + Math.random() * 0.62;
    const mass = 0.45 + Math.random() * 1.35;
    granules.push({
      angle,
      dist,
      radius: 1.4 + Math.random() * 2.6,
      alpha: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      speed: 0.5 + Math.random() * 1.1,
      unlockAt: i < 14 ? 0 : (i - 14) / 14,
      mass,
      stiffness: 26 + Math.random() * 38,
      damping: 4.5 + Math.random() * 4.0,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
    });
  }

  const vacuoles = [];
  for (let i = 0; i < 8; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.26 + Math.random() * 0.42;
    const mass = 0.75 + Math.random() * 1.45;
    vacuoles.push({
      angle,
      dist,
      radius: 4.0 + Math.random() * 4.5,
      phase: Math.random() * Math.PI * 2,
      unlockAt: i < 4 ? 0 : (i - 4) / 4,
      mass,
      stiffness: 20 + Math.random() * 24,
      damping: 4.0 + Math.random() * 3.2,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
    });
  }

  const mitochondria = [];
  for (let i = 0; i < 12; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.30 + Math.random() * 0.38;
    const mass = 0.9 + Math.random() * 1.1;
    mitochondria.push({
      angle,
      dist,
      length: 6.5 + Math.random() * 4.0,
      width: 2.8 + Math.random() * 1.4,
      rot: Math.random() * Math.PI * 2,
      phase: Math.random() * Math.PI * 2,
      unlockAt: i < 4 ? 0.1 : 0.99,
      mass,
      stiffness: 18 + Math.random() * 20,
      damping: 4.2 + Math.random() * 2.8,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
    });
  }

  const foods = [];
  for (let i = 0; i < fCfg.count; i++) {
    foods.push(createFoodMicrobe(world, fCfg, player.baseRadius * 2.4, 0, 0, camera.baseZoom));
  }

  const accelerators = [createAccelerator(world, aCfg, 0, 0, 260)];

  const paletteCount = theme.enemyPalettes ? theme.enemyPalettes.length : 1;
  const enemies = [];
  for (let i = 0; i < eCfg.count; i++) {
    enemies.push(
      createEnemyCell(world, eCfg, paletteCount, 0, 0, player.baseRadius, 280, enemyFamily, fixedShape)
    );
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
    mode: "dish",
    enemyFamily,
    fixedShape,
    dna: {
      type: preset.dnaType || "DNA",
      collected: 0,
      goal: preset.dnaGoal ?? 0,
      purity: 100,
    },
    dnaDrops: [],
    cytokineClouds: [], cytokineTimer: 3.5,
    boss: null,
    acceleratorTimer: aCfg.respawnDelay,
    mutationPicker: {
      active: false,
      choices: [],
    },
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
      prevVx: 0,
      prevVy: 0,
      heading: -Math.PI / 2,
      radius: player.baseRadius,
      targetRadius: player.baseRadius,
      growthProgress: 0,
      speedRatio: 0,
      maxStomachs: fCfg.baseStomachs,
      hitCooldown: 0,
      immuneBoostTimer: 0,
      hitFlash: 0,
      upgrades: {},
      nucleus: {
        mass: 2.0,
        stiffness: 16,
        damping: 4.8,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
      },
      internalOffsetX: 0,
      internalOffsetY: 0,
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
    accelerators,
    enemies,
    camera: {
      x: 0,
      y: 0,
      zoom: camera.baseZoom,
    },
    layers,
    soundEvents: [],
  };
}

export function updateSimulation(state, input, config, dt) {
  if (state.mutationPicker && state.mutationPicker.active) return;
  if (state.mode === "dna_breaker" || state.mode === "cured") return;

  const {
    world,
    player: pCfg,
    food: fCfg,
    accelerator: aCfg,
    enemies: eCfg,
    camera: cCfg,
    microscope: mCfg,
    theme,
  } = config;
  const p = state.player;
  const u = p.upgrades || {};
  const scope = state.microscope;
  state.time += dt;

  const speedMult =
    1 + (u.extra_flagella || 0) * 0.1 + (u.mito_bloom || 0) * 0.08;
  const accelMult =
    1 + (u.extra_flagella || 0) * 0.1 + (u.dense_cilia || 0) * 0.12;
  const grabRange = fCfg.grabRange + (u.pseudopod_reach || 0) * 14;
  const engulfDur = fCfg.engulfDuration * Math.pow(0.84, u.rapid_engulf || 0);
  const digestDur =
    fCfg.digestDuration *
    Math.pow(0.82, u.hyper_enzymes || 0) *
    Math.pow(0.9, u.er_ribbons || 0);
  const volMult = 1 + (u.metabolic_eff || 0) * 0.25;
  const dmgMult =
    Math.pow(0.82, u.double_wall || 0) * Math.pow(0.88, u.elastic_rebound || 0);
  const chipBonus = 1 + (u.spiked_ectoplasm || 0) * 0.22;
  const knockbackMult = 1 + (u.elastic_rebound || 0) * 0.25;
  const immuneDur = pCfg.immuneBoostDuration + (u.immune_plus || 0) * 0.35;
  const immuneMult = pCfg.immuneBoostMultiplier + (u.immune_plus || 0) * 0.12;
  const fleeRangeMult = 1 + (u.chromatic_shift || 0) * 0.22;
  const maxCap = eCfg.maxAbsoluteRadius ?? 138;
  const spikeLv = u.spiked_ectoplasm || 0;
  const cloudLevel = u.cytokine_cloud || 0;

  p.prevVx = p.vx;
  p.prevVy = p.vy;

  if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);
  if (p.immuneBoostTimer > 0) p.immuneBoostTimer = Math.max(0, p.immuneBoostTimer - dt);
  if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 3.0);
  if (scope.transitionPulse > 0) scope.transitionPulse = Math.max(0, scope.transitionPulse - dt * 1.8);

  const boostMult = p.immuneBoostTimer > 0 ? immuneMult : 1.0;

  if (input.active) {
    p.vx += input.dirX * pCfg.acceleration * accelMult * boostMult * dt;
    p.vy += input.dirY * pCfg.acceleration * accelMult * boostMult * dt;
  }

  const dragFactor = Math.max(0, 1 - pCfg.drag * dt);
  p.vx *= dragFactor;
  p.vy *= dragFactor;

  const effectiveMaxSpeed = pCfg.maxSpeed * speedMult * boostMult;
  let speed = Math.hypot(p.vx, p.vy);
  if (speed > effectiveMaxSpeed) {
    const scale = effectiveMaxSpeed / speed;
    p.vx *= scale;
    p.vy *= scale;
    speed = effectiveMaxSpeed;
  }
  p.speedRatio = Math.min(1, speed / (pCfg.maxSpeed * speedMult));

  if (speed > 8) {
    const targetHeading = Math.atan2(p.vy, p.vx);
    const diff = wrapAngle(targetHeading - p.heading);
    p.heading += diff * Math.min(1, dt * (8.5 + (u.dense_cilia || 0) * 1.4));
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  const distFromCenter = Math.hypot(p.x, p.y);
  const softStart = world.radius - world.wallSoftness - p.radius;
  const hardLimit = world.radius - p.radius * 0.86;

  let wallCompression = 0;
  const wallNormalAngle = distFromCenter > 0.0001 ? Math.atan2(p.y, p.x) : 0;

  if (distFromCenter > softStart && distFromCenter > 0.0001) {
    const nx = p.x / distFromCenter;
    const ny = p.y / distFromCenter;
    const penetration = distFromCenter - softStart;
    wallCompression = Math.min(1, penetration / (world.wallSoftness + p.radius * 0.25));

    const push = penetration * world.wallStiffness * dt;
    p.vx -= nx * push * 6.5;
    p.vy -= ny * push * 6.5;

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

  const safeDt = Math.max(0.001, dt);
  const ax = (p.vx - p.prevVx) / safeDt;
  const ay = (p.vy - p.prevVy) / safeDt;

  if (p.nucleus) {
    stepOrganelleInertia(p.nucleus, ax, ay, dt, p.radius * 0.24);
    p.internalOffsetX = p.nucleus.ox * 0.6;
    p.internalOffsetY = p.nucleus.oy * 0.6;
  }

  for (const g of p.granules) stepOrganelleInertia(g, ax, ay, dt, p.radius * 0.26);
  for (const v of p.vacuoles) stepOrganelleInertia(v, ax, ay, dt, p.radius * 0.22);
  for (const m of p.mitochondria) stepOrganelleInertia(m, ax, ay, dt, p.radius * 0.22);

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

  p.maxStomachs = Math.max(
    1,
    fCfg.baseStomachs + Math.max(0, stepsFromStart) + (u.extra_vacuole || 0)
  );
  p.growthProgress = Math.min(
    1,
    Math.max(0, (p.radius - scope.tierBaseRadius) / (zoomOutRadius - scope.tierBaseRadius))
  );

  // Exploded DNA/RNA fragments reabsorbed via front-facing phagocytosis
  for (let i = state.dnaDrops.length - 1; i >= 0; i--) {
    const d = state.dnaDrops[i];
    d.life -= dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vx *= Math.max(0, 1 - 2.2 * dt);
    d.vy *= Math.max(0, 1 - 2.2 * dt);
    d.rot += dt * 1.8;

    const dd = Math.hypot(d.x, d.y);
    const dLimit = world.radius - 26;
    if (dd > dLimit && dd > 0.0001) {
      const dnx = d.x / dd;
      const dny = d.y / dd;
      d.x = dnx * dLimit;
      d.y = dny * dLimit;
      const dot = d.vx * dnx + d.vy * dny;
      if (dot > 0) {
        d.vx -= 2 * dot * dnx;
        d.vy -= 2 * dot * dny;
      }
    }

    const activeCount = p.digesting.length + p.engulfing.length;
    const dist = Math.hypot(d.x - p.x, d.y - p.y);
    if (d.life <= 0) {
      state.dnaDrops.splice(i, 1);
    } else if (
      d.grabDelay <= 0 &&
      activeCount < p.maxStomachs &&
      canEngulfTarget(p, d.x, d.y, grabRange, 10, dist < p.radius ? 1 : 0)
    ) {
      const rx = d.x - p.x;
      const ry = d.y - p.y;
      p.engulfing.push({
        kind: "dna_chunk",
        bpValue: d.bpValue || 250,
        rx,
        ry,
        rvx: d.vx - p.vx,
        rvy: d.vy - p.vy,
        angle: Math.atan2(ry, rx),
        dist: dist / Math.max(p.radius, 1),
        radius: 10,
        progress: 0,
        swirlDir: Math.random() > 0.5 ? 1 : -1,
        phase: d.rot,
        volume: 0,
        mass: 0.6,
      });
      state.dnaDrops.splice(i, 1);
    } else if (d.grabDelay > 0) {
      d.grabDelay -= dt;
    }
  }

  // Final Boss update
  if (state.boss) {
    const b = state.boss;
    b.phase += dt;
    if (b.hitCooldown > 0) b.hitCooldown = Math.max(0, b.hitCooldown - dt);
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 3.2);
    b.dashCooldown -= dt;

    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const nx = dx / dist;
    const ny = dy / dist;

    if (b.dashCooldown <= 0) {
      b.dashTimer = 0.55;
      b.dashCooldown = b.isVirus ? 2.6 : 3.4;
      b.vx = nx * (b.isVirus ? 360 : 300);
      b.vy = ny * (b.isVirus ? 360 : 300);
    } else if (b.dashTimer > 0) {
      b.dashTimer -= dt;
    } else {
      b.vx += nx * 185 * dt;
      b.vy += ny * 185 * dt;
      b.vx *= Math.max(0, 1 - 2.1 * dt);
      b.vy *= Math.max(0, 1 - 2.1 * dt);
      const maxSpd = b.isVirus ? 195 : 165;
      const spd = Math.hypot(b.vx, b.vy);
      if (spd > maxSpd) {
        b.vx = (b.vx / spd) * maxSpd;
        b.vy = (b.vy / spd) * maxSpd;
      }
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;

    const bSpd = Math.hypot(b.vx, b.vy);
    if (bSpd > 8) {
      b.heading += wrapAngle(Math.atan2(b.vy, b.vx) - b.heading) * Math.min(1, dt * 4.5);
    }

    const bd = Math.hypot(b.x, b.y);
    const bLimit = world.radius - b.radius - 24;
    if (bd > bLimit && bd > 0.0001) {
      const bnx = b.x / bd;
      const bny = b.y / bd;
      b.x = bnx * bLimit;
      b.y = bny * bLimit;
      const dot = b.vx * bnx + b.vy * bny;
      if (dot > 0) {
        b.vx -= 2 * dot * bnx;
        b.vy -= 2 * dot * bny;
      }
    }

    const bBackX = -Math.cos(b.heading);
    const bBackY = -Math.sin(b.heading);
    const bPerpX = -bBackY;
    const bPerpY = bBackX;
    for (let f = 0; f < b.flagella.length; f++) {
      const flag = b.flagella[f];
      const nodes = flag.nodes;
      const sideOffset = flag.anchorOffset * b.radius;
      nodes[0].x = b.x + bBackX * (b.radius * 0.88) + bPerpX * sideOffset;
      nodes[0].y = b.y + bBackY * (b.radius * 0.88) + bPerpY * sideOffset;
      const segLen = b.radius * 0.1;
      for (let n = 1; n < nodes.length; n++) {
        const prev = nodes[n - 1];
        const curr = nodes[n];
        const t = n / (nodes.length - 1);
        const wave = Math.sin(t * 5 - state.time * 9 + f * 1.4) * 1.6 * t;
        curr.x += (bPerpX * wave + bBackX * 0.8) * dt * 26;
        curr.y += (bPerpY * wave + bBackY * 0.8) * dt * 26;
        const fdx = curr.x - prev.x;
        const fdy = curr.y - prev.y;
        const fdist = Math.hypot(fdx, fdy) || 0.0001;
        curr.x = prev.x + (fdx / fdist) * segLen;
        curr.y = prev.y + (fdy / fdist) * segLen;
      }
    }

    if (dist < p.radius + b.radius) {
      const angleFromBossToPlayer = Math.atan2(p.y - b.y, p.x - b.x);
      const rearAngle = wrapAngle(b.heading + Math.PI);
      const isFlanking = Math.abs(wrapAngle(angleFromBossToPlayer - rearAngle)) < 1.15;

      if (isFlanking && b.hitCooldown <= 0) {
        b.hp -= 1;
        b.hitCooldown = 0.7;
        b.hitFlash = 1.0;
        b.vx -= nx * 160;
        b.vy -= ny * 160;
        p.vx += nx * 130;
        p.vy += ny * 130;
        state.soundEvents.push({ type: "chip" });

        if (b.hp <= 0) {
          state.dna.purity = state.dna.goal > 0
            ? Math.max(40, Math.round((state.dna.collected / state.dna.goal) * 100))
            : 100;
          state.boss = null;
          state.mode = "dna_breaker";
          state.soundEvents.push({ type: "mutation_open" });
          return;
        }
      } else if (p.hitCooldown <= 0) {
        p.hitCooldown = pCfg.hitCooldown;
        p.immuneBoostTimer = immuneDur;
        p.hitFlash = 1.0;
        p.vx += nx * pCfg.knockbackSpeed * 1.15;
        p.vy += ny * pCfg.knockbackSpeed * 1.15;
        state.soundEvents.push({ type: "boost" });

        if (state.dna.collected > 250) {
          const bpLost = Math.min(350, state.dna.collected);
          state.dna.collected -= bpLost;
          const burstAng = Math.atan2(p.y - b.y, p.x - b.x) + (Math.random() - 0.5) * 1.4;
          state.dnaDrops.push({
            x: p.x + Math.cos(burstAng) * (p.radius + 14),
            y: p.y + Math.sin(burstAng) * (p.radius + 14),
            vx: Math.cos(burstAng) * 380,
            vy: Math.sin(burstAng) * 380,
            bpValue: bpLost,
            rot: Math.random() * Math.PI * 2,
            life: 16.0,
            grabDelay: 0.7,
          });
        }
      }
    }
  }

  // Periodic Cytokine Spore Cloud secretion (weakens & chips nearby enemies)
  if (cloudLevel > 0) {
    state.cytokineTimer = (state.cytokineTimer ?? 3.5) - dt;
    if (state.cytokineTimer <= 0) {
      const interval = Math.max(2.6, 6.2 - cloudLevel * 0.8);
      state.cytokineTimer = interval;
      const cloudR = p.radius * (1.85 + cloudLevel * 0.38);
      const spores = [];
      const sporeCount = 14 + cloudLevel * 5;
      for (let s = 0; s < sporeCount; s++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * 0.45;
        spores.push({
          angle: a,
          dist: d,
          speed: 0.35 + Math.random() * 0.65,
          size: 1.6 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
        });
      }
      state.cytokineClouds.push({
        x: p.x,
        y: p.y,
        radius: p.radius * 0.6,
        maxRadius: cloudR,
        life: 3.6 + cloudLevel * 0.4,
        maxLife: 3.6 + cloudLevel * 0.4,
        tickTimer: 0.2,
        spores,
      });
      state.soundEvents.push({ type: "boost" });
    }
  }

  for (let i = state.cytokineClouds.length - 1; i >= 0; i--) {
    const c = state.cytokineClouds[i];
    c.life -= dt;
    c.radius += (c.maxRadius - c.radius) * Math.min(1, dt * 2.8);
    c.tickTimer -= dt;

    if (c.tickTimer <= 0) {
      c.tickTimer = 0.45;
      const dmgFrac = 0.055 + cloudLevel * 0.018;
      for (const e of state.enemies) {
        if (e.state === "edible" || e.state === "mitosis") continue;
        const d = Math.hypot(e.x - c.x, e.y - c.y);
        if (d <= c.radius + e.radius) {
          e.targetRadius = Math.max(edibleThreshold * 0.92, e.targetRadius * (1 - dmgFrac));
          e.hitFlash = 0.65;
          e.vx *= 0.86;
          e.vy *= 0.86;
        }
      }
    }

    if (c.life <= 0) {
      state.cytokineClouds.splice(i, 1);
    }
  }
  
  // Growth Accelerator molecule spawning & pickup
  if (state.accelerators.length < aCfg.maxActive) {
    state.acceleratorTimer -= dt;
    if (state.acceleratorTimer <= 0) {
      state.accelerators.push(createAccelerator(world, aCfg, p.x, p.y, 340));
      state.acceleratorTimer = aCfg.respawnDelay;
    }
  }

  for (let i = state.accelerators.length - 1; i >= 0; i--) {
    const a = state.accelerators[i];
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.rotSpeed * dt;

    const ad = Math.hypot(a.x, a.y);
    const aLimit = world.radius - a.radius - 28;
    if (ad > aLimit && ad > 0.0001) {
      const anx = a.x / ad;
      const any = a.y / ad;
      a.x = anx * aLimit;
      a.y = any * aLimit;
      const dot = a.vx * anx + a.vy * any;
      if (dot > 0) {
        a.vx -= 2 * dot * anx;
        a.vy -= 2 * dot * any;
      }
    }

    const dist = Math.hypot(a.x - p.x, a.y - p.y);
    if (dist <= p.radius + a.radius + aCfg.grabPadding) {
      state.accelerators.splice(i, 1);
      const choices = rollMutationChoices(p.upgrades, config);
      if (choices.length > 0) {
        state.mutationPicker.active = true;
        state.mutationPicker.choices = choices;
        state.soundEvents.push({ type: "mutation_open" });
        return;
      }
    }
  }

  if ((u.adaptive_recovery || 0) > 0 && p.digesting.length > 0 && p.targetRadius < pCfg.maxRadius) {
    p.targetRadius = Math.min(
      pCfg.maxRadius,
      p.targetRadius + (u.adaptive_recovery * 0.85) * dt
    );
  }

  // Max edible diameter = 80% of gap between player membrane and nucleus outer wall (~0.29 * p.radius radius)
  const paletteCount = theme.enemyPalettes ? theme.enemyPalettes.length : 1;
  const edibleThreshold = p.radius * Math.min(0.46, 0.29 + (u.acidic_breakdown || 0) * 0.04);
  const zoomScale = 1 / Math.max(0.1, state.camera.zoom);
  const detectRange = eCfg.detectRange * zoomScale;
  const loseRange = eCfg.loseRange * zoomScale;

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];

    if (e.state === "mitosis") {
      e.mitosisProgress += dt / 1.15;
      e.vx *= Math.max(0, 1 - 4.0 * dt);
      e.vy *= Math.max(0, 1 - 4.0 * dt);
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.mitosisProgress >= 1) {
        state.enemies.splice(i, 1);
        splitEnemyByMitosis(e, state.enemies, maxCap);
      }
      continue;
    }

    e.prevVx = e.vx;
    e.prevVy = e.vy;

    if (e.chipCooldown > 0) e.chipCooldown = Math.max(0, e.chipCooldown - dt);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 3.5);

    e.radius += (e.targetRadius - e.radius) * Math.min(1, dt * 6.5);
    e.rotY = (e.rotY ?? 0) + dt * 0.85;
    e.rotX = (e.rotX ?? 0) + dt * 0.42;

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const nx = dx / dist;
    const ny = dy / dist;

    if (e.state === "edible") {
      const band = Math.max(8, e.radius * 1.4);
      const raw = (p.radius + band * 0.5 - dist) / band;
      e.underCellAlpha = Math.max(0, Math.min(1, raw));
    } else {
      e.underCellAlpha = 0;
    }

    const angleFromEnemyToPlayer = Math.atan2(p.y - e.y, p.x - e.x);
    const rearAngle = wrapAngle(e.heading + Math.PI);
    const isBehind = Math.abs(wrapAngle(angleFromEnemyToPlayer - rearAngle)) < 1.15;

    if (e.targetRadius <= edibleThreshold) {
      e.state = "edible";
    } else if (e.radius < p.radius * 0.96) {
      e.state = dist < detectRange * 0.85 * fleeRangeMult ? "flee" : "patrol";
    } else if (e.radius > p.radius * 1.06) {
      if (e.state !== "chase" && dist < detectRange) {
        if (isBehind && e.noticeTimer > 0) {
          e.noticeTimer -= dt;
          e.state = "patrol";
        } else {
          e.state = "chase";
        }
      } else if (e.state === "chase" && dist > loseRange) {
        e.state = "patrol";
        e.noticeTimer = 0.65;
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
    e.speedRatio = Math.min(1, eSpeed / eCfg.chaseSpeed);

    if (eSpeed > 6) {
      const targetH = Math.atan2(e.vy, e.vx);
      e.heading += wrapAngle(targetH - e.heading) * Math.min(1, dt * 6);
    }

    e.x += e.vx * dt;
    e.y += e.vy * dt;

    // Elastic soft-body membrane spring wobble for enemies
    if (e.membraneOffsets && e.membraneVel) {
      const mCount = e.membraneOffsets.length;
      for (let m = 0; m < mCount; m++) {
        const theta = (m / mCount) * Math.PI * 2;
        const wave =
          Math.sin(theta * 3 + state.time * 2.2 + e.phase) * 0.042 +
          Math.cos(theta * 5 - state.time * 1.5 + e.phase) * 0.022;
        const force = (wave - e.membraneOffsets[m]) * 85;
        e.membraneVel[m] += force * dt;
        e.membraneVel[m] *= Math.max(0, 1 - 6.0 * dt);
        e.membraneOffsets[m] += e.membraneVel[m] * dt;
      }
    }

    // Organic follow-the-leader kinematic spine for wormlike organisms
    if (e.spine && e.spine.length > 1) {
      e.spine[0].x = e.x;
      e.spine[0].y = e.y;
      const segLen = Math.max(4, e.radius * 0.28);
      for (let s = 1; s < e.spine.length; s++) {
        const prev = e.spine[s - 1];
        const curr = e.spine[s];
        const sdx = curr.x - prev.x;
        const sdy = curr.y - prev.y;
        const sdist = Math.hypot(sdx, sdy) || 0.0001;
        const baseAng = Math.atan2(sdy, sdx);
        const undulate =
          Math.sin(state.time * (5 + e.speedRatio * 9) - s * 0.72 + e.phase) *
          (0.14 + e.speedRatio * 0.22);
        const nxAng = baseAng + undulate * dt * 10;
        curr.x = prev.x + Math.cos(nxAng) * segLen;
        curr.y = prev.y + Math.sin(nxAng) * segLen;
      }
    }

    const eax = (e.vx - e.prevVx) / safeDt;
    const eay = (e.vy - e.prevVy) / safeDt;
    if (e.nucleus) stepOrganelleInertia(e.nucleus, eax, eay, dt, e.radius * 0.24);
    if (e.granules) for (const g of e.granules) stepOrganelleInertia(g, eax, eay, dt, e.radius * 0.26);
    if (e.vacuoles) for (const v of e.vacuoles) stepOrganelleInertia(v, eax, eay, dt, e.radius * 0.22);

    const ed = Math.hypot(e.x, e.y);
    const eLimit = world.radius - e.radius - 16;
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
        const wave = Math.sin(t * 4.5 - state.time * (5 + e.speedRatio * 10) + phaseShift) * (0.7 + e.speedRatio * 1.6) * t;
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

    const activeCount = p.digesting.length + p.engulfing.length;
    if (
      e.state === "edible" &&
      activeCount < p.maxStomachs &&
      canEngulfTarget(p, e.x, e.y, grabRange, e.radius, e.underCellAlpha)
    ) {
      const rx = e.x - p.x;
      const ry = e.y - p.y;
      const angle = Math.atan2(ry, rx);
      p.engulfing.push({
        kind: "enemy",
        shapeType: e.shapeType,
        originalRadius: e.originalRadius ?? e.radius,
        paletteIndex: e.paletteIndex,
        rx,
        ry,
        rvx: e.vx - p.vx,
        rvy: e.vy - p.vy,
        angle,
        dist: dist / Math.max(p.radius, 1),
        radius: Math.min(e.radius * 0.85, p.radius * 0.29),
        progress: 0,
        swirlDir: Math.random() > 0.5 ? 1 : -1,
        phase: e.phase,
        volume: Math.pow(e.radius, 3) * (fCfg.volumeGainScale ?? 0.95) * volMult,
        mass: 1.4 + Math.random() * 0.5,
      });
      state.enemies.splice(i, 1);
      continue;
    }

    if (e.state !== "edible" && dist < p.radius + e.radius) {
      const isFlanking = Math.abs(wrapAngle(angleFromEnemyToPlayer - rearAngle)) < 1.05;
      const needsFlank = e.radius >= maxCap * 0.9 || e.armored;
      const volRatio = Math.pow(e.radius / Math.max(1, p.radius), 3);

      if ((p.radius >= e.radius && !needsFlank) || isFlanking) {
        if (e.chipCooldown <= 0) {
          const flankMult = isFlanking ? (1.15 + spikeLv * 0.25) : 1.0;
          const sizeScale = Math.max(0.55, Math.min(1.6, 1 / Math.cbrt(volRatio)));
          const loss = e.targetRadius * (eCfg.chipFraction ?? 0.14) * chipBonus * flankMult * sizeScale;
          e.targetRadius = Math.max(edibleThreshold * 0.92, e.targetRadius - loss);
          e.chipCooldown = eCfg.chipCooldown;
          e.hitFlash = 1.0;
          e.noticeTimer = 0;
          e.vx -= nx * eCfg.knockbackSpeed * knockbackMult;
          e.vy -= ny * eCfg.knockbackSpeed * knockbackMult;
          p.vx += nx * 85;
          p.vy += ny * 85;
          state.soundEvents.push({ type: "chip" });
        }
      } else if (p.hitCooldown <= 0) {
        const spikeDefMult = Math.pow(0.84, spikeLv);
        const enemySizeDmg = Math.max(0.75, Math.min(1.65, Math.cbrt(volRatio)));
        const playerLoss = p.targetRadius * (pCfg.damageRadiusLoss ?? 0.11) * dmgMult * spikeDefMult * enemySizeDmg;
        p.targetRadius = Math.max(pCfg.minRadius, p.targetRadius - playerLoss);
        p.hitCooldown = pCfg.hitCooldown;
        p.immuneBoostTimer = immuneDur;
        p.hitFlash = 1.0;
        p.vx += nx * pCfg.knockbackSpeed;
        p.vy += ny * pCfg.knockbackSpeed;
        state.soundEvents.push({ type: "boost" });
      }
    }
  }

  for (let i = 0; i < state.enemies.length; i++) {
    const a = state.enemies[i];
    if (a.state === "edible" || a.state === "mitosis") continue;

    for (let j = i + 1; j < state.enemies.length; j++) {
      const b = state.enemies[j];
      if (b.state === "edible" || b.state === "mitosis") continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const minDist = a.radius + b.radius + 2;

      if (dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;

        const mA = a.radius * a.radius;
        const mB = b.radius * b.radius;
        const totalM = mA + mB;
        const shareA = mB / totalM;
        const shareB = mA / totalM;

        a.x -= nx * overlap * shareA;
        a.y -= ny * overlap * shareA;
        b.x += nx * overlap * shareB;
        b.y += ny * overlap * shareB;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;

        if (velAlongNormal < 0) {
          const restitution = 0.72;
          const jImp = -(1 + restitution) * velAlongNormal;
          a.vx -= nx * jImp * shareA;
          a.vy -= ny * jImp * shareA;
          b.vx += nx * jImp * shareB;
          b.vy += ny * jImp * shareB;
        }
      }
    }
  }

  const activeDividers = state.enemies.filter((e) => e.state === "mitosis").length;
  if (state.enemies.length + activeDividers < eCfg.count) {
    let largest = null;
    for (const candidate of state.enemies) {
      if (candidate.state !== "mitosis" && candidate.state !== "edible") {
        if (!largest || candidate.radius > largest.radius) largest = candidate;
      }
    }
    if (largest) {
      largest.state = "mitosis";
      largest.mitosisProgress = 0;
      largest.mitosisAxis = largest.heading + Math.PI * 0.5;
    } else if (state.enemies.length === 0) {
      state.enemies.push(
        createEnemyCell(world, eCfg, paletteCount, p.x, p.y, p.radius, 380, state.enemyFamily, state.fixedShape)
      );
    }
  }

  // Deliberate front-facing eating cone for food microbes too
  const pullLevel = u.biolum_core || 0;
  for (let i = state.foods.length - 1; i >= 0; i--) {
    const f = state.foods[i];

    const dx = f.x - p.x;
    const dy = f.y - p.y;
    const dist = Math.hypot(dx, dy) || 0.0001;

    if (pullLevel > 0 && dist < p.radius + 110 + pullLevel * 45) {
      const pullForce = (26 + pullLevel * 20) * dt;
      f.vx -= (dx / dist) * pullForce;
      f.vy -= (dy / dist) * pullForce;
    }

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    const fd = Math.hypot(f.x, f.y);
    const fLimit = world.radius - f.radius - 12;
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

    const foodBand = Math.max(10, f.radius * 2.2);
    const rawUnder = (p.radius + foodBand * 0.5 - dist) / foodBand;
    f.underCellAlpha = Math.max(0, Math.min(1, rawUnder));

    const activeCount = p.digesting.length + p.engulfing.length;
    if (
      activeCount < p.maxStomachs &&
      canEngulfTarget(p, f.x, f.y, grabRange, f.radius, f.underCellAlpha)
    ) {
      const angle = Math.atan2(dy, dx);
      p.engulfing.push({
        kind: "food",
        rx: dx,
        ry: dy,
        rvx: f.vx - p.vx,
        rvy: f.vy - p.vy,
        angle,
        dist: dist / Math.max(p.radius, 1),
        radius: f.radius,
        progress: 0,
        swirlDir: Math.random() > 0.5 ? 1 : -1,
        phase: f.phase,
        volume: Math.pow(f.radius * 1.45, 3) * (fCfg.volumeGainScale ?? 0.95) * volMult,
        mass: 0.75 + Math.random() * 0.45,
      });
      state.foods.splice(i, 1);
    }
  }

  while (state.foods.length < fCfg.count) {
    state.foods.push(
      createFoodMicrobe(world, fCfg, p.radius * 3.5, p.x, p.y, state.camera.zoom)
    );
  }

  const bonusEnzymes = (u.hyper_enzymes || 0) * 3;
  for (let i = p.engulfing.length - 1; i >= 0; i--) {
    const e = p.engulfing[i];
    e.progress += dt / Math.max(0.32, engulfDur);

    const targetX = p.nucleus ? p.nucleus.ox * 0.4 : 0;
    const targetY = p.nucleus ? p.nucleus.oy * 0.4 : 0;
    const toX = targetX - e.rx;
    const toY = targetY - e.ry;
    const toDist = Math.hypot(toX, toY) || 1;

    const perpX = (-toY / toDist) * e.swirlDir;
    const perpY = (toX / toDist) * e.swirlDir;
    const swirlStrength = (1 - Math.min(1, e.progress)) * 120;

    const pull = 12 + e.progress * 26;
    const eMass = e.mass ?? 1.0;
    e.rvx += (toX * pull + perpX * swirlStrength - ax * (0.22 + eMass * 0.14)) * dt;
    e.rvy += (toY * pull + perpY * swirlStrength - ay * (0.22 + eMass * 0.14)) * dt;

    const eDamp = Math.max(0, 1 - 6.8 * dt);
    e.rvx *= eDamp;
    e.rvy *= eDamp;
    e.rx += e.rvx * dt;
    e.ry += e.rvy * dt;

    e.angle = Math.atan2(e.ry, e.rx);
    e.dist = Math.hypot(e.rx, e.ry) / Math.max(p.radius, 1);

    if (e.progress >= 1 || Math.hypot(e.rx, e.ry) < p.radius * 0.45) {
      p.digesting.push({
        kind: e.kind || "food",
        shapeType: e.shapeType,
        originalRadius: e.originalRadius,
        bpValue: e.bpValue,
        paletteIndex: e.paletteIndex ?? 0,
        rx: e.rx,
        ry: e.ry,
        rvx: e.rvx * 0.4,
        rvy: e.rvy * 0.4,
        angle: e.angle,
        dist: e.dist,
        initialRadius: e.radius,
        radius: e.radius,
        progress: 0,
        phase: e.phase,
        volume: e.volume,
        mass: eMass,
        driftSeed: Math.random() * Math.PI * 2,
        enzymes: createEnzymes((e.kind === "enemy" ? 9 : 5) + bonusEnzymes),
      });

      state.soundEvents.push({
        type: "plop",
        isEnemy: e.kind === "enemy",
        sizeRatio: e.radius / 8,
      });

      const count = pCfg.membranePoints;
      for (let m = 0; m < count; m++) {
        const theta = (m / count) * Math.PI * 2;
        const ad = wrapAngle(theta - e.angle);
        const absAd = Math.abs(ad);
        if (absAd < 0.95) {
          const wave = Math.cos((absAd / 0.95) * Math.PI * 1.5);
          p.membraneVel[m] -= wave * 2.4;
        }
      }
      p.engulfing.splice(i, 1);
    }
  }

  for (let i = p.digesting.length - 1; i >= 0; i--) {
    const v = p.digesting[i];
    const prevProgress = v.progress;
    v.progress += dt / Math.max(1.2, digestDur);

    const driftAngle = v.driftSeed + state.time * 0.35;
    const targetR = p.radius * Math.max(0.18, 0.42 * (1 - v.progress * 0.4));
    const targetX = Math.cos(driftAngle) * targetR;
    const targetY = Math.sin(driftAngle) * targetR;
    const vMass = v.mass ?? 1.0;

    v.rvx += ((targetX - v.rx) * 14 - ax * (0.14 + vMass * 0.14)) * dt;
    v.rvy += ((targetY - v.ry) * 14 - ay * (0.14 + vMass * 0.14)) * dt;
    const vDamp = Math.max(0, 1 - 5.0 * dt);
    v.rvx *= vDamp;
    v.rvy *= vDamp;
    v.rx += v.rvx * dt;
    v.ry += v.rvy * dt;

    const vLen = Math.hypot(v.rx, v.ry);
    const maxVR = p.radius * 0.72;
    if (vLen > maxVR && vLen > 0.0001) {
      v.rx = (v.rx / vLen) * maxVR;
      v.ry = (v.ry / vLen) * maxVR;
    }

    v.radius = v.initialRadius * Math.max(0, 1 - v.progress * 0.85);

    if (v.enzymes) {
      for (const ez of v.enzymes) {
        ez.jitterTimer -= dt;
        if (ez.jitterTimer <= 0) {
          ez.jitterTimer = 0.08 + Math.random() * 0.22;
          const kickA = Math.random() * Math.PI * 2;
          const kickS = 2.0 + Math.random() * 3.5;
          ez.vx += Math.cos(kickA) * kickS;
          ez.vy += Math.sin(kickA) * kickS;
        }
        ez.vx += -ez.ox * 5.5 * dt;
        ez.vy += -ez.oy * 5.5 * dt;
        const ezDamp = Math.max(0, 1 - 3.6 * dt);
        ez.vx *= ezDamp;
        ez.vy *= ezDamp;
        ez.ox += ez.vx * dt;
        ez.oy += ez.vy * dt;

        const ezDist = Math.hypot(ez.ox, ez.oy);
        if (ezDist > 1.8) {
          ez.ox = (ez.ox / ezDist) * 1.8;
          ez.oy = (ez.oy / ezDist) * 1.8;
        }
      }
    }

    const deltaProgress = Math.min(1, v.progress) - prevProgress;
    if (deltaProgress > 0 && p.targetRadius < pCfg.maxRadius) {
      const currentVol = Math.pow(p.targetRadius, 3);
      const nextVol = currentVol + v.volume * deltaProgress;
      p.targetRadius = Math.min(pCfg.maxRadius, Math.cbrt(nextVol));
    }

    if (v.progress >= 1) {
      if (v.kind === "enemy" && state.dna.goal > 0 && state.mode === "dish") {
        const bpGain = Math.max(80, Math.round(Math.pow((v.originalRadius ?? 24) / 18, 3) * 140));
        state.dna.collected = Math.min(state.dna.goal, state.dna.collected + bpGain);
        if (state.dna.collected >= state.dna.goal && !state.boss) {
          spawnBoss(state, config);
        }
      } else if (v.kind === "dna_chunk" && state.dna.goal > 0) {
        state.dna.collected = Math.min(state.dna.goal, state.dna.collected + (v.bpValue || 250));
      }
      p.digesting.splice(i, 1);
    }
  }

  p.radius += (p.targetRadius - p.radius) * Math.min(1, dt * 5.2);

  const count = pCfg.membranePoints;
  const wallDist = world.radius - distFromCenter;

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const wave =
      Math.sin(theta * 3 + state.time * pCfg.wobbleSpeed) * pCfg.wobbleAmplitude +
      Math.cos(theta * 5 - state.time * (pCfg.wobbleSpeed * 0.7)) * (pCfg.wobbleAmplitude * 0.5);

    let targetOffset = wave;

    if (wallDist < p.radius + 26) {
      const angleDiff = wrapAngle(theta - wallNormalAngle);
      const cosDiff = Math.cos(angleDiff);
      const proximity = Math.max(wallCompression, Math.max(0, 1 - (wallDist - p.radius * 0.85) / 26));
      if (cosDiff > 0) {
        targetOffset -= proximity * Math.pow(cosDiff, 1.4) * 0.30;
      }
      const sideFactor = Math.sin(angleDiff) * Math.sin(angleDiff);
      targetOffset += proximity * sideFactor * 0.16;
    }

    const stiffness = 92;
    const damping = 6.2;
    const force = (targetOffset - p.membraneOffsets[i]) * stiffness;
    p.membraneVel[i] += force * dt;
    p.membraneVel[i] *= Math.max(0, 1 - damping * dt);
    p.membraneOffsets[i] += p.membraneVel[i] * dt;
  }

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
