import {groundActions,groundCommand,releasePilot,startSequence} from './journey.js'
import {cabinSystems,cabinCommand,cabinCommands,cabinStep} from './cabin.js'
import { clamp, feet, knots } from './aero.js'
import { unavailable, armApproach, disconnect, goAround, wrap } from './guidance.js'

export function systems(a){
  const fuel=(a.mass-221000)/4
  const live=!a.cold
  return {cabin:cabinSystems(live),battery:live,gen:true,bus:live,hydPump:true,hyd:+live,landing:live&&!!a.gear,beacon:live,nav:live,
    parking:!live,apu:false,apuSpeed:0,idle:Array(4).fill(+live),start:Array(4).fill(false),fanIdle:Array(4).fill(+live),
    rto:false,braking:false,aileron:0,elevator:0,rudder:0,
    lamps:1,feed:[true,true,true,true],tank:[fuel,fuel,fuel,fuel],fuel,
    spoiler:0,spoilerArm:true,reverse:false,reversePower:0,autobrake:0,
    yokeX:0,yokeY:0,brake:0,manualBrake:false,levers:[0,0,0,0],linked:true}
}
export const detents=[0,10,20,30]
export const ranges={speed:[110,360,1],heading:[0,359,1],altitude:[0,43000,100],vs:[-3500,3500,100],vref:[135,165,1]}

export function setTarget(a,key,value){
  if(!Number.isFinite(value)||!Object.hasOwn(ranges,key))return
  releasePilot(a,false)
  const [low,high,tick]=ranges[key]
  a.ap[key]=key==='heading'?wrap(Math.round(value)):clamp(Math.round(value/tick)*tick,low,high)
  if(key==='vref'&&a.ap.mode==='APP')a.ap.speed=a.ap.vref
}
export function setThrottle(a,value,index,fromTaxi=false){
  if(a.ground.tug)return '等待牵引车撤离'
  const s=a.system
  if(s.reverse||s.reversePower)return '请先关闭反推并等待收回'
  if(!fromTaxi){a.ground.guide=a.ground.exitArmed=false;releasePilot(a)}
  if(a.ap.managed||a.ap.mode==='GA'||a.ap.mode==='TO')disconnect(a,true)
  a.ap.at=false
  a.ap.thrust=''
  if(index==null||s.linked)s.levers.fill(clamp(value,0,1))
  else s.levers[index]=clamp(value,0,1)
  a.throttle=s.levers.reduce((t,n)=>t+n)/4
  return ''
}

