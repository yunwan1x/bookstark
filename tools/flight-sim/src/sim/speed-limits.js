import {airColumn,calibratedSpeed,jet,jetFor,polar,stallAngle} from './aero.js'

// Training limits in KIAS for the simulator's four shared flap detents.
// These are deliberately separate from the actual flight manuals.
const schedules={
  b748:{flap:[250,225,185],down:270,extend:270,retract:235},
  a380:{flap:[245,220,180],down:250,extend:250,retract:220}
}
export function configurationSpeed(a){
  const s=schedules[a.model]??schedules.b748
  const stage=a.flaps>20.05?3:a.flaps>10.05?2:a.flaps>.05?1:0
  const moving=Math.abs(a.gear-a.gearTarget)>.001
  const gear=moving?(a.gearTarget?s.extend:s.retract):a.gear>.001?s.down:Infinity
  const flap=stage?s.flap[stage-1]:Infinity
  return {max:Math.min(flap,gear),source:flap<gear?'FLAP':moving?'GEAR TRANS':'GEAR',
    next:s.flap[stage]}
}
export function maximumIAS(a){
  return Math.min(360,calibratedSpeed(airColumn(a).pressure,.9),configurationSpeed(a).max)
}

// Estimate the speed required to support weight in a steady coordinated
// turn, using the same peak CL as the integrator. Not an angle-of-attack
// measurement: transient stall detection remains in polar().
export function supportSpeed(a){
  const model=jetFor(a),air=airColumn(a)
  const attack=stallAngle(a.flaps)
  const peak=polar(attack,a.flaps,a.gear,0,a.h+5,model).cl*(1-.67*a.system.spoiler)
  const support=Math.max(.25,Math.cos(a.bank))
  const v=Math.sqrt(2*a.mass*jet.g/(air.density*model.area*peak*support))
  return calibratedSpeed(air.pressure,v/air.sound)
}
