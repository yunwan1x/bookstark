import {hingeX,hingeZ} from '../city/taxi-boarding.js'
import {clamp,smooth} from './traffic-path.js'
import {overlaps} from './traffic-flow.js'

function occupied(probe,city,others){
  for(const v of others)if(overlaps(probe,v,.15))return true
  for(const v of city)if(overlaps(probe,v,.14))return true
  return false
}

// A single rear leaf swings towards passing traffic. Both side and pivot
// follow the parked vehicle's small placement and orientation errors.
function opening(slot){
  const car=slot.car,c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  const leaf={kind:'traffic',name:'路边车门',y:car.y,w:.134,h:1.39,l:1,v:0}
  let age=-1
  function place(angle){
    const x=-hingeX-.5*Math.sin(angle),z=hingeZ+.5*Math.cos(angle)
    leaf.x=car.x+c*x-s*z
    leaf.z=car.z+s*x+c*z
    leaf.yaw=car.yaw+angle
  }
  return (p,dt,city,others)=>{
    if(!slot.busy){age=-1;slot.leftDoor=0;return}
    const dx=car.x-p.x,dz=car.z-p.z,d=dx*s-dz*c
    if(dx*dx+dz*dz>74**2)age=-1
    if(age<0&&d>4&&d<23&&Math.abs(dx*c+dz*s)<6)age=0
    if(age<0||age>=6.25){slot.leftDoor=0;return}
    const t=age+dt
    const angle=.14*smooth(t/.52)+.94*smooth((t-.66)/.84)-1.08*smooth((t-5.1)/1.14)
    place(angle)
    if(angle>.001&&occupied(leaf,city,others)){
      place(slot.leftDoor||0)
    }else{
      slot.leftDoor=angle
      age=t
    }
    if(slot.leftDoor>.001)return leaf
  }
}

// The delivery rider rolls up from the cul-de-sac, waits at the sight line,
// then joins the one-way street. Measure the arc in metres for wheel spin.
function delivery(net){
  const r=net.get('arcade'),at=net.nodes?.get('sideArch')?.through?.s
  if(!r||at==null)return
  const base=r.pose(at),radius=5.12,entry=10.5,end=entry+radius*Math.PI/2,finish=end+62
  const rider={id:9201,type:'cycle',kind:'traffic',name:'驶出支巷的电动车',electric:true,
    delivery:true,w:.68,l:1.78,h:1.68,v:0,travel:0,steerCurve:0}
  const probe={...rider}
  let active=false,waiting=0,joined=false
  function position(d){
    const a=clamp((d-entry)/radius,0,Math.PI/2)
    const x=4.18-radius*Math.cos(a)+Math.max(0,d-end)
    const z=-3.50+radius*Math.sin(a)+Math.min(0,d-entry)
    const p=r.pose(at+x,z)
    p.yaw+=Math.PI/2-a
    Object.assign(probe,p)
  }
  function crossing(v){
    if(v.w<.59||Math.abs(v.y-base.y)>2)return false
    const dx=base.x-v.x
    if(Math.abs(v.z-base.z)>3.3||dx<-4-v.l/2||dx>47)return false
    const forward=v.v*Math.sin(v.yaw)
    return dx-v.l/2<2.2||dx-v.l/2<forward*3.45
  }
  return (p,dt,city,others)=>{
    const distance2=(p.x-base.x)**2+(p.z-base.z)**2
    if(distance2>215**2){
      active=joined=false;waiting=rider.travel=rider.v=0
      return
    }
    if(!active&&distance2<51**2)active=true
    const d=rider.travel
    if(!active){position(0);return Object.assign(rider,probe)}
    if(!joined&&entry-d<.005){
      waiting=others.some(crossing)||city.some(crossing)?0:waiting+dt
      if(waiting>.72)joined=true
    }
    const remaining=(joined?finish:entry)-d
    const goal=Math.min(d<end?2.7:4.64,Math.sqrt(Math.max(0,3.6*remaining)))
    const speed=rider.v+clamp(goal-rider.v,-2.6*dt,1.62*dt)
    const move=Math.min(remaining,dt*(speed+rider.v)/2)
    position(d+move)
    if(occupied(probe,city,others)){
      if(rider.x==null)return
      rider.v=0
    }else{
      Object.assign(rider,probe)
      rider.v=move>=remaining?0:speed
      rider.travel=d+move
      rider.steerCurve=d>=entry&&d<end?-1/radius:0
    }
    return rider
  }
}

export function encounters(net){
  const slot=net.bays?.find(b=>b.doorRisk)
  const door=slot&&opening(slot),rider=delivery(net)
  return {update(p,dt,city,others){
    this.leaf=door?.(p,dt,city,others)
    this.rider=rider?.(p,dt,city,others)
    if(this.leaf)others.push(this.leaf)
    if(this.rider)others.push(this.rider)
  }}
}
