import {parkingDrive,pedalRate,settleRide,turningCreep} from './parking-drive.js'
import {freeProfile,groundPose,keyWheel,freePedals,freeArc} from './free-drive.js'
import {heavyPedals} from './heavy-drive.js'
import {roadUnder,setRoadGrip,settleRoad} from './road-contact.js'
import {wheelLoad} from './tire-load.js'
import { advance, angles, clearance, curvature, measuredWheels } from './physics.js'
import { frontTires, rearTires, mirrors, mirrorWidth, tireRadius, tireWidth } from './footprint.js'
import {section,isKerb,tyresOnly,builtObstacle,obstacleContour} from './vehicle-outline.js'
import { contactInfo, firstContact } from './sweep.js'
import {contactFrame,edgeSpeed,grounded,impulse,incoming,relocate,resting,staysOutside,twistPose,twistVelocity} from './contact-response.js'
export { mirrors }

const TURN_RATE = 360 // steering wheel degrees per second
const MAX_SPEED = 7 / 3.6, CREEP_SPEED = 2.5 / 3.6
const COAST_RATE = .9, GAS_RATE = 1.35, BRAKE_RATE = 3.4 // m/s², parking training

// A boolean is the original switch pedal. A finite number is an explicit
// normalized demand, never a pointer's hardware-dependent reported pressure.
function pedalLevel(value) {
  if (value === true) return 1
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
}

// Low-speed, hands-off steering response in rear-axle metres, not seconds.
// A critically damped response starts at zero rate, then eases into centre.
// Both gains are training assumptions. Reverse models weaker EPS assistance.
// The maximum slope is |start| * gain / e, so cap it at the column's
// existing speed limit even for customised locks and full acceleration.
function returningWheel(s,ds,span,profile) {
  if (!ds || !s.wheel) return s.wheel
  const {start,travel}=s.returnMotion??{start:s.wheel,travel:0}
  const gain=Math.min((ds>0?1.6:.48)*(profile?.returnGain??1),Math.E*TURN_RATE/(MAX_SPEED*Math.abs(start)))
  const distance=travel+Math.abs(ds)
  // Integrate the response phase as speed changes. At motorway speeds a
  // fixed gain per metre would snap the wheel to centre in a few frames.
  const u=profile?.road?(s.returnMotion?.phase??0)+gain*Math.abs(ds)/Math.hypot(1,s.v/7):gain*distance
  const degrees=Math.abs(start)*(1+u)*Math.exp(-u)
  const value=Math.max(0,Math.abs(s.wheel)-TURN_RATE*span,
    degrees<.05?0:Math.min(Math.abs(s.wheel),degrees))
  // Recorded frames must retain their own copy of the release state.
  s.returnMotion=value?(profile?.road?{start,travel:distance,phase:u}:{start,travel:distance}):null
  return value?Math.sign(start)*value:0
}

// Use the same height-aware pairs for stationary clearance and for motion.
// The nominal body contains both rear wheels and the straight front wheels.
// A body gap greater than the combined overhangs rules out the extra pairs.
function pairs(pose,layout,car,wheel,visit,limit,turning=false,obstacles=layout.obstacles,first=0) {
  const body = {x:pose.x,z:pose.z,yaw:pose.yaw,w:car.w,l:car.l}
  const own = layout.includeMirrors && car.wb && mirrors(pose,car)
  const tires = car.wb && (wheel || turning) && frontTires(pose,car,wheel)
  const overhang = Math.max(own ? car.mirrorOverhang??mirrorWidth : 0,
    tires ? Math.hypot(tires[0].w,tires[0].l)/2 : 0)
  const c=Math.abs(Math.cos(pose.yaw||0)),s=Math.abs(Math.sin(pose.yaw||0))
  const halfX=(c*car.w+s*car.l)/2,halfZ=(s*car.w+c*car.l)/2
  let full
  for (let j=0;j<obstacles.length;j++) {
    const index=j===0?first:j===first?0:j
    const obstacle=obstacles[index]
    // Reject only when even the expanded world boxes cannot meet.
    // (w+l)/2 bounds either projected half extent at every orientation.
    const otherMirror=layout.includeMirrors?(obstacle.mirrorOverhang??mirrorWidth):0
    const reach=limit()+overhang+otherMirror+(obstacle.w+obstacle.l)/2+1e-9
    if(!obstacle.outline&&(Math.abs(obstacle.x-pose.x)>halfX+reach||Math.abs(obstacle.z-pose.z)>halfZ+reach))continue
    const d = clearance(body,obstacle)
    const parked = layout.includeMirrors && (obstacle.wb || layout.parked?.includes(obstacle))
    if (d>limit()+overhang+(parked?otherMirror:0)) continue
    // The nominal box remains a conservative broad phase. Refine the built
    // scene with the actual 3D surface. Practice markers keep their original
    // rectangular calibration and an unrecognised body falls back to its box.
    const low=isKerb(obstacle)
    const solid=builtObstacle(layout,obstacle)
    // Rubber stops and the low street kerbs clear the underside of the stock bodies.
    // Both rear patches of a tandem and each steering knuckle can touch.
    if(tyresOnly(obstacle,car)){
      for(const tire of rearTires(pose,car,obstacle.h))
        visit(tire,obstacle,obstacle,clearance(tire,obstacle))
      const front=frontTires(pose,car,wheel,obstacle.h)
      for(let i=0;i<front.length;i++)visit(front[i],obstacle,obstacle,clearance(front[i],obstacle),i)
      if(!limit())return
      continue
    }
    const envelope=low?section(car,pose,Math.round(obstacle.h*1000)):
      solid?(full??=section(car,pose)||body):body
    const shape=envelope||body
    const target=obstacleContour(layout,obstacle)
    visit(shape,target,obstacle,shape===body&&target===obstacle?d:clearance(shape,target))
    if (!limit()) return
    if(low&&envelope){
      for(const tire of rearTires(pose,car,obstacle.h))
        visit(tire,obstacle,obstacle,clearance(tire,obstacle))
    }
    if (own) for (const box of own) {
      if ((obstacle.h??Infinity)>=box.y-box.h/2)
        visit(box,target,obstacle,clearance(box,target))
    }
    if (tires||low&&envelope) {
      const sections = obstacle.h<tireRadius(car) ? frontTires(pose,car,wheel,obstacle.h) : tires
      sections.forEach((box,i)=>visit(box,target,obstacle,clearance(box,target),i))
    }
    if (parked) for (const other of mirrors(obstacle)) {
      if ((car.h??Infinity)>=other.y-other.h/2)
        visit(shape,other,obstacle,clearance(shape,other))
      if (own) for (const box of own) {
        if (Math.abs(box.y-other.y)<=(box.h+other.h)/2)
          visit(box,other,obstacle,clearance(box,other))
      }
    }
    if (!limit()) return
  }
}

