// Simulation cues synthesized locally. No samples, network, audio timers, or
// independent AudioContext. Radio/turn-click/horn gains are deliberately not
// adjusted when a learner changes or mutes these two training cues.
export function warningVoices(ac,destination){
  const active=new Set()
  const tones=new Map()
  let noise,loop
  function stopRadar(){
    const v=loop
    if(!v)return
    loop=null;v.src.onended=null;v.gain.disconnect();v.src.stop();v.src.disconnect()
  }
  function tone(ms){
    if(tones.has(ms))return tones.get(ms)
    // One short chirp plus exactly one distance band's remainder of silence.
    // The browser's audio renderer repeats it even if WebGL blocks JS frames.
    const rate=ac.sampleRate,b=ac.createBuffer(1,Math.round(ms*rate/1000),rate),w=b.getChannelData(0)
    for(let i=0;i<.075*rate;i++){
      const u=i/rate,envelope=Math.min(1,u/.006)*Math.exp(-Math.max(0,u-.006)*118)
      w[i]=.1*envelope*Math.sin(2*Math.PI*875*u)
    }
    tones.set(ms,b);return b
  }
  function voice(tag,t,duration,peak){
    const gain=ac.createGain(),nodes=[],sources=[]
    gain.gain.setValueAtTime(.00001,t);gain.gain.exponentialRampToValueAtTime(peak,t+.006)
    gain.gain.exponentialRampToValueAtTime(.00001,t+duration)
    gain.connect(destination)
    const item={tag,stop(){
      gain.disconnect()
      for(const src of sources)try{src.stop()}catch{}
      cleanup()
    }}
    function cleanup(){if(active.delete(item)){gain.disconnect();for(const n of nodes)n.disconnect()}}
    function source(node,through=gain){sources.push(node);nodes.push(node);node.connect(through);node.start(t);node.stop(t+duration)}
    function end(){let left=sources.length;for(const n of sources)n.onended=()=>{if(!--left)cleanup()}}
    active.add(item)
    return {gain,nodes,source,end}
  }
  function silence(tag){
    if(!tag||tag==='radar')stopRadar()
    for(const v of active)if(!tag||v.tag===tag)v.stop()
  }
  return {
    radar(ms,level){
      if(!level||ac.state!=='running'||!Number.isFinite(ms)){stopRadar();return}
      const t=ac.currentTime,sec=ms/1000
      if(loop&&t>=loop.deadline)stopRadar()
      if(loop?.ms===ms){
        if(loop.gain.gain.value!==level)loop.gain.gain.value=level
        // The simulator itself stops advancing when JS stalls. Do not keep
        // claiming proximity indefinitely if it never delivers a fresh read.
        if(loop.deadline-t<5.5){loop.deadline=t+6;loop.src.stop(loop.deadline)}
        return
      }
      // A new band uses the most recent regularly-timed beat as its origin;
      // a late frame never adds a burst of missed beeps or a double onset.
      let previous=-Infinity
      if(loop){
        previous=t>=loop.start?loop.start+Math.floor((t-loop.start)*1000/loop.ms)*loop.ms/1000:loop.previous
        stopRadar()
      }
      const start=Math.max(t,previous+sec),src=ac.createBufferSource(),gain=ac.createGain()
      src.buffer=tone(ms);src.loop=true;gain.gain.value=level;src.connect(gain);gain.connect(destination)
      const v=loop={src,gain,ms,start,previous,deadline:t+6}
      src.onended=()=>{if(loop===v)loop=null;src.disconnect();gain.disconnect()}
      src.start(start);src.stop(v.deadline)
    },
    impact(speed,level){
      if(!level||!(speed>.025)||ac.state!=='running')return
      silence()
      const k=Math.min(1,Math.log1p(speed)/Math.log(16)),t=ac.currentTime,len=.105+.14*k
      const v=voice('impact',t,len,level*(.095+.53*k)),thump=ac.createOscillator()
      thump.type='sine';thump.frequency.setValueAtTime(172+30*k,t);thump.frequency.exponentialRampToValueAtTime(52,t+len)
      v.source(thump)
      // Short, band-limited surface rattle above the lower body thump.
      if(!noise){noise=ac.createBuffer(1,Math.ceil(.26*ac.sampleRate),ac.sampleRate)
        const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.7}
      const src=ac.createBufferSource(),filter=ac.createBiquadFilter()
      src.buffer=noise;filter.type='bandpass';filter.frequency.value=500+1350*k;filter.Q.value=.70
      filter.connect(v.gain);v.nodes.push(filter);v.source(src,filter);v.end()
    },silence
  }
}
export const radarPeriod=d=>d<=.25?150:d<=.55?280:d<=.90?490:d<=1.60+1e-8?850:Infinity

// Deduplicate by physical obstacle identity, never HUD text, bumper part, or
// the transient per-frame hit bit. Don't play an old collision after unmuting.
export function parkingAlertSession({radar,impact,silence,now=()=>performance.now()}){
  const touching=new Set()
  let nextScan=0,period=Infinity,blockedUntil=0,lastGear
  function quiet(){nextScan=0;period=Infinity;silence()}
  function contact(object,normalMps,level){
    if(!(normalMps>1e-7)||touching.has(object))return
    touching.add(object)
    blockedUntil=now()+300;nextScan=0;period=Infinity;silence('radar')
    const gain=typeof level==='function'?level():level
    if(gain>0)impact(normalMps,gain)
  }
  return {contact,quiet,reset(){touching.clear();blockedUntil=0;quiet()},
    update(s,level,distance,separated){
      // Separation must be from THIS object; a second wall may still be near.
      for(const o of touching)if(separated(o))touching.delete(o)
      const t=now()
      if(!level||!['D','R'].includes(s.gear)||Math.abs(s.v)>10/3.6||touching.size||t<blockedUntil){
        if(period!==Infinity)silence('radar')
        period=Infinity;nextScan=0;return
      }
      if(t>=nextScan||lastGear!==s.gear){
        const previous=period
        period=radarPeriod(distance());nextScan=t+75
        if(Number.isFinite(period))radar(period,level)
        else if(previous!==Infinity)silence('radar')
        lastGear=s.gear
      }
    }}
}
