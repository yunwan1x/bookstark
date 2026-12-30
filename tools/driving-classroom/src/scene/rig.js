import * as T from 'three'
import {driveLetter} from './drive-letter.js'
import {hub,tilt} from '../model/optics.js'
import {rad} from '../model/vehicle.js'

// The demonstration intentionally leaves the wheel and instruments unobstructed.
export function createRig(hero,find,animated){
  const link=(key,parent=hero)=>{
    const o=find(key).clone()
    parent.add(o)
    return o
  }
  const base=new T.Group()
  base.position.set(...hub);base.rotation.x=tilt;base.name='SteeringMount';hero.add(base)
  const rotor=link('Rotor',base)
  link('Controls')
  const brake=link('ServiceBrake'),gas=link('Throttle')
  const indicator=link('GearIndicator'),leg=link('GearLeg')
  const drive=link('GearDrive'),idle=link('GearNeutral')
  // The archived cabin used four separate rectangles. Keep its verified
  // chassis and all rig pivots while updating the display face in place.
  drive.traverse(o=>{if(o.isMesh)o.geometry=driveLetter()})
  const speed=link('SpeedPointer'),rpm=link('TachPointer')
  for(const [i,p] of [speed,rpm].entries()){
    p.position.set(-.342+(i?-1:1)*.083,.936+.012*Math.sin(.197),-1.966+.012*Math.cos(.197))
    p.rotation.x=-.197
  }
  indicator.position.set(-.342,.94,-1.957)
  leg.position.copy(indicator.position)
  drive.position.copy(indicator.position);idle.position.copy(indicator.position)
  animated.push(rotor,brake,gas,leg,indicator,drive,idle,speed,rpm)
  return {base,rotor,apply(f){
    rotor.rotation.z=-f.wheel*rad
    brake.rotation.x=-.32+.18*f.brake
    gas.rotation.x=-.37+.22*f.gas
    indicator.scale.setScalar(f.gear==='R'||f.gear==='P'?1:.0001)
    leg.scale.setScalar(f.gear==='R'?1:.0001)
    drive.scale.setScalar(f.gear==='D'?1:.0001)
    idle.scale.setScalar(f.gear==='N'?1:.0001)
    speed.rotation.z=2.23-4.46*Math.min(1,Math.abs(f.speed)*3.6/220)
    rpm.rotation.z=2.23-4.46*Math.min(.92,(.78+Math.abs(f.speed)*.038+f.gas*1.3)/8)
  }}
}
