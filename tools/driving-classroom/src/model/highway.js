// Smooth lane change on level dry pavement. Vehicle +right is clockwise
// yaw, speed u is positive along the body and v lateral at the CG.
// Distances and the exported pose use the midpoint of the rear axle.
import {FPS,rad,clamp,steering} from './vehicle.js'

export const inertia={mass:1340,iz:2270,a:1.10,cf:80000,cr:88000}
export function speedPlan(initial,cruise,seconds){
  const change=cruise-initial
  // Raised-cosine onset and release of acceleration. The primitive is
  // used in tests and for subsequent drives with the same timing.
  return t=>{
    const k=clamp(t/seconds)
    return {u:initial+change*(.5-.5*Math.cos(k*Math.PI)),
      at:initial*t+change*(seconds*(k-Math.sin(Math.PI*k)/Math.PI)*.5+Math.max(0,t-seconds))}
  }
}
export function bicycle(car,origin,drive,params=inertia){
  const {mass,iz,a,cf,cr}=params,b=car.wb-a
  // CG: x,z,heading,v,yaw rate. Then accumulated rear-axle distance
  // and four independently integrated contact-surface rolling angles.
  const y=new Float64Array([origin.x+b*Math.sin(origin.yaw),origin.z-b*Math.cos(origin.yaw),origin.yaw,0,0,0,0,0,0,0])
  const [k1,k2,k3,k4,temp]=Array.from({length:5},()=>new Float64Array(y.length))
  function rate(t,Y,D){
    const {u,wheel}=drive(t)
    const delta=wheel*rad/car.ratio
    const c=Math.cos(Y[2]),s=Math.sin(Y[2]),v=Y[3],r=Y[4]
    const front=v+a*r,rear=v-b*r
    const forceFront=cf*(delta-front/u),forceRear=-cr*rear/u
    D[0]=u*s+v*c
    D[1]=-u*c+v*s
    D[2]=r
    D[3]=(forceFront+forceRear)/mass-u*r
    D[4]=(a*forceFront-b*forceRear)/iz
    D[5]=Math.hypot(u,rear)
    const angles=steering(car,wheel).front
    for(let j=0;j<4;j++){
      const d=angles[j]||0
      const x=(j%2-.5)*(j<2?car.tf:car.tr)
      D[j+6]=-((u-r*x)*Math.cos(d)+(j<2?front:rear)*Math.sin(d))/car.radius
    }
  }
  function stage(increment,h){
    for(let k=0;k<y.length;k++)temp[k]=y[k]+h*increment[k]
    return temp
  }
  function advance(t,h){
    rate(t,y,k1)
    rate(t+h*.5,stage(k1,h*.5),k2)
    rate(t+h*.5,stage(k2,h*.5),k3)
    rate(t+h,stage(k3,h),k4)
    for(let i=0;i<y.length;i++)y[i]+=h/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i])
  }
  function frame(p,i){
    const steps=12,dt=1/(FPS*steps)
    for(let j=0;j<steps;j++)advance(((i-1)*steps+j)*dt,dt)
    p.x=y[0]-b*Math.sin(y[2])
    p.z=y[1]+b*Math.cos(y[2])
    p.yaw=y[2];p.lateral=y[3];p.yawRate=y[4]
    p.traveled=y[5]
    p.speed=Math.hypot(drive(i/FPS).u,y[3]-b*y[4])
    for(let k=0;k<4;k++)p.roll[k]=y[k+6]
  }
  return {frame,advance,y}
}
function pulse(t,span){
  if(t<=0||t>=span)return 0
  return (t<span*.5?1:-1)*Math.sin(2*Math.PI*t/span)**2
}
// Equal opposite steering pulses at steady speed. Solve for displacement
// after the yaw and side-slip transient has decayed. No pose keyframes.
const peaks=new Map()
export function steerFor(car,offset,span,u){
  const key=[car.id,car.wb,car.ratio,offset,span,u].join('/')
  if(!peaks.has(key)){
    let wheelDeg=offset*4*car.wb*car.ratio/(rad*(span*u)**2)
    for(let j=0;j<4;j++){
      const drive=t=>({wheel:wheelDeg*pulse(t,span),u})
      const model=bicycle(car,{x:0,z:0,yaw:0},drive)
      for(let i=0;i<(span+3)*90;i++)model.advance(i/90,1/90)
      if(Math.abs(model.y[0]-offset)<1e-8)break
      wheelDeg*=offset/model.y[0]
    }
    if(!Number.isFinite(wheelDeg)||Math.abs(wheelDeg)>car.lock)throw Error('steering outside the calibrated range')
    peaks.set(key,wheelDeg)
  }
  const peak=peaks.get(key)
  return t=>peak*pulse(t,span)
}
