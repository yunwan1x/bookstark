import * as T from 'three'
import {wiperDrive,advanceWipers,recovery,samples,dryTime} from '../sim/wipers.js'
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
  }else if(now>preview.time)advanceWipers(preview,a.system,now-preview.time)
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
  let clean=true,lastDrive,lastTime,lastPressure
  function update(a){
    const drive=readDrive(a),{time,motors}=drive,pressure=a.air?.q
    if(lastDrive===drive&&lastTime===time&&lastPressure===pressure)return
    lastDrive=drive;lastTime=time;lastPressure=pressure
    if(clean&&time>=Math.max(motors[0].lastSweep,motors[1].lastSweep)+dryTime)return
    let changed=false
    clean=true
    for(let i=0;i<2;i++){
      for(let j=0;j<samples;j++){
        const k=i*samples+j,value=Math.round(255*recovery(motors[i],j,time,pressure))
        if(value<255)clean=false
        if(value!==pixels[k]){pixels[k]=value;changed=true}
      }
    }
    if(changed)trail.needsUpdate=true
  }
  return {trail,update}
}
