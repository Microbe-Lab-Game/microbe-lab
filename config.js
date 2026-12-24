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
      count: 110,
      minRadius: 1.0,
      maxRadius: 3.2,
      color: "rgba(210, 240, 230, 0.28)",
      driftSpeed: 12,
    },
    {
      name: "foreground_bokeh",
      depth: 1.35,         // Moves faster than the camera (floating close to the lens)
      count: 35,
      minRadius: 3.5,
      maxRadius: 9.0,
      color: "rgba(160, 220, 210, 0.09)",
      driftSpeed: 18,
    },
  ],

  // Swappable visual theme (default: Dark-Field Amber/Teal Agar)
  theme: {
    backgroundInner: "#18140d",     // Warm subtle amber center
    backgroundOuter: "#050707",     // Deep dark-field rim
    eyepieceVignette: "rgba(0, 0, 0, 0.72)",
    dishRimStroke: "rgba(170, 220, 210, 0.32)",
    dishRimGlow: "rgba(120, 200, 185, 0.12)",

    // Player protozoan cell palette
    cellCoreGlow: "rgba(175, 245, 235, 0.26)",
    cellEdgeFill: "rgba(110, 195, 185, 0.10)",
    cellMembraneStroke: "rgba(205, 255, 245, 0.80)",
    cellCiliaStroke: "rgba(195, 245, 235, 0.28)",
    nucleusGlow: "rgba(210, 255, 240, 0.88)",
    nucleusCore: "rgba(255, 250, 220, 0.95)",
    granuleColor: "rgba(220, 245, 230, 0.45)",
    vacuoleStroke: "rgba(190, 245, 235, 0.32)",
  },
};
