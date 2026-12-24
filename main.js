/**
 * main.js
 * WHAT: Entry point that connects config, simulation, input, and renderer.
 * HOW:  Sizes the canvas for high-DPI mobile displays, initializes the state
 *       and input handler, and runs the `requestAnimationFrame` loop.
 * WHY:  Keeping the glue code thin and isolated makes it easy to add audio,
 *       menus, or save/load systems later without touching core modules.
 */

import { CONFIG } from "./config.js";
import { createInitialState, updateSimulation } from "./simulation.js";
import { createInputHandler } from "./input.js";
import { renderFrame } from "./renderer.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("hud-status");

let viewW = window.innerWidth;
let viewH = window.innerHeight;

// Match canvas resolution to device pixel ratio so membranes & cilia stay crisp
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

// Boot the simulation and input listener
const state = createInitialState(CONFIG);
const inputHandler = createInputHandler(canvas);

if (statusEl) {
  statusEl.textContent = "Microbe Lab • Slice 1A";
}

// Main game loop with clamped dt (<= 0.05s) for stability on mobile tab switches
let lastTime = performance.now();

function loop(now) {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05);

  updateSimulation(state, inputHandler.state, CONFIG, dt);
  renderFrame(ctx, viewW, viewH, state, CONFIG);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
