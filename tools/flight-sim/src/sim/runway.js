import {runwayOccupant} from './departure-traffic.js'
import {heatBrakes} from './brake-heat.js'
import {recordSpray} from './wet-trail.js'
import {a380} from './models.js'
import {airColumn,clamp, jet} from './aero.js'
import {onPavement,sideOf,noseArmFor,nosePosition,routePoint,lookAhead,taxiRoute,stands,apronX} from './taxiways.js'
export {onPavement,countLinks,linkAt} from './taxiways.js'
import {rad} from './regions.js'

// Local coordinates follow the model. Positive x is starboard, positive z aft.
export const trucks=[[-5.5,1.12],[-1.92,4.19],[5.5,1.12],[1.92,4.19],[0,-27]]
export const trucksFor=a=>a?.model==='a380'?a380.trucks:trucks
export const wheelRadius=(nose,a)=>a?.model==='a380'?(nose?a380.noseRadius:a380.mainRadius):nose?.635:.6604
const twinAxles=[-.718,.718],noseAxles=[0]
export function axlesFor(a,x){
  if(!x)return noseAxles
  if(a.model!=='a380')return twinAxles
  return Math.abs(x)<4?a380.bodyAxles:a380.wingAxles
}
// The simulation origin is close to the centre of mass. A wheel can be
// outside the strip while this origin is still over its centre portion.
export function boundary(a,landing=false,roam=false){
  const g=a.ground
  if(roam)g.soft=0
  const r=a.region, sy=Math.sin(a.yaw),cy=Math.cos(a.yaw)
  const taxi=!landing&&(a.ground.taxi||a.ground.afterLanding||!a.touch&&!a.ground.rejected)&&Math.hypot(a.vs,a.vx)<18
  for(const [index,[x,z]] of trucksFor(a).entries()){
    let unpaved=0
    if(!x&&!a.ground.nose)continue
    const wide=a.model==='a380'
    const half=wide?(x?a380.mainHalfTrack+a380.mainHalfWidth:a380.noseHalfTrack+a380.noseHalfWidth):x?.8617:.7112
    // Each tyre rotates around its truck, not around the aircraft origin.
    const s=a.s-z*cy-x*sy,u=a.x+x*cy-z*sy
    for(const dx of [-half,half])for(const dz of axlesFor(a,x)){
      // A380 body steering moves the rear axle, not the entire bogie.
      const steer=!x?a.ground.steer:Math.abs(x)<4&&(!wide||dz>0)?a.ground.bodySteer:0
      const sin=steer?Math.sin(a.yaw+steer):sy,cos=steer?Math.cos(a.yaw+steer):cy
      const station=s-dz*(wide?cy:cos)-dx*sin
      const across=u+dx*cos-dz*(wide?sy:sin)
      if((taxi||roam)&&onPavement(r,across,station))continue
      if(roam){unpaved++;continue}
      if(station>r.length)return landing?'越过跑道末端':'冲出跑道末端'
      if(station<0)return landing?'未到跑道即接地':'驶离道面'
      if(landing&&station<r.threshold)return '接地过早'
      if(Math.abs(across)>r.width/2)return landing?'偏出跑道接地':taxi?'驶离道面':'滑出跑道侧边'
    }
    // Weight the drag by each bogie's load and fraction of tyres on grass.
    if(unpaved)g.soft+=unpaved/(2*axlesFor(a,x).length)*(g.loads[index]||0)
  }
  if(roam)g.soft=clamp(g.soft,0,1)
  return ''
}

// Geometry used by both the bogie renderer and wheel dynamics. At full
// extension h is clearance of the lowest main truck above the surface.
export function groundState(a){
  const initial=airColumn(a,a.region.elevation).temperature-273.15
  return {nose:a.grounded,taxi:!!a.cold,soft:0,compression:a.grounded?.18:0,compressionRate:0,
    contacts:Array(5).fill(null),rumble:0,scrub:0,impact:0,
    loads:[],spin:[0,0,0,0,0],angle:[0,0,0,0,0],steer:0,grip:0,peak:0,rejected:false,
    noseTime:null,rebounds:0,guide:false,sequence:false,bodySteer:0,tiller:0,
    brakesHot:false,coreTemps:Array(2).fill(initial),temps:Array(2).fill(initial),brake:[0,0],stand:0,exit:-1,route:null,remaining:0,tug:null}
}
export function suspension(a){
  const g=a.ground,sp=Math.sin(a.pitch),cp=Math.cos(a.pitch),sb=Math.sin(a.bank),cb=Math.cos(a.bank)
  const up=cp*cb
  const offsets=trucksFor(a).map(([x,z])=>{
    const radius=wheelRadius(!x,a)
    return radius+(5.5-radius)*up+x*sb*cp+z*sp
  })
  const lowest=Math.max(...offsets)
  const height=5.5+a.h+(.18-g.compression)*a.gear+clamp(1-a.h/8,0,1)*(lowest-5.5)
  const extension=offsets.map(base=>clamp((height-base)/Math.max(.2,up),-.36,.18))
  return {height,extension}
}

