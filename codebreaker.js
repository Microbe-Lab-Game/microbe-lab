/**
 * codebreaker.js
 * WHAT: Seamless zoom-to-nucleus DNA/RNA "gene editing" mini-game rendered on
 *       a full-screen 2D Canvas matching Microbe Lab's wireframe & node style.
 * HOW:  Phase 1 ("entering"): smooth optical zoom directly into the player's
 *       nucleus position with an expanding wireframe nuclear envelope.
 *       Phase 2 ("playing"): drag floating wireframe base nodes with elastic
 *       spring inertia onto the matching broken sockets on an undulating helix.
 *       Phase 3 ("ribosome"): a two-subunit wireframe ribosome glides along the
 *       repaired strand, zipping and stabilizing each base pair.
 *       Phase 4 ("result"): displays Cure Purity % and stays locked until exit.
 * WHY:  Eliminates the jarring popup box transition and matches the game's
 *       organic 2D wireframe, soft-glow, and spring-physics aesthetic.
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

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function createCodeBreaker({ onComplete, onSound }) {
  const styleEl = document.createElement("style");
  styleEl.textContent = `
    #cb-overlay {
      position: fixed;
      inset: 0;
      display: none;
      z-index: 70;
      pointer-events: none;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
    }
    #cb-overlay.open {
      display: block;
      pointer-events: auto;
    }
    #cb-canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }
    #cb-hud {
      position: fixed;
      inset: 0;
      pointer-events: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 24px 20px 30px;
      color: rgba(230, 250, 255, 0.96);
      font-family: system-ui, -apple-system, sans-serif;
    }
    .cb-top {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      opacity: 0;
      transform: translateY(-8px);
      transition: opacity 0.4s ease, transform 0.4s ease;
    }
    .cb-top.visible {
      opacity: 1;
      transform: translateY(0);
    }
    .cb-title {
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: rgba(165, 250, 235, 0.96);
      text-shadow: 0 0 16px rgba(120, 245, 230, 0.45);
    }
    .cb-subtitle {
      font-size: 12px;
      color: rgba(185, 224, 240, 0.8);
      text-align: center;
    }
    .cb-bar-wrap {
      width: 240px;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
      overflow: hidden;
      margin-top: 2px;
    }
    .cb-bar-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: linear-gradient(90deg, #7ef0c8, #ffd88a, #ff6e91);
    }
    #cb-result {
      pointer-events: auto;
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      text-align: center;
      margin-bottom: 12px;
    }
    #cb-result.open {
      display: flex;
    }
    .cb-purity {
      font-size: 32px;
      font-weight: 700;
      color: #7ef0c8;
      text-shadow: 0 0 22px rgba(126, 240, 200, 0.45);
    }
    .cb-action-btn {
      margin-top: 6px;
      padding: 12px 28px;
      border-radius: 999px;
      border: 1px solid rgba(140, 245, 220, 0.55);
      background: rgba(18, 54, 68, 0.82);
      color: #e6fbff;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.06em;
      cursor: pointer;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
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
    <canvas id="cb-canvas"></canvas>
    <div id="cb-hud">
      <div class="cb-top" id="cb-top">
        <div class="cb-title" id="cb-title">Nucleus Editing</div>
        <div class="cb-subtitle" id="cb-subtitle">Drag matching base nodes onto open sockets</div>
        <div class="cb-bar-wrap" id="cb-bar-wrap"><div class="cb-bar-fill" id="cb-bar-fill"></div></div>
      </div>
      <div id="cb-result">
        <div class="cb-purity" id="cb-purity">100%</div>
        <div class="cb-subtitle" id="cb-summary"></div>
        <button class="cb-action-btn" id="cb-continue-btn" type="button">Return to Lab</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const canvas = overlay.querySelector("#cb-canvas");
  const ctx = canvas.getContext("2d");
  const topHud = overlay.querySelector("#cb-top");
  const titleEl = overlay.querySelector("#cb-title");
  const subtitleEl = overlay.querySelector("#cb-subtitle");
  const barWrap = overlay.querySelector("#cb-bar-wrap");
  const barFill = overlay.querySelector("#cb-bar-fill");
  const resultEl = overlay.querySelector("#cb-result");
  const purityEl = overlay.querySelector("#cb-purity");
  const summaryEl = overlay.querySelector("#cb-summary");
  const continueBtn = overlay.querySelector("#cb-continue-btn");

  let showing = false;
  let phase = "idle"; // "entering" | "playing" | "ribosome" | "result" | "exiting"
  let phaseTime = 0;
  let globalTime = 0;
  let rafId = null;
  let lastNow = 0;

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let dnaType = "DNA";
  let basePurity = 100;
  let mistakes = 0;
  let elapsed = 0;
  const maxTime = 18.0;

  // Screen origin of the zoom-in (updated from player cell/nucleus when open() is called)
  let originX = vw * 0.5;
  let originY = vh * 0.5;

  let rungs = [];
  let floatingBases = [];
  let ambientNodes = [];
  let dragging = null; // { baseObj, pointerId, offsetX, offsetY }

  const ribosome = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    progress: 0,
    pulse: 0,
  };

  function resize() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);

  function buildAmbientNodes() {
    ambientNodes = [];
    for (let i = 0; i < 28; i++) {
      ambientNodes.push({
        x: Math.random() * vw,
        y: Math.random() * vh,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14,
        r: 1.5 + Math.random() * 3.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function buildStrandAndBases() {
    const map = COMPLEMENTS[dnaType];
    const pool = Object.keys(map);
    const count = 5;

    const span = Math.min(vw - 84, 380);
    const startX = vw * 0.5 - span * 0.5;
    const stepX = count > 1 ? span / (count - 1) : 0;
    const centerY = vh * 0.43;

    rungs = [];
    floatingBases = [];

    for (let i = 0; i < count; i++) {
      const topBase = pool[Math.floor(Math.random() * pool.length)];
      const needed = map[topBase];
      rungs.push({
        index: i,
        baseX: startX + i * stepX,
        baseY: centerY,
        topBase,
        expected: needed,
        filled: null,
        zipped: false,
        zipFlash: 0,
        snapScale: 1,
        snapVel: 0,
        phase: i * 0.72,
      });
    }

    // Spawn 5 matching floating bases + 2 decoys so dragging feels rich & tactile
    const trayChars = rungs.map((r) => r.expected);
    trayChars.push(pool[Math.floor(Math.random() * pool.length)]);
    trayChars.push(pool[Math.floor(Math.random() * pool.length)]);

    // Shuffle tray
    for (let i = trayChars.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [trayChars[i], trayChars[j]] = [trayChars[j], trayChars[i]];
    }

    const trayY = vh * 0.74;
    const traySpan = Math.min(vw - 72, 420);
    const trayStartX = vw * 0.5 - traySpan * 0.5;
    const trayStep = trayChars.length > 1 ? traySpan / (trayChars.length - 1) : 0;

    trayChars.forEach((ch, idx) => {
      const rowOffset = idx % 2 === 0 ? -18 : 22;
      const hx = trayStartX + idx * trayStep;
      const hy = trayY + rowOffset;
      floatingBases.push({
        id: idx,
        base: ch,
        homeX: hx,
        homeY: hy,
        x: hx + (Math.random() - 0.5) * 18,
        y: hy + (Math.random() - 0.5) * 18,
        vx: 0,
        vy: 0,
        r: 23,
        phase: Math.random() * Math.PI * 2,
        used: false,
        rejectedTimer: 0,
      });
    });

    ribosome.x = startX - 56;
    ribosome.y = centerY;
    ribosome.vx = 0;
    ribosome.vy = 0;
    ribosome.progress = 0;
    ribosome.pulse = 0;
  }

  function getRungPositions(r) {
    const wave = Math.sin(globalTime * 1.9 + r.phase) * 10;
    const twist = Math.cos(globalTime * 1.15 + r.phase * 0.8) * 6;
    const halfGap = 54 + twist;
    return {
      tx: r.baseX,
      ty: r.baseY - halfGap + wave,
      bx: r.baseX,
      by: r.baseY + halfGap + wave,
      mx: r.baseX,
      my: r.baseY + wave,
    };
  }

  function onPointerDown(e) {
    if (phase !== "playing") return;
    e.stopPropagation();
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    // Pick closest unused floating base within generous touch radius
    let best = null;
    let bestDist = 42;
    for (const b of floatingBases) {
      if (b.used) continue;
      const d = Math.hypot(px - b.x, py - b.y);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }

    if (best) {
      dragging = {
        baseObj: best,
        pointerId: e.pointerId,
        targetX: px,
        targetY: py,
      };
      if (onSound) onSound({ type: "plop", isEnemy: false, sizeRatio: 0.7 });
    }
  }

  function onPointerMove(e) {
    if (!dragging || e.pointerId !== dragging.pointerId) return;
    const rect = canvas.getBoundingClientRect();
    dragging.targetX = e.clientX - rect.left;
    dragging.targetY = e.clientY - rect.top;
  }

  function onPointerUp(e) {
    if (!dragging || e.pointerId !== dragging.pointerId) return;
    const b = dragging.baseObj;
    dragging = null;

    if (phase !== "playing") return;

    // Check drop against open sockets
    let closestRung = null;
    let closestDist = 56;
    for (const r of rungs) {
      if (r.filled) continue;
      const pos = getRungPositions(r);
      const d = Math.hypot(b.x - pos.bx, b.y - pos.by);
      if (d < closestDist) {
        closestDist = d;
        closestRung = r;
      }
    }

    if (closestRung) {
      if (b.base === closestRung.expected) {
        closestRung.filled = b.base;
        closestRung.snapScale = 1.42;
        closestRung.snapVel = 0;
        b.used = true;
        if (onSound) onSound({ type: "plop", isEnemy: false, sizeRatio: 1.15 });

        if (rungs.every((r) => r.filled !== null)) {
          startRibosomePass(true);
        }
      } else {
        // Elastic rejection wobble back to tray
        mistakes += 1;
        elapsed = Math.min(maxTime, elapsed + 1.2);
        b.rejectedTimer = 0.45;
        const pos = getRungPositions(closestRung);
        const angle = Math.atan2(b.y - pos.by, b.x - pos.bx);
        b.vx += Math.cos(angle) * 260;
        b.vy += Math.sin(angle) * 260;
        if (onSound) onSound({ type: "chip" });
      }
    }
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);

  continueBtn.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    phase = "exiting";
    phaseTime = 0;
    resultEl.classList.remove("open");
    topHud.classList.remove("visible");
  });

  function startRibosomePass(allFilled) {
    phase = "ribosome";
    phaseTime = 0;
    ribosome.progress = 0;
    titleEl.textContent = allFilled ? "Ribosome Repairing" : "Partial Stabilization";
    subtitleEl.textContent = allFilled
      ? "Scanning and bonding repaired base pairs..."
      : "Time expired — ribosome stabilizing matched pairs...";
    barWrap.style.display = "none";
  }

  function showResult() {
    phase = "result";
    phaseTime = 0;
    if (onSound) onSound({ type: "mutation_pick" });

    const matchedCount = rungs.filter((r) => r.filled !== null).length;
    const allDone = matchedCount === rungs.length;
    const penalty = allDone ? 0 : -20;
    const finalPurity = Math.max(35, Math.min(100, basePurity - mistakes * 6 + penalty));

    titleEl.textContent = allDone ? "Cure Synthesized" : "Partial Synthesis";
    subtitleEl.textContent = allDone
      ? `${dnaType} strand stabilized inside the nucleus.`
      : `Ribosome stabilized ${matchedCount}/${rungs.length} pairs.`;
    purityEl.textContent = `${finalPurity}% Purity`;
    summaryEl.textContent =
      mistakes === 0 && allDone
        ? "Clean sequence! Zero mismatches."
        : `${matchedCount}/${rungs.length} pairs bonded • ${mistakes} mismatch${mistakes === 1 ? "" : "es"}.`;
    resultEl.classList.add("open");
  }

  function update(dt) {
    globalTime += dt;
    phaseTime += dt;

    // Ambient chromatin nodes drift softly
    for (const n of ambientNodes) {
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      if (n.x < -20) n.x = vw + 20;
      if (n.x > vw + 20) n.x = -20;
      if (n.y < -20) n.y = vh + 20;
      if (n.y > vh + 20) n.y = -20;
    }

    // Spring-damper snap animation on rung sockets
    for (const r of rungs) {
      const f = (1 - r.snapScale) * 140;
      r.snapVel += f * dt;
      r.snapVel *= Math.max(0, 1 - 9 * dt);
      r.snapScale += r.snapVel * dt;
      if (r.zipFlash > 0) r.zipFlash = Math.max(0, r.zipFlash - dt * 1.8);
    }

    if (phase === "entering") {
      if (phaseTime >= 1.15) {
        phase = "playing";
        phaseTime = 0;
        topHud.classList.add("visible");
      }
      return;
    }

    if (phase === "playing") {
      elapsed += dt;
      const pct = Math.min(100, (elapsed / maxTime) * 100);
      barFill.style.width = `${pct.toFixed(1)}%`;
      if (elapsed >= maxTime) {
        dragging = null;
        startRibosomePass(false);
      }

      // Elastic inertia for floating base nodes
      for (const b of floatingBases) {
        if (b.used) continue;
        if (b.rejectedTimer > 0) b.rejectedTimer = Math.max(0, b.rejectedTimer - dt);

        if (dragging && dragging.baseObj === b) {
          const k = 220;
          b.vx += (dragging.targetX - b.x) * k * dt;
          b.vy += (dragging.targetY - b.y) * k * dt;
          const damp = Math.max(0, 1 - 14 * dt);
          b.vx *= damp;
          b.vy *= damp;
        } else {
          const bobX = Math.sin(globalTime * 1.4 + b.phase) * 7;
          const bobY = Math.cos(globalTime * 1.7 + b.phase) * 9;
          const k = 28;
          b.vx += (b.homeX + bobX - b.x) * k * dt;
          b.vy += (b.homeY + bobY - b.y) * k * dt;
          const damp = Math.max(0, 1 - 5.2 * dt);
          b.vx *= damp;
          b.vy *= damp;
        }

        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      return;
    }

    if (phase === "ribosome") {
      ribosome.progress = Math.min(1, phaseTime / 2.6);
      ribosome.pulse += dt * 5;

      const first = getRungPositions(rungs[0]);
      const last = getRungPositions(rungs[rungs.length - 1]);
      const tx = first.mx - 54 + (last.mx + 54 - (first.mx - 54)) * easeInOutCubic(ribosome.progress);
      const ty = first.my + Math.sin(ribosome.progress * Math.PI * 2) * 8;

      // Elastic spring-lag tracking for the ribosome body
      ribosome.vx += (tx - ribosome.x) * 42 * dt;
      ribosome.vy += (ty - ribosome.y) * 42 * dt;
      ribosome.vx *= Math.max(0, 1 - 7.5 * dt);
      ribosome.vy *= Math.max(0, 1 - 7.5 * dt);
      ribosome.x += ribosome.vx * dt;
      ribosome.y += ribosome.vy * dt;

      for (const r of rungs) {
        const pos = getRungPositions(r);
        if (!r.zipped && ribosome.x >= pos.mx - 6) {
          r.zipped = true;
          r.zipFlash = 1.0;
          r.snapScale = 1.28;
          if (onSound) onSound({ type: "plop", isEnemy: false, sizeRatio: 0.9 + r.index * 0.1 });
        }
      }

      if (ribosome.progress >= 1) {
        showResult();
      }
      return;
    }

    if (phase === "exiting") {
      if (phaseTime >= 0.45) {
        close();
        if (onComplete) onComplete();
      }
    }
  }

function drawWireframeNode(x, y, r, color, label = "", isOpenSocket = false, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;

    // Soft outer halo (uses globalAlpha so both hex and rgba() colors work safely)
    ctx.save();
    ctx.globalAlpha = alpha * 0.24;
    const grad = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * 1.9);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Inner translucent cell fill
    ctx.fillStyle = isOpenSocket ? "rgba(8, 22, 36, 0.45)" : "rgba(10, 28, 42, 0.72)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp outer wireframe ring
    ctx.strokeStyle = color;
    ctx.lineWidth = isOpenSocket ? 1.5 : 1.8;
    if (isOpenSocket) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Delicate inner concentric ring
    ctx.save();
    ctx.globalAlpha = alpha * 0.35;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (label) {
      ctx.fillStyle = color;
      ctx.font = `700 ${Math.round(r * 0.76)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x, y + 0.5);
    }

    ctx.restore();
  }

    ctx.restore();
  }

  function drawRibosome(x, y, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    const breathe = 1 + Math.sin(ribosome.pulse) * 0.04;
    ctx.scale(breathe, 1 / breathe);

    // Subtle soft glow
    const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 74);
    g.addColorStop(0, "rgba(126, 240, 200, 0.22)");
    g.addColorStop(1, "rgba(126, 240, 200, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    // Large wireframe subunit (upper dome)
    ctx.strokeStyle = "rgba(165, 250, 235, 0.78)";
    ctx.fillStyle = "rgba(14, 42, 58, 0.52)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -28, 36, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner mesh rings inside large subunit
    ctx.strokeStyle = "rgba(125, 249, 255, 0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, -28, 22, 14, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Small wireframe subunit (lower cradle)
    ctx.strokeStyle = "rgba(165, 250, 235, 0.72)";
    ctx.fillStyle = "rgba(12, 34, 48, 0.52)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 32, 26, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Connector filaments between subunits
    ctx.strokeStyle = "rgba(140, 245, 220, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.lineTo(-14, 16);
    ctx.moveTo(18, -4);
    ctx.lineTo(14, 16);
    ctx.stroke();

    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, vw, vh);

    // Compute smooth optical zoom & crossfade progress
    let zoomProgress = 1;
    let contentAlpha = 1;
    if (phase === "entering") {
      zoomProgress = easeInOutCubic(Math.min(1, phaseTime / 1.15));
      contentAlpha = Math.max(0, (zoomProgress - 0.55) / 0.45);
    } else if (phase === "exiting") {
      const e = easeInOutCubic(Math.min(1, phaseTime / 0.45));
      zoomProgress = 1;
      contentAlpha = 1 - e;
    }

    // 1. Dark-field nuclear interior backdrop (fades in smoothly as you zoom in)
    const bgAlpha = phase === "exiting" ? contentAlpha : zoomProgress * 0.96;
    const bg = ctx.createRadialGradient(
      originX * (1 - zoomProgress) + vw * 0.5 * zoomProgress,
      originY * (1 - zoomProgress) + vh * 0.46 * zoomProgress,
      10,
      vw * 0.5,
      vh * 0.5,
      Math.max(vw, vh) * 0.78
    );
    bg.addColorStop(0, `rgba(14, 48, 68, ${bgAlpha})`);
    bg.addColorStop(0.55, `rgba(6, 20, 34, ${bgAlpha})`);
    bg.addColorStop(1, `rgba(2, 7, 15, ${bgAlpha})`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, vw, vh);

    // 2. Optical expanding wireframe nuclear envelope during zoom-in
    if (phase === "entering") {
      const maxR = Math.hypot(vw, vh) * 0.75;
      const envR = 22 + Math.pow(zoomProgress, 1.85) * maxR;
      const cx = originX + (vw * 0.5 - originX) * zoomProgress;
      const cy = originY + (vh * 0.5 - originY) * zoomProgress;

      ctx.save();
      ctx.globalAlpha = Math.sin(zoomProgress * Math.PI) * 0.85;
      ctx.strokeStyle = "#7ef0c8";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, envR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(125, 249, 255, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, envR * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (contentAlpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = contentAlpha;

    // Subtle drifting chromatin network lines & nodes
    ctx.strokeStyle = "rgba(130, 225, 245, 0.07)";
    ctx.lineWidth = 1;
    for (let i = 0; i < ambientNodes.length; i++) {
      const a = ambientNodes[i];
      for (let j = i + 1; j < ambientNodes.length; j++) {
        const b = ambientNodes[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 120) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.fillStyle = "rgba(155, 240, 255, 0.18)";
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Draw double-helix wireframe backbone rails
    const pts = rungs.map(getRungPositions);
    if (pts.length >= 2) {
      ctx.strokeStyle = "rgba(150, 240, 235, 0.42)";
      ctx.lineWidth = 2;

      // Top rail
      ctx.beginPath();
      ctx.moveTo(pts[0].tx - 34, pts[0].ty);
      for (let i = 0; i < pts.length; i++) {
        ctx.lineTo(pts[i].tx, pts[i].ty);
      }
      ctx.lineTo(pts[pts.length - 1].tx + 34, pts[pts.length - 1].ty);
      ctx.stroke();

      // Bottom rail
      ctx.beginPath();
      ctx.moveTo(pts[0].bx - 34, pts[0].by);
      for (let i = 0; i < pts.length; i++) {
        ctx.lineTo(pts[i].bx, pts[i].by);
      }
      ctx.lineTo(pts[pts.length - 1].bx + 34, pts[pts.length - 1].by);
      ctx.stroke();
    }

    // 4. Draw rungs, template base nodes, and open/filled sockets
    rungs.forEach((r, idx) => {
      const pos = pts[idx];
      const topColor = BASE_COLORS[r.topBase];
      const expColor = BASE_COLORS[r.expected];

      // Connecting hydrogen-bond wireframe line
      if (r.filled) {
        ctx.strokeStyle = r.zipped ? "#7ef0c8" : `${expColor}aa`;
        ctx.lineWidth = r.zipped ? 2.6 : 1.6;
        ctx.beginPath();
        ctx.moveTo(pos.tx, pos.ty + 21);
        ctx.lineTo(pos.bx, pos.by - 21);
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(180, 230, 245, 0.2)";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(pos.tx, pos.ty + 21);
        ctx.lineTo(pos.bx, pos.by - 21);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Top fixed template base
      drawWireframeNode(pos.tx, pos.ty, 22, topColor, r.topBase, false, 1);

      // Bottom socket (open dashed or snapped filled)
      if (r.filled) {
        const fillColor = r.zipped ? "#7ef0c8" : BASE_COLORS[r.filled];
        drawWireframeNode(pos.bx, pos.by, 22 * r.snapScale, fillColor, r.filled, false, 1);
      } else {
        const pulse = 1 + Math.sin(globalTime * 4 + r.phase) * 0.06;
        drawWireframeNode(pos.bx, pos.by, 22 * pulse, "rgba(180, 235, 250, 0.65)", "?", true, 0.92);
      }

      // Zip stabilization burst ring
      if (r.zipFlash > 0) {
        ctx.save();
        ctx.globalAlpha = r.zipFlash;
        ctx.strokeStyle = "#7ef0c8";
        ctx.lineWidth = 2;
        const br = 24 + (1 - r.zipFlash) * 34;
        ctx.beginPath();
        ctx.arc(pos.bx, pos.by, br, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    });

    // 5. Floating draggable base nodes
    if (phase === "playing") {
      for (const b of floatingBases) {
        if (b.used) continue;
        const isDragged = dragging && dragging.baseObj === b;
        const color = b.rejectedTimer > 0 ? "#ff6e91" : BASE_COLORS[b.base];
        drawWireframeNode(
          b.x,
          b.y,
          isDragged ? b.r * 1.15 : b.r,
          color,
          b.base,
          false,
          isDragged ? 1 : 0.95
        );
      }
    }

    // 6. Wireframe Ribosome gliding across the strand
    if (phase === "ribosome" || phase === "result") {
      const rAlpha = phase === "ribosome" ? 1 : 0.45;
      drawRibosome(ribosome.x, ribosome.y, rAlpha);
    }

    ctx.restore();
  }

  function loop(now) {
    if (!showing) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  function open(state) {
    if (showing) return;
    showing = true;
    resize();

    dnaType = state?.dna?.type === "RNA" ? "RNA" : "DNA";
    basePurity = state?.dna?.purity ?? 100;
    mistakes = 0;
    elapsed = 0;
    dragging = null;

    // Anchor the optical zoom origin to the player's actual nucleus on screen
    if (state?.player && state?.camera) {
      const nx = state.player.x + (state.player.nucleus?.ox ?? 0);
      const ny = state.player.y + (state.player.nucleus?.oy ?? 0);
      originX = vw * 0.5 + (nx - state.camera.x) * state.camera.zoom;
      originY = vh * 0.5 + (ny - state.camera.y) * state.camera.zoom;
    } else {
      originX = vw * 0.5;
      originY = vh * 0.5;
    }

    titleEl.textContent = `${dnaType} Nucleus Repair`;
    subtitleEl.textContent = `Drag matching base nodes (${dnaType === "RNA" ? "A–U, C–G" : "A–T, C–G"}) onto open sockets`;
    barWrap.style.display = "block";
    barFill.style.width = "0%";
    resultEl.classList.remove("open");
    topHud.classList.remove("visible");

    buildAmbientNodes();
    buildStrandAndBases();

    phase = "entering";
    phaseTime = 0;
    globalTime = 0;
    lastNow = performance.now();

    overlay.classList.add("open");
    rafId = requestAnimationFrame(loop);
  }

  function close() {
    showing = false;
    phase = "idle";
    dragging = null;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    overlay.classList.remove("open");
    topHud.classList.remove("visible");
    resultEl.classList.remove("open");
  }

  return { open, close, isActive: () => showing };
}
