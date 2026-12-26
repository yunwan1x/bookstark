import {streetTraffic} from './street-traffic.js'
import {avenue,pose,clamp,rise,opposite,lanes,pinch,signals,crossStop,truckApron,refuge} from './route.js'
import {actorState,moment,busLane,departing} from './drive.js'
import {turns,bend,phaseTime,clearance,lightTime,protectedLeft,cornerCurve,laneCurve} from './platoon.js'
import {forecourts,lotMid} from './lots.js'
import {freightSize,trafficModel} from '../highway/highway-sim.js'
const {PI,abs}=Math
const coach={l:10.96,w:2.65,h:3.34}
const vehicleSize=(i,route)=>route===-1?freightSize:route?coach:trafficModel(i)
function move(t,v=14,a=2.8){
 t=Math.max(0,t)
 return t<v/a?t*t*a/2:t*v-v*v/(2*a)
}
const slotId=(i,j)=>150+2*i+j
const passingLane=s=>3.6*rise(1368,1412,s)
const bridgeLane=s=>-3.6*(1-pinch(s))
// At Mingzhu Road the oncoming lanes merge before a small-radius turn.
// Use a common speed profile in both lanes so they retain their order:
// brake to the entry, hold through the arc and accelerate in the side road.
const cornerSpeed=5.4,cornerStart=541,cornerEnd=520
function approachTurn(u,v){
  const decel=2.25,brakeAt=cornerStart+(v*v-cornerSpeed**2)/(2*decel)
  if(u>=brakeAt)return u
  const t=(brakeAt-u)/v,duration=(v-cornerSpeed)/decel
  if(t<duration)return u+.5*decel*t*t
  const out=t-duration
  return cornerStart-cornerSpeed*out-move(out-(cornerStart-cornerEnd)/cornerSpeed,v-cornerSpeed,1.8)
}
// Keep all seven slots in the shared road fleet. Each actor retains its
// original model and plate across the near and instanced passes.
const identifier=i=>i+1
const localSlot=480
export const firstBus={route:12,id:identifier(localSlot)}
export function vehicleStream(q){
 const cars=[],s=q.s,t=q.t,A=actorState(q)
 function add(n,u,x,heading=0,brake=false,travel=null,blink=0,speed=0,route=0,door=0,curve=0){
  if(u<s-119||u>s+267||Math.abs(x)>84)return
  const p=pose(u,x,.009),id=identifier(n),range=Math.hypot(u-s,x-q.off)
  let later=pose(u+4,x)
  const {l,w,h}=vehicleSize(id,route),type=route===-1?'truck':route?'bus':'car'
  cars.push({...p,id,type,route,door,s:u,offset:x,l,w,h,v:speed,
    yaw:p.yaw+heading,opposite:heading===PI,gradeAngle:Math.cos(heading)*p.pitch,bankAngle:Math.sin(heading)*p.pitch,
    steerCurve:(later.yaw-p.yaw)*Math.cos(heading)/4+curve,turnTravel:p.yaw+heading,
    signal:blink,travel:travel??(heading===PI?-u:u),brake,
    crossing:range>29})
  return cars.at(-1)
 }
 for(let i=0;i<forecourts.length;i++){
   const [a,side,count]=forecourts[i]
   if(a<s-121||a>s+240)continue
   for(let j=0;j<count;j++){
     const u=a+(j-.5)*6.2,slot=slotId(i,j)
     add(slot,u,lotMid(u,side),side>0||a<520?0:PI,false,0)
     const v=cars.at(-1)
     if(v?.id===identifier(slot)){
       v.y+=.155;v.parked=true
     }
   }
 }
 if(s>478&&s<1590){
   const at=q.busS,dwell=moment(q,'arrived')
   const tilt=Math.atan((busLane(at+2)-busLane(at-2))/4)
   add(localSlot,at,busLane(at),tilt,q.busBrake,at,at>921&&at<977?1:0,q.busV,firstBus.route,
     rise(.51,1.88,dwell)*(1-rise(14,15.55,dwell)),laneCurve(busLane,at))
   const u=q.coachS,delta=u-1328.4,r=16.2
   const turn=clamp(delta/r,0,PI*.5)
   const x=departing(u)+r*(1-Math.cos(turn))+Math.max(0,delta-r*PI/2)
   const v=delta<0?u:1328.4+r*Math.sin(turn)
   const leaving=moment(q,'station')
   const yaw=turn+Math.atan((departing(u+2)-departing(u-2))/4)
   add(481,v,x,yaw,q.coachBrake,u,u>1275&&turn<PI*.5?1:u<1026&&leaving>1.1?-1:0,q.coachV,37,
     1-rise(1.5,2.57,leaving),laneCurve(departing,u)+cornerCurve(delta,r))
 }
 if(q.scout<598&&s<610){
   const d=q.scout-516,turn=clamp(d/8,0,PI/2)
   const x=8*(1-Math.cos(turn))+Math.max(0,d-4*PI)
   const u=d<=0?q.scout:516+8*Math.sin(turn)
   add(90,u,x,turn,q.scoutBrake,q.scout,q.scout>480&&turn<1.5?1:0,q.scoutV,0,0,cornerCurve(d,8))
 }
 if(q.tail<s-5){
   const turn=!q.expressArrivals&&q.tail>3390&&q.tail<3490?1:0
   add(q.expressArrivals?92:q.overtaking?91:11,q.tail,q.tailX,turn*.047,q.tailBrake,q.tail,turn||(!q.overtaking&&q.tail>=1342?1:0),q.tailV)
 }
 if(s<680)for(let i=0;i<3;i++)add(460+i,524.23,A.stopX+i*21.4,PI/2,!A.stopSpeed,A.stopX,0,A.stopSpeed,i===1?-1:0)

 if(s>=4210&&s<4600)for(let i=0;i<(q.slot?4:2);i++)add(465+i,4491.8,A.sideX-i*19.1,-PI/2,!A.sideSpeed,-A.sideX,0,A.sideSpeed)
 function bridge(id,u,v){
   const car=add(id,u,bridgeLane(u),PI,!v,null,0,v)
   if(!car)return
   const yaw=Math.atan((bridgeLane(u+2)-bridgeLane(u-2))*.25)
   car.yaw+=yaw
   car.turnTravel+=yaw
   car.steerCurve-=laneCurve(bridgeLane,u)
 }
 if(s>=4560&&s<4880&&A.passCar>4540)bridge(16,A.passCar,A.passSpeed)
 if(s>=4610&&s<5100&&A.bridgeCar>4530)bridge(4,A.bridgeCar,A.bridgeSpeed)
 if(s>=5060&&s<5540&&A.bridge2>5100)bridge(5,A.bridge2,A.secondSpeed)
 if(s>1060&&s<4610){
   for(const car of q.platoon){
     const {s:u,lane,id,brake,signal,v}=car
     if(car.branch==='local'&&u>avenue.out+avenue.covered-4||u>4567||turns(q,car)&&u>1936||u<3940&&u<s-155||u>s+310)continue
     if(lane||u<3930){
       const [at,x,yaw,k]=bend(car,q)
       add(id,at,x,yaw,brake,u,signal,v,car.transit?126:car.freight?-1:0,0,k)
     }else if(u<4350){
       add(id,u,0,0,brake,u,0,v)
       mainRoad(cars.at(-1),id,u,0,false)
     }
   }
   if(A.overtaking!==null){
     const u=A.overtaking
     const yaw=Math.atan(.5*(passingLane(u+1)-passingLane(u-1)))
     add(q.overtaking?11:91,u,passingLane(u),yaw,q.passBrake,u,u>1342&&u<1412?1:0,q.passSpeed,0,0,laneCurve(passingLane,u))
   }
 }
 // Three additional queues occupy the far half of the boulevard. They
 // clear the protected left before entering the covered westbound lanes.
 if(s>1592&&s<2050){
   const elapsed=phaseTime(q,'centre')-lightTime(q,'centre')-protectedLeft(q)-1.65
   if(!q.rounds.centre)for(let lane=2;lane<=4;lane++){
     for(let i=0;i<7-lane%2;i++){
       const time=elapsed-i*1.16-lane*.28
       const speed=11.54-lane*.28,u=1865.61+i*8.23-move(time,speed,2.28)
       if(u<avenue.west-avenue.covered+4)continue
       add(530+lane*9+i,u,opposite(u)-lane*3.6,PI,time<=0,null,0,clamp(time*2.28,0,speed))
     }
   }
 }
 streetTraffic(q,add)
 // Independent approaches with a stationary queue behind the last release.
 // The sign of x is the origin arm. Outbound cars stay on their right.
 function cross(junction){
   const {s:station,key,base,rows,releases}=junction
   if(s<station-243||s>station+111)return
   const t=phaseTime(q,key),round=q.rounds[key]?.n||0
   // Later greens release the very same three vehicles that pulled up
   // last time. Their replacements enter from outside the visible street.
   const count=round?3:releases
   for(const arm of [-1,1])for(let row=0;row<rows;row++){
     // Queue by bumper lengths. A truck or a bus occupies its own slot.
     const origin=crossStop(junction,arm)-2.42
     let occupied=0,bound=Infinity
     for(let i=0;i<count+3;i++){
       const inbound=round&&i>=count
       const j=!round?i:(i%3)+((round%2===1)!==!!inbound?releases:0)
       const n=base+(arm>0?20:0)+row*10+j
       const route=row===0?0:
         (key==='centre'&&arm===1&&j===releases?37:
          key==='queue'&&arm===-1&&j===0?126:
          arm===-1&&j===releases||arm===1&&j===1?-1:0)
       const {l}=vehicleSize(identifier(n),route)
       if(i===count){
         if(round)occupied=0
         else bound=occupied
       }
       const go=t-(!round&&key==='queue'?4.5:.14)-(arm>0?.61:0)-occupied*.136-row*.24
       const vmax=10.68+row*.86,eta=16+(i-count)*1.15-t
       const travel=move(go,vmax,2.76)
       const moved=inbound?-move(eta,vmax,2.16):
         travel<bound-10?travel:travel>bound+10?bound:bound-(bound+10-travel)**2/40
       const x=arm*(origin+l*.5+occupied-moved)
       occupied+=l+2.74+.18*(j%3)
       if(Math.abs(x)>81)continue
       const speed=inbound?clamp(eta*2.16,0,vmax):clamp(go*2.76,0,vmax)*clamp((bound+10-travel)/20)
       const queued=inbound?speed<vmax:go<0||travel>bound-10
       add(n,station+arm*(1.8+row*3.6),x,-arm*PI/2,queued,-arm*x,0,speed,route)
       const v=cars.at(-1)
       if(v?.id===identifier(n))v.crossStreet=true
     }
   }
 }
 for(const junction of signals)cross(junction)
 function mainRoad(o,id,u,offset,opposing){
   if(o?.id!==identifier(id))return
   // Traffic advances by odometer distance. Invert the parabola's arc
   // length so the continued mainline does not accelerate as it bends.
   const run=u-3930,k=.00388,z=pose(3930)
   let d=run/Math.sqrt(1+(k*run*.5)**2)
   for(let i=0;i<2;i++){
     const slope=Math.sqrt(1+(k*d)**2)
     d+=(run-.5*(d*slope+Math.asinh(k*d)/k))/slope
   }
   const x=offset-.00194*d*d,slope=Math.sqrt(1+(k*d)**2)
   o.x=z.x+Math.sin(z.yaw)*d+Math.cos(z.yaw)*x
   o.z=z.z-Math.cos(z.yaw)*d+Math.sin(z.yaw)*x
   o.y=z.y+d*z.pitch-.000034*d*d+.01
   o.turnTravel=o.yaw=z.yaw+(opposing?PI:0)-Math.atan(k*d)
   o.gradeAngle=(z.pitch-.000068*d)*(opposing?-1:1)/slope
   o.steerCurve=(opposing?k:-k)/slope**3
   o.offset=offset
 }
 // Integrate a space-time gap upstream of each conflicting stream.
 // The first arrival waits at the stop line, the next retains its original headway.
 function hold(u,gate,t0,until,v,t,place){
   if(t0===undefined||t<=t0)return u
   const original=u+v*(t-t0)
   if(original<gate)return u
   // Both opposing lanes merge before the first junction. Reserve one
   // longitudinal place per queued car there, even across stream IDs.
   const slot=place??Math.floor((original-gate)/64)
   const since=Number.isFinite(until)?t-until-1.22*slot:0
   const line=gate+3.53+slot*(gate===548?11.7:9.55)
   const stop=line-move(since,v,3.14)
   const blend=gate===548?24:Math.min(17,(t-t0)*3.3)
   return abs(u-stop)>=blend?Math.max(u,stop):stop+(u-stop+blend)**2/(4*blend)
 }
 function approach(u,key,gate,v,at,spacing){
   const start=q.starts[key+'Gate']
   if(start===undefined)return u
   const release=lightTime(q,key)+(key==='centre'?protectedLeft(q)+1.5:1.2)
   const until=q.starts[key]+release
   let next=hold(u,gate,start,until,v,at)
   const round=q.rounds[key]
   if(!round)return next
   // Cars still in the mirror retain the tail of the previous release.
   if(round.previous!==undefined)next=meter(round.previous)
   return meter(round.at)
   function meter(time){
     // The first queue may still be fanning out when amber returns. Count
     // the cars actually behind the braking point at amber, in lane order.
     // The nearest vehicles already committed to the junction clear it.
     const amber=time-clearance,limit=gate+26
     const raw=u+v*(at-amber)
     if(hold(raw,gate,start,until,v,amber)<limit)return next
     let place=Math.max(0,Math.floor((raw-limit)/spacing))
     while(hold(raw-spacing*(place+1),gate,start,until,v,amber)>=limit)place++
     return hold(next,gate,amber,time+release,v,at,place)
   }
 }
 function upstream(a,u,v,at,index,outer){
   if(a===526){
    u=approach(u,'centre',1862,v,at,64)
    u=approach(u,'queue',1369,v,at,64)
    if(q.crossing&&q.starts.pedStep!==undefined){
      // Leave the braking distance clear. The wave already too close
      // when the pedestrian steps off the kerb can pass the refuge.
      const atKerb=q.starts.pedStep
      const place=Math.floor((u+v*(at-atKerb)-843)/64)
      if(place>=0){
        // Offset the whole queue when a long cab is first at the line.
        const lorry=outer&&((index-place)%6+6)%6===2
        const gate=lorry?815.3:outer?812.47:811.93
        u=hold(u,gate,atKerb,atKerb+refuge.clear-refuge.start,v,at,place)
      }
    }
    // Rank at the original undelayed spacing. Measuring after the bend
    // slowdown could assign the two approaching streams to the same slot.
    // Let a car already in its braking distance finish the turn.
    const rank=Math.floor((u+v*(at-q.starts.stop)-582)/32)
    if(rank>=0)u=hold(u,548,q.starts.stop,q.starts.stop+11.89,v,at,rank)
    u=approachTurn(u,v)
   }
   if(a===5540)u=approach(u,'home',6047,v,at,84)
   return u
 }
 function inbound(a,b,v,spacing,id){
  if(s<a-230||s>b+125)return
  const phase=q.seed*13.5+(id===60?180:148)-v*t
  let low=Math.max(a-290,s-1150),high=Math.min(b,s+287)
  for(let k=Math.ceil((low-phase)/spacing);k*spacing+phase<=high;k++){
   const u0=k*spacing+phase,i=((k%24)+24)%24
   const outer=id===60
   const u=upstream(a,u0,v,t,i,outer)
   if(u<(a===526?451:a)||u>s+258||u<s-116)continue
   const route=outer&&i%6===2?-1:0
   const lane=outer?3.6*lanes(u):0
   const radius=route?12.6:9.7,entry=528.3+radius
   const lateral=opposite(u)-lane-(route?truckApron(u)*.89:0)
   // Differentiate the displayed trajectory. Cruising slowly around a
   // corner is not a brake event. A stationary queue holds its lamps.
   const moving=u>u0+.001?clamp((u-upstream(a,u0-.1*v,v,t+.1,i,outer))*10,0,v):v
   const braking=moving<.15||moving<v-.04&&u-upstream(a,u0-.2*v,v,t+.2,i,outer)<.2*moving-.004
   if(a===526&&u<entry){
    // Sweep the turn at constant arc speed and continue down the street
    // rather than vanishing at the first frame across the side road.
    const d=entry-u,theta=clamp(d/radius,0,PI*.5)
    const at=entry-radius*Math.sin(theta)
    const x=opposite(entry)-(route?truckApron(entry)*.89:0)-radius*(1-Math.cos(theta))-Math.max(0,d-radius*PI*.5)
    add(id+i,at,x,PI+theta,braking,-u,theta<PI*.5?1:0,moving,route,0,cornerCurve(d,radius))
   }else if(a===526&&u>=3930){
    add(id+i,u,-5,PI,false,null,0,v,route)
    // Both opposite lanes continue on the viaduct. Only the exit narrows.
    mainRoad(cars.at(-1),id+i,u,outer?-8.41:-4.81,true)
   }else{
    const turn=a===526&&u<entry+22
    add(id+i,u,lateral,PI,braking,null,turn?1:0,moving,route,0,turn?cornerCurve(entry-u,radius):0)
   }
  }
 }
 inbound(526,4280,12.2,64,20)
 inbound(526,4280,12.2,64,60)
 inbound(5540,6730,9.81,84,110)
 return cars
}
