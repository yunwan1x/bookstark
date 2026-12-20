import {rearOpening,throughRear} from '../cockpit/rear-opening.js'
import {Euler,Quaternion,Vector3} from 'three'
import {fleet} from '../vehicles/fleet.js'
// Geometric point visibility, in metres. +X right, +Z aft in vehicle space.
// One closure per car pose precomputes the cabin, blockers and optical data;
// queries do not allocate vectors or depend on the rendered camera mode.
import {driver,mirrorGeometry} from './optics.js'
import {cabinOcclusion} from '../cockpit/cabin-occlusion.js'
import {screenTest} from '../cockpit/monitor.js'
import {rearSpec,projectRear} from '../camera/camera.js'
import {driverPitch,feedInside} from '../cockpit/display.js'
import {driverNear} from '../camera/eye-pose.js'
import {parkedTrace} from '../scenes/garage/parked-occlusion.js'
import {mirrorWidth} from '../physics/footprint.js'
import {postBlocks,roundPost} from '../physics/vehicle-outline.js'

const modelled=new Set(fleet.map(car=>car.id))
const IDENTITY={x:0,z:0,yaw:0}
const {abs,min,max,cos,sin,tan,sqrt}=Math
const EPS=1e-7
const defaults={
  side:0,seat:0,height:0,fov:96,look:0,headPitch:0,camera:true,
  convex:true,radius:120,mirror:[[0,0],[0,0],[0,0]]
}

// A broad bound for real vehicles and three height ranges for anonymous
// dimension-only examples that don't have a mesh.
function volume(obj,x,z,c,s,w,l,bottom,top) {
  return {obj,x,z,c,s,rx:w/2,rz:l/2,bottom,top,
    x0:x-(abs(c)*w+abs(s)*l)/2,x1:x+(abs(c)*w+abs(s)*l)/2,
    z0:z-(abs(s)*w+abs(c)*l)/2,z1:z+(abs(s)*w+abs(c)*l)/2}
}
function carBoxes(boxes,obj,x,z,c,s) {
  const {w,l,h,suv}=obj
  if(modelled.has(obj.id)){
    const b=volume(obj,x,z,c,s,w+2*mirrorWidth,l,0,h)
    b.parked=true
    boxes.push(b)
    return
  }
  boxes.push(volume(obj,x,z,c,s,w,l,0,h*.62))
  const offset=l*(suv?.125:.10)
  boxes.push(volume(obj,x-s*offset,z+c*offset,c,s,w*.88,l*(suv?.64:.59),h*.62,h*.83))
  boxes.push(volume(obj,x-s*offset,z+c*offset,c,s,w*.77,l*(suv?.53:.42),h*.83,h))
}
function blockers(layout,pose,c,s) {
  const boxes=[]
  const obstacles=new Set([...(layout.obstacles||[]),...(layout.pillars||[]),
    ...(layout.parked||[]),...(layout.props||[]),...(layout.walls||[])])
  for(const obj of obstacles) {
    const dx=obj.x-pose.x,dz=obj.z-pose.z,angle=(obj.yaw||0)-(pose.yaw||0)
    const x=dx*c+dz*s,z=dz*c-dx*s,bc=cos(angle),bs=sin(angle)
    if(obj.wb || layout.parked?.includes(obj))carBoxes(boxes,obj,x,z,bc,bs)
    else{
      const b=volume(obj,x,z,bc,bs,obj.w,obj.l,0,obj.h??3.6)
      b.post=roundPost(obj)
      boxes.push(b)
    }
  }
  return boxes
}
// Intersect the open segment with three slabs of an oriented box. A ray
// touching just the end point can still see the top of the object.
function blocked(boxes,ax,ay,az,x,y,z,ignore){
  const x0=min(ax,x),x1=max(ax,x),z0=min(az,z),z1=max(az,z)
  const y0=min(ay,y),y1=max(ay,y),dx=x-ax,dy=y-ay,dz=z-az
  for(let i=0;i<boxes.length;i++){
    const b=boxes[i]
    if(x1<b.x0||x0>b.x1||z1<b.z0||z0>b.z1||y0>b.top||y1<b.bottom||b.obj===ignore)continue
    const bx=ax-b.x,bz=az-b.z
    let lo=EPS,hi=1-EPS
    const u=bx*b.c+bz*b.s,du=dx*b.c+dz*b.s
    if(abs(du)<1e-12){if(abs(u)>b.rx)continue}
    else {
      const a=(-b.rx-u)/du,d=(b.rx-u)/du
      lo=max(lo,min(a,d));hi=min(hi,max(a,d))
      if(lo>=hi)continue
    }
    const v=bz*b.c-bx*b.s,dv=dz*b.c-dx*b.s
    if(abs(dv)<1e-12){if(abs(v)>b.rz)continue}
    else{
      const a=(-b.rz-v)/dv,d=(b.rz-v)/dv
      lo=max(lo,min(a,d));hi=min(hi,max(a,d))
      if(lo>=hi)continue
    }
    if(abs(dy)>=1e-12){
      const a=(b.bottom-ay)/dy,d=(b.top-ay)/dy
      lo=max(lo,min(a,d));hi=min(hi,max(a,d))
      if(lo>=hi)continue
    }
    if(b.post&&!postBlocks(b.rx,u,v,du,dv,lo,hi))continue
    if(!b.parked)return true
    b.trace??=parkedTrace(b.obj)
    if(b.trace(u,ay,v,du,dy,dv))return true
  }
  return false
}

