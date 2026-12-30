import {cars,clamp,rad,move,outline} from './vehicle.js'
import {motion} from './drive.js'

const start={x:-.185,z:-2.88,yaw:0}
const lead=.259,length=3.46
const depth=5.62,bandZ=4.28
export const wall={id:'backWall',label:'后方矮墙',x:0,z:depth+.1195,w:52,l:.239,h:1.04,color:0xb6b1a9}
export const post={id:'guard',label:'右侧防撞柱',x:1.421,z:bandZ,w:.184,l:.184,h:.806,band:.563,color:0x292b2c}
const hatch=cars.golf
export const axleMark=4.10,shortMark=4.70,sedanMark=4.25
const east={id:'east',label:'右侧白车',car:'golf',x:2.834,z:shortMark-(hatch.wb+hatch.front-hatch.rear)/2,
  yaw:0,color:0xe1e2dc,closeRear:true}
const objects=[wall,post,east,{id:'west',car:'b17',label:'左侧远车',x:-5.725,z:2.862,yaw:.02,color:0x6e6b6b}]
const target=[post.x,post.band,post.z-post.l/2]
const goal={
  id:'stripe.face',object:'guard',label:'黑色防撞柱正面的黄条',short:'防撞柱黄条',point:target,
  normal:[0,0,-1],planLabel:'黄条投影',
  intersect(f,p,ray){
    const c=Math.cos(f.yaw),s=Math.sin(f.yaw)
    const z=f.z+s*p.x+c*p.z
    const t=(target[2]-z)/(ray.x*s+ray.z*c)
    const x=f.x+c*(p.x+ray.x*t)-s*(p.z+ray.z*t)
    if(Math.abs(x-post.x)<=post.w/2&&Math.abs(p.y+t*ray.y-post.band)<=.082)return t
  }
}
// Use the same rear-axle curvature history, not the same steering angle.
// The front wheels must compensate for each car's own wheelbase.
function wave(d){return Math.sin(2*Math.PI*clamp((d-lead)/length))}
function rearAt(gain){
  const p={...start,z:start.z+lead}
  const n=1100,car=cars.b17
  for(let i=0;i<n;i++){
    const k=gain*wave(lead+length*(i+.5)/n)
    move(p,car,Math.atan(k*car.wb)*car.ratio/rad,-length/n)
  }
  return p
}
let low=0,high=.21
for(let i=0;i<30;i++){
  const mid=(low+high)/2
  if(rearAt(mid).x>0)high=mid
  else low=mid
}
const loss=start.z+lead+length-rearAt(high).z
export function reversePlan(variant=0){
  // The quiz isolates body length. The hatchback follows the sedan's
  // exact axle trajectory, including the same braking and final position.
  const car=variant===2||variant===3?'golf':'b17',c=cars[car]
  const speed=.375,stopZ=variant===1||variant===2?shortMark:sedanMark
  const total=stopZ-start.z+loss
  // All three pass the common cross-section at exactly sample 744.
  const mark=24.8,acceleration=.72
  const begin=mark-(axleMark-start.z+loss)/speed-acceleration/2
  const stop=begin+total/speed+acceleration
  const path=motion(total,begin,stop,acceleration)
  function drive(t){
    const d=path.at(t),k=high*wave(d)
    return {at:-d,gear:t<5.64||t>=29.25?'P':'R',wheel:Math.atan(k*c.wb)*c.ratio/rad,
      brake:t<begin?1:t<begin+acceleration?1-(t-begin)/acceleration:clamp((t-(stop-acceleration))/acceleration)}
  }
  return {car,start,objects,goal,drive,variant,begin,mark,stop,stopZ,depth,
    turn:path.time(lead),unwind:path.time(lead+length/4),counter:path.time(lead+length/2),
    recentre:path.time(lead+3*length/4),straight:path.time(lead+length),
    obstacles:()=>objects,staticObstacles:true,stopAtContact:true,duration:38}
}
export function tailGap(f,c){
  const far=Math.max(...outline(f,c).map(p=>p[2]))
  return {at:f.z,tail:far,gap:depth-far}
}
