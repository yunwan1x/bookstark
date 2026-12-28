import {clearStop} from './wheel-stop.js'
import {overlaps} from './traffic-flow.js'
import {clamp} from './traffic-path.js'

// Quarter turn of the rear axle, easing the rack in and out over 1.1 m.
// Measure the setback from this arc so the straight sections meet it
// tangentially, even on cars with different rear overhangs.
function bend(){
  const ramp=1.1,radius=4.9,length=radius*Math.PI/2+ramp
  const points=[],ds=length/96
  let x=0,z=0,yaw=0
  for(let i=1;i<=96;i++){
    const d=i*ds,m=Math.min(d,length-d)
    const angle=m<ramp?m*m/(2*ramp*radius):(m-ramp/2)/radius
    const next=d>length/2?Math.PI/2-angle:angle
    x+=ds*Math.cos((yaw+next)/2)
    z+=ds*Math.sin((yaw+next)/2)
    yaw=next
    points.push({x,z,yaw,k:Math.min(1,m/ramp)/radius})
  }
  return {points,setback:x}
}
const arc=bend()

// The marked row is straight. Use the first bay as a local frame, x
// towards the aisle, z towards the exit. Travel follows the rear wheels.
function path(from,to){
  const c=Math.cos(from.yaw),s=Math.sin(from.yaw),car=from.car
  const axle=car.l/2-car.rear,span=to.s-from.s
  const aisle=(from.road.width+from.l)/2,leave=aisle-1.25,enter=aisle+1.82
  const start=leave-arc.setback
  const depth=p=>(p.x-from.x)*s-(p.z-from.z)*c
  const row=[]
  let d=0,lastX,lastZ
  function add(x,z,a,k=0){
    if(row.length)d+=Math.hypot(x-lastX,z-lastZ)
    lastX=x;lastZ=z
    x+=axle*Math.cos(a);z+=axle*Math.sin(a)
    row.push({x:from.x+x*s+z*c,z:from.z-x*c+z*s,y:from.y,yaw:from.yaw+a,
      w:car.w,l:car.l,h:car.h,k,d})
  }
  add(depth(car)-axle,0,0)
  add(start,0,0)
  for(const p of arc.points)add(start+p.x,p.z,p.yaw,p.k)
  const out=d
  // Move out to get room for a nose-in turn, once past the reserved
  // space. Zero slope and curvature at both ends of the lateral shift.
  const turn=span-arc.setback,length=17,shift=enter-leave
  add(leave,turn-length,Math.PI/2)
  const swing=d
  for(let i=1;i<=100;i++){
    const u=i/100,v=1-u,x=shift*u**3*(10-15*u+6*u*u)
    const slope=30*shift*u*u*v*v/length
    const k=-60*shift*u*v*(1-2*u)/(length*length*(1+slope*slope)**1.5)
    add(leave+x,turn-length+length*u,Math.PI/2-Math.atan(slope),k)
  }
  const park=d
  for(const p of arc.points)add(enter-p.z,turn+p.x,Math.PI/2+p.yaw,p.k)
  add(depth(to.car)+axle,span,Math.PI)
  function at(distance){
    let lo=0,hi=row.length-1
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(row[mid].d<distance)lo=mid
      else hi=mid
    }
    const a=row[lo],b=row[hi],t=clamp((distance-a.d)/(b.d-a.d))
    return {...a,x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),yaw:a.yaw+t*(b.yaw-a.yaw),k:a.k+t*(b.k-a.k)}
  }
  const borrowed=[]
  for(let t=swing;t<d;t+=.3)borrowed.push(at(t))
  borrowed.push(at(d))
  // Time from rest through the lateral shift and the slow nose-in turn.
  const window=(park-swing-4)/2.68+(d-park+4)/1.23+2
  return {at,out,swing,park,length:d,borrowed,window}
}

// Match the two seeded models so neither contact grid envelope changes
// when the plate and paint follow the departing car into its new space.
function pair(slots){
  let best,score=-Infinity
  for(const a of slots){
    if(a.number<2||a.number>5)continue
    for(const b of slots){
      if(b.number<27||b.number>60||a.car.id!==b.car.id)continue
      // The outside front corner sweeps over the next stripe on entry.
      const next=slots[b.number]
      const value=Number(a.busy)*3-Number(next.busy)-Number(b.busy)*5
      if(value>score){best={from:a,to:b,next};score=value}
    }
  }
  return best
}
function align(b,reverse){
  Object.assign(b.car,{x:b.x,z:b.z,yaw:b.yaw+(reverse?Math.PI:0)})
  clearStop(b.car,b.car,0,b.stop)
}

// Find distance along the trajectory to the first occupied footprint.
// Use the same refinement when the obstruction is still crossing.
function contact(route,d,o,margin,lo,hi){
  for(let j=0;j<12;j++){
    const mid=(lo+hi)/2
    if(overlaps(route.at(d+mid),o,margin))hi=mid
    else lo=mid
  }
  return lo
}

// Check the whole manoeuvre before leaving our half of the aisle. A
// driver coming round the end of the row can be outside the local contact
// radius, and the next space is part of the front bumper's swept path.
function blocked(net,route,from,to,o,margin,ahead){
  const start=route.borrowed[0]
  if(Math.abs(o.z-to.z)<34&&Math.abs(o.x-start.x)<12&&
    route.borrowed.some(q=>overlaps(q,o,margin)))return true
  const speed=Math.abs(o.v||0)
  if(speed<.2)return false
  const reach=speed*(route.window+ahead/2.68+1)+o.l/2+4
  if(o.z<start.z-o.l/2||Math.hypot(o.x-to.x,o.z-to.z)>reach)return false
  const info=o.station||net.nearest(o.x,o.z,o.y)
  return info?.road===from.road&&info.s<=to.s+reach&&
    (Math.cos(o.yaw-info.yaw)*o.v<-.15||Math.cos(o.yaw)*o.v>.4)&&Math.abs(info.offset)<4+o.w/2
}