// The side and windscreen apertures taper towards the roof. These are
// approximations to physical cabin dimensions, independent of the UI artwork.
function directWindow(car,eye,cfg,opening){
  const {w,l,h}=car, ex=eye.x,ey=eye.y,ez=eye.z
  const fx=sin(cfg.look),fz=-cos(cfg.look),limit=tan(cfg.fov*Math.PI/360)
  const pitch=driverPitch(car,eye,cfg),cp=cos(pitch),sp=sin(pitch)
  const aspect=cfg.displayAspect
  // Lateral half-width .45w at .61h and .37w at .96h.
  const taper=.08*w/(.35*h)
  const atEye=.45*w-(ey-.61*h)*taper
  const rake=.14*l/(.35*h)
  const frontZ=-.192*l+(ey-.61*h)*rake
  const rearZ=(car.suv?.412:.354)*l
  const near=driverNear(car,eye,cfg)
  function inFrame(x,y,z){
    const dx=x-ex,dy=y-ey,dz=z-ez
    const f=dx*fx+dz*fz,d=f*cp-dy*sp
    return d>=near&&d<=80&&abs(-dx*fz+dz*fx)<=limit*d&&(!aspect||abs(dy*cp+f*sp)*aspect<=limit*d)
  }
  return {inFrame,pass:(x,y,z)=>{
    const dx=x-ex,dy=y-ey,dz=z-ez
    const forward=dx*fx+dz*fz
    const depth=forward*cp-dy*sp,right=-dx*fz+dz*fx
    if(depth<near||depth>80||abs(right)>limit*depth)return false
    if(aspect){
      const v=.5-aspect*(dy*cp+forward*sp)/(2*depth*limit)
      if(v<0||v>1)return false
    }
    const sign=dx<0?-1:1
    const sideRate=abs(dx)+dy*taper,frontRate=dy*rake-dz
    const side=sideRate>0?(atEye-sign*ex)/sideRate:Infinity
    const front=frontRate>0?(ez-frontZ)/frontRate:Infinity
    const back=dz>0?(rearZ-ez)/dz:Infinity
    const t=min(side,front,back)
    if(t<=0||t>1)return false
    const passY=ey+dy*t,passZ=ez+dz*t
    if(passY>h*.946)return false
    if(t===front){
      const halfWidth=atEye-dy*t*taper
      if(passY<h*.61||abs(ex+t*dx)>halfWidth-.055)return false // A posts
      const xExit=dx?(sign*w/2-ex)/dx:Infinity
      const zExit=dz<0?(-l/2-ez)/dz:Infinity
      return ey+dy*min(xExit,zExit)>=h*.49
    }
    if(t===back)return throughRear(opening,ex,ey,ez,x,y,z)
    if(passY<h*(passZ<.046*l?.62:.65))return false // sills
    if(passZ<frontZ+dy*t*rake+.055)return false // A
    if(abs(passZ-.046*l)<.055)return false // B
    if(passZ>rearZ-.10*l||abs(passZ-.235*l)<.028)return false // rear quarter / C
    return true
  }}
}

