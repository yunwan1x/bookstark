import * as T from 'three'
import {wiperDrive,advanceWipers,recovery,samples,hasWiperTrail} from '../sim/wipers.js'
import {rainExposure} from '../sim/rain.js'
export {park,travel,samples,recovery} from '../sim/wipers.js'

const parked=wiperDrive(),previews=new WeakMap()

// Stepped aircraft expose the authoritative simulation state. Standalone
// previews without a physics loop can still be driven by their own clock.
// Keep that compatibility state outside the aircraft and out of saved data.
export function readDrive(a){
  if(a.system.wiperDrive!==undefined)return a.system.wiperDrive||parked
  const now=a.time??0
  let preview=previews.get(a)
  if(!preview||preview.time>now){
    preview=wiperDrive(now)
    previews.set(a,preview)
  }else if(now>preview.time){
    const supply=a.wet===undefined?1:rainExposure(a)
    advanceWipers(preview,a.system,now-preview.time,supply,Math.max(0,a.air?.q??0))
  }
  return preview
}

export function motion(a){
  return readDrive(a).motors
}

// Each owning material can be disposed independently. Its tiny history
// texture reads the same two motors even after a camera or seat change.
export function sweepHistory(material){
  const pixels=new Uint8Array(samples*2).fill(255)
  const trail=new T.DataTexture(pixels,samples,2,T.RedFormat)
  trail.minFilter=trail.magFilter=T.LinearFilter
  trail.needsUpdate=true
  material.userData.textures=[...(material.userData.textures||[]),trail]
  let clean=true,lastDrive,lastDose,lastSweep,lastDry,lastPressure
  function update(a){
    const drive=readDrive(a),{time,motors}=drive,pressure=a.air?.q
    const dose=drive.rainDose??time,sweep=Math.max(motors[0].lastSweep,motors[1].lastSweep)
    // With supply and both blades stopped, only the global film drains.
    // The remaining fractional mask need not be sampled again each frame.
    if(lastDrive===drive&&lastDose===dose&&lastSweep===sweep&&lastDry===drive.dryAt&&
      (drive.rainDose!==undefined||lastPressure===pressure))return
    lastDrive=drive;lastDose=dose;lastPressure=pressure;lastSweep=sweep;lastDry=drive.dryAt
    if(clean&&!hasWiperTrail(drive))return
    let changed=false
    clean=true
    for(let i=0;i<2;i++){
      for(let j=0;j<samples;j++){
        const k=i*samples+j,value=Math.round(255*recovery(motors[i],j,drive,pressure))
        if(value<255)clean=false
        if(value!==pixels[k]){pixels[k]=value;changed=true}
      }
    }
    if(changed)trail.needsUpdate=true
  }
  return {trail,update}
}
