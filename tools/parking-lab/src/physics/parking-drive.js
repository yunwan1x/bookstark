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

// Drive effort and service brake pressure build separately. Apply coast
// immediately and average the pressure increase over each substep. Releasing
// a pedal clears its contribution, including during a rapid change of gear.
export function pedalRate(s,p,h,gas,brake,target,demand){
  if(!brake)s.brakeRise=0
  if(brake||!target||s.rigid||Math.abs(s.v)>=Math.abs(target)){
    s.traction=0
    if(brake){
      const progress=brake*(.68+.32*brake)
      const soften=1-.32*(1-brake)*Math.max(0,1-Math.abs(s.v)/.55)
      const from=s.brakeRise||0,span=h/.065
      s.brakeRise=Math.min(1,from+span)
      const average=from+span<=1?from+span/2:1-(1-from)**2/(2*span)
      return p.coast+(p.brake-p.coast)*progress*soften*average
    }
    return s.rigid&&gas?demand:p.coast
  }
  const rise=p.rise*(s.gear==='R'?1.2:1)
  s.traction=Math.min(demand,(s.traction||0)+h*p.gas/rise)
  return s.traction
}

// The centre of the front axle travels farther than the rear in a tight
// turn. Estimate a shared wheel-speed budget for pedal-free creep only.
export function turningCreep(straight,wb,k){
  return 2*straight/(1+Math.hypot(1,wb*k))
}

// Implicit midpoint for a damped spring. Keep rates in the driving state
// so resetting a lesson cannot inherit a previous car's suspension motion.
function spring(s,angle,rate,target,w,damping,dt){
  const x=s[angle]||0,v=s[rate]||0,q=w*dt/2
  const mid=(v+w*q*(target-x))/(1+2*damping*q+q*q)
  const next=x+dt*mid,speed=2*mid-v
  const settled=Math.abs(next-target)<.00002&&Math.abs(speed)<.0002
  s[angle]=settled?target:next
  s[rate]=settled?0:speed
}

export function settleRide(s,previous,k,dt,car){
  // Signed longitudinal acceleration reverses pitch in R. Centripetal
  // load depends on speed squared, so roll still follows the curve.
  const accel=Math.max(-4,Math.min(4,(s.v-previous)/dt))
  const lateral=s.v*s.v*k
  spring(s,'pitchMotion','pitchRate',accel*(car.suv?.0036:.003),car.suv?9:10.5,.68,dt)
  spring(s,'rollMotion','rollRate',lateral*(car.suv?.007:.006),car.suv?8:9.5,.71,dt)
}

// Keep the driver, mirrors, camera and optical visibility queries in one
// rigid frame. The axle path, teaching plan and raw calibration stay level.
export function parkingBodyPose(s,cfg){
  if(!(s.pitchMotion||s.rollMotion)||cfg.measure||cfg.sensorCapture||cfg.showroom||
     (cfg.view!==0&&cfg.view!==2))return s.pose
  return {...s.pose,y:0,gradeAngle:s.pitchMotion||0,bankAngle:s.rollMotion||0}
}
