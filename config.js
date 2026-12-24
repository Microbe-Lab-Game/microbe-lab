/**
 * config.js
 * WHAT: Single source of truth for all game settings, physics constants,
 *       camera behavior, pseudopod phagocytosis, stomach limits, predators,
 *       and visual theme.
 * HOW:  Exported as a plain JavaScript object (`CONFIG`) imported by the
 *       simulation and renderer.
 * WHY:  Keeping numbers and colors out of the game logic lets us balance
 *       gameplay or swap entire "microscope" aesthetics in one place.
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
    maxRadius: 92,         // Maximum growth size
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
    grabRange: 28,         // Extra distance beyond membrane where cell can reach out
    engulfDuration: 0.78,  // Seconds it takes the membrane to envelop and draw food in
    digestDuration: 4.5,   // Seconds it takes an engulfed vacuole to dissolve
    baseStomachs: 1,       // Starting stomach capacity
    zoomStepPerStomach: 0.10, // Gain +1 stomach for every 0.10 zoom-out milestone
    growthPerMass: 0.085,  // How much radius is gained per unit of digested biomass
  },

  // Slice 2: Hostile predator microbes
  predators: {
    count: 6,              // Number of patrolling predators in the dish
    minRadius: 42,         // Slightly larger than starting player
    maxRadius: 68,         // Heavy macro-predators
    patrolSpeed: 68,       // Lazy cruising speed
    chaseSpeed: 215,       // Hunting speed (slower than player's 290 top speed!)
    acceleration: 340,     // Turn/lunge force when hunting
    detectRange: 310,      // Distance at which predator spots the player
    loseRange: 490,        // Distance at which predator breaks off the chase
    damageRadiusLoss: 4.5, // Biomass (radius) lost on a predator bite
    hitCooldown: 1.4,      // Invulnerability window after taking a hit (seconds)
    knockbackSpeed: 260,   // Recoil velocity when bumped by a predator
  },

  // 3-layer parallax ambient debris for dark-field depth-of-field
  parallaxLayers: [
    {
      name: "deep_background",
      depth: 0.38,
      count: 85,
      minRadius: 2.2,
      maxRadius: 6.5,
      color: "rgba(95, 130, 175, 0.14)",
      driftSpeed: 5,
    },
    {
      name: "focal_plane",
      depth: 1.0,
      count: 115,
      minRadius: 1.0,
      maxRadius: 3.0,
      color: "rgba(215, 238, 255, 0.26)",
      driftSpeed: 11,
    },
    {
      name: "foreground_bokeh",
      depth: 1.38,
      count: 34,
      minRadius: 5.0,
      maxRadius: 13.0,
      color: "rgba(130, 190, 220, 0.08)",
      driftSpeed: 16,
    },
  ],

  // Swappable visual theme: Dark-Field Pond Water (Indigo-Black + Rim Light)
  theme: {
    backgroundInner: "#0b1322",
    backgroundOuter: "#020408",
    eyepieceVignette: "rgba(1, 2, 5, 0.78)",
    dishRimStroke: "rgba(165, 215, 250, 0.30)",
    dishRimGlow: "rgba(85, 150, 210, 0.14)",

    // Player cell palette (translucent blue-teal with crisp bright dark-field rim)
    cellCoreGlow: "rgba(125, 220, 225, 0.24)",
    cellEdgeFill: "rgba(45, 115, 145, 0.16)",
    cellMembraneStroke: "rgba(225, 248, 255, 0.88)",
    cellCiliaStroke: "rgba(205, 235, 255, 0.30)",
    nucleusGlow: "rgba(170, 238, 255, 0.82)",
    nucleusCore: "rgba(245, 252, 255, 0.96)",
    granuleColor: "rgba(200, 235, 250, 0.45)",
    vacuoleStroke: "rgba(180, 230, 250, 0.34)",

    // Predator microbe palette (crimson-amber danger contrast)
    predatorCoreGlow: "rgba(235, 88, 72, 0.30)",
    predatorEdgeFill: "rgba(115, 28, 36, 0.24)",
    predatorMembraneStroke: "rgba(255, 165, 130, 0.86)",
    predatorNucleusGlow: "rgba(255, 110, 75, 0.85)",
    predatorNucleusCore: "rgba(255, 235, 195, 0.96)",

    // Varied organic food & ingested vacuole hues (amber, algae green, crimson)
    foodCore: "rgba(255, 224, 142, 0.94)",
    foodGlow: "rgba(228, 165, 72, 0.30)",
    foodStroke: "rgba(255, 238, 180, 0.65)",
    digestVacuoleRing: "rgba(230, 240, 255, 0.44)",
    digestHues: [
      "rgba(245, 195, 95, 0.92)",  // Golden diatom
      "rgba(135, 215, 125, 0.90)", // Symbiotic algae green
      "rgba(225, 125, 105, 0.90)", // Ochre/crimson particle
      "rgba(190, 215, 105, 0.90)", // Olive spore
    ],
  },
};
