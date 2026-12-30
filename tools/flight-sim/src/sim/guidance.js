import {maximumIAS,supportSpeed} from "./speed-limits.js"
import { passiveYaw, rudderRate, sideSlope, stallAngle, clamp, feet, knots, jetFor, airColumn, indicatedHeight, baroSlope, selectedHeight, maxThrust, polar } from './aero.js'
import { departureWarning, takeoffSpeeds } from './runway.js'
import { rad } from './regions.js'

export const wrap=value=>(value%360+360)%360
export const headingText=hdg=>String(wrap(Math.round(hdg))).padStart(3,'0')
export const magneticAxis=a=>a.route?.variation==null?a.region.magnetic:a.region.bearing+a.route.variation
export const headingOf=a=>wrap(magneticAxis(a)+a.yaw/rad)
// The live bearing must not overwrite the pilot's selected heading.
const followingDirect=p=>p.mode==='DIR'||p.mode==='APP'&&!p.loc&&p.priorRoll==='DIR'
export function routeHeading(a,bearing=a.route.course){
  const course=(bearing-a.region.bearing)*rad
  const cross=a.crosswind*Math.cos(course)+a.wind*Math.sin(course)
  const crab=Math.asin(clamp(-cross/Math.max(45,a.air.airspeed),-.25,.25))
  return wrap(magneticAxis(a)+(course+crab)/rad)
}
export function guidanceHeading(a){
  if(!followingDirect(a.ap))return a.ap.heading
  if(a.route&&(!a.route.joined||a.s<a.region.threshold))return routeHeading(a)
  return wrap(a.region.magnetic+Math.atan2(-a.x,a.ap.directS-a.s)/rad)
}
export const approachHeight=a=>Math.max(0,(a.region.threshold-a.s)*Math.tan(3*rad)+15.5)
export const deviation=a=>a.h-approachHeight(a)
export const approaching=a=>a.arrival&&!a.touch&&!a.grounded&&!a.missed&&a.vs>25&&a.s<a.region.threshold+1200&&
  a.s>a.region.threshold-14000&&Math.abs(a.x)<2300&&a.h<1200
