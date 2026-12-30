import {selectBrake,moveSpoiler} from './speed-brake.js'
import {radioHeight} from './radio-height.js'
import {advanceFan} from './fan.js'
import {coolBrakes,brakeEfficiency} from './brake-heat.js'
import {overheadState,apuReady,canStart} from './overhead.js'
import {electrical,checkStarter} from './electrical.js'
export {electrical}
import {panelState,stepPanel} from './panel.js'
import {groundActions,groundCommand,releasePilot,startSequence,beginEngineStart} from './journey.js'
export {leversIdle} from './runway.js'
import {endTaxiGuide,leversIdle} from './runway.js'
import {cabinSystems,cabinCommand,cabinCommands,cabinStep} from './cabin.js'
import { selectedHeight, clamp, feet, knots, jet, jetFor, hasReverser, controlMoments } from './aero.js'
import {rad,regions} from './regions.js'
import { unavailable, brakeTakeoff, armApproach, disconnect, goAround, wrap, headingOf } from './guidance.js'

export function systems(a){
  const fuel=(a.mass-jetFor(a).zeroFuel)/4
  const live=!a.cold
  return {overhead:overheadState(a),instruments:panelState(a),cabin:cabinSystems(live),battery:live,gen:true,bus:live,hydPump:true,hyd:+live,landing:live&&!!a.gear,beacon:live,nav:live,
    parking:!live,apu:false,apuSpeed:0,idle:Array(4).fill(+live),start:Array(4).fill(false),fanIdle:Array(4).fill(+live),
    fanAngle:Array(4).fill(0),windmill:Array(4).fill(0),
    rto:false,braking:false,aileron:0,elevator:0,rudder:0,
    lamps:1,feed:[true,true,true,true],tank:[fuel,fuel,fuel,fuel],fuel,
    flightBrake:0,spoiler:0,spoilerArm:true,reverse:false,reversePower:0,autobrake:0,
    yokeX:0,yokeY:0,brake:0,manualBrake:false,levers:[0,0,0,0],linked:true}
}
export const reverseCutoff=13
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
  if(a.ground.rewind)return '请先停止滑行回退'
  if(a.ground.strike&&a.system.parking&&value>0)return '已接触障碍物，请先回退或解除驻车'
  if(a.ground.tug)return '等待牵引车撤离'
  const s=a.system
  if(s.reverse||s.reversePower)return '请先关闭反推并等待收回'
  if(!fromTaxi&&value>.02)a.ground.rollout=false
  if(!fromTaxi){a.ground.guide=a.ground.exitArmed=false;releasePilot(a)}
  if(a.ap.managed||a.ap.vertical==='GA'||a.ap.vertical==='TO')disconnect(a,true)
  a.ap.at=false
  a.ap.thrust=''
  if(index==null||s.linked)s.levers.fill(clamp(value,0,1))
  else s.levers[index]=clamp(value,0,1)
  a.throttle=s.levers.reduce((t,n)=>t+n)/4
  return ''
}

