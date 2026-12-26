import { clamp, feet, knots, jet, atmosphere, maxThrust, polar } from './aero.js'
import { rad } from './regions.js'

export const wrap=value=>(value%360+360)%360
export const headingOf=a=>wrap(a.region.magnetic+a.yaw/rad)
export const approachHeight=a=>Math.max(0,(a.region.threshold-a.s)*Math.tan(3*rad)+15.5)
export const deviation=a=>a.h-approachHeight(a)
export const approaching=a=>!a.touch&&!a.grounded&&!a.missed&&a.vs>25&&a.s<a.region.threshold+1200&&
  a.s>a.region.threshold-14000&&Math.abs(a.x)<2300&&a.h<1200
export function autopilot(a){
  return {cmd:false,at:false,fd:!!a.descent,mode:'HDG',vertical:'ALT',
    heading:wrap(Math.round(headingOf(a))),altitude:a.descent?2000:Math.max(1000,Math.round((a.h+a.region.elevation)*feet/100)*100),
    speed:a.descent?150:a.h?Math.round(a.air.ias):180,vs:0,vref:150,
    cmdPitch:0,cmdBank:0,integral:0,assisted:false}
}
export function disconnect(a,all=false){
  const p=a.ap
  p.cmd=false
  if(all||p.mode==='APP'||p.mode==='GA')p.at=false
  p.mode='HDG'
  p.vertical='ALT'
  p.integral=0
  a.pitchTarget=a.pitch
}
export function unavailable(a){
  const s=a.system
  if(!s.bus)return '航电断电 · 请检查电源'
  if(s.hyd<.35||!s.hydPump)return '液压不足 · 请先检查液压泵'
  if(s.feed.some((on,i)=>!on||s.tank[i]<=0))return '供油中断 · 请检查四台油泵'
  return ''
}
export function armApproach(a){
  const reason=unavailable(a)
  if(reason)return reason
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
  Object.assign(a.ap,{mode:'APP',vertical:'G/S',cmd:true,at:true,fd:true,speed:a.ap.vref,heading:wrap(Math.round(a.region.magnetic)),integral:0,assisted:true})
  a.system.autobrake ||= 2
  a.system.spoilerArm=true
  return ''
}
export function goAround(a){
  if(a.grounded||a.touch)return '接地后请刹车，重新练习可点重来'
  const reason=unavailable(a)
  if(reason)return reason
  if(a.h<Math.max(6,-a.vh*2.6))return '高度不足以完成模拟复飞 · 请准备接地'
  a.missed=true
  Object.assign(a.ap,{mode:'GA',vertical:'GA',cmd:true,at:true,fd:true,
    speed:178,heading:wrap(Math.round(headingOf(a))),altitude:Math.max(2000,Math.ceil(a.h*feet/100)*100+1500),integral:0})
  a.throttle=1
  a.system.autobrake=0
  a.system.reverse=false
  a.system.spoiler=0
  return ''
}

// The guidance computer sends control demands to the same actuators as the
// pilot. It never writes position, velocity, attitude or touchdown state.
export function guidance(a,input,dt){
  const p=a.ap, sys=a.system
  if((p.cmd||p.at)&&unavailable(a))disconnect(a,true)
  if(p.cmd&&(input.turn||input.pull||input.rudder))disconnect(a,true)
  if(input.power||input.throttle!=null||!sys.bus){
    if(p.mode==='APP'||p.mode==='GA')disconnect(a,true)
    p.at=false
  }
  if(a.grounded)return input
  const app=p.mode==='APP', ga=p.mode==='GA'
  const f=a.air, v=Math.max(45,f.airspeed), gs=Math.max(20,a.vs)
  const error=(p.altitude/feet-a.region.elevation-a.h)
  if(p.mode==='DIR'){
    const r=a.region.threshold
    if(Math.hypot(a.x,p.directS-a.s)<220){
      if(p.directS<r)p.directS=r+300
      else {p.mode='HDG';p.heading=wrap(Math.round(a.region.magnetic))}
    }
    if(p.mode==='DIR')p.heading=wrap(Math.round(a.region.magnetic+Math.atan2(-a.x,p.directS-a.s)/rad))
  }
  const turn=wrap(p.heading-headingOf(a)+180)-180
  const inbound=app||(!p.cmd&&p.fd&&approaching(a))
  let target=clamp(error*.135,-10,11)
  if(p.vertical==='VS'){
    const climb=p.vs/(feet*60)
    if(Math.abs(error)<Math.max(4,Math.abs(climb)*5)&&climb*error>=0)p.vertical='ALT'
    else target=climb
  }
  if(ga&&error<75){p.mode='HDG';p.vertical='ALT'}
  if(inbound)target=clamp(-gs*Math.tan(3*rad)-deviation(a)*.23,-8,3)
  const flare=inbound&&a.h<15.5
  if(flare)target=-clamp(.75+.104*a.h,.75,4)
  const {density}=atmosphere(a.h+a.region.elevation)
  const weight=a.mass*jet.g
  const q=Math.max(1200,f.q)*jet.area
  const cl=weight/(q*Math.max(.78,Math.cos(a.bank)))
  const alpha=(cl-.16-.023*a.flaps)/5.2
  const gamma=Math.asin(clamp(target/v,-.2,.2))
  const pitch=alpha+gamma+clamp((target-a.vh)*.004,-.041,.041)
  p.cmdPitch=clamp(pitch/rad,-7,ga?12:inbound?8:16)
  p.cmdBank=inbound?clamp(-.18*a.x-2.8*a.vx,-10,10):clamp(turn*1.5,-25,25)
  if(flare)p.cmdBank=clamp(-a.vx*1.8,-3,3)
  if(p.at){
    const speedError=(p.speed-f.ias)/knots
    const drag=polar(alpha,a.flaps,a.gear,f.mach).cd*q
    const trim=(drag+weight*Math.sin(gamma))/(4*maxThrust(density,f.mach))
    p.integral=clamp(p.integral+speedError*dt*.0025,-.16,.16)
    let demand=clamp((trim-.02)/.98,0,1)**.625+speedError*.047+p.integral
    if(ga&&a.h<90)demand=1
    if(flare)demand=0
    a.throttle+=clamp(clamp(demand,0,1)-a.throttle,-dt*.42,dt*.42)
  }
  if(!p.cmd)return input
  return {...input,auto:true,turn:p.cmdBank/38,pull:clamp((p.cmdPitch-a.pitchTarget/rad)*.9,-1,1)}
}
