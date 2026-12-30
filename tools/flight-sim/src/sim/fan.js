import {clamp} from './aero.js'

// N1 is the low-pressure rotor, not a fuel switch. Preserve coasting
// rotation without granting unpowered fans additional forward thrust.
export const fanN1=(a,i)=>Math.max(a.system.windmill[i],21*a.system.fanIdle[i]+79*a.spool[i])
export function advanceFan(a,i,dt){
  const s=a.system,f=a.air
  const flow=Math.max(0,f.airspeed*Math.cos(f.alpha)*Math.cos(f.beta))
  const target=clamp((flow-6)*.067,0,19)
  s.windmill[i]+=(target-s.windmill[i])*(-Math.expm1(-dt/2.6))
  // Visual angular velocity reference, rad/s at 100 percent.
  s.fanAngle[i]=(s.fanAngle[i]+fanN1(a,i)*2.15*dt)%(Math.PI*2)
}
