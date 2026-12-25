/**
 * codebreaker.js
 * WHAT: Standalone DNA/RNA Code-Breaker mini-game overlay that triggers
 *       when the Final Boss is defeated (`state.mode === "dna_breaker"`).
 * HOW:  Presents a zoomed-in dark-field nucleus & helix sequence UI where
 *       the player taps matching base-pair complements (A–T / C–G for DNA,
 *       A–U / C–G for RNA) to patch 5 damaged rungs before corruption fills.
 * WHY:  Keeping the mini-game in its own self-contained HTML/CSS module
 *       avoids bloating simulation.js or renderer.js and keeps touch targets
 *       razor-sharp on phones and tablets.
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
      gap: 16px;
      padding: 20px;
      background:
        radial-gradient(circle at 50% 45%, rgba(18, 52, 74, 0.92), rgba(2, 6, 14, 0.97));
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      z-index: 70;
      color: rgba(230, 250, 255, 0.96);
    }
    #cb-overlay.open {
      display: flex;
    }
    .cb-title {
      font-size: 17px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: rgba(165, 250, 235, 0.96);
    }
    .cb-subtitle {
      font-size: 12px;
      color: rgba(175, 218, 235, 0.78);
      margin-top: -10px;
      text-align: center;
    }
    .cb-bar-wrap {
      width: 100%;
      max-width: 320px;
      height: 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
      overflow: hidden;
    }
    .cb-bar-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: linear-gradient(90deg, #7ef0c8, #ff6e91);
      transition: width 0.08s linear;
    }
    .cb-helix {
      display: flex;
      gap: 10px;
      padding: 16px 14px;
      border-radius: 16px;
      border: 1px solid rgba(145, 235, 240, 0.25);
      background: rgba(6, 18, 30, 0.75);
      box-shadow: 0 0 32px rgba(90, 235, 220, 0.14);
    }
    .cb-rung {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      width: 48px;
    }
    .cb-node {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 17px;
      border: 1.5px solid rgba(255, 255, 255, 0.25);
      background: rgba(15, 32, 48, 0.9);
    }
    .cb-bond {
      width: 2px;
      height: 18px;
      background: rgba(180, 230, 245, 0.35);
    }
    .cb-rung.active .cb-slot {
      border-color: #7df9ff;
      box-shadow: 0 0 14px rgba(125, 249, 255, 0.55);
      color: rgba(200, 248, 255, 0.9);
    }
    .cb-rung.done .cb-bond {
      background: #7ef0c8;
    }
    .cb-rung.done .cb-slot {
      border-color: #7ef0c8;
      background: rgba(110, 240, 195, 0.18);
    }
    .cb-buttons {
      display: flex;
      gap: 12px;
      margin-top: 4px;
    }
    .cb-btn {
      width: 62px;
      height: 62px;
      border-radius: 16px;
      border: 1.5px solid rgba(180, 235, 245, 0.35);
      background: rgba(14, 30, 50, 0.92);
      font-size: 22px;
      font-weight: 700;
      cursor: pointer;
      touch-action: manipulation;
      transition: transform 0.1s ease, background 0.1s ease;
    }
    .cb-btn:active {
      transform: scale(0.92);
      background: rgba(28, 60, 88, 0.96);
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
      font-size: 28px;
      font-weight: 700;
      color: #7ef0c8;
    }
    .cb-action-btn {
      margin-top: 6px;
      padding: 12px 24px;
      border-radius: 999px;
      border: 1px solid rgba(140, 245, 220, 0.55);
      background: rgba(22, 62, 74, 0.92);
      color: #e6fbff;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.06em;
      cursor: pointer;
      touch-action: manipulation;
    }
    .cb-action-btn:active {
      transform: scale(0.96);
    }
  `;
  document.head.appendChild(styleEl);

  const overlay = document.createElement("div");
  overlay.id = "cb-overlay";
  overlay.innerHTML = `
    <div class="cb-title" id="cb-title">Sequence Synthesis</div>
    <div class="cb-subtitle" id="cb-subtitle">Tap the matching base pair before corruption completes</div>
    <div class="cb-bar-wrap" id="cb-bar-wrap"><div class="cb-bar-fill" id="cb-bar-fill"></div></div>
    <div class="cb-helix" id="cb-helix"></div>
    <div class="cb-buttons" id="cb-buttons"></div>
    <div class="cb-result" id="cb-result">
      <div class="cb-purity" id="cb-purity">100%</div>
      <div class="cb-subtitle" id="cb-summary" style="margin-top:0;"></div>
      <button class="cb-action-btn" id="cb-continue-btn" type="button">Return to Lab</button>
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

  let active = false;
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
    close();
    if (onComplete) onComplete();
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
    if (active) return;
    dnaType = state?.dna?.type === "RNA" ? "RNA" : "DNA";
    basePurity = state?.dna?.purity ?? 100;

    const pool = Object.keys(COMPLEMENTS[dnaType]);
    sequence = Array.from({ length: 5 }, () => pool[Math.floor(Math.random() * pool.length)]);
    cursor = 0;
    mistakes = 0;
    elapsed = 0;
    active = true;

    titleEl.textContent = `${dnaType} Code-Breaker`;
    subtitleEl.textContent = `Match 5 ${dnaType} base pairs (${dnaType === "RNA" ? "A–U, C–G" : "A–T, C–G"})`;
    barFill.style.width = "0%";
    barWrap.style.display = "block";
    helixEl.style.display = "flex";
    buttonsEl.style.display = "flex";
    resultEl.classList.remove("open");

    renderHelix();
    renderButtons();
    overlay.classList.add("open");

    const startTick = performance.now();
    let prev = startTick;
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
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    overlay.classList.remove("open");
  }

  return { open, close, isActive: () => active };
}
