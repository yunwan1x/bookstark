// Free driving keeps the rear-axle coordinates and continuous contact solver
// used for parking. Pedals, tyre loads and steering depend on the car and
// road under the wheels, never on a scene boundary or a posted speed limit.
import {curvature} from './physics.js'
import {parkingDrive,turningCreep} from './parking-drive.js'
import {roadProfile,roadAcceleration,lateralCapacity,liftOff} from './road-drive.js'

const gravity=9.80665
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function blend(v,low,high){
  const u=clamp((v-low)/(high-low),0,1)
  return u*u*(3-2*u)
}

export function freeProfile(layout,car){
  const parking=parkingDrive(car)??parkingDrive({id:'sealdmi'})
  return {...parking,road:roadProfile(car,layout.grip)}
}

// On the transition between a ramp and either landing, a single ground
// tangent can lift one axle or bury it. Fit a common contact plane to
// front and rear. Iterate the projected wheelbase for the known gradient.
export function groundPose(pose,layout,car,previousY=pose.y){
  const {x,z,yaw=0}=pose
  const floor=layout.surface?.(x,z,yaw,previousY)
  pose.y=floor?.y??0
  pose.gradeAngle=floor?.gradeAngle??0
  pose.bankAngle=floor?.bankAngle??0
  if(floor?.kind==='ramp'){
    const rear=car.l/2-car.rear,front=car.wb-rear,s=Math.sin(yaw),c=Math.cos(yaw)
    let cosine=Math.cos(pose.gradeAngle)
    for(let i=0;i<3;i++){
      const a=layout.surface(x+front*s*cosine,z-front*c*cosine,yaw,pose.y)?.y
      const b=layout.surface(x-rear*s*cosine,z+rear*c*cosine,yaw,pose.y)?.y
      if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>car.wb*.45)break
      const slope=(a-b)/car.wb,next=Math.sqrt(1-slope*slope)
      pose.gradeAngle=Math.asin(slope)
      pose.y=b+rear*slope
      if(Math.abs(next-cosine)<1e-7)break
      cosine=next
    }
  }
  return pose
}

// Invert the very same knots used to integrate and sweep the measured
// steering map. The effective arc can be wider than the actual wheel angle
// indicates because of compliance or saturation of the contact patches.
function rim(car,k){
  if(!k)return 0
  const knots=car.steeringMap?.[k<0?'left':'right']
  if(knots){
    let angle=0,previous=0
    for(const [next,radius] of knots){
      const end=1/radius
      if(Math.abs(k)<=end)return Math.sign(k)*(angle+(next-angle)*(Math.abs(k)-previous)/(end-previous))
      angle=next;previous=end
    }
    return Math.sign(k)*car.lock
  }
  return clamp(Math.atan(k*car.wb)*car.ratio*180/Math.PI,-car.lock,car.lock)
}

// Binary direction keys retain full lock for a parking manoeuvre. At road
// speed they request a manageable lateral acceleration. A physical angle
// from a dragged wheel or a preset remains an actual steering angle.
export function keyWheel(car,v,steer){
  const lock=curvature(car,Math.sign(steer)*car.lock)
  return rim(car,steer*Math.min(Math.abs(lock),(car.heavy?2.8:3.7)/Math.max(1,v*v)))
}

export function freePedals(s,car,profile,dir,gas,brake,creep,h){
  const p=profile.road,v=Math.abs(s.v)
  if(!dir||!gas&&s.hold&&!v){
    s.axleThrust=0
    return {target:0,rate:profile.coast}
  }
  const grade=dir*s.pose.gradeAngle,bank=s.pose.bankAngle
  const g=gravity*Math.sin(grade),rolling=(p.rolling??.012)*gravity*Math.cos(grade)
  const slow=1-blend(v,.75,5.5)
  const idle=creep&&turningCreep(creep,car.wb,curvature(car,s.wheel))
  // A progressive accelerator eases out of a bay. Hill-start support only
  // adds the effort needed to oppose gravity and fades with road speed.
  const assist=Math.max(0,g)*slow
  // While the driveline is taking up creep, a touch of the accelerator
  // adds to that effort instead of replacing it with a weaker one.
  const base=v<idle?profile.coast:0
  const launch=(base+(profile.gas-base)*gas+assist+rolling)/p.drive
  let throttle=gas?clamp(gas+(launch-gas)*slow,0,1):0
  // As speed rises, use the road brake envelope. Below walking pace use
  // the same service-brake progression and creep target as parking.
  const coast=profile.coast*slow
  const lift=liftOff(p,v)
  const low=Math.max(coast,lift),high=p.brake+(profile.brake-p.brake)*slow
  // The road model already supplies lift-off braking. Ask only for the
  // extra effort needed by the low-speed pedal and creep calibration.
  let pedal=brake?(low-lift+(high-low)*brake)/(p.brake-lift):0
  if(!brake&&!gas){
    if(v<idle)throttle=clamp((coast+assist+rolling)/p.drive,0,1)
    else if(v===idle&&idle&&g>=0)throttle=clamp((g+rolling)/p.drive,0,1)
    else if(coast>lift)pedal=(coast-lift)/(p.brake-lift)
  }
  // Reverse is integrated in its own positive direction so both downhill
  // braking and rolling drag remain correct after a shift.
  const axle={v,thrust:s.axleThrust??0,cornerDemand:s.cornerDemand}
  const a=roadAcceleration(axle,h,grade,throttle,pedal,p,bank)
  s.axleThrust=axle.thrust
  const limit=car.id==='citybus'?(dir<0?8:70):(dir<0?18:160)
  let goal=a>0?limit/3.6:0
  if(!brake&&!gas&&idle&&(v<idle&&a>0||v>=idle&&a<0))goal=idle
  if(!a||a>0&&v>=goal)goal=v
  return {target:dir*goal,rate:Math.abs(a)||1}
}

// Resolve the combined demand on the tyre friction circle. The requested
// lateral force is shared with the next longitudinal step; the available
// residual is checked again immediately before sweeping this arc.
export function freeArc(s,car,profile,handwheel,v,acceleration){
  const grade=(s.gear==='R'?-1:1)*s.pose.gradeAngle,bank=s.pose.bankAngle
  const side=gravity*Math.cos(grade)*Math.sin(bank)
  const v2=v*v
  // Water softens turn-in progressively, even before reaching the limit.
  // Preserve the low-speed measured steering map and the dry response.
  const compliance=(car.heavy?.0021+.0008*(s.payloadFraction||0):car.suv?1/102-1/119:1/117-1/134)*(1+.29*(s.roadWet||0))
  const command=curvature(car,handwheel)
  let k=command/(1+Math.max(0,v2-4)*compliance/car.wb)
  const available=Math.max(Math.abs(side),lateralCapacity(profile.road,v,acceleration,grade,bank))
  const request=k*v2+side
  // A wheel dragged against its stop at motorway speed must not convert
  // all the driver's braking effort into lateral force.
  s.cornerDemand=clamp(request,-8.3,8.3)
  s.lateralLoad=clamp(request,-available,available)
  if(v2>1e-7&&s.lateralLoad!==request)k=(s.lateralLoad-side)/v2
  s.pathCurvature=k
  return k===command?handwheel:rim(car,k)
}
