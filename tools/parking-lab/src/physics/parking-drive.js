// Training estimates, not measured pedal maps. Speed in km/h, acceleration
// in m/s², torque rise in seconds, steering wheel speed in degrees/s.
const profiles={
  coach:  {creep:2.4,gas:1.3,coast:.31,brake:4.1,rise:.4,steer:435,returnGain:.82},
  stake:  {creep:1.9,gas:1.1,coast:.26,brake:3.7,rise:.42,steer:422,returnGain:.78},
  citybus:{creep:2.1,gas:1.16,coast:.69,brake:3.26,rise:.32,steer:425,returnGain:.84},
  su7:    {creep:2.2,gas:1.58,coast:1.06,brake:3.65,rise:.10,steer:380,returnGain:1.07},
  golf:   {creep:3.0,gas:1.28,coast:.72, brake:3.40,rise:.24,steer:365,returnGain:1.00},
  sealdmi:{creep:2.5,gas:1.35,coast:.90, brake:3.40,rise:.16,steer:360,returnGain:.98}
}
export function parkingDrive(car){
  return !car.custom&&Object.hasOwn(profiles,car.id)?profiles[car.id]:null
}

// Average a rising ramp even when it reaches the requested level before
// the end of this substep. Using the end torque advances every launch by
// half a physics step, which is visible at millimetre parking clearances.
function average(from,limit,span){
  return from+span<=limit?from+span/2:limit-(limit-from)**2/(2*span)
}

// Drive effort and service brake pressure build separately. Apply coast
// immediately. Releasing a pedal clears its contribution, including during
// a rapid change of gear.
export function pedalRate(s,p,h,gas,brake,target,demand){
  if(!brake)s.brakeRise=0
  if(brake||!target||s.rigid||Math.abs(s.v)>=Math.abs(target)){
    s.traction=0
    if(brake){
      const progress=brake*(.68+.32*brake)
      const soften=1-.32*(1-brake)*Math.max(0,1-Math.abs(s.v)/.55)
      const from=s.brakeRise||0,span=h/.065
      s.brakeRise=Math.min(1,from+span)
      return p.coast+(p.brake-p.coast)*progress*soften*average(from,1,span)
    }
    return s.rigid&&gas?demand:p.coast
  }
  const rise=p.rise*(s.gear==='R'?1.2:1)
  const from=Math.min(demand,s.traction||0),span=h*p.gas/rise
  s.traction=Math.min(demand,from+span)
  return average(from,demand,span)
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

export function settleRide(s,previous,k,dt,car,gradeLoad=0,bankLoad=0){
  // Signed longitudinal acceleration reverses pitch in R. Centripetal
  // load depends on speed squared, so roll still follows the curve.
  const accel=Math.max(-4,Math.min(4,(s.v-previous)/dt+gradeLoad))
  const lateral=s.v*s.v*k+bankLoad
  if(car.heavy){
    const load=s.payloadFraction||0,truck=car.heavy==='stake'
    const freq=(truck?8.2:7.5)-load*1.2
    spring(s,'pitchMotion','pitchRate',accel*(.0032+.0007*load),freq,.68,dt)
    spring(s,'rollMotion','rollRate',Math.max(-.095,Math.min(.095,lateral*((truck?.008:.009)+.0034*load))),freq*.85,.69,dt)
    return
  }
  spring(s,'pitchMotion','pitchRate',accel*(car.suv?.0036:.003),car.suv?9:10.5,.68,dt)
  spring(s,'rollMotion','rollRate',lateral*(car.suv?.007:.006),car.suv?8:9.5,.71,dt)
}

// Keep the driver, mirrors, camera and optical visibility queries in one
// rigid frame. The axle path, teaching plan and raw calibration stay level.
export function parkingBodyPose(s,cfg){
  if(!(s.pitchMotion||s.rollMotion||s.roadRide)||cfg.measure||cfg.sensorCapture||cfg.showroom||
     (cfg.view!==0&&cfg.view!==2))return s.pose
  const {y=0,gradeAngle=0,bankAngle=0}=s.pose
  const body={...s.pose,y,gradeAngle:gradeAngle+(s.pitchMotion||0),bankAngle:bankAngle+(s.rollMotion||0)}
  const ride=s.roadRide
  if(ride){
    body.roadRide=ride
    // Match the shell's local-Y translation on a grade or crossfall.
    const along=ride.heave*Math.sin(gradeAngle)*Math.cos(bankAngle)
    const across=ride.heave*Math.sin(bankAngle)
    const sn=Math.sin(s.pose.yaw),cs=Math.cos(s.pose.yaw)
    body.x-=sn*along+cs*across
    body.z+=cs*along-sn*across
    body.y+=ride.heave*Math.cos(gradeAngle)*Math.cos(bankAngle)
    body.gradeAngle+=ride.pitch
    body.bankAngle+=ride.bank
  }
  return body
}