const airbusNames={'EXEC':'INSERT','RTE':'F-PLN','THR REF':'TOGA','驾驶盘':'侧杆','自动油门':'自动推力','A/T':'A/THR','TO/GA':'TOGA','F/D':'FD','APP':'APPR','CMD':'AP 1','IAS':'SPD'}
export function cockpitText(a,text){
  if(a.model!=='a380'||typeof text!=='string')return text
  return text.replace(/THR REF|EXEC|RTE|驾驶盘|自动油门|A\/T(?!HR)|TO\/GA|F\/D|APP(?!R)|CMD|IAS/g,key=>airbusNames[key])
}
export function command(a,key,value){
  if(a.ended)return ''
  if(cabinCommands.includes(key))return cabinCommand(a,key,value)
  if(a.ground.rewind&&key!=='rewind')return '请先停止滑行回退'
  if(groundActions.includes(key)){
    const message=groundCommand(a,key,value)
    electrical(a)
    return message
  }
  if(a.ground.tug&&!['manual','disconnect','brightness','landing','nav','beacon'].includes(key))return '请等待牵引车撤离'
  if(key==='control')releasePilot(a)
  const before=[a.ap.cmd,a.ap.at,a.ap.mode,a.ap.managed]
  const message=dispatch(a,key,value)
  if(!message&&(a.system.parking||a.system.manualBrake))brakeTakeoff(a)
  // A rejected switch movement cannot silently disconnect a flying aircraft.
  const changed=[a.ap.cmd,a.ap.at,a.ap.mode,a.ap.managed].some((v,i)=>v!==before[i])
  if(!message||changed){
    if(['brake','idle','manual','disconnect','parking','autobrake'].includes(key)){
      endTaxiGuide(a)
      a.ground.exitArmed=false
    }
    if(!['brightness','landing','nav','beacon','control'].includes(key)){
      const mode=['cmd','at','app','assist','ga','hdg','alt','vs','direct'].includes(key)
      releasePilot(a,!mode)
    }
  }
  return cockpitText(a,message)
}
function dispatch(a,key,value){
  const s=a.system,p=a.ap
  if(['cmd','at','app','assist','fd','hdg','alt','vs','direct','ga'].includes(key)&&!s.bus)return '航电电源已断开'
  if(['cmd','app','assist','direct'].includes(key)&&a.grounded)return '请在升空后接通'
  if((key==='cmd'&&!p.cmd||key==='at'&&!p.at)&&unavailable(a))return unavailable(a)
  if(a.grounded&&p.mode==='TO'&&['hdg','alt','vs'].includes(key))return '起飞滑跑中，请升空后再切换引导模式'
  switch(key){
    case 'control':
      // Both manual control laws require CMD to release the flight controls.
      if(p.cmd)disconnect(a,true)
      a.direct=!a.direct
      a.pitchTarget=a.pitch
      if(a.direct)a.trim=a.grounded?Math.PI/30:a.air.alpha
      if(value==='touch')return a.direct?'手动配平 ± · 反向压杆回正':'姿态辅助 · 松杆保持俯仰并回平'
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
        if(!s.bus||!apuReady(s))return '先启动 APU，等待供气就绪'
        if(!canStart(s,i))return s.overhead.apuBleed?'请接通引气交输阀，为右侧供气':'请打开顶板 APU 引气'
        if(!s.feed[i]||!s.tank[i])return '请检查发动机供油'
        if(s.start.includes(true))return '等待上一台发动机启动完成'
        beginEngineStart(a)
        s.start[i]=true
      }else{
        // A manual stop must not be undone by the next automatic start step.
        a.ground.sequence=false
        s.start[i]=false
        s.idle[i]=0
      }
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
      if(a.grounded||radioHeight(a)<=3)return '近地锁定，无法收放起落架'
      a.gearTarget=1-a.gearTarget
      if(!a.gearTarget&&p.mode==='APP')disconnect(a,true)
      break
    case 'flaps':
      a.flapTarget=detents.includes(value)?value:detents[(detents.indexOf(a.flapTarget)+3)%4]
      if(a.flapTarget!==30&&p.mode==='APP')disconnect(a,true)
      break
    case 'reverse':
      if(!s.reverse&&(!a.grounded||!(a.touch||a.ground.rejected)))return '接地或中断起飞滑跑时可用反推'
      if(!s.reverse&&a.vs<reverseCutoff)return '低速阶段反推已锁定 · 使用轮刹减速'
      if(!s.reverse&&!leversIdle(s))return '收回全部油门再开反推'
      if(!s.reverse&&s.hyd<.4)return '液压不足，无法展开反推'
      s.reverse=!s.reverse
      a.throttle=0
      s.levers.fill(0)
      break
    case 'brake':
      if(!a.grounded)return '主轮接地后可刹车'
      s.manualBrake=!s.manualBrake
      s.autobrake=0
      if(a.ground.rejected||a.ground.peak>=80)s.rto=false
      break
    case 'autobrake':s.rto=false;s.autobrake=(s.autobrake+1)%4;s.manualBrake=false;break
    case 'speedBrake':return selectBrake(a,value)
    case 'spoilers':if(s.flightBrake)return selectBrake(a,0)
      s.spoilerArm=!s.spoilerArm;break
    case 'linked':
      s.linked=!s.linked
      if(s.linked)s.levers.fill(a.throttle)
      else {
        endTaxiGuide(a)
        if(p.at)return dispatch(a,'at')
      }
      break
    case 'brightness':s.lamps=clamp(value,.18,1.4);break
    case 'feed':s.feed[value]=!s.feed[value];break
    case 'battery':case 'gen':case 'hydPump':case 'landing':case 'nav':case 'beacon':s[key]=!s[key];break
    case 'cmd':
      if(p.cmd)disconnect(a,true)
      else {
        if(a.h<15.24)return '离地高度不足，暂时不能接通 CMD'
        if(!p.fd){
          // Capture the current flight path without reviving hidden DIR or VS commands.
          if(p.mode==='DIR')p.mode='HDG'
          if(p.vertical==='VS')p.vertical='ALT'
          p.hold=a.h;p.track=false;p.path=false;p.heading=headingOf(a)
        }
        p.cmd=p.fd=true
      }
      break
    case 'hdg':case 'alt':case 'vs':case 'direct':
      // Lateral selection alone must not level the aircraft during departure or go-around.
      if((p.vertical==='TO'||p.vertical==='GA')&&(key==='alt'||key==='vs')){
        if(p.mode==='TO'||p.mode==='GA')p.mode='HDG'
        p.thrust=''
      }else if(p.mode==='APP'){
        p.mode='HDG';p.vertical='ALT';p.hold=a.h;p.managed=p.loc=p.gs=p.flare=false;p.thrust=''
      }
      if(key==='direct'){
        p.track=false
        p.mode='DIR'
        const r=a.region.threshold
        p.directS=a.route&&(!a.route.joined||a.s<r)?regions.tokyo.threshold+300:
          a.s>=r-3300&&a.s<r+100&&Math.abs(a.x)<320?r+300:r-3000
      }
      if(key==='hdg'){p.mode='HDG';p.track=false}
      if(key==='alt'||key==='vs'){
        p.path=false
        p.vertical=key.toUpperCase()
        p.hold=selectedHeight(a)
      }
      p.fd=true
      break
    case 'fd':
      p.fd=!p.fd
      if(!p.fd&&!p.cmd&&p.mode==='APP')disconnect(a,true)
      break
    case 'at':
      if(p.managed||p.vertical==='GA'||p.vertical==='TO')disconnect(a,true)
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
      endTaxiGuide(a)
      a.ground.rollout=a.ground.exitArmed=false
      disconnect(a,true)
      break
    default:return ''
  }
  electrical(a)
  return ''
}

