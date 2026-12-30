import {aperture,lensPoint,reflectedGoal} from './optics.js'
import {cars} from './vehicle.js'

// A point on the near lamp, then rays over the whole curved glass.
// Only report whether rays can reach the other vehicle's envelope.
// The rectangle includes empty space near the rounded corners.
const tables=new WeakMap()
function sample(g){
  const key=[...g.eye.toArray(),...g.n.toArray()].join(',')
  const saved=tables.get(g)
  if(saved?.key===key)return saved.samples
  const samples=[]
  for(let i=0;i<=48;i++)for(let j=0;j<=24;j++){
    const u=i/48,v=j/24
    if(!aperture(g,u,v))continue
    const {p,ray}=lensPoint(g,u,v)
    if(!g.clear||g.clear(p,ray))samples.push({x:p.x,y:p.y,z:p.z,u:ray.x,v:1/ray.y,w:ray.z})
  }
  tables.set(g,{key,samples})
  return samples
}
export function fieldCheck(course,f,g){
  const observed=f.traffic.find(o=>o.id===course.goal.object)
  const car=cars[observed.car],width=car.width/2,depth=(car.wb+car.front+car.rear)/2
  if(reflectedGoal(course,f,g))return 2
  const relative=f.yaw-observed.yaw,c=Math.cos(relative),s=Math.sin(relative)
  const dx=f.x-observed.x,dz=f.z-observed.z,cs=Math.cos(observed.yaw),sn=Math.sin(observed.yaw)
  const right=dx*cs+dz*sn,back=-dx*sn+dz*cs
  for(const r of sample(g)){
    const x=right+c*r.x-s*r.z,z=back+s*r.x+c*r.z
    const u=1/(c*r.u-s*r.w),w=1/(s*r.u+c*r.w)
    const x1=(-width-x)*u,x2=(width-x)*u,z1=(-depth-z)*w,z2=(depth-z)*w
    const t=Math.max(0,Math.min(x1,x2),Math.min(z1,z2))
    if(t<=Math.min(Math.max(x1,x2),Math.max(z1,z2),(r.v<0?-r.y:car.height-r.y)*r.v))return 1
  }
  return 0
}
