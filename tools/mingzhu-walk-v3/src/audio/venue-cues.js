// Original eight-bar cues in D. Times in the score are measured in quarter notes.
const chords=[[50,57,62,66],[47,54,62,66],[43,55,59,66],[45,57,62,64],
  [42,54,57,62],[43,55,62,69],[40,55,59,64],[38,50,57,66]];
const tune=[
  [0,66,1],[1,69,.7],[2,73,1.46],[3.5,69,.5],
  [4,66,1.45],[5.5,64,.5],[6,62,1.64],
  [8,64,1],[9,66,1],[10,71,1.45],[11.5,69,.5],
  [12,69,1.19],[13.5,67,.49],[14,66,.78],[15,64,1],
  [16,66,.75],[17,69,.8],[18,74,1.25],[19.5,73,.5],
  [20,71,1],[21,74,1],[22,76,1.32],[23.5,74,.5],
  [24,71,.89],[25,67,.72],[26,69,.91],[27,73,.97],
  [28,74,3.6],
];
function score(beat,lead,bed,extra){
  const onsets=tune.map(([start],i)=>start*beat+(i%3===0?.011:0));
  const notes=tune.map(([,pitch,hold],i)=>{
    const at=onsets[i],next=onsets[i+1]??32*beat,space=next-at;
    return [at,Math.min(hold*beat,space-.023),pitch,lead,i%4===0?.86:.71];
  });
  for(const [bar,chord] of chords.entries())for(const [i,pitch] of chord.entries()){
    const at=bar*4+i*(bed==='organ'?.06:.46),end=(bar+1)*4;
    notes.push([at*beat,(end-at-.13)*beat,pitch,bed,i===0?.55:.43]);
    if(extra&&i>0&&bar!==7)notes.push([(bar*4+2.5+i*.32)*beat,.46*beat,pitch+12,'chime',.34]);
  }
  return {beat,duration:beat*32+.42,notes:notes.sort((a,b)=>a[0]-b[0])};
}
export const venuePrograms={
  opera:{title:'湖畔暮色',subtitle:'舞台小品',...score(.73,'reed','strings',true)},
  concert:{title:'湖畔回声',subtitle:'管风琴小品',...score(.78,'organ','organ',false)},
  blackbox:{title:'雨落天鹅湖',subtitle:'光影小品',...score(.67,'chime','strings',true)},
};

export function theatreMusic(audio,program){
  let index=0;
  return (seconds,volume)=>{
    if(seconds<0){index=0;return;}
    while(index<program.notes.length&&program.notes[index][0]<=seconds){
      const [onset,hold,pitch,voice,strength]=program.notes[index++];
      if(seconds-onset<.26&&volume>.035)audio.venueNote?.(pitch,hold,voice,volume*strength);
    }
  };
}

const voices={
  organ:{harmonics:[1,.15,.34,.075,.15,.055,.065],attack:.045,release:.25,peak:.080},
  reed:{harmonics:[1,.25,.28,.12,.15,.07],attack:.074,release:.21,peak:.069,vibrato:3.5},
  strings:{harmonics:[1,.38,.24,.17,.10,.095,.067,.048],attack:.16,release:.42,peak:.052,vibrato:4.5},
  chime:{harmonics:[1,.16,.03,.32,.02,.095],attack:.014,release:.43,peak:.068},
};

export function venueSound(ctx,master,noiseBuffer){
  const music=ctx.createGain(),waves=new Map();
  music.gain.value=0;music.connect(master);
  const room=ctx.createConvolver(),wet=ctx.createGain();
  room.buffer=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*1.62),ctx.sampleRate);
  let seed=319;
  for(let channel=0;channel<2;channel++){
    const impulse=room.buffer.getChannelData(channel),delay=Math.round(ctx.sampleRate*(.019+channel*.006));
    let body=0;
    for(let i=delay;i<impulse.length;i++){
      seed=(seed*16807)%2147483647;const noise=seed/1073741823.5-1;
      body=.72*body+.28*noise;
      const age=(i-delay)/ctx.sampleRate;
      impulse[i]=body*Math.min(1,age*140)*Math.exp(-age*5.45);
    }
  }
  wet.gain.value=.23;music.connect(room).connect(wet).connect(master);
  let currentLevel=0;
  function level(value){
    if(value===currentLevel)return;
    currentLevel=value;music.gain.setTargetAtTime(value,ctx.currentTime,.09);
  }
  function note(pitch,hold,voice,power,time=ctx.currentTime+.018,destination=music){
    const preset=voices[voice];
    if(!waves.has(voice)){
      const partials=Float32Array.of(0,...preset.harmonics);
      waves.set(voice,ctx.createPeriodicWave(new Float32Array(partials.length),partials));
    }
    const osc=ctx.createOscillator(),gain=ctx.createGain(),end=time+hold,peak=Math.max(.001,power*preset.peak);
    osc.setPeriodicWave(waves.get(voice));osc.frequency.value=440*2**((pitch-69)/12);
    const attack=Math.min(hold*.5,preset.attack),decay=voice==='chime'?.19:.82;
    gain.gain.setValueAtTime(.0001,time);
    gain.gain.linearRampToValueAtTime(peak,time+attack);
    gain.gain.exponentialRampToValueAtTime(Math.max(.00012,peak*decay),end);
    gain.gain.exponentialRampToValueAtTime(.0001,end+preset.release);
    osc.connect(gain).connect(destination);
    if(preset.vibrato){
      const tremolo=ctx.createOscillator(),depth=ctx.createGain();
      tremolo.frequency.value=4.65;depth.gain.value=preset.vibrato;tremolo.connect(depth).connect(osc.detune);
      tremolo.start(time);tremolo.stop(end+preset.release+.02);
    }
    osc.start(time);osc.stop(end+preset.release+.02);
  }
  function event(kind){
    const now=ctx.currentTime+.015;
    if(kind==='applause'){
      if(!noiseBuffer)return;
      const band=ctx.createBiquadFilter();band.type='bandpass';band.frequency.value=1670;band.Q.value=.50;band.connect(music);
      for(let i=0;i<21;i++){
        const clap=ctx.createBufferSource(),gain=ctx.createGain(),at=now+i*.066+(i%3)*.018;
        clap.buffer=noiseBuffer;gain.gain.setValueAtTime(.0001,at);
        gain.gain.linearRampToValueAtTime((.23+i%4*.025)*(1-i*.024),at+.009);
        gain.gain.exponentialRampToValueAtTime(.0001,at+.089);
        clap.connect(gain).connect(band);clap.start(at,(i*.114)%1.75);clap.stop(at+.095);
        if(i===20)clap.onended=()=>band.disconnect();
      }
      return;
    }
    if(kind==='switch')note(78,.043,'chime',.53,now,master);
    else{
      const call=kind==='call';
      note(call?69:64,.11,'chime',.63,now,master);
      note(call?74:71,.23,'chime',.68,now+.155,master);
    }
  }
  return {level,note,event};
}
