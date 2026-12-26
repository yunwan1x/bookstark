// Synthesized engine and airflow noise. No music or outside recordings.
export function sound() {
  let audio,bus,wind,engine
  const shafts=[]
  let cabin,lastChime=0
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
        gain.gain.value=.017
        fan.connect(gain).connect(bus)
        fan.start()
        shafts.push({hz:fan.frequency,level:gain.gain})
      }
    }
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }
  const set=(gain,value)=>gain.setTargetAtTime(value,audio.currentTime,.095)
  function update(a,play) {
    if(!audio)return
    set(bus.gain,play?.46:0)
    if(!a)return
    const service=a.system.cabin
    if(play&&cabin===service&&lastChime!==service.chime){
      // Short non-musical cabin annunciator.
      const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime
      tone.frequency.value=815
      gain.gain.setValueAtTime(.0001,t)
      gain.gain.exponentialRampToValueAtTime(.18,t+.016)
      gain.gain.exponentialRampToValueAtTime(.0001,t+.85)
      tone.connect(gain).connect(bus)
      tone.start(t)
      tone.stop(t+.86)
    }
    cabin=service
    lastChime=service.chime
    if(!play)return
    set(wind,Math.min(.34,a.air.airspeed*.0014))
    set(engine,a.spool.reduce((sum,n,i)=>sum+.21*a.system.fanIdle[i]+n*.75,0)/4)
    shafts.forEach(({hz,level},i)=>{
      set(hz,35+a.spool[i]*121+i*.76)
      set(level,.017*Math.max(a.system.fanIdle[i],a.spool[i]))
    })
  }
  return {unlock,update}
}
