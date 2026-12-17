import {sideWidth,windscreenDepth} from '../vehicles/front-shell.js'
// Mirrored views, picking and geometric tests use the same car-local eye.
// Distances in metres. +X to the right, +Y up, -Z forward. The two eye
// points and a neck pivot follow the geometric approach in SAE J941/J1050.
// These are adjustable teaching inputs, not an OEM eyellipse or a neck model.
const radians=Math.PI/180
const limit=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
const read=(n,d,lo,hi)=>limit(Number.isFinite(n)?n:d,lo,hi)
export const clampPitch=value=>read(value,0,-40*radians,35*radians)
export function eyePoint(car,cfg){
  let x=-car.w*.21+(cfg.side??0)/100,y=car.eye+(cfg.height??0)/100,z=-.08-(cfg.seat??0)/100
  if(cfg.ride){x+=cfg.ride.x;y+=cfg.ride.y;z+=cfg.ride.z}
  const side=cfg.eyeSide===1?1:cfg.eyeSide===-1?-1:0
  if(!cfg.neck&&!side&&!cfg.binocular)return {x,y,z}
  // The first 75° rotate the neck. For an over-shoulder glance, an
  // additional 60° come from rotating the torso about a second pivot
  // behind the neck. The last 45° are a camera pan only. Travel and
  // pivot distances are illustrative, not anthropometric limits.
  const yaw=cfg.neck?read(cfg.look,0,-135*radians,135*radians):0
  const torso=yaw-limit(yaw,-75*radians,75*radians)
  const pitch=cfg.neck?clampPitch(cfg.headPitch):0
  const depth=read(cfg.neckDepth,10,6,14)/100,drop=read(cfg.neckDrop,8,0,14)/100
  const half=read(cfg.ipd,65,50,76)/2000
  const s=Math.sin(yaw),c=Math.cos(yaw),v=Math.sin(pitch),u=Math.cos(pitch)
  // Rotate (eyeX, drop, -depth) about X, then about -Y. Pivot is behind
  // and below the neutral eye midpoint. IPD stays constant at every angle.
  const reach=depth*u-drop*v
  x+=s*reach+.07*Math.sin(torso)
  y+=depth*v+drop*(u-1)
  z+=depth-c*reach+.07*(1-Math.cos(torso))
  // Keep both camera near planes inside the analytic cabin. At extreme
  // settings translate the pair together rather than shortening the IPD.
  const near=.045,base=.61*car.h,rake=.14*car.l/(.35*car.h)
  const taper=.08*car.w/(.35*car.h)
  y=limit(y,base+near,.946*car.h-.079)
  const span=.45*car.w-taper*(y-base)-.082*Math.hypot(1,taper)-half*Math.abs(c)
  x=limit(x,-span,span)
  z=Math.max(z,-.192*car.l+rake*(y-base)+near*Math.hypot(1,rake)+half*Math.abs(s))
  const outer=Math.abs(x)+half*Math.abs(c)
  z=Math.max(z,windscreenDepth(car,outer,y)+.075*Math.hypot(1,rake)+half*Math.abs(s))
  return {x:x+side*half*c,y,z:z+side*half*s}
}

// A 45 mm near plane can have a corner more than 150 mm from the eye on
// a tall phone. Fit that corner inside the available space by the headliner,
// visors and A/B pillar trim. Preserve depth precision in the neutral pose.
export function driverNear(car,eye,cfg,aspect=cfg.displayAspect||16/9){
  const tan=Math.tan((cfg.fov||96)*radians/2)
  const factor=Math.hypot(1,tan,tan/aspect)
  const roof=.946*car.h-eye.y-.028
  const side=(sideWidth(car,eye.y)-Math.abs(eye.x))*.91-.037
  const glass=(eye.z-windscreenDepth(car,eye.x,eye.y))*.52-.032
  return limit(Math.min(roof,side,glass)/factor,.006,.045)
}
