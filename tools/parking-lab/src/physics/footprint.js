import {wheelLoad} from './tire-load.js'
import { angles } from './physics.js'

// Bounds of the mirror shells in mods/*.bin, measured after unpacking.
// Rows give z min/max and y min/max in metres at the original dimensions.
// Exclude body trim extending less than 5 mm beyond the nominal side panels.
// A dimensions edit stretches the mesh in z and y, but not its overhang in x.
const imported = {
  su7:  [4.997,1.440, [-.681,-.476,.921,1.096], [-.681,-.476,.920,1.096]],
  golf: [4.296,1.471, [-.664,-.470,.923,1.066], [-.662,-.470,.923,1.066]],
  b17:  [4.610,1.495, [-.823,-.682,.973,1.116], [-.830,-.689,.973,1.116]]
}

export const mirrorWidth = .1355
// Chassis limits measured from the side glass pivot in optics.js. The fixed
// housing and the outer end of the door pedestal share these with the mesh.
export const housingFront = .135
export const housingVertical = .068
export const carrierRim = .0065
const pivotOffset = .034
const carrierReach = mirrorWidth-pivotOffset
const trimRotation = Math.acos(Math.cos(12*Math.PI/180)**2)
const aimCone = Math.atan(Math.hypot(.143,.132))
const envelopes=new WeakMap()

// Optical and exterior models share the door mounting point. The DM-i
// places its pod forward and above the generic compact sedan location.
export function doorMirrorPose({id,h=1.48,l}){
  return id==='sealdmi'?{y:h*.704,z:-.144*l}:{y:h*.674,z:-.125*l}
}

function shellEnvelope(car,side) {
  // Include the curved front cap and the two cells of the truck mirror.
  if(car.heavy==='coach')return Object.freeze({x:side*1.373,y:2.843,z:-5.8,w:.212,l:.51,h:.698})
  if(car.heavy==='stake')return Object.freeze({x:side*1.39,y:2.359,z:-5.565,w:.214,l:.289,h:.945})
  if(car.id==='citybus')return Object.freeze({x:side*1.385,y:2.296,z:-5.215,w:.24,l:.245,h:.888})
  const {w,l,h=1.48} = car
  const row = imported[car.id]
  const {y,z}=doorMirrorPose(car),dmi=car.id==='sealdmi'
  const [z0,z1,y0,y1] = row ? row[side<0?2:3]
    : [z-(dmi?.142:.066),z+(dmi?.102:.067),y-(dmi?.095:.078),y+(dmi?.081:.067)]
  const sz = row ? l/row[0] : 1, sy = row ? h/row[1] : 1
  let front=z0*sz,back=z1*sz,low=y0*sy,high=y1*sy
  // Keep the exterior model and the entire adjustment range in ONE static
  // box. Turning the glass cannot move a parked car or change its clearance.
  // B17 uses the imported housing centre as its optical datum and is parked
  // only. Undimensioned scenery also has no rendered driver-side assembly.
  if(car.id!=='b17'&&Number.isFinite(car.eye)){
    const cy=y-.003,cz=z+.065
    // For unit directions E (pivot to neutral eye) and A (rearward aim),
    // their bisector's angle to +Z is at most (angle E + angle A) / 2.
    // Yaw and pitch move the normal at most acos(cos(yaw)*cos(pitch)).
    // A tangent carrier of radius r then projects at most r*sin(tilt)
    // towards the rear. Add 1 mm for the raised edge of the seal.
    const eyeCone=Math.atan2(Math.hypot(.21*w+side*(w/2+pivotOffset),car.eye-cy),-.08-cz)
    const tilt=Math.min(Math.PI/2,(eyeCone+aimCone)/2+trimRotation)
    front=Math.min(front,cz-housingFront)
    back=Math.max(back,cz+carrierReach*Math.sin(tilt)+.001)
    // The two door pedestal rings crossing the panel have their lowest
    // vertices 22 and 31 mm above the 0.62 h shoulder line.
    low=Math.min(low,cy-housingVertical,.62*h+.022)
    high=Math.max(high,cy+housingVertical)
  }
  return Object.freeze({x:side*(w+mirrorWidth)/2,y:(low+high)/2,z:(front+back)/2,
    w:mirrorWidth,l:back-front,h:high-low})
}

