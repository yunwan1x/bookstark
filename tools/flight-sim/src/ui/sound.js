// Synthesized engine and airflow noise. No music or outside recordings.
import {servicePower} from '../sim/cabin.js'

export function sound() {
  let audio,bus,wind,engine,reverse
  const shafts=[]
  const tones=new Set()
  let cabin,lastRadio=0,lastChime=0,playing=false
  function unlock() {
    if(!window.AudioContext)return
    if(!audio) {
      audio=new AudioContext()
      bus=audio.createGain()
      bus.gain.value=0
      bus.connect(audio.destination)
      const buffer=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate)
      const samples=buffer.getChannelData(0)
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
      function noise(freq) {
        const source=audio.createBufferSource(),filter=audio.createBiquadFilter(), level=audio.createGain()
        level.gain.value=0
        filter.frequency.value=freq
        source.buffer=buffer;source.loop=true
        source.connect(filter).connect(level).connect(bus)
        source.start()
        return level.gain
      }
      wind=noise(2000)
      engine=noise(245)
      for(let i=0;i<4;i++){
        const fan=audio.createOscillator(),gain=audio.createGain()
        gain.gain.value=0
        fan.connect(gain).connect(bus)
        fan.start()
        shafts.push({hz:fan.frequency,level:gain.gain})
      }
      reverse=noise(710)
    }
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }
  const set=(gain,value)=>gain.setTargetAtTime(value,audio.currentTime,.095)
  function update(a,play,view='cockpit',distance) {
    if(!audio)return
    set(bus.gain,play&&a ? .46 : 0)
    const changed=cabin!==a?.system.cabin
    const starting=changed||!playing
    playing=!!(play&&a)
    const powered=play&&a&&servicePower(a)
    if(!powered||changed){
      for(const tone of tones)tone.stop()
      tones.clear()
    }
    if(!a)return
    const service=a.system.cabin,d=a.system.instruments
    if(d&&play&&!starting&&a.system.bus&&lastRadio!==d.receive&&view==='cockpit'&&d.volume){
      const station=d.radio[d.source]?.active
      const quiet=d.monitor&&station&&![121900,124850].includes(station)
      if(!quiet||!d.squelch){
        const burst=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime
        burst.type=quiet?'sawtooth':'sine'
        burst.frequency.value=quiet?138:[1050,950,730][d.source]
        gain.gain.setValueAtTime(.0001,t)
        gain.gain.exponentialRampToValueAtTime(d.volume*(quiet?.047:.14),t+.009)
        gain.gain.exponentialRampToValueAtTime(.0001,t+.154)
        burst.connect(gain).connect(bus)
        tones.add(burst)
        burst.onended=()=>tones.delete(burst)
        burst.start(t)
        burst.stop(t+.16)
      }
    }
    lastRadio=d?.receive||0
    if(powered&&!changed&&lastChime!==service.chime){
      // Short non-musical cabin annunciator.
      const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime
      tone.frequency.value=815
      gain.gain.setValueAtTime(.0001,t)
      gain.gain.exponentialRampToValueAtTime(.18,t+.016)
      gain.gain.exponentialRampToValueAtTime(.0001,t+.85)
      tone.connect(gain).connect(bus)
      tones.add(tone)
      tone.onended=()=>tones.delete(tone)
      tone.start(t)
      tone.stop(t+.86)
    }
    cabin=service
    lastChime=service.chime
    if(!play)return
    // A new flight must not inherit the previous airspeed or shaft levels.
    const tune=starting?(param,value)=>param.setValueAtTime(value,audio.currentTime):set
    // Exterior listeners hear a distributed source roughly one wingspan wide.
    // Changing the field of view in a fixed seat does not move the listener.
    const range=Number.isFinite(distance)?Math.max(0,distance):75
    const outside=1.5/Math.hypot(1,range/65)
    const gain=view==='cockpit'?1:view==='cabin'?.8:view==='wing'?1.2:outside
    const spool=a.spool.reduce((sum,n)=>sum+n,0)/4
    const idle=a.system.fanIdle.reduce((sum,n)=>sum+n,0)/4
    tune(wind,gain*Math.min(.34,a.air.airspeed*.0014))
    tune(engine,gain*(.21*idle+.75*spool))
    tune(reverse,gain*.48*spool*a.system.reversePower)
    shafts.forEach(({hz,level},i)=>{
      tune(hz,35+a.spool[i]*121+i*.76)
      tune(level,gain*.017*Math.max(a.system.fanIdle[i],a.spool[i]))
    })
  }
  return {unlock,update}
}