export function wheels(a,dt){
  const g=a.ground,trucks=trucksFor(a)
  // Damped strut response to changing lift plus the touchdown impulse.
  const load=a.grounded?clamp(1-a.air.fh/(a.mass*jet.g),0,1.4):0
  g.compressionRate+=(165*(.18*load-g.compression)-19*g.compressionRate)*dt
  g.compression=clamp(g.compression+g.compressionRate*dt,0,.33)
  const {extension}=suspension(a)
  const forces=extension.map((ext,i)=>a.grounded?Math.max(0,.18-ext)*(i===4?.52:a.model==='a380'&&i%2?1.5:1):0)
  const transfer=clamp(a.yawRate*Math.hypot(a.vs,a.vx)*.043,-.23,.23)
  for(let i=0;i<4;i++)forces[i]*=1-Math.sign(trucks[i][0])*transfer
  const sum=forces.reduce((total,n)=>total+n,0)
  const previous=g.loads
  g.loads=forces.map(n=>sum?n/sum*load:0)
  g.nose=g.loads[4]>.002
  if(g.nose&&a.touch&&g.noseTime===null)g.noseTime=a.time
  const speed=Math.hypot(a.vs,a.vx)
  if(a.wet&&dt)recordSpray(a,speed)
  // Short envelopes bridge physics ticks and slower audio/render frames.
  g.rumble=0
  g.scrub*=Math.exp(-dt*10)
  g.impact*=Math.exp(-dt*8)
  for(let i=0;i<5;i++){
    const radius=wheelRadius(i===4,a)
    const rolling=g.loads[i]>.0001
    const rollingSpeed=g.rewind?-6:g.tug?-g.tug.speed*Math.cos(g.steer):speed
    const target=rolling?((rollingSpeed-trucks[i][0]*a.yawRate)/radius)/(i===4?Math.max(.33,Math.cos(g.steer)):1):0
    const change=rolling?(i===4?370:415):a.gearTarget?1.8:65
    const delta=clamp(target-g.spin[i],-change*dt,change*dt)
    if(rolling){
      const slip=Math.abs(target-g.spin[i])*radius
      if(!(previous[i]>.0001)){
        const [x,z]=trucks[i],sin=Math.sin(a.yaw),cos=Math.cos(a.yaw)
        g.contacts[i]={time:a.time,x:a.x+x*cos-z*sin,s:a.s-z*cos-x*sin,
          vx:a.vx,vs:a.vs,slip,duration:0,strength:0}
      }
      const contact=g.contacts[i]
      const weight=clamp(g.loads[i]*(i===4?10:4),0,1)
      g.rumble+=g.loads[i]*Math.min(1,Math.abs(g.spin[i])*radius/65)
      if(dt&&contact.slip>12&&a.time-contact.time<.55&&slip>4&&delta*target>0){
        // Proxy for frictional work during wheel spin-up, not brake heat.
        const work=weight*slip*Math.abs(delta)*radius/900
        contact.duration=a.time-contact.time+dt
        contact.strength=Math.min(1,contact.strength+work)
        g.scrub=Math.min(1,g.scrub+work*(i===4?.3:.55))
      }
      const compression=Math.max(0,(g.loads[i]-(previous[i]||0)))
      if(dt&&speed>8)g.impact=Math.max(g.impact,Math.min(1,compression/dt*.18))
    }
    g.spin[i]+=delta
    g.angle[i]=(g.angle[i]+g.spin[i]*dt)%(Math.PI*2)
  }
}

// Thin wet film, not standing water. At taxi speed keep the original
// adhesion. Bound the loss at high speed without a discontinuous lockup.
export function wetGrip(speed){
  const t=clamp((speed-30)/48,0,1)
  const ramp=clamp((speed-8)/22,0,1)
  return 1+.055*ramp*ramp*(3-2*ramp)-.115*t*t*(3-2*t)
}

