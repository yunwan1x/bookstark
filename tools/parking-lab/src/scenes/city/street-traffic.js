import {pedestrianGap} from './foot-traffic.js'
import {bay,taxiOffset as width,taxiAngle,closedAt,doorRange,boardingAge,boardingBlocked} from './taxi-boarding.js'
import {clamp,rise,kerbHeight,edge,pose} from './route.js'
import {trafficModel} from '../highway/highway-sim.js'

// The white B17 is the fourth car at the final signal. Follow the same
// car into and out of the lay-by so that its plate and wheel travel persist.
export const taxiId=591
// The driver can see the barrier start to rise from 75 m upstream.
// Allow for the driveway's lateral offset and the 6 m wheel blend.
export const gateRange=86
const signAt=6192
const offset=s=>width*rise(6213,6239,s)*(1-rise(6241,6262,s))
const heading=s=>Math.atan((offset(s+.5)-offset(s-.5)))
const entrance=5850,radius=5,initial=10.96
const straight=initial-radius,turn=straight+Math.PI/2*radius
export function gateLift(q){
  const {resident,residentClear}=q.starts??{}
  if(resident==null)return 0
  return rise(.09,1.46,q.t-resident)*(residentClear==null?1:1-rise(.49,2.07,q.t-residentClear))
}
export function residentCar(){
  return {s:entrance,x:initial,v:0,distance:0,brake:true,angle:-Math.PI/2}
}

function advance(c,goal,dt,accel,braking,space=Infinity){
  const prior=c.v
  c.v=Math.min(space/dt,clamp(goal,Math.max(0,prior-dt*braking),prior+dt*accel))
  c.brake=c.v<.07||c.v<prior-dt*.36
  return c.v*dt
}
function cruise(c,s,lead,v,limit,dt,clear){
  const room=Math.max(0,lead-s-7.68)
  const pace=Math.min(limit,Math.sqrt(v*v+4.15*room),Math.max(0,v+(room-c.v*1.26)*.78))
  return advance(c,Math.min(pace,Math.sqrt(4.15*clear)),dt,1.91,3.4,Math.min(room,clear))
}
function pullUp(c,space,v,dt){
  return advance(c,Math.min(v,Math.sqrt(3.21*space)),dt,1.16,2.25,space)
}

// Allow the car to inch up to the kerb, but not into the running lane.
// A short gap behind the player belongs to the following car. In a much
// longer gap the resident can enter first and the following car will yield.
export function updateResident(q,dt,person){
  if(q.s<5775)return
  const c=q.resident,at=q.starts
  at.resident??=q.t
  if(q.t-at.resident<1.52)return
  const clear=pedestrianGap(person,c.s,c.x,c.angle)
  if(at.residentJoin==null){
    const remaining=initial-4.5-c.distance
    c.distance+=pullUp(c,Math.min(clear,Math.max(0,remaining)),.58+.91*rise(.4,2.1,remaining),dt)
    if(remaining<.001&&c.v<.08){
      at.residentLook??=q.t
      const gap=entrance-q.tail
      if(q.t-at.residentLook>1.06&&q.s>entrance+15&&(gap< -15||gap>Math.max(60,q.tailV*6.5+10))){
        at.residentJoin=q.t
        c.aheadOfTail=gap>0
      }
    }
  }else{
    const s=entrance+radius+c.distance-turn
    const lead=c.aheadOfTail?q.s:q.tail,v=c.aheadOfTail?q.v:q.tailV
    const cap=2.9+6.84*rise(turn-1,turn+14,c.distance)
    c.distance+=cruise(c,s,lead,v,cap,dt,clear)
  }
  const a=clamp((c.distance-straight)/radius,0,Math.PI/2)
  c.s=entrance+radius*(1-Math.cos(a))+Math.max(0,c.distance-turn)
  c.x=radius*(1-Math.sin(a))+Math.max(0,straight-c.distance)
  c.angle=a-Math.PI/2
  if(c.x<=5.41)at.residentClear??=q.t
}

