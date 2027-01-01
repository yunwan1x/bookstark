// Camera position is independent of driver vision and all driving physics.
// Clip the eye-centre segment in the obstacle's coordinate system. A small
// allowance keeps the camera's near plane out of parked cars and pillars.
import {litSignals} from './turn-indicators.js'
import {mirrors} from '../physics/footprint.js'
import {alleyLines} from '../scenes/garage/alley-lines.js'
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

// A stationary walk-around detail. Try several lines of sight to the
// actual contact and never look through a wall or the neighbouring car.
export function damageCamera(pose,mark,obstacles,orbit=0){
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  const x=pose.x+c*mark.x-s*mark.z,z=pose.z+s*mark.x+c*mark.z
  const aim={x,z,y:(pose.y||0)+mark.y-.025}
  const angle=pose.yaw+Math.atan2(mark.nz,mark.nx)
  const distance=mark.mirror?1.04:1.94
  let best=null
  // At a rounded shoulder include both adjoining panels. A drag can
  // still move to either side, within the visible half-space.
  const preferred=(Math.abs(mark.nz)>.7?-.32:.32)*(Math.sign(mark.x*mark.z)||1)
  const requested=Math.max(-1.05,Math.min(1.05,preferred+orbit))
  for(const turn of [requested,0,.32,-.32,.63,-.63,.94,-.94]){
    const dx=Math.cos(angle+turn),dz=Math.sin(angle+turn)
    let d=distance
    for(const b of obstacles){
      if((b.h??2)<mark.y-.06)continue
      d=Math.min(d,freeRay(aim,dx,dz,b,.12))
      if(d<.65)break
    }
    const score=d-.55*Math.abs(requested-turn)
    if(d>=.65&&(!best||score>best.score)){
      best={aim,eye:{x:x+dx*d,y:aim.y+.24*d,z:z+dz*d},score,d}
      if(d===distance&&turn===requested)break
    }
  }
  return best
}

// Test the bay and car in the same pinhole as the high B2 camera.
// A pillar beside the aisle may cover the bumper even when the target
// projects inside the viewport. Test both ends of the segment.
function garageOrbit(pose,car,layout,aspect){
  const bay=layout.target
  if(!bay)return -.62
  const dx=bay.x-pose.x,dz=bay.z-pose.z
  const side=dx*Math.cos(pose.yaw)+dz*Math.sin(pose.yaw)
  const ahead=dx*Math.sin(pose.yaw)-dz*Math.cos(pose.yaw)
  const az=Math.atan2(side,ahead)
  const ideal=az-Math.sign(side)*Math.min(.81,Math.abs(side)*.33)
  const targets=[]
  function add(rect,w,l,h,weight){
    const c=Math.cos(rect.yaw),s=Math.sin(rect.yaw)
    for(const dx of [-w,w])for(const dz of [-l,l]){
      targets.push({x:rect.x+c*dx-s*dz,z:rect.z+s*dx+c*dz,h,weight})
    }
  }
  add(pose,.46*car.w,.45*car.l,.62*car.h,1)
  add(pose,.31*car.w,.21*car.l,.90*car.h,2.2)
  for(let k=-3;k<=3;k++)for(const edge of [-1,1]){
    const u=edge*car.w*.48,v=k*.145*car.l
    const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
    targets.push({x:pose.x+c*u-s*v,z:pose.z+s*u+c*v,h:.17,weight:1.16})
  }
  add(bay,.42*bay.w,.41*bay.l,.08,.63)
  targets.push({...bay,h:.035,weight:2.5})
  const obstacles=[...layout.pillars,...layout.walls,...layout.parked]
  const d=7.9,lift=6.2,L=Math.hypot(d,lift)
  const tan=Math.tan(Math.max(60,Math.min(103,aspect*50))*Math.PI/360)
  let score=Infinity,best=ideal
  for(let k=-29;k<=29;k++){
    const angle=ideal+k*.107
    const s=Math.sin(pose.yaw+angle),c=Math.cos(pose.yaw+angle)
    const x=pose.x-s*d,z=pose.z+c*d
    // At the centre of the target the bearing to it is ambiguous. Include
    // the opposite side of the car and prefer looking in from the aisle.
    let cost=Math.abs(k)*.047+(Math.abs(x)>22.9||Math.abs(z)>8.97?2:0)
    for(const t of targets){
      const u=t.x-pose.x,v=t.z-pose.z,f=s*u-c*v
      const depth=(L+(d*f-lift*(t.h-.4))/L)*tan
      const px=Math.abs(c*u+s*v)/depth,py=Math.abs(f*lift+(t.h-.4)*d)*aspect/(depth*L)
      cost+=t.weight*(Math.max(0,px-.81)+Math.max(0,py-.704))*8
      if(cost>=score)break
      for(const b of obstacles){
        if(freeRay(t,x-t.x,z-t.z,b,b.h===undefined?.139:.013)<((b.h??3.6)-t.h)/(6.6-t.h)){
          cost+=t.weight
          break
        }
      }
    }
    if(cost<score){score=cost;best=angle}
  }
  return best
}

