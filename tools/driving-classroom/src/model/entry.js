import {bicycle,speedPlan,steerFor} from './highway.js'
import {cars,ease,outline} from './vehicle.js'
import {headlamp} from './lane.js'

const speed=75/3.6,initial=60/3.6,seconds=4
const plan=speedPlan(initial,speed,seconds)
export const laneWidth=3.75,roadStart=317
const start={x:laneWidth,z:roadStart,yaw:0}
const firstSpeed=98/3.6,nextSpeed=80/3.6
const white={id:'lead',car:'golf',moving:true,closeRear:true,x:0,z:roadStart+62.96,yaw:0,label:'白车',color:0xeae9e1}
const silver={id:'trailing',car:'b17',moving:true,x:0,z:roadStart+122.4,yaw:0,label:'银车',color:0x999e9f}
const objects=[white,silver]
const goal=headlamp(white)
export function traffic(t){
  return objects.map((item,i)=>{
    const speed=i?nextSpeed:firstSpeed,travel=speed*t
    return {...item,z:item.z-travel,speed,travel}
  })
}
export function rampEntry(variant){
  const begin=[18.7,5.6,10.4][variant],span=5.8,end=begin+span
  const offset=steerFor(cars.b17,-laneWidth,span,speed)
  const signals=[[1.93,end+.58,-1]]
  const drive=t=>({...plan(t),wheel:offset(t-begin),gear:'D',brake:0,gas:.185+.33*ease(t/1.47)*ease((4-t)/1.9)})
  return {begin,end,span,start,car:'b17',variant,signals,objects,goal,drive,dynamics:bicycle,traffic,obstacles:f=>f.traffic,
    stopAtContact:true,duration:32}
}
// Signed bumper gap along the road. A negative value is not a collision
// when the two bodies still occupy different lanes.
export function interval(f,car){
  const shape=outline(f,car)
  const z=shape.map(p=>p[2]),x=shape.map(p=>p[0])
  const [lead,following]=f.traffic
  const half=o=>{const a=cars[o.car];return (a.wb+a.front+a.rear)/2}
  const front=Math.min(...z)-lead.z-half(lead)
  const rear=following.z-half(following)-Math.max(...z)
  const behind=lead.z-half(lead)-Math.max(...z)
  const zone=Math.max(...x)<laneWidth/2?2:Math.min(...x)<laneWidth/2?1:0
  return {front,rear,behind,zone,headway:f.speed>0&&front>0?front/f.speed:null,
    followingTime:rear>0?rear/following.speed:null}
}
