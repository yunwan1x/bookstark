import {nearest} from './motor.js'
import {convexGap} from './vehicle-outline.js'
import {corners,curvature} from './physics.js'
import {sonarDistance,sonarRange} from './parking-sonar.js'

// Keep the axial sensor's longer range. Add short-range corner and side
// clearance using the same tyre sections, housings and posts as the solver.
export function zoneReading(s,layout,car){
  const dir=s.gear==='D'?1:s.gear==='R'?-1:0
  if(!dir||s.gap>sonarRange+1e-8||Math.abs(s.v)>10/3.6)return null
  const axial=sonarDistance(s,layout,car)
  let best=Number.isFinite(axial)?{label:dir>0?'前方':'后方',distance:axial}:null
  if(s.gap>.45)return best
  const {x,z,yaw=0}=s.pose,sn=Math.sin(yaw),cs=Math.cos(yaw)
  for(const o of layout.obstacles){
    const dx=o.x-x,dz=o.z-z,r=(o.w+o.l)*.5+.65
    if(!o.outline&&(Math.abs(dx*cs+dz*sn)>car.w*.5+r||Math.abs(dx*sn-dz*cs)>car.l*.5+r))continue
    const report={}
    const distance=nearest(s.pose,layout,car,report,s.wheel,[o])
    if(distance>.45||best&&distance>best.distance+1e-8)continue
    if(o.kind==='wheelStop'){
      // A trailing axle already seated on a stop is moving away from it.
      const tyre=report.a
      if(dir*((tyre.x-x)*sn-(tyre.z-z)*cs)>0)best={label:dir>0?'前轮限位器':'后轮限位器',distance}
      continue
    }
    const {a,b}=report,pair=[{},{}]
    convexGap(a.outline||corners(a),b.outline||corners(b),null,pair)
    const p=pair[0],u=(p.x-x)*cs+(p.z-z)*sn,f=(p.x-x)*sn-(p.z-z)*cs
    if(Math.abs(u)<car.w*.27)continue
    const side=u<0?'左':'右'
    const end=Math.abs(f)>car.l*.34
    // On the trailing end, warn only if the corner is actually sweeping
    // towards this obstacle. The velocity per metre of rear-axle travel
    // is (k * forwardFromAxle, 1 - k * right) in car coordinates.
    const swing=end&&f*dir<0
    if(swing){
      const k=curvature(car,s.wheel||0)
      const dx=pair[1].x-p.x,dz=pair[1].z-p.z
      const lateral=dir*k*(f+car.l/2-car.rear)
      const closing=lateral*(dx*cs+dz*sn)+dir*(1-k*u)*(dx*sn-dz*cs)
      if(!(lateral*u>0&&closing>.02*distance))continue
    }
    if(!end&&distance>.25)continue
    const label=a.part?.includes('后视镜')?side+'镜':side+(end?(f>0?'前角':'后角'):'侧')+(swing?'外摆':'')
    best={label,distance}
  }
  return best
}

export function parkingZones(){
  let last
  return (s,layout,car)=>{
    const {x,z,yaw}=s.pose
    if(!layout.freeDrive&&last&&last.layout===layout&&last.gap===s.gap&&last.x===x&&last.z===z&&last.yaw===yaw&&last.wheel===s.wheel&&
        last.gear===s.gear&&last.solids===layout.obstacles&&last.car===car&&
        last.mirrors===layout.includeMirrors&&last.fast===(Math.abs(s.v)>10/3.6))return last.reading
    const reading=zoneReading(s,layout,car)
    last={layout,gap:s.gap,x,z,yaw,wheel:s.wheel,gear:s.gear,solids:layout.obstacles,car,
      mirrors:layout.includeMirrors,fast:Math.abs(s.v)>10/3.6,reading}
    return reading
  }
}