// The coupled roll law in flight.js requests bank, not wheel displacement.
// Solve the existing aerodynamic model for the equivalent servo deflection.
// This leaves the integrated roll moment and the pilot's controls unchanged.
function rollServo(a,turn){
  const jet=jetFor(a)
  const gain=.26+.74*a.system.hyd
  const error=turn*38*rad*gain-a.bank
  const moment=1.05e8*error*clamp(a.air.q/3600,0,1)*gain-2.1e8*a.rollRate
  const capacity=.065*a.air.q*jet.area*jet.span
  if(capacity<1)return 0
  return clamp(a.system.aileron+(moment-controlMoments(a).roll)/capacity,-1,1)
}

export function actuators(a,input,dt){
  stepPanel(a,dt)
  const s=a.system
  s.hyd=clamp(s.hyd+dt*(s.hydPump&&s.bus?.52:-.2),0,1)
  const speed=Math.hypot(a.vs,a.vx)
  s.apuSpeed=clamp(s.apuSpeed+dt*(s.apu&&s.bus?.1:-.22),0,1)
  if(a.ground.sequence){
    if(!s.bus||!s.apu||!s.overhead.apuBleed||!s.overhead.crossfeed||!s.parking||a.throttle>.005||s.feed.includes(false)||s.tank.some(t=>t<=0))a.ground.sequence=false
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
  if(!a.grounded||a.vs<reverseCutoff||input.power>0||s.hyd<.25)s.reverse=false
  // Cancelling mid-travel holds the current sleeve position during spool-down.
  // A short stroke needs extra spool-down time before restoring forward flow.
  const stowLimit=s.reversePower<.5?.05:.075
  const windingDown=s.reversePower>0&&a.spool.some((n,i)=>hasReverser(a,i)&&n>stowLimit)
  const sleeveRate=s.reverse?.8:windingDown?0:-1.1
  s.reversePower=clamp(s.reversePower+dt*sleeveRate,0,1)
  const stopped=s.parking&&a.ground.strike
  if(s.reverse||s.reversePower||stopped)a.throttle=0
  else a.throttle=clamp(a.throttle+(input.power||0)*dt*.38,0,1)
  if(s.linked||s.reversePower||stopped)s.levers.fill(a.throttle)
  else if(input.power){
    for(let i=0;i<4;i++)s.levers[i]=clamp(s.levers[i]+input.power*dt*.38,0,1)
    a.throttle=s.levers.reduce((sum,n)=>sum+n,0)/4
  }
  const g=a.ground
  const idle=leversIdle(s)
  const onRunway=!g.taxi&&!g.afterLanding&&Math.abs(a.x)<=a.region.width/2&&a.s>=0&&a.s<=a.region.length
  if(a.grounded&&!a.touch&&!onRunway)g.peak=0
  if(a.grounded&&!a.touch&&onRunway){
    // Once the roll is established, speed can still increase during spool-down.
    if(!g.rejected&&(a.throttle>.68||g.peak>22))g.peak=Math.max(g.peak,speed*knots)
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
    if(a.touch||g.peak>=80)s.rto=false
  }
  if(roll&&s.levers.some(t=>t>.08)){s.autobrake=0;s.rto=false}
  const dump=roll&&idle&&(s.spoilerArm||s.reverse||g.rejected&&s.rto)&&speed>4
  moveSpoiler(a,dump,dt)
  const auto=roll&&idle&&s.bus?(g.rejected?(s.rto?1:0):[0,.45,.71,1][s.autobrake]):0
  s.braking=!!auto
  const brake=a.grounded&&(input.brake||s.manualBrake)?1:auto
  s.brake=s.parking?1:brake*(.18+.82*s.hyd)
  coolBrakes(a,speed,dt)
  for(let i=0;i<2;i++){
    const demand=Math.max(s.brake,a.grounded&&(i?input.rightBrake:input.leftBrake)?s.hyd:0)
    g.brake[i]=s.parking?1:demand*brakeEfficiency(g.coreTemps[i])
  }
  a.brake=g.brake[0]+g.brake[1]>0
  a.gear+=clamp(a.gearTarget-a.gear,-dt/6,dt/6)*s.hyd
  a.flaps+=clamp(a.flapTarget-a.flaps,-dt*3,dt*3)*s.hyd
  const flowScale=jetFor(a).thrust/jet.thrust
  a.spool.forEach((n,i)=>{
    if(s.start[i])checkStarter(a,i)
    if(s.start[i]){
      s.idle[i]=Math.min(1,s.idle[i]+dt*.16)
      if(s.idle[i]===1)s.start[i]=false
    }
    const on=s.idle[i]===1&&s.feed[i]&&s.tank[i]>0
    const targetIdle=s.feed[i]&&s.tank[i]?s.idle[i]:0
    s.fanIdle[i]+=clamp(targetIdle-s.fanIdle[i],-dt*.19,dt*.4)
    // A pump can restore fuel during spool-down. A stopped engine needs a starter.
    if((!s.feed[i]||!s.tank[i])&&s.fanIdle[i]===0)s.idle[i]=0
    const power=on?(s.reverse&&hasReverser(a,i)&&s.reversePower>=.98?clamp((speed-reverseCutoff)*.04,.08,.75):s.levers[i]):0
    a.spool[i]=clamp(n+(power-n)*dt/(power>n?1.95:1.35),0,1)
    advanceFan(a,i,dt)
    const used=on?Math.min(s.tank[i],dt*(.17+1.92*n**1.6)*flowScale):0
    s.tank[i]-=used
    a.mass-=used
    if(used&&s.tank[i]===0)electrical(a)
  })
  const active=!a.direct&&a.h<600&&!!a.descent&&!a.missed&&!a.grounded&&!input.auto
  const turn=(input.turn||0)*(active?.24:1)
  const pull=(input.pull||0)*(active?.58:1)
  const coupled=a.ap.cmd&&input.auto&&!a.grounded
  const wheel=coupled?rollServo(a,turn):(input.turn||0)
  s.yokeX+=clamp(wheel-s.yokeX,-dt*4,dt*4)
  s.yokeY+=clamp((input.pull||0)-s.yokeY,-dt*4,dt*4)
  const follow=(v,goal)=>v+clamp(goal-v,-dt*3.6,dt*3.6)*s.hyd
  s.aileron=follow(s.aileron,coupled?wheel:a.direct&&!a.ap.cmd?turn:clamp(turn-a.rollRate*.9,-1,1))
  s.elevator=follow(s.elevator,a.direct&&!a.ap.cmd?pull:clamp(pull+(a.pitchTarget-a.pitch)*4,-1,1))
  s.rudder=follow(s.rudder,clamp((input.rudder||0)+a.air.beta*1.25,-1,1))
  cabinStep(a,dt)
  return {turn,pull}
}