export function command(a,key,value){
  if(a.ended)return ''
  if(cabinCommands.includes(key))return cabinCommand(a,key,value)
  if(groundActions.includes(key)){
    const message=groundCommand(a,key)
    electrical(a)
    return message
  }
  if(a.ground.tug&&!['manual','disconnect','brightness','landing','nav','beacon'].includes(key))return '请等待牵引车撤离'
  if(key==='control')releasePilot(a)
  const before=[a.ap.cmd,a.ap.at,a.ap.mode,a.ap.managed]
  const message=dispatch(a,key,value)
  // A rejected switch movement cannot silently disconnect a flying aircraft.
  const changed=[a.ap.cmd,a.ap.at,a.ap.mode,a.ap.managed].some((v,i)=>v!==before[i])
  if(!message||changed){
    if(['brake','idle','manual','disconnect','parking','autobrake'].includes(key)){
      a.ground.guide=a.ground.exitArmed=false
    }
    if(!['brightness','landing','nav','beacon','control'].includes(key)){
      const mode=['cmd','at','app','assist','ga','hdg','alt','vs','direct'].includes(key)
      releasePilot(a,!mode)
    }
  }
  return message
}
function dispatch(a,key,value){
  const s=a.system,p=a.ap
  if(['cmd','at','app','assist','fd','hdg','alt','vs','direct','ga'].includes(key)&&!s.bus)return '航电电源已断开'
  if(['cmd','app','assist','direct'].includes(key)&&a.grounded)return '请在升空后接通'
  if((key==='cmd'&&!p.cmd||key==='at'&&!p.at)&&unavailable(a))return unavailable(a)
  switch(key){
    case 'control':
      a.direct=!a.direct
      a.pitchTarget=a.pitch
      if(a.direct)a.trim=a.grounded?Math.PI/30:a.air.alpha
      return a.direct?'手动配平 · [ 和 ] 调整，左右压杆后需反向回正':'姿态辅助 · 松杆保持目标俯仰，自动平翼'
    case 'lineup':
      if(!a.grounded||Math.abs(a.x)>12||Math.cos(a.yaw)<.985||Math.hypot(a.vs,a.vx)>2)return '在跑道中线停稳后再选择起飞'
      if(a.region.length-a.s<1100)return '剩余跑道不足'
      a.ground.afterLanding=a.ground.taxi=false
      break
    case 'startup':
      if(!a.grounded||!s.parking||a.throttle>.005)return '先停稳、收油并设置驻车制动'
      if(a.ground.sequence){a.ground.sequence=false;return '取消自动启动顺序'}
      startSequence(a)
      break
    case 'parking':
      if(!a.grounded||!s.parking&&Math.hypot(a.vs,a.vx)>.5)return '停稳后才能设置驻车制动'
      if(s.parking&&s.start.some(Boolean))return '发动机启动中，保持驻车'
      s.parking=!s.parking
      if(s.parking)s.manualBrake=false
      break
    case 'apu':
      if(!s.bus&&!s.apu)return '先接通蓄电池'
      s.apu=!s.apu
      break
    case 'engine': {
      const i=value
      if(!Number.isInteger(i)||i<0||i>3)return '发动机编号无效'
      if(!a.grounded||!s.parking||a.throttle>.005)return '停稳、收油并设置驻车制动'
      if(!s.start[i]&&s.idle[i]<1){
        if(!s.bus||s.apuSpeed<1)return '先启动 APU，等待供气就绪'
        if(!s.feed[i]||!s.tank[i])return '请检查发动机供油'
        if(s.start.includes(true))return '等待上一台发动机启动完成'
        s.start[i]=true
      }else{s.start[i]=false;s.idle[i]=0}
      break
    }
    case 'rto':
      if(!a.grounded||a.touch||a.ground.rejected)return 'RTO 仅用于起飞前'
      s.rto=!s.rto
      s.autobrake=0
      break
    case 'idle':
      if(s.reverse)return '反推已在工作'
      setThrottle(a,0)
      break
    case 'gear':
      if(a.grounded||a.h<=3)return '近地锁定，无法收放起落架'
      a.gearTarget=1-a.gearTarget
      if(!a.gearTarget&&p.mode==='APP')disconnect(a,true)
      break
    case 'flaps':
      a.flapTarget=detents.includes(value)?value:detents[(detents.indexOf(a.flapTarget)+3)%4]
      if(a.flapTarget!==30&&p.mode==='APP')disconnect(a,true)
      break
    case 'reverse':
      if(!s.reverse&&(!a.grounded||!(a.touch||a.ground.rejected)||a.vs<4))return '接地或中断起飞滑跑时可用反推'
      if(!s.reverse&&s.levers.some(t=>t>.02))return '收回全部油门再开反推'
      if(!s.reverse&&s.hyd<.4)return '液压不足，无法展开反推'
      s.reverse=!s.reverse
      a.throttle=0
      s.levers.fill(0)
      break
    case 'brake':
      if(!a.grounded)return '主轮接地后可刹车'
      s.manualBrake=!s.manualBrake
      s.autobrake=0
      if(a.ground.rejected)s.rto=false
      break
    case 'autobrake':s.rto=false;s.autobrake=(s.autobrake+1)%4;s.manualBrake=false;break
    case 'spoilers':s.spoilerArm=!s.spoilerArm;break
    case 'linked':s.linked=!s.linked;if(s.linked)s.levers.fill(a.throttle);break
    case 'brightness':s.lamps=clamp(value,.18,1.4);break
    case 'feed':s.feed[value]=!s.feed[value];break
    case 'battery':case 'gen':case 'hydPump':case 'landing':case 'nav':case 'beacon':s[key]=!s[key];break
    case 'cmd':
      if(p.cmd)disconnect(a,true)
      else {
        if(a.h<15.24)return '离地高度不足，暂时不能接通 CMD'
        if(!p.fd){p.hold=a.h;p.track=false;p.path=false;p.heading=wrap(a.region.magnetic+a.yaw*180/Math.PI)}
        p.cmd=p.fd=true
      }
      break
    case 'hdg':case 'alt':case 'vs':case 'direct':
      if(p.mode==='APP'||p.mode==='GA'||p.mode==='TO'){
        p.mode='HDG';p.vertical='ALT';p.hold=a.h;p.managed=p.loc=p.gs=p.flare=false;p.thrust=''
      }
      if(key==='direct'){
        p.track=false
        p.mode='DIR'
        const r=a.region.threshold
        p.directS=a.s>=r-3300&&a.s<r+100&&Math.abs(a.x)<320?r+300:r-3000
      }
      if(key==='hdg'){p.mode='HDG';p.track=false}
      if(key==='alt'||key==='vs'){
        p.path=false
        p.vertical=key.toUpperCase()
        p.hold=p.altitude/feet-a.region.elevation
      }
      p.fd=true
      break
    case 'fd':
      p.fd=!p.fd
      if(!p.fd&&!p.cmd&&p.mode==='APP')disconnect(a,true)
      break
    case 'at':
      if(p.managed||p.mode==='GA'||p.mode==='TO')disconnect(a,true)
      else {p.at=!p.at;p.integral=0;p.thrust=a.grounded&&p.at?'ARM':''}
      break
    case 'app':
      if(p.mode==='APP'){disconnect(a,true);return '已接管 · 手动飞行'}
      return armApproach(a,false)||'LOC 和 G/S 已预位 · 检查 CMD 和 A/T 状态'
    case 'assist':
      if(p.managed){disconnect(a,true);return '已接管 · 手动飞行'}
      return armApproach(a,true)||'辅助着陆已接通 · 操纵驾驶盘即可接管'
    case 'ga':return goAround(a)||'复飞 · 已接通爬升引导'
    case 'disconnect':
    case 'manual':
      a.ground.guide=a.ground.rollout=a.ground.exitArmed=false
      disconnect(a,true)
      break
    default:return ''
  }
  electrical(a)
  return ''
}

