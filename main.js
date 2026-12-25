/**
 * main.js
 * WHAT: Entry point that connects config, simulation, input, renderer, audio,
 *       the disease-preset Start Screen, the 3-card Growth Accelerator
 *       mutation picker UI, and the DNA/RNA Code-Breaker mini-game overlay.
 * HOW:  Sizes the canvas for high-DPI mobile displays, unlocks Web Audio on
 *       preset selection, merges the selected preset into an active config
 *       without mutating base CONFIG, adds mute & menu buttons, and runs the loop.
 * WHY:  Keeping UI overlays in lightweight HTML/CSS makes touch targets crisp
 *       and effortless on phones and tablets while keeping `simulation.js` pure.
 */

import { CONFIG } from "./config.js";
import { createInitialState, updateSimulation, applyMutation } from "./simulation.js";
import { createInputHandler } from "./input.js";
import { renderFrame } from "./renderer.js";
import { createAudioEngine } from "./audio.js";
import { createCodeBreaker } from "./codebreaker.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("hud-status");

let viewW = window.innerWidth;
let viewH = window.innerHeight;

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;

  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

resizeCanvas();
window.addEventListener("resize", resizeCanvas);

// Build a per-run config from the chosen preset without mutating CONFIG
function buildPresetConfig(preset) {
  if (!preset) return CONFIG;
  return {
    ...CONFIG,
    activePreset: preset,
    microscope: {
      ...CONFIG.microscope,
      startMagIndex: preset.startMagIndex ?? CONFIG.microscope.startMagIndex,
    },
    food: {
      ...CONFIG.food,
      count: preset.foodCount ?? CONFIG.food.count,
    },
    enemies: {
      ...CONFIG.enemies,
      count: preset.enemyCount ?? CONFIG.enemies.count,
      largerSpawnChance:
        preset.largerSpawnChance ?? CONFIG.enemies.largerSpawnChance,
    },
    theme: {
      ...CONFIG.theme,
      ...(preset.themeOverrides || {}),
    },
  };
}

let activeConfig = buildPresetConfig(CONFIG.presets?.[1] || null);
let state = createInitialState(activeConfig);
let gameStarted = false;

const inputHandler = createInputHandler(canvas);
const audio = createAudioEngine();

const codeBreaker = createCodeBreaker({
  onSound: (evt) => {
    state.soundEvents.push(evt);
    audio.update(state, 0.016);
  },
  onComplete: () => {
    state.mode = "cured";
    showStartScreen();
  },
});

// Subtle translucent mute/unmute button in the top-right corner
const muteBtn = document.createElement("button");
muteBtn.textContent = "🔊";
muteBtn.setAttribute("aria-label", "Toggle sound");
Object.assign(muteBtn.style, {
  position: "fixed",
  top: "14px",
  right: "14px",
  width: "36px",
  height: "36px",
  borderRadius: "50%",
  border: "1px solid rgba(180, 225, 245, 0.3)",
  background: "rgba(10, 20, 35, 0.45)",
  color: "rgba(220, 242, 255, 0.9)",
  fontSize: "16px",
  lineHeight: "1",
  cursor: "pointer",
  zIndex: "80",
  backdropFilter: "blur(4px)",
});
muteBtn.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  const isMuted = audio.toggleMute();
  muteBtn.textContent = isMuted ? "🔇" : "🔊";
});
document.body.appendChild(muteBtn);

// Subtle menu button to return to the Start Screen and switch presets
const menuBtn = document.createElement("button");
menuBtn.textContent = "☰";
menuBtn.setAttribute("aria-label", "Change level");
Object.assign(menuBtn.style, {
  position: "fixed",
  top: "14px",
  right: "58px",
  width: "36px",
  height: "36px",
  borderRadius: "50%",
  border: "1px solid rgba(180, 225, 245, 0.3)",
  background: "rgba(10, 20, 35, 0.45)",
  color: "rgba(220, 242, 255, 0.9)",
  fontSize: "15px",
  lineHeight: "1",
  cursor: "pointer",
  zIndex: "80",
  backdropFilter: "blur(4px)",
  display: "none",
});
menuBtn.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  showStartScreen();
});
document.body.appendChild(menuBtn);

// Inject compact CSS for both Start Screen and 3-card Mutation Picker
const styleEl = document.createElement("style");
styleEl.textContent = `
  .ml-overlay {
    position: fixed;
    inset: 0;
    display: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding: 20px;
    background: rgba(3, 8, 16, 0.76);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    z-index: 50;
  }
  .ml-overlay.open {
    display: flex;
  }
  .ml-title {
    color: rgba(220, 250, 255, 0.96);
    font-size: 20px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  .ml-subtitle {
    color: rgba(165, 215, 232, 0.76);
    font-size: 12px;
    margin-top: -8px;
    margin-bottom: 6px;
    text-align: center;
  }
  .ml-cards {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    max-width: 360px;
  }
  @media (min-width: 720px) {
    .ml-cards {
      flex-direction: row;
      max-width: 760px;
    }
  }
  .ml-card {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 15px 16px;
    border-radius: 14px;
    border: 1px solid rgba(155, 230, 245, 0.28);
    background: rgba(12, 26, 44, 0.88);
    color: rgba(232, 248, 255, 0.95);
    text-align: left;
    cursor: pointer;
    transition: transform 0.12s ease, border-color 0.12s ease, background 0.12s ease;
    touch-action: manipulation;
  }
  .ml-card:active {
    transform: scale(0.97);
    border-color: rgba(130, 250, 230, 0.85);
    background: rgba(18, 42, 66, 0.94);
  }
  .ml-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .ml-icon {
    font-size: 20px;
    line-height: 1;
  }
  .ml-badge {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(120, 225, 240, 0.16);
    color: rgba(175, 240, 250, 0.95);
  }
  .ml-badge.cat-Visual {
    background: rgba(155, 195, 255, 0.16);
    color: rgba(190, 220, 255, 0.95);
  }
  .ml-badge.cat-Digestion {
    background: rgba(115, 240, 195, 0.15);
    color: rgba(165, 250, 220, 0.95);
  }
  .ml-badge.cat-Defense {
    background: rgba(250, 200, 120, 0.16);
    color: rgba(255, 225, 165, 0.95);
  }
  .ml-name {
    font-size: 15px;
    font-weight: 600;
    color: rgba(240, 252, 255, 0.98);
  }
  .ml-meta {
    font-size: 11px;
    color: rgba(145, 225, 235, 0.8);
  }
  .ml-desc {
    font-size: 12px;
    line-height: 1.4;
    color: rgba(205, 230, 242, 0.8);
  }
`;
document.head.appendChild(styleEl);

