import {axisFov,horizonLift} from '../cockpit/display.js'
import {humanSettings} from '../controls/human-profile.js'
import {retiredName} from '../controls/drivers.js'
import {seatLimits} from '../controls/seat-limits.js'
import {geometryKey} from '../physics/dimensions.js'
import {nearest} from '../physics/motor.js'
import {assess,corners} from '../physics/physics.js'

// Compare the scene that was actually built. A training prop is movable and
// restored with the vehicle, so it is deliberately excluded from the layout.
const version=2
const box=o=>[o.id,o.name,o.x,o.z,o.yaw,o.w,o.l,o.h,o.color]
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export function courseKey({layout,car,localCars}) {
  const ids=new Set([car.id,...layout.parked.map(o=>o.id)])
  const models=[...ids].sort().flatMap(id=>{
    const model=localCars?.get(id)
    return model?[[id,model.userData?.markId??model.uuid]]:[]
  })
  return JSON.stringify([version,car.id,car.steeringMap??null,models,layout.includeMirrors,
    box(layout.target),layout.bays.map(box),layout.obstacles.filter(o=>!layout.props?.includes(o)).map(box),
    ...(car.tireLoad||car.rearLens?[car.tireLoad,car.rearLens]:[])])
}

export function driver({height,seat,side,fov,mirror,convex,radius,look,headPitch=0,cut,camera,...other}) {
  return {...humanSettings(other),height,seat,side,fov,mirror:mirror.map(a=>a.slice()),convex,radius,look,headPitch,cut,camera}
}

export function courseProblem(m,api) {
  if(retiredName(m.vehicle))return '此车型已暂停试驾。记录保留，仅供对照。'
  if(!m.layoutKey||!m.frame||m.driver.cut==null||m.driver.camera==null)return '旧版记录缺少场地或视角信息，仅供对照。请重新取点。'
  if(m.course!==api.index||m.vehicle!==api.car.name)return '切回记录的场景和车型后可重练。'
  if(m.geometry!==geometryKey(api.car))return '恢复记录时的车辆尺寸和转向参数后可重练。'
  const {min,max}=seatLimits(api.car)
  if(!Number.isFinite(m.driver.height)||m.driver.height<min||m.driver.height>max)return '记录的坐高超出本车座舱范围，仅供对照。请重新取点。'
  if(m.layoutKey!==courseKey(api))return '场地、邻车或车模有变化。请恢复取点时的车辆标定、邻车筛选和本地模型。'
  return ''
}

export function changes(m,{s,config:c,dipped}) {
  const d=m.driver,items=[]
  if(!same(m.s.prop?box(m.s.prop):null,s.prop?box(s.prop):null))items.push('障碍')
  if(d.height!==c.height||d.side!==c.side||d.seat!==c.seat)items.push('坐姿')
  if(d.look!==c.look||(d.headPitch||0)!==(c.headPitch||0))items.push('转头角度')
  const {mirrorFit:oldFit,...oldEyes}=humanSettings(d),{mirrorFit:newFit,...newEyes}=humanSettings(c)
  if(!same(oldEyes,newEyes))items.push('眼点模式')
  if(d.fov!==c.fov)items.push('视场')
  // A stored UV refers to the active glass. Older captures always used
  // the undipped mirror, even when taken with automatic dip enabled.
  const dipChanged=m.frame?.i===2&&!!(d.autoDip&&m.s.gear==='R')!==(dipped??!!(c.autoDip&&s.gear==='R'))
  if(dipChanged||d.convex!==c.convex||d.radius!==c.radius||!same(d.mirror,c.mirror)||!same(oldFit,newFit))items.push('镜面')
  if(d.cut!==c.cut)items.push('观察高度')
  if(d.camera!==c.camera)items.push('后摄')
  return items
}