// Only a search-order hint for scalar distances. No cached gap or geometry:
// recheck the candidate and every possible challenger even after in-place
// edits. Reports and continuous sweeps retain the original tie order.
const nearIndex=new WeakMap()
export function nearest(pose,layout,car,report=null,wheel=0,obstacles=layout.obstacles) {
  let gap = Infinity
  if(!Array.isArray(obstacles))obstacles=Array.from(obstacles)
  const hint=!report&&obstacles.length>1?nearIndex.get(obstacles):0
  const first=hint<obstacles.length?hint:0
  let closest
  pairs(pose,layout,car,wheel,(a,b,obstacle,d)=>{
    if (d>=gap) return
    gap=d;closest=obstacle
    if (report) Object.assign(report,{a,b,obstacle})
  },()=>gap,false,obstacles,first)
  if(!report&&closest&&obstacles.length>1&&closest!==obstacles[first])
    nearIndex.set(obstacles,obstacles.indexOf(closest))
  return gap
}

export function createState(layout,car) {
  const pose = {...layout.start}
  if(layout.freeDrive)groundPose(pose,layout,car)
  const gear=layout.freeDrive?'P':layout.route?.[0]?.ds>0?'D':'R'
  // A restored front tyre may just clear an angled parking stop. Use
  // exactly the rack angle which passed the save's contact test.
  const wheel=layout.freeDrive&&layout.session?.car===car&&layout.session.restored?layout.session.wheel??0:0
  const state={pose,wheel,roll:Array(car.heavy?2*car.axles.length:4).fill(0),gear,v:0,gap:nearest(pose,layout,car,null,wheel),hit:false,hold:true}
  if(layout.freeDrive)settleRoad(state,car,roadUnder(layout,pose),0)
  return state
}

// A pedal-down event can precede a gear request within the same animation
// frame. A zero speed reading alone does not exclude a pending launch.
export function shiftGear(s, gear, gas, serviceBrake=false) {
  if (s.v!==0 || s.rigid && !s.rigid.still) return '请先踩刹车停稳，再换挡'
  if (gas) return '请先松开油门，再换挡'
  // Auto-hold and an earlier, released pedal tap do not unlock Park.
  if (s.gear==='P' && gear!=='P' && !pedalLevel(serviceBrake)) return '请踩住刹车，再挂出 P 挡。单指可从刹车拖到目标挡位'
  s.gear=gear
  delete s.traction
  delete s.brakeRise
  delete s.rigid
  delete s.axleThrust
  delete s.releaseDrag
  delete s.cornerDemand
  delete s.pathCurvature
  delete s.lateralLoad
  s.hold=true
  s.returnMotion=null
}

// Unwrapped radians around local +X, in FL, FR, RL, RR order. The velocity
// of a hub at (right, forward) per metre of rear axle travel has components
// (k*forward, 1-k*right). Forward travel turns the axle in the -X direction.
export function rollBy(roll,car,wheel,ds,rim=wheel) {
  const k=curvature(car,wheel), spin=-ds/wheelLoad(car).rolling, rearSpin=-ds/wheelLoad(car,true).rolling
  const front=k*car.track/2, rear=k*(car.rearTrack??car.track)/2
  if(car.heavy){
    for(let i=0;i<car.axles.length;i++){
      const steering=i<car.steering,offset=steering?front:rear
      if(steering){
        const {left,right}=angles(car,rim,i),side=k*(car.l/2-car.rear-car.axles[i])
        roll[i*2]=(roll[i*2]||0)+spin*((1+offset)*Math.cos(left)+side*Math.sin(left))
        roll[i*2+1]=(roll[i*2+1]||0)+spin*((1-offset)*Math.cos(right)+side*Math.sin(right))
      }else{
        roll[i*2]=(roll[i*2]||0)+rearSpin*(1+offset)
        roll[i*2+1]=(roll[i*2+1]||0)+rearSpin*(1-offset)
      }
    }
    return roll
  }
  if(rim!==wheel||measuredWheels(car)){
    // Only the component along the rolling direction spins a free wheel.
    const {left,right}=angles(car,rim)
    roll[0]+=spin*((1+front)*Math.cos(left)+k*car.wb*Math.sin(left))
    roll[1]+=spin*((1-front)*Math.cos(right)+k*car.wb*Math.sin(right))
  }else{
    roll[0]+=spin*Math.hypot(1+front,k*car.wb)
    roll[1]+=spin*Math.hypot(1-front,k*car.wb)
  }
  roll[2]+=rearSpin*(1+rear)
  roll[3]+=rearSpin*(1-rear)
  return roll
}

