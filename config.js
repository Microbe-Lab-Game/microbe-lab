/**
 * config.js
 * WHAT: Single source of truth for all game settings, physics constants,
 *       camera behavior, pseudopod phagocytosis, stomach limits, and theme.
 * HOW:  Exported as a plain JavaScript object (`CONFIG`) imported by the
 *       simulation and renderer.
 * WHY:  Keeping numbers and colors out of the game logic lets us balance
 *       gameplay or wire up permanent upgrades in one place.
 */

export const CONFIG = {
  // World dimensions (large circular Petri dish)
  world: {
    radius: 1500,          // Total playable radius in world pixels
    wallSoftness: 120,     // Distance from rim where elastic push-back begins
    wallStiffness: 6.5,    // How firmly the Petri dish wall pushes the cell back
  },

  // Camera follow and dynamic zoom-out as the cell grows
  camera: {
    smoothing: 5.5,        // Higher = snappier follow; lower = floatier glide
    baseZoom: 1.0,         // Starting zoom level
    minZoom: 0.58,         // Furthest zoom out as the cell becomes large
    zoomSmoothing: 2.5,    // How smoothly the camera pulls back during growth
  },

  // Player single-cell physics & soft-body membrane tuning
  player: {
    baseRadius: 34,        // Resting radius at start
    maxRadius: 92,         // Maximum growth size in Slice 1B
    maxSpeed: 290,         // Top swimming speed in pixels per second
    acceleration: 620,     // Thrust force when dragging to steer
    drag: 2.8,             // Fluid resistance slowing the cell down in agar
    membranePoints: 32,    // Number of points forming the continuous circular hull
    stretchFactor: 0.28,   // How much the cell elongates into a teardrop at top speed
    wobbleAmplitude: 0.045,// Subtle resting organic breathing/undulation
    wobbleSpeed: 2.2,      // Speed of the gentle resting ripple
    ciliaCount: 44,        // Fine outer cilia bristles around the membrane
  },

  // Phagocytosis, pseudopod reach, stomach limit & digestion tuning
  food: {
    count: 65,             // Target number of drifting food microbes in the dish
    minRadius: 5,          // Smallest nutrient speck
    maxRadius: 10.5,       // Largest nutrient speck
    driftSpeed: 18,        // Gentle ambient swimming/drift speed
    grabRange: 28,         // Extra distance beyond membrane where cell can reach out (upgradeable)
    engulfDuration: 0.65,  // Seconds it takes the pseudopod to wrap and pull food inside
    digestDuration: 4.5,   // Seconds it takes an engulfed vacuole to dissolve
    baseStomachs: 1,       // Starting stomach capacity (upgradeable with +1)
    zoomStepPerStomach: 0.10, // Gain +1 stomach for every 0.10 zoom-out milestone
    growthPerMass: 0.085,  // How much radius is gained per unit of digested biomass
  },

  // 3-layer parallax ambient debris for microscope depth-of-field
  parallaxLayers: [
    {
      name: "deep_background",
      depth: 0.4,
      count: 90,
      minRadius: 1.5,
      maxRadius: 4.5,
      color: "rgba(180, 155, 110, 0.14)",
      driftSpeed: 6,
    },
    {
      name: "focal_plane",
      depth: 1.0,
      count: 110,
      minRadius: 1.0,
      maxRadius: 3.2,
      color: "rgba(210, 240, 230, 0.28)",
      driftSpeed: 12,
    },
    {
      name: "foreground_bokeh",
      depth: 1.35,
      count: 35,
      minRadius: 3.5,
      maxRadius: 9.0,
      color: "rgba(160, 220, 210, 0.09)",
      driftSpeed: 18,
    },
  ],

  // Swappable visual theme (default: Dark-Field Amber/Teal Agar)
  theme: {
    backgroundInner: "#18140d",
    backgroundOuter: "#050707",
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

    // Food microbes & digesting food vacuoles
    foodCore: "rgba(255, 230, 150, 0.92)",
    foodGlow: "rgba(235, 175, 80, 0.32)",
    foodStroke: "rgba(255, 215, 120, 0.65)",
    digestVacuoleRing: "rgba(255, 215, 130, 0.48)",
  },
};
