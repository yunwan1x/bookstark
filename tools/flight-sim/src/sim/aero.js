import {a380} from './models.js'
import { rad } from './regions.js'

export const jet = Object.freeze({
  zeroFuel:221000,engineArms:[21,11],
  area: 554, span: 68.4, length: 76.3, thrust: 296000, g: 9.80665,
  pitchInertia: 1.9e8, rollInertia: 1.1e8, yawInertia: 2.8e8
})
export const jetFor=a=>a.model==='a380'?a380:jet
// Only engines 2 and 3 have thrust reversers on the A380.
export const hasReverser=(a,i)=>a.model!=='a380'||i===1||i===2
export const clamp = (v,lo,hi) => Math.max(lo, Math.min(hi,v))
export const knots = 1.9438445
export const sideSlope=.85,rudderRate=.06
export const passiveYaw=a=>jet.g*Math.tan(a.bank)/Math.max(45,a.air.airspeed)+.55*a.air.beta
export const feet = 3.28084

// The integer 1013 detent represents ISA in existing scenarios.
export const seaPressure=(qnh=1013)=>qnh===1013?101325:qnh*100
const tropopause=(216.65/288.15)**5.25588
export function pressureHeight(pressure,qnh){
  const ratio=pressure/seaPressure(qnh)
  return ratio<tropopause?11000-6342*Math.log(ratio/tropopause):
    288.15/.0065*(1-ratio**(1/5.25588))
}
// Scale the air column about the field, keeping QNH correct at touchdown.
// T and layer thickness scale together, preserving dP/dz = -rho*g.
const columnScale=a=>1+(a.isaOffset||0)/(288.15-.0065*a.region.elevation)
export function airColumn(a,h=a.h+a.region.elevation){
  const scale=columnScale(a),field=a.region.elevation
  const layer=atmosphere(field+(h-field)/scale,a.qnh)
  layer.temperature*=scale
  layer.density/=scale
  layer.sound*=Math.sqrt(scale)
  return layer
}
// Field range only. Invert the tropospheric density law, allowing a
// negative density altitude on a cold day at a sea-level airport.
export function fieldConditions(region,qnh,isaOffset){
  const air=airColumn({region,qnh,isaOffset},region.elevation)
  const densityRatio=air.density/(101325/(287.05*288.15))
  return {celsius:air.temperature-273.15,pressureAltitude:pressureHeight(air.pressure),
    densityAltitude:288.15/.0065*(1-densityRatio**(1/4.25588))}
}
export function indicatedHeight(a,height=a.h){
  const h=height/columnScale(a)+a.region.elevation
  const reference=a.system.instruments?.baro??1013
  return reference===a.qnh?h:pressureHeight(atmosphere(h,a.qnh).pressure,reference)
}
// Derivative with a fixed altimeter setting. Turning the knob must not
// create a vertical-speed impulse. The two ISA layers have different slopes.
export function baroSlope(a){
  if((a.system.instruments?.baro??1013)===(a.qnh??1013))return 1/columnScale(a)
  return indicatedHeight(a,a.h+.5)-indicatedHeight(a,a.h-.5)
}
export const baroRate=a=>a.vh*baroSlope(a)
// Convert a selected barometric altitude to this runway's geometric frame.
export function selectedHeight(a){
  const h=a.ap.altitude/feet
  const reference=a.system.instruments.baro
  return ((reference===a.qnh?h:pressureHeight(atmosphere(h,reference).pressure,a.qnh))-a.region.elevation)*columnScale(a)
}
export function atmosphere(alt,qnh) {
  const h = clamp(alt,0,20000)
  const temp = 288.15 - .0065 * Math.min(h,11000)
  const pressure = seaPressure(qnh) * (temp/288.15)**5.25588 * Math.exp(-Math.max(0,h-11000)/6342)
  return { temperature:temp, pressure, density: pressure/(287.05*temp), sound: Math.sqrt(1.4*287.05*temp) }
}

// Convert subsonic pitot impact pressure to standard sea-level speed.
// No instrument or position error is modelled, so indicated speed equals CAS.
export function calibratedSpeed(pressure,mach) {
  const impact=pressure*((1+.2*mach*mach)**3.5-1)
  return Math.sqrt(5*1.4*287.05*288.15*((impact/101325+1)**(2/7)-1))*knots
}

// Approximate FAA AFH ch. 6 drag reductions at 0.1 and 0.25 span.
// Height is measured from the wing, not the wheels.
export function inducedFactor(height,span=jet.span) {
  const ratio=Math.max(0,height)/span
  return 1-1/(1+(10*ratio)**1.2)
}

// Smooth engineering approximations, not a measured aerodynamic database.
export const stallAngle=flaps=>(15.5-flaps*.09)*rad
export function polar(alpha, flaps, gear, mach, height=Infinity,model=jet) {
  const stall = stallAngle(flaps)
  const peak = .16 + .023 * flaps
  const excess = Math.max(0, Math.abs(alpha) - stall)
  const cl = (peak + 5.2 * clamp(alpha,-stall,stall)) * Math.exp(-3.3*excess)
  const cd = .019 + .043*cl*cl*inducedFactor(height,model.span) + .021*gear + .025*(flaps/30)**2 +
    .85*Math.sin(excess)**2 + .65*Math.max(0,mach-.82)**2
  return {cl,cd,stall:excess>0}
}

export function maxThrust(density, mach,model=jet) {
  return model.thrust * (density/1.225)**.78 * clamp(1-.26*mach,.5,1)
}

export function rollingCoefficient(a,span){
  return (a.air.gustRoll||0)+.065*a.system.aileron-.54*a.rollRate*span/(2*Math.max(35,a.air.airspeed))-.06*a.air.beta
}

