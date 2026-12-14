// Camera position is independent of driver vision and all driving physics.
// Clip the eye-centre segment in the obstacle's coordinate system. A small
// allowance keeps the camera's near plane out of parked cars and pillars.
import {mirrors} from './footprint.js'
export function freeRay(pose,dx,dz,box,margin=.17){
  const c=Math.cos(box.yaw||0),s=Math.sin(box.yaw||0)
  const x=pose.x-box.x,z=pose.z-box.z
  let lo=0,hi=Infinity
  for(const [p,v,r] of [[x*c+z*s,dx*c+dz*s,box.w/2+margin],[z*c-x*s,dz*c-dx*s,box.l/2+margin]]){
    if(Math.abs(v)<1e-10){
      if(Math.abs(p)>r)return Infinity
      continue
    }
    const a=(-r-p)/v,b=(r-p)/v
    lo=Math.max(lo,Math.min(a,b))
    hi=Math.min(hi,Math.max(a,b))
    if(lo>hi)return Infinity
  }
  return lo
}

// Prefer a clear line along the requested azimuth. In a tight bay the
// observation point may have to move to the open end of the aisle.
export function streetCamera(pose,car,layout,orbit,aspect){
  const obstacles=layout.obstacles.flatMap(b=>b.wb?[b,...mirrors(b)]:[b])
  const radius=Math.hypot(car.w/2+.14,car.l/2)
  const desired=radius*2.35,minimum=radius+.85
  let best=null
  // Never teleport to the other end of the vehicle when a gap closes.
  // Allow at most 42 degrees of panning compensation, then switch to the map-height view.
  for(let i=0;i<=14;i++){
    const delta=Math.ceil(i/2)*Math.PI/30*(i%2?1:-1)
    const a=pose.yaw+orbit+delta,dx=-Math.sin(a),dz=Math.cos(a)
    let d=desired
    for(const ob of obstacles){
      d=Math.min(d,freeRay(pose,dx,dz,ob))
      if(d<minimum)break
    }
    if(d<minimum)continue
    const cost=Math.abs(delta)+.36*(desired-d)
    if(!best||cost<best.cost){
      const fit=2*Math.asin(Math.min(.94,radius/d))*180/Math.PI
      best={x:pose.x+d*dx,z:pose.z+d*dz,height:1.03,d,cost,delta,
        fov:Math.min(102,Math.max(56,fit+5,2*Math.atan(.39*aspect)*180/Math.PI))}
    }
    if(best&&Math.abs(delta)>=best.cost)break
  }
  return best
}

// Rotation order matters. Rotate about the rolling axle first, then steer
// that axle in the car frame. Imported local GLBs only expose steering pivots.
export function updateWheels(model,angles,state){
  const {left,right,rearLeft,rearRight,signal}=model.userData
  if(rearLeft&&rearRight){
    const spin=state.roll
    left.rotation.set(spin?.[0]||0,-angles.left,0,'YXZ')
    right.rotation.set(spin?.[1]||0,-angles.right,0,'YXZ')
    rearLeft.rotation.x=spin?.[2]||0
    rearRight.rotation.x=spin?.[3]||0
  }else{
    left.rotation.y=-angles.left
    right.rotation.y=-angles.right
  }
  signal?.(state.gear==='R',!!state.braking)
}
