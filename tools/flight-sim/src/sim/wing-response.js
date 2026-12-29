import {clamp,jet,jetFor,rollingCoefficient} from './aero.js'

// First bending mode only. These visual parameters are estimates, not
// measured modal data. A steady 1 g retains the original tip displacement.
const parameters={
  b748:{omega:2*Math.PI*.96,damping:.32},
  a380:{omega:2*Math.PI*.81,damping:.35}
}
const lower=-.42*1.96,upper=1.65*1.96
export function createWings(a){
  const initial=clamp(a.air.lift/(a.mass*jet.g),-.42,1.65)*1.96
  return {tip:[initial,initial],velocity:[0,0]}
}

// One integration per physics step. Positive rolling moment raises the
// port wing. Split the lift at an estimated centre of pressure of .2 span.
export function updateWings(a,dt,verticalImpulse=0){
  const {tip,velocity}=a.wings
  const {omega,damping}=parameters[a.model]||parameters.b748
  const model=jetFor(a),weight=a.mass*jet.g
  const mean=clamp(a.air.lift/weight,-.42,1.65)*1.96
  const differential=clamp(1.96*a.air.q*model.area*rollingCoefficient(a,model.span)/(.2*weight),-.58,.58)
  const loads=a.ground.loads
  // Wing trucks carry a larger bending arm than the inboard body trucks.
  const support=(loads[0]-loads[2])+.35*(loads[1]-loads[3])
  for(let i=0;i<2;i++){
    const side=i===0?1:-1
    const target=clamp(mean+side*(differential+.32*support),lower,upper)
    // When the fuselage arrests its descent the outboard mass lags behind.
    velocity[i]-=.72*verticalImpulse
    velocity[i]+=dt*(omega*omega*(target-tip[i])-2*damping*omega*velocity[i])
    const next=tip[i]+dt*velocity[i]
    tip[i]=clamp(next,lower,upper)
    if(tip[i]!==next)velocity[i]=0
  }
}