export function electrical(a){
  const s=a.system
  s.bus=s.battery||s.apuSpeed===1||(s.gen&&s.feed.some((on,i)=>on&&s.tank[i]>0&&s.idle[i]===1))
  if((a.ap.cmd||a.ap.at)&&unavailable(a))disconnect(a,true)
  cabinStep(a,0)
}
export function actuators(a,input,dt){
  const s=a.system
  s.hyd=clamp(s.hyd+dt*(s.hydPump&&s.bus?.52:-.2),0,1)
  const speed=Math.hypot(a.vs,a.vx)
  s.apuSpeed=clamp(s.apuSpeed+dt*(s.apu&&s.bus?.1:-.22),0,1)
  if(a.ground.sequence){
    if(!s.bus||!s.apu||!s.parking||a.throttle>.005||s.feed.includes(false)||s.tank.some(t=>t<=0))a.ground.sequence=false
    else if(s.apuSpeed===1&&!s.start.includes(true)){
      const next=[3,2,1,0].find(i=>s.idle[i]<1)
      if(next!=null)s.start[next]=true
      else{a.ground.sequence=false;s.apu=false;s.landing=true
        if(!a.ground.afterLanding){a.flapTarget=20;s.rto=true}}
    }
  }
  if(input.throttle!=null)setThrottle(a,input.throttle,undefined,input.auto&&input.taxiBrake!==undefined)
  if(a.ap.at)s.linked=true
  if(!a.grounded)s.parking=false
  // A reverser cannot take forward power until spool-down and stow finish.
  if(!a.grounded||speed<13||input.power>0||s.hyd<.25)s.reverse=false
  const deployed=s.reverse||s.reversePower>.01&&a.spool.some(n=>n>.075)
  s.reversePower=clamp(s.reversePower+dt*(deployed?.8:-1.1),0,1)
  if(s.reverse||s.reversePower)a.throttle=0
  else a.throttle=clamp(a.throttle+(input.power||0)*dt*.38,0,1)
  if(s.linked||s.reversePower)s.levers.fill(a.throttle)
  else if(input.power){
    for(let i=0;i<4;i++)s.levers[i]=clamp(s.levers[i]+input.power*dt*.38,0,1)
    a.throttle=s.levers.reduce((sum,n)=>sum+n,0)/4
  }
  const g=a.ground
  const idle=s.levers.every(t=>t<=.02)
  if(a.grounded&&!a.touch){
    if(a.throttle>.68)g.peak=Math.max(g.peak,speed*knots)
    if(g.peak>22&&idle&&!g.rejected){
      if(g.peak<80)s.rto=false
      g.rejected=true
      disconnect(a,true)
    }
    if(g.rejected&&a.throttle>.08){g.rejected=false;g.peak=0;s.rto=false}
  }
  if(!a.grounded&&!a.touch){s.rto=false;g.peak=0}
  const roll=a.grounded&&(!!a.touch||g.rejected)
  if((input.brake||input.leftBrake||input.rightBrake)&&a.grounded&&!input.taxiBrake){
    s.manualBrake=false
    s.autobrake=0
    if(a.touch||g.peak>80)s.rto=false
  }
  if(roll&&a.throttle>.08){s.autobrake=0;s.rto=false}
  const dump=roll&&idle&&(s.spoilerArm||s.reverse||g.rejected&&s.rto)&&speed>4
  s.spoiler+=clamp((dump?1:0)-s.spoiler,-dt*1.8,dt*1.8)*s.hyd
  const auto=roll&&idle&&s.bus?(g.rejected?(s.rto?1:0):[0,.45,.71,1][s.autobrake]):0
  s.braking=!!auto
  const brake=a.grounded&&(input.brake||s.manualBrake)?1:auto
  s.brake=s.parking?1:brake*(.18+.82*s.hyd)
  for(let i=0;i<2;i++){
    const temp=g.temps[i]
    g.temps[i]=temp-(temp-24)*dt*(a.gear>.5?.0016+.000011*speed:.00051)
    const demand=Math.max(s.brake,a.grounded&&(i?input.rightBrake:input.leftBrake)?s.hyd:0)
    g.brake[i]=s.parking?1:demand*clamp(1-(temp-480)/620,.42,1)
  }
  a.brake=g.brake[0]+g.brake[1]>0
  a.gear+=clamp(a.gearTarget-a.gear,-dt/6,dt/6)*s.hyd
  a.flaps+=clamp(a.flapTarget-a.flaps,-dt*3,dt*3)*s.hyd
  a.spool.forEach((n,i)=>{
    if(s.start[i]){
      if(s.apuSpeed<1||!s.bus||!s.feed[i]||!s.tank[i]){s.start[i]=false;s.idle[i]=0}
      else{
        s.idle[i]=Math.min(1,s.idle[i]+dt*.16)
        if(s.idle[i]===1)s.start[i]=false
      }
    }
    const on=s.idle[i]===1&&s.feed[i]&&s.tank[i]>0
    const targetIdle=s.feed[i]&&s.tank[i]&&input.cut!==i?s.idle[i]:0
    s.fanIdle[i]+=clamp(targetIdle-s.fanIdle[i],-dt*.19,dt*.4)
    const power=on&&input.cut!==i?(s.reverse&&s.reversePower>=.98?clamp((speed-13)*.04,.08,.75):s.levers[i]):0
    a.spool[i]=clamp(n+(power-n)*dt/(power>n?1.95:1.35),0,1)
    const used=on?Math.min(s.tank[i],dt*(.17+1.92*n**1.6)):0
    s.tank[i]-=used
    a.mass-=used
  })
  const active=!a.direct&&a.h<600&&!!a.descent&&!a.missed&&!a.grounded&&!input.auto
  const turn=(input.turn||0)*(active?.24:1)
  const pull=(input.pull||0)*(active?.58:1)
  s.yokeX+=clamp((input.turn||0)-s.yokeX,-dt*4,dt*4)
  s.yokeY+=clamp((input.pull||0)-s.yokeY,-dt*4,dt*4)
  const follow=(v,goal)=>v+clamp(goal-v,-dt*3.6,dt*3.6)*s.hyd
  s.aileron=follow(s.aileron,a.direct&&!a.ap.cmd?turn:clamp(turn-a.rollRate*.9,-1,1))
  s.elevator=follow(s.elevator,a.direct&&!a.ap.cmd?pull:clamp(pull+(a.pitchTarget-a.pitch)*4,-1,1))
  s.rudder=follow(s.rudder,clamp((input.rudder||0)+a.air.beta*1.25,-1,1))
  cabinStep(a,dt)
  return {turn,pull}
}