export function updateTaxi(q,c,dt,person){
  const clear=pedestrianGap(person,c.s,offset(c.s),heading(c.s))
  const at=q.starts
  if(at.taxiLeave==null){
    c.s+=pullUp(c,Math.min(clear,Math.max(0,bay-c.s)),Math.min(10.9,5.84+5.06*rise(25,54,bay-c.s)),dt)
    if(c.s>=bay&&c.v===0)at.taxiStop??=q.t
    const age=boardingAge(q)
    q.taxiBlocked=!!person&&age>0&&age-dt<closedAt&&boardingBlocked(person)
    if(q.taxiBlocked)q.taxiDelay=(q.taxiDelay||0)+dt
    if(at.taxiStop!=null&&q.t-at.taxiStop>11.6&&boardingAge(q)>=closedAt&&Math.min(q.s,q.tail,q.resident.s)>bay+17){
      at.taxiSignal??=q.t
      if(q.t-at.taxiSignal>1.4)at.taxiLeave=q.t
    }
  }else{
    const behind=q.tail<q.resident.s
    c.s+=cruise(c,c.s,behind?q.tail:q.resident.s,behind?q.tailV:q.resident.v,9.4,dt,clear)
  }
  const yaw=heading(c.s)
  c.offset=offset(c.s)
  c.heading=yaw
  c.travel=(c.travel??0)+dt*c.v*(1/Math.cos(yaw)-1)
  c.signal=at.taxiSignal!=null?(c.s<6262?-1:0):c.s>signAt&&(at.taxiStop==null||q.t-at.taxiStop<1.1)?1:0
}
export function homeLead(q){
  const last=q.homeCars.at(-1)
  return last.offset>2.52+Math.max(0,q.off)?q.homeCars.at(-2):last
}

// The entrance apron is level, but the footway follows the street grade.
// Sample each tyre as the car turns down the rolled kerb. The best fit
// plane gives the body pose, the residuals are the four suspension offsets.
function driveHeight(v,c){
  const spec=trafficModel(v.id)
  const rear=spec.rear-spec.l/2,front=rear+spec.wb
  const sin=Math.sin(c.angle),cos=Math.cos(c.angle)
  const floor=pose(entrance).y+.16
  function sample(along,across){
    const s=c.s+along*cos-across*sin
    const x=c.x+along*sin+across*cos,d=x-edge(s)
    // Ease over the short vertical lip across one tyre contact patch.
    const ramp=pose(s).y+kerbHeight(d)*rise(-.075,.075,d)
    return ramp+(floor-ramp)*rise(5.76,7.51,x)
  }
  const fl=sample(front,-spec.track/2),fr=sample(front,spec.track/2)
  const rl=sample(rear,-spec.rearTrack/2),rr=sample(rear,spec.rearTrack/2)
  const pitch=((fl+fr)-(rl+rr))/(2*spec.wb)
  const roll=((fr-fl)/spec.track+(rr-rl)/spec.rearTrack)*.5
  v.gradeAngle=Math.atan(pitch)
  v.bankAngle=Math.atan(roll)
  v.y=(rl+rr)/2-rear*pitch+.004
  const f=(fr-fl-roll*spec.track)/2,r=(rr-rl-roll*spec.rearTrack)/2
  v.wheelOffsets=[-f,f,-r,r]
}

function keepDetail(q,v,range){
  // The ordinary stream marks anything beyond 29 m as a crossing
  // vehicle. Both passes must use the extended range for these events.
  v.detailRange=range
  v.crossing=Math.hypot(v.s-q.s,v.offset-q.off)>range
}
export function streetTraffic(q,add){
  const s=q.s
  if(s>450&&s<850){
    const car=add(600,726,7.05,0,true,0)
    if(car){car.schoolPickup=true;car.parked=true}
  }
  for(const c of q.homeCars){
    const v=add(c.id,c.s,c.offset||0,c.heading||0,c.brake,c.s+(c.travel||0),c.signal,c.v)
    if(v&&v.id===taxiId){
      const age=boardingAge(q)
      v.taxi=true
      v.rearDoor=taxiAngle(age)*(1-rise(doorRange-4,doorRange,Math.abs(q.s-bay)))
      keepDetail(q,v,doorRange+9)
      v.fare=age>=closedAt
      v.steerCurve+=heading(c.s+.5)-heading(c.s-.5)
      v.parked=q.starts.taxiStop!=null&&q.starts.taxiLeave==null
    }
  }
  const c=q.resident
  if(s<entrance-267||c.s<s-119)return
  const v=add(599,c.s,c.x,c.angle,c.brake,c.distance,c.distance<turn?1:0,c.v)
  if(!v)return
  v.resident=true
  if(c.distance<turn+34)keepDetail(q,v,gateRange-(gateRange-29)*rise(turn,turn+34,c.distance))
  if(c.distance<turn)driveHeight(v,c)
  v.steerCurve+=c.distance>=straight&&c.distance<turn?1/radius:0
}
