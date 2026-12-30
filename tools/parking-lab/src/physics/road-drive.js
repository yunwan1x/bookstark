// Normalised by mass. The on/off pedal is a training demand, not a launch
// control run or a claimed factory maximum. Drive, lift and brake are m/s²,
// power W/kg at the wheels, aero = rho*Cd*A/(2*m) in 1/m, take-up m/s³.
const models={
  coach:  {drive:1.86,power:222000/15400,brake:6.07,lift:.31,aero:3.9/15400,rolling:.008,rise:3.7},
  stake:  {drive:1.94,power:287000/22600,brake:6.7,lift:.26,aero:4.8/22600,rolling:.009,rise:3.7},
  citybus:{drive:1.48,power:180000/12600,brake:5.78,lift:.69,aero:3.5/12600,rolling:.009,rise:3.94},
  su7:     {drive:4.45,power:83,brake:8.12,lift:.58,aero:.00015,rise:8.5},
  golf:    {drive:3.28,power:50,brake:7.56,lift:.20,aero:.00031,rise:5.4},
  // Use the same road-load coefficients as the DM-i wheel power display.
  sealdmi: {drive:3.72,power:62,brake:7.86,lift:.36,aero:.5*1.225*.60/1890,rolling:.0105,rise:6.8}
}
const g=9.80665
export const releaseRate=52
export const driveFall=16
export function roadProfile(car,grip=.9){
  const model=car&&!car.custom&&Object.hasOwn(models,car.id)?models[car.id]:models.sealdmi
  return {...model,grip:Number.isFinite(grip)?Math.max(.25,Math.min(1.2,grip)):.9}
}
const standard=roadProfile()
export const liftOff=(p,v)=>p.lift*Math.min(1,v/3)

// Ramp the wheel effort, not the gradient. Average the ramp analytically
// over dt, including the plateau after reaching a pedal setpoint.
export function roadAcceleration(s,dt,grade,gas,brake,p=standard,bank=0){
  const v=s.v
  if(!gas&&v===0){s.thrust=s.releaseDrag=0;return 0}
  const normal=g*Math.cos(grade),rolling=(p.rolling??.012)*normal
  // Keep enough side force to support the crossfall during a straight
  // stop, even when the service brake approaches the grip limit.
  const side=normal*Math.sin(bank),total=p.grip*normal*Math.cos(bank)
  const drag=p.aero*v*v+g*Math.sin(grade)
  const drive=Math.min(p.drive,p.power/Math.max(1,v))
  const lift=liftOff(p,v)
  // A light service-brake application retains the existing lift-off
  // retardation. Full pedal still reaches the calibrated brake limit.
  const request=(brake?-lift-(p.brake-lift)*brake:gas?drive*gas:-lift)-rolling
  // Project the combined demand onto the friction circle. The driver's
  // lateral request is from the previous solver tick, before saturation.
  // A residual check in the current steering step covers rapid reversals.
  const lateral=s.cornerDemand||0
  const demand2=request*request+lateral*lateral
  const projected=demand2>total*total?request*total/Math.sqrt(demand2):request
  const limit=Math.sqrt(Math.max(0,total*total-side*side))
  const target=Math.max(-limit,Math.min(limit,projected))
  // No banked drive torque after braking, a stop, or a change in surface.
  const previous=s.thrust??(v?(s.a||0)+drag:0)
  const resume=gas&&!brake&&v>0&&s.thrust!=null
  const driveFrom=previous+(resume?s.releaseDrag||0:0)
  const retained=gas&&!brake?Math.max(-lift-rolling,driveFrom):Math.min(0,previous)
  const from=Math.max(-limit,Math.min(limit,retained))
  const span=dt*(target<from?brake?33:driveFall:gas?p.rise:releaseRate)
  const change=Math.max(-span,Math.min(span,target-from))
  // Creep or throttle can start building while the brakes unload. Keep
  // the remaining resistance separate from drive, so neither command
  // erases it instantly nor delays hill support until pressure is zero.
  // Integrate both ramps, including a release that ends inside this tick.
  const residual=resume?Math.max(0,from-Math.max(-limit,previous)):0
  const drop=Math.min(residual,releaseRate*dt)
  s.releaseDrag=residual-drop
  s.thrust=from+change-s.releaseDrag
  return s.thrust-.5*change*Math.abs(change)/span-.5*drop*drop/(releaseRate*dt)-drag
}

// Combined contact-patch force for a driver-steered car. Grade and aero
// don't consume the tyres' longitudinal capacity.
// Saturate the path, never the displayed steering wheel or measured rack.
export function lateralCapacity(p,v,a,grade,bank){
  const normal=g*Math.cos(grade),limit=p.grip*normal*Math.cos(bank)
  const longitudinal=a+p.aero*v*v+g*Math.sin(grade)
  return Math.sqrt(Math.max(0,limit*limit-longitudinal*longitudinal))
}
