import {finishCockpit} from './trim.js'
import {plates} from './plates.js'
import {indicators} from './indicators.js'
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
    // The detailed tyre was authored for the sedan. Preserve the wheel
    // centre of the other car and its measured rolling circumference.
    if(c.id==='golf')axle.scale.set(c.tire/cars.b17.tire,c.radius/cars.b17.radius,c.radius/cars.b17.radius)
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
  const wheels=wheelSet(vehicle,c,find,!!spec.moving)
  if(spec.moving){
    base.userData.drive=state=>{
      base.position.set(state.x,state.y||0,state.z)
      base.rotation.set(state.pitch||0,-state.yaw,0,'YXZ')
      for(let j=0;j<4;j++){
        wheels[j].root.rotation.y=-(state.front?.[j]||0)
        wheels[j].tread.rotation.x=(state.roll?.[j]??-state.travel/c.radius)*(j%2?1:-1)
      }
    }
  }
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
  const wheels=wheelSet(hero,course.externalCar?cars.b17:course.car,find,true)
  const park=group(root,'Stationary'),far=group(root,'Surroundings')
  const traffic=course.objects.some(o=>o.moving&&o.car)?group(root,'Traffic'):null
  const localObjects=new Map()
  for(const o of course.objects)if(o.car)localObjects.set(o.id,parked(o.moving?traffic:park,o,find))
  for(const o of course.surroundings?.(course.frames[0])??background(course))parked(far,{...o,closeRear:o.id==='rear2'},find)
  const garage=course.outdoor?group(null,'Street'):building.getObjectByName('Garage').clone()
  for(const o of course.objects)if(o.kind==='pier'){
    const column=building.getObjectByName('SparePier').clone()
    column.name='Post_'+o.id
    column.position.set(o.x,0,o.z)
    column.rotation.y=-(o.yaw||0)
    garage.add(column)
    localObjects.set(o.id,column)
  }
  root.add(garage)
  const ceiling=course.outdoor?group(garage,'Canopies'):garage.getObjectByName('Ceiling')
  const animated=[hero,...wheels.flatMap(w=>[w.root,w.tread])]
  const rig=createRig(hero,find,animated)
  const lights={}
  hero.getObjectByName('Lamps').traverse(o=>{
    if(o.isMesh){o.material=o.material.clone();lights[o.material.name]=o.material}
  })
  const blink=course.signals&&indicators(hero)
  const original=hero.children.slice()
  const alt=course.externalCar
  const alternate=alt&&parked(hero,{x:0,z:0,yaw:0,moving:true,closeRear:true,...alt},find)
  const translation=alt&&(cars[alt.car].wb+cars[alt.car].front-cars[alt.car].rear)*.5
  let useOther=false
  function setFrame(f){
    if(alternate){
      const active=f.model===alt.car
      // Only the comparison cameras can display the alternate exterior.
      // Keep the calibrated driver's eye and mirrors on the main car.
      if(active!==useOther)for(const child of original)child.visible=!active
      useOther=alternate.visible=active
      if(active)alternate.userData.drive({...f,x:0,z:-translation,yaw:0})
    }
    rig.apply(f)
    if(blink)blink(f)
    hero.position.set(f.x,f.y||0,f.z);hero.rotation.set(f.pitch||0,-f.yaw,0,'YXZ')
    for(let j=0;j<4;j++){
      wheels[j].root.rotation.y=-(f.front[j]||0)
      wheels[j].tread.rotation.x=f.roll[j]*(j%2?1:-1)
    }
    lights.Brake.emissiveIntensity=.09+4*T.MathUtils.smoothstep(f.brake,.025,.146)
    hero.updateMatrixWorld()
    if(traffic){
      for(const obj of f.traffic)localObjects.get(obj.id).userData.drive(obj)
      traffic.updateMatrixWorld()
    }
  }
  setFrame(course.frames[0])
  return {course,root,rig,hero,alternate,park,traffic,far,wheels,ceiling,garage,mounts,animated,localObjects,setFrame}
}
