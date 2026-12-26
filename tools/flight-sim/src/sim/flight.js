import { autopilot, guidance, armApproach, disconnect } from './guidance.js'
import { initFmc } from './fmc.js'
import { systems, actuators, command, electrical } from './systems.js'
import { regions, rad } from './regions.js'
import { jet, clamp, forces, atmosphere, polar, maxThrust } from './aero.js'

export const scenarios = {
  takeoff: {name:'香港 · 跑道起飞', region:regions.hk, s:295, x:0, h:0, v:0, flaps:20, gear:1, mass:318000},
  bay: {name:'香港 · 海湾飞行', region:regions.hk, s:24500, x:4140, h:1575, v:134, flaps:0, gear:0, mass:305000, yaw:-145},
  city: {name:'香港 · 港区低飞', region:regions.hk, s:23700, x:7860, h:620, v:122, flaps:0, gear:0, mass:305000, yaw:-164},
  cruise: {name:'云端 · 高空巡航', region:regions.hk, s:2500, x:9500, h:9900, v:246, flaps:0, gear:0, mass:291000, yaw:14},
  inbound: {name:'香港 · 返场着陆', region:regions.hk, s:-4640, x:0, h:267, v:78, flaps:30, gear:1, mass:272000, descent:3},
  final: {name:'羽田 · 海上进近', region:regions.tokyo, s:-3000, x:0, h:173, v:78, flaps:30, gear:1, mass:272000, descent:3}
}
export const stepSize = 1/120

export function createFlight(id='takeoff', options={}) {
  const p = scenarios[id]
  const a = {...p,id,wind:options.wind || 0, wet:!!options.wet, time:0, yaw:(p.yaw||0)*rad,
    pitch:0, bank:0, rollRate:0, pitchRate:0, yawRate:0, pitchTarget:0, throttle:0,
    grounded:p.h===0, ended:'', touch:null, gearTarget:p.gear, flapTarget:p.flaps,
    spool:[0,0,0,0], vs:0,vx:0,vh:0, distance:0, brake:false, maxHeight:p.h }
  if (p.h) {
    if(p.descent){
      a.challenge=!!options.challenge
      if(a.challenge)a.x=46
      a.missed=false
    }
    // Maintain a fixed geometric glide path relative to the runway in wind.
    const slope=(p.descent||0)*rad
    const gamma=Math.asin((a.wind/p.v)*Math.sin(slope))-slope
    const {density,sound}=atmosphere(p.h+p.region.elevation)
    const scale = .5*density*p.v*p.v*jet.area
    const weight = a.mass*jet.g
    const cl = weight*Math.cos(gamma)/scale
    const alpha = (cl-.16-.023*p.flaps)/5.2
    const drag = scale * polar(alpha,p.flaps,p.gear,p.v/sound).cd
    const power = (drag+weight*Math.sin(gamma))/(4*maxThrust(density,p.v/sound))
    a.throttle = clamp((power-.02)/.98,0,1)**(1/1.6)
    a.spool.fill(a.throttle)
    a.pitch = a.pitchTarget = gamma+alpha
    a.vs = p.v*Math.cos(gamma)*Math.cos(a.yaw)-a.wind
    a.vx = p.v*Math.cos(gamma)*Math.sin(a.yaw)
    a.vh = p.v*Math.sin(gamma)
  }
  a.system=systems(a)
  a.system.levers.fill(a.throttle)
  a.air = forces(a)
  a.ap=autopilot(a)
  a.fmc=initFmc()
  if(p.descent&&options.auto)armApproach(a)
  return a
}

export function toggleGear(a) {
  return command(a,'gear')
}

