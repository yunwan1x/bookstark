// Training estimates, not measured pedal maps. Speed in km/h, acceleration
// in m/s², torque rise in seconds, steering wheel speed in degrees/s.
const profiles={
  su7:    {creep:2.2,gas:1.58,coast:1.06,brake:3.65,rise:.10,steer:380,returnGain:1.07},
  seal:   {creep:2.4,gas:1.48,coast:1.00,brake:3.55,rise:.12,steer:370,returnGain:1.04},
  golf:   {creep:3.0,gas:1.28,coast:.72, brake:3.40,rise:.24,steer:365,returnGain:1.00},
  l6:     {creep:2.3,gas:1.26,coast:.86, brake:3.30,rise:.18,steer:330,returnGain:.91},
  sealdmi:{creep:2.5,gas:1.35,coast:.90, brake:3.40,rise:.16,steer:360,returnGain:.98}
}
export function parkingDrive(car){
  return !car.custom&&Object.hasOwn(profiles,car.id)?profiles[car.id]:null
}

// Only ramp positive tractive effort. Lifting, braking or pushing against
// a constraint cannot bank torque for a later surge. The gear interlock
// and Auto Hold still own permission to move.
export function pedalRate(s,p,h,gas,brake,target,demand){
  if(brake||!target||s.rigid||Math.abs(s.v)>=Math.abs(target)){
    s.traction=0
    if(brake){
      const progress=brake*(.68+.32*brake)
      const soften=1-.32*(1-brake)*Math.max(0,1-Math.abs(s.v)/.55)
      return p.coast+(p.brake-p.coast)*progress*soften
    }
    return s.rigid&&gas?demand:p.coast
  }
  const rise=p.rise*(s.gear==='R'?1.2:1)
  s.traction=Math.min(demand,(s.traction||0)+h*p.gas/rise)
  return s.traction
}

// Low-pass longitudinal and lateral load. Keep it separate from the planar
// collision pose. A stopped car settles to exactly zero for idle rendering.
export function settleRide(s,previous,k,dt){
  const f=1-Math.exp(-dt*9)
  const approach=(value=0,target)=>{
    const next=value+(target-value)*f
    return Math.abs(next-target)<.00002?target:next
  }
  const accel=Math.max(-4,Math.min(4,(s.v-previous)/dt))
  s.pitchMotion=approach(s.pitchMotion,accel*.003)
  s.rollMotion=approach(s.rollMotion,s.v*s.v*k*.006)
}
