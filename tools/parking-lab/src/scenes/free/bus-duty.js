import {boardingOffset,islandEdge,island} from './boarding.js'
import {createState,nearest} from '../../physics/motor.js'
import {curvature} from '../../physics/physics.js'
import {busStation} from './traffic-path.js'
import {overlaps} from './traffic-flow.js'

const serviceEnd=5.35

// The two hub centres in city/bus.js are at -3.255 and +3.420 m.
// This is the game's 11 m, two-door low-floor bus, not a factory data sheet.
export const coachSpec=Object.freeze({
  id:'citybus',ev:true,name:'明珠公交 · 纯电动',l:11,w:2.53,h:3.29,wb:6.675,rear:2.08,
  track:2.176,rearTrack:2.176,tyre:'305/70 R22.5',tireRadius:.493,
  eye:1.832,mirrorOverhang:.24,lock:900,ratio:22.5,mass:12600
})
export function byFrontDoor(o,p){
  if(!p||!o||o.v!==0||Math.abs(o.y-p.y)>1.4)return false
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw),dx=p.x-o.x,dz=p.z-o.z
  const lateral=dx*c+dz*s
  return lateral>1.18&&lateral<4.2&&Math.abs(dx*s-dz*c-4.555)<2.6
}
export function availableCoach(q,p){
  if(q.bus)return
  if(q.duty)return byFrontDoor(q.duty.model,p)?q.duty.model:null
  return q.traffic.city.find(v=>v.type==='bus'&&byFrontDoor(v,p))
}
function reserve(layout,s){
  const road=layout.net.get('school'),q=layout.session
  const inbound=q.traffic.city.find(o=>o.type==='bus'&&o.road===road&&o.local<busStation-12&&o.local>busStation-72)
  const near=q.traffic.city.find(o=>o.type==='bus'&&o.road===road&&Math.abs(o.local-busStation)<9)
  if(near&&!near.v)return near
  // A relief vehicle may start in the bay, or just past it when occupied.
  // Never move a running scheduled vehicle or overlap the parked private car.
  for(const at of [busStation,busStation+31,busStation+52,busStation+82]){
    const offset=at===busStation?boardingOffset:5.55
    const p={...road.pose(at,offset),...coachSpec}
    const props=layout.contacts(p,[])
    if(overlaps(p,{...s.pose,...q.car},.45)||q.traffic.city.some(v=>overlaps(p,v,1.3)))continue
    if(nearest(p,{...layout,obstacles:props},coachSpec)<.03)continue
    // If the shortcut is used from another district, start the approaching
    // scheduled coach at its handover stop. Never duplicate its fleet ID.
    if(inbound&&at===busStation&&Math.hypot(s.pose.x-p.x,s.pose.z-p.z)>330)
      return Object.assign(inbound,{...road.pose(at,offset),local:at,v:0,door:0,hold:-1})
    return {...p,id:2101,type:'bus',routeNumber:12,road,local:at,hold:-1,v:0,travel:0,turnTravel:0,door:0}
  }
}
// The parked vehicle keeps its own list of via points. Never move that
// list forward when the other vehicle happens to pass one of its stops.
function swapTrip(q,d){
  const trip=d.parkedTrip
  d.parkedTrip={destination:q.destination,remaining:q.remaining}
  q.destination=trip?.destination
  q.remaining=trip?.remaining||[]
  q.route=null
}
export function takeCoach(layout,s,candidate){
  const q=layout.session
  if(q.bus||s.gear!=='P'||s.v||s.rigid&&!s.rigid.still)return '请先停稳并挂 P 挡，再接车'
  const o=q.duty?.model||candidate||reserve(layout,s)
  if(!o||o.v)return '站台暂时被占用，请稍后再试'
  const {x,y,z,yaw}=o
  if(!q.duty){
    const i=q.traffic.city.indexOf(o)
    if(i>=0)q.traffic.city.splice(i,1)
    const state=createState({...layout,start:{x,y,z,yaw},obstacles:[]},coachSpec)
    // Preserve the visible route wheel phase when control passes to the
    // player. The solver tracks each front and rear hub separately from here.
    const spin=-(o.travel||0)/coachSpec.tireRadius
    const turn=(o.turnTravel||0)*coachSpec.track/(2*coachSpec.tireRadius)
    state.roll=[spin-turn,spin+turn,spin-turn,spin+turn]
    // Keep the scheduled coach's service phase, including the short
    // interval after the doors have closed and before it pulls away.
    const door=o.door||0,served=o.hold>=serviceEnd||!!o.leftStop
    const open=door>0&&(!served||door===1)
    if(!door)o.hold=-1
    q.duty={state,model:o,front:door,middle:door,frontOpen:open,middleOpen:open,served,
      charge:.86,air:830,metres:0,previous:{x,z}}
  }
  const d=q.duty
  swapTrip(q,d)
  d.personal=s;d.original=q.car
  // Reusing the same coach does not imply the same parking location.
  d.underCover=null
  q.parkedBody={...s.pose,w:q.car.w,l:q.car.l,h:q.car.h,name:'自驾车',kind:'car'}
  q.car=coachSpec;q.bus=d
  d.state.hold=true
  d.state.gear='P'
  return d.state
}
export function handbackHint(d){
  if(!d||d.state.v||d.state.gear!=='P')return '公交停稳并挂 P 挡后才能交车'
  if(!doorLock(d))return
  if(d.model.hold>=0&&d.model.hold<serviceEnd)return '正在上下客，请等乘客离开门区'
  if(d.frontOpen&&d.middleOpen)return '按 K 关前门、L 关中门'
  if(d.frontOpen)return '按 K 关闭前门'
  if(d.middleOpen)return '按 L 关闭中门'
  return '正在关门，请等车门关稳'
}
export function returnCoach(q){
  const d=q.bus,reason=handbackHint(d)
  if(reason)return reason
  q.parkedBody={...d.state.pose,l:coachSpec.l,w:coachSpec.w,h:coachSpec.h,name:'公交车',kind:'traffic'}
  swapTrip(q,d)
  q.car=d.original;q.bus=null
  return d.personal
}
export const doorLock=d=>!!(d&&(d.frontOpen||d.middleOpen||d.front>0||d.middle>0))
export function toggleDoor(d,key){
  if(!d||d.state.v||d.state.gear!=='P')return '请停稳挂 P 挡，再操作车门'
  const prop=key+'Open'
  if(d[prop]&&d.model.hold>=0&&d.model.hold<serviceEnd)return '正在上下客，请等乘客离开门区'
  if(!d[prop]&&d.air<510)return '气压不足，请等待补气'
  d[prop]=!d[prop]
  d.air=Math.max(0,d.air-14)
}
const approach=(value,open,dt)=>Math.min(1,Math.max(0,value+(open?dt:-dt)/.84))
export function updateCoach(q,dt){
  const d=q.bus
  if(!d)return
  const s=d.state,v=d.model,p=s.pose
  d.front=approach(d.front,d.frontOpen,dt)
  d.middle=approach(d.middle,d.middleOpen,dt)
  const ds=Math.hypot(p.x-d.previous.x,p.z-d.previous.z)
  const speed=Math.abs(s.v)
  d.metres+=ds
  // Air is used once per pedal application. Lifting off the accelerator
  // can also slow the bus through regeneration, with no pneumatic demand.
  const braking=!!d.serviceBrake
  if(braking&&!d.braking)d.air=Math.max(0,d.air-19)
  d.braking=braking
  if(d.air<680)d.pump=true
  if(d.air>=840)d.pump=false
  if(d.pump)d.air=Math.min(840,d.air+dt*22)
  // Estimate pack power from wheel work, road load and auxiliaries.
  const mass=coachSpec.mass
  const kinetic=.5*mass*(s.v*s.v-(d.speed||0)**2)
  const work=kinetic+ds*(mass*9.80665*(.009+Math.sin(p.gradeAngle)*(s.gear==='R'?-1:1))+3.5*s.v*s.v)
  const joules=(work>0?work/.91:Math.max(work*.63,-96000*dt))+(d.pump?5400:2800)*dt
  // The charging post and traction motor share the 320 kWh battery.
  d.charge=Math.max(0,Math.min(1,d.charge-joules/(320*3.6e6)))
  if(dt)d.kw=(d.kw||0)*.8+.2*joules/(dt*1000)
  d.speed=speed;d.previous={x:p.x,z:p.z}
  v.travel+=ds*(s.gear==='R'?-1:1)
  v.turnTravel+=Math.atan2(Math.sin(p.yaw-v.yaw),Math.cos(p.yaw-v.yaw))
  Object.assign(v,p,{v:s.v,steerCurve:curvature(coachSpec,s.wheel),brake:braking||s.gear==='P'||d.air<480||!d.charge,
    door:d.front,middleDoor:d.middle,signal:s.hazards?3:s.indicatorLever===1?-1:s.indicatorLever===2?1:0})
  const r=q.info
  v.road=r?.road;v.local=r?.s
  // A centre inside the stop marker can still put the front doorway
  // across the kerb, or leave a wide gap under the middle doorway.
  const angle=p.yaw-(r?.yaw??0)
  const aligned=v.road?.id==='school'&&Math.abs(v.local-busStation)<.87&&Math.cos(angle)>.997&&
    [island.front,island.rear].every(along=>{
      const gap=islandEdge-r.offset-Math.sin(angle)*along-Math.cos(angle)*coachSpec.w/2
      return gap>=0&&gap<=.32
    })
  d.atStop=aligned
  if(!aligned){
    v.hold=-1
    // Keep the completed visit through small parking corrections. Match
    // the scheduled coach's 14 m departure before serving this stop again.
    if(v.road?.id!=='school'||Math.abs(v.local-busStation)>14)d.served=false
  // A closing leaf can still be above 91% when the other one reaches
  // the boarding threshold. Never start a service cycle during reversal.
  }else if(!d.served&&d.frontOpen&&d.middleOpen&&d.front>.91&&d.middle>.91){
    v.hold=Math.max(.99,v.hold)+dt
    if(v.hold>=serviceEnd)d.served=true
  }else if(!doorLock(d))v.hold=-1
}