export function lotDeparture(net){
  const slots=net.get('mallLot')?.parking
  const choice=slots&&pair(slots)
  if(!choice)return
  const {from,to,next}=choice
  align(from,false);align(to,true)
  from.busy=true;from.demand=1
  for(const b of [next,to]){b.busy=false;b.demand=0}
  let route,age=0,wait=0,settled=0,finished=false
  const lot={from,to,update}
  function update(p,dt,others){
    if(finished||!dt)return
    if(!route){
      // Save restoration or a parked heavy vehicle may have vacated
      // the bay. Never reinsert the departing car around that player.
      if(!from.busy||Math.abs(p.y-from.y)>2||(from.x-p.x)**2+(from.z-p.z)**2>34**2)return
      route=path(from,to)
      from.busy=false;from.demand=0
      lot.car={...from.car,id:from.trafficId,type:'car',kind:'traffic',v:0,travel:0,turnTravel:0,
        steerCurve:0,brake:true,signal:1,road:from.road}
      lot.body={...from.car,kind:'traffic',trafficId:from.trafficId,v:0}
    }
    const v=lot.car,d=v.travel
    age+=dt
    if(age<1.8)return
    let clear=route.length-d
    for(const o of others){
      const margin=o.w<1?.69:.48+(o.mirrorOverhang||0)
      const ahead=route.swing-d
      if(ahead>=-1e-6&&ahead<10&&blocked(net,route,from,to,o,margin,ahead)){
        clear=Math.min(clear,Math.max(0,ahead))
      }
      if(Math.abs(o.x-v.x)>35||Math.abs(o.z-v.z)>35)continue
      const speed=o.v||0
      // Keep the nose behind the line if an approaching driver or walker
      // will reach the conflict area while we are still turning.
      const vx=o.vx??Math.sin(o.yaw)*speed,vz=o.vz??-Math.cos(o.yaw)*speed
      if(!d){
        const dz=o.z-v.z
        if(!o.walk&&Math.abs(vz)>.35&&dz*vz<0&&Math.abs(dz)<8.9*Math.abs(speed)+(vz<0?11:3)){
          clear=0;break
        }
      }
      if(!d||o.walk||Math.abs(speed)>.3&&vz<0){
        const forecast={...o}
        for(let t=0;t<=(!d?4.5:2.2);t+=.2){
          const h=!d?Math.min(t*1.9+.9,route.out):Math.min(8,t*2.68)
          forecast.x=o.x+t*vx;forecast.z=o.z+t*vz
          if(overlaps(route.at(d+h),forecast,margin+(!d?.8:.29))){
            if(!d){clear=0;break}
            const gap=contact(route,d,forecast,margin+.29,0,h)
            clear=Math.min(clear,Math.max(0,gap-.4))
            break
          }
        }
      }
      for(let h=0;h<Math.min(8,clear);h+=.17){
        if(overlaps(route.at(d+h),o,margin)){
          const gap=contact(route,d,o,margin,Math.max(0,h-.17),h)
          clear=Math.max(0,gap-.64)
          break
        }
      }
    }
    if(clear<.02&&!v.v)wait=.72
    wait=Math.max(0,wait-dt)
    const target=d<route.out?1.42:d<route.park-4?2.68:1.23
    // Reserve this step's trapezoidal travel before solving for the
    // remaining stopping distance. This avoids a last-frame speed snap.
    const half=.8*dt
    const safe=Math.sqrt(half*half+3.2*Math.max(0,clear-v.v*dt/2))-half
    const speed=wait?0:Math.min(target,safe)
    const nextSpeed=v.v+clamp(speed-v.v,-2.5*dt,.97*dt)
    const step=Math.min(clear,(nextSpeed+v.v)*dt/2)
    const q=route.at(d+step)
    v.brake=!step||nextSpeed<v.v-.001
    v.v=step>=clear?0:nextSpeed
    v.travel+=step
    v.turnTravel=q.yaw-from.yaw;v.steerCurve=q.k
    // Signal the actual lateral move first. During the second half of
    // that move the rack already turns right to straighten the car.
    // Announce the nose-in turn only when nearly parallel to the aisle.
    const along=v.travel
    v.signal=along<route.out||along>=route.park-2.2?1:
      along>=route.swing-4.5&&along<route.park-2.7?-1:0
    for(const o of [v,lot.body]){o.x=q.x;o.z=q.z;o.yaw=q.yaw;o.v=v.v}
    if(route.length-v.travel<.0001){
      v.signal=0;v.brake=true;v.v=lot.body.v=0
      settled+=dt
      if(settled<1.35)return
      // Release the bypassed slots to the ordinary off-screen refresh.
      // Exchange both identities to keep plates unique after it runs.
      const id=to.trafficId,color=to.car.color
      to.trafficId=from.trafficId;to.car.color=from.car.color
      to.car.travel=v.travel;to.car.turnTravel=v.turnTravel
      from.trafficId=id;from.car.color=color
      to.busy=true
      for(const b of [from,next,to])delete b.demand
      lot.car=lot.body=null
      finished=true
    }
  }
  return lot
}
