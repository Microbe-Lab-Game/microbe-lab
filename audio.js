/**
 * audio.js
 * WHAT: Lush, atmospheric Web Audio API sound design & generative ambient music
 *       for Microbe Lab. Zero external MP3 files needed.
 * HOW:  Uses a procedurally generated algorithmic reverb (`ConvolverNode`),
 *       glassy water-drop / glockenspiel overtones on phagocytosis, evolving
 *       swelling pad chords (no constant flat drone), a minor-key phased
 *       pad/lead that fades in during chases, and a jarring microscopic glitch
 *       burst when attacked.
 * WHY:  Keeping audio isolated in its own module means `simulation.js` stays
 *       pure math and soundscapes can be swapped per disease level later.
 */

// Bright crystalline pentatonic notes (D minor / F major feel)
const CHIME_NOTES = [
  293.66, // D4
  349.23, // F4
  392.00, // G4
  440.00, // A4
  523.25, // C5
  587.33, // D5
  698.46, // F5
  783.99, // G5
  880.00, // A5
];

// Lush ambient chord voicings (frequencies in Hz)
const CALM_CHORDS = [
  [146.83, 220.00, 261.63, 329.63], // Dm9
  [174.61, 220.00, 261.63, 329.63], // Fmaj7
  [130.81, 196.00, 246.94, 293.66], // Cmaj9
  [116.54, 174.61, 220.00, 293.66], // Bbmaj7
];

// Minor-key tension notes for chase sequences
const CHASE_SCALE = [
  293.66, // D4
  329.63, // E4
  349.23, // F4
  440.00, // A4
  466.16, // Bb4
  554.37, // C#5 (harmonic minor pull)
];