function actuate(a,input,dt) {
  electrical(a)
  const {turn,pull}=actuators(a,guidance(a,input,dt),dt)
  const authority = clamp(a.air.q/3600,0,1)*(.26+.74*a.system.hyd)
  const limit = a.grounded ? 11*authority : 23
  a.pitchTarget = clamp(a.pitchTarget + pull*5*rad*dt,a.grounded ? 0 : -17*rad,limit*rad)
  if(a.grounded && (a.touch || a.brake)) a.pitchTarget = Math.max(0,a.pitchTarget-4*rad*dt)
  const pitchMoment = 5.1e8*(a.pitchTarget-a.pitch)*authority - 5.6e8*a.pitchRate
  a.pitchRate += pitchMoment/jet.pitchInertia*dt
  a.pitch += a.pitchRate*dt
  const bankDemand = a.grounded ? 0 : turn*38*rad*(.26+.74*a.system.hyd)
  const rollMoment = 1.05e8*(bankDemand-a.bank)*authority - 2.1e8*a.rollRate
  a.rollRate += rollMoment/jet.rollInertia*dt
  a.bank += a.rollRate*dt
  const [l2,l1,r1,r2] = a.air.engines
  const asymmetry = (l2-r2)*21+(l1-r1)*11
  const steer = turn*clamp(a.vs*.018,0,.28)/(1+Math.abs(a.vs)*.037)
  const coordinated = jet.g*Math.tan(a.bank)/Math.max(45,a.air.airspeed)
  const rate = a.grounded ? steer : coordinated+.55*a.air.beta + (input.rudder||0)*.06
  const yawMoment = 6.4e8*(rate-a.yawRate)+asymmetry
  a.yawRate += yawMoment/jet.yawInertia*dt
  a.yaw += a.yawRate*dt
}

function contact(a,dt) {
  const n = Math.max(0,a.mass*jet.g-a.air.fh)
  const cos = Math.cos(a.yaw), sin = Math.sin(a.yaw)
  const longitudinal = a.vs*cos+a.vx*sin
  const lateral = a.vx*cos-a.vs*sin
  const resistance = (.016+a.system.brake*(a.wet?.225:.365))*n/a.mass
  const speed = Math.max(0,longitudinal-resistance*dt)
  const slip = lateral - clamp(lateral,-.62*n/a.mass*dt,.62*n/a.mass*dt)
  a.vs = speed*cos-slip*sin
  a.vx = speed*sin+slip*cos
  a.h = a.vh = 0
}

export function step(a, input={}, terrain) {
  if (a.ended) return
  const dt = stepSize
  actuate(a,input,dt)
  a.air = forces(a)
  a.vs += dt*a.air.fs/a.mass
  a.vx += dt*a.air.fx/a.mass
  a.vh += dt*(a.air.fh/a.mass-jet.g)
  a.s += dt*a.vs
  a.x += dt*a.vx
  a.h += dt*a.vh
  // Wheel contact commits the landing in this simulator. Do not count a
  // momentary change in lift during rollout as a new takeoff and touchdown.
  if(a.touch&&a.grounded)a.h=0
  if(a.missed&&a.s>a.region.length+100)a.clearedField=true
  if(a.clearedField&&a.s<a.region.threshold-1400&&a.vs>25){a.missed=false;a.clearedField=false}
  a.time += dt
  a.distance += dt*Math.hypot(a.vs,a.vx)
  a.maxHeight = Math.max(a.maxHeight,a.h)
  const overRunway = a.s>=0 && a.s<=a.region.length && Math.abs(a.x)<a.region.width/2
  if (a.h <= 0 && overRunway) {
    if (!a.grounded) {
      a.touch = { rate:a.vh, s:a.s, x:a.x, time:a.time, pitch:a.pitch/rad,bank:a.bank/rad,speed:a.air.ias,auto:a.ap.mode==='APP' }
      if (a.gear < .999) a.ended = '起落架未放下'
      else if (a.s<a.region.threshold) a.ended='接地过早'
      else if (Math.abs(a.bank)>8*rad || a.pitch>12*rad || a.pitch< -2*rad) a.ended='接地姿态异常'
      else if (a.vh < (a.challenge?-3.45:-5)) a.ended='接地下降率过大'
      else if (a.challenge && Math.abs(a.x)>13) a.ended='接地偏离中线'
      disconnect(a,true)
      a.throttle=0
      a.system.levers.fill(0)
    }
    a.grounded = true
    contact(a,dt)
    if (!a.ended && a.touch && Math.hypot(a.vs,a.vx)<.5) {
      a.vs=a.vx=0
      a.ended = '着陆完成'
    }
  } else {
    if (a.grounded && a.h<=0) a.ended = a.s>a.region.length?'冲出跑道末端':'滑出跑道侧边'
    a.grounded = false
    const ground = terrain?.(a.x,a.s) ?? 0
    if(!a.ended&&a.h<=ground) a.ended=a.descent?(a.s<0?'未到跑道即接地':a.s>a.region.length?'越过跑道末端':'偏出跑道接地'):'接触跑道外地面'
  }
}

export function clock() {
  let remainder = 0
  return (seconds,advance,rate=1) => {
    // No backlog after a hidden or suspended tab.
    remainder += clamp(seconds,0,.25)*rate
    while(remainder >= stepSize-1e-10) {
      advance()
      remainder -= stepSize
    }
  }
}
