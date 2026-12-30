import {stepTraffic} from './taxi-traffic.js'
// Airport-local distances, metres. The marked 12 m service road is
// mirrored at Haneda. Turning circles fit inside the two edge stripes.
const first=106,last=842,length=last-first,r=3.65,turn=Math.PI*r
export const serviceLap=2*(length+turn)
export const serviceStop=251
export const serviceCrossings=[serviceStop+6,620-6]
const forward=(from,to)=>(to-from+serviceLap)%serviceLap
const roads=new WeakMap()
export function roadPose(side,d){
  const reverse=d>=length+turn,k=reverse?-1:1
  const local=reverse?d-length-turn:d
  const theta=Math.max(0,(local-length)/r)
  const x=side*(553-k*r*Math.cos(theta))
  const s=(reverse?last:first)+k*(Math.min(local,length)+r*Math.sin(theta))
  const dx=side*k*Math.sin(theta),ds=k*Math.cos(theta)
  return {x,s,dx,ds,angle:Math.atan2(-ds,-dx)}
}
function locate(road,v){
  Object.assign(v,roadPose(road.side,v.distance))
  const {x,s,angle,dx,ds}=v
  Object.assign(v.body,{x,z:-s,angle})
  const w=Math.abs(dx),l=Math.abs(ds)
  v.bounds[0]=x;v.bounds[1]=-s
  v.bounds[2]=v.body.hx*w+v.body.hz*l
  v.bounds[3]=v.body.hx*l+v.body.hz*w
}
export function serviceRoad(side,obstacles,barriers){
  const road={side,clock:0,cars:[]}
  for(const distance of [128,400,660,900,1150,1390]){
    const body={kind:'vehicle',hx:2.35,hz:1.185,bottom:0,top:2.04}
    const bounds=[0,0,0,0]
    const v={distance,speed:5,wait:0,body,bounds,brake:false}
    locate(road,v)
    obstacles.push(body)
    barriers.push(bounds)
    road.cars.push(v)
  }
  roads.set(obstacles,road)
  roads.set(barriers,road)
  return road
}
const stops=[serviceStop-first,length+turn+last-620]
// A tug approaching either hairpin signals on the inside. A prolonged
// obstruction takes precedence over turn indication, unlike a normal stop.
export function tugLights(road,v){
  const d=v.distance
  const turning=d>=length-14&&d<length+turn||d>=2*length+turn-14
  const flash=road.clock%.8<.4
  const hazard=v.blocked>1.5
  return {left:flash&&(hazard||turning&&road.side<0),
    right:flash&&(hazard||turning&&road.side>0)}
}

