import {clamp,feet} from './aero.js'
import {disconnect,wrap,approaching,armApproach,takeoff,brakeTakeoff,unavailable} from './guidance.js'
import {rad} from './regions.js'
import {atStand,beginTaxi,endTaxiGuide,pilotOverride,takeoffSpeeds,leversIdle} from './runway.js'
import {sideOf,exitIndex,manualExit,canChangeStand,stands,nosePosition,routePoint,taxiRoute} from './taxiways.js'
import {endCabinService} from './cabin.js'
import {connectTug} from './pushback.js'

export function initJourney(a,options){
  const g=a.ground
  g.stand=options.stand===1?1:0
  if(!a.full)return
  a.s=stands[g.stand].s
  a.journey={auto:false,phase:'stand',leg:'out',note:'',departure:g.stand}
}
export function releasePilot(a,disconnectAll=true){
  const g=a.ground
  if(a.journey?.auto){
    a.journey.auto=false
    a.direct=a.journey.direct
    if(a.direct)a.trim=a.air.alpha
    endTaxiGuide(a)
    g.rollout=g.exitArmed=g.sequence=false
    if(disconnectAll)disconnect(a,true)
  }
}
// Keep the recorded arrival and return stand when restarting at the gate.
export function beginEngineStart(a){
  if(a.journey?.phase==='off'||a.journey?.phase==='done')a.journey.phase='park'
  if(a.system.cabin.external)endCabinService(a)
}
export function startSequence(a){
  beginEngineStart(a)
  Object.assign(a.system,{battery:true,nav:true,beacon:true,gen:true,apu:true,hydPump:true})
  Object.assign(a.system.overhead,{apuGen:true,apuBleed:true,crossfeed:true})
  a.system.overhead.generators.fill(true)
  a.system.feed.fill(true)
  a.ground.sequence=true
}
function park(a){
  if(!atStand(a)||!a.system.parking||a.throttle>.01||Math.hypot(a.vs,a.vx)>.15)return '先在指定机位停稳、收油并驻车'
  const s=a.system
  disconnect(a,true)
  s.overhead.external=false
  s.cabin.external=true
  s.idle.fill(0)
  s.start.fill(false)
  s.manualBrake=s.beacon=s.landing=s.nav=s.apu=s.battery=false
  a.ground.guide=a.ground.sequence=false
  if(a.journey){
    releasePilot(a)
    a.journey.phase=a.ground.afterLanding?'off':'stand'
  }
  return ''
}
export function taxiAfterLanding(a){
  const g=a.ground,s=a.system
  if(a.touch)a.landing={...a.touch,rollEnd:a.s}
  Object.assign(a,{touch:null,arrival:false,descent:0,practice:false,challenge:false})
  if(g.exitArmed||a.journey)a.flapTarget=0
  Object.assign(g,{taxi:true,afterLanding:true,rollout:false,rejected:false,peak:0,exitArmed:false})
  Object.assign(s,{braking:false,autobrake:0,rto:false,spoilerArm:false})
  disconnect(a,true)
}
function taxiAssist(a){
  const g=a.ground,s=a.system
  if(g.guide){endTaxiGuide(a);releasePilot(a);return '已接管滑行'}
  if(!a.grounded||!g.taxi||g.tug||g.rejected||a.touch)return '请在滑行道上接通'
  if(s.idle.some(v=>v<1)||s.hyd<.6||unavailable(a))return '检查四台发动机及液压、电源'
  const [x,z]=nosePosition(a)
  let exit=g.exit
  if(g.afterLanding&&Math.abs(a.x)<14){
    // The nose can already be following the exit arc while the main gear
    // is still on the centreline. Replan only if the runway is closer.
    const previous=exit>0&&routePoint(taxiRoute(a,true,exit,g.stand),x,z)
    if(!previous||Math.hypot(previous.px-x,previous.ps-z)>=Math.abs(x))exit=exitIndex(a)
  }
  if(g.afterLanding&&exit<1)return '前方无可用出口，请手动滑行'
  const route=taxiRoute(a,!!g.afterLanding,g.afterLanding?exit:0,g.stand)
  const hit=routePoint(route,x,z)
  if(Math.hypot(hit.px-x,hit.ps-z)>9||Math.cos(hit.heading-a.yaw)<.8)
    return g.afterLanding?'请对正出口至机位的黄色引导线':'请对正 A1 或先完成推出'
  g.exit=exit
  beginTaxi(a,!!g.afterLanding)
  return ''
}
export const groundActions=['journey','push','shutdown','exitTaxi','stand','taxi']
export function groundCommand(a,key){
  const j=a.journey,g=a.ground,s=a.system
  if(key==='journey'){
    if(!j)return ''
    if(j.auto){releasePilot(a);return '已切换为手动驾驶'}
    if(j.phase!=='stand'||!atStand(a)||!s.parking||a.throttle>.005||g.afterLanding)return '全程辅助从出发机位开始'
    j.direct=a.direct
    j.auto=true
    j.note=''
    a.direct=false
    startSequence(a)
    return ''
  }
  if(key==='push'){
    const s=a.system,o=s.overhead
    if(o.external&&!s.battery&&!o.online.includes(true)&&!(s.apu&&s.apuSpeed===1&&o.apuGen))
      return '外接电源将在推出时断开，请先接通电瓶或机载发电机'
    return connectTug(a)
  }
  if(g.tug)return '请等待牵引车撤离'
  if(key==='shutdown')return park(a)
  if(key==='taxi')return taxiAssist(a)
  if(key==='stand'){
    if(!canChangeStand(a))return '起飞后至转入机位前可切换返回机位'
    g.stand=1-g.stand
    if(g.guide)beginTaxi(a,true)
    return '返回机位 '+stands[g.stand].id
  }
  if(key==='exitTaxi'){
    if(!a.touch||!a.grounded)return '请先接地'
    if(g.exitArmed){g.exitArmed=false;releasePilot(a);return '已取消自动脱离'}
    if(!leversIdle(s)||unavailable(a))return '请先收油、检查发动机与液压'
    g.exitArmed=true
    s.autobrake ||= 2
    s.manualBrake=false
  }
  return ''
}

