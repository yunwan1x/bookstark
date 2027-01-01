import {driveFrame,driveVoices} from '../../controls/drive-sound.js'
import {warningVoices} from '../../controls/obstacle-audio.js'
import {overpass} from './highway-junction.js'
import {underpassDistance} from './highway-route.js'

// Synthesised cabin sound. The tyre and air bands have different speed
// responses. Nearby vehicles add a directional, distance-limited pass-by.
export function highwaySound(audio,car){
  let ac,master,warnings,air,road,drive,pass,pan,returnLevel,phase=false
  const sources=[]
  function create(){
    ac=audio.context
    master=ac.createGain()
    master.gain.value=0
    master.connect(ac.destination)
    warnings=warningVoices(ac,ac.destination)
    const noise=ac.createBuffer(1,ac.sampleRate*4,ac.sampleRate)
    const raw=noise.getChannelData(0)
    for(let i=0;i<raw.length;i++)raw[i]=Math.random()*2-1
    function band(hz,q){
      const source=ac.createBufferSource(),filter=ac.createBiquadFilter(),gain=ac.createGain()
      source.buffer=noise;source.loop=true;filter.type='bandpass'
      filter.frequency.value=hz;filter.Q.value=q;gain.gain.value=0
      source.connect(filter);filter.connect(gain);source.start(0,Math.random()*3)
      sources.push(source)
      return {gain,filter}
    }
    air=band(810,.49);road=band(126,.76);pass=band(340,.62)
    air.gain.connect(master);road.gain.connect(master)
    pan=ac.createStereoPanner();pass.gain.connect(pan);pan.connect(master)
    drive=driveVoices(ac,master,noise)
    // Early overhead reflection below the short concrete deck. Delay is
    // twice the approximate roof clearance divided by sound speed.
    const delay=ac.createDelay(.08),filter=ac.createBiquadFilter()
    delay.delayTime.value=10.4/343
    filter.type='lowpass';filter.frequency.value=1850
    returnLevel=ac.createGain();returnLevel.gain.value=0
    road.gain.connect(delay);air.gain.connect(delay);pan.connect(delay)
    delay.connect(filter);filter.connect(returnLevel);returnLevel.connect(master)
  }
  function dispose(){
    if(!ac)return
    warnings?.silence()
    const output=master
    output?.gain.setTargetAtTime(0,ac.currentTime,.009)
    for(const n of sources)n.stop(ac.currentTime+.05)
    sources.length=0
    if(drive)drive.dispose(()=>output.disconnect())
    else output?.disconnect()
    ac=master=warnings=drive=null
  }
  function click(on){
    const pulse=ac.createOscillator(),gain=ac.createGain(),t=ac.currentTime
    pulse.frequency.setValueAtTime(on?1260:960,t)
    pulse.frequency.exponentialRampToValueAtTime(on?545:430,t+.019)
    gain.gain.setValueAtTime(.076,t)
    gain.gain.exponentialRampToValueAtTime(.0001,t+.044)
    pulse.connect(gain);gain.connect(master);pulse.start(t);pulse.stop(t+.055)
    pulse.onended=()=>{pulse.disconnect();gain.disconnect()}
  }
  return {
    // Retain the previous highway impact gain independently of road volume.
    impact(normalMps,level){if(audio.on)warnings?.impact(normalMps,level*.36)},
    stopWarnings(){warnings?.silence()},
    update(sim,running,blink,activeSignals){
      if(!audio.on){dispose();return}
      if(!ac){
        if(!running||!audio.context)return
        create()
      }
      const t=ac.currentTime
      master.gain.setTargetAtTime(running?.60*audio.level:0,t,.035)
      if(!running)return
      const {ego,traffic}=sim,v=ego.v/28
      air.gain.gain.setTargetAtTime(.087*v*v,t,.1)
      road.gain.gain.setTargetAtTime(.54*v*(1+.05*Math.sin(ego.s*.123)+.035*Math.sin(ego.s*.72)),t,.08)
      road.filter.frequency.setTargetAtTime(110*v,t,.1)
      const load=ego.driveAcceleration??ego.a??0
      drive.mix(driveFrame(car,{v:ego.v,axleThrust:load},{braking:ego.brake,gas:sim.mode==='manual'?sim.throttle:0}))
      const hub=sim.network?.locate(ego.s)
      const bridge=sim.city?Infinity:hub?Math.abs(ego.s-overpass(sim,{}).bridge):underpassDistance(ego.s,ego.offset)
      returnLevel.gain.setTargetAtTime(.365*Math.max(0,Math.min(1,(10-bridge)/5)),t,.061)
      let peak=0,side=0,hz=0
      for(const c of traffic){
        if(c.parked)continue
        const x=c.x-ego.x,z=c.z-ego.z
        const dx=hub?x*Math.cos(ego.yaw)+z*Math.sin(ego.yaw):c.offset-ego.offset
        const d=hub?x*Math.sin(ego.yaw)-z*Math.cos(ego.yaw):c.s-ego.s
        const closing=c.opposite?c.v+ego.v:ego.v-c.v
        const gain=(c.type==='truck'?1.45:1)*Math.min(1,.26+Math.abs(closing)/18)*16/(16+dx*dx+d*d*.36)
        if(gain>peak){peak=gain;side=Math.sign(dx);hz=(c.type==='truck'?173:340)*(1+Math.sign(d)*closing/343)}
      }
      pass.gain.gain.setTargetAtTime(peak*.68,t,.1)
      pass.filter.frequency.setTargetAtTime(hz||340,t,.09)
      pan.pan.setTargetAtTime(.74*side,t,.085)
      if(phase!==blink&&activeSignals)click(blink)
      phase=blink
    },
    dispose
  }
}
