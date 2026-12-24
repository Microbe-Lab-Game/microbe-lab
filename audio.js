/**
 * audio.js
 * WHAT: Procedural Web Audio API sound design & contextual ambient music
 *       for Microbe Lab. Zero external audio files needed.
 * HOW:  Synthesizes a watery droplet "plop" on phagocytosis snap-back,
 *       soft thuds on chipping, a shimmering sweep on immune boost,
 *       and a generative ambient soundscape that adapts to cell speed,
 *       microscope magnification, active digestion, and nearby threats.
 * WHY:  Keeping audio isolated in its own module means `simulation.js` stays
 *       pure math and sound can be muted or swapped per disease level later.
 */

// Calm pentatonic scale frequencies (D minor / F major ambient feel)
const PENTATONIC = [
  146.83, // D3
  174.61, // F3
  196.00, // G3
  220.00, // A3
  261.63, // C4
  293.66, // D4
  349.23, // F4
  392.00, // G4
  440.00, // A4
  523.25, // C5
];

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let padFilter = null;
  let padOscA = null;
  let padOscB = null;
  let tensionGain = null;
  let tensionOsc = null;

  let unlocked = false;
  let muted = false;
  let chimeTimer = 1.8;

  // Must be called inside a user gesture (pointerdown/touchstart) on mobile
  function unlock() {
    if (unlocked) {
      if (ctx && ctx.state === "suspended") ctx.resume();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.42;
    masterGain.connect(ctx.destination);

    // 1. Warm watery ambient pad (two softly detuned oscillators + low-pass)
    padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 340;
    padFilter.Q.value = 1.8;

    const padGain = ctx.createGain();
    padGain.gain.value = 0.14;

    padOscA = ctx.createOscillator();
    padOscA.type = "sine";
    padOscA.frequency.value = 73.42; // D2

    padOscB = ctx.createOscillator();
    padOscB.type = "triangle";
    padOscB.frequency.value = 110.0; // A2 (gentle fifth)
    padOscB.detune.value = 5;

    padOscA.connect(padFilter);
    padOscB.connect(padFilter);
    padFilter.connect(padGain);
    padGain.connect(masterGain);

    padOscA.start();
    padOscB.start();

    // 2. Subtle harmonic tension hum (fades in only when a larger enemy chases you)
    tensionGain = ctx.createGain();
    tensionGain.gain.value = 0;

    tensionOsc = ctx.createOscillator();
    tensionOsc.type = "sine";
    tensionOsc.frequency.value = 82.41; // E2 (mild dissonant tension against D2)
    tensionOsc.connect(tensionGain);
    tensionGain.connect(masterGain);
    tensionOsc.start();

    unlocked = true;
  }

  function setMuted(nextMuted) {
    muted = nextMuted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.08);
    }
  }

  // Quiet, watery bubble "plop" when phagocytosis pinches shut
  function playPlop(isEnemy = false, sizeRatio = 1.0) {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    // Bigger prey = slightly deeper, rounder plop
    const baseFreq = isEnemy ? 165 : Math.max(210, 320 - sizeRatio * 60);

    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq * 0.72, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, now + 0.14);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(750, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isEnemy ? 0.28 : 0.20, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.21);
  }

  // Soft muted bump when chipping a smaller enemy
  function playChip() {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.12);
  }

  // Brief airy sweep when a larger enemy triggers your immune response boost
  function playImmuneBoost() {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.24);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.36);
  }

  // Gentle watery droplet chime for the generative ambient music
  function playAmbientChime(magIndex, isDigesting) {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;
    const notePool = isDigesting
      ? PENTATONIC.slice(2, 9)
      : PENTATONIC.slice(0, 7);
    const freq = notePool[Math.floor(Math.random() * notePool.length)];
    // Higher magnifications (x800, x400) sit slightly brighter in pitch
    const pitchShift = magIndex <= 1 ? 1.5 : magIndex >= 4 ? 0.75 : 1.0;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * pitchShift, now);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + 2.5);
  }

  // Called every frame from main.js to adapt the ambient score to gameplay
  function update(state, dt) {
    if (!unlocked || muted || !ctx) return;

    const p = state.player;
    const scope = state.microscope;
    const now = ctx.currentTime;

    // 1. Pad pitch & filter shift smoothly with zoom level and swim speed
    const magDepth = scope.magIndex / 6; // 0 (x800) .. 1 (x10)
    const targetCutoff = 260 + p.speedRatio * 340 + (1 - magDepth) * 180;
    padFilter.frequency.setTargetAtTime(targetCutoff, now, 0.35);

    const rootFreq = magDepth > 0.65 ? 65.41 : magDepth > 0.3 ? 73.42 : 82.41;
    padOscA.frequency.setTargetAtTime(rootFreq, now, 1.2);
    padOscB.frequency.setTargetAtTime(rootFreq * 1.5, now, 1.2);

    // 2. Fade in subtle tension hum when any larger enemy is actively chasing
    const beingChased = state.enemies.some((e) => e.state === "chase");
    tensionGain.gain.setTargetAtTime(beingChased ? 0.075 : 0, now, 0.6);

    // 3. Schedule sparse, context-aware generative droplet chimes
    chimeTimer -= dt;
    if (chimeTimer <= 0) {
      const isDigesting = p.digesting.length > 0;
      playAmbientChime(scope.magIndex, isDigesting);
      // Play slightly more often while moving fast or digesting prey
      const baseWait = beingChased ? 1.15 : isDigesting ? 1.55 : 2.5;
      chimeTimer = baseWait + Math.random() * 1.9 - p.speedRatio * 0.45;
    }

    // 4. Consume one-shot sound events queued by simulation.js
    if (state.soundEvents && state.soundEvents.length > 0) {
      for (const ev of state.soundEvents) {
        if (ev.type === "plop") {
          playPlop(ev.isEnemy, ev.sizeRatio ?? 1.0);
        } else if (ev.type === "chip") {
          playChip();
        } else if (ev.type === "boost") {
          playImmuneBoost();
        }
      }
      state.soundEvents.length = 0;
    }
  }

  return {
    unlock,
    update,
    isMuted: () => muted,
    toggleMute() {
      unlock();
      setMuted(!muted);
      return muted;
    },
  };
}
