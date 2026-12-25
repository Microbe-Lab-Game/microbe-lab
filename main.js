/**
 * main.js
 * WHAT: Entry point that connects config, simulation, input, renderer, audio,
 *       and the thumb-friendly 3-card Growth Accelerator mutation picker UI.
 * HOW:  Sizes the canvas for high-DPI mobile displays, unlocks Web Audio on
 *       first touch, adds a subtle mute toggle, renders the 3-card mutation
 *       overlay when `state.mutationPicker.active` is true, and runs the loop.
 * WHY:  Keeping UI overlays in lightweight HTML/CSS makes touch targets crisp
 *       and effortless on phones and tablets while keeping `simulation.js` pure.
 */

import { CONFIG } from "./config.js";
import { createInitialState, updateSimulation, applyMutation } from "./simulation.js";
import { createInputHandler } from "./input.js";
import { renderFrame } from "./renderer.js";
import { createAudioEngine } from "./audio.js";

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

const state = createInitialState(CONFIG);
const inputHandler = createInputHandler(canvas);
const audio = createAudioEngine();

// Unlock Web Audio on the very first touch or click (required on mobile browsers)
window.addEventListener("pointerdown", () => audio.unlock(), { once: true });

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
  zIndex: "20",
  backdropFilter: "blur(4px)",
});
muteBtn.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  const isMuted = audio.toggleMute();
  muteBtn.textContent = isMuted ? "🔇" : "🔊";
});
document.body.appendChild(muteBtn);

// Inject compact CSS for the 3-card mutation picker overlay
const styleEl = document.createElement("style");
styleEl.textContent = `
  #mutation-overlay {
    position: fixed;
    inset: 0;
    display: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding: 20px;
    background: rgba(3, 8, 16, 0.78);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    z-index: 50;
  }
  #mutation-overlay.open {
    display: flex;
  }
  .mut-title {
    color: rgba(215, 250, 255, 0.95);
    font-size: 16px;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    margin-bottom: 4px;
  }
  .mut-subtitle {
    color: rgba(160, 215, 230, 0.72);
    font-size: 12px;
    margin-top: -10px;
    margin-bottom: 6px;
  }
  .mut-cards {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    max-width: 360px;
  }
  @media (min-width: 720px) {
    .mut-cards {
      flex-direction: row;
      max-width: 760px;
    }
  }
  .mut-card {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 16px;
    border-radius: 14px;
    border: 1px solid rgba(155, 230, 245, 0.28);
    background: rgba(12, 26, 44, 0.88);
    color: rgba(232, 248, 255, 0.95);
    text-align: left;
    cursor: pointer;
    transition: transform 0.12s ease, border-color 0.12s ease, background 0.12s ease;
    touch-action: manipulation;
  }
  .mut-card:active {
    transform: scale(0.97);
    border-color: rgba(130, 250, 230, 0.8);
    background: rgba(18, 42, 66, 0.94);
  }
  .mut-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .mut-icon {
    font-size: 20px;
    line-height: 1;
  }
  .mut-badge {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(120, 225, 240, 0.14);
    color: rgba(175, 240, 250, 0.9);
  }
  .mut-badge.cat-Visual {
    background: rgba(155, 195, 255, 0.16);
    color: rgba(190, 220, 255, 0.95);
  }
  .mut-badge.cat-Digestion {
    background: rgba(115, 240, 195, 0.15);
    color: rgba(165, 250, 220, 0.95);
  }
  .mut-badge.cat-Defense {
    background: rgba(250, 200, 120, 0.16);
    color: rgba(255, 225, 165, 0.95);
  }
  .mut-name {
    font-size: 15px;
    font-weight: 600;
    color: rgba(240, 252, 255, 0.98);
  }
  .mut-level {
    font-size: 11px;
    color: rgba(145, 225, 235, 0.78);
  }
  .mut-desc {
    font-size: 12px;
    line-height: 1.4;
    color: rgba(205, 230, 242, 0.8);
  }
`;
document.head.appendChild(styleEl);

const overlayEl = document.createElement("div");
overlayEl.id = "mutation-overlay";
overlayEl.innerHTML = `
  <div class="mut-title">Growth Accelerator</div>
  <div class="mut-subtitle">Choose a mutation to evolve</div>
  <div class="mut-cards" id="mut-cards-container"></div>
`;
document.body.appendChild(overlayEl);

const cardsContainer = overlayEl.querySelector("#mut-cards-container");
let pickerVisible = false;

function showMutationPicker(choices) {
  cardsContainer.innerHTML = "";
  for (const c of choices) {
    const btn = document.createElement("button");
    btn.className = "mut-card";
    btn.type = "button";
    btn.innerHTML = `
      <div class="mut-card-top">
        <span class="mut-icon">${c.icon || "🧬"}</span>
        <span class="mut-badge cat-${c.category}">${c.category}</span>
      </div>
      <div class="mut-name">${c.name}</div>
      <div class="mut-level">Lv ${c.currentLevel} → ${c.currentLevel + 1}</div>
      <div class="mut-desc">${c.desc}</div>
    `;
    btn.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      audio.unlock();
      applyMutation(state, c.id);
      hideMutationPicker();
    });
    cardsContainer.appendChild(btn);
  }
  overlayEl.classList.add("open");
  pickerVisible = true;
}

function hideMutationPicker() {
  overlayEl.classList.remove("open");
  pickerVisible = false;
  lastTime = performance.now(); // Prevent a big dt jump right after unpausing
}

if (statusEl) {
  statusEl.textContent = "Microbe Lab";
}

let lastTime = performance.now();

function loop(now) {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05);

  updateSimulation(state, inputHandler.state, CONFIG, dt);
  audio.update(state, dt);
  renderFrame(ctx, viewW, viewH, state, CONFIG);

  if (state.mutationPicker.active && !pickerVisible) {
    showMutationPicker(state.mutationPicker.choices);
  } else if (!state.mutationPicker.active && pickerVisible) {
    hideMutationPicker();
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
