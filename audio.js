/**
 * audio.js
 * WHAT: Procedural Web Audio API sound design & generative ambient music
 *       for Microbe Lab (zero external MP3s).
 * HOW:  Uses an algorithmic reverb tail, glassy FM/overtone plops, swelling
 *       ambient chord pads, a phased minor-key chase layer, a jarring glitch
 *       tear on attack, and crystalline mutation shimmer chimes.
 * WHY:  Keeps all audio isolated from simulation and rendering, and unlocks
 *       cleanly on the first mobile/tablet touch.
 */

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let reverbNode = null;
  let reverbSend = null;

  let initialized = false;
  let muted = false;

  // Ambient pad scheduler state
  let nextChordTime = 0;
  let chordIndex = 0;

  // Chase layer state (minor-key phased pad)
  let chaseGain = null;
  let chaseFilter = null;
  let chaseOsc1 = null;
  let chaseOsc2 = null;
  let chaseActive = 0;

  // Warm atmospheric chord voicings (Hz): Dm9, Fmaj7, Bbmaj7, Am7
  const chords = [
    [146.83, 220.00, 261.63, 329.63],
    [174.61, 220.00, 261.63, 329.63],
    [116.54, 174.61, 220.00, 293.66],
    [110.00, 164.81, 196.00, 261.63],
  ];

  // Pentatonic scale for glassy water-drop/glockenspiel plops (D minor / F major)
  const plopNotes = [587.33, 659.25, 698.46, 880.00, 1046.50, 1174.66];

  // Generate a soft, stereo-ish decaying algorithmic reverb impulse response
  function createReverbImpulse(audioCtx, duration = 2.4, decay = 2.8) {
    const rate = audioCtx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = audioCtx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        // Gentle pink-ish noise smoothed by a simple low-pass filter
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.04 * white) / 1.04;
        const env = Math.pow(1 - i / length, decay);
        data[i] = lastOut * env * 2.2;
      }
    }
    return impulse;
  }

  function unlock() {
    if (initialized) {
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.72;
    masterGain.connect(ctx.destination);

    musicGain = ctx.createGain();
    musicGain.gain.value = 0.42;
    musicGain.connect(masterGain);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.85;
    sfxGain.connect(masterGain);

    // Algorithmic reverb bus
    reverbNode = ctx.createConvolver();
    reverbNode.buffer = createReverbImpulse(ctx, 2.5, 2.6);

    reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.45;
    reverbSend.connect(reverbNode);
    reverbNode.connect(masterGain);

    // Phased minor-key chase pad (silent until an enemy locks on)
    chaseFilter = ctx.createBiquadFilter();
    chaseFilter.type = "lowpass";
    chaseFilter.frequency.value = 340;
    chaseFilter.Q.value = 3.2;

    chaseGain = ctx.createGain();
    chaseGain.gain.value = 0.0001;

    chaseOsc1 = ctx.createOscillator();
    chaseOsc1.type = "sawtooth";
    chaseOsc1.frequency.value = 146.83; // D3

    chaseOsc2 = ctx.createOscillator();
    chaseOsc2.type = "triangle";
    chaseOsc2.frequency.value = 146.83 * 1.498; // ~A3 slightly detuned for phasing
    chaseOsc2.detune.value = 11;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.35;
    lfoGain.gain.value = 210;
    lfo.connect(lfoGain);
    lfoGain.connect(chaseFilter.frequency);
    lfo.start();

    chaseOsc1.connect(chaseFilter);
    chaseOsc2.connect(chaseFilter);
    chaseFilter.connect(chaseGain);
    chaseGain.connect(musicGain);
    chaseGain.connect(reverbSend);

    chaseOsc1.start();
    chaseOsc2.start();

    nextChordTime = ctx.currentTime + 0.4;
    initialized = true;
  }

  function setMuted(isMuted) {
    muted = Boolean(isMuted);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.04);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  // Swelling ambient pad chord with quiet breathing space between chords
  function schedulePadChord(startTime) {
    const chord = chords[chordIndex % chords.length];
    chordIndex += 1;

    const attack = 3.2;
    const hold = 1.6;
    const release = 4.4;
    const total = attack + hold + release;

    for (const freq of chord) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 6;

      filter.type = "lowpass";
      filter.frequency.value = 480 + Math.random() * 180;

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.055, startTime + attack);
      gain.gain.setValueAtTime(0.055, startTime + attack + hold);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + total);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(musicGain);
      gain.connect(reverbSend);

      osc.start(startTime);
      osc.stop(startTime + total + 0.1);
    }

    // Leave natural quiet space before the next chord blooms
    nextChordTime = startTime + total + 2.0 + Math.random() * 1.5;
  }

  // Glassy water-drop / glockenspiel chime with subtle metallic overtone
  function playPlop() {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;
    const baseFreq = plopNotes[Math.floor(Math.random() * plopNotes.length)];

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(baseFreq * 0.96, now);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.035);

    // Subtle inharmonic bell/glass overtone (~2.76x fundamental)
    osc2.type = "sine";
    osc2.frequency.value = baseFreq * 2.756;

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.22, now);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

    osc1.connect(gain);
    osc2.connect(overGain);
    overGain.connect(gain);
    gain.connect(sfxGain);
    gain.connect(reverbSend);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.62);
    osc2.stop(now + 0.62);
  }

  // Jarring microscopic glitch tear when chipped by a larger enemy
  function playGlitchHit() {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;

    // 1. Rapid pitch-stuttered FM grain
    const osc = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.setValueAtTime(95, now + 0.035);
    osc.frequency.setValueAtTime(310, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.14);

    mod.type = "square";
    mod.frequency.value = 68;
    modGain.gain.value = 180;

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    mod.connect(modGain);
    modGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(sfxGain);

    osc.start(now);
    mod.start(now);
    osc.stop(now + 0.16);
    mod.stop(now + 0.16);

    // 2. Short band-passed white-noise tear
    const bufLen = Math.floor(ctx.sampleRate * 0.11);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1400, now);
    bp.Q.value = 2.0;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.2, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(sfxGain);
    noise.start(now);
  }

  // Soft shimmering whoosh for cyan immune response boost
  function playBoost() {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.22);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(gain);
    gain.connect(sfxGain);
    gain.connect(reverbSend);

    osc.start(now);
    osc.stop(now + 0.36);
  }

  // Crystalline rising arpeggio shimmer when a Growth Accelerator opens the picker
  function playMutationOpen() {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 698.46, 880.00, 1046.50, 1318.51]; // D5 F5 A5 C6 E6

    notes.forEach((freq, i) => {
      const start = now + i * 0.065;
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const overGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = freq;

      over.type = "sine";
      over.frequency.value = freq * 2.003; // Gentle airy shimmer octave
      overGain.gain.setValueAtTime(0.14, start);
      overGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.95);

      osc.connect(gain);
      over.connect(overGain);
      overGain.connect(gain);
      gain.connect(sfxGain);
      gain.connect(reverbSend);

      osc.start(start);
      over.start(start);
      osc.stop(start + 1.0);
      over.stop(start + 1.0);
    });
  }

  // Warm resolving bell chord when selecting a mutation card
  function playMutationPick() {
    if (!initialized || muted || !ctx) return;
    const now = ctx.currentTime;
    const chord = [587.33, 880.00, 1479.98]; // D5 + A5 + F#6 (bright resolve)

    chord.forEach((freq, i) => {
      const start = now + i * 0.025;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = freq;

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.78);

      osc.connect(gain);
      gain.connect(sfxGain);
      gain.connect(reverbSend);

      osc.start(start);
      osc.stop(start + 0.82);
    });
  }

  // Call once per animation frame with the latest simulation state
  function update(state) {
    if (!initialized || !ctx) return;
    const now = ctx.currentTime;

    // 1. Schedule evolving atmospheric pad chords
    if (now >= nextChordTime) {
      schedulePadChord(now);
    }

    // 2. Smoothly fade in the minor-key phased chase layer if any enemy is chasing
    const isChased =
      state && Array.isArray(state.enemies)
        ? state.enemies.some((e) => e.state === "chase")
        : false;
    const targetChase = isChased ? 1 : 0;
    chaseActive += (targetChase - chaseActive) * 0.04;

    if (chaseGain) {
      chaseGain.gain.setTargetAtTime(
        Math.max(0.0001, chaseActive * 0.14),
        now,
        0.25
      );
    }

    // 3. Drain queued sound events from simulation.js
    if (state && Array.isArray(state.soundEvents) && state.soundEvents.length > 0) {
      while (state.soundEvents.length > 0) {
        const evt = state.soundEvents.shift();
        if (evt === "plop") playPlop();
        else if (evt === "chip") playGlitchHit();
        else if (evt === "boost") playBoost();
        else if (evt === "mutation_open") playMutationOpen();
        else if (evt === "mutation_pick") playMutationPick();
      }
    }
  }

  return {
    unlock,
    update,
    setMuted,
    toggleMute,
    isMuted,
  };
}
