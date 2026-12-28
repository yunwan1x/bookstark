import {mirrorRow,mirrorRadius} from './mirror-fit.js'
import {driverPitch} from '../cockpit/display.js'
import {eyePoint,clampPitch,driverNear} from '../camera/eye-pose.js'
import {mirrorShell,doorMirrorPose} from '../physics/footprint.js'
import * as T from 'three'
import {rearSpec} from '../camera/camera.js'
import {clearOrbit,fitOrbit} from './orbit-clearance.js'
import {tunnels} from '../scenes/free/valley.js'
const V=T.Vector3, X=new V(1,0,0), Y=new V(0,1,0), Z=new V(0,0,1),rad=Math.PI/180
export function orient(v,p){
  if(p.bankAngle)v.applyAxisAngle(Z,p.bankAngle)
  if(p.gradeAngle)v.applyAxisAngle(X,p.gradeAngle)
  return v.applyAxisAngle(Y,-p.yaw)
}
export const driver=(car,cfg)=>new V().copy(eyePoint(car,cfg))
export function transform(p,v){
  return orient(v.clone(),p).add(new V(p.x,p.gradeAngle===undefined?0:p.y,p.z))
}
// The ordinary 12 m chase arm crosses the boarding hall on the door side.
// Move the camera along the public side of the columns, below the canopy,
// then frame the two ends of the body by their angles from that position.
function platformView(view,p,car,stations,aspect){
  const {eye,aim}=view
  let fov=Math.max(66,Math.min(91,aspect*49))
  for(const stop of stations||[]){
    if(Math.abs((p.y||0)-stop.y)>2)continue
    const c=Math.cos(stop.yaw),s=Math.sin(stop.yaw)
    const along=s*(p.x-stop.x)-c*(p.z-stop.z)
    const edge=Math.min(along+49,(stop.weigh?80:49)-along)
    if(edge<=0)continue
    const fade=Math.min(1,edge/12)
    const clip=(c*(eye.x-stop.x)+s*(eye.z-stop.z)-5.07)*fade*fade*(3-2*fade)
    if(clip<=0)continue
    eye.x-=c*clip
    eye.z-=s*clip
    const blend=Math.min(1,clip/1.75)
    eye.y-=Math.max(0,eye.y-stop.y-4.17)*blend
    const target=Math.atan2(p.x-eye.x,p.z-eye.z)
    const u=Math.cos(p.yaw),v=Math.sin(p.yaw)
    let left=0,right=0
    for(const a of [-1,1])for(const b of [-1,1]){
      const dx=p.x-eye.x+a*u*car.w/2-b*v*car.l/2
      const dz=p.z-eye.z+a*v*car.w/2+b*u*car.l/2
      const delta=Math.atan2(dx,dz)-target
      const angle=Math.atan2(Math.sin(delta),Math.cos(delta))
      left=Math.min(left,angle)
      right=Math.max(right,angle)
    }
    const angle=target+(left+right)/2
    const span=Math.hypot(p.x-eye.x,p.z-eye.z)
    aim.lerp(new V(eye.x+span*Math.sin(angle),(p.y||0)+car.h*.47,eye.z+span*Math.cos(angle)),blend)
    fov+=Math.max(0,Math.min(129,(right-left)*180/Math.PI+8)-fov)*blend
    break
  }
  view.fov=fov
  return view
}
// The orbit is in the vehicle's tangent plane. Rotating the heading first
// would move the camera above or below that plane when climbing a grade.
export function roadOrbit(p,orbit,car,traffic,info,aspect=1,low=false,layout){
  const c=Math.cos(orbit),s=Math.sin(orbit)
  const point=(d,h)=>transform(p,new V(d*s,h,-d*c))
  const coach=car.id==='citybus'
  const reach=coach?Math.max(12,9.4/aspect):car.l*.5+5.85
  const fade=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
  let lift=0,clear=reach,bore=0
  // The live free world has traffic in layout.obstacles already. The
  // traffic-only API also works without its spatial index or streets.
  if(traffic&&!layout){
    // Project tall vehicles onto and across the actual orbit bearing. Lift
    // before the windscreen reaches the lens, then settle as it clears.
    const dx=-Math.sin(p.yaw+orbit),dz=Math.cos(p.yaw+orbit)
    for(const o of traffic){
      if(o.kind!=='traffic'||o.h<2.04||Math.abs(o.y-p.y)>2.4)continue
      const x=o.x-p.x,z=o.z-p.z,along=x*dx+z*dz
      if(along<0)continue
      const angle=o.yaw-p.yaw-orbit,a=Math.abs(Math.cos(angle)),b=Math.abs(Math.sin(angle))
      const edge=along-(a*o.l+b*o.w)*.5
      const side=Math.abs(x*dz-z*dx)-(b*o.l+a*o.w)*.5
      const weight=fade((reach+4.5-edge)/4.5)*fade((1.22-side)/1.03)*fade((o.h-2.04)/.69)
      lift=Math.max(lift,weight*Math.min(4.55,o.h+.56))
      clear=Math.min(clear,reach+(Math.max(.05,edge-.36)-reach)*weight)
    }
  }
  const blend=Math.min(lift/3.8,1)
  const baseHeight=coach?(low?2.82:5.7):2.58
  let back=reach-1.26*blend,height=baseHeight+lift,look=2.85-1.16*blend
  let slide
  if(info?.road.kind==='highway')for(const [id,a,z] of tunnels){
    if(info.road.id!==id)continue
    // Ease in before the far end of the orbit reaches either portal.
    // Keep the lens in this bore, including when a truck behind would
    // normally lift it above the vault. Shorten the arm on that bearing.
    const mix=fade((Math.min(info.s-a,z-info.s)+reach+13)/12)
    if(!mix)continue
    bore=mix
    const bearing=orient(new V(-s,0,c),p)
    const lateral=(bearing.x*Math.cos(info.yaw)+bearing.z*Math.sin(info.yaw))*Math.sign(info.offset)
    const lane=Math.abs(info.offset)
    const room=(lateral>0?(layout?8.57:8.84)-lane:lane-.89)/Math.max(.001,Math.abs(lateral))
    // Round the approach to the side wall. At a shallow bearing a
    // hard min can retract a long coach arm by metres in one degree.
    const free=Math.min(back,clear)
    const span=Math.max(.05,layout&&room>0?free*room/Math.hypot(free,room):Math.min(room,free))
    let ratio=span/back
    if(layout){
      // Preserve travel along the bore. Squeezing the whole arm would
      // swing the lens over the roof almost immediately at the kerb.
      const axis=new V(Math.sin(info.yaw),0,-Math.cos(info.yaw))
      const normal=orient(new V(0,1,0),p)
      axis.y=-(normal.x*axis.x+normal.z*axis.z)/normal.y
      axis.normalize()
      const along=bearing.dot(axis)
      slide=axis.multiplyScalar((free-span)*along*Math.abs(along)*mix)
      ratio=bearing.clone().multiplyScalar(span).add(slide).length()/back
    }
    height+=(Math.min(4.89,height+(1-ratio)*Math.max(2.28,car.h))-height)*mix
    look*=1+(ratio-1)*mix
    back+=(span-back)*mix
  }
  const view={eye:point(-back,height),aim:coach?transform(p,new V(0,1.56,-1.65)):point(look,1.07),
          up:point(0,1).sub(point(0,0)).normalize()}
  if(slide)view.eye.add(slide)
  if(layout&&bore&&(coach||car.heavy)){
    const tuck=fade((1-back/reach)*1.7)*bore
    view.aim.lerp(point(0,car.h*.55),tuck)
  }
  if(layout&&!coach&&!car.heavy)view.eye.y-=.46*(low?1:fade((-p.y-.4)/1.2))
  if(layout)clearOrbit(view,p,car,layout,info,bore)
  if(car.heavy)platformView(view,p,car,info?.road.stations,aspect)
  return layout?fitOrbit(view,p,car,aspect):view
}
// The dedicated highway and city lessons use a moving local origin and
// supply the rendered vehicle stream directly, without a street index.
export function trainingOrbit(p,orbit,car,traffic,aspect,city){
  const view=roadOrbit(p,orbit,car)
  // Leave room for the signal heads while retaining the normal chase
  // framing whenever the camera arm is clear.
  if(city)view.aim.addScaledVector(view.up,.66*Math.min(1,1.95/aspect))
  const obstacles=[]
  for(const o of traffic){
    if(o.visibility===0||!(o.h>2.04)||Math.abs(o.y-p.y)>2.5)continue
    const {x,y,z,yaw,w,l,h}=o,dx=x-p.x,dz=z-p.z
    const range=car.l*.5+5.85+.5*(l+w)+11
    if(Math.abs(dx)>range||Math.abs(dz)>range)continue
    // Anticipate a passing cab before it crosses a side-on camera arm.
    // Ease only along the other vehicle's path. Longitudinal views keep
    // the measured gap and a parallel truck cannot push a rear view up.
    const c=Math.cos(yaw),s=Math.sin(yaw),cross=Math.sin(yaw-p.yaw-orbit)
    const gap=Math.max(0,Math.abs(dx*s-dz*c)-.5*l)
    const adjacent=Math.min(1,Math.max(0,(Math.abs(dx*c+dz*s)-w*.5)/car.w))
    const lead=adjacent*cross*cross*Math.min(8,.82*gap)
    obstacles.push({x,y,z,yaw,w,l:l+2*lead,h})
  }
  if(obstacles.length){
    const {x,y,z}=view.eye
    clearOrbit(view,p,car,{obstacles},null,0)
    if(view.eye.x!==x||view.eye.y!==y||view.eye.z!==z)fitOrbit(view,p,car,aspect)
  }
  return view
}

