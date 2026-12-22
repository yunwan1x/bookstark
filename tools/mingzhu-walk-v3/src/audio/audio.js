import {streetMixer} from './street-sound.js';
import {regionalBed,regionalEvent} from './regional-audio.js';
import {venueSound} from './venue-cues.js';
// Procedural offline Web Audio engine for Mingzhu Walk v2.0
// Synthesizes engine RPM purr, dual-tone car horn, turn signal clicks,
// brake hiss, footsteps, ambient city breeze/rain, and landmark/mission chimes.

// Only consume a line when the mixer accepts it. A scene change can bring
// the next thought forward, but never bypasses the quiet interval.
export function thoughtRotation(play,random=Math.random){
  const ids=Array.from({length:20},(_,i)=>i);
  const sayings=ids.map(i=>i+20);
  const school=new Set([2,4,6,7,8,9,13,14,15,18,24,25,35]);
  function validPool(pool,all,last){
    return Array.isArray(pool)&&pool.every(i=>all.includes(i)&&i!==last)
      &&new Set(pool).size===pool.length;
  }
  // The nickname is a recurring aside, independent of the shuffled story.
  let untilNickname=1+Math.floor(random()*2);
  let remaining=ids.slice(),last=-1,scene,due=0,earliest=0;
  // Older saves only have the story pool. Start the new sayings right away.
  let phrases=sayings.slice(),lastPhrase=-1,sayNext=true;
  try{
    const s=JSON.parse(localStorage.getItem('mingzhu.thoughts'));
    if(Number.isInteger(s?.untilNickname)&&s.untilNickname>=0&&s.untilNickname<=4)untilNickname=s.untilNickname;
    if(ids.includes(s?.last)&&validPool(s.remaining,ids,s.last))({remaining,last}=s);
    if(sayings.includes(s?.lastPhrase)&&validPool(s.phrases,sayings,s.lastPhrase)){
      ({phrases,lastPhrase}=s);
      sayNext=s.sayNext===true;
    }
  }catch{}
  return (now,location)=>{
    if(!scene)due=now+4000+random()*4000;
    else if(scene!==location&&location!=='street')
      due=Math.min(due,Math.max(earliest,now+4000+random()*5000));
    scene=location;
    if(now<due)return false;
    const nickname=untilNickname===0;
    const pool=sayNext?(phrases.length?phrases:sayings):(remaining.length?remaining:ids);
    let choices=pool.filter(i=>i!==(sayNext?lastPhrase:last));
    if(location==='school'&&choices.some(i=>school.has(i)))choices=choices.filter(i=>school.has(i));
    const index=choices[Math.floor(random()*choices.length)];
    if(!play(nickname?'nickname':'kid'+String(index).padStart(2,'0'))){
      due=now+2000;
      return false;
    }
    if(nickname)untilNickname=2+Math.floor(random()*3);
    else{
      untilNickname--;
      const rest=pool.filter(i=>i!==index);
      if(sayNext){lastPhrase=index;phrases=rest;}
      else{last=index;remaining=rest;}
      sayNext=!sayNext;
    }
    try{localStorage.setItem('mingzhu.thoughts',JSON.stringify({remaining,last,phrases,lastPhrase,sayNext,untilNickname}));}catch{}
    earliest=now+10000;
    due=now+10000+random()*10000;
    return true;
  };
}