// --- Start Screen Overlay ---
const startOverlayEl = document.createElement("div");
startOverlayEl.className = "ml-overlay open";
startOverlayEl.innerHTML = `
  <div class="ml-title">Microbe Lab</div>
  <div class="ml-subtitle">Select a culture to begin observation</div>
  <div class="ml-cards" id="preset-cards-container"></div>
`;
document.body.appendChild(startOverlayEl);

const presetContainer = startOverlayEl.querySelector("#preset-cards-container");

function renderPresetCards() {
  presetContainer.innerHTML = "";
  const presets = CONFIG.presets || [];
  for (const preset of presets) {
    const btn = document.createElement("button");
    btn.className = "ml-card";
    btn.type = "button";
    btn.style.borderColor = `${preset.accent}55`;
    const goalText =
      preset.dnaGoal > 0
        ? `Goal: ${preset.dnaGoal.toLocaleString()} ${preset.dnaType} bp`
        : "Endless observation • No boss";
    btn.innerHTML = `
      <div class="ml-card-top">
        <span class="ml-name">${preset.name}</span>
        <span class="ml-badge" style="color:${preset.accent}; background:${preset.accent}22;">${preset.badge}</span>
      </div>
      <div class="ml-meta">${goalText}</div>
      <div class="ml-desc">${preset.subtitle}</div>
    `;
    btn.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      audio.unlock();
      startPreset(preset);
    });
    presetContainer.appendChild(btn);
  }
}

function startPreset(preset) {
  activeConfig = buildPresetConfig(preset);
  state = createInitialState(activeConfig);
  gameStarted = true;
  pickerVisible = false;
  mutationOverlayEl.classList.remove("open");
  codeBreaker.close();
  startOverlayEl.classList.remove("open");
  menuBtn.style.display = "block";
  if (statusEl) {
    statusEl.textContent = preset.name;
  }
  lastTime = performance.now();
}

function showStartScreen() {
  gameStarted = false;
  pickerVisible = false;
  mutationOverlayEl.classList.remove("open");
  codeBreaker.close();
  startOverlayEl.classList.add("open");
  menuBtn.style.display = "none";
  if (statusEl) {
    statusEl.textContent = "Microbe Lab";
  }
}

renderPresetCards();

// --- 3-Card Mutation Picker Overlay ---
const mutationOverlayEl = document.createElement("div");
mutationOverlayEl.className = "ml-overlay";
mutationOverlayEl.innerHTML = `
  <div class="ml-title" style="font-size:16px;">Growth Accelerator</div>
  <div class="ml-subtitle">Choose a mutation to evolve</div>
  <div class="ml-cards" id="mut-cards-container"></div>
`;
document.body.appendChild(mutationOverlayEl);

const cardsContainer = mutationOverlayEl.querySelector("#mut-cards-container");
let pickerVisible = false;

function showMutationPicker(choices) {
  cardsContainer.innerHTML = "";
  for (const c of choices) {
    const btn = document.createElement("button");
    btn.className = "ml-card";
    btn.type = "button";
    btn.innerHTML = `
      <div class="ml-card-top">
        <span class="ml-icon">${c.icon || "🧬"}</span>
        <span class="ml-badge cat-${c.category}">${c.category}</span>
      </div>
      <div class="ml-name">${c.name}</div>
      <div class="ml-meta">Lv ${c.currentLevel} → ${c.currentLevel + 1}</div>
      <div class="ml-desc">${c.desc}</div>
    `;
    btn.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      audio.unlock();
      applyMutation(state, c.id);
      hideMutationPicker();
    });
    cardsContainer.appendChild(btn);
  }
  mutationOverlayEl.classList.add("open");
  pickerVisible = true;
}

function hideMutationPicker() {
  mutationOverlayEl.classList.remove("open");
  pickerVisible = false;
  lastTime = performance.now();
}

if (statusEl) {
  statusEl.textContent = "Microbe Lab";
}

let lastTime = performance.now();

function loop(now) {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05);

  if (gameStarted) {
    updateSimulation(state, inputHandler.state, activeConfig, dt);
    audio.update(state, dt);

    if (state.mutationPicker.active && !pickerVisible) {
      showMutationPicker(state.mutationPicker.choices);
    } else if (!state.mutationPicker.active && pickerVisible) {
      hideMutationPicker();
    }

    if (state.mode === "dna_breaker" && !codeBreaker.isActive()) {
      codeBreaker.open(state);
    }
  }

  renderFrame(ctx, viewW, viewH, state, activeConfig);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