// After impact the steering rack no longer determines the centre of
// rotation. Integrate each hub's velocity along its rolling direction.
// Side slip contributes to the steered wheels only. The projections are
// constant over a body-fixed twist, even if it is cut short by a second hit.
export function rollTwist(roll,car,wheel,pose,v,dt){
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  const fore=s*v.vx-c*v.vz,side=c*v.vx+s*v.vz
  const yaw=v.omega,frontSide=side+yaw*(car.wb+car.rear-car.l/2)
  const front=yaw*car.track/2,rear=yaw*(car.rearTrack??car.track)/2
  const {left,right}=angles(car,wheel)
  const f=-dt/wheelLoad(car).rolling,r=-dt/wheelLoad(car,true).rolling
  if(car.heavy){
    for(let i=0;i<car.axles.length;i++){
      const steer=i<car.steering,offset=steer?front:rear
      const a=angles(car,wheel,i),local=side-yaw*car.axles[i]
      roll[i*2]=(roll[i*2]||0)+(steer?f:r)*((fore+offset)*Math.cos(a.left)+local*Math.sin(a.left))
      roll[i*2+1]=(roll[i*2+1]||0)+(steer?f:r)*((fore-offset)*Math.cos(a.right)+local*Math.sin(a.right))
    }
    return roll
  }
  roll[0]+=f*((fore+front)*Math.cos(left)+frontSide*Math.sin(left))
  roll[1]+=f*((fore-front)*Math.cos(right)+frontSide*Math.sin(right))
  roll[2]+=r*(fore+rear)
  roll[3]+=r*(fore-rear)
  return roll
}

// Older stored practice points may predate wheel roll.
const copyRoll=s=>s.roll?.slice()??[0,0,0,0]

// One live driving substep has constant acceleration and handwheel rate.
// Recover elapsed time from travel so moving tyres turn about their knuckles
// while the chassis follows the midpoint-curvature arc, even under braking.
function elapsedFraction(distance,length,v0,v1) {
  if (distance<=0) return 0
  if (distance>=length) return 1
  const f=distance/length
  const speed=Math.sqrt((1-f)*v0*v0+f*v1*v1)
  return f*(v0+v1)/(v0+speed)
}

function rollingTurn(car,from,to,v0,v1,length) {
  const start=angles(car,from), end=angles(car,to)
  const radius=Math.hypot(tireRadius(car),tireWidth(car)/2)
  const extra=radius*Math.max(Math.abs(end.left-start.left),Math.abs(end.right-start.right))
  function wheelAt(distance) {
    if (distance<=0) return from
    if (distance>=length) return to
    return from+(to-from)*elapsedFraction(distance,length,v0,v1)
  }
  return {from,extra,wheelAt}
}

// Bound total tyre travel by rigid motion plus the steering arc. For a
// contact inside an interval, travel must cover BOTH endpoint clearances.
// Ackermann angles are monotone in each validated steering map. Subdivide
// only the remaining candidates, earliest first, to sub-micron tolerance.
function rollingContact(pose,car,wheel,direction,turn,speed,index,obstacle,limit) {
  const radius=Math.hypot(tireRadius(car),tireWidth(car)/2)
  function sample(d) {
    const p=advance(pose,car,wheel,direction*d)
    const box=frontTires(p,car,turn.wheelAt(d),obstacle.h)[index]
    return {d,angle:box.yaw-p.yaw,gap:clearance(box,obstacle)}
  }
  function search(a,b) {
    if (!a.gap) return a.d
    const travel=speed*(b.d-a.d)+radius*Math.abs(b.angle-a.angle)
    if (a.gap+b.gap>travel+2e-10) return Infinity
    if (travel<1e-8) return a.d
    const mid=sample((a.d+b.d)/2)
    const left=search(a,mid)
    return left===Infinity ? search(mid,b) : left
  }
  return search(sample(0),sample(limit))
}

// Earliest contact on a signed rear-axle arc. Splitting long arcs keeps the
// broad phase local and avoids the half-angle singularity. The actual vertex /
// edge crossing times are solved continuously within each segment.
export function sweep(pose,layout,car,wheel,ds,turn=null) {
  if (!layout.obstacles.length) return null
  const direction = ds<0?-1:1, k = direction*curvature(car,wheel)
  const count = Math.max(1,Math.ceil(Math.abs(ds)*Math.max(1,Math.abs(k))))
  const length = Math.abs(ds)/count, axle = car.l/2-car.rear
  const reach = Math.hypot(car.w/2+(car.mirrorOverhang??mirrorWidth),car.l-car.rear)+Math.hypot(tireRadius(car),tireWidth(car)/2)
  const speed = 1+Math.abs(k)*reach
  for (let i=0;i<count;i++) {
    const start = i ? advance(pose,car,wheel,ds*i/count) : pose
    const c=Math.cos(start.yaw||0),s=Math.sin(start.yaw||0)
    const motion = {x:start.x-s*axle,z:start.z+c*axle,vx:direction*s,vz:-direction*c,k}
    let first = Infinity
    const bound = ()=>Math.min(first,length)*speed+(turn?.extra||0)+1e-10
    pairs(start,layout,car,turn?.from??wheel,(a,b,obstacle,d,tire)=>{
      if (d>bound()) return
      const limit=Math.min(first,length)
      // Compliance changes the path radius even when the driver holds a
      // steady wheel. With no rack motion the tyre is a rigid part again.
      const t=d===0 ? 0 : turn?.extra&&tire!==undefined
        ? rollingContact(start,car,wheel,direction,turn,speed,tire,b,limit)
        : firstContact(a,b,motion,limit)
      first=Math.min(first,t)
    },bound,!!turn)
    if (first!==Infinity) {
      const distance = length*i+first
      return forecastContactAt(pose,layout,car,wheel,ds,distance,turn?turn.wheelAt(distance):wheel)
    }
  }
  return null
}

// Re-evaluate the current obstacle, contact point and body part at a known
// swept distance. The motion solver and the observational forecast share
// exactly the same witness calculation; no report is retained by a cache.
export function forecastContactAt(pose,layout,car,wheel,ds,distance,atWheel=wheel) {
  const report={distance,pose:advance(pose,car,wheel,(ds<0?-1:1)*distance)}
  if(layout.freeDrive)groundPose(report.pose,layout,car,pose.y)
  nearest(report.pose,layout,car,report,atWheel)
  return contactInfo(report,layout,car)
}

// Only the visual guide uses an 8 cm sample interval.
export function forecast(s,layout,car,report=null,{path=true,cast=sweep}={}) {
  if (s.gear!=='R' && s.gear!=='D') return []
  const dir = s.gear==='D'?1:-1, hit = cast(s.pose,layout,car,s.wheel,dir*8)
  if (hit && report) Object.assign(report,hit,{roll:rollBy(copyRoll(s),car,s.wheel,dir*hit.distance)})
  // Never skip the exact sweep, even when no visible guide needs its samples.
  if(!path)return []
  const poses = [s.pose]
  for (let i=1;i<=100 && (!hit || .08*i<hit.distance-1e-10);i++)
    poses.push(advance(s.pose,car,s.wheel,dir*.08*i))
  return poses
}