// Resolve tyre forces before integrating position. Combined lateral grip
// and braking are bounded by a single contact patch budget.
export function friction(a,dt,fromRest=false){
  const g=a.ground, cos=Math.cos(a.yaw),sin=Math.sin(a.yaw)
  const normal=Math.max(0,jet.g-a.air.fh/a.mass)
  const longitudinal=a.vs*cos+a.vx*sin,lateral=a.vx*cos-a.vs*sin
  // Static grip at rest differs from the available energy dissipation
  // on a moving, water-covered tyre.
  const locked=a.system.parking&&Math.hypot(a.vs,a.vx)<.55
  const film=a.wet&&!locked?wetGrip(Math.hypot(longitudinal,lateral)):1
  const grip=film*(1-g.soft*(a.wet?.56:.39))
  const limit=normal*(locked?(a.wet?.42:.61):a.wet?.325:.52)*grip
  const corner=clamp((lateral-a.yawRate*pivot(a))/dt,-limit,limit)
  const remaining=Math.sqrt(Math.max(0,limit*limit-corner*corner))
  const roll=(.016+g.soft*((a.wet?.055:.035)+.0022*Math.min(24,Math.abs(longitudinal))))*normal
  const pedal=(g.brake[0]+g.brake[1])/2
  const brake=Math.min(remaining,locked?limit:(a.wet?.225:.385)*normal*pedal*grip)
  const speed=Math.max(0,longitudinal-(roll+brake)*dt)
  if(!locked&&pedal>0&&longitudinal>0&&(!fromRest||speed>0)){
    const moving=Math.min(dt,longitudinal/(roll+brake))
    const work=brake*a.mass*(longitudinal+speed)*.5*moving
    // Use the distance actually rolled this step. Static braking does no work.
    for(let i=0;i<2;i++)heatBrakes(g,i,work*g.brake[i]/(2*pedal))
  }
  const slip=lateral-corner*dt
  g.grip=limit?Math.hypot(corner,Math.min(Math.abs(longitudinal)/dt,brake))/limit:0
  a.vs=speed*cos-slip*sin
  a.vx=speed*sin+slip*cos
  if(Math.hypot(speed,slip)<1e-5)a.yawRate=0
}

// Blend the effective pivot from all four fixed trucks to the wing trucks
// as the inner body trucks counter-steer. Angles are illustrative.
const bodyRatio=a=>clamp((Math.abs(a.ground.steer)/rad-13)/14,0,1)*clamp(1.6-Math.hypot(a.vs,a.vx)/9,0,1)
const pivot=a=>a.model==='a380'?4.147-.817*bodyRatio(a):2.65-1.53*bodyRatio(a)
export const bodyAngle=(a,steer)=>-Math.atan(Math.tan(steer)*(a.model==='a380'?4.97/33.58:3.07/28.12))
function steeringLimit(speed){return (3+67/(1+(speed/8.4)**3))*rad}
export function steering(a,input,dt){
  const g=a.ground
  const speed=Math.hypot(a.vs,a.vx),pedal=input.rudder||0
  const tiller=clamp((input.turn||0)+(input.tiller||0),-1,1)
  const angle=tiller*steeringLimit(speed)+pedal*rad*(3+4/(1+(speed/14)**2))
  const hydraulic=clamp(a.system.hyd*1.7,0,1)
  g.tiller=tiller
  g.steer+=clamp((g.nose?clamp(angle,-70*rad,70*rad)*hydraulic:0)-g.steer,-.76*dt,.76*dt)
  g.bodySteer=bodyAngle(a,g.steer)*bodyRatio(a)
  const aero=clamp(a.air.q/3200,0,1)*hydraulic*(.045*pedal+.02*(input.turn||0))
  const split=(g.brake[1]-g.brake[0])*.083*clamp(speed/3,0,1)
  const yaw=g.nose?speed*Math.tan(g.steer)/(noseArmFor(a)+pivot(a)):0
  const grip=Math.min(.32,(a.wet?2.95:4.7)/Math.max(speed,.1))*(1-g.soft*.47)
  return clamp(yaw+aero+split,-grip,grip)
}

