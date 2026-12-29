import {finishCockpit} from './trim.js'
import {plates} from './plates.js'
import {createRig} from './rig.js'
import * as T from 'three'
import {cars,rad} from '../model/vehicle.js'
import {mirrors,mirror,hub,tilt} from '../model/optics.js'
export const vec=(...a)=>new T.Vector3(...a)
export function group(parent,name){
  const g=new T.Group();g.name=name;parent?.add(g);return g
}
const cachePaint=new Map()
function paint(color,template){
  if(!cachePaint.has(color)){
    const m=template.clone()
    m.color.setHex(color);m.name='Enamel_'+color.toString(16)
    cachePaint.set(color,m)
  }
  return cachePaint.get(color)
}
export function wheelSet(base,c,find,hero=false){
  return [[-c.tf/2,-c.wb],[c.tf/2,-c.wb],[-c.tr/2,0],[c.tr/2,0]].map(([x,z],j)=>{
    const root=group(base,hero?'Upright'+j:'StaticHub')
    root.position.set(x,c.radius,z)
    const axle=group(root,'Axle')
    if(x<0)axle.rotation.y=Math.PI
    const tread=((!hero&&find('StaticWheel'))||find('Tread')).clone()
    tread.name=hero?'Spin'+j:'ParkedTire'
    axle.add(tread)
    if(hero)axle.add(find('Knuckle').clone())
    return {root,tread}
  })
}
function parked(world,spec,find){
  const {car,x,z,yaw,color}=spec,c=cars[car]
  const base=group(world,'Parked_'+spec.id)
  base.position.set(x,0,z);base.rotation.y=-yaw
  const vehicle=group(base,'Coachwork')
  vehicle.position.z=(c.wb+c.front-c.rear)/2
  const body=find(car==='golf'?'Golf':'Sedan').clone()
  const exterior=car==='golf'&&spec.closeRear?find('HatchFinish'):null
  body.traverse(o=>{
    if(!o.isMesh)return
    if(exterior){
      const panel=exterior.getObjectByName(o.name.replace('Golf_','HatchFinish_'))
      if(panel)o.geometry=panel.geometry
    }
    if(o.material.name==='Enamel')o.material=paint(color,o.material)
  })
  vehicle.add(body)
  plates(vehicle,spec.id,car)
  wheelSet(vehicle,c,find)
  return base
}
const colors=[0x454449,0xf2eee6,0x4e6875,0xc5b29e,0xf9f8f2,0x742c23,0x4e5865,0xb6bdc3]
export function background(course){
  return [[-2,1],[-3,0],[3,1],[4,1],[5,0],[-5,1],[-7,1],[7,1],[2,0]].map(([k,n],i)=>({
    id:'rear'+i,car:n?'golf':'b17',x:k*2.64+.044*Math.sin(k),z:2.78+.09*Math.cos(k),yaw:([3,-3].includes(k)?Math.PI:0)+.028*Math.sin(i),color:k===2?0x64292b:colors[(i+1)%8]
  })).concat([-6,-5,-4,-2,-1,0,4,6].map((k,i)=>({
    id:'far'+i,car:i%3?'b17':'golf',x:.46+2.64*k,z:-8.115+.12*Math.sin(i),yaw:i%3?Math.PI+.032*Math.cos(i):.013,color:colors[(i+4)%8]
  }))).filter(o=>!course?.omit?.includes(o.id))
}
export function adjustGlass(mount,side,orientation){
  const carrier=mount.getObjectByName('Carrier_'+side)
  if(!carrier)throw Error('Missing adjustable glass '+side)
  carrier.quaternion.copy(mount.quaternion).invert().multiply(orientation)
  carrier.updateMatrixWorld(true)
}
export function buildStage(library,building,course,options={}){
  const root=group(null,'Classroom'),hero=group(root,'Hero')
  const find=n=>library.getObjectByName(n)
  const shell=find('Body').clone(),cab=find('Cabin').clone()
  finishCockpit(cab)
  hero.add(shell,cab,find('Lamps').clone())
  plates(hero,'coach-b17')
  const mounts={}
  for(const id of mirrors){
    const glass=find('Mount_'+id).clone()
    glass.quaternion.copy(mirror(id).orientation)
    adjustGlass(glass,id,mirror(id,options).orientation)
    mounts[id]=glass
    hero.add(glass)
    if(id!=='center'){
      // Seat the serviceable stalk at the bottom of the fixed cap.
      // This offset is in body coordinates. Never move it with the pane.
      const arm=find('Arm_'+id).clone()
      arm.position.add(vec(0,-.022,-.017))
      hero.add(arm)
    }
  }
  const wheels=wheelSet(hero,course.car,find,true)
  const park=group(root,'Stationary'),far=group(root,'Surroundings')
  const localObjects=new Map()
  for(const o of course.objects)if(o.car)localObjects.set(o.id,parked(park,o,find))
  for(const o of background(course))parked(far,{...o,closeRear:o.id==='rear2'},find)
  const garage=building.getObjectByName('Garage').clone()
  for(const o of course.objects)if(o.kind==='pier'){
    const column=building.getObjectByName('SparePier').clone()
    column.name='Post_'+o.id
    column.position.set(o.x,0,o.z)
    column.rotation.y=-(o.yaw||0)
    garage.add(column)
    localObjects.set(o.id,column)
  }
  root.add(garage)
  const ceiling=garage.getObjectByName('Ceiling')
  const animated=[hero,...wheels.flatMap(w=>[w.root,w.tread])]
  const rig=createRig(hero,find,animated)
  const lights={}
  hero.getObjectByName('Lamps').traverse(o=>{
    if(o.isMesh){o.material=o.material.clone();lights[o.material.name]=o.material}
  })
  function setFrame(f){
    rig.apply(f)
    hero.position.set(f.x,f.y||0,f.z);hero.rotation.y=-f.yaw
    for(let j=0;j<4;j++){
      wheels[j].root.rotation.y=-(f.front[j]||0)
      wheels[j].tread.rotation.x=f.roll[j]*(j%2?1:-1)
    }
    lights.Reverse.emissiveIntensity=f.gear==='R'?2:0
    lights.Brake.emissiveIntensity=.09+4*f.brake
    hero.updateMatrixWorld()
  }
  setFrame(course.frames[0])
  return {course,root,rig,hero,park,far,wheels,ceiling,garage,mounts,animated,localObjects,setFrame}
}