function touch(s,{part,name}) {
  if(!s.hit)s.contact={part,name}
  s.hit=true
}
function stop(s,hit) {
  // Only analytical lesson validation/legacy callers stop the clock at TOI.
  s.returnMotion=null
  touch(s,hit)
  s.hold=true
  s.v=0
}

function fixedState(s,v,car) {
  const still=resting(v,car)
  s.rigid=still?{vx:0,vz:0,omega:0,sign:v.sign,still:true}:{...v,still:false}
  s.v=still?0:v.sign*Math.hypot(v.vx,v.vz)
  // Free-drive acceleration is no longer a tyre power estimate during
  // an impulse or sideways slide. The next free step supplies a new one.
  if(car.id==='sealdmi')s.driveAcceleration=undefined
  // Do not set hold, select Park, or release driver inputs here.
}
// A square arrival can produce two simultaneous contacts across one
// axle. Use their common support span so the first tyre visited cannot
// impart a fictitious yaw. An offset or oblique strike stays one-sided.
function impactFrame(hit,layout,car){
  const {a,b,pose}=hit,frame=contactFrame(a,b,pose)
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  // A street kerb usually runs along local Z, a wheel stop along X.
  // Test the face normal, not the arbitrary long axis of the box.
  if((tyresOnly(b,car)||isKerb(b)&&a.part)&&Math.abs(c*frame.n.x+s*frame.n.z)<1e-7&&
      Math.abs(Math.sin(a.yaw-pose.yaw))<1e-7){
    const dx=(a.x-pose.x)*c+(a.z-pose.z)*s
    const other={...a,x:a.x-2*dx*c,z:a.z-2*dx*s}
    // The opposite wheel may land on the next tile of the same kerb.
    if(clearance(other,b)<1e-7||layout.obstacles.some(o=>{
      if(o===b||o.kind!==b.kind||o.h!==b.h||clearance(other,o)>=1e-7)return false
      const {n}=contactFrame(other,o,pose)
      return n.x*frame.n.x+n.z*frame.n.z>1-1e-12
    })){
      const offset=(pose.x-frame.x)*frame.t.x+(pose.z-frame.z)*frame.t.z
      frame.x+=frame.t.x*offset
      frame.z+=frame.t.z*offset
    }
  }
  return frame
}

// Report the actual pre-impulse closing speed at the witness, including
// angular velocity. An observational callback never selects the response.
function closingSpeed(v,hit,frame){
  const {n}=frame
  const arm=(frame.x-hit.pose.x)*n.z-(frame.z-hit.pose.z)*n.x
  return -(v.vx*n.x+v.vz*n.z+v.omega*arm)
}
function reportImpact(notify,v,hit,frame){
  if(!notify)return
  const closing=closingSpeed(v,hit,frame)
  if(closing>1e-7){
    const {t}=frame
    const slip=v.vx*t.x+v.vz*t.z+v.omega*((frame.x-hit.pose.x)*t.z-(frame.z-hit.pose.z)*t.x)
    notify(hit.obstacle,closing,hit,frame,slip)
  }
}

function move(s,layout,car,ds,nextWheel,prev,span,physical=false,onImpact,clear=false,profile=null) {
  const rim=(s.wheel+nextWheel)/2
  const wheel=profile?.road?freeArc(s,car,profile,rim,Math.abs(ds/span),(Math.abs(s.v)-Math.abs(prev))/span,prev):rim
  const horizontal=profile?.road?Math.cos(s.pose.gradeAngle):1
  ds*=horizontal
  const turn=clear||nextWheel===s.wheel&&wheel===rim ? null :
    rollingTurn(car,s.wheel,nextWheel,Math.abs(prev),Math.abs(s.v),Math.abs(ds))
  const hit = clear?null:sweep(s.pose,layout,car,wheel,ds,turn)
  // An upright can pivot its tyre into the rubber while the hub is
  // pulling away. Constrain only this rack increment. Sweep the full
  // substep again at the held angle, including any obstacle behind us.
  // With the rack held turn.extra is zero, so there is at most one retry.
  if(physical&&hit&&turn?.extra&&tyresOnly(hit.obstacle,car)){
    const motion=incoming(hit.pose,car,curvature(car,s.wheel),Math.sign(ds))
    if(closingSpeed(motion,hit,contactFrame(hit.a,hit.b,hit.pose))< -1e-7){
      s.targetReached=false
      s.returnMotion=null
      return move(s,layout,car,ds/horizontal,s.wheel,prev,span,physical,onImpact,false,profile)
    }
  }
  const start = s.pose
  let travel,retreat = 1e-7
  do {
    travel = hit ? Math.sign(ds)*Math.max(0,hit.distance-retreat) : ds
    s.pose = advance(start,car,wheel,travel)
    s.wheel = hit&&turn ? turn.wheelAt(Math.abs(travel)) : nextWheel
    if(!hit)break
    s.gap = nearest(s.pose,layout,car,null,s.wheel)
    // Clearance treats almost touching edges as contact. On a grazing arc,
    // leave just enough positive clearance to drive back along that arc.
    if (travel===0 || s.gap>0) break
    retreat*=2
  } while (true)
  if(profile?.road)groundPose(s.pose,layout,car,start.y)
  rollBy(s.roll,car,wheel,travel/horizontal,rim)
  if (hit) {
    // Timestamp the actual contact, before the tiny retreat for reversing.
    const elapsed=span*elapsedFraction(hit.distance,Math.abs(ds),Math.abs(prev),Math.abs(s.v))
    if(physical){
      const speed=(prev+(s.v-prev)*elapsed/span)*horizontal
      s.returnMotion=null
      const v=incoming(hit.pose,car,curvature(car,wheel),speed),frame=impactFrame(hit,layout,car)
      // At parking pace the tyres settle against the rubber together.
      // Avoid an off-centre impulse at whichever tyre was enumerated first.
      // Keep the contact sound, without a crash report or a second launch.
      if(hit.obstacle.kind==='wheelStop'&&Math.abs(speed)<=1.15&&
          Math.abs(Math.cos(hit.obstacle.yaw-hit.pose.yaw))>.94&&
          Math.abs(frame.n.x*Math.sin(hit.pose.yaw)-frame.n.z*Math.cos(hit.pose.yaw))>.94){
        s.v=0
        s.hold=true
        if(onImpact&&Math.abs(speed)>.035)reportImpact((o,closing)=>onImpact(o,closing),v,hit,frame)
        return elapsed
      }
      touch(s,hit)
      fixedState(s,impulse(v,frame,hit.pose,car),car)
      reportImpact(onImpact,v,hit,frame)
    }else stop(s,hit)
    return elapsed
  }
}

