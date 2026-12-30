import {sampleSurface,scanTerrain,hazardCells} from './radio-height.js'
import {sampleWind} from './wind.js'
import {stepRoad} from './service-road.js'
import {captureRollout,sampleStop} from './rollout-log.js'
import {createSeatMotion,mainContact,noseContact,planarMotion} from './seat-motion.js'
import {createWings,updateWings} from './wing-response.js'
import {initRoute,groundPosition,flyRoute} from './route.js'
import { autopilot, guidance, armApproach, disconnect } from './guidance.js'
import {contactAt,rememberGround,resetMotion,recoveryStep} from './ground-contact.js'
import { groundState, occupiedStand, taxiGuide, steering, friction, wheels, boundary, leversIdle } from './runway.js'
import {initJourney,journeyInput,updateJourney,taxiAfterLanding,releasePilot} from './journey.js'
import {towStep} from './pushback.js'
import { initFmc } from './fmc.js'
import { systems, actuators, command, electrical } from './systems.js'
import { regions, rad } from './regions.js'
import { passiveYaw, rudderRate, jet, jetFor, clamp, forces, controlMoments, checkEnvelope, atmosphere, airColumn, polar, maxThrust } from './aero.js'

export const scenarios = {
  circuit:{name:'香港 · 全程飞行',region:regions.hk,s:226,x:-325,h:0,v:0,yaw:-90,flaps:0,gear:1,mass:286000,cold:true,full:true},
  circuitJP:{name:'羽田 · 全程飞行',region:regions.tokyo,s:226,x:325,h:0,v:0,yaw:90,flaps:0,gear:1,mass:286000,cold:true,full:true},
  takeoff: {name:'香港 · 跑道起飞', region:regions.hk, s:295, x:0, h:0, v:0, flaps:20, gear:1, mass:318000},
  start: {name:'香港 · 启动与滑行', region:regions.hk, s:77,x:-173.5,h:0,v:0,yaw:90,flaps:0,gear:1,mass:318000,cold:true},
  bay: {name:'香港 · 海湾飞行', region:regions.hk, s:24500, x:4140, h:1575, v:134, flaps:0, gear:0, mass:305000, yaw:-145},
  city: {name:'香港 · 港区低飞', region:regions.hk, s:23700, x:7860, h:620, v:122, flaps:0, gear:0, mass:305000, yaw:-164},
  cruise: {name:'云端 · 高空巡航', region:regions.hk, s:2500, x:9500, h:9900, v:246, flaps:0, gear:0, mass:291000, yaw:14},
  inbound: {name:'香港 · 返场着陆', region:regions.hk, s:-4640, x:0, h:267, v:78, flaps:30, gear:1, mass:272000, descent:3},
  final: {name:'羽田 · 海上进近', region:regions.tokyo, s:-3000, x:0, h:173, v:78, flaps:30, gear:1, mass:272000, descent:3}
}
export const stepSize = 1/120

// The preset describes a trimmed training entry in standard air. Match
// its impact pressure on approach and its Mach number in high cruise.
function entrySpeed(a,p,air){
  if(a.qnh===1013&&!a.isaOffset)return p.v
  const standard=atmosphere(p.h+p.region.elevation)
  const mach=p.v/standard.sound
  if(a.id==='cruise')return mach*air.sound
  const impact=standard.pressure*((1+.2*mach*mach)**3.5-1)
  return air.sound*Math.sqrt(5*((1+impact/air.pressure)**(2/7)-1))
}

