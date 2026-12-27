import {coaches} from '../highway/service-plan.js'
import {heavySpec} from '../../vehicles/heavy-spec.js'
import {idleHeavy,changeRange} from '../../physics/heavy-drive.js'
import {createState,nearest} from '../../physics/motor.js'
import {curvature} from '../../physics/physics.js'
import {heavyStations} from './heavy-stations.js'
import {consignments,phases,faults,stopped,progressWork,repair,requestWork,dispatch} from './heavy-work.js'

const ids=['coach','stake']
const bounded=(v,lo,hi,fallback)=>Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):fallback
const limits={fuel:[0,1,.82],air:[0,840,740],coolant:[15,180,35],brakeTemp:[25,820,30],retarder:[0,3,0],
  transmission:[1,12,1],metres:[0,1e10,0],passengers:[0,45,0],booked:[1,45,12],baggage:[0,45,0],load:[0,16,0],
  billStart:[0,1e10,0],score:[0,100,100],checks:[0,10,0],weighed:[0,40000,0],trips:[0,1e7,0],delivered:[0,45,0],
  eyeHeight:[-.1,.1,0],mirrorX:[-.21,.21,0],mirrorY:[-.18,.18,0]}
const switches=['manual','tarp','strapped','luggageOpen','viaService','rested','visited','frontOpen','middleOpen']
const trip=q=>({destination:q.destination,remaining:q.remaining})
const saveTrip=q=>({destination:q.destination?.key,remaining:q.remaining.map(o=>o.key)})
function placement(net,pose){
  if(!pose||![pose.x,pose.y,pose.z,pose.yaw].every(Number.isFinite))return
  const {x,y,z,yaw}=pose,near=net.nearest(x,z,y)
  if(!near||near.road.kind==='garage'||near.road.id==='ramp'||Math.abs(near.y-y)>1.4||
    near.dist>Math.max(26,near.road.searchWidth||0))return
  return {x,y,z,yaw}
}
function prepare(layout,id,saved){
  const spec=heavySpec(id),stations=heavyStations(layout.net,id)
  const where=placement(layout.net,saved?.pose)
  if(!where)saved={}
  const {x,y,z,yaw}=where||stations[0]
  const state=createState({...layout,start:{x,y,z,yaw},obstacles:[]},spec)
  state.wheel=bounded(saved.wheel,-spec.lock,spec.lock,0)
  state.headlampMode=['off','low','high'].includes(saved.lights)?saved.lights:'off'
  const model={...spec,...state.pose,type:'truck',kind:'traffic',id:id==='coach'?8100:8102,parked:true,
    v:0,travel:0,turnTravel:0,brake:false,signal:0,steerCurve:curvature(spec,state.wheel)}
  const d={heavy:id,spec,stations,state,model,previous:{x,z},rpm:0,shiftRemaining:0,engine:false,
    front:0,middle:0,walkOpening:0,walking:false,serviceBrake:false,operation:null,
    phase:Object.hasOwn(phases,saved.phase)?saved.phase:'free',
    fault:Object.hasOwn(faults,saved.fault)?saved.fault:'',
    cargo:Object.hasOwn(consignments,saved.cargo)?saved.cargo:'cases'}
  for(const [key,range] of Object.entries(limits))d[key]=bounded(saved[key],...range)
  for(const key of switches)d[key]=saved[key]===true
  d.transmission=Math.min(spec.gears,Math.round(d.transmission))
  d.booked=Math.round(d.booked)
  d.belt=saved.belt!==false
  d.locked=true
  if(id==='coach'){
    if(['load','secure','cover','scale','unload'].includes(d.phase))d.phase='free'
    d.load=0
  }else{
    if(['tickets','boarding'].includes(d.phase))d.phase='free'
    d.passengers=0;d.luggageOpen=false
  }
  d.front=+d.frontOpen;d.middle=+d.middleOpen
  const op=saved.operation
  if(op&&['boarding','alight','load','unload','repair'].includes(op.name)&&op.duration>0&&op.duration<=60&&Number.isFinite(op.duration))
    d.operation={name:op.name,duration:op.duration,elapsed:bounded(op.elapsed,0,op.duration,0)}
  if(d.operation?.name==='boarding'&&(!d.frontOpen||id!=='coach'||d.phase!=='boarding')||
    d.operation?.name==='alight'&&(!d.middleOpen||id!=='coach'||d.phase!=='outbound'))d.operation=null
  const spots=spec.axles.length*2+2
  d.checked=Number.isInteger(saved.checked)?saved.checked&((1<<spots)-1):(1<<Math.min(spots,d.checks))-1
  d.checks=d.checked.toString(2).split('1').length-1
  d.massKg=spec.tare+d.load*1000+d.passengers*80
  const destinations=[...stations,...layout.net.places]
  const find=k=>destinations.find(o=>o.key===k)
  d.trip={destination:find(saved.destination),remaining:Array.isArray(saved.remaining)?saved.remaining.slice(0,8).map(find).filter(Boolean):[]}
  if(saved.tolls&&typeof saved.tolls==='object')d.tolls=saved.tolls
  if(saved.lastTrip&&['km','score','delivered'].every(k=>Number.isFinite(saved.lastTrip[k])))d.lastTrip=saved.lastTrip
  return d
}
export function prepareFleet(layout,saved){
  const q=layout.session
  q.heavyFleet=Object.fromEntries(ids.map(id=>[id,prepare(layout,id,saved?.[id])]))
  q.heavyParked=ids.map(id=>q.heavyFleet[id].model)
  q.resumeHeavy=ids.includes(saved?.active)?saved.active:null
}
export function snapshotFleet(q,net){
  const out={active:q.bus?.heavy}
  for(const id of ids){
    const d=q.heavyFleet[id],{pose,wheel,headlampMode}=d.state
    const {x,y,z,yaw}=pose
    const active=q.bus===d
    const fields={pose:{x,y,z,yaw},wheel,lights:headlampMode,...saveTrip(active?q:d.trip),
      tolls:(active&&net.express.dutySnapshot?.())||d.tolls}
    for(const k of [...Object.keys(limits),...switches,'belt','checked','phase','operation','fault','cargo','lastTrip'])fields[k]=d[k]
    out[id]=fields
  }
  return out
}
export function parkedHeavy(q,p){
  if(q.bus||!p)return
  return q.heavyParked?.find(m=>{
    const c=Math.cos(m.yaw),s=Math.sin(m.yaw),x=p.x-m.x,z=p.z-m.z
    const lat=(x*c+z*s)*(m.heavy==='coach'?1:-1)
    return lat>1.18&&lat<4.1&&Math.abs(z*c-x*s+(m.heavy==='coach'?4.884:4.67))<2.1&&Math.abs(m.y-p.y)<1.4
  })
}
export function takeHeavy(layout,s,id){
  const q=layout.session
  if(q.bus||!ids.includes(id))return '请先交还当前车辆'
  if(!stopped({state:s}))return '请先停稳并挂 P 挡，再接车'
  const d=q.heavyFleet[id],v=d.model
  const parked={...s.pose,w:q.car.w,l:q.car.l,h:q.car.h,name:'自驾车',kind:'car'}
  const obstacles=layout.contacts(d.state.pose,[]).filter(o=>o!==v)
  if(nearest(d.state.pose,layout,d.spec,null,d.state.wheel,[...obstacles,parked])<=0)
    return '驾驶位附近有障碍或来车，暂时无法接车'
  d.personal=s;d.original=q.car;d.parkedTrip=trip(q);d.underCover=null
  q.parkedBody=parked;q.standbyBus=q.duty
  q.bus=q.duty=d;q.car=d.spec
  Object.assign(q,d.trip,{route:null})
  v.type='heavy';v.parked=false
  q.heavyParked=q.heavyParked.filter(m=>m!==v)
  d.state.gear='P';d.state.hold=true;d.locked=false
  return d.state
}
export function heavyHandback(d,layout){
  if(!stopped(d))return '请先停稳并挂 P 挡'
  if(d.operation)return '请等待当前作业结束'
  if(d.front||d.middle||d.frontOpen||d.middleOpen||d.luggageOpen)return '请先关稳车门及舱盖'
  if(d.engine)return '请按 5 熄火后交车'
  // Handing back switches the live toll state to the private car. Its
  // closed barrier must never appear through the parked coach or truck.
  for(const site of layout.net.express.sites){
    if(site.toll&&Math.abs(site.local(d.state.pose).s)<12&&
      nearest(d.state.pose,layout,d.spec,null,d.state.wheel,site.sim.arms)<.35)
      return '请让车尾完全通过收费栏杆后再交车'
  }
}
export function leaveHeavy(layout){
  const q=layout.session,d=q.bus,reason=heavyHandback(d,layout)
  if(reason)return reason
  d.tolls=layout.net.express.dutySnapshot?.()||d.tolls
  d.locked=true
  d.trip=trip(q)
  Object.assign(q,d.parkedTrip,{route:null})
  q.duty=q.standbyBus;q.standbyBus=null;q.bus=null;q.car=d.original
  q.parkedBody=q.duty?{...q.duty.state.pose,w:q.duty.model.w,l:q.duty.model.l,h:q.duty.model.h,name:'公交车',kind:'traffic'}:null
  Object.assign(d.model,d.state.pose,{type:'truck',parked:true,brake:false,signal:0,v:0})
  q.heavyParked.push(d.model)
  return d.personal
}
export function updateHeavy(layout,dt){
  const q=layout.session,d=q.bus,v=d.model,s=d.state,p=s.pose
  idleHeavy(d,dt)
  for(const k of ['front','middle'])d[k]=bounded(d[k]+(d[k+'Open']?1:-1)*dt/.9,0,1,0)
  const ds=Math.hypot(p.x-d.previous.x,p.z-d.previous.z)
  d.previous={x:p.x,z:p.z}
  d.metres+=ds
  v.travel+=ds*(s.gear==='R'?-1:1)
  v.turnTravel+=Math.atan2(Math.sin(p.yaw-v.yaw),Math.cos(p.yaw-v.yaw))
  Object.assign(v,p,{v:s.v,belt:d.belt,steerCurve:curvature(q.car,s.wheel),brake:!!(d.serviceBrake||q.footBrake),
    door:d.front,middleDoor:d.middle,signal:s.hazards?3:s.indicatorLever===1?-1:s.indicatorLever===2?1:0,
    road:q.info?.road,local:q.info?.s})
  progressWork(d,dt,layout)
}
export function heavyDoor(d,key){
  if(d.locked)return '车辆已上锁 · 请按 J 解锁'
  if(!stopped(d))return '车门联锁 · 请停稳挂 P 挡'
  if(d.operation)return '作业未结束，车门保持原位'
  const prop=key+'Open'
  if(!d[prop]&&d.heavy==='coach'&&d.air<510)return '气压不足 · 请先启动补气'
  d[prop]=!d[prop]
  if(d.heavy==='coach')d.air=Math.max(0,d.air-14)
}
// Resolve the marked angled truck bays into their own local axes. Check
// both ends of the vehicle so that a diagonally straddled line fails.
export function inRestBay(layout,d){
  const p=d.state.pose,site=layout.atSite(p)
  if(site?.kind!=='service')return false
  const {l,s}=site.local(p),a=.4,delta=p.yaw-site.base.yaw-a
  const w=Math.abs(Math.cos(delta))*d.spec.w/2+Math.abs(Math.sin(delta))*d.spec.l/2
  const length=Math.abs(Math.sin(delta))*d.spec.w/2+Math.abs(Math.cos(delta))*d.spec.l/2
  return coaches.some(mid=>{
    const x=l-15.06,z=s-mid
    return Math.abs(x*Math.cos(a)-z*Math.sin(a))+w<2.10&&
      Math.abs(x*Math.sin(a)+z*Math.cos(a))+length<7.08
  })
}
export function heavyCommand(layout,cmd){
  const d=layout.session.bus
  if(!d?.heavy)return
  switch(cmd){
    case 'engine':
      if(!stopped(d))return '停稳挂 P 挡后启动或熄火'
      if(d.operation)return '等待作业结束'
      if(!d.fuel||d.fault==='engine')return '无法启动 · U 查看车况并救援'
      d.engine=!d.engine
      return d.engine?'发动机已启动 · 关好车门后踩刹车 + F':'发动机已熄火'
    case 'belt':
      if(!stopped(d)||d.walking)return '请在驾驶位停稳挂 P 挡后操作'
      d.belt=!d.belt
      return d.belt?'已系好安全带':'安全带已解开 · 按 8 重新系好'
    case 'lock':
      if(!d.walking)return '请先下车'
      if(!d.locked){
        const reason=heavyHandback(d,layout)
        if(reason)return d.engine?'熄火后才能锁车':reason
      }
      d.locked=!d.locked
      return d.locked?'已锁车 · 按 J 解锁':'已解锁 · 按 Y 返回驾驶位'
    case 'retarder':
      d.retarder=(d.retarder+1)%4
      return '缓速器 · '+(d.retarder?d.retarder+' 级':'关闭')
    case 'manual':
      d.manual=!d.manual
      return d.manual?'手动模式 · [ 降挡 ] 升挡':'自动模式'
    case 'up':case 'down':return changeRange(d,cmd==='up'?1:-1)||'前进挡 '+d.transmission
    case 'work':return requestWork(d,layout)
    case 'repair':return repair(d,layout)
    case 'navigate':
      dispatch(d,layout,d.phase==='outbound'&&d.viaService&&!d.rested)
      return '已导航至本次任务地点'
    case 'rest':
      if(!stopped(d)||d.engine||d.operation||!inRestBay(layout,d))
        return '请在云栖服务区斜列大车位内摆正，停稳挂 P 挡并熄火'
      layout.session.seconds=(layout.session.seconds+1200)%86400
      d.brakeTemp=25+(d.brakeTemp-25)*.28
      d.rested=true
      if(d.phase==='outbound')dispatch(d,layout)
      return '已休息 20 分钟'
  }
  if(!stopped(d)||d.operation)return '请等待作业完成，停稳挂 P 挡后操作'
  if(cmd==='engineFault')cmd='engine'
  if(Object.hasOwn(faults,cmd)){
    if(d.engine)return '请先熄火'
    if(d.fault)return '请先修复当前故障'
    d.fault=cmd;d.checks=d.checked=0
    return '故障演练 · '+faults[cmd]+' · 可下车检查或呼叫救援'
  }
  if(d.phase!=='free')return '接单后不能更改本次任务'
  if(Object.hasOwn(consignments,cmd))d.cargo=cmd
  if(cmd==='via')d.viaService=!d.viaService
  if(['6','12','24','45'].includes(cmd))d.booked=Number(cmd)
}