export function autopilot(a){
  return {cmd:false,at:false,fd:!!a.descent,mode:'HDG',vertical:'ALT',
    heading:wrap(Math.round(headingOf(a))),altitude:a.descent?2000:a.grounded?5000:Math.max(1000,Math.round(indicatedHeight(a)*feet/100)*100),
    speed:a.descent?150:a.h?Math.round(a.air.ias):180,vs:0,vref:150,
    cmdPitch:a.pitch/rad,cmdBank:0,integral:0,assisted:false,hold:a.h,
    thrust:'',loc:false,gs:false,flare:false,managed:false,protect:false,
    track:!!a.descent,path:!!a.descent}
}
export function disconnect(a,all=false){
  const p=a.ap
  p.cmd=false
  if(all||p.mode==='APP'||p.vertical==='GA')p.at=false
  p.mode='HDG'
  p.vertical='ALT'
  p.hold=a.h
  p.track=p.path=approaching(a)
  p.managed=p.loc=p.gs=p.flare=p.protect=false
  p.thrust=''
  p.integral=0
  a.pitchTarget=a.pitch
}
export function unavailable(a){
  const s=a.system
  if(!s.bus)return '航电断电 · 请检查电源'
  if(s.hyd<.35||!s.hydPump)return '液压不足 · 请先检查液压泵'
  if(s.tank.some(n=>n<=0))return '油箱耗尽 · 供油中断'
  if(s.idle.some(v=>v<1))return '等待四台发动机稳定'
  if(s.feed.includes(false))return '供油中断 · 请检查四台油泵'
  return ''
}
export const manualFlare=a=>!a.ap.managed&&!a.ap.cmd&&approaching(a)&&a.h<15.5
// An automatic touchdown remains in the log after directional takeover.
export function rolloutMode(a){
  if(!a.system.bus||!a.system.hydPump||a.system.hyd<.35||a.ended)return ''
  if(a.touch)return a.touch.auto&&a.ground.rollout?(a.grounded?'active':'armed'):''
  const p=a.ap
  return p.managed&&p.cmd&&p.loc&&p.gs&&p.flare?'armed':''
}
export function annunciations(a){
  if(!a.system.bus)return {active:['','',''],armed:['','','']}
  const p=a.ap,fd=p.fd||p.cmd,app=p.mode==='APP'
  const power=a.system.reversePower>0?'REV':p.at&&p.limitedSpeed?'SPD LIM':p.at?(p.thrust||'SPD'):''
  const prior=followingDirect(p)?'DIR':p.track?'TRK':'HDG'
  const rollout=rolloutMode(a)
  const roll=rollout==='active'?'ROLLOUT':!fd?'':app?(p.loc?'LOC':prior):p.mode==='GA'||p.mode==='TO'?'TO/GA':prior
  const selected=p.vertical==='TO'||p.vertical==='GA'?'TO/GA':p.path?'FPA':p.vertical
  const vertical=!fd||manualFlare(a)?'':p.protect?'SPD':app&&p.flare?'FLARE':app&&p.gs?'G/S':selected
  const lateralArm=rollout==='armed'?'ROLLOUT':app&&!p.loc?'LOC':''
  const verticalArm=!app?'':!p.gs?'G/S':p.managed&&!p.flare?'FLARE':''
  return {active:[power==='ARM'?'':power,roll,vertical],armed:[power==='ARM'?'ARM':'',lateralArm,verticalArm]}
}
export function brakeTakeoff(a){
  if(!a.grounded||a.ap.mode!=='TO')return
  disconnect(a,true)
  a.throttle=0
  a.system.levers.fill(0)
}
export function takeoff(a){
  const s=a.system,p=a.ap
  if(a.ground.afterLanding)return '先在跑道对正后选择准备起飞'
  if(a.touch||a.ground.rejected)return '先完成滑跑操作'
  if(selectedHeight(a)*feet<300)return '预选高度过低'
  if(a.air.ias>50)return '已超过本模拟的 TO/GA 接通速度'
  const error=unavailable(a)||departureWarning(a)
  if(error)return error
  if(!p.at)return '先在自动驾驶面板预位 A/T'
  Object.assign(p,{mode:'TO',vertical:'TO',thrust:'THR REF',fd:true,path:false,
    speed:takeoffSpeeds(a).v2,heading:wrap(Math.round(a.region.magnetic)),integral:0})
  return '起飞推力 · 按速度提示手动抬轮'
}
export function armApproach(a,managed=true){
  const reason=unavailable(a)
  if(reason)return reason
  if(managed&&!a.ap.cmd&&a.h<15.24)return '离地高度不足，暂时不能接通 CMD'
  if(!approaching(a)||a.s>a.region.threshold+50||a.h<6)return '需在本场跑道入口前对准跑道，或选择降落练习'
  if(Math.abs(a.x)>Math.max(18,(a.region.threshold-a.s)*.12)||Math.abs(a.vx)>a.vs*.24)return '航向偏差过大，先对准跑道'
  if(a.air.ias<120||a.air.ias>195||Math.abs(deviation(a))>Math.max(11,a.h*.32))return '速度或下滑偏差过大，建议复飞'
  if(a.gearTarget!==1||a.flapTarget!==30)return '先放下起落架并选择襟翼 30°'
  const timeLeft=Math.max(0,(a.region.threshold-a.s+300)/a.vs)
  const offset=Math.abs(a.x+4*a.vx)
  if(offset>Math.max(7,6*Math.exp(.062*timeLeft))||Math.abs(a.vx)>.31*timeLeft+.2||
      a.gear<1&&timeLeft<(1-a.gear)*6+1||Math.abs(a.bank)>Math.max(3,.7*timeLeft)*rad)
    return '剩余距离不足以安全修正 · 请复飞'
  if(Math.abs(deviation(a))>Math.max(4,timeLeft*.9)||a.vh< -8)return '下滑偏差过大 · 建议复飞'
  const p=a.ap
  const priorRoll=annunciations(a).active[1]
  Object.assign(p,{priorRoll,mode:'APP',fd:true,loc:false,gs:false,flare:false,managed,thrust:'',integral:0})
  if(managed){
    Object.assign(p,{cmd:true,at:true,speed:p.vref,heading:wrap(Math.round(a.region.magnetic)),assisted:true})
    a.system.autobrake ||= 2
    a.system.spoilerArm=true
  }
  return ''
}
// Share airborne go-around limits with the cockpit buttons and hints.
export function goAroundWarning(a){
  if(a.touch)return '暂时离地 · 保持方向'
  if(!approaching(a)||a.missed)return '当前不在进近航段'
  const reason=unavailable(a)
  if(reason)return reason
  if(a.h<Math.max(6,-a.vh*2.6))return '高度不足以完成模拟复飞 · 请准备接地'
  return ''
}
export function goAround(a){
  if(a.grounded)return takeoff(a)
  const warning=goAroundWarning(a)
  if(warning)return warning
  a.missed=true
  if(a.route){
    a.route.joined=false
    a.route.course=a.region.bearing
    a.clearedField=false
  }
  Object.assign(a.ap,{mode:'GA',vertical:'GA',cmd:true,at:true,fd:true,managed:false,path:false,track:false,loc:false,gs:false,flare:false,thrust:'THR REF',
    speed:178,heading:wrap(Math.round(headingOf(a))),altitude:Math.max(2000,Math.ceil(a.h*feet/100)*100+1500),integral:0})
  a.throttle=1
  a.system.linked=true
  a.system.levers.fill(a.throttle)
  a.system.autobrake=0
  a.system.reverse=false
  a.system.flightBrake=0
  return ''
}

