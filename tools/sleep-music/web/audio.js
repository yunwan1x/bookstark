"use strict";

class SleepAudio {
  constructor(onFinish, onState) {
    this.onFinish = onFinish;
    this.onState = onState;
    this.layers = new Map();
    this.buffers = new Map();
    this.generation = 0;
  }

  async resume() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw Error("当前浏览器不支持 Web Audio");
    if (!this.context) {
      const context = this.context = new Audio();
      this.master = context.createGain();
      this.master.gain.value = 0;
      this.fade = context.createGain();
      // Leave quiet mixes alone and soften peaks when several loud layers coincide.
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -9;
      compressor.knee.value = 4;
      compressor.ratio.value = 10;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.24;
      this.master.connect(compressor).connect(this.fade).connect(context.destination);
      context.onstatechange = () => {
        if (this.context === context) this.onState();
      };
    }
    await this.context.resume();
  }

  pause() {
    return this.context.suspend();
  }

  get isPlaying() {
    return this.context?.state === "running" && this.layers.size > 0;
  }

  get remaining() {
    if (!this.alarm) return null;
    return Math.max(0, this.deadline - this.context.currentTime);
  }

  level(value) {
    if (!this.context) return;
    this.master.gain.setTargetAtTime(value / 100 * 0.6, this.context.currentTime, 0.15);
  }

  cancelTimer() {
    if (!this.alarm) return;
    this.alarm.onended = null;
    this.alarm.stop();
    this.alarm = null;
  }

  time(minutes, fadeMinutes) {
    this.cancelTimer();
    const context = this.context;
    if (!context) return;
    const now = context.currentTime;
    this.fade.gain.cancelScheduledValues(now);
    this.fade.gain.setValueAtTime(1, now);
    if (!minutes) return;
    this.deadline = now + minutes * 60;
    const fadeSeconds = Math.min(minutes, fadeMinutes) * 60;
    if (fadeSeconds) {
      this.fade.gain.setValueAtTime(1, this.deadline - fadeSeconds);
      this.fade.gain.linearRampToValueAtTime(0, this.deadline);
    }

    // The audio clock also drives the timer when rendering is throttled.
    const alarm = this.alarm = context.createConstantSource();
    alarm.offset.value = 0;
    alarm.connect(this.fade);
    alarm.onended = () => {
      if (this.alarm !== alarm) return;
      this.alarm = null;
      this.onFinish();
    };
    alarm.start(now);
    alarm.stop(this.deadline);
  }

  async getBuffer(id, sound, readImport) {
    const key = sound.file || id;
    if (this.buffers.has(key)) return this.buffers.get(key);
    const load = async () => {
      if (!sound.file && !sound.custom) return this.generate(id);
      let data;
      if (sound.custom) {
        data = await readImport(sound.custom);
      } else {
        const embedded = document.getElementById("audio-" + sound.file)?.textContent.trim();
        if (embedded) {
          data = Uint8Array.from(atob(embedded), value => value.charCodeAt(0)).buffer;
        } else {
          const response = await fetch("./media/" + sound.file + ".mp3");
          if (!response.ok) throw Error("声音素材加载失败");
          data = await response.arrayBuffer();
        }
      }
      const decoded = await this.context.decodeAudioData(data);
      if (decoded.duration > 900) throw Error("请选取不超过 15 分钟的音频");
      return id === "thunder" || sound.prelooped ? decoded : this.blendLoop(decoded, sound.equalPowerLoop);
    };
    const pending = load().catch(error => {
      this.buffers.delete(key);
      throw error;
    });
    this.buffers.set(key, pending);
    return pending;
  }

  blendLoop(buffer, equalPower = false) {
    const overlap = Math.floor(Math.min(1.2, buffer.duration / 8) * buffer.sampleRate);
    if (!overlap) return buffer;
    const length = buffer.length - overlap;
    const loop = this.context.createBuffer(buffer.numberOfChannels, length, buffer.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const input = buffer.getChannelData(channel);
      const output = loop.getChannelData(channel);
      output.set(input.subarray(overlap));
      for (let index = 0; index < overlap; index++) {
        const progress = (index + 1) / overlap;
        const mix = progress * progress * (3 - 2 * progress);
        const tail = length - overlap + index;
        const tailWeight = equalPower ? Math.sqrt(1 - mix) : 1 - mix;
        const headWeight = equalPower ? Math.sqrt(mix) : mix;
        output[tail] = output[tail] * tailWeight + input[index] * headWeight;
      }
    }
    return loop;
  }

  generate(id) {
    const rate = 24000;
    const piano = id === "piano";
    const duration = piano ? 32 : 12;
    const buffer = this.context.createBuffer(1, duration * rate, rate);
    const output = buffer.getChannelData(0);
    if (piano) {
      // An original sparse, repeating arpeggio with soft decaying harmonics.
      const notes = [130.81, 196, 261.63, 329.63, 146.83, 220, 261.63, 293.66];
      for (const [index, pitch] of notes.entries()) {
        const start = Math.round(index * 3.8 * rate);
        const end = Math.min(output.length, start + 5 * rate);
        for (let sample = start; sample < end; sample++) {
          const t = (sample - start) / rate;
          const phase = 2 * Math.PI * pitch * t;
          const shape = Math.min(1, t / 0.08) * Math.exp(-1.65 * t);
          output[sample] += (Math.sin(phase) + 0.24 * Math.sin(phase * 2.002)) * shape * 0.21;
        }
      }
    } else {
      let slow = 0;
      let fast = 0;
      for (let index = 0; index < output.length; index++) {
        const sample = Math.random() * 2 - 1;
        slow = slow * 0.991 + sample * 0.009;
        fast = fast * 0.90 + sample * 0.10;
        const t = index / rate;
        if (id === "white") output[index] = sample * 0.24;
        if (id === "pink") output[index] = slow * 1.32 + fast * 0.42 + sample * 0.028;
        if (id === "brown") output[index] = slow * 2.1;
        if (id === "fan") {
          output[index] = fast * 0.56 + slow * 0.55 + 0.035 * Math.sin(t * Math.PI * 146);
        }
      }
    }
    return this.blendLoop(buffer);
  }

  async sync(entries, getSound, readImport, frequency) {
    const generation = ++this.generation;
    this.frequency = frequency;
    const selected = new Set(entries.map(track => track.id));
    for (const [id, layer] of this.layers) {
      if (!selected.has(id)) this.remove(id, layer);
    }
    const failed = [];
    await Promise.all(entries.map(async track => {
      const sound = getSound(track.id);
      const current = this.layers.get(track.id);
      if (current) {
        this.setGain(track, sound);
        return;
      }
      try {
        const buffer = await this.getBuffer(track.id, sound, readImport);
        if (generation !== this.generation || this.layers.has(track.id)) return;
        this.add(track, sound, buffer);
      } catch (error) {
        if (generation === this.generation) failed.push({ name: sound.name, error });
      }
    }));
    return failed;
  }

  setGain(track, sound) {
    const layer = this.layers.get(track.id);
    if (!layer) return;
    const gain = track.muted ? 0 : track.volume / 100 * (sound.scale || 0.75);
    layer.gain.gain.setTargetAtTime(gain, this.context.currentTime, 0.12);
  }

  add(track, sound, buffer) {
    const context = this.context;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(this.master);
    const layer = { gain, source: null };
    this.layers.set(track.id, layer);
    this.setGain(track, sound);
    const start = (delay, loop) => {
      const source = layer.source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      if (sound.filter) {
        const filter = context.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = sound.filter;
        source.connect(filter).connect(gain);
      } else {
        source.connect(gain);
      }
      if (track.id === "thunder") {
        source.onended = () => {
          if (this.layers.get(track.id) === layer) {
            const base = { rare: 80, normal: 38, often: 12 }[this.frequency] || 38;
            start(base + Math.random() * base, false);
          }
        };
      }
      source.start(context.currentTime + delay);
    };
    if (track.id === "thunder") start(4 + Math.random() * 8, false);
    else start(0, true);
  }

  remove(id, layer, immediate = false) {
    const now = this.context.currentTime;
    this.layers.delete(id);
    layer.source.onended = null;
    if (immediate) {
      layer.source.stop();
      layer.gain.disconnect();
      return;
    }
    layer.gain.gain.setTargetAtTime(0, now, 0.04);
    layer.source.stop(now + 0.24);
    layer.source.onended = () => layer.gain.disconnect();
  }

  stop() {
    this.generation++;
    this.cancelTimer();
    for (const [id, layer] of this.layers) this.remove(id, layer, true);
    if (this.context?.state === "running") return this.context.suspend();
  }
}