// Sweep each steering knuckle about its own centre. Use the actual Ackermann
// angle, then invert that angle back to handwheel degrees, including maps.
function steer(s,layout,car,target,physical=false,onSteerTouch,turnRate=TURN_RATE,clear=false) {
  if(clear){s.wheel=target;return}
  if (target===s.wheel) return
  const from = s.wheel
  const a0 = angles(car,from), a1 = angles(car,target)
  const delta = [a1.left-a0.left,a1.right-a0.right]
  const tires = frontTires(s.pose,car,from)
  if(tires.length===4){
    const start=angles(car,from,1),end=angles(car,target,1)
    delta.push(end.left-start.left,end.right-start.right)
  }
  // Each upright pivots about a fixed hub. Its full-height swept disc
  // also encloses every shorter chord used for low pavement edges.
  const radius=Math.hypot(tires[0].w,tires[0].l)/2
  let u=1, hit
  for (const obstacle of layout.obstacles) {
    const reach=radius+(obstacle.w+obstacle.l)/2+1e-9
    let boxes
    for (let i=0;i<tires.length;i++) {
      const hub=tires[i], k=delta[i]
      if (!k || !obstacle.outline&&(Math.abs(hub.x-obstacle.x)>reach||Math.abs(hub.z-obstacle.z)>reach)) continue
      boxes??=obstacle.h<tireRadius(car) ? frontTires(s.pose,car,from,obstacle.h) : tires
      const a=boxes[i]
      if (clearance(a,obstacle)>Math.abs(k)*radius+1e-10) continue
      const contour=obstacleContour(layout,obstacle)
      const t = firstContact(a,contour,{x:a.x,z:a.z,k,vx:0,vz:0},1)
      if (t===Infinity) continue
      const key = i%2?'right':'left', end = (i<2?a0:angles(car,from,1))[key]+t*k
      let lo=0,hi=1
      for (let n=0;n<36;n++) {
        const mid=(lo+hi)/2
        if ((angles(car,from+(target-from)*mid,i>>1)[key]-end)*k<0) lo=mid
        else hi=mid
      }
      if (hi<=u) {
        u=hi
        hit=contactInfo({a:{...a,yaw:a.yaw+t*k},b:contour,pose:s.pose,obstacle},layout,car)
      }
    }
  }
  s.wheel=target
  if (hit) {
    if(physical){
      if(hit.obstacle.kind!=='wheelStop'){touch(s,hit);onSteerTouch?.(hit.obstacle,0,hit)}
    }else stop(s,hit)
    let retreat = .0001
    do {
      s.wheel=from+Math.sign(target-from)*Math.max(0,u*Math.abs(target-from)-retreat)
      retreat*=2
      s.gap=nearest(s.pose,layout,car,null,s.wheel)
    } while (s.wheel!==from && s.gap===0)
    return u*Math.abs(target-from)/turnRate
  }
}
// CCD for the post-impact rigid twist. Use exactly the same height-aware
// proxies as normal driving, including mirror housings, wheel chords and
// the lower body profiles. Always sweep the possible second obstacle, not
// just the face on which the car first made contact.
function rigidHit(p,layout,car,wheel,v,dt){
  const max=edgeSpeed(v,car), motion={x:p.x,z:p.z,vx:v.vx,vz:v.vz,k:v.omega}
  let first=Infinity,pair
  const bound=()=>Math.min(first,dt)*max+1e-9
  pairs(p,layout,car,wheel,(a,b,o,d)=>{
    if(d>bound())return
    // A resting vertex is not a new hit while travelling tangent or away.
    const horizon=Math.min(first,dt)
    if(d<2e-6&&staysOutside(a,b,p,v,contactFrame(a,b,p).n,horizon))return
    const time=firstContact(a,b,motion,horizon)
    if(time<first){first=time;pair={a,b,obstacle:o}}
  },bound)
  if(first===Infinity)return
  const pose=twistPose(p,v,first)
  return contactInfo({...pair,a:relocate(pair.a,p,pose),pose,time:first},layout,car)
}