export function createFlight(id='takeoff', options={}) {
  const p = scenarios[id]
  const a = {...p,id,wind:options.wind || 0,crosswind:options.crosswind||0, wet:!!options.wet, time:0, yaw:(p.yaw||0)*rad,
    pitch:0, bank:0, rollRate:0, pitchRate:0, yawRate:0, pitchTarget:0, throttle:0,
    grounded:p.h===0, overloadTime:0,warning:'',ended:'', touch:null, gearTarget:p.gear, flapTarget:p.flaps,
    spool:[0,0,0,0], vs:0,vx:0,vh:0, distance:0, brake:false, maxHeight:p.h }
  a.isaOffset=Number.isInteger(options.isaOffset)&&Math.abs(options.isaOffset)<=25?options.isaOffset:0
  a.qnh=Number.isInteger(options.qnh)&&options.qnh>=970&&options.qnh<=1040?options.qnh:1013
  if(Number.isFinite(options.gust)&&options.gust>0&&options.gust<=6.2)a.gust=options.gust
  const delta=Number.isFinite(options.shear)&&Math.abs(options.shear)<=8?options.shear:0
  const crossDelta=Number.isFinite(options.crossShear)&&Math.abs(options.crossShear)<=6.2?options.crossShear:0
  if(a.gust||delta||crossDelta){
    a.windLayer={head:a.wind,cross:a.crosswind,delta,crossDelta}
    sampleWind(a)
  }
  a.arrival=!!p.descent
  a.model=options.model==='a380'?'a380':'b748'
  const model=jetFor(a)
  if(model.masses)a.mass=model.masses[id]
  if(a.full&&options.taxiStart)a.cold=false
  if(options.parked)a.cold=true
  if (p.h) {
    if(p.descent){
      a.challenge=!!options.challenge
      if(a.challenge)a.x=46
      a.missed=false
    }
    const air=airColumn(a),{density,sound}=air
    const speed=entrySpeed(a,p,air)
    // Maintain a fixed geometric glide path relative to the runway in wind.
    const slope=(p.descent||0)*rad
    const planar=Math.sqrt(speed**2-(p.descent?a.crosswind**2:0))
    const gamma0=Math.asin((a.wind/planar)*Math.sin(slope))-slope
    const gamma=Math.asin(planar*Math.sin(gamma0)/speed)
    if(p.descent)a.yaw=Math.atan2(-a.crosswind,planar*Math.cos(gamma0))
    const scale = .5*density*speed*speed*model.area
    const weight = a.mass*jet.g
    // Thrust follows the fuselage. Balance its components both along and
    // normal to the airflow when trimming the initial flight path.
    let alpha=0,thrust=0
    for(let i=0;i<6;i++){
      const cl=(weight*Math.cos(gamma)-thrust*Math.sin(alpha))/scale
      alpha=(cl-.16-.023*p.flaps)/5.2
      const drag=scale*polar(alpha,p.flaps,p.gear,speed/sound,p.h+5,model).cd
      thrust=(drag+weight*Math.sin(gamma))/Math.cos(alpha)
    }
    const power = thrust/(4*maxThrust(density,speed/sound,model))
    a.throttle = clamp((power-.02)/.98,0,1)**(1/1.6)
    a.spool.fill(a.throttle)
    a.pitch = a.pitchTarget = gamma+alpha
    a.vs = speed*Math.cos(gamma)*Math.cos(a.yaw)-a.wind
    a.vx = speed*Math.cos(gamma)*Math.sin(a.yaw)+a.crosswind
    a.vh = speed*Math.sin(gamma)
  }
  a.ground=groundState(a)
  initJourney(a,options)
  if(id==='circuit'&&options.route)initRoute(a)
  a.system=systems(a)
  if(a.full&&options.taxiStart)a.system.parking=true
  a.system.levers.fill(a.throttle)
  a.air = forces(a)
  a.iasRate=0
  a.wings=createWings(a)
  a.seatMotion=createSeatMotion()
  a.direct=!!options.direct
  a.trim=a.grounded?6*rad:a.air.alpha
  wheels(a,0)
  a.ap=autopilot(a)
  electrical(a)
  a.fmc=initFmc()
  if(p.descent&&options.auto)armApproach(a)
  return a
}

export function parkedResult(a){
  return a.ended==='着陆完成'||a.ended==='中断起飞已停稳'
}

// Explicit ground service action. Preserve the fuel, switches, flap and
// parking state when a pilot subsequently returns to the flight deck.
export function secureAircraft(a){
  if(!a.grounded||Math.hypot(a.vs,a.vx)>.21||a.throttle>.015||
      a.ground.tug||a.ground.rewind||a.system.reversePower||a.gear<.999||a.ended&&!parkedResult(a))return false
  const s=a.system
  disconnect(a,true)
  a.ap.fd=false
  a.ground.sequence=a.ground.guide=false
  a.vs=a.vx=a.yawRate=a.throttle=0
  s.parking=true
  s.cabin.external=true
  s.beacon=s.landing=s.apu=false
  for(const row of [s.idle,s.fanIdle,a.spool,s.levers])row.fill(0)
  s.start.fill(false)
  s.apuSpeed=0
  electrical(a)
  a.air=forces(a)
  return true
}

