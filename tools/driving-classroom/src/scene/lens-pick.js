import {Vector3 as V} from 'three'
import {rad} from '../model/vehicle.js'
import {aperture,lensPoint,reflectedGoal,occluded} from '../model/optics.js'
import {viewOf} from './cameras.js'

// Work in the vehicle frame so a video plate, a live mirror and the
// no-GPU software illustration all accept the same physical sight line.
// The projection uses the driver's eye and the director's mirror FOV.
export function lensProjection(id,opt,g,w=16,h=9){
  const vz=g.center.clone().sub(g.eye).normalize()
  const vx=vz.clone().cross(new V(0,1,0)).normalize(),vy=vx.clone().cross(vz)
  const fov=viewOf({x:0,z:0,yaw:0},id,opt).fov*rad
  const k=h/2/Math.tan(fov/2)
  const center=g.eye.clone().sub(g.center)
  function cast(x,y){
    const d=vz.clone().multiplyScalar(k).addScaledVector(vx,(x-.5)*w).addScaledVector(vy,(.5-y)*h).normalize()
    let t
    if(Number.isFinite(g.r)){
      const delta=center.clone().addScaledVector(g.n,g.r),m=delta.dot(d)
      const b=m*m-delta.lengthSq()+g.r*g.r
      if(b<0)return null
      t=-m-Math.sqrt(b)
    }else t=-center.dot(g.n)/d.dot(g.n)
    const a=center.clone().addScaledVector(d,t)
    const u=.5+a.dot(g.right)/g.w,v=.5-a.dot(g.up)/g.h
    if(t<=0||!aperture(g,u,v))return null
    const hit=lensPoint(g,u,v)
    return g.clear&&!g.clear(hit.p,hit.ray)?null:hit
  }
  const project=point=>{
    const q=point.clone().sub(g.eye),distance=q.dot(vz)
    const x=.5+k*q.dot(vx)/(distance*w),y=.5-k*q.dot(vy)/(distance*h)
    return {x,y,visible:distance>0&&x>=0&&x<=1&&y>=0&&y<=1}
  }
  return {cast,project}
}

export function lensPick(course,f,g,m,expected){
  const point=typeof course.goal.point==='function'?course.goal.point(f):course.goal.point
  const hit=reflectedGoal(course,f,g)
  const mark=hit?m.project(hit.p):null
  // For rendered shots the sealed frame record is an independent gate.
  // No point is selectable if the shot or visibility disagrees with us.
  if(expected!==undefined&&mark&&(!expected||
    Math.hypot((mark.x-expected[0])*1920,(mark.y-expected[1])*1080)>1)){
    mark.visible=false
  }
  const canPick=(x,y)=>{
    if(!mark?.visible)return false
    const q=m.cast(x,y)
    if(!q)return false
    const {p,ray}=q
    const d=(point[1]-(f.y||0)-p.y)/ray.y
    return d>0&&Number.isFinite(d)&&!occluded(f,course.car,p,p.clone().addScaledVector(ray,d),course.obstacles(f),course.goal.object)
  }
  return {mark,canPick}
}