// Inverse mirror optics. In local tangent coordinates the planar solution
// intersects the virtual eye ray with the glass. For a sphere, the specular
// normal bisects the two directions from its surface to E (eye) and P (point).
// With the sphere centre as origin, that normal is parallel to
// (1-t) E + t P, where t satisfies t|P-M| = (1-t)|E-M|. Solve this single
// equation by safeguarded Newton iteration instead of sampling a pixel grid.
function reflector(g,cfg,i,obstructed,own,opening,wind,occluded){
  const {n,right:X,up:Y,center:C}=g
  const e=g.eye.clone().sub(C)
  const ex=e.dot(X),ey=e.dot(Y),en=e.dot(n),ed=e.length()
  const radius=g.radius
  const ez=en+radius,EE=ex*ex+ey*ey+ez*ez
  const dir=e.clone().negate().normalize().reflect(n)
  // Bound all reflected directions, including displacement of the ray
  // origin across the aperture, before attempting the spherical solution.
  const r=Math.hypot(g.w,g.h)*.5
  const halfCone=Math.asin(r*1.01/ed)+(radius?2*Math.asin(r/radius):0)
  const cone=cos(halfCone)**2
  return (x,y,z,ignore,hit)=>{
    const a=x-C.x,b=y-C.y,c=z-C.z
    const f=a*dir.x+b*dir.y+c*dir.z+2.02*r
    if(f<=0||f*f<cone*(a*a+b*b+c*c))return false
    const px=a*X.x+b*X.y+c*X.z,py=a*Y.x+b*Y.y+c*Y.z,pn=a*n.x+b*n.y+c*n.z
    let mx,my,mz=0
    if(!radius){
      if(pn<=0)return false
      const t=en/(en+pn)
      mx=ex+(px-ex)*t;my=ey+(py-ey)*t
    }else{
      const pz=pn+radius,PP=px*px+py*py+pz*pz
      if(PP<=radius*radius)return false
      const dot=ex*px+ey*py+ez*pz,D=max(0,EE*PP-dot*dot)
      const pd=sqrt(a*a+b*b+c*c)
      let t=ed/(ed+pd),lo=0,hi=1
      let converged=false
      for(let iter=0;iter<8;iter++){
        const ox=ex+(px-ex)*t,oy=ey+(py-ey)*t,oz=ez+(pz-ez)*t
        const B=sqrt(ox*ox+oy*oy+oz*oz),k=radius/B
        mx=ox*k;my=oy*k;mz=oz*k
        const de=sqrt((ex-mx)**2+(ey-my)**2+(ez-mz)**2)
        const dp=sqrt((px-mx)**2+(py-my)**2+(pz-mz)**2)
        const err=t*dp-(1-t)*de
        if(abs(err)<1e-8){
          if(mz<=0||ex*mx+ey*my+ez*mz<=radius*radius||px*mx+py*my+pz*mz<=radius*radius)return false
          converged=true;break
        }
        const slope=de+dp-radius*t*(1-t)*D/(B*B*B)*(1/de+1/dp)
        if(err>0)hi=t;else lo=t
        const next=t-err/slope
        t=next>lo&&next<hi?next:(lo+hi)*.5
      }
      if(!converged)return false
      mz-=radius
    }
    if(!feedInside(i,.5+mx/g.w,.5-my/g.h))return false
    const ax=C.x+X.x*mx+Y.x*my+n.x*mz,ay=C.y+X.y*mx+Y.y*my+n.y*mz,az=C.z+X.z*mx+Y.z*my+n.z*mz
    if(cfg.currentGaze){
      if(cfg.expand>=0){if(cfg.expand!==i)return false}
      else if(!wind.inFrame(ax,ay,az)||occluded.all(ax,ay,az,i))return false
    }
    if(!own){
      if(occluded.reflection(i,ax,ay,az,x,y,z))return false
    }else if(i===1){
      if(!throughRear(opening,ax,ay,az,x,y,z)||occluded.passenger(ax,ay,az,x,y,z))return false
    }else if(blocked(own,ax,ay,az,x,y,z,null))return false
    if(obstructed(ax,ay,az,x,y,z,ignore))return false
    if(hit){hit.u=.5+mx/g.w;hit.v=.5-my/g.h}
    return true
  }
}

