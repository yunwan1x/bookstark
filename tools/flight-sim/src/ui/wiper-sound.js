// Reuse the engine/airflow noise buffer. Two narrow bands on each shaft
// represent drive and blade contact. Levels are mix estimates, not SPL.
function voice(audio,noise,bus,side){
  const source=audio.createBufferSource(),pan=audio.createStereoPanner?.()
  source.buffer=noise
  source.loop=true
  if(pan){
    pan.pan.value=side?.58:-.58
    pan.connect(bus)
  }
  function band(q){
    const filter=audio.createBiquadFilter(),level=audio.createGain()
    filter.type='bandpass'
    if(filter.Q)filter.Q.value=q
    level.gain.value=0
    source.connect(filter).connect(level).connect(pan||bus)
    return {filter,level}
  }
  const drive=band(5.1),contact=band(1.18)
  // Offset the two sides of the common buffer so that coincident strokes
  // retain a direction instead of summing to a mono centre image.
  source.start(audio.currentTime,side*.87)
  source.onended=()=>{
    for(const node of [source,drive.filter,drive.level,contact.filter,contact.level,pan])
      node?.disconnect?.()
  }
  function tune(v,freq,amount){
    v.filter.frequency.setTargetAtTime(freq,audio.currentTime,.029)
    v.level.gain.setTargetAtTime(amount,audio.currentTime,.021)
  }
  return {
    move(m,film){
      const fast=m.mode===3
      const speed=Math.abs(Math.sin(m.phase*Math.PI))
      // The winding still turns through the reversal. Rubber travel is
      // zero there, highest near mid-stroke and quieter on a wet pane.
      tune(drive,fast?297:184,(fast?.052:.04)*(.82+.18*speed))
      tune(contact,(fast?1160:850)+220*speed-230*film,
        (.072-.034*film)*(fast?1.19:1)*Math.sqrt(speed))
    },
    release(){
      const t=audio.currentTime
      for(const v of [drive,contact])v.level.gain.setTargetAtTime(0,t,.013)
      source.stop(t+.09)
    }
  }
}

export function wiperSound(){
  const channels=[null,null]
  return (audio,noise,bus,system,changed)=>{
    for(let i=0;i<2;i++){
      const m=system?.wiperDrive?.motors[i]
      const moving=m?.mode&&!m.wait
      if(channels[i]&&(changed||!moving)){
        channels[i].release()
        channels[i]=null
      }
      if(moving){
        channels[i]??=voice(audio,noise,bus,i)
        channels[i].move(m,system.instruments.rainFilm??0)
      }
    }
  }
}
