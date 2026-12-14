// Procedural offline Web Audio engine for Mingzhu Walk v2.0
// Synthesizes engine RPM purr, dual-tone car horn, turn signal clicks,
// brake hiss, footsteps, ambient city breeze/rain, and landmark/mission chimes.

export function createAudioEngine() {
  let enabled = false;
  try {
    enabled = localStorage.getItem('mingzhu.v2.sound') !== 'false';
  } catch {}
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let ambientSrc = null;
  let ambientFilter = null;
  let ambientGain = null;
  let stepAccum = 0;
  let turnBlinkPrev = false;
  let brakeCooldown = 0;
  let running = false;

  function makeNoiseBuffer(audio) {
    const len = audio.sampleRate * 2;
    const buf = audio.createBuffer(1, len, audio.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 0.55;
    }
    return buf;
  }

  function setupGraph() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    noiseBuf = makeNoiseBuffer(ctx);
    master = ctx.createGain();
    master.gain.value = enabled ? 0.65 : 0;
    master.connect(ctx.destination);

    // Continuous smooth car engine synth (dual detuned oscillators + lowpass)
    engineOsc1 = ctx.createOscillator();
    engineOsc2 = ctx.createOscillator();
    engineFilter = ctx.createBiquadFilter();
    engineGain = ctx.createGain();
    engineOsc1.type = 'sawtooth';
    engineOsc2.type = 'triangle';
    engineOsc1.frequency.value = 48;
    engineOsc2.frequency.value = 96;
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 180;
    engineFilter.Q.value = 1.8;
    engineGain.gain.value = 0.0001;
    engineOsc1.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain).connect(master);
    engineOsc1.start();
    engineOsc2.start();

    // Continuous ambient city breeze / rain bed
    ambientSrc = ctx.createBufferSource();
    ambientSrc.buffer = noiseBuf;
    ambientSrc.loop = true;
    ambientFilter = ctx.createBiquadFilter();
    ambientFilter.type = 'bandpass';
    ambientFilter.frequency.value = 520;
    ambientFilter.Q.value = 0.7;
    ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.0001;
    ambientSrc.connect(ambientFilter).connect(ambientGain).connect(master);
    ambientSrc.start();

    return ctx;
  }

  function unlock() {
    if (!enabled) return;
    const audio = setupGraph();
    if (!audio) return;
    if (audio.state === 'suspended') {
      audio.resume().then(() => { running = audio.state === 'running'; }).catch(() => {});
    } else {
      running = audio.state === 'running';
    }
  }

  function tone(start, dur, f0, f1, peak, type = 'triangle') {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, start);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    osc.connect(g).connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function playFootstep(sprint) {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(sprint ? 820 : 620, now);
    f.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(sprint ? 0.095 : 0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    src.connect(f).connect(g).connect(master);
    src.start(now, Math.random() * 1.2, 0.08);
  }

  function playBrakeHiss(intensity) {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1950, now);
    f.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.11, intensity * 0.06), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(f).connect(g).connect(master);
    src.start(now, Math.random() * 1.0, 0.18);
  }

  return {
    get enabled() { return enabled; },
    setEnabled(next) {
      enabled = Boolean(next);
      try { localStorage.setItem('mingzhu.v2.sound', String(enabled)); } catch {}
      if (enabled) unlock();
      if (master && ctx) {
        master.gain.setTargetAtTime(enabled ? 0.65 : 0, ctx.currentTime, 0.04);
      }
      if (enabled) {
        setTimeout(() => {
          if (ctx && ctx.state === 'running') tone(ctx.currentTime, 0.1, 520, 660, 0.12, 'triangle');
        }, 40);
      }
    },
    unlock,
    playHorn() {
      unlock();
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      // Classic Chinese sedan dual-tone F4 + A4 horn
      tone(now, 0.34, 349.23, 347, 0.17, 'sawtooth');
      tone(now, 0.34, 440.0, 437, 0.15, 'sawtooth');
    },
    playCheckpoint() {
      unlock();
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        tone(now + idx * 0.075, 0.38, freq, freq, 0.16, 'triangle');
      });
    },
    playMissionStart() {
      unlock();
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      tone(now, 0.16, 440, 440, 0.13, 'triangle');
      tone(now + 0.11, 0.28, 659.25, 659.25, 0.15, 'triangle');
    },
    playMissionComplete() {
      unlock();
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      [587.33, 739.99, 880, 1174.66].forEach((freq, idx) => {
        tone(now + idx * 0.09, 0.48, freq, freq, 0.18, 'triangle');
      });
    },
    update({ dt, time, driving, speed, throttle, braking, steer, weather, sportMode, sprint, paused }) {
      if (!enabled || !ctx || ctx.state !== 'running' || paused) {
        if (engineGain && ctx) engineGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
        if (ambientGain && ctx) ambientGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
        return;
      }
      const now = ctx.currentTime;
      const absV = Math.abs(speed);

      // Engine RPM & filter tracking
      if (driving) {
        const rpmNorm = Math.min(1, absV / (sportMode ? 28 : 20));
        const baseFreq = (sportMode ? 54 : 44) + rpmNorm * (sportMode ? 128 : 88) + (throttle > 0 ? 11 : 0);
        engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
        engineOsc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.06);
        engineFilter.frequency.setTargetAtTime(170 + rpmNorm * (sportMode ? 680 : 420), now, 0.08);
        engineGain.gain.setTargetAtTime(0.055 + rpmNorm * 0.065 + (throttle !== 0 ? 0.02 : 0), now, 0.07);

        // Turn signal subtle tick
        const blink = Math.abs(steer) > 0.25 && Math.floor(time * 2.9) % 2 === 0;
        if (blink !== turnBlinkPrev && Math.abs(steer) > 0.25) {
          tone(now, 0.025, blink ? 1150 : 880, blink ? 950 : 720, 0.045, 'square');
        }
        turnBlinkPrev = blink;

        // Brake / skid hiss
        brakeCooldown = Math.max(0, brakeCooldown - dt);
        if (braking && absV > 7 && brakeCooldown <= 0) {
          playBrakeHiss(absV / 16);
          brakeCooldown = 0.26;
        }
      } else {
        engineGain.gain.setTargetAtTime(0.0001, now, 0.09);
        turnBlinkPrev = false;

        // Walking footsteps
        if (absV > 0.6) {
          stepAccum += absV * dt;
          const stride = sprint ? 2.25 : 1.7;
          if (stepAccum >= stride) {
            stepAccum %= stride;
            playFootstep(sprint);
          }
        } else {
          stepAccum = 0.8;
        }
      }

      // Ambient city breeze / rain bed
      const isRain = weather === 'rain';
      ambientFilter.frequency.setTargetAtTime(isRain ? 1450 : 420, now, 0.25);
      ambientFilter.Q.setTargetAtTime(isRain ? 0.45 : 0.9, now, 0.25);
      ambientGain.gain.setTargetAtTime(isRain ? 0.14 : 0.026, now, 0.25);
    },
  };
}
