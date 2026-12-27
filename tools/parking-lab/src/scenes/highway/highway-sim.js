import {practiceStart} from './highway-stops.js'
import {visits} from './highway-visit.js'
import {junctionNetwork,auxiliary,split,join,mergeEnd,rampSpeed,blend} from './highway-junction.js'
import {nearestStructure,roadAttitude} from './highway-route.js'
import {chassis} from './highway-chassis.js'
import {highwayContacts,highwayMass} from './highway-contact.js'
import {curvature as wheelCurve} from '../../physics/physics.js'
import {roadProfile,roadAcceleration} from '../../physics/road-drive.js'
import {roadModel,roadPaint} from '../../vehicles/road-fleet.js'

// Closed simulation on a dry, divided road. Speeds are positive m/s,
// s is signed station in metres along our middle lane, +offset is right.
// Longitudinal gains, speed profiles and lane-change times are assumptions.
const laneWidth=3.75, clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
// Each section shares x=0, dx/ds=16/220 and zero curvature at both
// joins. Stretch and reshape its bends independently after the opening.
// The opening bends retain their steering calibration. After the pass,
// wide arcs cross the valley instead of repeatedly returning to one bearing.
// The (1-cos t)^2 displacement has zero slope and curvature at either end.
const slope=(t,b,sweep)=>((16+2*b)*Math.cos(t)-2*b*Math.cos(2*t))/220+
  sweep*(1-Math.cos(t))*Math.sin(t)
const bends=[[1,5,0],[1,5,0],[3.36,3,.307],[3.81,-5,-.286],[3.08,4,.29],
  [3.53,2,-.312],[3.60,6,.302]]
const n=4096,sections=[]
let period=0,lengthZ=0
// s is the true three-dimensional arc length. The three gentle grade
// components share a period with the bends and have continuous derivatives.
// Longitudinal acceleration is net acceleration after gravity.
const omega=1/bends.reduce((sum,[stretch])=>sum+220*stretch,0)
export function elevation(s){
  const u=(s-150)*omega
  return -(.020/23*Math.cos(23*u)+.0095/9*Math.cos(9*u)+.005/51*Math.cos(51*u))/omega
}
export function rise(s){
  const u=(s-150)*omega
  return .020*Math.sin(23*u)+.0095*Math.sin(9*u)+.005*Math.sin(51*u)
}
function crest(s){
  const u=(s-150)*omega
  return omega*(.020*23*Math.cos(23*u)+.0095*9*Math.cos(9*u)+.005*51*Math.cos(51*u))
}
for(const [stretch,b,sweep] of bends){
  // Integrate -dZ/ds once to keep s equal to centreline arc length.
  const scale=220*stretch,h=2*Math.PI*scale/n,table=new Float64Array(n+1)
  // Integrate a speed profile in 3D. Cubic interpolation with endpoint
  // velocities avoids small heading steps on the longest curves.
  const speed=t=>Math.sqrt(1-slope(t*h/scale,b,sweep)**2-rise(period+t*h)**2)
  const velocity=new Float64Array(n+1)
  table[0]=lengthZ
  velocity[0]=speed(0)
  for(let i=1;i<=n;i++){
    velocity[i]=speed(i)
    table[i]=table[i-1]+h*(velocity[i-1]+4*speed(i-.5)+velocity[i])/6
  }
  sections.push({start:period,scale,h,b,sweep,table,velocity})
  period+=n*h
  lengthZ=table[n]
}
function section(s){
  for(let i=1;i<sections.length;i++)if(s<sections[i].start)return sections[i-1]
  return sections.at(-1)
}
const wrap=s=>s-Math.floor(s/period)*period
function depth(s){
  const local=wrap(s),{start,h,table,velocity}=section(local)
  const u=(local-start)/h,i=Math.min(n-1,Math.max(0,Math.floor(u)))
  const t=u-i
  return Math.floor(s/period)*lengthZ+table[i]+t*t*(3-2*t)*(table[i+1]-table[i])
    +h*t*(1-t)*((1-t)*velocity[i]-t*velocity[i+1])
}
// Locate the centre line at a given northing for the terrain generator.
// Forward speed along the Z axis stays positive throughout the route.
export function centreAtDepth(distance){
  const base=Math.floor(distance/lengthZ)
  const target=distance-base*lengthZ
  let s=target*period/lengthZ
  for(let i=0;i<4;i++){
    const p=roadPose(s)
    s+=(target+p.z)/(Math.cos(p.yaw)*Math.cos(p.gradeAngle))
  }
  return roadPose(s).x
}
function roadHeading(s){
  const local=wrap(s),{start,scale,b,sweep}=section(local)
  return Math.asin(slope((local-start)/scale,b,sweep)/Math.sqrt(1-rise(s)**2))
}
function curvature(s){
  const local=wrap(s),{start,scale,b,sweep}=section(local),t=(local-start)/scale
  const dx=slope(t,b,sweep),dy=rise(s)
  const ddx=(-(16+2*b)*Math.sin(t)+4*b*Math.sin(2*t))/(220*scale)
    +sweep*(Math.cos(t)-Math.cos(2*t))/scale
  return (ddx+dx*dy*crest(s)/(1-dy*dy))/Math.sqrt(1-dx*dx-dy*dy)
}
// Superelevation of the carriageway, dy / horizontal metre to the right.
// Blend the design curve over a short transition and return to level through
// the piers. The two directions share the pavement, not the sign of its roll.
function designSlope(s){
  const d=Math.abs(s-nearestStructure(s).bridge)
  const t=clamp((d-52)/136,0,1)
  const k=(curvature(s-16)+2*curvature(s)+curvature(s+16))*.25
  return clamp(-36*k,-.036,.036)*t*t*(3-2*t)
}
// Each half metre is shared by many wheels in both directions. A rolling
// cache keeps the sampling cost independent of the number of lanes in view.
const banks=Array(8192)
function stationBank(i){
  const key=i&8191
  if(banks[key]?.i!==i)banks[key]={i,value:designSlope(.5*i)}
  return banks[key].value
}
export function crossSlope(s){
  const i=Math.floor(2*s),t=2*s-i
  return stationBank(i)*(1-t)+stationBank(i+1)*t
}
const twist=s=>(crossSlope(s+.5)-crossSlope(s-.5))
export {roadAttitude}
export function roadPose(s,offset=0,origin=0){
  const local=wrap(s),{start,scale,b,sweep}=section(local),t=(local-start)/scale,dx=slope(t,b,sweep)
  const dy=rise(s),h=Math.sqrt(1-dy*dy),sn=dx/h,cs=Math.sqrt(1-sn*sn)
  const yaw=Math.asin(sn),cross=crossSlope(s)
  const gradeAngle=Math.atan2(dy+(offset?offset*twist(s):0),h-offset*curvature(s))
  return {x:scale/220*((16+2*b)*Math.sin(t)-b*Math.sin(2*t))+sweep*scale*.5*(1-Math.cos(t))**2+offset*cs,
    y:elevation(s)-elevation(origin)+offset*cross,z:depth(origin)-depth(s)+offset*sn,yaw,
    gradeAngle,crossSlope:cross,bankAngle:Math.atan(cross*Math.cos(gradeAngle))}
}
// Solve the length of a step on the banked surface. Both moving across a
// lane and the change of cross-slope along it contribute to vertical travel.
function stationStep(s,offset,distance,delta=0){
  const dy=rise(s),along=Math.sqrt(1-dy*dy)-offset*curvature(s)
  const vertical=dy+(offset?offset*twist(s):0)
  const metric=along*along+vertical*vertical
  if(!delta)return distance/Math.sqrt(metric)
  const across=crossSlope(s)*delta,projection=vertical*across
  const free=distance**2-delta**2-across**2
  return (Math.sign(distance)*Math.sqrt(Math.max(0,metric*free+projection**2))-projection)/metric
}

