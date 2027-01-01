import {trackedJet,trafficCamera} from '../sim/departure-traffic.js'
import {fanN1} from '../sim/fan.js'
import {nearestTug} from '../sim/service-road.js'
import {wiperSound} from './wiper-sound.js'
import {rainExposure} from '../sim/rain.js'
import {worldPoint,floorHeight,upperRise,doorZ} from '../sim/walk.js'
import {noseArmFor} from '../sim/taxiways.js'
// Synthesized engine and airflow noise. No music or outside recordings.
import {servicePower} from '../sim/cabin.js'

// Source mixes are illustrative, not measured cabin sound levels.
function fade(x){
  const n=Math.max(0,Math.min(1,x))
  return n*n*(3-2*n)
}

// The stand microphones move with the spotter camera. Reuse the road
// vehicle voice for the tractor, hydraulic drive and baggage motor.
function rampMotor(t,camera){
  if(!t.service||t.blocked)return null
  const job=t.service,tug=t.bay.tug
  if(t.transfer){
    const p=t.transfer,bus=p.stage==='bus'||p.stage==='leave'
    if(!p.velocity)return null
    const dx=Math.sign(t.x)*(bus?p.bus:191.3)-camera.x
    const dz=camera.s-t.bay.s+(bus?24:6.4+p.offset),d=Math.hypot(dx,dz,camera.y-1)
    return {pan:(dx*Math.cos(camera.yaw)+dz*Math.sin(camera.yaw))/d,
      speed:p.velocity,pitch:(bus?58:92)+p.velocity*12,gain:1/Math.hypot(1,d/9)}
  }
  const moving=tug.speed>0,belt=job.stage==='transfer'
  if(!moving&&(job.paused||job.stage==='ready'||job.stage==='done'))return null
  const dx=Math.sign(t.x)*(moving?tug.x:192)-camera.x
  const dz=camera.s-t.bay.s-(moving?9:6)
  const d=Math.hypot(dx,dz,camera.y-1)
  return {pan:(dx*Math.cos(camera.yaw)+dz*Math.sin(camera.yaw))/d,
    speed:moving?tug.speed:belt?.7:.3,pitch:moving?72+tug.speed*14:belt?106:147,
    gain:(moving?1:.44)/Math.hypot(1,d/8)}
}

// Crossfade along the final two metres through the L1 opening. The
// enclosed bridge attenuates the apron more than the mobile stairs.
export function walkMix(w){
  if(w.onboard||w.zone==='upper'||w.zone==='internal')return [1,0]
  if(w.zone==='gate'||w.zone==='terminal'||w.zone==='hall')return [0,.08]
  if(w.zone==='entrance')return [0,.08+.92*fade((w.z+54)/11.1)]
  if(w.zone==='bridge'&&w.z<doorZ-1)return [0,.08+.23*fade((w.z+54)/25.3)]
  if(w.zone==='stairs'||w.zone==='bridge'||w.zone==='cabin'){
    const cabin=fade((w.x+4.06+Math.max(0,Math.abs(w.z-doorZ)-.42))/2)
    return [cabin,(w.jetway?.31:1)*(1-cabin)]
  }
  return [0,1]
}