// The user explicitly chooses the outside reference. A 2D tap alone cannot
// identify which object or painted line is being compared to the mirror rim.
export function targets({s,layout}) {
  const {parked,pillars,bays}=layout
  const target=layout.slot||layout.target
  const choices=[]
  function add(id,name,object,point=object){choices.push({id,name,object,point})}
  if(s.prop)add('prop',s.prop.name,s.prop)
  add('bay:'+target.id,target.id+' 号车位中心',target)
  corners(target).forEach((p,i)=>add('bay:'+target.id+':'+i,
    target.id+' 号位'+['左前角','右前角','右后角','左后角'][i],p))
  // A driver aligns the visible corner at the bay mouth. Report its
  // position relative to the driver, but clearance to the entire obstacle.
  const gate=new Set()
  if(layout.kind && layout.kind!=='normal'){
    const side=layout.side, mouth=target.z-side*target.l/2
    for(const o of [...pillars,...(layout.walls||[])]){
      const offset=o.x-target.x
      if(Math.abs(o.z-mouth)>o.l/2+1e-8||Math.abs(offset)>target.w/2+o.w/2+1e-8)continue
      gate.add(o)
      const point={x:o.x-Math.sign(offset)*o.w/2,z:o.z-side*o.l/2}
      const name=target.id+' 号位'+(side*offset>0?'右':'左')+'侧'
      if(pillars.includes(o))add('pillar:'+(pillars.indexOf(o)+1),name+'柱角',o,point)
      else add('wall:'+(layout.walls.indexOf(o)+1),name+'墙角',o,point)
    }
  }
  const near=o=>Math.hypot(s.pose.x-o.x,s.pose.z-o.z)
  for(const o of parked.slice().sort((a,b)=>near(a)-near(b)).slice(0,4)){
    const id=bays.find(b=>b.x===o.x&&b.z===o.z)?.id
    add('car:'+id,id+' 号位 · '+o.name,o)
  }
  for(const o of pillars.filter(o=>!gate.has(o)).sort((a,b)=>near(a)-near(b)).slice(0,2)){
    const id=pillars.indexOf(o)+1
    add('pillar:'+id,'立柱 '+id+' · 距车心 '+near(o).toFixed(1)+' m',o)
  }
  return choices
}

export function reference(api,target) {
  const {s,layout,car}=api,{id,name,object}=target
  const {x,z}=target.point||object
  const err=assess(s.pose,car,layout.target)
  const dx=x-s.pose.x,dz=z-s.pose.z,c=Math.cos(s.pose.yaw),u=Math.sin(s.pose.yaw)
  const right=dx*c+dz*u,forward=dx*u-dz*c
  const gap=id.startsWith('bay:')?null:nearest(s.pose,{...layout,obstacles:[object]},car,null,s.wheel)
  return {id,name,x,z,right,forward,gap,bay:layout.target.id,lateral:err.lateral,
    longitudinal:err.longitudinal,angle:err.angle}
}

export function landmark(api,point,frame,target) {
  const {car,index,s,config}=api
  const {pose,wheel,gear,hit,prop}=s
  const eyes=driver(config)
  // Restore the preference only for a right-mirror pick. Recompute the
  // downward tilt from the recorded eye and the raw, saved calibration.
  if(frame.i===2)eyes.autoDip=!!config.autoDip
  const models=[...new Set([car,...api.layout.parked].filter(o=>api.localCars?.has(o.id)).map(o=>o.name))]
  return {course:index,vehicle:car.name,geometry:geometryKey(car),layoutKey:courseKey(api),
    models,steeringMap:car.steeringMap?structuredClone(car.steeringMap):null,
    modsOnly:config.modsOnly,point,frame,axisFov,lift:horizonLift(config),reference:reference(api,target),driver:eyes,
    s:{pose:{...pose},wheel,gear,hit,roll:s.roll?.slice(),contact:hit&&s.contact?{...s.contact}:undefined,v:0,hold:true,prop:prop?{...prop}:null,gap:nearest(pose,api.layout,car,null,wheel)}}
}