// Local practice circuit. Feed forward the bank required by a coordinated
// turn, with a wind correction on each straight and curved segment.
export const circuitGeometry=Object.freeze({radius:4800,start:9200,end:-15400})
const {radius,start,end}=circuitGeometry
function navigate(a,j){
  const p=a.ap,side=sideOf(a.region),x=side*a.x
  if(j.leg==='out'&&a.s>=start)j.leg='first'
  if(j.leg==='first'&&a.s<start&&x>radius)j.leg='down'
  if(j.leg==='down'&&a.s<=end)j.leg='last'
  if(j.leg==='last'&&a.s>end&&x<radius)j.leg='final'
  const curve=j.leg==='first'||j.leg==='last'
  let course=0
  if(curve){
    const first=j.leg==='first',u=a.s-(first?start:end),v=x-radius
    const theta=Math.atan2(first?u:-u,first?-v:v)
    course=(first?0:Math.PI)+theta+Math.atan((Math.hypot(u,v)-radius)/940)
  }else if(j.leg==='down')course=Math.PI+Math.atan((x-2*radius)/1050)
  else course=-Math.atan(x/920)
  course*=side
  const speed=Math.hypot(a.vx,a.vs)
  const crosswind=a.crosswind*Math.cos(course)+a.wind*Math.sin(course)
  const crab=Math.asin(clamp(-crosswind/Math.max(45,a.air.airspeed),-.25,.25))
  const advance=curve?side*(Math.atan(speed*speed/(9.81*radius))/1.5+speed/radius*1.55):0
  p.heading=wrap(a.region.magnetic+(course+crab+advance)/rad)
  const descent=j.leg==='last'||j.leg==='final'||j.leg==='down'&&a.s<90
  const slow=j.leg==='down'&&a.s<5000
  p.hold=descent?732:1580
  p.altitude=Math.round((p.hold+a.region.elevation)*feet/100)*100
  p.speed=descent?(j.leg==='down'?192:j.leg==='last'?178:160):slow?204:225
  if(descent&&a.h>p.hold){
    const limit=clamp(5.1-(a.air.ias-p.speed)*.242,.35,5.7)
    p.vertical='VS'
    p.vs=-Math.round(limit*feet*60)
  }else{
    p.vertical='ALT'
    p.vs=0
  }
  if(descent){
    a.flapTarget=a.air.ias>209?10:20
    if(j.leg==='final'||j.leg==='last'&&x<radius+700){
      a.gearTarget=1
      if(a.air.ias<183)a.flapTarget=30
    }
  }else if(slow)a.flapTarget=10
  else if(a.h>135&&a.air.ias>189)a.flapTarget=a.air.ias>211?0:10
  if(j.leg==='final'&&approaching(a)&&a.gear>.999&&a.flaps>29.99){
    a.descent=3
    p.vref=151
    j.note=armApproach(a,true)
    if(j.note&&a.s> -6500)releasePilot(a)
  }
}

