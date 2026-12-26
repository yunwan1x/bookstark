import { rad } from './regions.js'

export const jet = Object.freeze({
  area: 554, span: 68.4, length: 76.3, thrust: 296000, g: 9.80665,
  pitchInertia: 1.9e8, rollInertia: 1.1e8, yawInertia: 2.8e8
})
export const clamp = (v,lo,hi) => Math.max(lo, Math.min(hi,v))
export const knots = 1.9438445
export const feet = 3.28084

export function atmosphere(alt) {
  const h = clamp(alt,0,20000)
  const temp = 288.15 - .0065 * Math.min(h,11000)
  const pressure = 101325 * (temp/288.15)**5.25588 * Math.exp(-Math.max(0,h-11000)/6342)
  return { density: pressure/(287.05*temp), sound: Math.sqrt(1.4*287.05*temp) }
}

// Smooth engineering approximations, not a measured aerodynamic database.
export function polar(alpha, flaps, gear, mach) {
  const stall = (15.5 - flaps*.09) * rad
  const peak = .16 + .023 * flaps
  const excess = Math.max(0, Math.abs(alpha) - stall)
  const cl = (peak + 5.2 * clamp(alpha,-stall,stall)) * Math.exp(-3.3*excess)
  const cd = .019 + .043*cl*cl + .021*gear + .025*(flaps/30)**2 +
    .85*Math.sin(excess)**2 + .65*Math.max(0,mach-.82)**2
  return {cl,cd,stall:excess>0}
}

export function maxThrust(density, mach) {
  return jet.thrust * (density/1.225)**.78 * clamp(1-.26*mach,.5,1)
}

export function forces(a) {
  const {sin,cos,atan2,hypot} = Math
  const {density,sound} = atmosphere(a.h+a.region.elevation)
  const f = a.vs + a.wind, r = a.vx, u = a.vh
  const airspeed = hypot(f,r,u), safeSpeed = Math.max(airspeed,.001)
  const mach = airspeed / sound
  const q = density * airspeed**2 / 2
  const cp=cos(a.pitch),sp=sin(a.pitch), cy=cos(a.yaw),sy=sin(a.yaw), cb=cos(a.bank),sb=sin(a.bank)
  const forward = f*cy+r*sy, across = r*cy-f*sy
  const along = forward*cp + u*sp, normal = u*cp-forward*sp
  const alpha = atan2(-normal*cb-across*sb,Math.max(.01,along))
  const beta = Math.asin(clamp((across*cb-normal*sb)/safeSpeed,-1,1))
  const {cl,cd,stall} = polar(alpha,a.flaps,a.gear,mach)
  const spoiler=a.system.spoiler
  const lift=q*jet.area*cl*(1-.67*spoiler), drag=q*jet.area*(cd+.105*spoiler)
  const side = -q*jet.area*.85*beta
  const perEngine = maxThrust(density,mach)
  const engines=a.spool.map((n,i)=>{
    const idle=a.system.feed[i]&&a.system.tank[i]>0?.02:0
    const forward=idle+.98*n**1.6
    const reverse=a.grounded?a.system.reversePower:0
    return perEngine*(forward*(1-reverse)-.38*n*reverse)
  })
  const thrust = engines.reduce((sum,t)=>sum+t,0)
  // Lift is orthogonal to airflow, even while banking.
  const rightS = -sy*cb + cy*sp*sb, rightX = cy*cb + sy*sp*sb, rightH = -cp*sb
  const ls = r*rightH - u*rightX, lx = u*rightS - f*rightH, lh = f*rightX - r*rightS
  const k = lift / Math.max(.001,hypot(ls,lx,lh))
  const fs = cp*cy*thrust + ls*k - drag*f/safeSpeed + rightS*side
  const fx = cp*sy*thrust + lx*k - drag*r/safeSpeed + rightX*side
  const fh = sp*thrust + lh*k - drag*u/safeSpeed + rightH*side
  const ias = airspeed * Math.sqrt(density/1.225) * knots
  return {fs,fx,fh,alpha,beta,cl,cd,lift,drag,stall,mach,q,ias,airspeed,thrust,engines}
}
