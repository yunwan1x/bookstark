// Training sensor. Measure clearance along the selected travel direction
// at the obstacle's height. This can differ from the closest point in 3D.
// In each longitudinal strip the vehicle and obstacle are piecewise linear.
// Their smallest separation occurs at an endpoint or a projected vertex.
import {corners} from './physics.js'
import {frontTires,rearTires} from './footprint.js'
import {section,obstacleContour,isKerb,tyresOnly} from './vehicle-outline.js'
export const sonarRange=1.60
function interval(poly,x){
  let lo=Infinity,hi=-Infinity
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length]
    if(x<Math.min(a.x,b.x)-1e-8||x>Math.max(a.x,b.x)+1e-8)continue
    const dx=b.x-a.x
    if(Math.abs(dx)<1e-8){lo=Math.min(lo,a.z,b.z);hi=Math.max(hi,a.z,b.z)}
    else {const z=a.z+(b.z-a.z)*Math.max(0,Math.min(1,(x-a.x)/dx));lo=Math.min(lo,z);hi=Math.max(hi,z)}
  }
  return [lo,hi]
}
function scan(body,poly,half,best){
  const left=Math.max(-half,Math.min(...poly.map(p=>p.x))),right=Math.min(half,Math.max(...poly.map(p=>p.x)))
  if(left>right)return best
  for(const u of [left,right,...body.map(p=>p.x),...poly.map(p=>p.x)]){
    if(u<left||u>right)continue
    const tip=interval(body,u)[1]
    // A low section can be empty on this side of the car (for example
    // only the front lip of a raised bumper reaches kerb height).
    if(!(tip>=0))continue
    const [near,far]=interval(poly,u)
    if(far>=tip-1e-6)best=Math.min(best,Math.max(0,near-tip))
  }
  return best
}
export function sonarDistance(s,layout,car){
  const sign=s.gear==='D'?1:s.gear==='R'?-1:0
  if(!sign||Math.abs(s.v)>10/3.6||s.gap>sonarRange+1e-8)return Infinity
  const {x,z,yaw=0}=s.pose,sn=Math.sin(yaw),cs=Math.cos(yaw),half=car.w*.47
  const local=p=>({x:(p.x-x)*cs+(p.z-z)*sn,z:sign*((p.x-x)*sn-(p.z-z)*cs)})
  // Only collision solids enter this list. Paint, road arrows and background
  // meshes have no radar return. A car parked alongside is not a nose return.
  let body,best=Infinity
  for(const o of layout.obstacles){
    const q=local(o),delta=(o.yaw||0)-yaw,dc=Math.abs(Math.cos(delta)),ds=Math.abs(Math.sin(delta))
    const stop=tyresOnly(o,car),low=(stop||isKerb(o))&&car.wb
    if(!low&&Math.abs(q.x)>half+(dc*o.w+ds*o.l)/2)continue
    const extent=(ds*o.w+dc*o.l)/2
    if(q.z+extent<(low?0:car.l/2-.7)||q.z-extent>car.l/2+sonarRange)continue
    const ob=obstacleContour(layout,o),poly=(ob.outline||corners(ob)).map(local)
    const lower=low&&!stop&&section(car,s.pose,Math.round(o.h*1000))
    if(lower||stop){
      // A kerb can pass under the bumper and still be in front of a tyre.
      // Use the same horizontal sections as contact, including steering
      // and loaded hub height. These are straight ranges, not arc lengths.
      if(lower)best=scan(lower.outline.map(local),poly,Infinity,best)
      const axle=sign>0?frontTires(s.pose,car,s.wheel||0,o.h):rearTires(s.pose,car,o.h)
      for(const tyre of axle)best=scan(corners(tyre).map(local),poly,Infinity,best)
    }else{
      body??=(section(car,s.pose)?.outline||corners({...s.pose,w:car.w,l:car.l})).map(local)
      best=scan(body,poly,half,best)
    }
  }
  return best<=sonarRange+1e-8?best:Infinity
}

// Repeating cadence while the driver is stationary is an audio clock, not a
// reason to rescan a stationary scene. Practice prop changes replace obstacles.
// The free street reuses the array while pedestrians and cars keep moving.
export function parkingSonar(){
  let last
  return (s,layout,car)=>{
    if(s.gap>sonarRange+1e-8||Math.abs(s.v)>10/3.6)return Infinity
    const {x,z,yaw}=s.pose
    if(!layout.freeDrive&&last&&last.x===x&&last.z===z&&last.yaw===yaw&&last.gear===s.gear&&last.wheel===s.wheel&&
        last.car===car&&last.solids===layout.obstacles)return last.d
    const d=sonarDistance(s,layout,car)
    last={x,z,yaw,gear:s.gear,wheel:s.wheel,car,solids:layout.obstacles,d}
    return d
  }
}