// Optional manual control model. Coefficients are estimated for the
// simulator. Rates and accelerations use radians and SI moments of inertia.
export function controlMoments(a){
  const jet=jetFor(a)
  const s=a.system,f=a.air,span=jet.span,chord=jet.area/span
  const dynamic=f.q*jet.area
  const v=Math.max(35,f.airspeed)
  const elevator=a.grounded&&a.touch&&a.throttle<.5?Math.min(0,s.elevator):s.elevator
  const neutral=a.grounded?0:a.trim
  const cm=2.4*(neutral-f.alpha)+.56*elevator-52*a.pitchRate*chord/(2*v)
  const rolling=rollingCoefficient(a,span)
  const pitch=dynamic*chord*cm-7.5e7*a.pitchRate
  const roll=dynamic*span*rolling-6e7*a.rollRate
  return {pitch,roll}
}

export function forces(a) {
  const jet=jetFor(a)
  const {sin,cos,atan2,hypot} = Math
  const {density,sound,pressure,temperature} = airColumn(a)
  const f = a.vs + a.wind, r = a.vx-(a.crosswind||0), u = a.vh-(a.gustSample?.up??0)
  const airspeed = hypot(f,r,u), safeSpeed = Math.max(airspeed,.001)
  const mach = airspeed / sound
  const q = density * airspeed**2 / 2
  const cp=cos(a.pitch),sp=sin(a.pitch), cy=cos(a.yaw),sy=sin(a.yaw), cb=cos(a.bank),sb=sin(a.bank)
  const forward = f*cy+r*sy, across = r*cy-f*sy
  const along = forward*cp + u*sp, normal = u*cp-forward*sp
  const alpha = atan2(-normal*cb-across*sb,Math.max(.01,along))
  const beta = Math.asin(clamp((across*cb-normal*sb)/safeSpeed,-1,1))
  const {cl,cd,stall} = polar(alpha,a.flaps,a.gear,mach,a.h+5,jet)
  const spoiler=a.system.spoiler
  // At low taxi speeds a lateral/reverse flow loads the fuselage but
  // cannot supply the forward dynamic pressure of a takeoff roll.
  const axial=Math.max(0,along)
  const blend=clamp((axial-10)/25,0,1)
  const effective=a.grounded?axial*axial+(airspeed**2-axial*axial)*blend*blend*(3-2*blend):airspeed**2
  const lift=.5*density*effective*jet.area*cl*(1-.67*spoiler), drag=q*jet.area*(cd+.105*spoiler)
  const side = -q*jet.area*sideSlope*beta
  const perEngine = maxThrust(density,mach,jet)
  const engines=a.spool.map((n,i)=>{
    const idle=a.system.idle[i]===1&&a.system.feed[i]&&a.system.tank[i]>0?.02:0
    const forward=idle+.98*n**1.6
    // The sleeve stays open while reverse power winds down. Block the
    // positive fan term until the sleeve has returned to its forward stop.
    const reverse=hasReverser(a,i)?a.system.reversePower:0
    if(reverse>0)return perEngine*(idle*(1-reverse)-(a.grounded?.38*n*reverse:0))
    // Additional axial loss of an unpowered inlet, not a measured
    // engine deck. Effective drag area grows as the fan winds down.
    // Keep the force on the individual pylon for asymmetric yaw.
    if(!idle&&along>0){
      const dragArea=a.model==='a380'?.68:.61
      const lost=clamp(1-(21*a.system.fanIdle[i]+79*n)/21,0,1)
      return perEngine*forward-.5*density*along*along*dragArea*lost
    }
    return perEngine*forward
  })
  const thrust = engines.reduce((sum,t)=>sum+t,0)
  // Lift is orthogonal to airflow, even while banking.
  const rightS = -sy*cb + cy*sp*sb, rightX = cy*cb + sy*sp*sb, rightH = -cp*sb
  const ls = r*rightH - u*rightX, lx = u*rightS - f*rightH, lh = f*rightX - r*rightS
  const k = lift / Math.max(.001,hypot(ls,lx,lh))
  const fs = cp*cy*thrust + ls*k - drag*f/safeSpeed + rightS*side
  const fx = cp*sy*thrust + lx*k - drag*r/safeSpeed + rightX*side
  const fh = sp*thrust + lh*k - drag*u/safeSpeed + rightH*side
  const ias = calibratedSpeed(pressure,a.grounded?Math.sqrt(effective)/sound:mach)
  // Split lift over two half-wings centred at +/- 20% span.
  const gustRoll=a.gustSample&&!stall?
    -.04*jet.span*5.2*a.gustSample.gradient/Math.max(35,airspeed):0
  return {fs,fx,fh,gustRoll,alpha,beta,cl,cd,lift,drag,stall,mach,q,pressure,temperature,density,ias,airspeed,thrust,engines}
}

// Validity bounds for this subsonic, small-sideslip model. These are
// simulation limits, not an aircraft damage or certification calculation.
export function checkEnvelope(a,dt){
  if(a.grounded||a.ended){a.overloadTime=0;a.warning='';return}
  const load=a.air.lift/(a.mass*jet.g)
  const excess=load>2.5||load< -1
  a.overloadTime=excess?a.overloadTime+dt:Math.max(0,a.overloadTime-2*dt)
  a.warning=excess?'机动载荷过大':a.air.mach>.9||a.air.ias>360?'超速':
    Math.abs(a.bank)>60*rad?'坡度过大':Math.abs(a.pitch)>35*rad?'俯仰角过大':''
  if(a.overloadTime>1.5)a.ended='持续过载'
  else if(a.air.mach>=.98||a.air.ias>430)a.ended='超出模拟速度范围'
  else if(Math.abs(a.bank)>83*rad||Math.abs(a.pitch)>78*rad)a.ended='超出模拟姿态范围'
}