// Keep the single-camera channel methods for marker placement. The optional
// map combines the two actual eye results, never a fictitious midpoint.
export function makeVision(layout,car,pose,config={}){
  const view=singleEye(layout,car,pose,config)
  if(!config.binocular)return view
  const left=config.eyeSide===-1?view:singleEye(layout,car,pose,{...config,eyeSide:-1})
  const right=config.eyeSide===1?view:singleEye(layout,car,pose,{...config,eyeSide:1})
  const union=(x,z,h,ignore)=>{
    const a=left(x,z,h,ignore)
    if(a===1)return 1
    const b=right(x,z,h,ignore)
    return !a?b:!b?a:Math.min(a,b)
  }
  return Object.assign(union,view,{left,right})
}
function singleEye(layout,car,pose,config){
  const cfg={...defaults,...config}
  const c=cos(pose.yaw||0),s=sin(pose.yaw||0),px=pose.x,pz=pose.z
  // Every fleet model has a rendered cabin, including the three cars
  // without a scanned bonnet. Retain the analytic path for dimension-only
  // examples which have no vehicle mesh.
  const boxes=blockers(layout,pose,c,s),own=modelled.has(car.id)?null:[]
  // The optics move with the sprung shell. The obstacle slabs stay upright
  // in the yaw-only frame, so transform both ends back for occlusion tests.
  const sprung=pose.gradeAngle||pose.bankAngle
  const tilt=sprung&&new Quaternion().setFromEuler(new Euler(pose.gradeAngle||0,0,pose.bankAngle||0,'YXZ'))
  const inverse=tilt&&tilt.clone().invert(),from=tilt&&new Vector3(),to=tilt&&new Vector3()
  function obstructed(ax,ay,az,x,y,z,ignore){
    if(!tilt)return blocked(boxes,ax,ay,az,x,y,z,ignore)
    from.set(ax,ay,az).applyQuaternion(tilt)
    to.set(x,y,z).applyQuaternion(tilt)
    return blocked(boxes,from.x,from.y,from.z,to.x,to.y,to.z,ignore)
  }
  if(own)carBoxes(own,car,0,0,1,0)
  const opening=rearOpening(car)
  const eye=driver(car,cfg),wind=directWindow(car,eye,cfg,opening)
  const glass=[0,1,2].map(i=>mirrorGeometry(IDENTITY,car,cfg,i))
  const occluded=cabinOcclusion(car,cfg,eye)
  const mirrors=glass.map((g,i)=>reflector(g,cfg,i,obstructed,own,opening,wind,occluded))
  const shown=cfg.currentGaze&&screenTest(car,(x,y,z)=>wind.inFrame(x,y,z)&&!occluded.wheel(x,y,z))
  const camera=rearSpec(car),sample={}
  function direct(x,y,z,ignore){
    // Use actual trim geometry for a rendered cabin. Applying a second,
    // analytic sill/hood mask here would hide points the camera can see.
    const actual=cfg.currentGaze||!own
    if(actual){
      if((cfg.currentGaze&&cfg.expand>=0)||!wind.inFrame(x,y,z))return false
    }else if(!wind.pass(x,y,z))return false
    if(obstructed(eye.x,eye.y,eye.z,x,y,z,ignore))return false
    return actual?!occluded.all(x,y,z):!occluded.passenger(eye.x,eye.y,eye.z,x,y,z)
  }
  function mirror(x,y,z,ignore){
    for(let i=0;i<3;i++)if(mirrors[i](x,y,z,ignore))return i
    return -1
  }
  function rear(x,y,z,ignore){
    if(!cfg.camera||z<=camera.back)return false
    const {u,v,clipDepth}=projectRear(camera,x,y,z,sample)
    if(!(clipDepth>=.045&&clipDepth<=80&&u>=0&&u<=1&&v>=0&&v<=1))return false
    if(cfg.currentGaze&&(cfg.expand>=0?cfg.expand!==3:!shown(u,v)))return false
    return !obstructed(camera.offset,camera.height,camera.back,x,y,z,ignore)
  }
  function kind(a,h,b,ignoreObstacle){
    if(direct(a,h,b,ignoreObstacle))return 1
    if(mirror(a,h,b,ignoreObstacle)!==-1)return 2
    if(rear(a,h,b,ignoreObstacle))return 3
    return 0
  }
  function world(fn){
    return (x,z,h=0,ignore=null,hit)=>{
      const a=(x-px)*c+(z-pz)*s,b=(z-pz)*c-(x-px)*s
      if(fn===kind&&abs(a)<car.w/2&&abs(b)<car.l/2)return 0
      if(!tilt)return fn(a,h,b,ignore,hit)
      to.set(a,h,b).applyQuaternion(inverse)
      return fn(to.x,to.y,to.z,ignore,hit)
    }
  }
  const see=world(kind)
  see.eyeHeight=tilt?from.copy(eye).applyQuaternion(tilt).y:eye.y
  see.direct=world(direct)
  see.mirror=world(mirror)
  see.mirrorViews=mirrors.map(world)
  see.reflection=(i,x,z,h=0,ignore=null)=>{
    const frame={i}
    return see.mirrorViews[i](x,z,h,ignore,frame)?frame:null
  }
  see.rearDisplay=(x,z,h=0)=>{
    return see.rear(x,z,h)?{...sample}:null
  }
  see.rear=world(rear)
  return see
}
