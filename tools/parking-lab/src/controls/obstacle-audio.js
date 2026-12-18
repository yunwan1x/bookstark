// Simulation cues synthesized locally. No samples, network, audio timers, or
// independent AudioContext. Radio/turn-click/horn gains are deliberately not
// adjusted when a learner changes or mutes these two training cues.
export function warningVoices(ac,destination){
  const active=new Set()
  let noise,band
  function voice(tag,t,duration,peak,out=destination){
    const gain=ac.createGain(),nodes=[],sources=[]
    gain.gain.setValueAtTime(.00001,t);gain.gain.exponentialRampToValueAtTime(peak,t+.006)
    gain.gain.exponentialRampToValueAtTime(.00001,t+duration)
    gain.connect(out)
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
    // Disconnect the bus first: already-queued *future* chirps are as
    // important to cancel as the one that may be sounding right now.
    if(!tag||tag==='radar'){band?.gain.disconnect();band=null}
    for(const v of active)if(!tag||v.tag===tag)v.stop()
  }
  return {
    radar(ms,level){
      const t=ac.currentTime,sec=ms/1000
      if(!level||ac.state!=='running'||![150,280,490,850].includes(ms)){silence('radar');return}
      if(band&&t>=band.deadline)silence('radar')
      if(band?.ms!==ms){
        const previous=!band?-Infinity:t<band.start?band.previous:
          band.start+Math.floor((t-band.start)/band.sec)*band.sec
        silence('radar')
        const gain=ac.createGain();gain.gain.value=level;gain.connect(destination)
        const start=Math.max(t,previous+sec)
        band={ms,sec,gain,previous,start,next:start,deadline:t}
      }
      if(band.gain.gain.value!==level)band.gain.gain.value=level
      if(band.deadline-t>=5.5)return
      // Schedule actual short oscillator voices on the audio clock, *not* a
      // JS interval or a looping buffer. In native Chromium a short buffer
      // scheduled across a band change could play once but not loop. The car
      // can't move between simulation steps, but no fresh observation means
      // the last known reading must still expire within six seconds.
      band.deadline=t+6
      if(band.next<t-1e-6)band.next+=Math.ceil((t-band.next)/sec)*sec
      for(;band.next+.075<=band.deadline;band.next+=sec){
        const at=band.next,v=voice('radar',at,.075,.1,band.gain),o=ac.createOscillator()
        o.type='sine';o.frequency.value=875;v.source(o);v.end()
      }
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