export function takeoffSpeeds(a){
  // Reference speeds for this model only. These are not dispatch data.
  const loading=a.model==='a380'?jet.area/a380.area:1
  const vr=Math.round(155*Math.sqrt(a.mass*loading/318000)*(1+.005*(20-a.flaps)))
  return {v1:vr-(a.wet?14:8),vr,v2:vr+10}
}
export function departureWarning(a){
  const other=runwayOccupant(a)
  const arrival=a.taxiTraffic?.find(t=>t.inbound&&!t.clear)
  if(arrival&&(!other||other===arrival)&&arrival.h>0)
    return '等待 '+arrival.id+(arrival.phase==='pullup'?' 复飞离场':' 进场着陆')
  if(other)return '跑道占用 · 等待 '+other.id+' 脱离'
  if(!a.system.bus)return '电源断开'
  if(a.system.parking)return '驻车制动未解除'
  if(a.system.manualBrake)return '请先松开持续制动'
  if(a.system.idle.some(v=>v<.99))return '等待四台发动机稳定'
  if(a.system.hyd<.6)return '液压低'
  if(a.gear<.999||a.flaps<9.95||a.flaps>20.05||Math.abs(a.flaps-a.flapTarget)>.05)return '检查起落架和起飞襟翼'
  if(a.system.reversePower||a.system.spoiler>.01)return '等待反推和扰流板收起'
  if(Math.abs(a.x)>rampLimit||Math.cos(a.yaw)<.985)return '尚未对准跑道'
  if(a.region.length-a.s<1100)return '剩余跑道不足'
  return ''
}
const rampLimit=12

export function occupiedStand(a){
  const side=sideOf(a.region)
  if(!a.grounded||Math.abs(a.x-side*apronX)>=4.5||Math.sin(a.yaw)*side<=.992)return -1
  return stands.findIndex(stand=>Math.abs(a.s-stand.s)<3.5)
}
export function atStand(a){
  return occupiedStand(a)===a.ground.stand
}
export function beginTaxi(a,inbound=false){
  const g=a.ground
  g.route=taxiRoute(a,inbound,inbound?g.exit:0,g.stand)
  g.remaining=routePoint(g.route,...nosePosition(a)).remaining
  g.guide=g.taxi=true
  Object.assign(a.system,{parking:false,manualBrake:false,linked:true})
}

// Clear the taxi controller's thrust demand before handing the levers back.
// Actual fan speed still follows the spool-down model.
export function endTaxiGuide(a){
  if(!a.ground.guide)return
  a.ground.guide=false
  a.throttle=0
  a.system.levers.fill(0)
}

export function pilotOverride(input){
  return !input.auto&&(input.turn||input.rudder||input.tiller||input.leftBrake||input.rightBrake||input.power||
    input.brake||input.pull||input.trim||input.throttle!=null)
}
export const leversIdle=s=>s.levers.every(t=>t<=.02)
export function taxiPowered(s){
  return s.bus&&s.hydPump&&s.hyd>=.5&&s.idle.every((v,i)=>v===1&&s.feed[i]&&s.tank[i]>0)
}
export function taxiGuide(a,input){
  const g=a.ground,s=a.system
  if(!g.guide)return input
  if(!a.grounded||!s.linked||s.parking||pilotOverride(input)||s.manualBrake||!taxiPowered(s)||!g.route){
    endTaxiGuide(a)
    return input
  }
  const speed=Math.hypot(a.vs,a.vx)
  const [x,z]=nosePosition(a),hit=routePoint(g.route,x,z)
  const [tx,tz]=lookAhead(g.route,hit,3.6)
  const course=Math.atan2(tx-x,tz-z)
  const desired=Math.atan2(Math.sin(course-a.yaw),Math.cos(course-a.yaw))
  const turn=clamp(desired/steeringLimit(speed),-1,1)
  const rem=hit.remaining
  g.remaining=rem
  const target=Math.min(g.afterLanding?6:5.65,Math.sqrt(Math.max(0,rem*1.45)),rem*.67)
  const stop=rem<.54
  const brake=stop||speed>target+.27
  const throttle=brake?0:clamp(.117+.122*(target-speed),0,.33)
  if(stop&&speed<.1){
    s.parking=true
    g.guide=false
    g.taxi=!!g.afterLanding
  }
  // Nose-wheel guidance drives the tiller. Deflecting the control wheel
  // here would also roll the ailerons and mask the ND in every taxi turn.
  return {tiller:turn,throttle,brake,taxiBrake:brake,auto:true}
}
