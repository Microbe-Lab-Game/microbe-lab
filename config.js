/**
 * config.js
 * WHAT: Single source of truth for all game settings, microscope magnification
 *       tiers, volume-based growth, relative enemy scaling, chipping combat,
 *       immune boost, Growth Accelerator molecules, the 18-mutation roster,
 *       disease-themed level presets (one fixed organism per dish), and
 *       visual themes.
 * HOW:  Exported as a plain JavaScript object (`CONFIG`).
 * WHY:  Keeping numbers, colors, presets, and mutations in one place lets us
 *       balance gameplay or add disease-themed levels without editing game logic.
 */

export const CONFIG = {
  // World dimensions (large circular Petri dish)
  world: {
    radius: 1800,
    wallSoftness: 28,          // Thin cushion so the cell can swim right up to the glass rim
    wallStiffness: 12.0,       // Firmer, crisp rim rebound when pressed against the edge
  },

  // Microscope magnification ladder & discrete step-zoom settings
  microscope: {
    magnifications: [800, 400, 200, 100, 50, 20, 10],
    startMagIndex: 2,          // Default: x200 (0 = x800 Virus, 2 = x200 Parasite)
    maxZoomOutIndex: 6,
    zoomRatioPerStep: 0.68,
    zoomOutTriggerRatio: 1.55,
    zoomInTriggerRatio: 0.82,
    zoomSmoothing: 4.5,
  },

  camera: {
    smoothing: 5.5,
    baseZoom: 1.0,
  },

  // Disease-themed level presets for the Start Screen (one consistent organism per dish)
  presets: [
    {
      id: "virus",
      name: "Coronavirus (SARS-CoV-2)",
      subtitle: "2D spiked lipid envelope • RNA • x800",
      badge: "RNA",
      accent: "#7df9ff",
      enemyFamily: "virus",
      fixedShape: "spherical",
      startMagIndex: 0,        // Starts zoomed in at x800
      dnaType: "RNA",
      dnaGoal: 3000,
      enemyCount: 16,
      largerSpawnChance: 0.52,
      foodCount: 80,
      themeOverrides: {
        backgroundInner: "#0a1628",
        dishRimStroke: "rgba(130, 235, 255, 0.34)",
        dishRimGlow: "rgba(70, 185, 230, 0.16)",
      },
    },
    {
      id: "bacteria",
      name: "Staph. aureus",
      subtitle: "Double-walled cocci colonies • DNA • x400",
      badge: "DNA",
      accent: "#a8ff8a",
      enemyFamily: "bacteria",
      fixedShape: "cocci",
      startMagIndex: 1,        // Starts at x400
      dnaType: "DNA",
      dnaGoal: 4500,
      enemyCount: 14,
      largerSpawnChance: 0.54,
      foodCount: 78,
      themeOverrides: {
        backgroundInner: "#0c1814",
        dishRimStroke: "rgba(165, 245, 175, 0.30)",
        dishRimGlow: "rgba(85, 190, 110, 0.14)",
      },
    },
    {
      id: "parasite",
      name: "Giardia duodenalis",
      subtitle: "Twin-nuclei teardrop trophozoites • DNA • x200",
      badge: "DNA",
      accent: "#7ef0c8",
      enemyFamily: "parasite",
      fixedShape: "giardia",
      startMagIndex: 2,        // Classic x200 start
      dnaType: "DNA",
      dnaGoal: 6000,
      enemyCount: 13,
      largerSpawnChance: 0.56,
      foodCount: 75,
      themeOverrides: {
        backgroundInner: "#0b1322",
        dishRimStroke: "rgba(165, 215, 250, 0.30)",
        dishRimGlow: "rgba(85, 150, 210, 0.14)",
      },
    },
    {
      id: "zen",
      name: "Zen Observation",
      subtitle: "Relaxed free-swim • No boss",
      badge: "FREE",
      accent: "#ffd88a",
      enemyFamily: "bacteria",
      fixedShape: "cocci",
      startMagIndex: 2,
      dnaType: "DNA",
      dnaGoal: 0,              // 0 = endless observation mode
      enemyCount: 8,
      largerSpawnChance: 0.25,
      foodCount: 95,
      themeOverrides: {
        backgroundInner: "#101720",
        dishRimStroke: "rgba(220, 225, 195, 0.28)",
        dishRimGlow: "rgba(155, 175, 145, 0.12)",
      },
    },
  ],

  // Player single-cell physics (40px radius = 80px starting diameter)
  player: {
    baseRadius: 40,
    minRadius: 24,
    maxRadius: 108,            // 216px max diameter (below 138px-radius apex enemies)
    maxSpeed: 360,
    acceleration: 820,
    drag: 2.8,
    membranePoints: 32,
    stretchFactor: 0.26,
    wobbleAmplitude: 0.045,
    wobbleSpeed: 2.2,
    ciliaCount: 44,
    // Immune response retreat boost when chipped by a larger cell
    immuneBoostDuration: 1.15,
    immuneBoostMultiplier: 1.55,
    hitCooldown: 1.25,
    knockbackSpeed: 260,
    damageRadiusLoss: 0.11,
  },

  // Phagocytosis, pseudopod reach, stomach limit & volume-based digestion tuning
  food: {
    count: 75,
    minRadius: 5.5,
    maxRadius: 11.5,
    driftSpeed: 18,
    grabRange: 30,
    engulfDuration: 0.72,
    digestDuration: 4.2,
    baseStomachs: 1,
    volumeGainScale: 0.95,
  },

  // Growth Accelerator molecules that trigger the 3-card mutation picker
  accelerator: {
    maxActive: 2,              // Up to 2 drifting molecules in the dish at once
    respawnDelay: 11.0,        // Seconds between new spawns when below maxActive
    radius: 13,
    driftSpeed: 24,
    grabPadding: 14,
  },

  // 18 stackable mutations across Visual, Digestion, and Defense categories
  mutations: [
    // --- Structural & Visual ---
    {
      id: "extra_flagella",
      name: "Extra Flagella",
      category: "Visual",
      icon: "〰️",
      desc: "+1 trailing flagellum, higher swim speed & thrust.",
      maxStacks: 4,
    },
    {
      id: "dense_cilia",
      name: "Dense Cilia Fringe",
      category: "Visual",
      icon: "✳️",
      desc: "Denser rippling outer cilia for snappier turns & acceleration.",
      maxStacks: 4,
    },
    {
      id: "double_wall",
      name: "Reinforced Wall",
      category: "Visual",
      icon: "🛡️",
      desc: "Thicker luminous double membrane; reduces damage from bigger cells.",
      maxStacks: 4,
    },
    {
      id: "spiked_ectoplasm",
      name: "Spiked Ectoplasm",
      category: "Visual",
      icon: "✴️",
      desc: "Translucent membrane micro-spikes boost flank damage & reduce hits taken.",
      maxStacks: 4,
    },
    {
      id: "mito_bloom",
      name: "Mitochondrial Bloom",
      category: "Visual",
      icon: "🫘",
      desc: "Extra glowing mitochondria inside; steady boost to top speed.",
      maxStacks: 4,
    },
    {
      id: "er_ribbons",
      name: "ER Ribbon Network",
      category: "Visual",
      icon: "🧬",
      desc: "Folded cytoskeletal ribbons around the nucleus; faster digestion.",
      maxStacks: 4,
    },
    {
      id: "biolum_core",
      name: "Bioluminescent Core",
      category: "Visual",
      icon: "✨",
      desc: "Brighter nucleus halo that gently pulls nearby food closer.",
      maxStacks: 3,
    },
    {
      id: "chromatic_shift",
      name: "Chromatic Shift",
      category: "Visual",
      icon: "🫧",
      desc: "Iridescent cyan-violet sheen that makes smaller cells flee sooner.",
      maxStacks: 3,
    },

    // --- Digestion & Phagocytosis ---
    {
      id: "pseudopod_reach",
      name: "Pseudopod Reach",
      category: "Digestion",
      icon: "🤲",
      desc: "Wider grab ring so your U-shaped cup snares prey from further away.",
      maxStacks: 4,
    },
    {
      id: "cytokine_cloud",
      name: "Cytokine Cloud",
      category: "Defense",
      icon: "🫧",
      desc: "Periodically secretes a cloud of cytokine spores that weaken nearby enemies.",
      maxStacks: 4,
    },

    {
      id: "hyper_enzymes",
      name: "Hyperactive Enzymes",
      category: "Digestion",
      icon: "⚗️",
      desc: "Extra wandering enzyme motes that dissolve prey much faster.",
      maxStacks: 4,
    },
    {
      id: "extra_vacuole",
      name: "Extra Stomach Slot",
      category: "Digestion",
      icon: "⭕",
      desc: "+1 bonus vacuole slot immediately.",
      maxStacks: 3,
    },
    {
      id: "metabolic_eff",
      name: "Metabolic Efficiency",
      category: "Digestion",
      icon: "📈",
      desc: "Gain more biomass volume from every bite of food or enemy.",
      maxStacks: 4,
    },
    {
      id: "acidic_breakdown",
      name: "Acidic Breakdown",
      category: "Digestion",
      icon: "🧪",
      desc: "Enemies become edible at a larger relative size.",
      maxStacks: 3,
    },

    // --- Defense & Survival ---
    {
      id: "immune_plus",
      name: "Adrenaline Cytokine",
      category: "Defense",
      icon: "⚡",
      desc: "Longer, faster cyan immune retreat boost when chipped.",
      maxStacks: 4,
    },
    {
      id: "elastic_rebound",
      name: "Elastic Rebound",
      category: "Defense",
      icon: "🫧",
      desc: "Stronger knockback against smaller enemies & softer hits taken.",
      maxStacks: 3,
    },
    {
      id: "adaptive_recovery",
      name: "Adaptive Recovery",
      category: "Defense",
      icon: "💚",
      desc: "Slowly regrow lost radius while actively digesting prey.",
      maxStacks: 3,
    },
    {
      id: "chemo_sense",
      name: "Chemo-Sense Pulse",
      category: "Defense",
      icon: "🧭",
      desc: "Membrane thickens and glows gently toward the nearest molecule.",
      maxStacks: 2,
    },
  ],

  // Other cell microbes — scaled dynamically relative to player size
  enemies: {
    count: 14,
    largerSpawnChance: 0.56,
    minScaleVsPlayer: 0.45,
    maxScaleVsPlayer: 1.85,
    maxAbsoluteRadius: 138,    // Larger than player maxRadius (108) so apex enemies require flanking
    edibleRatio: 0.62,
    chipFraction: 0.14,
    chipCooldown: 0.52,
    patrolSpeed: 72,
    chaseSpeed: 190,
    fleeSpeed: 158,
    acceleration: 315,
    detectRange: 300,
    loseRange: 450,
    knockbackSpeed: 210,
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
    enzymeColor: "rgba(180, 255, 230, 0.95)",
    acceleratorCore: "rgba(215, 255, 245, 0.96)",
    acceleratorGlow: "rgba(95, 245, 210, 0.42)",
    acceleratorStroke: "rgba(165, 255, 235, 0.9)",

    // Varied enemy cell palettes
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
