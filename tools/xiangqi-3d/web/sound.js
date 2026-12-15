// Offline Web Audio synthesizer for Chinese chess (Xiangqi) sound effects.

function createNoiseBuffer(ctx, duration = 0.08) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.28));
  }
  return buffer;
}

export function createSoundEngine(initialEnabled = true) {
  let enabled = Boolean(initialEnabled);
  let ctx = null;
  let noiseBuffer = null;

  function ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      noiseBuffer = createNoiseBuffer(ctx, 0.09);
    }
    return ctx;
  }

  function unlock() {
    if (!enabled) return;
    const audio = ensureContext();
    if (audio && audio.state === 'suspended') {
      audio.resume().catch(() => {});
    }
  }

  function withAudio(render) {
    if (!enabled) return;
    const audio = ensureContext();
    if (!audio) return;
    if (audio.state === 'running') {
      render(audio, audio.currentTime);
      return;
    }
    const requestedAt = performance.now();
    audio.resume().then(() => {
      if (enabled && audio.state === 'running' && performance.now() - requestedAt < 400) {
        render(audio, audio.currentTime);
      }
    }).catch(() => {});
  }

  function playWoodTap(audio, start, heavy) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 290, start);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 76 : 112, start + (heavy ? 0.11 : 0.08));
    gain.gain.setValueAtTime(heavy ? 0.24 : 0.17, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + (heavy ? 0.13 : 0.09));
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + (heavy ? 0.14 : 0.1));

    if (noiseBuffer) {
      const noise = audio.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = audio.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(heavy ? 1150 : 1650, start);
      filter.Q.setValueAtTime(1.6, start);
      const nGain = audio.createGain();
      nGain.gain.setValueAtTime(heavy ? 0.16 : 0.1, start);
      nGain.gain.exponentialRampToValueAtTime(0.001, start + 0.06);
      noise.connect(filter).connect(nGain).connect(audio.destination);
      noise.start(start);
      noise.stop(start + 0.07);
    }
  }

  function playTone(audio, start, duration, freqStart, freqEnd, peak, type = 'sine') {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  return {
    get enabled() { return enabled; },
    setEnabled(next) {
      enabled = Boolean(next);
      if (enabled) unlock();
    },
    unlock,
    playToggle() {
      withAudio((audio, now) => {
        playTone(audio, now, 0.09, 520, 660, 0.11, 'triangle');
      });
    },
    playMove(capture) {
      withAudio((audio, now) => {
        playWoodTap(audio, now, Boolean(capture));
      });
    },
    playCheck(capture = false) {
      withAudio((audio, now) => {
        // Piece placement click followed by unmistakable brass/gong warning double-strike.
        playWoodTap(audio, now, Boolean(capture));
        // Low war-drum accent
        playTone(audio, now + 0.03, 0.22, 155, 72, 0.24, 'triangle');
        // First sharp metallic warning strike ("将!")
        playTone(audio, now + 0.04, 0.26, 587.33, 575, 0.19, 'triangle');
        playTone(audio, now + 0.04, 0.22, 1174.66, 1160, 0.09, 'sine');
        // Second higher emphatic gong ring ("军!")
        playTone(audio, now + 0.17, 0.44, 783.99, 772, 0.22, 'triangle');
        playTone(audio, now + 0.17, 0.38, 1174.66, 1158, 0.12, 'sine');
        playTone(audio, now + 0.17, 0.34, 1567.98, 1545, 0.06, 'sine');
      });
    },
    playGameOver(outcome = 'win', capture = false) {
      withAudio((audio, now) => {
        playWoodTap(audio, now, Boolean(capture));
        if (outcome === 'win') {
          // Resonant celebratory Chinese pentatonic chord + gong
          playTone(audio, now + 0.04, 0.42, 196, 146.8, 0.22, 'triangle');
          const notes = [523.25, 659.25, 783.99, 1046.5];
          notes.forEach((freq, idx) => {
            playTone(audio, now + 0.05 + idx * 0.1, 0.52, freq, freq, 0.16, 'triangle');
            playTone(audio, now + 0.05 + idx * 0.1, 0.45, freq * 2, freq * 2, 0.05, 'sine');
          });
        } else if (outcome === 'lose') {
          // Solemn descending resolution
          playTone(audio, now + 0.04, 0.45, 165, 98, 0.22, 'triangle');
          playTone(audio, now + 0.06, 0.34, 440, 415, 0.16, 'triangle');
          playTone(audio, now + 0.24, 0.52, 329.63, 293.66, 0.18, 'triangle');
        } else {
          // Balanced draw chime
          playTone(audio, now + 0.05, 0.35, 523.25, 523.25, 0.14, 'triangle');
          playTone(audio, now + 0.20, 0.45, 587.33, 587.33, 0.14, 'triangle');
        }
      });
    },
  };
}
