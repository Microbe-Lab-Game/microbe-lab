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
      y:
