/**
 * config.js
 * WHAT: Single source of truth for all game settings, microscope magnification
 *       tiers, player/enemy cell physics, chipping combat, immune boost,
 *       phagocytosis, stomach limits, and visual themes.
 * HOW:  Exported as a plain JavaScript object (`CONFIG`).
 * WHY:  Keeping numbers and colors in one place lets us define new disease
 *       levels (e.g., Virus at x800 vs. Parasite at x200) with zero code edits.
 */

export const CONFIG = {
  // World dimensions (large circular Petri dish)
  world: {
    radius: 1600,
    wallSoftness: 120,
    wallStiffness: 6.5,
  },

  // Microscope magnification ladder & discrete step-zoom settings
  microscope: {
    // Available real-world objective magnifications from highest to lowest
    magnifications: [800, 400, 200, 100, 50, 20, 10],
    // Level theme starting point (0 = x800 Virus, 2 = x200 Parasite, etc.)
    startMagIndex: 2,          // Default: x200
    // Lowest index allowed to zoom out to (e.g., 6 = x10)
    maxZoomOutIndex: 6,
    // Relative world zoom factor per step down in magnification
    zoomRatioPerStep: 0.68,
    // Diameter growth multiplier that triggers a zoom-out step
    zoomOutTriggerRatio: 1.55,
    // Diameter shrink multiplier (below tier baseline) that zooms back in
    zoomInTriggerRatio: 0.82,
    zoomSmoothing: 4.5,
  },

  camera: {
    smoothing: 5.5,
    baseZoom: 1.0,
  },

  // Player single-cell physics (40px radius = 80px starting diameter)
  player: {
    baseRadius: 40,
    minRadius: 24,
    maxRadius: 190,
    maxSpeed: 280,
    acceleration: 610,
    drag: 2.8,
    membranePoints: 32,
    stretchFactor: 0.26,
    wobbleAmplitude: 0.045,
    wobbleSpeed: 2.2,
    ciliaCount: 44,
    // Immune response retreat boost when chipped by a larger cell
    immuneBoostDuration: 1.15,
    immuneBoostMultiplier: 1.55,
    hitCooldown: 1.35,
    knockbackSpeed: 240,
    damageRadiusLoss: 5.5,
  },

  // Phagocytosis, pseudopod reach, stomach limit & digestion tuning
  food: {
    count: 70,
    minRadius: 5.5,
    maxRadius: 11.5,
    driftSpeed: 16,
    grabRange: 30,
    engulfDuration: 0.78,
    digestDuration: 4.2,
    baseStomachs: 1,
    growthPerMass: 0.095,
  },

  // Other cell microbes (same aesthetic as player, varied sizes/colors)
  enemies: {
    count: 9,
    minRadius: 22,             // Smaller cells you can chip down & eat
    maxRadius: 72,             // Larger cells that can chip away at you
    edibleRadius: 16,          // Once chipped below this, they can be engulfed
    chipDamage: 5.5,           // Radius lost per bump by the smaller cell
    chipCooldown: 0.55,        // Brief spacing between consecutive chips
    patrolSpeed: 42,           // Much calmer cruising speed
    chaseSpeed: 115,           // Slower & fairer hunting speed
    fleeSpeed: 105,            // Smaller cells try to drift away when chipped
    acceleration: 190,
    detectRange: 250,
    loseRange: 380,
    knockbackSpeed: 190,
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

  // Swappable visual theme: Dark-Field Pond Water
  theme: {
    backgroundInner: "#0b1322",
    backgroundOuter: "#020408",
    eyepieceVignette: "rgba(1, 2, 5, 0.78)",
    dishRimStroke: "rgba(165, 215, 250, 0.30)",
    dishRimGlow: "rgba(85, 150, 210, 0.14)",

    // Player cell palette
    cellCoreGlow: "rgba(125, 220, 225, 0.24)",
    cellEdgeFill: "rgba(45, 115, 145, 0.16)",
    cellMembraneStroke: "rgba(225, 248, 255, 0.88)",
    cellCiliaStroke: "rgba(205, 235, 255, 0.30)",
    nucleusGlow: "rgba(170, 238, 255, 0.82)",
    nucleusCore: "rgba(245, 252, 255, 0.96)",
    granuleColor: "rgba(200, 235, 250, 0.45)",
    vacuoleStroke: "rgba(180, 230, 250, 0.34)",
    immuneBoostGlow: "rgba(120, 245, 255, 0.75)",

    // Varied enemy cell palettes (same aesthetic as player, distinct tints)
    enemyPalettes: [
      {
        coreGlow: "rgba(235, 185, 110, 0.22)",
        edgeFill: "rgba(130, 88, 42, 0.16)",
        membraneStroke: "rgba(255, 228, 175, 0.82)",
        ciliaStroke: "rgba(255, 220, 165, 0.28)",
        nucleusGlow: "rgba(255, 200, 120, 0.78)",
        nucleusCore: "rgba(255, 248, 225, 0.95)",
      },
      {
        coreGlow: "rgba(215, 130, 175, 0.22)",
        edgeFill: "rgba(115, 48, 85, 0.16)",
        membraneStroke: "rgba(250, 198, 225, 0.82)",
        ciliaStroke: "rgba(245, 185, 218, 0.28)",
        nucleusGlow: "rgba(240, 155, 200, 0.78)",
        nucleusCore: "rgba(255, 238, 248, 0.95)",
      },
      {
        coreGlow: "rgba(175, 210, 115, 0.22)",
        edgeFill: "rgba(82, 112, 46, 0.16)",
        membraneStroke: "rgba(222, 245, 185, 0.82)",
        ciliaStroke: "rgba(210, 235, 170, 0.28)",
        nucleusGlow: "rgba(195, 230, 130, 0.78)",
        nucleusCore: "rgba(248, 255, 230, 0.95)",
      },
      {
        coreGlow: "rgba(165, 150, 235, 0.22)",
        edgeFill: "rgba(74, 62, 135, 0.16)",
        membraneStroke: "rgba(214, 205, 255, 0.82)",
        ciliaStroke: "rgba(200, 190, 248, 0.28)",
        nucleusGlow: "rgba(185, 170, 250, 0.78)",
        nucleusCore: "rgba(242, 238, 255, 0.95)",
      },
    ],

    // Food & vacuoles
    foodCore: "rgba(255, 224, 142, 0.94)",
    foodGlow: "rgba(228, 165, 72, 0.30)",
    foodStroke: "rgba(255, 238, 180, 0.65)",
    digestVacuoleRing: "rgba(230, 240, 255, 0.44)",
    digestHues: [
      "rgba(245, 195, 95, 0.92)",
      "rgba(135, 215, 125, 0.90)",
      "rgba(225, 125, 105, 0.90)",
      "rgba(190, 215, 105, 0.90)",
    ],
  },
};
