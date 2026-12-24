/**
 * main.js
 * WHAT: Entry point that connects config, simulation, input, renderer, and audio.
 * HOW:  Sizes the canvas for high-DPI mobile displays, unlocks Web Audio on
 *       first touch, adds a subtle mute toggle button, and runs the loop.
 * WHY:  Keeping the glue code thin and isolated keeps all core modules clean.
 */

import { CONFIG } from "./config.js";
import { createInitialState, updateSimulation } from "./simulation.js";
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

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