function aircraftGap(v,gap,a){
  const dx=a.x-v.x,ds=a.s-v.s
  const vx=a.vx||0,vs=a.vs||0
  if(Math.abs(dx)>75+2*Math.abs(vx)||Math.abs(ds)>75+2*Math.abs(vs))return gap
  // Include crossing traffic before the fuselage reaches the road.
  for(let t=0;t<=2;t+=.5){
    gap=limitFor(v,gap,a.x+vx*t,a.s+vs*t,49)
    if(!gap)break
  }
  return gap
}
function limitFor(v,other,x,s,radius){
  // The tug yields to a pedestrian or aircraft occupying its lane.
  const u=x-v.x,w=s-v.s,along=u*v.dx+w*v.ds
  if(along< -radius||along>radius+22||Math.abs(u*v.ds-w*v.dx)>radius+1.7)return other
  return Math.min(other,Math.max(0,along-radius-3.3))
}
// A straight tangent misses people around a hairpin. Sweep the same
// axis-aligned footprint used by walk.js through the next braking distance.
function pedestrianGap(road,v,gap,walker,turnAt){
  const x=walker.x,s=-walker.z
  if(Math.abs(x-v.x)>16||Math.abs(s-v.s)>16)return gap
  const horizon=Math.min(12,gap+1)
  if(turnAt-v.distance>horizon)return limitFor(v,gap,x,s,.55)
  for(let d=0;d<=horizon;d+=.25){
    const p=roadPose(road.side,(v.distance+d)%serviceLap)
    const w=Math.abs(p.dx),l=Math.abs(p.ds)
    if(Math.abs(x-p.x)<v.body.hx*w+v.body.hz*l+.65&&
       Math.abs(s-p.s)<v.body.hx*l+v.body.hz*w+.65)
      return Math.min(gap,Math.max(0,d-.75))
  }
  return gap
}
export function stepRoad(list,a,dt,walker){
  const road=roads.get(list)
  if(!road||!(dt>0))return
  if(dt>1/30){
    const n=Math.ceil(dt*30)
    for(let i=0;i<n;i++)stepRoad(list,a,dt/n,walker)
    return
  }
  stepTraffic(list,a,dt,walker)
  const {cars}=road
  road.clock+=dt
  let motion
  if(walker&&road.lastWalker){
    const x=(walker.x-road.lastWalker.x)/dt,z=(walker.z-road.lastWalker.z)/dt
    if(Math.hypot(x,z)<5)motion={x,z}
  }
  road.lastWalker=walker?{x:walker.x,z:walker.z}:null
  // All vehicles decide against the same positions before any moves.
  for(let i=0;i<cars.length;i++){
    const v=cars[i],d=v.distance,leader=cars[(i+1)%cars.length]
    const turnAt=d<length?length:d<length+turn?d:d<2*length+turn?2*length+turn:d
    const bend=Math.sqrt(2.2**2+3.2*(turnAt-d))
    let gap=Math.max(0,forward(d,leader.distance)-7.2)
    const queue=gap
    if(a.grounded)gap=aircraftGap(v,gap,a)
    if(walker){
      gap=pedestrianGap(road,v,gap,walker,turnAt)
      if(motion&&Math.abs(walker.x-v.x)<12&&Math.abs(walker.z+v.s)<20){
        for(let t=.4;t<=1.21;t+=.4)
          gap=pedestrianGap(road,v,gap,{x:walker.x+t*motion.x,z:walker.z+t*motion.z},turnAt)
      }
      // Keep the entire crossing clear even when a pedestrian is
      // hidden from one lane by a stationary vehicle in the other.
      if(Math.abs(walker.x-road.side*553)<7.4)
        for(const s of serviceCrossings)if(Math.abs(s+walker.z)<2.6&&Math.abs(v.s-s)<22){
          const along=(s-v.s)*v.ds
          if(along>0)gap=Math.min(gap,Math.max(0,along-6))
        }
    }
    if(gap<queue&&gap<.00001)v.release=.65
    else v.release=Math.max(0,(v.release||0)-dt)
    if(v.release)gap=0
    v.blocked=gap<.1?(v.blocked||0)+dt:0
    if(v.wait>0){
      v.wait=Math.max(0,v.wait-dt)
      gap=0
    }
    let stop=Infinity
    for(const point of stops){
      const remaining=forward(d,point)
      if(remaining>.00001)stop=Math.min(stop,remaining)
    }
    gap=Math.min(gap,stop)
    const target=Math.min(a.wet?4:5,bend,Math.sqrt((a.wet?2.4:3.2)*gap))
    const speed=Math.max(v.speed-2.8*dt,Math.min(target,v.speed+1.15*dt))
    v.travel=Math.min(gap,speed*dt)
    v.brake=target<v.speed-.01||gap<.05
    v.speed=v.travel/dt
    if(stop<=v.travel+.00001){v.wait=6;v.speed=0}
  }
  for(const v of cars){
    v.distance=(v.distance+v.travel)%serviceLap
    locate(road,v)
  }
}

// Listener-relative motor and tyre noise. Use the same moving centres as
// collision detection, including the turn tangent and actual stop speed.
export function nearestTug(list,ear,yaw){
  const road=roads.get(list)
  if(!road)return null
  let best=65,source=null
  for(const v of road.cars){
    const dx=v.x-ear.x,dz=-v.s-ear.z
    const d=Math.hypot(dx,dz,1.5)
    if(d>=best)continue
    best=d
    const pan=(dx*Math.cos(yaw)+dz*Math.sin(yaw))/d
    const radial=v.speed*(dx*v.dx-dz*v.ds)/d
    source={pan,speed:v.speed,pitch:(72+v.speed*14)*343/(343+radial),
      gain:(1-d/65)**2/Math.hypot(1,d/7)}
  }
  return source
}
