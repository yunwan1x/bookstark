import {angles} from '../../physics/physics.js'
import {wheelLoad} from '../../physics/tire-load.js'
import {roadProfile,lateralCapacity} from '../../physics/road-drive.js'
import {passengerRide,suspensionFor} from '../../physics/suspension.js'

// Small-angle dry-road bicycle model. The lane planner specifies the path
// of the vehicle centre. Solve for the heading and steering required for the
// tyres to follow it, including lateral compliance and a sprung body.
// Coefficients below are illustrative, not measured for a particular trim.
const gravity=9.80665
function wheelFrame(p,car){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  const u=Math.cos(p.gradeAngle),v=Math.sin(p.gradeAngle)
  const a=Math.cos(p.bankAngle),b=Math.sin(p.bankAngle)
  const {left,right}=angles(car,p.wheel)
  return {fx:s*u,fy:v,fz:-c*u,rx:c*a-s*v*b,ry:u*b,rz:s*a+c*v*b,left,right}
}
function spring(frequency,damping){
  const w=2*Math.PI*frequency
  let value=0,rate=0
  return (dt,target)=>{
    // Implicit midpoint step for x'' + 2*zeta*w*x' + w²*(x-target) = 0.
    const q=.5*dt*w
    const mid=(rate+w*q*(target-value))/(1+2*damping*q+q*q)
    rate=2*mid-rate
    value+=dt*mid
    return value
  }
}

