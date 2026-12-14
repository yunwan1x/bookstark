import {mirrorRow,mirrorRadius} from './mirror-fit.js'
import {driverPitch} from './display.js'
import {eyePoint,clampPitch} from './eye-pose.js'
import {mirrorShell} from './footprint.js'
import * as T from 'three'
import {rearSpec} from './camera.js'
const V=T.Vector3, Y=new V(0,1,0),rad=Math.PI/180
export const driver=(car,cfg)=>new V().copy(eyePoint(car,cfg))
export function transform(p,v){
  return v.clone().applyAxisAngle(Y,-p.yaw).add(new V(p.x,0,p.z))
}
// Planar mirrors. Coordinates of a physical mirror point are measured in its
// own frame. The reflected eye and that physical point determine the exact ray.
export function mirrorGeometry(p,car,cfg,i){
  const side=i-1
  const C=side?new V(side*(car.w/2+.034),car.h*.674-.003,-.125*car.l+.065):new V(0,car.h*.85,-car.l*.075)
  // On the B17 the imported housing sits farther forward than the generic one.
  if(side&&car.id==='b17'){const shell=mirrorShell(car,side);C.z=shell.z;C.y=shell.y}
  const w=side?.179:.276,h=side?.118:.065
  const eye0=driver(car,{height:0,side:0,seat:0})
  const wide=side && (cfg.mirrorBase?cfg.mirrorBase>0:cfg.convex)
  const aim=new V(side*(wide?.143:(side<0?.064:.029)),side?(wide?-.132:-.092):-.035,1).normalize()
  const n=eye0.sub(C).normalize().add(aim).normalize()
  const [yaw,pitch]=cfg.mirror[i]
  n.applyAxisAngle(Y,yaw*rad)
  const right=Y.clone().cross(n).normalize()
  n.applyAxisAngle(right,-pitch*rad)
  const up=n.clone().cross(right)
  // Translation of the carrier must not secretly re-aim its normal. The
  // neutral angle remains referenced to the estimated installation datum.
  const [dx,dy,dz]=mirrorRow(cfg,i)
  C.set(C.x+dx/1000,C.y+dy/1000,C.z+dz/1000)
  const eye=transform(p,driver(car,cfg)),center=transform(p,C)
  for(const axis of [right,up,n])axis.applyAxisAngle(Y,-p.yaw)
  const distance=eye.clone().sub(center).dot(n)
  const virtual=eye.clone().addScaledVector(n,-2*distance)
  return {center,eye,virtual,n,right,up,w,h,distance,radius:mirrorRadius(cfg,i)}
}
export function mirrorCamera(cam,g){
  // With screen x reversed during compositing, the physical mirror runs
  // from -right to +right. Clip at the glass itself, never behind the glass.
  const {center,virtual,n,right,up,w,h,distance}=g
  const delta=center.clone().sub(virtual)
  const x=-delta.dot(right),y=delta.dot(up)
  cam.position.copy(virtual)
  cam.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right.clone().negate(),up,n.clone().negate()))
  cam.near=distance;cam.far=80
  cam.projectionMatrix.makePerspective(x-w/2,x+w/2,y+h/2,y-h/2,distance,80)
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  cam.updateMatrixWorld()
  return cam
}
// Undistorted camera. Use an asymmetric frustum for an offset principal
// point and non-square pixel pitches. Fish-eye feeds use rear-feed.js.
export function rearCamera(cam,p,car,s=rearSpec(car)){
  const {height,offset,back,aspect,right,down,forward,cx,cy,fx,fy}=s
  const axis=v=>new V(...v).applyAxisAngle(Y,-p.yaw)
  cam.position.copy(transform(p,new V(offset,height,back)))
  cam.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
    axis(right),axis(down).negate(),axis(forward).negate()))
  const n=.045
  cam.fov=2*Math.atan(165/fy)/rad
  cam.near=n;cam.far=80;cam.aspect=aspect
  cam.projectionMatrix.makePerspective(-(cx+.5)*n/fx,(599.5-cx)*n/fx,
    (cy+.5)*n/fy,-(329.5-cy)*n/fy,n,80)
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  cam.updateMatrixWorld()
  return cam
}

// Pinhole used in the driving view, the field preview and the isolated
// foreground regression. Local space +Z points towards the rear bumper.
export function driverCamera(cam,p,car,cfg,aspect){
  const local=driver(car,cfg),eye=transform(p,local)
  const yaw=p.yaw+cfg.look,pitch=driverPitch(car,local,cfg)
  cam.position.copy(eye)
  cam.lookAt(eye.x+Math.sin(yaw),eye.y-Math.tan(pitch),eye.z-Math.cos(yaw))
  cam.aspect=aspect
  cam.fov=2*Math.atan(Math.tan(rad*cfg.fov/2)/aspect)/rad
  cam.near=.045;cam.far=80
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  return cam
}

// Aim at the mirror from the final eye, not the initial eye. With a moving
// neck pivot this is an implicit equation. Iterate in radians and round only
// the final UI setting, so repeated clicks do not accumulate rounding error.
export function lookAtMirror(car,cfg,i){
  const target=mirrorGeometry({x:0,z:0,yaw:0},car,cfg,i).center
  const pose={...cfg,look:0,headPitch:0}
  for(let n=0;n<(cfg.neck?16:1);n++){
    const eye=driver(car,pose),v=target.clone().sub(eye)
    const look=Math.atan2(v.x,-v.z)
    const elevation=Math.atan2(v.y,Math.hypot(v.x,v.z))
    const pitch=driverPitch(car,eye,{...pose,look,headPitch:0})+elevation
    const nextPitch=clampPitch(pitch)
    const delta=Math.hypot(pose.look-look,pose.headPitch-nextPitch)
    pose.look=look
    pose.headPitch=nextPitch
    if(delta<1e-8)break
  }
  return {look:Math.round(pose.look/rad)*rad,headPitch:Math.round(pose.headPitch/rad)*rad}
}
