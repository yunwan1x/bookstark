import {airColumn,clamp} from './aero.js'

// Per side, retain the previous combined thermal capacity in J/K. The
// exposed sensor and inner stack exchange energy even after the stop.
const capacity=3.6e6,inner=.75,workShare=.80
export const brakeCaution=480
export function heatBrakes(g,i,joules){
  g.coreTemps[i]+=joules*workShare/(capacity*inner)
  g.temps[i]+=joules*(1-workShare)/(capacity*(1-inner))
}
export function coolBrakes(a,speed,dt){
  const g=a.ground
  const air=a.air??airColumn(a)
  const ambient=air.temperature-273.15
  // Blend wheel-well and exposed cooling through gear transit. Use
  // relative air mass flux, including a breeze on a stationary aircraft.
  const flux=(air.airspeed??speed)*air.density/1.225
  const rate=.00051+clamp(a.gear,0,1)*(.00109+.000011*flux)
  const exchange=-Math.expm1(-dt/25)
  const loss=-Math.expm1(-dt*rate/(1-inner))
  for(let i=0;i<2;i++){
    const diff=(g.coreTemps[i]-g.temps[i])*exchange
    g.coreTemps[i]-=(1-inner)*diff
    g.temps[i]+=inner*diff
    g.temps[i]+=(ambient-g.temps[i])*loss
  }
  const hottest=Math.max(...g.temps)
  g.brakesHot=hottest>=(g.brakesHot?brakeCaution-30:brakeCaution)
}
export function brakeEfficiency(core){
  return clamp(1-(core-brakeCaution)/620,.42,1)
}
