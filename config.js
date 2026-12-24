/**
 * config.js
 * WHAT: Single source of truth for all game settings, physics constants,
 *       camera behavior, parallax layers, and visual theme colors.
 * HOW:  Exported as a plain JavaScript object (`CONFIG`) imported by the
 *       simulation and renderer.
 * WHY:  Keeping numbers and colors out of the game logic lets us balance
 *       gameplay or swap entire "disease dish" aesthetics in one place.
 */

export const CONFIG = {
  // World dimensions (large circular Petri dish)
  world: {
    radius: 1500,          // Total playable radius in world pixels
    wallSoftness: 120,     // Distance from rim where elastic push-back begins
    wallStiffness: 6.5,    // How firmly the Petri dish wall pushes the cell back
  },

  // Camera follow and framing settings
  camera: {
    smoothing: 5.5,        // Higher = snappier follow; lower = floatier glide
    baseZoom: 1.0,         // Starting zoom level (will smoothly zoom out as cell grows)
  },

  // Player single-cell physics & soft-body membrane tuning
  player: {
    baseRadius: 34,        // Resting radius when stationary
    maxSpeed: 290,         // Top swimming speed in pixels per second
    acceleration: 620,     // Thrust force when dragging to steer
    drag: 2.8,             // Fluid resistance slowing the cell down in agar
    membranePoints: 32,    // Number of points forming the continuous circular hull
    stretchFactor: 0.28,   // How much the cell elongates into a teardrop at top speed
    wobbleAmplitude: 0.045,// Subtle resting organic breathing/undulation
    wobbleSpeed: 2.2,      // Speed of the gentle resting ripple
    ciliaCount: 44,        // Fine outer cilia bristles around the membrane
  },

  // 3-layer parallax ambient debris for microscope depth-of-field
  parallaxLayers: [
    {
      name: "deep_background",
      depth: 0.4,          // Moves slower than the camera (far below the focal plane)
      count: 90,
      minRadius: 1.5,
      maxRadius: 4.5,
      color: "rgba(180, 155, 110, 0.14)",
      driftSpeed: 6,
    },
    {
      name: "focal_plane",
      depth: 1.0,          // Moves 1:1 with the player's Petri dish plane
      count: 110