// Invert the same calibrated curvature knots as the parking model. The
// driver's wheel angle is relative to centre and right turns are positive.
export function wheelAngle(car,k){
  if(!k)return 0
  const knots=car.steeringMap?.[k<0?'left':'right']
  if(knots){
    let angle=0,start=0
    for(const [next,r] of knots){
      if(Math.abs(k)<=1/r)return Math.sign(k)*(angle+(next-angle)*(Math.abs(k)-start)/(1/r-start))
      angle=next;start=1/r
    }
    return Math.sign(k)*car.lock
  }
  return clamp(Math.atan(k*car.wb)*car.ratio*180/Math.PI,-car.lock,car.lock)
}

// Direction keys use a gentle low-speed preset. A dragged rim can reach
// the actual rack stop before moving off. Apply the speed-dependent limit
// on the requested side, including asymmetric steering calibration maps.
export function handwheelCurve(car,ego,input,speed,step){
  const v2=speed*speed,k=6.5/Math.max(1,v2)
  let target=input.angle??wheelAngle(car,(input.steer||0)*3.7/Math.max(36,v2))
  if(input.angle){
    const limit=Math.abs(wheelAngle(car,target<0?-k:k))
    target=clamp(target,-limit,limit)
  }
  ego.wheel+=clamp(target-ego.wheel,-step,step)
  return clamp(wheelCurve(car,ego.wheel),-k,k)
}

const laneOffset={2:auxiliary,[-1]:-laneWidth,0:0,1:laneWidth,[-2]:-10.5,[-3]:-14.25,[-4]:-18}
const cabColors=[0x2067a3,0xb33328,0xe5e8ed,0xd4d7db,0x317680]
const carColors=[0xf6f7fb,0x20262f,0xe1e3eb,0x536f83,0x8c1c26,0x25497b,0x395049,0xd6d6cc,0x38414c]
export function trafficPaint(id,truck=false){
  const pick=id*13+Math.floor(id/7)
  return truck?cabColors[pick%cabColors.length]:roadPaint(id)??carColors[pick%carColors.length]
}
export const freightSize={l:11.8,w:2.5,h:3.85,wb:8.28,track:2.128,rear:1.97}
export const trafficModel=roadModel
const clearance=(behind,ahead)=>Math.abs(ahead.s-behind.s)-(behind.l+ahead.l)/2
// Leave extra room for a closing speed. A low-gain position loop plus
// relative speed damping avoids alternately braking and catching up.
const spacing=(v,self)=>self?8+3.6*v:5+2.2*v
function response(vehicle,ahead,dt){
  const self=vehicle.id===0,truck=vehicle.type==='truck'
  const free=(vehicle.cruise-vehicle.v)*.48
  let desired=free
  let urgent=false,queue=false
  if(ahead){
    const gap=clearance(vehicle,ahead),closing=vehicle.v-ahead.v
    const room=gap-spacing(vehicle.v,self)-Math.max(0,closing)**2/5
    desired=Math.min(desired,.115*room-.64*closing)
    urgent=closing>0&&gap<closing*3+6
    // Time to collision alone is blind to hard braking at matching speeds.
    // Predict where the leader will stop and recalculate the deceleration
    // to that point as brake pressure builds. Keep the same standstill gap
    // when their brake pedal stays down but longitudinal acceleration is 0.
    if(!self&&(ahead.v<.25||ahead.a< -2.55&&closing>-.25)){
      const stop=gap-5+(ahead.a<-.25?ahead.v**2/(-2*ahead.a):0)
      const demand=vehicle.v**2/(2*Math.max(.04,stop))
      if(demand>1.3||ahead.v<.25){
        queue=true
        desired=stop<=.12?-vehicle.v/.23:
          Math.min(free,-demand+.66*Math.max(0,Math.sqrt(2.6*stop)-vehicle.v))
        urgent=demand>2.55
      }
    }
  }
  if(self)vehicle.following=desired<Math.min(free,1.5)-.01
  desired=clamp(desired,urgent?(queue&&!truck?-7.2:-5.5):-2.55,truck?.9:1.5)
  const rate=urgent?(queue?7:4.5):1.25
  const change=clamp(desired-vehicle.a,-dt*rate,dt*1.1)
  vehicle.a+=change
  vehicle.a=Math.max(-vehicle.v/dt,vehicle.a)
  vehicle.brake=vehicle.a<-.35||queue&&vehicle.v<.25&&vehicle.a<.02
}