// Planar mirrors. Coordinates of a physical mirror point are measured in its
// own frame. The reflected eye and that physical point determine the exact ray.
export function mirrorGeometry(p,car,cfg,i){
  const side=i-1
  const {y,z}=doorMirrorPose(car)
  const C=side?new V(side*(car.w/2+.034),y-.003,z+.065):new V(0,car.h*.85,-car.l*.075)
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
  for(const axis of [right,up,n])orient(axis,p)
  const distance=eye.clone().sub(center).dot(n)
  const virtual=eye.clone().addScaledVector(n,-2*distance)
  return {center,eye,virtual,n,right,up,w,h,distance,radius:mirrorRadius(cfg,i)}
}
// The kerb preset is tied to a point beside the rear tyre in vehicle space,
// not to a particular obstacle. It cannot "track" a kerb through a wall.
// The bisector of eye and desired reflected direction is the normal at
// the pole of either a spherical or flat glass. Obey the actuator stops.
export function kerbMirror(car,cfg){
  const zero={x:0,z:0,yaw:0}
  const mirror=cfg.mirror.map(row=>row.slice())
  mirror[2]=[0,0]
  const {eye,center,n}=mirrorGeometry(zero,car,{...cfg,mirror},2)
  const point=new V(car.w*.5+.36,.16,car.l/2-car.rear)
  const pole=eye.sub(center).normalize().add(point.sub(center).normalize()).normalize()
  const angle=v=>Math.atan2(v.x,v.z)
  const stop=a=>T.MathUtils.clamp(a/rad,-12,12)
  const yaw=stop(angle(pole)-angle(n))
  const pitch=stop(Math.asin(pole.y)-Math.asin(n.y))
  mirror[2]=[yaw,Math.min(pitch,cfg.mirror[2][1])]
  return mirror
}
export function mirrorCamera(cam,g,far=80){
  // With screen x reversed during compositing, the physical mirror runs
  // from -right to +right. Clip at the glass itself, never behind the glass.
  const {center,virtual,n,right,up,w,h,distance}=g
  const delta=center.clone().sub(virtual)
  const x=-delta.dot(right),y=delta.dot(up)
  cam.position.copy(virtual)
  cam.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right.clone().negate(),up,n.clone().negate()))
  cam.near=distance;cam.far=far
  cam.projectionMatrix.makePerspective(x-w/2,x+w/2,y+h/2,y-h/2,distance,far)
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  cam.updateMatrixWorld()
  return cam
}
// Undistorted camera. Use an asymmetric frustum for an offset principal
// point and non-square pixel pitches. Fish-eye feeds use rear-feed.js.
export function rearCamera(cam,p,car,s=rearSpec(car)){
  const {height,offset,back,aspect,right,down,forward,cx,cy,fx,fy}=s
  const axis=v=>orient(new V(...v),p)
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
  cam.up.copy(Y)
  if(p.gradeAngle||p.bankAngle){
    orient(cam.up,p)
    const forward=new V(Math.sin(cfg.look),-Math.tan(pitch),-Math.cos(cfg.look))
    cam.lookAt(transform(p,forward.add(local)))
  }else cam.lookAt(eye.x+Math.sin(yaw),eye.y-Math.tan(pitch),eye.z-Math.cos(yaw))
  cam.aspect=aspect
  cam.fov=2*Math.atan(Math.tan(rad*cfg.fov/2)/aspect)/rad
  cam.near=driverNear(car,local,cfg,aspect);cam.far=cfg.travelRange||(cfg.highway?1700:80)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  return cam
}

// Aim at the mirror from the final eye, not the initial eye. With a moving
// neck pivot this is an implicit equation. Iterate in radians and round only
// the final UI setting, so repeated clicks do not accumulate rounding error.
export function lookAtMirror(car,cfg,i){
  return lookAtCabinPoint(car,cfg,mirrorGeometry({x:0,z:0,yaw:0},car,cfg,i).center)
}
export function lookAtCabinPoint(car,cfg,target){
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