// Generate a silky, dark-field stereo reverb impulse response in memory
function createReverbImpulse(ctx, duration = 2.8, decay = 2.6) {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const n = Math.random() * 2 - 1;
      // Gently low-pass the noise tail so it sounds like warm water/space
      lastOut = lastOut * 0.72 + n * 0.28;
      const env = Math.pow(1 - i / length, decay);
      data[i] = lastOut * env;
    }
  }
  return impulse;
}

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let dryBus = null;
  let reverbBus = null;

  // Chase minor-key phased pad bus
  let chaseGain = null;
  let chaseFilter = null;
  let chaseLfo = null;
  let chaseOscA = null;
  let chaseOscB = null;

  let unlocked = false;
  let muted = false;

  let chordTimer = 0.6;
  let chordIndex = 0;
  let chimeTimer = 1.9;
  let chaseArpTimer = 0.4;
  let chaseLevel = 0;

  function unlock() {
    if (unlocked) {
      if (ctx && ctx.state === "suspended") ctx.resume();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.48;
    masterGain.connect(ctx.destination);

    // Dry bus + shared lush algorithmic reverb bus
    dryBus = ctx.createGain();
    dryBus.gain.value = 0.72;
    dryBus.connect(masterGain);

    const convolver = ctx.createConvolver();
    convolver.buffer = createReverbImpulse(ctx, 3.0, 2.8);

    reverbBus = ctx.createGain();
    reverbBus.gain.value = 0.58;
    convolver.connect(reverbBus);
    reverbBus.connect(masterGain);

    // Helper node alias for routing to reverb
    reverbBus.input = convolver;

    // Minor-key phased chase pad (silent unless a larger enemy is chasing)
    chaseGain = ctx.createGain();
    chaseGain.gain.value = 0;

    chaseFilter = ctx.createBiquadFilter();
    chaseFilter.type = "bandpass";
    chaseFilter.frequency.value = 420;
    chaseFilter.Q.value = 2.6;

    // Slow phasing LFO sweeping the filter cutoff during a chase
    chaseLfo = ctx.createOscillator();
    chaseLfo.type = "sine";
    chaseLfo.frequency.value = 0.55;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 220;
    chaseLfo.connect(lfoDepth);
    lfoDepth.connect(chaseFilter.frequency);
    chaseLfo.start();

    chaseOscA = ctx.createOscillator();
    chaseOscA.type = "sawtooth";
    chaseOscA.frequency.value = 146.83; // D3

    chaseOscB = ctx.createOscillator();
    chaseOscB.type = "triangle";
    chaseOscB.frequency.value = 155.56; // Eb3/F tension detune
    chaseOscB.detune.value = -9;

    const chasePre = ctx.createGain();
    chasePre.gain.value = 0.12;

    chaseOscA.connect(chasePre);
    chaseOscB.connect(chasePre);
    chasePre.connect(chaseFilter);
    chaseFilter.connect(chaseGain);
    chaseGain.connect(dryBus);
    chaseGain.connect(reverbBus.input);

    chaseOscA.start();
    chaseOscB.start();

    unlocked = true;
  }

  function setMuted(nextMuted) {
    muted = nextMuted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.48, ctx.currentTime, 0.08);
    }
  }

  // Swelling atmospheric chord pad (breathes in and out with silence between)
  function triggerPadChord(magIndex) {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;
    const chord = CALM_CHORDS[chordIndex % CALM_CHORDS.length];
    chordIndex += 1;

    // Higher magnifications (x800, x400) sit slightly brighter & airier
    const octaveMult = magIndex <= 1 ? 1.5 : magIndex >= 4 ? 0.85 : 1.0;

    chord.forEach((baseFreq, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = i % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = baseFreq * octaveMult;
      osc.detune.value = (i - 1.5) * 4.5; // Gentle organic chorus width

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.exponentialRampToValueAtTime(760, now + 3.2);
      filter.frequency.exponentialRampToValueAtTime(240, now + 7.5);

      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(0.038, now + 2.6 + i * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 7.8);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(reverbBus.input);
      gain.connect(dryBus);

      osc.start(now);
      osc.stop(now + 8.0);
    });
  }

  // Bright, glassy water-drop / glockenspiel "plop" when phagocytosis seals
  function playPlop(isEnemy = false, sizeRatio = 1.0) {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;
    const baseFreq = isEnemy
      ? 392.0 // G4 warm bell for swallowed enemy
      : Math.max(523.25, 783.99 - sizeRatio * 140); // Bright C5..G5 droplet

    // Fundamental sine (water drop pitch-rise)
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(baseFreq * 0.88, now);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.038);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.14);

    // Subtle glassy glockenspiel overtone (~2.76x harmonic)
    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(baseFreq * 2.76, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.001, now);
    g1.gain.linearRampToValueAtTime(isEnemy ? 0.16 : 0.12, now + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.0008, now + (isEnemy ? 0.65 : 0.42));

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0008, now);
    g2.gain.linearRampToValueAtTime(isEnemy ? 0.045 : 0.032, now + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(dryBus);
    g1.connect(reverbBus.input);
    g2.connect(dryBus);
    g2.connect(reverbBus.input);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.7);
    osc2.stop(now + 0.2);
  }

  // Soft muted glassy tick when chipping a smaller enemy
  function playChip() {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.075);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);

    osc.connect(gain);
    gain.connect(dryBus);
    gain.connect(reverbBus.input);

    osc.start(now);
    osc.stop(now + 0.11);
  }

  // Jarring microscopic "glitch" tear when attacked by a larger enemy
  function playAttackGlitch() {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;

    // 1. Short band-passed white-noise tear
    const bufLen = Math.floor(ctx.sampleRate * 0.13);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.11);
    bp.Q.value = 3.2;

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    noise.connect(bp);
    bp.connect(ng);
    ng.connect(dryBus);
    noise.start(now);

    // 2. Rapid pitch-stuttered dissonant grain
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.setValueAtTime(92, now + 0.028);
    osc.frequency.setValueAtTime(310, now + 0.055);
    osc.frequency.setValueAtTime(74, now + 0.088);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 980;

    og.gain.setValueAtTime(0.14, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(lp);
    lp.connect(og);
    og.connect(dryBus);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Sparse crystalline ambient droplet chime
  function playAmbientChime(magIndex, isDigesting) {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;
    const pool = isDigesting ? CHIME_NOTES.slice(2) : CHIME_NOTES.slice(0, 7);
    const freq = pool[Math.floor(Math.random() * pool.length)];
    const shift = magIndex <= 1 ? 1.25 : magIndex >= 4 ? 0.85 : 1.0;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * shift, now);

    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 2.2);

    osc.connect(gain);
    gain.connect(reverbBus.input);

    osc.start(now);
    osc.stop(now + 2.3);
  }

  // Subtle minor-key phased pulse note when being chased
  function playChaseNote() {
    if (!unlocked || muted || !ctx) return;

    const now = ctx.currentTime;
    const freq = CHASE_SCALE[Math.floor(Math.random() * CHASE_SCALE.length)];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);

    filter.type = "lowpass";
    filter.frequency.value = 1200;

    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.045 * chaseLevel, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.9);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(reverbBus.input);

    osc.start(now);
    osc.stop(now + 0.95);
  }

  function update(state, dt) {
    if (!unlocked || muted || !ctx) return;

    const p = state.player;
    const scope = state.microscope;
    const now = ctx.currentTime;
    const beingChased = state.enemies.some((e) => e.state === "chase");

    // Smoothly fade minor-key phased chase pad in/out
    const targetChase = beingChased ? 1.0 : 0.0;
    chaseLevel += (targetChase - chaseLevel) * Math.min(1, dt * 1.6);
    chaseGain.gain.setTargetAtTime(chaseLevel * 0.24, now, 0.25);

    // 1. Evolving swelling pad chords (with quiet breathing room between them)
    chordTimer -= dt;
    if (chordTimer <= 0) {
      triggerPadChord(scope.magIndex);
      chordTimer = beingChased ? 6.5 : 8.5 + Math.random() * 2.5;
    }

    // 2. Sparse glassy ambient chimes
    chimeTimer -= dt;
    if (chimeTimer <= 0) {
      playAmbientChime(scope.magIndex, p.digesting.length > 0);
      const baseWait = p.digesting.length > 0 ? 1.8 : 2.8;
      chimeTimer = Math.max(0.9, baseWait + Math.random() * 2.2 - p.speedRatio * 0.5);
    }

    // 3. Minor-key pulsing lead notes when actively chased
    if (chaseLevel > 0.2) {
      chaseArpTimer -= dt;
      if (chaseArpTimer <= 0) {
        playChaseNote();
        chaseArpTimer = 0.42 + Math.random() * 0.35;
      }
    }

    // 4. Consume one-shot sound events queued by simulation.js
    if (state.soundEvents && state.soundEvents.length > 0) {
      for (const ev of state.soundEvents) {
        if (ev.type === "plop") {
          playPlop(ev.isEnemy, ev.sizeRatio ?? 1.0);
        } else if (ev.type === "chip") {
          playChip();
        } else if (ev.type === "boost") {
          playAttackGlitch();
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