// Integrate a quintic transition over a short steering preparation interval.
// This keeps the displacement, velocity, acceleration AND jerk continuous
// at either lane centre, avoiding a sudden steering-rate spike from the
// tyre response. Both lanes are reserved throughout the crossing.
const indicate=2, crossing=6.1
const preparation=.045
const quintic=u=>u<=0?0:u>=1?1:u*u*u*(10+u*(-15+6*u))
const area=u=>u<=0?0:u>=1?u-.5:u**4*(2.5-3*u+u*u)
function ease(u){
  if(u<=0||u>=1)return u
  if(u>.5)return 1-ease(1-u)
  const length=1-preparation
  return (area(u/length)-area((u-preparation)/length))*length/preparation
}
function lateralRate(u){
  const length=1-preparation
  return laneWidth*(quintic(u/length)-quintic((u-preparation)/length))/(preparation*crossing)
}
function lateralAccel(u){
  const length=1-preparation
  const derivative=t=>t<=0||t>=1?0:30*t*t*(1-t)**2
  return laneWidth*(derivative(u/length)-derivative((u-preparation)/length))
    /(preparation*length*crossing**2)
}
export function createHighway(car,{interchanges=false,practice,parked=false,grip}={}){
  const entry=interchanges&&practice?practiceStart(practice,parked):null
  const origin=entry?.s??0
  const network=interchanges?junctionNetwork(roadPose,origin):null
  const pose=network?network.pose:roadPose
  const heading=network?network.heading:roadHeading
  const advanceStation=network?(s,x,dist,dx=0)=>network.step(s,x,dist,dx)??stationStep(s,x,dist,dx):stationStep
  const rear=car.l/2-car.rear
  const initial=pose(0)
  const ego={id:0,travel:0,l:car.l,w:car.w,massKg:highwayMass(car),offset:0,plannedOffset:0,s:0,lane:0,v:100/3.6,a:0,
    ...initial,yaw:initial.yaw-Math.asin(rear*curvature(0)),wheel:wheelAngle(car,curvature(0)),
    signal:0,brake:false,opposite:false,cruise:105/3.6}
  const angle=entry?Math.atan(entry.gradient/(1-entry.offset*curvature(origin))):0
  if(entry){
    const p=pose(origin,entry.offset,origin)
    Object.assign(ego,p,{s:origin,lane:1,offset:entry.offset,plannedOffset:entry.offset,
      v:entry.speed,yaw:p.yaw+angle-rear*curvature(origin),wheel:wheelAngle(car,curvature(origin))})
  }
  const profile=roadProfile(car,grip)
  const ride=chassis(car,ego,entry?heading(origin)+angle:initial.yaw,profile)
  const traffic=[]
  let seed=74597,next=1,change=null,wait=4
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  const input={steer:0,angle:null,gas:false,brake:false}
  const sim={ego,traffic,network,mode:'auto',setMode,setInput,get throttle(){return input.gas},
    time:0,target:105,gap:Infinity,leadId:null,status:'车道保持',contactCount:0,lastContact:null,setSpeed,tick}
  const stops=network?(network.stops=sim.stops=visits(sim,entry,trafficModel,freightSize)):null
  sim.observe=dt=>{if(stops?.canWalk())tick(dt,true)}
  const contact=highwayContacts(sim,heading)
  const nearestLane=()=>{
    const h=network?.current,d=ego.s-h?.s
    // The first sample over the split precedes the next network update.
    // Keep a manually driven car on the physical side it just entered.
    if(d>=0&&d<join&&(h.chosen??(ego.offset>=split)))return 2
    const aux=d>=-300&&d<0||h?.chosen&&d<mergeEnd+78
    return clamp(Math.round(ego.offset/laneWidth),-1,aux?2:1)||0
  }
  function setMode(mode){
    if(!['auto','assist','manual'].includes(mode)||mode===sim.mode)return
    change=null;wait=5;ego.signal=0
    ego.lane=nearestLane()
    ego.plannedOffset=laneOffset[ego.lane]
    ego.correction=ego.offset-ego.plannedOffset
    ego.correctionRate=Math.max(10,ego.v)*Math.sin(ego.pathYaw-heading(ego.s))
    sim.mode=mode
    ego.thrust=undefined
    if(mode==='manual'){ego.following=false;ego.brake=false}
    if(mode==='auto'){
      Object.assign(input,{steer:0,angle:null})
      // A low-speed spin needs the existing contact recovery controller
      // before the forward-only lane planner can take over.
      const angle=ego.yaw-heading(ego.s)
      if(!ego.roadMotion&&Math.cos(angle)<.72){
        const path=ego.pathYaw-heading(ego.s)
        ego.roadMotion={angle,vx:ego.v*Math.cos(path),vy:ego.v*Math.sin(path),omega:0,last:sim.time}
        ego.recovering=true
      }
    }
    if(mode!=='manual'){input.gas=input.brake=false;ego.brake=ego.a<-.35}
    update()
  }
  function setInput({steer=0,angle=null,gas=false,brake=false}={}){
    // Steering takes over only the lateral axis. Either pedal takes both.
    if(gas||brake)setMode('manual')
    else if(sim.mode==='auto'&&(steer||angle!==null))setMode('assist')
    input.steer=clamp(steer,-1,1)
    input.angle=angle
    input.gas=gas&&!brake;input.brake=brake
    if(sim.mode==='manual')ego.brake=brake
  }
  function pedals(dt){
    const demand=roadAcceleration(ego,dt,ego.gradeAngle,input.gas,input.brake,profile,ego.bankAngle)
    const top=stops?.inSpur&&!input.gas&&ego.v<.06?0:(160/3.6-ego.v)/dt
    ego.a=clamp(demand,-ego.v/dt,top)
    if(demand>top)ego.thrust=undefined
    ego.brake=input.brake
  }
  function setSpeed(kmh){
    if(!Number.isFinite(kmh))return
    sim.target=clamp(kmh,80,120)
    ego.cruise=sim.target/3.6
  }
  // Per-lane queues are ordered from back to front in the direction of
  // travel. The ego is considered separately while spanning two lanes.
  const lanes=new Map([-1,0,1,-2,-3,-4,2].map(lane=>[lane,[]]))
  const branch=lanes.get(2)
  function add(lane,s,kmh,truck=false,behind=false){
    const v=kmh/3.6,opposite=lane<=-2
    const spec=trafficModel(next)
    const obj={id:next++,travel:0,massKg:highwayMass(spec,truck),type:truck?'truck':'car',l:truck?freightSize.l:spec.l,w:truck?freightSize.w:spec.w,
      h:truck?freightSize.h:spec.h,wb:truck?freightSize.wb:spec.wb,track:truck?freightSize.track:spec.track,
      rear:truck?freightSize.rear:spec.rear,turnTravel:0,
      opposite,lane,s,v,cruise:v,nominal:v,a:0,signal:0,brake:false,restUntil:0,offset:laneOffset[lane]}
    traffic.push(obj)
    if(behind)lanes.get(lane).unshift(obj)
    else lanes.get(lane).push(obj)
    return obj
  }
  // Leave a passing pocket on the left. The truck on our right is close
  // enough to watch in the side mirror while it drops behind.
  add(-1,-219,119);add(-1,139,116)
  add(0,-131,104);add(0,166,88,true);add(0,480,95)
  add(1,-92,90);add(1,36,80,true);add(1,188,92)
  add(-2,180,117);add(-2,32,114);add(-2,-126,117)
  add(-3,249,101);add(-3,92,96);add(-3,-31,100)
  add(-4,170,84,true);add(-4,4,88,true);add(-4,-169,91)
  if(entry)for(const o of traffic)o.s+=origin
  function remove(obj){traffic.splice(traffic.indexOf(obj),1)}
  function replenish(){
    for(const [lane,cars] of lanes){
      if(lane===2)continue
      const h=network?.current
      const anchor=h?.swapped?Math.max(ego.s,h.s+join-70):ego.s
      const opposite=lane<=-2,dir=opposite?-1:1
      const station=obj=>(obj.s-anchor)*dir
      while(cars.length>1&&station(cars[0])<-(opposite?670:530))remove(cars.shift())
      while(cars.length>1&&station(cars.at(-1))>(opposite?280:670))remove(cars.pop())
      const fast=lane===-1||lane===-2,slow=lane===1||lane===-4
      function spawn(behind){
        const truck=!fast&&random()<(slow?.65:.32)
        const interval=opposite?118+random()*80:slow?148+random()*65:270+random()*85
        const kmh=fast?113+random()*7:slow?80+random()*10:truck?88+random()*6:92+random()*10
        // When a convoy recedes in one direction it can leave a very
        // long gap. Never fill such a gap inside the visible road.
        const relative=behind?Math.min(station(cars[0])-interval,opposite?-550:-340)
          :Math.max(station(cars.at(-1))+interval,435)
        const s=anchor+dir*relative
        // A lane change remains indexed in its original queue until the
        // last wheel is across. Reserve the destination at the stream edge
        // too, especially when the observer stops and the pass goes ahead.
        if(merge?.to===lane&&Math.abs(merge.obj.s-s)<interval)return
        // A departing truck still occupies the source lane for the first
        // part of its lane change. Leave its slot empty until it clears.
        if(lane===1&&branch.some(o=>o.offset<6.7&&Math.abs(o.s-s)<115))return
        add(lane,s,kmh,truck,behind)
      }
      if(station(cars[0])>-(opposite?405:170))spawn(true)
      if(!opposite&&station(cars.at(-1))<275)spawn(false)
    }
  }
  // Keep one queue entry per car. A vehicle crossing a line also acts as
  // a lead or a follower in its destination lane for the entire manoeuvre.
  let merge=null,nextMerge=72
  function ahead(lane){
    const front=lanes.get(lane).find(o=>o.s>ego.s)
    if(merge?.to===lane&&merge.obj.s>ego.s&&(!front||merge.obj.s<front.s))return merge.obj
    return front
  }
  function available(lane,returning){
    const cars=lanes.get(lane)
    const front=ahead(lane)
    let back=cars.findLast(o=>o.s<=ego.s)
    if(merge?.to===lane&&merge.obj.s<=ego.s&&(!back||merge.obj.s>back.s))back=merge.obj
    const speed=Math.max(ego.v,ego.cruise)
    if(front){
      const closing=Math.max(0,speed-front.v)
      const need=spacing(speed,true)+closing*(returning?12:8)+4
      if(clearance(ego,front)<need)return false
    }
    if(back){
      const closing=Math.max(0,back.v-ego.v)
      if(clearance(back,ego)<Math.max(65,back.v*2.6)+closing*(crossing+indicate)+5)return false
    }
    return true
  }
  const junctionDistance=()=>ego.s-network?.current?.s
  function nearFork(){
    const d=junctionDistance()
    return d>=-1600&&d<=mergeEnd+130
  }
  function clearFor(to,elapsed=null){
    // Reserve the gap over the full lane change, including closing speed.
    return lanes.get(to).every(o=>{
      const ds=o.s-ego.s,closing=ds>0?ego.v-o.v:o.v-ego.v
      // While signalling for a stop, count only space being opened by a
      // faster leader. Recheck the full gap before any lateral movement.
      const opening=ds>0&&elapsed!==null?Math.min(7,Math.max(0,-closing)*(indicate-elapsed)):0
      return Math.abs(ds)>(o.l+ego.l)/2+15+Math.max(0,closing)*(7-(elapsed??0))-opening
    })
  }
  function navigate(){
    const d=junctionDistance(),h=network.current
    if(!nearFork())return false
    if(change)return true
    let to=ego.lane
    if(d<0&&!network.through){
      if(d<-280&&to<1)to++
      else if(d>=-276&&d<-Math.max(75,ego.v*6)&&to===1)to=2
    }else if(h.chosen&&d>=join&&to===2)to=1
    else if(network.through&&d<0&&to===2){
      // After manual steering onto the exit lane, honour a through
      // request only if the indicator and most of the lateral movement
      // can finish before the divider, even if cruise accelerates.
      const room=Math.max(ego.v,sim.target/3.6)*(indicate+.75*crossing)
      if(-d>room)to=1
      else network.choose(false)
    }
    if(to!==ego.lane&&clearFor(to)){
      change={from:ego.lane,to,t:0}
      ego.signal=Math.sign(to-ego.lane)
    }
    return true
  }
  function detach(o){
    const list=lanes.get(o.lane)
    list.splice(list.indexOf(o),1)
    if(merge?.obj===o)merge=null
    remove(o)
  }
  function transfer(o,lane){
    detach(o)
    o.lane=lane;o.signal=0
    lanes.get(lane).push(o)
    lanes.get(lane).sort((a,b)=>a.s-b.s)
    traffic.push(o)
  }
  function updateNetwork(dt){
    network.advance(ego)
    const h=network.current
    if(!h){
      for(const o of [...branch])detach(o)
      return
    }
    const d=junctionDistance()
    if(d<-1250)return
    // The second motorway has a live queue before we see the bridge.
    // Once clear of the gore, promote exactly those cars into the active
    // lane planner. The first road continues to move in the mirrors.
    if(!h.side){
      h.side=[]
      for(const lane of [-1,0,1,-2,-3,-4]){
        const opposite=lane<=-2
        const speed=[115,99,86][opposite?-lane-2:lane+1]
        for(let j=-3;j<=3;j++){
          const o=add(lane,h.s+h.design.crossAt+j*182+lane*19,speed,(lane===1||lane===-4)&&j%2===0)
          detach(o);h.side.push(o)
        }
      }
    }
    for(const o of h.side){
      const centre=h.s+(h.swapped?h.design.bridge:h.design.crossAt)
      const delta=dt*o.v
      o.s+=o.opposite?-delta:delta;o.travel+=delta
      if(Math.abs(o.s-centre)>637)o.s+=o.s>centre?-1274:1274
    }
    if(h.chosen&&d>105&&!h.swapped){
      const incoming=traffic.filter(o=>o.lane!==2)
      for(const o of incoming)detach(o)
      for(const o of h.side){lanes.get(o.lane).push(o);traffic.push(o)}
      for(const [lane,cars] of lanes)cars.sort((a,b)=>lane<=-2?b.s-a.s:a.s-b.s)
      h.side=incoming.filter(o=>Math.abs(o.s-h.s-h.design.bridge)<637)
      h.swapped=true
      replenish()
    }
    // Divert some real right-lane traffic. Do not insert an exit vehicle
    // beside the player, or move a neighbour that is already changing lanes.
    if(!h.swapped&&d<60){
      for(const o of lanes.get(1)){
        const u=o.s-h.s
        if(u>=-235&&u<-232&&o!==merge?.obj&&!o.roadMotion&&
          (o.id%3!==0||!h.diverted)&&Math.abs(o.s-ego.s)>64&&
          branch.every(b=>b.s-o.s>148)){
          transfer(o,2);o.signal=1;h.diverted=true
          break
        }
      }
    }
    for(const o of [...branch]){
      if(o.s>=h.s+join+245){
        if(h.swapped)transfer(o,1)
        else{detach(o);o.lane=1;o.offset=3.75;o.signal=0;h.side.push(o)}
      }
    }
    if(d>mergeEnd+130&&ego.lane===2&&!ego.roadMotion){
      ego.lane=1;ego.plannedOffset=3.75;ego.correction=ego.offset-3.75
    }
  }
  function displayNetwork(){
    const h=network.current,d=junctionDistance()
    network.crossing=[]
    if(!h?.side||d>mergeEnd+200)return
    const origin=network.point(ego.s)
    if(h.design.id==='stack'){
      // Continuous cross traffic on the top pair of collector lanes.
      for(const dir of [-1,1])for(let i=0;i<8;i++){
        const travel=sim.time*(dir>0?23:21)
        const u=dir*((travel+i*167+dir*31)%1336-668)
        const p=network.other(u,'flyover',-7.125+dir*(i%2?3.375:7.125))
        const x=p.x-origin.x,z=p.z-origin.z,dist=Math.hypot(x,z)
        if(dist>590)continue
        network.crossing.push({id:9000+i+(dir>0?8:0),crossing:true,x,z,y:p.y-origin.y,
          yaw:p.yaw+(dir<0?Math.PI:0),s:ego.s+dist,type:'car',v:dir>0?23:21,w:1.9,l:4.8,travel})
      }
    }
    for(const o of h.side){
      const u=o.s-h.s,p=network.other(u,h.swapped?'main':'west',o.offset)
      const x=p.x-origin.x,z=p.z-origin.z,dist=Math.hypot(x,z)
      if(dist>595)continue
      network.crossing.push({...o,crossing:true,x,z,y:p.y-origin.y,yaw:p.yaw+(o.opposite?Math.PI:0),s:ego.s+dist})
    }
  }
  function plan(dt){
    wait-=dt
    if(stops?.selected&&stops.selected.s>ego.s){
      if(change&&change.t<indicate&&!clearFor(change.to,Math.min(indicate,change.t+dt))){
        change=null;ego.signal=0
      }
      if(!change&&ego.lane<1&&stops.selected.s-ego.s>386&&clearFor(ego.lane+1,0)){
        change={from:ego.lane,to:ego.lane+1,t:0}
        ego.signal=1
      }
      return
    }
    if(network?.current&&navigate())return
    if(change&&change.t<indicate){
      if(!available(change.to,change.to===0)||(change.to===-1&&ego.cruise<=(ahead(0)?.v??Infinity)+1)
        ||(change.to===1&&sim.target>=91)){
        change=null;ego.signal=0;wait=3
      }
    }
    if(change||wait>0)return
    const front=ahead(ego.lane)
    let to=ego.lane
    if(ego.lane!==0){
      if((ego.lane===-1||sim.target>=91)&&available(0,true))to=0
    }else if(sim.target<=87&&available(1,true))to=1
    else if(front&&sim.target>=95&&ego.cruise-front.v>1.8&&
      clearance(ego,front)<spacing(ego.cruise,true)+(ego.cruise-front.v)*8&&available(-1,false))to=-1
    if(to===ego.lane)return
    change={from:ego.lane,to,t:0}
    ego.signal=Math.sign(to-ego.lane)
  }
  function occupies(lane){
    if(stops?.inSpur){
      // Reserve a merge gap for the accelerating car without queuing
      // motorway traffic behind somebody parked off the carriageway.
      return lane===1&&stops.distance>125&&ego.v>9&&stops.active
    }
    if(sim.mode==='auto'&&(change||Math.abs(ego.correction)<.4))return lane===ego.lane||lane===change?.to
    return lane===ego.lane||Math.abs(ego.offset-laneOffset[lane])<(laneWidth+ego.w)/2+.15
  }
  // During convergence both queues reserve the same longitudinal gap.
  // A car already ahead keeps priority. The following driver sees it
  // while there is still a full acceleration lane available for matching.
  function mergingLeader(obj,front){
    const h=network?.current
    if(stops?.inSpur&&obj===ego)return stops.distance>190?front:undefined
    if(!h)return front
    // If a convoy is pacing us, the adjacent follower opens a gap before
    // the indicator and the existing clearance test allow a lane change.
    if(sim.mode==='auto'&&!network.through&&!change&&ego.lane<1&&obj.lane===ego.lane+1&&
      ego.s>h.s-1500&&ego.s<h.s-290&&ego.s>obj.s&&ego.s-obj.s<70&&
      (!front||front.s>ego.s))return ego
    if(obj.lane!==1&&obj.lane!==2)return front
    const other=obj.lane===1?2:1
    function consider(car){
      if(car.s<=obj.s||front&&car.s>=front.s)return
      const ramp=obj.lane===2?obj:car,d=ramp.s-h.s
      if(!h.swapped){
        if(d< -95)front=car
        return
      }
      if(d<join-100)return
      // Let substantially faster mainline cars finish passing while
      // the two lanes are still separated by the gore. Otherwise both
      // drivers can brake for each other as their order reverses.
      if(d<join&&obj.lane===1&&car.s-obj.s<(obj.v-car.v)*5)return
      if(d<join+28&&car.v-obj.v>3)return
      front=car
    }
    for(const car of lanes.get(other))consider(car)
    if(obj!==ego&&ego.lane===other&&sim.mode==='auto')consider(ego)
    return front
  }
  function lead(){
    if(stops?.inSpur)return stops.distance>190?ahead(1):undefined
    if(ego.lane===2){
      const other=mergingLeader(ego,ahead(2))
      if(junctionDistance()<join||!change)return other
      const right=ahead(1)
      return !right||other&&right.s>other.s?other:right
    }
    const a=mergingLeader(ego,ahead(ego.lane))
    if(sim.mode!=='auto'||(!change&&Math.abs(ego.correction)>=.4)){
      let nearest=a
      for(let lane=-1;lane<=1;lane++)if(lane!==ego.lane&&occupies(lane)){
        const other=ahead(lane)
        if(other&&(!nearest||other.s<nearest.s))nearest=other
      }
      return nearest
    }
    if(!change)return a
    const b=ahead(change.to)
    if(Math.abs(ego.offset-ego.lane*laneWidth)>laneWidth/2+ego.w/2+.2)return b
    return !a||b&&b.s<a.s?b:a
  }
  function roomForMerge(obj,to){
    function enough(other){
      const [back,front]=other.s<obj.s?[other,obj]:[obj,other]
      const speed=Math.max(back.v,back.cruise)
      const closing=Math.max(0,speed-front.v)
      return clearance(back,front)>spacing(speed,back===ego)+12+closing*(indicate+crossing+5)
    }
    if(occupies(to)&&!enough(ego))return false
    return lanes.get(to).every(enough)
  }
  // Try a pass only if actually catching a slower leader. For a move
  // back to the right, leave enough clear road to avoid weaving back.
  function planTraffic(){
    if(!merge&&stops?.selected)return
    if(merge){
      if(merge.t<indicate&&(merge.obj.v<8||!roomForMerge(merge.obj,merge.to))){
        merge.obj.signal=0
        merge=null
        nextMerge=sim.time+4
      }
      return
    }
    if(sim.time<nextMerge||change||nearFork())return
    nextMerge=sim.time+2
    for(const obj of traffic){
      if(obj.roadMotion||obj.opposite||obj.type!=='car'||obj.v<8||obj.s<ego.s-125||obj.s>ego.s+290||
        sim.time<obj.restUntil)continue
      const cars=lanes.get(obj.lane)
      if(cars.length<2)continue
      let front=cars[cars.indexOf(obj)+1]
      if(occupies(obj.lane)&&obj.s<ego.s&&(!front||front.s>ego.s))front=ego
      const wantsPass=front&&obj.cruise>front.v+1.05&&
        clearance(obj,front)<spacing(obj.v,false)+25+(obj.cruise-front.v)*16
      const to=obj.lane+(wantsPass?-1:1)
      if(Math.abs(to)>1||!roomForMerge(obj,to))continue
      if(!wantsPass){
        const leader=lanes.get(to).find(o=>o.s>obj.s)
        if(leader&&clearance(obj,leader)<135+Math.max(0,obj.cruise-leader.v)*24)continue
        if(occupies(to)&&ego.s>obj.s&&ego.s-obj.s<145)continue
      }
      obj.signal=to-obj.lane
      merge={obj,to,t:0}
      return
    }
  }
  function moveTraffic(obj,dt){
    const distance=(obj.opposite?-1:1)*dt*(obj.v+.5*obj.a*dt)
    obj.travel+=Math.abs(distance)
    const mid=obj.s+distance/2
    obj.turnTravel+=Math.abs(distance)*(obj.pathCurve||0)
    obj.v+=obj.a*dt
    if(obj.lane===2){
      const d=mid-network.current.s
      const r=d>0&&d<join?1-(obj.pathCurve||0)*(obj.offset-auxiliary):1
      obj.s+=distance/r
      obj.offset=3.75+3.75*(blend((d+228)/176)-blend((d-join-24)/218))
      obj.signal=d<0?1:d>join-16?-1:0
      return
    }
    if(merge?.obj!==obj){
      obj.s+=network?.locate(mid)?distance:advanceStation(mid,obj.offset,distance)
      return
    }
    // A queue may form mid-pass. Below 12 m/s advance the steering
    // profile by distance to keep a stopped vehicle fixed on the road.
    merge.t+=merge.t<indicate?dt:Math.min(dt,distance/12)
    const u=clamp((merge.t-indicate)/crossing,0,1)
    const offset=laneWidth*(obj.lane+obj.signal*ease(u))
    obj.s+=advanceStation(mid,(offset+obj.offset)/2,distance,offset-obj.offset)
    obj.offset=offset
    if(u===1){
      const source=lanes.get(obj.lane),target=lanes.get(merge.to)
      source.splice(source.indexOf(obj),1)
      target.push(obj)
      target.sort((a,b)=>a.s-b.s)
      obj.lane=merge.to
      obj.signal=0
      obj.restUntil=sim.time+28
      nextMerge=sim.time+9+obj.id%13
      merge=null
    }
  }
  function driveEgo(dt,travel){
    const base=ego.s,start=pose(base,ego.offset,base),speed=travel/dt
    const rate=dt*Math.max(38,300/(1+speed*.21))
    const k=handwheelCurve(car,ego,input,speed,rate)
    const old=ego.pathYaw
    ride.drive(dt,travel,k,start)
    const mid=heading(ego.s+travel/2)
    const delta=travel*Math.cos(start.gradeAngle)*Math.sin((old+ego.pathYaw)/2-mid)
    const forward=Math.cos((old+ego.pathYaw)/2-mid)>=0
    const ds=advanceStation(ego.s+travel/2,ego.offset+delta/2,forward?travel:-travel,delta)
    ego.s+=ds;ego.offset+=delta
    ego.lane=nearestLane()
    ego.plannedOffset=laneOffset[ego.lane]
    ego.correction=ego.offset-ego.plannedOffset;ego.correctionRate=delta/dt
    const end=pose(ego.s,ego.offset,base)
    roadAttitude(ego,end)
    return {start,end}
  }
  // Resolve the turn along the actual banked branch, integrating the same
  // rolling distance and tire attitude as the regular lane planner.
  function spurEgo(dt,travel){
    const {s,offset}=ego,start=pose(s,offset,s)
    let ds=travel,x=offset
    for(let i=0;i<3;i++){
      x=stops.steerTo(s+ds)
      ds=advanceStation(s+ds/2,(x+offset)/2,travel,x-offset)
    }
    const end=pose(s+ds,x,s)
    const rate=(stops.steerTo(s+ds+.02)-stops.steerTo(s+ds-.02))/.04
    const tangent=end.yaw+Math.atan(rate/(1-x*curvature(s+ds)))
    const desired=wheelAngle(car,ride.steer(dt,start,end,tangent))
    const slew=dt*Math.max(55,440/(1+ego.v*.21))
    ego.wheel+=clamp(desired-ego.wheel,-slew,slew)
    ego.s+=ds;ego.offset=ego.plannedOffset=x
    ego.correction=ego.correctionRate=0
    roadAttitude(ego,end)
    return {start,end}
  }
  function moveEgo(dt,travel){
    const start=pose(ego.s,ego.offset,ego.s)
    let path=ego.plannedOffset
    if(change){
      change.t+=dt
      const u=clamp((change.t-indicate)/crossing,0,1)
      path=laneWidth*(change.from+(change.to-change.from)*ease(u))
      if(u===1){
        ego.lane=change.to;ego.signal=0;change=null;wait=5
      }
    }
    ego.plannedOffset=path
    // At a standstill a re-engaged pilot must not move the car sideways.
    const gain=Math.min(1,ego.v/10)
    const offset=path+ride.centre(dt*gain,sim.time)
    // Use the sloping lane metric. Subtract the lateral
    // component from the actual odometer travel before advancing station.
    const delta=offset-ego.offset
    const ds=advanceStation(ego.s+travel/2,(ego.offset+offset)/2,travel,delta)
    const end=pose(ego.s+ds,offset,ego.s)
    const u=change?clamp((change.t-indicate)/crossing,0,1):0
    const lateral=(change?ego.signal*lateralRate(u):0)+ego.correctionRate*gain
    const tangent=end.yaw+Math.asin(clamp(lateral/Math.max(.1,ego.v*Math.cos(end.gradeAngle)),-1,1))
    const desired=wheelAngle(car,ride.steer(dt,start,end,tangent))
    // Bound the rim motion during takeover, especially when resuming in a turn.
    const slew=dt*Math.max(55,440/(1+ego.v*.21))
    ego.wheel+=clamp(desired-ego.wheel,-slew,slew)
    roadAttitude(ego,end)
    ego.s+=ds
    ego.offset=offset
    return {start,end}
  }
  // A struck vehicle is no longer on the planner's exact prescribed path.
  // Cancel only its unfinished manoeuvre and reserve its nearest real lane.
  // Recovery uses bounded acceleration; returning to cruise never teleports.
  function adoptLane(o){
    const valid=o.opposite?[-2,-3,-4]:o.lane===2?[2]:[-1,0,1]
    const lane=valid.reduce((a,b)=>Math.abs(laneOffset[a]-o.offset)<=Math.abs(laneOffset[b]-o.offset)?a:b)
    if(o===ego){
      change=null;wait=5;ego.plannedOffset=laneOffset[lane]
    }else{
      if(merge?.obj===o){merge=null;nextMerge=sim.time+9}
      if(lane!==o.lane){
        const old=lanes.get(o.lane);old.splice(old.indexOf(o),1)
        lanes.get(lane).push(o)
      }
      o.restUntil=sim.time+12
    }
    o.lane=lane;o.signal=0;o.recovering=true
  }
  function advance(dt,watching){
    if(network)updateNetwork(dt)
    if(stops){
      stops.step(dt)
      if(stops.active)change=null
    }
    contact.begin(ego)
    for(const o of traffic)contact.begin(o)
    if(!watching&&!stops?.active&&sim.mode==='auto'&&!ego.roadMotion&&(ego.v>10||network&&ego.lane===2)&&Math.abs(ego.correction)<.4)plan(dt)
    planTraffic()
    if(watching)ego.a=0
    else if(sim.mode==='manual')pedals(dt)
    else{
      const d=junctionDistance(),h=network?.current
      const limit=h?.chosen&&d<mergeEnd||d<0&&d>-300&&(!network.through&&sim.mode==='auto'||ego.offset>split)
      ego.cruise=(limit?Math.min(sim.target,rampSpeed(d,h.design)):sim.target)/3.6
      if(stops?.selected&&stops.selected.s>ego.s)ego.cruise=Math.min(ego.cruise,ego.lane<1?17:21)
      response(ego,lead(),dt)
      stops?.limit(dt)
    }
    for(const [lane,cars] of lanes){
      const check=occupies(lane)
      for(let i=0;i<cars.length;i++){
        const obj=cars[i]
        let front=cars[i+1]
        if(check&&obj.s<ego.s&&(!front||front.s>ego.s))front=ego
        if(merge?.to===lane&&merge.obj.s>obj.s&&(!front||merge.obj.s<front.s))front=merge.obj
        if(merge?.obj===obj){
          const target=lanes.get(merge.to).find(o=>o.s>obj.s)
          if(target&&(!front||target.s<front.s))front=target
          if(occupies(merge.to)&&obj.s<ego.s&&(!front||front.s>ego.s))front=ego
        }
        // Independent, slow changes in preferred speed prevent identical
        // cruise settings from locking neighbouring traffic side by side.
        const variation=clamp((sim.time-70)/14,0,1)*(obj.type==='truck'?.3:.72)
        const drift=.55*Math.sin(sim.time*.076+obj.id)+.32*Math.sin(sim.time*.147+obj.id*1.7)
          +variation*Math.sin(sim.time*(.11+.007*(obj.id%13))+obj.id*1.3)
        obj.cruise=clamp(obj.nominal+drift,80/3.6,120/3.6)
        if(lane===2)obj.cruise=Math.min(obj.cruise,rampSpeed(obj.s-network.current.s,network.current.design)/3.6)
        response(obj,mergingLeader(obj,front),dt)
      }
    }
    let path
    stops?.remember()
    if(watching){
      const p=pose(ego.s,ego.offset,ego.s)
      path={start:p,end:p,base:ego.s}
    }else if(ego.roadMotion){
      const base=ego.s
      path={start:pose(base,ego.offset,base),base}
      // Let the tyres settle a large slide without pulling a manually
      // steered car sideways to the lane centre.
      contact.drive(ego,sim.mode==='auto'?laneOffset[ego.lane]:ego.offset,dt)
    }else{
      const travel=dt*(ego.v+.5*ego.a*dt),base=ego.s
      ego.travel+=travel
      ego.v+=ego.a*dt
      path=stops?.active?spurEgo(dt,travel):sim.mode==='auto'?moveEgo(dt,travel):driveEgo(dt,travel)
      path.base=base
    }
    for(const o of traffic){
      if(o.roadMotion){
        o.turnTravel+=Math.abs(o.v)*dt*(o.pathCurve||0)
        contact.drive(o,laneOffset[o.lane],dt)
      }else moveTraffic(o,dt)
    }
    if(!watching&&stops?.place){
      stops.after()
      if(stops.warning)path.end=pose(ego.s,ego.offset,path.base)
    }
    const hit=contact.finish(dt)
    if(hit){
      if(ego.roadMotion&&!ego.recovering)adoptLane(ego)
      for(const o of traffic)if(o.roadMotion&&!o.recovering)adoptLane(o)
    }
    if(ego.roadMotion){
      const m=ego.roadMotion
      const end=pose(ego.s,ego.offset,path.base)
      path.end=end
      ego.pathYaw=end.yaw+Math.atan2(m.vy,m.vx)
      if(sim.mode==='auto')ego.wheel=wheelAngle(car,m.omega/Math.max(3,ego.v))
      ego.rearSlip=ego.frontSlip=0
      ego.lateralAcceleration=ego.lateralLoad=0
      ego.correction=ego.offset-ego.plannedOffset;ego.correctionRate=m.vy
      roadAttitude(ego,end)
      // Player steering resumes at the actual impact pose and speed. Only
      // the automatic pilot should actively steer a struck car back to lane.
      const stable=Math.abs(m.angle)<.18&&Math.abs(m.vy)<Math.max(.5,ego.v*.22)
      if(sim.mode==='auto'?contact.settled(ego,ego.plannedOffset):stable){
        ego.roadMotion=null;ego.recovering=false
      }
    }
    ride.spin(path.start,path.end)
    // A push can change longitudinal queue order, independently of lane IDs.
    let recovering=hit
    for(const o of traffic)if(o.roadMotion){
      recovering=true
      if(contact.settled(o,laneOffset[o.lane])){o.roadMotion=null;o.recovering=false}
    }
    if(recovering)for(const [lane,cars] of lanes)cars.sort((a,b)=>lane<=-2?b.s-a.s:a.s-b.s)
    replenish()
    sim.time+=dt
  }
  function update(){
    const hub=network?.current
    const p=pose(ego.s,ego.offset,ego.s)
    ego.x=p.x;ego.y=p.y;ego.z=p.z;ego.crossSlope=p.crossSlope
    roadAttitude(ego,p)
    // Display and audio can use the drive effort, distinct from inertial
    // acceleration. Positive effort counters gravity even at constant speed.
    ego.driveAcceleration=ego.a+9.80665*Math.sin(p.gradeAngle)
    for(const obj of traffic){
      const road=hub?obj.lane===2?'loop':hub.swapped?'west':'main':undefined
      const path=pose(obj.s,obj.offset,ego.s,road)
      Object.assign(obj,path)
      if(obj.roadMotion){
        const m=obj.roadMotion
        obj.yaw=path.yaw+m.angle;obj.pathYaw=path.yaw+Math.atan2(m.vy,m.vx)
        obj.pathCurve=obj.steerCurve=m.omega/Math.max(3,obj.v)
        roadAttitude(obj,path)
        continue
      }
      if(obj.opposite)obj.yaw+=Math.PI
      const local=network?.locate(obj.s)
      const k=local?0:curvature(obj.s)
      let turn=local?0:(obj.opposite?-k:k)/(Math.sqrt(1-rise(obj.s)**2)-obj.offset*k)
      if(obj.lane===2){
        const tangent=d=>network.other(d,'loop',auxiliary).yaw
        const d=obj.s-hub.s
        turn=tangent(d+.5)-tangent(d-.5)
        const f=t=>blend((t+228)/176)-blend((t-join-24)/218)
        obj.yaw+=Math.atan(3.75*(f(d+.5)-f(d-.5)))
      }
      if(merge?.obj===obj){
        const u=clamp((merge.t-indicate)/crossing,0,1)
        const lateral=obj.signal*lateralRate(u)
        const speed=Math.max(12,obj.v)
        obj.yaw+=Math.asin(clamp(lateral/(speed*Math.cos(path.gradeAngle)),-1,1))
        turn+=(obj.signal*lateralAccel(u)-(obj.v<12?0:lateral*obj.a/speed))/(speed*speed)
      }
      // Neighbouring traffic follows the same road tangent. Steer the
      // knuckles around the rear axle, with a small load-dependent slip.
      obj.pathYaw=obj.yaw;obj.pathCurve=turn
      const load=obj.v*obj.v*turn+(obj.opposite?-1:1)*9.80665*Math.sin(path.bankAngle)
      obj.bodySlip=load/134-(obj.l/2-obj.rear)*turn
      obj.yaw+=obj.bodySlip
      obj.steerCurve=turn+load*(1/117-1/134)/obj.wb
      roadAttitude(obj,path)
    }
    if(network)displayNetwork()
    stops?.update()
    const front=lead()
    sim.leadId=front?.id??null
    sim.gap=front?Math.max(0,clearance(ego,front)):Infinity
    sim.status=sim.mode==='manual'?(ego.brake?'制动':input.gas?'加速':ego.v<.05?'停车':'滑行')
      :sim.mode==='assist'?(ego.following?'跟随前车':'定速巡航')
      :ego.roadMotion?'恢复巡航':change?(change.t<indicate?'准备':'')+(ego.signal<0?'向左变道':'向右变道')
      :front&&ego.following?'跟随前车'
      :ego.a<-.18?'减速巡航':ego.a>.18?'加速巡航':'车道保持'
  }
  function tick(dt,watching=false){
    if(!Number.isFinite(dt)||dt<=0)return
    const count=Math.ceil(dt*30)
    for(let i=0;i<count;i++)advance(dt/count,watching)
    update()
  }
  network?.advance(ego)
  stops?.step(0)
  replenish()
  update()
  return sim
}