export function sound() {
  const blades=wiperSound()
  let vehicle
  let jetNoise,buffet,audio,bus,wind,engine,reverse,rolling,rubber,strut
  let samplesBuffer,walker,lastStep,history,nextShoe=0,vent,apu,apuPitch,apuAir,rain
  const shoes=new Set()
  const shafts=[]
  const tones=new Map()
  let cabin,lastRadio=0,lastChime=0,playing=false
  function unlock() {
    if(!window.AudioContext)return
    if(!audio) {
      audio=new AudioContext()
      bus=audio.createGain()
      bus.gain.value=0
      bus.connect(audio.destination)
      const buffer=samplesBuffer=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate)
      const samples=buffer.getChannelData(0)
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
      function noise(freq,band=false) {
        const source=audio.createBufferSource(),filter=audio.createBiquadFilter(), level=audio.createGain()
        level.gain.value=0
        if(band)filter.type='bandpass'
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
      rolling=noise(155)
      rubber=noise(2600)
      strut=noise(108)
      vent=noise(870,true)
      const turbine=audio.createOscillator(),level=audio.createGain()
      apu=level.gain
      apu.value=0
      apuPitch=turbine.frequency
      turbine.connect(level).connect(bus)
      turbine.start()
      apuAir=noise(510,true)
      rain=noise(3050,true)
      buffet=noise(240)
      jetNoise=noise(680)
    }
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  }
  const set=(gain,value)=>gain.setTargetAtTime(value,audio.currentTime,.095)
  // A short filtered impact and a sharper sole contact. Both channels
  // use the existing noise buffer and are released by the audio graph.
  function footfall(w,first,at){
    const zone=w.footZone
    const hard=zone==='stairs'||zone==='bridge'
    const carpet=zone==='cabin'||zone==='upper'||zone==='internal'
    const level=(w.footRun?1.38:1)*(first?1:.76)
    function pulse(hz,peak,decay,offset){
      const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain()
      const t=at+offset
      src.buffer=samplesBuffer
      filter.type='bandpass'
      filter.frequency.value=hz
      gain.gain.setValueAtTime(.0001,t)
      gain.gain.exponentialRampToValueAtTime(peak*level,t+.006)
      gain.gain.exponentialRampToValueAtTime(.0001,t+decay)
      src.connect(filter).connect(gain).connect(bus)
      shoes.add(src)
      src.onended=()=>shoes.delete(src)
      src.start(t,w.footTime%2,decay)
    }
    pulse(hard?310:carpet?145:215,hard?.43:carpet?.27:.34,hard?.23:.16,0)
    pulse(hard?2350:carpet?730:1620,hard?.118:carpet?.041:.092,.088,.018)
  }
  // Created on first audible pass. Reuse the graph on later visits.
  function tugMix(source,tune){
    if(!vehicle){
      if(!source)return
      const motor=audio.createOscillator(),rumble=audio.createBufferSource()
      const pan=audio.createStereoPanner?.()??audio.createGain()
      const tone=audio.createGain(),road=audio.createGain(),filter=audio.createBiquadFilter()
      tone.gain.value=road.gain.value=0
      filter.frequency.value=490
      rumble.buffer=samplesBuffer
      rumble.loop=true
      motor.type='triangle'
      motor.connect(tone).connect(pan)
      rumble.connect(filter).connect(road).connect(pan)
      pan.connect(bus)
      motor.start()
      rumble.start()
      vehicle={pan:pan.pan,hz:motor.frequency,tone:tone.gain,road:road.gain}
    }
    const gain=source?.gain??0,speed=source?.speed??0
    if(source){
      if(vehicle.pan)tune(vehicle.pan,source.pan)
      tune(vehicle.hz,source.pitch)
    }
    tune(vehicle.tone,gain*(.051+.008*speed))
    tune(vehicle.road,gain*.052*speed)
  }
  function walk(a,play,w,distance,barriers){
    const inside=w.zone==='cabin'||w.zone==='upper'||w.zone==='internal'
    update(a,play,inside?'cabin':'walk',distance,w.z,w.x/2.71,(w.height-floorHeight)/upperRise,w,barriers)
  }
  // Dedicated cockpit warning channel. It must survive cabin service
  // isolation but stop on pause, power loss or a change of listener.
  let warning,nextWarning=0,urgent=false
  function terrainTone(risk,changed){
    const t=audio.currentTime
    if(changed||!risk||urgent!==risk.urgent){
      if(warning)warning.stop(t)
      warning=null
      nextWarning=0
    }
    urgent=!!risk?.urgent
    if(!risk||t<nextWarning)return
    const tone=audio.createOscillator(),level=audio.createGain()
    tone.type='triangle'
    tone.frequency.setValueAtTime(340,t)
    tone.frequency.exponentialRampToValueAtTime(urgent?1230:790,t+.22)
    level.gain.setValueAtTime(.0001,t)
    level.gain.exponentialRampToValueAtTime(urgent?.24:.14,t+.016)
    level.gain.exponentialRampToValueAtTime(.0001,t+.32)
    tone.connect(level).connect(bus)
    warning=tone
    tone.onended=()=>{if(warning===tone)warning=null}
    tone.start(t)
    tone.stop(t+.33)
    nextWarning=t+(urgent?.57:1.7)
  }
  function update(a,play,view='cockpit',distance,station=view==='cockpit'?-32:0,side=0,upper=0,w=null,barriers) {
    if(!audio)return
    set(bus.gain,play&&a ? .46 : 0)
    const changed=cabin!==a?.system.cabin
    const starting=changed||!playing
    playing=!!(play&&a)
    blades(audio,samplesBuffer,bus,playing&&view==='cockpit'&&a.system.bus?a.system:null,changed)
    terrainTone(playing&&view==='cockpit'&&a.system.bus?a.terrainRisk:null,changed)
    if(!playing||changed||walker!==w||w?.follow||history!==w?.previousSteps){
      for(const src of shoes)src.stop()
      shoes.clear()
      nextShoe=0
    }else if(w&&!starting&&w.footTime>lastStep){
      // Recover only the current frame. Space impacts across the audio
      // clock when a slow frame delivers more than one contact at once.
      const after=Math.max(lastStep,w.time-.35)
      const emit=step=>{
        if(step.footTime<=after)return
        const at=Math.max(audio.currentTime,nextShoe)
        footfall(step,w.first,at)
        nextShoe=at+.11
      }
      w.previousSteps?.forEach(emit)
      emit(w)
    }
    walker=w
    history=w?.previousSteps
    lastStep=w?.time
    const powered=play&&a&&servicePower(a)
    const interior=view==='cabin'||view==='cockpit'
    for(const [tone,radio] of tones){
      if(!powered||changed||!interior||(radio&&view!=='cockpit')){
        tone.stop()
        tones.delete(tone)
      }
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
        tones.set(burst,true)
        burst.onended=()=>tones.delete(burst)
        burst.start(t)
        burst.stop(t+.16)
      }
    }
    lastRadio=d?.receive||0
    if(interior&&powered&&!changed&&lastChime!==service.chime){
      // Short non-musical cabin annunciator.
      const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime
      tone.frequency.value=815
      gain.gain.setValueAtTime(.0001,t)
      gain.gain.exponentialRampToValueAtTime(.18,t+.016)
      gain.gain.exponentialRampToValueAtTime(.0001,t+.85)
      tone.connect(gain).connect(bus)
      tones.set(tone,false)
      tone.onended=()=>tones.delete(tone)
      tone.start(t)
      tone.stop(t+.86)
    }
    cabin=service
    lastChime=service.chime
    if(!play)return
    // A new flight must not inherit the previous airspeed or shaft levels.
    const tune=starting?(param,value)=>param.setValueAtTime(value,audio.currentTime):set
    const subject=w?.spotter&&trackedJet(a)
    const camera=subject&&trafficCamera(a,window.innerWidth/window.innerHeight||1)
    const power=subject?.spool??0
    tune(jetNoise,camera?(.13*fade(power/.13)+.52*power+.002*subject.speed)/Math.hypot(1,camera.range/65):0)
    const road=subject?rampMotor(subject,camera):w?.zone==='apron'&&barriers?nearestTug(barriers,worldPoint(a,w.x,w.z),w.yaw+a.yaw):null
    if(road||vehicle)tugMix(road,tune)
    // Exterior listeners hear a distributed source roughly one wingspan wide.
    // Changing the field of view in a fixed seat does not move the listener.
    const range=Number.isFinite(distance)?Math.max(0,distance):75
    const outside=1.5/Math.hypot(1,range/65)
    const path=subject?[0,1]:w?walkMix(w):null
    const room=path?path[0]:view==='cabin'?1:0
    const apron=path?path[1]*outside:interior?0:view==='wing'?1.2:outside
    // Rain surrounds the listener, independent of aircraft distance.
    // Shield the cabin, with more impact noise on the forward glazing.
    const rainOutside=path?path[1]:interior?0:1
    const strike=1+.6*a.air.q/(a.air.q+2200)
    tune(rain,rainExposure(a)*(.092*rainOutside+strike*(view==='cockpit'?.048:.014*room)))
    const gain=view==='cockpit'?1:room*.8+apron
    // Read delivered air, not switch selections. An engine start unloads
    // the packs even when all of their panel switches remain selected.
    const active=a.system.overhead.active
    let available=0
    for(const flowing of active)if(flowing)available++
    tune(vent,(view==='cockpit'?.058:room*.087)*available/active.length)
    const speed=a.system.apuSpeed
    const aft=1/Math.hypot(1,(station-32)/17)
    tune(apuPitch,95+speed*485)
    const turbineLevel=speed*speed*(.029*apron+.012*aft*(room+(view==='cockpit'?.7:0)))
    tune(apu,turbineLevel*.55)
    tune(apuAir,turbineLevel*4)
    // Both four-engine installations are ordered port to starboard.
    // Use the same gain sum at either window so changing sides while
    // the engines match does not create an artificial volume step.
    const cabinSeat=room>0
    // Interpolate across the aisle and stair treads. Attenuation is a mix
    // estimate, with less shielding of low strut impacts than tyre noise.
    const lateral=cabinSeat?Math.max(-1,Math.min(1,side)):0
    const deck=cabinSeat?Math.max(0,Math.min(1,upper)):0
    const bias=lateral*.32*room
    const engineGain=cabinSeat?apron+room*.8*(1-.18*deck)*(.74+.39/Math.hypot(1,(station-2)/14)):gain
    let spool=0,idle=0
    for(let i=0;i<4;i++){
      const weight=.25*(i<2?1-bias:1+bias)
      spool+=weight*a.spool[i]
      idle+=weight*a.system.fanIdle[i]
    }
    tune(buffet,gain*a.system.spoiler*(a.air.q/(a.air.q+4000))*(interior?.32:.52))
    tune(wind,gain*(1+.16*room*lateral*lateral)*Math.min(.34,a.air.airspeed*.0014))
    tune(engine,engineGain*(.21*idle+.75*spool))
    tune(reverse,engineGain*.48*spool*a.system.reversePower)
    const {rumble,impact,scrub}=a.ground
    const main=interior?1/Math.hypot(1,(station-3)/20):.75
    const nose=interior?1/Math.hypot(1,(station+noseArmFor(a))/12):.55
    const {mainPulse,nosePulse}=a.seatMotion
    const knock=gain*(1-.21*deck)*(mainPulse*main*1.7+nosePulse*nose*2.2)
    if(starting)tune(strut,knock)
    else strut.setTargetAtTime(knock,audio.currentTime,.024)
    tune(rolling,gain*(1-.34*deck)*(rumble*.39+impact*.75)*(interior?1.25:.85))
    tune(rubber,gain*(1-.46*deck)*(interior?.32:1)*(a.wet?rumble*.105+scrub*.06:scrub*.24))
    shafts.forEach(({hz,level},i)=>{
      const n1=fanN1(a,i)
      tune(hz,Math.max(18,n1*1.56)+i*.76)
      tune(level,engineGain*(i<2?1-bias:1+bias)*.017*Math.min(1,n1/21))
    })
  }
  return {unlock,update,walk}
}