// In the overhead lesson view a cable may cross the car even when neither
// endpoint projects onto it. Project each span from the camera down to the
// roof and to the wheel contact plane. This only affects camera selection.
function lineOverCar(x,z,vehicle,points){
  for(const h of [.08,.82*vehicle.h]){
    let previous
    for(const [u,v,w] of points){
      const scale=(8.2-h)/(8.2-v)
      const q={x:x+(u-x)*scale,z:z+(w-z)*scale}
      if(previous&&freeRay(previous,q.x-previous.x,q.z-previous.z,vehicle,.16)<=1)return true
      previous=q
    }
  }
  return false
}

// The initial view needs to show the clearances at ground level, including
// the near-side tyres. The canopy is a separate volume well above its pit.
// Choose only when entering the view. Never fight a driver's orbit drag.
export function initialOrbit(pose,car,layout,aspect=16/9){
  if(!layout.outdoor)return garageOrbit(pose,car,layout,aspect)
  const boxes=[...layout.walls,...layout.parked,...layout.outdoorSpec.buildings]
  for(const d of layout.decor){
    if(d.kind==='tree'){
      boxes.push({...d,w:.4,l:.4,h:3.5},{...d,w:5.1,l:5.1,base:2.03,h:6.48})
    }else if(d.h>.38)boxes.push(d)
  }
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  const points=[{...pose,h:car.h*.9},...mirrors(pose,car)]
  for(const side of [-1,1])for(const fraction of [-.48,-.24,0,.24,.48]){
    const u=side*car.w*.49,v=fraction*car.l
    points.push({x:pose.x+c*u-s*v,z:pose.z+s*u+c*v,h:.06})
  }
  let best=-.62,score=Infinity
  const vehicle={...pose,w:car.w,l:car.l,h:car.h}
  const alley=layout.outdoorSpec.theme==='hutong'
  const lines=alley?alleyLines.filter(line=>Math.abs(line.points[0][0]-pose.x)<11):[]
  for(const a of [-.62,.62,-.35,.35,-.17,.17,0,-.92,.92,-1.26,1.26,-1.57,1.57,-2.4,2.4,Math.PI]){
    const x=pose.x-Math.sin(pose.yaw+a)*6.8,z=pose.z+Math.cos(pose.yaw+a)*6.8
    let cost=.11*Math.abs(a+.62)
    // Eaves and window units protrude beyond the building footprints.
    // Prefer a view from above the open lane into a recessed passing bay.
    if(alley)cost+=.135*Math.max(0,Math.abs(z)-1.35)
    if(lines.some(line=>lineOverCar(x,z,vehicle,line.points)))cost+=1.5
    for(const p of points){
      const dx=x-p.x,dz=z-p.z,h=p.y??p.h
      for(const b of boxes){
        if(b.h<=h)continue
        const t=Math.max(0,((b.base??0)-h)/(8.2-h))
        const q=t>0?{x:p.x+t*dx,z:p.z+t*dz}:p
        if(freeRay(q,dx,dz,b,b.kind==='brickwall'?.29:.095)+t<=Math.min(1,(b.h-h)/(8.2-h))){
          cost+=b.base?2:1
          break
        }
      }
      if(cost>=score)break
    }
    if(cost<score){best=a;score=cost}
    if(!score)break
  }
  return best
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
  signal?.(state.gear==='R',!!state.braking,litSignals(state))
}
