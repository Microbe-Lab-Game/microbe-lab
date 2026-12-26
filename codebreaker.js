/**
 * codebreaker.js
 * WHAT: Seamless zoom-to-nucleus DNA/RNA "gene editing" Code-Breaker mini-game
 *       that triggers when the Final Boss is defeated (`state.mode === "dna_breaker"`).
 * HOW:  Plays a rapid optical zoom-in CSS transition into a dark-field nucleus
 *       view with floating glowing base-pair nodes (A–T / C–G for DNA,
 *       A–U / C–G for RNA), stays locked on the result screen via `showing`
 *       until the player exits, and fires `onComplete()` once.
 * WHY:  Replaces the sudden opaque box and fixes the infinite restart loop while
 *       matching the rest of Microbe Lab's translucent microscope aesthetic.
 */

const COMPLEMENTS = {
  DNA: { A: "T", T: "A", C: "G", G: "C" },
  RNA: { A: "U", U: "A", C: "G", G: "C" },
};

const BASE_COLORS = {
  A: "#7df9ff",
  T: "#ffd88a",
  U: "#ff9ec4",
  C: "#8effb0",
  G: "#c4a8ff",
};

export function createCodeBreaker({ onComplete, onSound }) {
  const styleEl = document.createElement("style");
  styleEl.textContent = `
    #cb-overlay {
      position: fixed;
      inset: 0;
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 18px;
      padding: 20px;
      z-index: 70;
      color: rgba(230, 250, 255, 0.96);
      opacity: 0;
      transform: scale(0.32);
      transform-origin: 50% 50%;
      pointer-events: none;
      background:
        radial-gradient(circle at 50% 50%,
          rgba(32, 96, 122, 0.38) 0%,
          rgba(12, 36, 54, 0.78) 42%,
          rgba(2, 6, 14, 0.96) 82%);
      backdrop-filter: blur(0px);
      -webkit-backdrop-filter: blur(0px);
      transition:
        opacity 0.55s cubic-bezier(0.16, 1, 0.3, 1),
        transform 0.65s cubic-bezier(0.16, 1, 0.3, 1),
        backdrop-filter 0.55s ease;
    }

    #cb-overlay.open {
      display: flex;
    }

    #cb-overlay.zoomed-in {
      opacity: 1;
      transform: scale(1);
      pointer-events: auto;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }

    #cb-overlay.zooming-out {
      opacity: 0;
      transform: scale(1.28);
      pointer-events: none;
      backdrop-filter: blur(0px);
      -webkit-backdrop-filter: blur(0px);
    }

    .cb-nucleus-ring {
      position: absolute;
      border-radius: 50%;
      pointer-events: none;
      border: 1px solid rgba(135, 240, 255, 0.14);
      box-shadow: 0 0 60px rgba(90, 230, 225, 0.12) inset;
      animation: cbPulse 5.5s ease-in-out infinite;
    }
    .cb-ring-1 { width: 320px; height: 320px; }
    .cb-ring-2 {
      width: 480px;
      height: 480px;
      border-color: rgba(135, 240, 255, 0.08);
      animation-delay: -1.8s;
    }
    @keyframes cbPulse {
      0%, 100% { transform: scale(0.97); opacity: 0.65; }
      50% { transform: scale(1.03); opacity: 1; }
    }

    .cb-content {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      width: 100%;
      max-width: 380px;
      opacity: 0;
      transform: translateY(10px) scale(0.94);
      transition: opacity 0.38s ease 0.22s, transform 0.45s cubic-bezier(0.16, 1, 0.3, 1) 0.22s;
    }
    #cb-overlay.zoomed-in .cb-content {
      opacity: 1;
      transform: translateY(0) scale(1);
    }

    .cb-title {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: rgba(165, 250, 235, 0.96);
      text-shadow: 0 0 18px rgba(120, 245, 230, 0.45);
    }
    .cb-subtitle {
      font-size: 12px;
      color: rgba(185, 224, 240, 0.8);
      margin-top: -10px;
      text-align: center;
    }

    .cb-bar-wrap {
      width: 100%;
      max-width: 280px;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
      overflow: hidden;
    }
    .cb-bar-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: linear-gradient(90deg, #7ef0c8, #ffd88a, #ff6e91);
      transition: width 0.08s linear;
    }

    /* Frameless floating helix strand — no solid box */
    .cb-helix {
      display: flex;
      gap: 12px;
      padding: 14px 6px;
      background: transparent;
    }
    .cb-rung {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      width: 48px;
      transition: transform 0.2s ease, opacity 0.2s ease;
    }
    .cb-rung.active {
      transform: scale(1.09);
    }
    .cb-node {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 17px;
      border: 1.5px solid rgba(255, 255, 255, 0.25);
      background: radial-gradient(circle at 35% 30%, rgba(45, 95, 120, 0.55), rgba(8, 22, 36, 0.72));
      box-shadow: 0 0 18px rgba(125, 249, 255, 0.16);
    }
    .cb-bond {
      width: 2px;
      height: 22px;
      background: rgba(180, 230, 245, 0.28);
      border-radius: 2px;
    }
    .cb-rung.active .cb-slot {
      border-color: #7df9ff;
      box-shadow: 0 0 20px rgba(125, 249, 255, 0.65);
      color: rgba(215, 252, 255, 0.95);
    }
    .cb-rung.done .cb-bond {
      background: #7ef0c8;
      box-shadow: 0 0 8px rgba(126, 240, 200, 0.7);
    }
    .cb-rung.done .cb-slot {
      border-color: #7ef0c8;
      background: rgba(110, 240, 195, 0.22);
    }

    .cb-buttons {
      display: flex;
      gap: 14px;
      margin-top: 6px;
    }
    .cb-btn {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      border: 1.5px solid rgba(180, 235, 245, 0.35);
      background: radial-gradient(circle at 35% 30%, rgba(30, 68, 92, 0.75), rgba(10, 24, 38, 0.88));
      font-size: 21px;
      font-weight: 700;
      cursor: pointer;
      touch-action: manipulation;
      box-shadow: 0 0 18px rgba(100, 220, 240, 0.14);
      transition: transform 0.1s ease, background 0.12s ease;
    }
    .cb-btn:active {
      transform: scale(0.9);
    }

    .cb-result {
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      text-align: center;
      max-width: 320px;
    }
    .cb-result.open {
      display: flex;
    }
    .cb-purity {
      font-size: 30px;
      font-weight: 700;
      color: #7ef0c8;
      text-shadow: 0 0 20px rgba(126, 240, 200, 0.45);
    }
    .cb-action-btn {
      margin-top: 8px;
      padding: 12px 26px;
      border-radius: 999px;
      border: 1px solid rgba(140, 245, 220, 0.55);
      background: rgba(20, 62, 74, 0.88);
      color: #e6fbff;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.06em;
      cursor: pointer;
      touch-action: manipulation;
    }
    .cb-action-btn:active {
      transform: scale(0.95);
    }
  `;
  document.head.appendChild(styleEl);

  const overlay = document.createElement("div");
  overlay.id = "cb-overlay";
  overlay.innerHTML = `
    <div class="cb-nucleus-ring cb-ring-1"></div>
    <div class="cb-nucleus-ring cb-ring-2"></div>
    <div class="cb-content">
      <div class="cb-title" id="cb-title">Sequence Synthesis</div>
      <div class="cb-subtitle" id="cb-subtitle">Tap the matching base pair</div>
      <div class="cb-bar-wrap" id="cb-bar-wrap"><div class="cb-bar-fill" id="cb-bar-fill"></div></div>
      <div class="cb-helix" id="cb-helix"></div>
      <div class="cb-buttons" id="cb-buttons"></div>
      <div class="cb-result" id="cb-result">
        <div class="cb-purity" id="cb-purity">100%</div>
        <div class="cb-subtitle" id="cb-summary" style="margin-top:0;"></div>
        <button class="cb-action-btn" id="cb-continue-btn" type="button">Return to Lab</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const titleEl = overlay.querySelector("#cb-title");
  const subtitleEl = overlay.querySelector("#cb-subtitle");
  const barWrap = overlay.querySelector("#cb-bar-wrap");
  const barFill = overlay.querySelector("#cb-bar-fill");
  const helixEl = overlay.querySelector("#cb-helix");
  const buttonsEl = overlay.querySelector("#cb-buttons");
  const resultEl = overlay.querySelector("#cb-result");
  const purityEl = overlay.querySelector("#cb-purity");
  const summaryEl = overlay.querySelector("#cb-summary");
  const continueBtn = overlay.querySelector("#cb-continue-btn");

  let active = false;      // True while actively solving
  let showing = false;     // True while overlay is open (including result screen)
  let dnaType = "DNA";
  let basePurity = 100;
  let sequence = [];
  let cursor = 0;
  let mistakes = 0;
  let elapsed = 0;
  const maxTime = 12.0;
  let timerId = null;

  continueBtn.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    overlay.classList.remove("zoomed-in");
    overlay.classList.add("zooming-out");
    setTimeout(() => {
      close();
      if (onComplete) onComplete();
    }, 320);
  });

  function renderHelix() {
    helixEl.innerHTML = "";
    const map = COMPLEMENTS[dnaType];
    sequence.forEach((base, idx) => {
      const rung = document.createElement("div");
      rung.className = "cb-rung";
      if (idx < cursor) rung.classList.add("done");
      else if (idx === cursor) rung.classList.add("active");

      const top = document.createElement("div");
      top.className = "cb-node";
      top.textContent = base;
      top.style.color = BASE_COLORS[base];
      top.style.borderColor = `${BASE_COLORS[base]}88`;

      const bond = document.createElement("div");
      bond.className = "cb-bond";

      const slot = document.createElement("div");
      slot.className = "cb-node cb-slot";
      if (idx < cursor) {
        const match = map[base];
        slot.textContent = match;
        slot.style.color = BASE_COLORS[match];
      } else {
        slot.textContent = "?";
      }

      rung.appendChild(top);
      rung.appendChild(bond);
      rung.appendChild(slot);
      helixEl.appendChild(rung);
    });
  }

  function renderButtons() {
    buttonsEl.innerHTML = "";
    const keys = Object.keys(COMPLEMENTS[dnaType]);
    for (const k of keys) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cb-btn";
      btn.textContent = k;
      btn.style.color = BASE_COLORS[k];
      btn.style.borderColor = `${BASE_COLORS[k]}77`;
      btn.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        handlePick(k);
      });
      buttonsEl.appendChild(btn);
    }
  }

  function handlePick(chosen) {
    if (!active) return;
    const expected = COMPLEMENTS[dnaType][sequence[cursor]];
    if (chosen === expected) {
      cursor += 1;
      if (onSound) onSound({ type: "plop", isEnemy: false, sizeRatio: 1.0 + cursor * 0.12 });
      renderHelix();
      if (cursor >= sequence.length) {
        finish(true);
      }
    } else {
      mistakes += 1;
      elapsed = Math.min(maxTime, elapsed + 1.4);
      if (onSound) onSound({ type: "chip" });
    }
  }

  function finish(completedAll) {
    if (!active) return;
    active = false;
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (onSound) onSound({ type: "mutation_pick" });

    barWrap.style.display = "none";
    helixEl.style.display = "none";
    buttonsEl.style.display = "none";

    const bonus = completedAll ? 0 : -20;
    const finalPurity = Math.max(35, Math.min(100, basePurity - mistakes * 6 + bonus));

    titleEl.textContent = completedAll ? "Cure Synthesized" : "Partial Synthesis";
    subtitleEl.textContent = completedAll
      ? `${dnaType} strand stabilized inside the nucleus.`
      : `Corruption interrupted repair — sample still viable.`;
    purityEl.textContent = `${finalPurity}% Purity`;
    summaryEl.textContent =
      mistakes === 0 && completedAll
        ? "Clean sequence! Zero base-pair errors."
        : `${cursor}/${sequence.length} pairs matched • ${mistakes} mismatch${mistakes === 1 ? "" : "es"}.`;
    resultEl.classList.add("open");
  }

  function open(state) {
    if (showing) return;
    showing = true;

    dnaType = state?.dna?.type === "RNA" ? "RNA" : "DNA";
    basePurity = state?.dna?.purity ?? 100;

    const pool = Object.keys(COMPLEMENTS[dnaType]);
    sequence = Array.from({ length: 5 }, () => pool[Math.floor(Math.random() * pool.length)]);
    cursor = 0;
    mistakes = 0;
    elapsed = 0;
    active = true;

    titleEl.textContent = `${dnaType} Editing`;
    subtitleEl.textContent = `Match 5 ${dnaType} base pairs (${dnaType === "RNA" ? "A–U, C–G" : "A–T, C–G"})`;
    barFill.style.width = "0%";
    barWrap.style.display = "block";
    helixEl.style.display = "flex";
    buttonsEl.style.display = "flex";
    resultEl.classList.remove("open");

    renderHelix();
    renderButtons();

    overlay.classList.remove("zooming-out");
    overlay.classList.add("open");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        overlay.classList.add("zoomed-in");
      });
    });

    let prev = performance.now();
    timerId = setInterval(() => {
      if (!active) return;
      const now = performance.now();
      elapsed += (now - prev) / 1000;
      prev = now;
      const pct = Math.min(100, (elapsed / maxTime) * 100);
      barFill.style.width = `${pct.toFixed(1)}%`;
      if (elapsed >= maxTime) {
        finish(false);
      }
    }, 60);
  }

  function close() {
    active = false;
    showing = false;
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    overlay.classList.remove("open", "zoomed-in", "zooming-out");
  }

  return { open, close, isActive: () => showing };
}