// Sweeps query both shells on every substep. Recompute if a calibration
// editor changes the car in place, even when the object identity is stable.
export function mirrorShell(car,side) {
  let e=envelopes.get(car)
  const {w,l,h,id,eye}=car
  if(!e||e.w!==w||e.l!==l||e.h!==h||e.id!==id||e.eye!==eye){
    e={w,l,h,id,eye,left:shellEnvelope(car,-1),right:shellEnvelope(car,1)}
    envelopes.set(car,e)
  }
  return side<0?e.left:e.right
}

function place(pose,box) {
  const yaw = pose.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw)
  return {...box,x:pose.x+c*box.x-s*box.z,z:pose.z+s*box.x+c*box.z,yaw:yaw+(box.yaw||0)}
}

export function mirrors(pose,car=pose) {
  return [-1,1].map(side=>place(pose,{...mirrorShell(car,side),part:side<0?'左后视镜':'右后视镜'}))
}

export const tireRadius = car => car.tireRadius || (car.suv?.355:.32)
// Rows run from nose to tail. The kinematic rear axle can be midway
// between the two real contacts on a tandem truck.
export const axleStation=(car,row)=>car.axles?-car.axles[row]:car.rear-car.l*.5+(row?0:car.wb)
export function axleTrack(car,row){
  const track=car.track??car.w-.25
  return row<(car.steering??1)?track:car.rearTrack??track
}

export function tireWidth(car,rear=false) {
  const size = rear ? car.rearTyre || car.tyre : car.tyre
  return size ? parseFloat(size)/1000 : tireRadius(car)*.67
}

// A tyre is a vertical circular wheel, approximated as a cylinder. The
// longitudinal extent at a low post is the chord cut by the top of the post.
export function frontTires(pose,car,wheel,height=Infinity) {
  const r = tireRadius(car), w = tireWidth(car)
  const l = 2*Math.sqrt(Math.max(0,r*r-Math.max(0,wheelLoad(car).hub-height)**2))
  const {left,right} = angles(car,wheel)
  const boxes=[-1,1].map(side=>place(pose,{
    x:side*car.track/2,z:car.l/2-car.rear-car.wb,w,l,
    yaw:side<0?left:right,part:side<0?'左前轮':'右前轮'
  }))
  if(car.heavy&&car.steering===2){
    const a=angles(car,wheel,1)
    for(const side of [-1,1])boxes.push(place(pose,{x:side*car.track/2,z:car.axles[1],w,l,
      yaw:side<0?a.left:a.right,part:side<0?'左第二前轮':'右第二前轮'}))
  }
  return boxes
}

export function rearTires(pose,car,height=Infinity) {
  const r=tireRadius(car),w=tireWidth(car,true)
  const l=2*Math.sqrt(Math.max(0,r*r-Math.max(0,wheelLoad(car,true).hub-height)**2))
  if(car.heavy){
    const boxes=[]
    for(let i=car.steering;i<car.axles.length;i++)for(const side of [-1,1])for(const offset of [-.153,.153]){
      boxes.push(place(pose,{x:side*(car.rearTrack/2+offset),z:car.axles[i],w,l,
        part:(side<0?'左':'右')+'第'+(i+1)+'轴'+(offset<0?'内胎':'外胎')}))
    }
    return boxes
  }
  return [-1,1].map(side=>place(pose,{x:side*(car.rearTrack??car.track)/2,
    z:car.l/2-car.rear,w,l,part:side<0?'左后轮':'右后轮'}))
}

// In the external view the narrow tracks mark wheel centres and mirror tips,
// while the normal parking guides still show the four body corners.
export function referenceTracks(poses,car){
  const front=car.l/2-car.rear-car.wb,back=car.l/2-car.rear
  const points=[]
  for(const side of [-1,1]){
    if(car.heavy){
      for(const [i,z] of car.axles.entries()){
        if(i<car.steering)points.push({x:side*car.track/2,z})
        else for(const offset of [-.153,.153])points.push({x:side*(car.rearTrack/2+offset),z})
      }
    }else points.push({x:side*car.track/2,z:front},{x:side*(car.rearTrack??car.track)/2,z:back})
  }
  for(const side of [-1,1]){
    const shell=mirrorShell(car,side)
    points.push({x:shell.x+side*shell.w/2,z:shell.z})
  }
  return points.map(({x,z})=>poses.map(p=>{
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
    return {x:p.x+c*x-s*z,z:p.z+s*x+c*z}
  }))
}