// The guidance computer sends control demands to the same actuators as the
// pilot. It never writes position, velocity, attitude or touchdown state.
export function guidance(a,input,dt){
  const p=a.ap, sys=a.system
  p.limitedSpeed=0
  if((p.cmd||p.at)&&unavailable(a))disconnect(a,true)
  if(p.cmd&&(input.turn||input.pull||input.rudder||input.trim))disconnect(a,true)
  if(input.power||input.throttle!=null||!sys.bus){
    if(p.managed||p.vertical==='GA'||p.vertical==='TO')disconnect(a,true)
    p.at=false
    p.thrust=''
  }
  if(p.vertical==='TO'&&p.at){
    if(a.air.ias>=80)p.thrust='HOLD'
    if(p.thrust==='THR REF')a.throttle=Math.min(1,a.throttle+dt*.38)
  }
  if(a.ground.rollout){
    // A takeover during a rebound must also prevent re-engagement on contact.
    const takeover=input.turn||input.rudder||input.tiller||input.leftBrake||input.rightBrake||input.power>0||input.throttle>.02
    const mode=rolloutMode(a)
    if(!mode||takeover)a.ground.rollout=false
    else if(mode==='active')return {...input,auto:true,rudder:clamp(-6*a.yaw-.03*a.x-.08*a.vx,-1,1)}
  }
  if(a.grounded)return input
  if(p.vertical==='TO'&&a.h>Math.min(457,selectedHeight(a)-Math.max(40,a.vh*8))){
    if(p.mode==='TO')p.mode='HDG'
    Object.assign(p,{vertical:'ALT',hold:selectedHeight(a),thrust:'',speed:225})
  }
  const app=p.mode==='APP', ga=p.vertical==='GA',to=p.vertical==='TO'
  if(app){
    const distance=Math.max(0,a.region.threshold-a.s)
    if(Math.abs(a.x)<Math.max(18,.026*distance)&&Math.abs(a.vx)<6)p.loc=true
    if(p.loc&&Math.abs(deviation(a))<Math.max(4,.009*distance)){p.gs=true;p.path=false}
    if(p.gs&&p.managed&&a.h<15.5)p.flare=true
    if(p.managed&&p.flare)p.thrust='IDLE'
  }
  const f=a.air, v=Math.max(45,f.airspeed), gs=Math.max(20,a.vs)
  const selected=selectedHeight(a)
  const error=(p.vertical==='ALT'?p.hold:selected)-a.h
  if(followingDirect(p)&&(!a.route||a.route.joined)){
    const r=a.region.threshold
    if(Math.hypot(a.x,p.directS-a.s)<220){
      if(p.directS<r)p.directS=r+300
      else {
        if(app)p.priorRoll='HDG'
        else p.mode='HDG'
        p.heading=wrap(Math.round(a.region.magnetic))
      }
    }
  }
  const turn=wrap(guidanceHeading(a)-headingOf(a)+180)-180
  const inbound=app&&(p.gs||p.managed)||p.path&&approaching(a)
  const course=app&&(p.loc||p.managed)
  let target=clamp(error*.135,-10,11)
  if(p.vertical==='VS'&&!p.gs){
    const climb=p.vs/(feet*60*Math.max(.5,baroSlope(a)))
    if(Math.abs(error)<Math.max(4,Math.abs(climb)*5)&&climb*error>=0){p.vertical='ALT';p.hold=selected}
    else target=climb
  }
  if(ga){
    if(f.ias>p.speed-10)p.thrust='SPD'
    target=Math.min(target,clamp(10+(f.ias-p.speed)*.26,4,14))
  }
  if(ga&&error<75){
    if(p.mode==='GA')p.mode='HDG'
    p.vertical='ALT';p.hold=selected;p.thrust=''
  }
  if(to)target=clamp(12+(f.ias-p.speed)*.45,2,25)
  if(inbound)target=clamp(-gs*Math.tan(3*rad)-deviation(a)*.23,-8,3)
  const flare=app&&p.gs&&p.managed&&p.flare
  if(flare)target=-clamp(.75+.104*a.h,.75,4)
  const {density}=airColumn(a)
  const jet=jetFor(a)
  const weight=a.mass*jet.g
  const q=Math.max(1200,f.q)*jet.area
  const cl=weight/(q*Math.max(.78,Math.cos(a.bank))*(1-.67*sys.spoiler))
  const alpha=(cl-.16-.023*a.flaps)/5.2
  // Unload before an excessive climb demand pushes through the lift limit.
  const criticalAngle=stallAngle(a.flaps)
  p.protect=p.cmd&&!inbound&&cl>.83*(.16+.023*a.flaps+5.2*criticalAngle)
  if(p.protect)target=Math.min(target,-3)
  const gamma=Math.asin(clamp(target/v,-.2,.2))
  const pitch=alpha+gamma+clamp((target-a.vh)*.004,-.041,.041)
  p.cmdPitch=clamp(Math.min(pitch,criticalAngle-2*rad+gamma)/rad,-10,ga?12:inbound?8:16)
  p.cmdBank=course?clamp(-.18*a.x-2.8*a.vx,-10,10):p.track?clamp(-2.8*a.vx,-10,10):clamp(turn*1.5,-25,25)
  // As the nose aligns, sideslip replaces the crab angle. Anticipate the
  // resulting side force before the slower roll response can catch up.
  if(app&&p.gs&&p.managed&&a.h<24){
    const u=clamp((24-a.h)/(24-15.5),0,1)
    const slip=Math.asin(clamp(-a.crosswind/v,-.2,.2))
    // During the crab, thrust still acts into wind. Introduce the drag
    // correction with measured sideslip as the aircraft straightens.
    const bank=Math.atan2(sideSlope*slip+f.cd*f.beta,Math.max(.6,f.cl))/rad
    const correction=clamp(bank-a.vx*2.8-.18*a.x,-4,4)
    p.cmdBank+=(correction-p.cmdBank)*u*u*(3-2*u)
  }
  // Cancel the passive yaw rate induced by sideslip and coordinated turn.
  const rudder=flare?clamp(-19*a.yaw-4*a.yawRate-passiveYaw(a)/rudderRate,-1,1):0
  if(p.at&&!to){
    let targetIAS=p.speed
    if(!ga&&!flare&&!p.protect){
      const ceiling=maximumIAS(a)
      // Permit a valid managed speed during acceleration through flap
      // retraction. Reserve recovery margin for an invalid selection or
      // a close approach to the limit, with room to clear the warning.
      const recover=p.speed>ceiling||sys.instruments.speedWarning||
        p.speed>=ceiling&&f.ias>=ceiling-4&&(a.flapTarget>=a.flaps||!sys.hyd)
      const upper=Math.floor(ceiling-(recover?4:0))
      const lower=Math.ceil(1.08*supportSpeed(a))
      targetIAS=clamp(p.speed,Math.min(lower,upper),upper)
      if(targetIAS!==p.speed)p.limitedSpeed=targetIAS
    }
    const speedError=(targetIAS-f.ias)/knots
    const drag=(polar(alpha,a.flaps,a.gear,f.mach,a.h+5,jet).cd+.105*sys.spoiler)*q
    const trim=(drag+weight*Math.sin(gamma))/(4*maxThrust(density,f.mach,jet))
    if(!flare&&!p.protect)p.integral=clamp(p.integral+speedError*dt*.0025,-.16,.16)
    let demand=clamp((trim-.02)/.98,0,1)**.625+speedError*.047+p.integral
    if(ga&&p.thrust==='THR REF'||p.protect)demand=1
    if(flare)demand=0
    a.throttle+=clamp(clamp(demand,0,1)-a.throttle,-dt*.42,dt*.42)
  }
  if(!p.cmd)return input
  return {...input,auto:true,rudder,turn:p.cmdBank/38,pull:clamp((p.cmdPitch-a.pitchTarget/rad)*.9,-1,1)}
}
