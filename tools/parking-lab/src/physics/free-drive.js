// Free driving keeps the rear-axle coordinates and continuous contact solver
// used for parking. Pedals, tyre loads and steering depend on the car and
// road under the wheels, never on a scene boundary or a posted speed limit.
import {curvature} from './physics.js'
import {heavyMass} from './heavy-drive.js'
import {parkingDrive,turningCreep} from './parking-drive.js'
import {roadProfile,roadAcceleration,lateralCapacity,liftOff,driveFall,releaseRate} from './road-drive.js'

const gravity=9.80665
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function blend(v,low,high){
  const u=clamp((v-low)/(high-low),0,1)
  return u*u*(3-2*u)
}

export function freeProfile(layout,car){
  const parking=parkingDrive(car)??parkingDrive({id:'sealdmi'})
  const road=roadProfile(car,layout.grip),bus=layout.session?.bus
  // The same mass-normalised drag must reach both sides of the grip
  // calculation. Passenger and cargo loads change only between steps.
  if(car.heavy&&bus?.heavy===car.heavy)road.aero*=car.massKg/heavyMass(bus,car)
  return {...parking,road}
}

// A centre tangent can lift an axle off a bridge crest or bury it at a
// grade change. Fit the projected wheelbase to the surveyed heights,
// including the level tangent at the top of an elevated span.
export function groundPose(pose,layout,car,previousY=pose.y){
  const {x,z,yaw=0}=pose
  const floor=layout.surface?.(x,z,yaw,previousY)
  pose.y=floor?.y??0
  pose.gradeAngle=floor?.gradeAngle??0
  pose.bankAngle=floor?.bankAngle??0
  if(pose.hubOffsets)delete pose.hubOffsets
  if(!floor||floor.kind!=='ramp'&&(!layout.net||!pose.gradeAngle&&!pose.bankAngle&&pose.y<=0))return pose
  const rear=car.l/2-car.rear,front=car.wb-rear,s=Math.sin(yaw),c=Math.cos(yaw)
  const height=(d,r=0)=>layout.surface(x+d*s+r*c,z-d*c+r*s,yaw,floor.y)?.y
  let cosine=Math.cos(pose.gradeAngle)
  const tangent=Math.sin(pose.gradeAngle)
  for(let i=0;i<3;i++){
    const a=height(front*cosine),b=height(-rear*cosine)
    // Don't bridge to an unrelated road where two decks overlap.
    if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>car.wb*.45||
      Math.abs(a-floor.y-front*tangent)>.18||Math.abs(b-floor.y+rear*tangent)>.18)return pose
    const slope=(a-b)/car.wb,next=Math.sqrt(1-slope*slope)
    pose.gradeAngle=Math.asin(slope)
    pose.y=b+rear*slope
    if(Math.abs(next-cosine)<1e-7)break
    cosine=next
  }
  // On a curved slope the second steering axle and the tandem can sit
  // above or below this plane. During a U-turn also resolve each side.
  // Use the same local YXZ frame as the hubs in the renderer.
  const multi=car.heavy&&car.axles.length>2
  if(layout.net&&(multi||pose.bankAngle||pose.y>0)){
    const sg=Math.sin(pose.gradeAngle),cg=Math.cos(pose.gradeAngle)
    const sb=Math.sin(pose.bankAngle),cb=Math.cos(pose.bankAngle)
    const n=multi?car.axles.length:2
    for(let i=0;i<n;i++){
      const along=multi?-car.axles[i]:i?-rear:front
      const track=i<(car.steering||1)?car.track:car.rearTrack??car.track
      for(let j=0;j<2;j++){
        const across=(j-.5)*track
        const y=height(along*cg-across*sg*sb,across*cb)
        const offset=(y-pose.y-along*sg-across*sb*cg)*cg*cb
        if(Math.abs(offset)>.00001&&Math.abs(offset)<.18){
          pose.hubOffsets??=Array(2*n).fill(0)
          pose.hubOffsets[2*i+j]=offset
        }
      }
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

// A speed governor may balance drag but cannot add braking on a steep
// descent or take force away from the tyres supporting a turn or bank.
function supportsCreep(s,p,grade,bank,force,rolling){
  const normal=gravity*Math.cos(grade)
  const side=Math.max(Math.abs(s.cornerDemand||0),normal*Math.abs(Math.sin(bank)))
  return force+rolling<=p.drive&&Math.hypot(force,side)<=p.grip*normal*Math.cos(bank)
}

// At jerk j, easing from A to the residual downhill acceleration F
// consumes (A²-F²)/(2j) of speed. Invert that relation, then average the
// final ramp over this tick, including any time at its endpoint.
function creepRamp(delta,floor,load,rise,h){
  const jerk=delta>0?driveFall:rise
  const gap=Math.abs(delta),start=Math.sqrt(floor*floor+2*jerk*gap)
  const finish=Math.max(floor,start-jerk*h)
  const mean=finish?finish+(start-finish)**2/(2*jerk*h):gap/h
  if(delta<0&&load>0){
    // Releasing a hard brake just above creep can carry the car below
    // the setpoint even with the fastest possible pressure release.
    const drop=Math.min(load,releaseRate*h)
    const residual=load-drop+.5*drop*drop/(releaseRate*h)
    if(residual>mean)return {finish:load-drop,mean:residual,settle:false}
  }
  return {finish,mean,settle:floor===0}
}

export function freePedals(s,car,profile,dir,gas,brake,creep,h){
  const p=profile.road,v=Math.abs(s.v)
  if(!dir||!gas&&s.hold&&!v){
    s.axleThrust=s.releaseDrag=0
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
  const drag=g+p.aero*v*v
  const idleForce=Math.max(drag,-low-rolling)
  // The road model already supplies lift-off braking. Ask only for the
  // extra effort needed by the low-speed pedal and creep calibration.
  let pedal=brake?(low-lift+(high-low)*brake)/(p.brake-lift):0
  if(!brake&&!gas){
    if(v<idle||idle&&v===idle&&s.axleThrust< -low-rolling)
      throttle=clamp((coast+assist+rolling)/p.drive,0,1)
    else{
      // step() lands exactly on the creep target. End the take-up ramp
      // there too, or the leftover thrust gives the car a second kick.
      if(idle&&v===idle){
        const effort=drag+rolling
        if(idleForce===drag&&supportsCreep(s,p,grade,bank,drag,rolling)){
          s.axleThrust=drag
          s.releaseDrag=0
          return {target:dir*idle,rate:1}
        }
        if(effort>0)throttle=Math.min(effort/p.drive,1)
      }
      if(!throttle&&coast>lift)pedal=(coast-lift)/(p.brake-lift)
    }
  }
  // Reverse is integrated in its own positive direction so both downhill
  // braking and rolling drag remain correct after a shift.
  const axle={v,thrust:s.axleThrust??0,releaseDrag:s.releaseDrag,cornerDemand:s.cornerDemand}
  let a=roadAcceleration(axle,h,grade,throttle,pedal,p,bank)
  // Govern positive wheel torque only. On a descent the residual gravity
  // after rolling and aero drag can still accelerate an unpowered axle.
  const limit=(car.id==='citybus'?(dir<0?8:70):(dir<0?18:160))/3.6
  // Above the limit, coast until the remaining excess speed fits the
  // triangle swept by restoring drive at its normal take-up rate.
  // Integrate that last ramp to zero acceleration without undershooting.
  const coastRate=drag+rolling
  let allowed=Math.max((limit-v)/h,-coastRate),end=allowed
  if(v>limit&&coastRate>0){
    const wait=(v-limit)/coastRate-coastRate/(2*p.rise)
    if(wait<h){
      const ramp=h-Math.max(0,wait)
      const rate=wait>0?coastRate:Math.sqrt(2*p.rise*(v-limit))
      end=Math.min(0,p.rise*ramp-rate)
      if(end<0)allowed=-rate+.5*p.rise*ramp*ramp/h
    }
  }
  if(throttle&&a>allowed){
    a=allowed
    axle.thrust=end+drag
    axle.releaseDrag=0
  }
  let goal=a>0?Math.max(limit,v+.5):0
  // On a steep descent even full lift-off drag leaves a positive
  // acceleration. Ease towards that value and pass through creep.
  const floor=idleForce-drag
  if(!brake&&!gas&&idle&&(idle-v)*a>0&&(a>0||!floor)&&supportsCreep(s,p,grade,bank,idleForce,rolling)){
    const ramp=creepRamp(idle-v,floor,drag-(s.axleThrust??drag),p.rise,h)
    if(Math.abs(a)>ramp.mean){
      axle.thrust=drag+Math.sign(a)*ramp.finish
      axle.releaseDrag=0
      a=Math.sign(a)*ramp.mean
    }
    if(ramp.settle)goal=idle
  }
  s.axleThrust=axle.thrust
  s.releaseDrag=axle.releaseDrag
  if(!a)goal=v
  return {target:dir*goal,rate:Math.abs(a)||1}
}

// Resolve the combined demand on the tyre friction circle. The requested
// lateral force is shared with the next longitudinal step; the available
// residual is checked again immediately before sweeping this arc.
export function freeArc(s,car,profile,handwheel,v,acceleration,initial=s.v){
  // Midpoint speed sets turn rate. Drag used the initial speed, and
  // gravity follows the actual travel direction during hill rollback.
  const direction=Math.sign(initial||s.v)||(s.gear==='R'?-1:1)
  const grade=direction*s.pose.gradeAngle,bank=s.pose.bankAngle
  const side=gravity*Math.cos(grade)*Math.sin(bank)
  const v2=v*v
  // Water softens turn-in progressively, even before reaching the limit.
  // Preserve the low-speed measured steering map and the dry response.
  const compliance=(car.heavy?.0021+.0008*(s.payloadFraction||0):car.suv?1/102-1/119:1/117-1/134)*(1+.29*(s.roadWet||0))
  const command=curvature(car,handwheel)
  let k=command/(1+Math.max(0,v2-4)*compliance/car.wb)
  const available=Math.max(Math.abs(side),lateralCapacity(profile.road,Math.abs(initial??v),acceleration,grade,bank))
  const request=k*v2+side
  // A wheel dragged against its stop at motorway speed must not convert
  // all the driver's braking effort into lateral force.
  s.cornerDemand=clamp(request,-8.3,8.3)
  s.lateralLoad=clamp(request,-available,available)
  if(v2>1e-7&&s.lateralLoad!==request)k=(s.lateralLoad-side)/v2
  s.pathCurvature=k
  return k===command?handwheel:rim(car,k)
}