export function continueTaxi(a){
  if(!parkedResult(a))return
  a.ended=''
  a.name=a.region.airport+' · 落地滑行'
  taxiAfterLanding(a)
  a.system.manualBrake=false
  a.system.parking=true
  a.ap=autopilot(a)
  wheels(a,0)
}

export function toggleGear(a) {
  return command(a,'gear')
}

function actuate(a,input,dt) {
  electrical(a)
  input=guidance(a,taxiGuide(a,input),dt)
  const {turn,pull}=actuators(a,input,dt)
  const model=jetFor(a)
  const manual=a.direct&&!a.ap.cmd
  const moments=manual?controlMoments(a):null
  if(manual){
    a.trim=clamp(a.trim+(input.trim||0)*dt*1.25*rad,-6*rad,12*rad)
    a.pitchTarget=a.pitch
  }else if(a.ap.cmd)a.trim=a.air.alpha
  const authority = clamp(a.air.q/3600,0,1)*(.26+.74*a.system.hyd)
  const limit = a.grounded ? 11*authority : 23
  if(!manual)a.pitchTarget = clamp(a.pitchTarget + pull*5*rad*dt,a.grounded ? 0 : -17*rad,limit*rad)
  if(a.grounded && (a.touch&&a.throttle<.5 || a.brake)) a.pitchTarget = Math.max(0,a.pitchTarget-4*rad*dt)
  const pitchMoment = manual?moments.pitch:5.1e8*(a.pitchTarget-a.pitch)*authority - 5.6e8*a.pitchRate
  a.pitchRate += pitchMoment/model.pitchInertia*dt
  a.pitch += a.pitchRate*dt
  if(a.grounded&&a.pitch<0){a.pitch=0;a.pitchRate=0}
  const bankDemand = a.grounded ? 0 : turn*38*rad*(.26+.74*a.system.hyd)
  const rollMoment = manual&&!a.grounded?moments.roll:1.05e8*(bankDemand-a.bank)*authority - 2.1e8*a.rollRate
  const gustMoment=!manual&&!a.grounded?(a.air.gustRoll||0)*a.air.q*model.area*model.span:0
  a.rollRate += (rollMoment+gustMoment)/model.rollInertia*dt
  a.bank += a.rollRate*dt
  const [l2,l1,r1,r2] = a.air.engines
  const asymmetry = (l2-r2)*model.engineArms[0]+(l1-r1)*model.engineArms[1]
  const steer = a.grounded?steering(a,input,dt):0
  // Keep passive sideslip stability when the rudder loses hydraulic authority.
  const rudder=(input.rudder||0)*clamp(a.system.hyd*1.7,0,1)
  const rate = a.grounded ? steer : passiveYaw(a) + rudder*rudderRate
  const yawMoment = (a.grounded?1.4e9:6.4e8)*(rate-a.yawRate)+asymmetry
  a.yawRate += yawMoment/model.yawInertia*dt
  if(a.grounded){
    a.yawRate*=clamp(Math.hypot(a.vs,a.vx)*5,0,1)
  }
  a.yaw += a.yawRate*dt
  if(Math.abs(a.yaw)>Math.PI)a.yaw=Math.atan2(Math.sin(a.yaw),Math.cos(a.yaw))
}

const tailLimit=11.5*rad
function touchdown(a){
  const g=a.ground
  const automatic=a.ap.managed
  g.airborneSince=null
  if(!a.touch){
    g.rollout=automatic
    a.touch = {rate:a.vh,s:a.s,x:a.x,time:a.time,pitch:a.pitch/rad,bank:a.bank/rad,
      speed:a.air.ias,auto:automatic,assisted:a.ap.assisted,power:a.throttle}
    disconnect(a,true)
    a.ap.fd=false
  }
  if(a.gear<.999)a.ended='起落架未放下'
  else if(Math.abs(a.bank)>8*rad || a.pitch>12*rad || a.pitch< -.58*rad)a.ended='接地姿态异常'
  else if(a.vh<(a.challenge?-3.45:-5))a.ended='接地下降率过大'
  else if(a.challenge&&Math.abs(a.x)>13)a.ended='接地偏离中线'
  else a.ended=boundary(a,true)
  if(!a.ended&&a.pitch>tailLimit)a.ended='机尾擦地'
  g.compressionRate=Math.max(0,-a.vh*.94)
  // Hard arrivals can rebound before the main trucks accept full load.
  if(!a.ended&&a.vh< -3.25&&!g.rebounds){
    g.rebounds++
    a.vh=-a.vh*.25
    a.h=0
    return false
  }
  return true
}