export function journeyInput(a,input){
  const g=a.ground,s=a.system,p=a.ap,j=a.journey
  if(input.brake||input.leftBrake||input.rightBrake)brakeTakeoff(a)
  if(pilotOverride(input)){
    g.exitArmed=false
    releasePilot(a)
  }
  // A pilot takeover cancels automatic taxi after towbar release.
  if(g.tug)return input
  if(a.touch&&a.grounded){
    const speed=Math.hypot(a.vx,a.vs)
    if(s.manualBrake||!leversIdle(s)&&!s.reverse)g.exitArmed=false
    if(j?.auto){
      g.exitArmed=true
      if(speed>32&&leversIdle(s)&&s.hyd>.5)s.reverse=true
      if(speed<29)s.reverse=false
    }
    const exit=g.nose&&!s.reversePower&&!s.reverse&&speed<17?manualExit(a):null
    if(exit!==null){
      g.exit=exit
      taxiAfterLanding(a)
    }else if(g.nose&&g.exitArmed&&speed<10&&!s.reversePower&&!s.reverse){
      g.exit=exitIndex(a)
      if(g.exit<1||unavailable(a)){releasePilot(a);g.exitArmed=false}
      else{taxiAfterLanding(a);beginTaxi(a,true)}
    }
    return input
  }
  if(!j?.auto||a.touch||g.guide||g.afterLanding||g.sequence)return input
  if(a.grounded){
    if(g.rejected||unavailable(a)){releasePilot(a);return input}
    if(!g.pushed){
      const reason=connectTug(a)
      if(reason){releasePilot(a);j.note=reason}
    }else if(g.taxi)beginTaxi(a)
    else{
      if(p.mode!=='TO'){
        const parked=s.parking
        s.parking=false
        p.at=true
        takeoff(a)
        if(p.mode!=='TO'){
          s.parking=parked
          releasePilot(a)
          return input
        }
      }
      return {auto:true,rudder:clamp(-5*a.yaw-.03*a.x-.08*a.vx,-1,1),
        pull:a.air.ias>=takeoffSpeeds(a).vr&&a.pitchTarget<.174?1:0}
    }
  }else if(p.mode==='TO'){
    if(a.h>10&&a.vh>0)a.gearTarget=0
    if(a.h>20)p.cmd=true
  }else if(p.mode==='HDG'&&p.cmd&&p.at)navigate(a,j)
  return input
}
export function updateJourney(a){
  const j=a.journey,g=a.ground,s=a.system
  if(!j||j.phase==='off'||j.phase==='done')return
  j.phase=g.tug?'push':a.touch?'roll':g.afterLanding?(atStand(a)&&s.parking?'park':'return'):
    a.grounded?(g.sequence?'start':!g.pushed?'stand':g.taxi?'taxi':'takeoff'):
    a.ap.mode==='APP'||a.arrival?'approach':j.leg==='last'||j.leg==='down'&&a.s<90?'descend':
      a.h<1430?'climb':'cruise'
  if(j.auto&&j.phase==='park')park(a)
}
