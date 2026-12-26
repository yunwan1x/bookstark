// Synthesized engine and airflow noise. No music or outside recordings.
export function sound() {
  let audio,bus,wind,engine
  const shafts=[]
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
        shafts.push(fan.frequency)
      }
    }
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }
  const set=(gain,value)=>gain.setTargetAtTime(value,audio.currentTime,.095)
  function update(a,play) {
    if(!audio)return
    set(bus.gain,play?.46:0)
    if(!play)return
    set(wind,Math.min(.34,a.air.airspeed*.0014))
    set(engine,.21+a.spool[0]*.75)
    shafts.forEach((hz,i)=>set(hz,35+a.spool[i]*121+i*.76))
  }
  return {unlock,update}
}
