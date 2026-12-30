import {Vector3,Matrix4,Quaternion} from 'three'
import {rad,inverse,local,cars} from './vehicle.js'
const V=Vector3
const UP=new V(0,1,0)
export const seat=[-.363,1.204,-1.302]
export const hub=[-.362,.884,-1.827]
export const tilt=-.384
export const eyeAt=(options={})=>new V(seat[0]+(options.eyeX||0),seat[1]+(options.eyeY||0),seat[2]+(options.eyeZ||0))
export const mirrors=['left','right','center']
// Road driving uses less downward tilt than parking. Apply the user’s
// adjustment relative to a fixed calibration for the entire lesson.
export function glassOptions(course,options={}){
  if(!course.glass)return options
  return {...options,mirrorPitch:(course.glass.mirrorPitch||0)+(options.mirrorPitch||0),
    mirrorYaw:(course.glass.mirrorYaw||0)+(options.mirrorYaw||0)}
}
export function mirror(side='right',options={}) {
  const s=side==='right'?1:-1, inside=side==='center'
  const center=inside?new V(0,1.27,-1.852):new V(.956*s,1.057,-1.991)
  const yaw=(inside?0:s*10.1)*rad,pitch=(inside?-2.3:-11.7)*rad
  const axis=new V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
  // An adjustment rotates the glass, moving the eye never moves the mirror.
  const n=seatVector().sub(center).normalize().add(axis).normalize()
  if(!inside)n.applyAxisAngle(UP,s*(options.mirrorYaw||0)*rad)
  const right=UP.clone().cross(n).normalize()
  if(!inside)n.applyAxisAngle(right,-(options.mirrorPitch||0)*rad)
  const up=n.clone().cross(right)
  const orientation=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right,up,n))
  return {side,eye:eyeAt(options),center,n,right,up,orientation,
    r:inside?Infinity:1.09,w:inside?.234:.193,h:inside?.063:.115,round:inside?.011:.035}
}
const seatVector=()=>new V(...seat)
export function lensPoint(g,u,v) {
  const x=(u-.5)*g.w,y=(.5-v)*g.h
  const a=g.right.clone().multiplyScalar(x).addScaledVector(g.up,y)
  const sag=Number.isFinite(g.r)?- (x*x+y*y)/(g.r+Math.sqrt(g.r*g.r-x*x-y*y)):0
  const p=g.center.clone().add(a).addScaledVector(g.n,sag)
  const n=g.n.clone().multiplyScalar(1+sag/g.r).addScaledVector(a,1/g.r)
  const ray=p.clone().sub(g.eye).normalize().reflect(n)
  return {p,n,ray}
}
export function aperture(g,u,v) {
  const a=Math.abs(u-.5)*g.w,b=Math.abs(v-.5)*g.h
  return Math.hypot(Math.max(0,a-g.w/2+g.round),Math.max(0,b-g.h/2+g.round))<=g.round
}
// Solve specular reflection by making the bisector of the incident and
// outgoing unit directions coincide with the local surface normal.
export function reflectPoint(g,target) {
  const f=(x,y)=>{
    const {p,n}=lensPoint(g,x,y)
    const d=target.clone().sub(p).normalize().add(g.eye.clone().sub(p).normalize()).normalize().sub(n)
    return [d.dot(g.right),d.dot(g.up)]
  }
  let u=.5,v=.5
  for(let i=0;i<9;i++){
    const [x,y]=f(u,v)
    if(Math.hypot(x,y)<1e-10)break
    const h=1e-5,[a,b]=f(u+h,v),[c,d]=f(u,v+h)
    const det=(a-x)*(d-y)-(b-y)*(c-x)
    if(Math.abs(det)<1e-16)return null
    u-=h*(x*d-y*c)/det; v-=h*(y*a-x*b)/det
    if(u<-.7||u>1.7||v<-.7||v>1.7)return null
  }
  if(!aperture(g,u,v))return null
  const {p,ray}=lensPoint(g,u,v),to=target.clone().sub(p)
  if(ray.dot(to)<=0||ray.clone().cross(to).length()>.0001)return null
  return {u,v,p,ray}
}
// Slab test against extruded world boxes. Transparent windows are not
// treated as solid. The rendered geometry supplies the final depth test.
export function intersects(start,end,center,size,yaw=0){
  const s=start.clone().sub(center).applyAxisAngle(UP,yaw)
  const v=end.clone().sub(start).applyAxisAngle(UP,yaw)
  let a=.0001,b=.9999
  for(const k of ['x','y','z']){
    if(Math.abs(v[k])<1e-9){if(Math.abs(s[k])>size[k]/2)return false;continue}
    const m=(-size[k]/2-s[k])/v[k],n=(size[k]/2-s[k])/v[k]
    a=Math.max(a,Math.min(m,n));b=Math.min(b,Math.max(m,n))
    if(a>b)return false
  }
  return true
}
export function occluded(p,car,start,end,objects,ignore){
  if(intersects(start,end,new V(0,.57,(car.rear-car.wb-car.front)/2),
    new V(car.width-.04,.85,car.rear+car.wb+car.front-.08)))return true
  const world=p.pitch?(pt=>new V(...local(p,pt.x,pt.z,pt.y))):null
  const a=world?world(start):null,b=world?world(end):null
  for(const o of objects){
    if(o.id===ignore||o.ghost||o.noOcclusion)continue
    const c=cars[o.car],h=o.h??(c?1.22:3.6)
    if(world){
      if(intersects(a,b,new V(o.x,h/2+(o.y||0),o.z),new V(c?.width??o.w,h,c?c.wb+c.front+c.rear:o.l),o.yaw))return true
      continue
    }
    const pos=new V(...inverse(p,[o.x,h/2+(o.y||0),o.z]))
    if(intersects(start,end,pos,new V(c?.width??o.w,h,c?c.wb+c.front+c.rear:o.l), (o.yaw||0)-p.yaw))return true
  }
  return false
}
export function reflectedGoal(course,p,g,goal=course.goal) {
  const lookup=typeof goal.point==='function'?goal.point(p):goal.point
  const target=new V(...inverse(p,lookup))
  const point=reflectPoint(g,target)
  if(!point||occluded(p,course.car,point.p,target,course.obstacles(p),goal.object))return null
  if(g.clear&&!g.clear(point.p,point.ray))return null
  const world=new V(...local(p,point.p.x,point.p.z,point.p.y))
  if(goal.normal&&new V(...goal.normal).dot(world.clone().sub(new V(...lookup)))<=0)return null
  return {...point,world}
}

// Both the low-GPU mirror diagram and the rendered mirror use the same
// outgoing ray. A physical target can accept any point on its surface.
export function goalRay(course,f,p,ray){
  const goal=course.goal
  const point=typeof goal.point==='function'?goal.point(f):goal.point
  const distance=goal.intersect?goal.intersect(f,p,ray):(point[1]-(f.y||0)-p.y)/ray.y
  if(!(distance>0&&Number.isFinite(distance)))return false
  return !occluded(f,course.car,p,p.clone().addScaledVector(ray,distance),course.obstacles(f),goal.object)
}