// One <= 1/120 s segment on/just leaving the contact manifold. Only a
// centimetre-scale separation AND settled tyre motion switch the car back
// to its usual no-slip model; held gas is not accumulated behind a wall.
function contactStep(s,layout,car,wheelTarget,free,target,rate,dt,onImpact,onSteerTouch,turnRate,profile){
  const v0=s.rigid,turn=free?returningWheel(s,s.v*dt,dt,profile):
    s.wheel+Math.max(-turnRate*dt,Math.min(turnRate*dt,wheelTarget-s.wheel))
  const tyreTime=steer(s,layout,car,turn,true,onSteerTouch,turnRate)
  s.targetReached=s.wheel===wheelTarget
  const k=profile?.road?curvature(car,freeArc(s,car,profile,s.wheel,Math.abs(s.v),0)):curvature(car,s.wheel),p=s.pose
  let v=grounded(v0,p,car,k,target,rate,dt)
  let remaining=dt,first=tyreTime
  // At a corner several constraints can arrive simultaneously. Remove
  // only the closing impulse at each; never advance an unchecked remainder.
  for(let i=0;i<8&&remaining>1e-12;i++){
    const bound=edgeSpeed(v,car)
    if(bound<1e-12)break
    const from=s.pose,hit=rigidHit(from,layout,car,s.wheel,v,remaining)
    const used=hit?hit.time:remaining
    const atContact=twistVelocity(v,used)
    const frame=hit&&impactFrame(hit,layout,car)
    const after=hit&&impulse(atContact,frame,hit.pose,car)
    // A nearly head-on load can leave a tiny lateral/yaw residual on
    // curved bumpers. Static tyre friction resists this only on a verified
    // contact. Keep rolling along a wall or separating from it freely.
    const stick=hit&&bound<.02&&edgeSpeed(after,car)<=Math.min(.003,.2*bound)
    const restingLoad=stick&&v0.still&&used*bound<=4e-6
    const safe=hit?Math.max(0,used-2e-7/bound):used
    if(safe&&!restingLoad){
      s.pose=twistPose(from,v,safe)
      rollTwist(s.roll,car,s.wheel,from,v,safe)
    }
    if(!hit){v=atContact;remaining=0;break}
    first??=dt-remaining+used
    touch(s,hit)
    if(!restingLoad)reportImpact(onImpact,atContact,hit,frame)
    if(stick){
      v={vx:0,vz:0,omega:0,sign:v.sign}
      remaining=0
      break
    }
    remaining-=used
    if(remaining>0&&!resting(after,car)){
      // A micron-scale contact skin handles the O(dt²) curvature of a
      // grazing vertex. Apply only an outward correction and only if all
      // other obstacles leave room. Normal impulses still determine velocity.
      const n=frame.n,skin=3e-6
      const safeGap=nearest(s.pose,layout,car,null,s.wheel)
      if(safeGap<skin){
        const corrected={...s.pose,x:s.pose.x+n.x*skin,z:s.pose.z+n.z*skin}
        if(nearest(corrected,layout,car,null,s.wheel)>safeGap)s.pose=corrected
      }
    }
    v=after
  }
  if(remaining>1e-12){
    // A jam that exhausted the manifold iterations must not report a
    // chassis speed the swept motion never achieved (nor bank that speed).
    const x=(s.pose.x-p.x)/dt,z=(s.pose.z-p.z)/dt,w=(s.pose.yaw-p.yaw)/dt
    const ratio=Math.min(1,Math.hypot(x,z)/Math.max(1e-12,Math.hypot(v.vx,v.vz)))
    v={...v,vx:v.vx*ratio,vz:v.vz*ratio,omega:Math.sign(v.omega)*Math.min(Math.abs(w),Math.abs(v.omega))}
  }
  if(profile?.road&&s.pose!==p)groundPose(s.pose,layout,car,p.y)
  s.gap=nearest(s.pose,layout,car,null,s.wheel)
  fixedState(s,v,car)
  const yaw=s.pose.yaw,sn=Math.sin(yaw),cs=Math.cos(yaw),fore=v.vx*sn-v.vz*cs
  if(s.gap>.005 && (s.rigid.still||
    Math.abs(v.vx*cs+v.vz*sn-(car.l/2-car.rear)*k*fore)<.008 && Math.abs(v.omega-k*fore)<.008)){
    s.v=s.rigid.still?0:fore
    delete s.rigid
  }
  return first
}

// A single conservative clearance test can cover every substep of a free
// frame. Use the same sections as sweep, including low kerbs. Every point
// travels at most the axle path plus the yaw arc and any knuckle rotation.
// Never trust a previous frame's gap to rule out a freshly edited obstacle.
function clearFrame(s,layout,car,dt,turning,profile,gas){
  // Bound only the arc reachable from this pose, still allowing full
  // throttle and the fastest steering or self-centring rate for all dt.
  const span=turning?dt*Math.max(TURN_RATE,profile.steer):0
  const k=Math.max(Math.abs(curvature(car,s.wheel-span)),Math.abs(curvature(car,s.wheel+span)))
  const radius=Math.hypot(tireRadius(car),tireWidth(car)/2)
  const reach=Math.hypot(car.w/2+(car.mirrorOverhang??mirrorWidth),car.l-car.rear)+radius
  const v=Math.abs(s.v)
  // A downhill launch in free driving can exceed the entire parking
  // envelope. Bound it by tyre force plus gravity in any direction.
  const speed=!v&&s.hold&&!gas?0:profile.road?v+22*dt:Math.min(Math.max(MAX_SPEED,v),v+dt*profile.gas)
  let bound=dt*speed*(1+k*reach)+1e-8
  if(turning){
    // Both road-wheel angles are monotone in the handwheel angle.
    // This interval also covers switching to self-centring mid-frame.
    const lo=angles(car,s.wheel-span),hi=angles(car,s.wheel+span)
    bound+=radius*Math.max(hi.left-lo.left,hi.right-lo.right)
  }
  if(s.gap<=bound)return false
  pairs(s.pose,layout,car,s.wheel,(_a,_b,_o,d)=>{
    if(d<=bound)bound=0
  },()=>bound,turning)
  return bound>0
}