function taxiMotion(a,obstacles,x,s,yaw){
  const g=a.ground
  const moving=Math.hypot(a.x-x,a.s-s)>1e-8||Math.abs(a.yaw-yaw)>1e-7
  if(moving)rememberGround(a,x,s,yaw)
  const near=g.proximity=contactAt(a,obstacles)
  if(near&&near.gap<=0&&moving){
    releasePilot(a)
    disconnect(a,true)
    Object.assign(a,{x,s,yaw})
    resetMotion(a)
    g.strike=near
    a.air=forces(a)
  }else if(moving||!a.system.parking)g.strike=null
  if(a.system.parking&&!g.guide){
    const stand=occupiedStand(a)
    if(stand!==-1)g.stand=stand
  }
}

export function step(a, input={}, terrain,obstacles) {
  if (a.ended) return
  stepRoad(obstacles,a,stepSize)
  const airborne=!a.grounded,vertical=a.vh
  const {vs,vx,touch}=a,nose=a.ground.nose
  const previousIAS=a.air.ias
  advanceFlight(a,input,terrain,obstacles)
  scanTerrain(a,terrain)
  if(a.terrainRisk||a.hazardMap)hazardCells(a,terrain)
  // Instrument filtering runs on physics time. A loss of power resets
  // the trend, so restoring the displays cannot replay old acceleration.
  const rate=(a.air.ias-previousIAS)/stepSize
  a.iasRate=a.system.bus?a.iasRate+(rate-a.iasRate)*(-Math.expm1(-stepSize/.75)):0
  if(a.touch||a.ground.rejected||a.ground.sampleTime)sampleStop(a,vs,stepSize)
  if(a.ended)a.ground.rollout=false
  if(a.touch||touch)captureRollout(a)
  const landing=airborne&&a.h===0&&a.touch
  const impulse=landing?Math.max(0,a.vh-vertical):0
  updateWings(a,stepSize,impulse)
  const excess=airborne&&!a.grounded?a.air.lift/a.mass-jet.g:0
  mainContact(a.seatMotion,stepSize,a.gear>.99?impulse:0,excess)
  noseContact(a,stepSize,nose)
  planarMotion(a,stepSize,vs,vx,!airborne)
  if(a.ended==='着陆完成'||a.ended==='中断起飞已停稳')a.seatMotion=createSeatMotion()
}