export function createAudioEngine({thoughtRandom=Math.random}={}) {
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
  let birdAt = 0,streetChannel,venueChannel;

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

  // The compressed bank and its sample offsets share the existing audio module.
  const cues=/* voice-index */{};
  let voices=true,bank,activeVoice,serial=0,voicePriority=0;
  try{voices=localStorage.getItem('mingzhu.voice')!=='off';}catch{}
  function quiet(){
    serial++;voicePriority=0;
    if(activeVoice){activeVoice.stop();activeVoice=null;}
    const caption=document.getElementById('voice-caption');
    if(caption)caption.hidden=true;
  }
  function speak(id,{gain=1,pan=0,priority=1}={}){
    const cue=cues[id];
    if(!cue||!enabled||!voices||!ctx||document.hidden||voicePriority>=priority)return false;
    quiet();
    voicePriority=priority;
    const request=serial;
    const caption=document.getElementById('voice-caption');
    const [start,duration,line,who]=cue;
    bank??=ctx.decodeAudioData(Uint8Array.from(atob('VOICE_MP3_BASE64'),ch=>ch.charCodeAt(0)).buffer);
    bank.then(buffer=>{
      if(request!==serial||document.hidden)return;
      const source=ctx.createBufferSource(),level=ctx.createGain(),stereo=ctx.createStereoPanner();
      source.buffer=buffer;activeVoice=source;
      stereo.pan.value=Math.max(-1,Math.min(1,pan));
      level.gain.value=gain;
      source.connect(stereo).connect(level).connect(master);
      source.onended=()=>{
        source.disconnect();stereo.disconnect();level.disconnect();
        if(activeVoice===source){activeVoice=null;voicePriority=0;caption.hidden=true;}
      };
      caption.textContent=who+'　'+line;caption.hidden=false;
      source.start(0,start,duration);
    }).catch(error=>{if(request===serial){bank=null;quiet();console.warn('角色语音加载失败',error);}});
    return true;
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
    speak,quiet,
    thought:thoughtRotation(id=>ctx?.state==='running'&&speak(id),thoughtRandom),
    get audible(){return enabled&&voices&&ctx?.state==='running';},
    get voices(){return voices;},
    setVoices(on){
      voices=on;
      if(!on)quiet();
      try{localStorage.setItem('mingzhu.voice',on?'on':'off');}catch{}
    },
    get enabled() { return enabled; },
    setEnabled(next) {
      enabled = Boolean(next);
      try { localStorage.setItem('mingzhu.v2.sound', String(enabled)); } catch {}
      if (enabled) unlock();else quiet();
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
    playVenueNote(hz){
      if(enabled&&ctx?.state==='running')tone(ctx.currentTime,.21,hz,hz,.062,'triangle');
    },
    playImpact(k){
      if(!enabled||ctx?.state!=='running')return;
      const t=ctx.currentTime;
      tone(t,.16,115,34,.17*k,'sine');tone(t,.08,290,73,.09*k,'triangle');
      playBrakeHiss(k*.85);
    },
    venueLevel(level){
      if(ctx?.state==='running'&&(level||venueChannel))(venueChannel??=venueSound(ctx,master,noiseBuf)).level(level);
    },
    venueNote(...note){if(enabled&&ctx?.state==='running')venueChannel?.note(...note);},
    venueEvent(kind){if(enabled&&ctx?.state==='running')(venueChannel??=venueSound(ctx,master,noiseBuf)).event(kind);},
    streetSound(info){if(!enabled||ctx?.state!=='running'||!noiseBuf)return;if(info||streetChannel)(streetChannel??=streetMixer(ctx,master,noiseBuf)).update(info);},
    streetEvent(kind,volume=1,pan=0){if(enabled&&ctx?.state==='running'&&noiseBuf)(streetChannel??=streetMixer(ctx,master,noiseBuf)).event(kind,volume,pan);},
    bridgeJoint(echo,gain){
      if(!enabled||ctx?.state!=='running')return;
      const t=ctx.currentTime;
      for(const off of [0,.16]){tone(t+off,.095,112,42,.14*gain,'sine');
        if(echo)tone(t+off+.13,.18,77,39,.057*gain,'triangle');}
    },
    cheer(volume){
      if(!enabled||ctx?.state!=='running'||!noiseBuf)return;
      const now=ctx.currentTime;
      for(let i=0;i<3;i++){
        const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),t=now+i*.13;
        src.buffer=noiseBuf;src.loop=true;f.type='bandpass';f.frequency.value=730+i*440;f.Q.value=1.6;
        g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.065*volume,t+.23);g.gain.exponentialRampToValueAtTime(.0001,t+1.32);
        src.connect(f).connect(g).connect(master);src.start(t);src.stop(t+1.35);
      }
    },
    playGateScan() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now=ctx.currentTime;
      tone(now,.063,1062,1078,.027,'sine');tone(now+.075,.073,1468,1468,.023,'sine');
    },
    playDoorChime() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now=ctx.currentTime;
      tone(now,.14,784,784,.048,'sine');tone(now+.19,.18,622,622,.048,'sine');
    },
    playBallContact(kind) {
      if(!enabled||ctx?.state!=='running')return;
      const t=ctx.currentTime;
      if(kind==='post'){tone(t,.29,426,348,.093,'triangle');tone(t,.14,907,725,.044,'sine');}
      else{tone(t,.086,kind==='kick'?143:89,42,.135,'sine');tone(t,.043,331,83,.051,'triangle');}
    },
    playShutter() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      tone(now, .038, 1240, 720, .052, 'triangle');
      tone(now + .035, .033, 2150, 1270, .032, 'triangle');
    },
    playHorn() {
      unlock();
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      // Classic Chinese sedan dual-tone F4 + A4 horn
      tone(now, 0.34, 349.23, 347, 0.17, 'sawtooth');
      tone(now, 0.34, 440.0, 437, 0.15, 'sawtooth');
    },
    playCheckpoint() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        tone(now + idx * 0.075, 0.38, freq, freq, 0.16, 'triangle');
      });
    },
    playMissionStart() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      tone(now, 0.16, 440, 440, 0.13, 'triangle');
      tone(now + 0.11, 0.28, 659.25, 659.25, 0.15, 'triangle');
    },
    playMissionComplete() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      [587.33, 739.99, 880, 1174.66].forEach((freq, idx) => {
        tone(now + idx * 0.09, 0.48, freq, freq, 0.18, 'triangle');
      });
    },
    update({ dt, time, driving, speed, throttle, braking, steer, weather, sportMode, sprint, paused, ambient='street', room, flight, transit }) {
      if(flight&&enabled&&ctx?.state==='running'){
        const now=ctx.currentTime,power=flight.power;
        const fan=53+power*62;
        engineOsc1.frequency.setTargetAtTime(fan,now,.25);
        engineOsc2.frequency.setTargetAtTime(fan*2.06,now,.29);
        engineFilter.frequency.setTargetAtTime(107+power*127,now,.21);
        engineGain.gain.setTargetAtTime(.004+power*.026,now,.28);
        ambientFilter.frequency.setTargetAtTime(271+flight.speed*5.4,now,.32);
        ambientFilter.Q.setTargetAtTime(.53,now,.25);
        ambientGain.gain.setTargetAtTime(.031+power*.048,now,.33);
        return;
      }
      if(transit&&enabled&&ctx?.state==='running'){
        const now=ctx.currentTime,highSpeed=transit.kind==='rail',rails=highSpeed||transit.kind==='metro';
        const moving=Math.min(1,transit.speed/(highSpeed?41:rails?17:12));
        const tone=highSpeed?31+moving*91:rails?34+moving*53:31+moving*36;
        engineOsc1.frequency.setTargetAtTime(tone,now,.21);engineOsc2.frequency.setTargetAtTime(tone*1.96,now,.28);
        engineFilter.frequency.setTargetAtTime(rails?94+220*moving:114+124*moving,now,.23);
        engineGain.gain.setTargetAtTime(.004+(rails?.012:.019)*moving,now,.27);
        ambientFilter.frequency.setTargetAtTime(highSpeed?335+621*moving:rails?282+441*moving:293+218*moving,now,.24);
        ambientGain.gain.setTargetAtTime(.020+(rails?.063:.036)*moving,now,.25);
        return;
      }
      if(room && enabled && ctx?.state==='running'){
        const now=ctx.currentTime,[hz,gain]=regionalBed(room,now,false,false,0);
        engineGain.gain.setTargetAtTime(.0001,now,.08);ambientFilter.frequency.setTargetAtTime(hz,now,.28);
        ambientFilter.Q.setTargetAtTime(.7,now,.23);
        ambientGain.gain.setTargetAtTime(gain,now,.25);
        if(now>=birdAt){regionalEvent(room,now,false,tone);birdAt=now+8+Math.random()*8;}
        return;
      }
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

      const rain=weather==='rain';
      const [hz,gain]=regionalBed(ambient,time,rain,driving,absV);
      ambientFilter.frequency.setTargetAtTime(hz,now,.29);ambientFilter.Q.setTargetAtTime(rain?.48:.70,now,.29);
      ambientGain.gain.setTargetAtTime(gain,now,.26);
      if((!rain||ambient==='local-rain')&&!driving&&now>=birdAt){regionalEvent(ambient,now,weather==='night',tone);birdAt=now+5+Math.random()*8;}
    },
  };
}