// Signed rear-axle velocity in m/s. Braking to a stop latches auto-hold.
// Return seconds from frame start to first contact, otherwise undefined.
export function step(s, layout, car, input, dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const count = Math.ceil(120 * dt), h = dt / count;
  const bus=layout.session?.bus
  // Door and traction interlocks below do not press the driver's air pedal.
  if(bus)bus.serviceBrake=!!pedalLevel(input.brake)
  const heavy=layout.freeDrive&&bus?.heavy&&bus.heavy===car.heavy
  if(bus&&!heavy&&(bus.frontOpen||bus.middleOpen||bus.front||bus.middle||bus.air<480||!bus.charge)){
    input={...input,gas:0,brake:1,creep:false}
  }
  const direction = s.gear === 'R' ? -1 : s.gear === 'D' ? 1 : 0;
  const brake = pedalLevel(input.brake);
  const gas = direction !== 0 && !brake ? pedalLevel(input.gas) : 0;
  // An explicit level interpolates the existing parking speed/acceleration
  // envelope. This is a training model, not a measured pedal map for any car.
  // With creep enabled the neutral point is the existing creep envelope.
  const profile=layout.freeDrive?freeProfile(layout,car):input.realistic?parkingDrive(car):null
  const road=profile?.road,dryGrip=road?.grip
  if(road&&s.pose.gradeAngle===undefined)groundPose(s.pose,layout,car)
  let survey=road&&roadUnder(layout,s.pose)
  const coast=profile?.coast??COAST_RATE
  const baseSpeed = input.creep ? (profile?profile.creep/3.6:CREEP_SPEED) : 0;
  const baseRate = input.creep ? coast : 0;
  const demandSpeed = gas === 1 ? MAX_SPEED : baseSpeed + gas * (MAX_SPEED - baseSpeed);
  const fullRate=profile?.gas??GAS_RATE
  const demandRate = gas === 1 ? fullRate : baseRate + gas * (fullRate - baseRate);
  // Even a light service-brake input should not slow a coasting car *less*
  // than releasing the pedals, nor allow the accelerator to propel it.
  const brakeRate = COAST_RATE + brake * (BRAKE_RATE - COAST_RATE);
  const requested = input.center ? 0 : input.steering ? input.steering * car.lock : input.target ?? s.wheel;
  let wheelTarget = Math.max(-car.lock, Math.min(car.lock, requested));
  // 0/omitted = hold, 1 = forward only, 2 = forward and assisted reverse.
  const released=!input.held&&!input.center&&!input.steering&&
    (input.target==null||input.releaseTarget)&&
    (input.returnMode===2||input.returnMode===1&&direction>0)&&direction!==0;
  if (!released || !s.v || input.target!=null) s.returnMotion=null;
  let free=released&&wheelTarget===s.wheel;
  s.targetReached=wheelTarget===s.wheel;
  const previousRoll=s.roll,physical=input.physicalContact===true;
  const startPose=s.pose,startWheel=s.wheel;
  const clear=profile&&count>=3&&!s.rigid&&(gas||s.v||wheelTarget!==s.wheel)&&
    clearFrame(s,layout,car,dt,wheelTarget!==s.wheel||released&&!!s.wheel||road&&input.steering,profile,gas)

  let first, activeFrameTime=0;
  s.hit = false;
  delete s.contact;
  for (let i = 0; i < count; i++) {
    const startSpeed=s.v,substepPose=s.pose
    if(road)setRoadGrip(s,layout,road,dryGrip,survey,car)
    if(road&&input.steering&&!input.center)wheelTarget=keyWheel(car,s.v,input.steering)
    // Presets, wheel dragging and the timed centring aid retain their
    // calibrated rate. Only sustained directional input changes with load.
    const turnRate=profile&&input.steering&&!input.center
      ? profile.steer*(.88+.12*Math.min(1,Math.abs(s.v)/1.2))/(road?1+.21*Math.max(0,Math.abs(s.v)-2):1):TURN_RATE
    const diesel=heavy&&heavyPedals(bus,s,car,road,direction,gas,brake,baseSpeed,h)
    if (s.gear === 'P') {
      const nextWheel = s.wheel + Math.max(-turnRate*h, Math.min(turnRate*h, wheelTarget - s.wheel));
      const contactTime=steer(s,layout,car,nextWheel,physical,input.onSteerTouch,turnRate,clear);
      if(contactTime!==undefined){
        if(!physical)return i*h+contactTime;
        first??=i*h+contactTime;
      }
      s.targetReached=s.wheel===wheelTarget;
      s.v = 0;
      s.hold = true;
      if(profile)settleRide(s,startSpeed,0,h,car)
      if(road)settleRoad(s,car,survey,h)
      continue;
    }
    if (gas) s.hold = false;
    const drive=diesel||road&&freePedals(s,car,profile,direction,gas,brake,baseSpeed,h)
    const creep=profile&&!road&&!gas&&baseSpeed&&s.wheel
      ?turningCreep(baseSpeed,car.wb,curvature(car,s.wheel)):demandSpeed
    const target = drive?drive.target:s.hold || brake || !demandSpeed ? 0 : direction * creep;
    // Above a reduced setpoint, backing off the throttle coasts; it does not
    // apply the service brake. Preserve the historical full-pedal endpoint.
    const rate = drive?drive.rate:profile?pedalRate(s,profile,h,gas,brake,target,demandRate):brake ? brakeRate : !gas || (gas < 1 && Math.abs(s.v) > demandSpeed)
      ? COAST_RATE : demandRate;
    // End a substep at each rate change. After a brake stop any remaining
    // turn is stationary. Reaching a steering target leaves a fixed arc.
    let remaining=h;
    while (remaining>0) {
      activeFrameTime=i*h+h-remaining;
      if(physical&&s.rigid){
        const restingLoad=s.rigid.still&&target!==0&&s.wheel===wheelTarget&&remaining===h&&
          !s.pitchMotion&&!s.rollMotion&&!s.pitchRate&&!s.rollRate&&!s.roadRide?.active
        if(s.roll===previousRoll)s.roll=copyRoll(s);
        const time=contactStep(s,layout,car,wheelTarget,free,target,rate,remaining,input.onImpact,input.onSteerTouch,turnRate,profile);
        if(time!==undefined)first??=activeFrameTime+time;
        // A full substep verified the same stationary constraint. Repeating
        // identical pressure on a fixed obstacle within this frame cannot
        // move it. Recheck from scratch on the very next input/frame.
        if(restingLoad&&s.rigid?.still&&s.pose===startPose&&time!==undefined){
          if(road)s.axleThrust=s.releaseDrag=0
          return first
        }
        // Contact recovery may already have removed the settled rigid state.
        if(brake && !s.v && (!s.rigid||s.rigid.still))s.hold=true;
        break;
      }
      const prev=s.v, ramp=Math.abs(target-prev)/rate;
      const turn=free?0:Math.abs(wheelTarget-s.wheel)/turnRate;
      const span=Math.min(remaining, ramp||Infinity, turn||Infinity);
      s.v = ramp<=span ? target : prev+Math.sign(target-prev)*rate*span;
      // Scalar acceleration along travel, regardless of R or D. It only
      // feeds the DM-i display and never alters the integration.
      if(car.id==='sealdmi')s.driveAcceleration=(ramp<=span?0:Math.sign(Math.abs(target)-Math.abs(prev))*rate)+
        (road?direction*9.80665*Math.sin(s.pose.gradeAngle):0);
      // With creep disabled the car can also coast all the way to rest.
      if (target === 0 && s.v === 0) s.hold = true;
      const ds=(prev+s.v)*span/2;
      const nextWheel=free?returningWheel(s,ds,span,profile)
        :turn<=span?wheelTarget:s.wheel+Math.sign(wheelTarget-s.wheel)*turnRate*span;
      if (!s.v) s.returnMotion=null;
      // A fast swipe may end before the rack has reached its last commanded
      // angle. Start the release at that instant, even inside a long frame.
      if (turn<=span) {
        s.targetReached=true;
        free=released;
      }
      // Recorded frames share the old array. Copy only on this frame's first move.
      if (ds!==0 && s.roll===previousRoll) s.roll=copyRoll(s);
      const contactTime=ds!==0 ? move(s,layout,car,ds,nextWheel,prev,span,physical,input.onImpact,clear,profile)
        : steer(s,layout,car,nextWheel,physical,input.onSteerTouch,turnRate,clear);
      if(contactTime!==undefined){
        if(!physical)return activeFrameTime+contactTime;
        first??=activeFrameTime+contactTime;
      }
      remaining-=s.rigid&&contactTime!==undefined?contactTime:span;
    }
    if(road){
      if(!s.v){s.lateralLoad=s.cornerDemand=s.pathCurvature=0}
      // Glancing contact can leave the car travelling along a wall.
      // Brake pressure and drive force still build over successive steps.
      // Unload only once pinned, including signed torque in reverse.
      if(s.rigid?.still||!s.v&&!gas)s.axleThrust=s.releaseDrag=0
      const gradeLoad=9.80665*Math.sin(s.pose.gradeAngle)*Math.min(1,Math.abs(s.v))
      settleRide(s,startSpeed,0,h,car,gradeLoad,s.lateralLoad||0)
      if(s.pose!==substepPose)survey=roadUnder(layout,s.pose)
      settleRoad(s,car,survey,h,(startSpeed+s.v)/2)
    }else if(profile)settleRide(s,startSpeed,curvature(car,s.wheel),h,car)
  }
  // The free-motion integrator consumes the exact sweep, not the distance
  // readout. Measure that once at the final pose. Contacts still refresh
  // clearance immediately for retreat, solver recovery and early returns.
  if(!s.rigid&&(road||s.pose!==startPose||s.wheel!==startWheel))
    s.gap=nearest(s.pose,layout,car,null,s.wheel);
  return first;
}