export function chassis(car,ego,heading,profile=roadProfile(car)){
  const rear=car.l/2-car.rear,base=car.wb
  const roll=spring(car.suv?1.18:1.42,.62),pitch=spring(1.31,.7)
  const model=suspensionFor(car)
  function tilt(dt,load,grade){
    const drive=ego.a+gravity*Math.sin(grade)
    if(model)return passengerRide(ego,car,model,drive,load,dt)
    ego.rollMotion=roll(dt,load*(car.suv?.0071:.0055))
    ego.pitchMotion=pitch(dt,drive*(car.suv?.0044:.0036))
  }
  // Equivalent axle cornering stiffness per unit of supported mass.
  // The front axle has slightly more compliance, giving mild understeer.
  const frontStiffness=car.suv?102:117,rearStiffness=car.suv?119:134
  const radii=[wheelLoad(car).rolling,wheelLoad(car,true).rolling]
  let prior=wheelFrame(ego,car)
  ego.rolling=[0,0,0,0]
  delete ego.support
  ego.pitchRate=ego.rollRate=0
  Object.assign(ego,{correction:0,correctionRate:0,frontSlip:0,rearSlip:0,
    lateralAcceleration:0,lateralLoad:0,cornerDemand:0,pitchMotion:0,rollMotion:0,pathYaw:heading})
  return {
    centre(dt,time){
      // Disturbed lane-centering servo. A slowly changing crosswind and
      // residual cornering load give bounded, time-continuous corrections.
      const gust=.053*Math.sin(.787*time)+.029*Math.sin(1.227*time)+.018*Math.sin(.013*ego.s+time*.176)
      // Limit lateral correction after taking over a turn from the player.
      const demand=gust-.047*ego.lateralLoad-2.78*ego.correctionRate-2.65*ego.correction
      const a=Math.max(-4.5,Math.min(4.5,demand))
      ego.correction+=dt*(ego.correctionRate+.5*a*dt)
      ego.correctionRate+=dt*a
      return ego.correction
    },
    spin(start,end){
      // Project each hub's ground displacement onto the wheel's rolling
      // direction, including the different arcs, crossfall and lateral slip.
      // Integrate at the physics step even if one frame spans many steps.
      const p=prior,q=wheelFrame(ego,car)
      for(let i=0;i<4;i++){
        const track=i<2?car.track:car.rearTrack??car.track
        const x=(i%2?.5:-.5)*track,z=i<2?base-rear:-rear
        const steer=i===0?(p.left+q.left)/2:i===1?(p.right+q.right)/2:0
        const a=Math.cos(steer),b=Math.sin(steer)
        const dx=end.x-start.x+x*(q.rx-p.rx)+z*(q.fx-p.fx)
        const dy=end.y-start.y+x*(q.ry-p.ry)+z*(q.fy-p.fy)
        const dz=end.z-start.z+x*(q.rz-p.rz)+z*(q.fz-p.fz)
        const fx=(p.fx+q.fx)*a+(p.rx+q.rx)*b
        const fy=(p.fy+q.fy)*a+(p.ry+q.ry)*b
        const fz=(p.fz+q.fz)*a+(p.rz+q.rz)*b
        ego.rolling[i]-=(fx*dx+fy*dy+fz*dz)/(Math.hypot(fx,fy,fz)*radii[i>>1])
      }
      prior=q
    },
    // Forward bicycle model for both player-steered modes. Unlike steer(),
    // the driver supplies curvature, not a path prescribed by the planner.
    drive(dt,travel,command,start){
      const speed=travel/dt
      const v2=speed*speed
      let k=command/(1+v2*(1/frontStiffness-1/rearStiffness)/base)
      const bank=gravity*Math.cos(start.gradeAngle)*Math.sin(start.bankAngle)
      const available=Math.max(Math.abs(bank),lateralCapacity(profile,speed,ego.a,start.gradeAngle,start.bankAngle))
      let load=ego.cornerDemand=k*v2+bank
      if(v2>1e-6&&Math.abs(load)>available){
        load=Math.sign(load)*available
        k=(load-bank)/v2
      }
      const blend=-Math.expm1(-travel/.66)
      ego.frontSlip+=(load/frontStiffness-ego.frontSlip)*blend
      ego.rearSlip+=(load/rearStiffness-ego.rearSlip)*blend
      ego.yaw+=travel*k
      // Advance the velocity vector with the turn before relaxing slip.
      // Snapping it to the static slip angle at speed steers into the
      // barrier for the first frames when counter-steering away from it.
      ego.pathYaw+=travel*k
      const error=ego.yaw+Math.atan(rear*k)-ego.rearSlip-ego.pathYaw
      const align=-Math.expm1(-travel/(.66+.31*speed))
      ego.pathYaw+=align*Math.atan2(Math.sin(error),Math.cos(error))
      ego.lateralAcceleration=k*v2
      ego.lateralLoad=load
      tilt(dt,load,start.gradeAngle)
    },
    steer(dt,start,end,tangent){
      ego.cornerDemand=0
      const dx=end.x-start.x,dz=end.z-start.z
      const meanGrade=.5*(start.gradeAngle+end.gradeAngle)
      const speed=(ego.v-.5*dt*ego.a)*Math.cos(meanGrade)
      const bank=(start.bankAngle+end.bankAngle)*.5
      const lateral=speed*(tangent-ego.pathYaw)/dt
      ego.pathYaw=tangent
      ego.lateralAcceleration=lateral
      const load=lateral*Math.cos(bank)+gravity*Math.cos(meanGrade)*Math.sin(bank)
      ego.lateralLoad=load
      // First order relaxation over a fraction of a wheel revolution.
      const blend=-Math.expm1(-dt*speed/.66),previous=ego.rearSlip
      ego.frontSlip+=(load/frontStiffness-ego.frontSlip)*blend
      ego.rearSlip+=(load/rearStiffness-ego.rearSlip)*blend
      // The rear contact velocity makes angle -alphaR with the body.
      // Resolve the displacement chord against the midpoint wheel axes.
      const sn=Math.sin(ego.yaw),cs=Math.cos(ego.yaw)
      const right=dx*cs+dz*sn,forward=dx*sn-dz*cs
      const slip=Math.tan(.5*(previous+ego.rearSlip))
      const turn=2*Math.atan2(right+slip*forward,2*rear*Math.cos(meanGrade)+forward-slip*right)
      ego.yaw+=turn
      // Relative velocity at the front axle plus the front slip angle.
      // Use the existing steering calibration to invert this wheel angle.
      const beta=Math.tan(tangent-ego.yaw),r=Math.tan(ego.rearSlip)
      const delta=Math.atan((beta+r)*base/rear-r)+ego.frontSlip
      tilt(dt,load,meanGrade)
      return Math.tan(delta)/base
    }
  }
}

// Only the sprung body moves. Tyre contact, the road and the exterior
// chase camera stay in their own ground frame.
export function cabinPose(p){
  return {...p,gradeAngle:p.gradeAngle+p.pitchMotion,bankAngle:p.bankAngle+p.rollMotion}
}