function advanceFlight(a,input,terrain,obstacles){
  const dt = stepSize
  // Engine cutoff is a shutdown, even when the fault input lasts one tick.
  if(Number.isInteger(input.cut)&&input.cut>=0&&input.cut<4){
    releasePilot(a)
    a.ground.sequence=false
    a.system.start[input.cut]=false
    a.system.idle[input.cut]=0
    electrical(a)
  }
  if(a.ground.rewind){
    actuators(a,{},dt)
    if(input.brake||input.leftBrake||input.rightBrake)a.ground.rewind=null
    else recoveryStep(a,dt,obstacles)
    a.time+=dt
    a.air=forces(a)
    wheels(a,dt)
    boundary(a,false,true)
    if(a.route)groundPosition(a)
    return
  }
  input=journeyInput(a,input)
  if(a.ground.tug){
    actuators(a,{},dt)
    towStep(a,input,dt)
    if(a.route)groundPosition(a)
    a.air=forces(a)
    wheels(a,dt)
    updateJourney(a)
    return
  }
  const oldX=a.x,oldS=a.s,oldYaw=a.yaw
  actuate(a,input,dt)
  a.air = forces(a)
  const fromRest=a.vs===0&&a.vx===0
  a.vs += dt*a.air.fs/a.mass
  a.vx += dt*a.air.fx/a.mass
  a.vh += dt*(a.air.fh/a.mass-jet.g)
  const wasGrounded=a.grounded
  if(wasGrounded&&a.vh<=0)friction(a,dt,fromRest)
  if(a.route&&!wasGrounded)flyRoute(a,dt)
  else{
    a.s += dt*a.vs
    a.x += dt*a.vx
  }
  a.h += dt*a.vh
  if(!a.grounded&&a.s<a.region.threshold-100&&a.vs>25&&(!a.route||Math.abs(a.x)<3000))a.arrival=true
  // A pilot may turn away early on a missed approach. Reaching the
  // outbound side of the approach gate also permits a fresh interception.
  if(a.missed&&(a.s>a.region.length+100||a.route&&a.s<a.region.threshold-18000))a.clearedField=true
  if(a.clearedField&&a.s<a.region.threshold-1400&&a.vs>25){a.missed=false;a.clearedField=false}
  a.time += dt
  a.distance += dt*Math.hypot(a.vs,a.vx)
  a.maxHeight = Math.max(a.maxHeight,a.h)
  const speed=Math.hypot(a.vs,a.vx)
  const g=a.ground
  const near=a.s>=0&&a.s<=a.region.length&&Math.abs(a.x)<=a.region.width/2
  const under=sampleSurface(a,terrain)
  if(a.h<=0&&(wasGrounded||near)){
    if(!wasGrounded&&!touchdown(a)){
      wheels(a,dt)
      return
    }
    a.h=a.vh=0
    a.grounded=true
    wheels(a,dt)
    if(!g.afterLanding&&!g.guide&&g.taxi&&near&&(speed>17||Math.abs(a.x)<10&&Math.abs(a.yaw)<.12))g.taxi=false
    if(!a.ended&&a.pitch>tailLimit)a.ended='机尾擦地'
    // Keep touchdown and high-speed runway excursions graded. Once taxiing,
    // leaving the marked surface changes tyre forces, never ends the session.
    const taxi=wasGrounded&&!a.touch&&!g.rejected&&(speed<18||g.taxi||g.afterLanding||g.soft>0)
    if(!a.ended&&taxi){
      if(!near&&!g.guide)g.taxi=true
      taxiMotion(a,obstacles,oldX,oldS,oldYaw)
    }else{
      g.soft=0
      g.proximity=g.strike=g.trackBack=null
    }
    if(!a.ended)a.ended=boundary(a,!wasGrounded,taxi)
    // A powerless spoiler remains extended, even after the wheels stop.
    const spoilerSettled=a.system.spoiler<.01||a.system.hyd===0
    if(!a.ended&&(a.touch||g.rejected)&&speed<.15&&leversIdle(a.system)&&a.brake&&a.system.reversePower===0&&spoilerSettled){
      a.vs=a.vx=a.yawRate=a.pitch=a.pitchTarget=a.pitchRate=0
      g.spin.fill(0)
      a.air=forces(a)
      a.system.parking=true
      a.ended=a.touch?'着陆完成':'中断起飞已停稳'
    }
  }else{
    a.grounded=false
    if(wasGrounded){
      g.soft=0
      g.taxi=g.afterLanding=false
      g.proximity=g.strike=g.trackBack=null
      a.system.parking=false
      a.system.rto=false
      if(a.ap.thrust==='ARM'){a.ap.at=false;a.ap.thrust=''}
    }
    wheels(a,dt)
    if(a.touch)g.airborneSince??=a.time
    // Separate a short rebound from a sustained climb after a touch-and-go.
    if(a.touch&&a.h>1.5&&(a.throttle>.5||a.time-g.airborneSince>1&&a.vh>0&&a.h>3)){
      g.airborneSince=null
      g.rollout=g.exitArmed=false
      a.system.autobrake=0
      a.system.manualBrake=false
      a.touch=null
      a.missed=true
      a.arrival=false
      g.noseTime=null
      g.rebounds=0
    }
    if(!near&&a.h<=under)a.ended=a.descent?(a.s<0?'未到跑道即接地':a.s>a.region.length?'越过跑道末端':'偏出跑道接地'):'接触跑道外地面'
  }
  if(a.route&&wasGrounded)groundPosition(a)
  if(a.windLayer)sampleWind(a,a.route?.windAngle)
  checkEnvelope(a,dt)
  updateJourney(a)
  if(a.journey?.phase==='off'&&a.system.bus)electrical(a)
}

export function clock() {
  let remainder = 0
  return (seconds,advance,rate=1,limit=null) => {
    // No backlog after a hidden or suspended tab.
    remainder += clamp(seconds,0,.25)*rate
    while(remainder >= stepSize-1e-10) {
      advance()
      remainder -= stepSize
      // In a long frame the aircraft can enter the approach or lose the
      // autopilot before the next repaint. Only scale the remaining time.
      if(limit&&rate>1){
        const ceiling=limit()
        if(ceiling<rate){
          remainder*=ceiling/rate
          rate=ceiling
        }
      }
    }
  }
}