// Fast validation emits one frame per steering or travel segment. Both modes
// still sweep every point of each arc and every intermediate tyre angle.
export function demoFrames(layout, car, {keyframesOnly=false}={}) {
  const s = createState(layout, car);
  const frames = [];
  let t = 0;
  function save() {
    frames.push({...s, pose:{...s.pose}, t});
  }
  function animate(seconds, update) {
    const n = keyframesOnly && seconds>0 ? 1 : Math.ceil(seconds / .04);
    for (let i = 1; i <= n; i++) {
      t += seconds / n;
      update(i / n);
      save();
      if (s.hit) break;
    }
  }
  function turn(wheel) {
    const start = s.wheel, startTime=t;
    animate(Math.abs(wheel - start) / TURN_RATE, u => {
      steer(s,layout,car,u===1?wheel:start + (wheel - start) * u);
      if(!s.hit)s.gap=nearest(s.pose,layout,car,null,s.wheel);
      if (s.hit) t=startTime+Math.abs(s.wheel-start)/TURN_RATE;
    });
  }
  save();
  for (const {wheel, ds} of layout.route) {
    if (ds === 0) continue;
    s.gear = ds < 0 ? 'R' : 'D';
    turn(wheel);
    if (s.hit) return frames;
    // Symmetric speed profile with a cruise section for longer segments.
    const start = s.pose, length = Math.abs(ds), a = 1;
    const peak = Math.min(1.2, Math.sqrt(a * length));
    const ramp = peak / a, total = ramp + length / peak;
    const startTime=t;
    let previous = 0;
    animate(total, u => {
      const elapsed = u * total, remaining = total - elapsed;
      const distance = elapsed < ramp ? a * elapsed ** 2 / 2
        : remaining < ramp ? length - a * remaining ** 2 / 2
        : peak * (elapsed - ramp / 2);
      s.v = u === 1 ? 0 : Math.sign(ds) * Math.min(peak, a * elapsed, a * remaining);
      s.hold = u === 1;
      s.braking=remaining<=ramp;
      if(car.id==='sealdmi')s.driveAcceleration=u===1?0:remaining<=ramp?-a:elapsed<ramp?a:0;
      const travel=Math.sign(ds)*(distance-previous);
      const hit = sweep(s.pose,layout,car,wheel,travel);
      s.roll=rollBy(copyRoll(s),car,wheel,hit?Math.sign(ds)*hit.distance:travel);
      if (hit) {
        const d=previous+hit.distance, rampDistance=a*ramp*ramp/2;
        t=startTime+(d<rampDistance ? Math.sqrt(2*d/a)
          : length-d<rampDistance ? total-Math.sqrt(2*Math.max(0,length-d)/a)
          : d/peak+ramp/2);
        stop(s,hit);
        s.pose = hit.pose;
        s.gap = 0;
        return;
      }
      previous = distance;
      s.pose = advance(start, car, wheel, Math.sign(ds) * distance);
      s.gap = nearest(s.pose, layout, car, null, wheel);
    });
    if (s.hit) return frames;
  }
  turn(0);
  if (s.hit) return frames;
  s.gear = 'P';s.braking=false;
  s.v = 0;
  s.hold = true;
  t += .04;
  save();
  return frames;
}
