import {placeRearDoor} from '../city/taxi-boarding.js'
import {mirrorWidth} from '../../physics/footprint.js'
import {trafficModel,freightSize} from '../highway/highway-sim.js'
import {angle,clamp,sample,smooth,wrap} from './traffic-path.js'
import {roadCover} from './weather.js'
import {stopLine} from './street-events.js'
import {heavyFor} from '../../vehicles/heavy-spec.js'

const dims={cycle:{l:1.78,w:.68,h:1.68},bus:{l:11.0,w:2.53,h:3.29},truck:freightSize}
const names={cycle:'骑行者',bus:'公交车',truck:'货车',car:'社会车辆'}
export function vehicle(id,route,s,type,rand,lane=0){
  const big=type==='truck'&&route.freeway&&heavyFor(id)
  const model=big||dims[type]||trafficModel(id),{l,w,h}=model
  // Give each driver a stable response time without consuming an extra
  // random number, which would reshuffle every following vehicle.
  const style=(id*11%19)/18
  const v={id,type,l,w,h,s,route,lane,travel:0,turnTravel:0,v:0,signal:0,brake:false,
    speedFactor:.82+.165*rand(),cooldown:0,door:0,turn:0,delay:0,hold:-1,
    response:(type==='cycle'?.19:type==='car'?.26:.39)+.32*style,
    rainSlow:(type==='cycle'?.17:.096)+style*.051,caution:0,
    body:{x:0,z:0,y:0,l,w,h,kind:'traffic',name:names[type],yaw:0,id},
    routeNumber:12,steerCurve:0}
  if(big){
    v.heavy=big.heavy
    const {wb,track,front,rear,massKg,name}=big
    Object.assign(v.body,{wb,track,front,rear,massKg,name})
  }
  if(type==='car'){
    const {wb,track,rear,front}=model
    Object.assign(v.body,{wb,track,rear,front,id:model.id,trafficId:id})
    const mall=id%2===0&&route.legs.find(l=>l.road.id==='mall'&&l.dir>0)
    if(mall){
      v.pickupAt=492
      v.stopAt=mall.local(v.pickupAt)
    }
  }
  if(type==='cycle'){
    v.electric=id%4!==0;v.delivery=id%4===1
    v.cruise=v.electric?5.1+rand()*1.55:3.34+rand()*1.04
  }
  if(route.freeway){
    v.cruise=type==='truck'?19.4+rand()*4.4:24.7+rand()*7.4
    if(v.heavy==='coach')v.cruise+=2.3
    v.speedFactor=1
  }
  Object.assign(v,sample(v,s))
  updateLeg(v)
  v.v=Math.min(v.cruise??Infinity,v.leg.speed*v.speedFactor)
  // A newly seeded vehicle can already be close to the give-way
  // point. Start at the same approach speed as an arriving vehicle.
  if(v.leg.conflict)v.v=Math.min(v.v,Math.sqrt(4.61**2+5.4*Math.max(0,v.leg.end-v.s-13)))
  if(v.road.works)v.v=Math.min(v.v,workSpeed(v,v.road.works))
  if(!route.freeway)for(const stop of v.leg.stops){
    const lamp=route.cycleRoute&&stop.light.bike?stop.light.bikeLamp:stop.light.lamp
    if(lamp!==0)continue
    const d=wrap(stop.s-v.s-v.l*.5,route.length)
    v.v=Math.min(v.v,Math.sqrt(2*normalBraking(v)*Math.max(0,d-.77)))
  }
  syncBody(v)
  return v
}
function updateLeg(v){
  v.leg=v.route.legAt(v.s,v.leg)
  v.road=v.leg.road
  v.local=v.leg.origin+(v.s-v.leg.start)*v.leg.dir
  const {leg}=v
  v.cross=leg.conflict&&leg.end-v.s<50?leg:
    leg.prev.conflict&&v.s-leg.start<leg.prev.conflict.road.width/2+v.l/2+2?leg.prev:null
  v.fx=Math.sin(v.yaw);v.fz=-Math.cos(v.yaw)
}
function syncBody(v){
  const b=v.body
  b.x=v.x;b.y=v.y;b.z=v.z;b.yaw=v.yaw;b.v=v.v
}
// Orient both rectangles on the road. Do not let a pedestrian, truck corner
// or the tail of an 11 m bus move into a stationary player's swept volume.
export function overlaps(a,b,pad=.05){
  const dx=b.x-a.x,dz=b.z-a.z
  const range=(a.l+a.w+b.l+b.w)*.5+pad
  if(Math.abs(dx)>range||Math.abs(dz)>range||Math.abs((a.y||0)-(b.y||0))>Math.max(a.h,b.h)+.1)return false
  const r=Number.isFinite(a.yaw)?a.yaw:0,u=Number.isFinite(b.yaw)?b.yaw:0
  const c=Math.abs(Math.cos(u-r)),s=Math.abs(Math.sin(u-r))
  const ax=Math.cos(r),az=Math.sin(r),bx=Math.cos(u),bz=Math.sin(u)
  return Math.abs(dx*ax+dz*az)*2<a.w+b.w*c+b.l*s+2*pad&&
    Math.abs(dx*az-dz*ax)*2<a.l+b.w*s+b.l*c+2*pad&&
    Math.abs(dx*bx+dz*bz)*2<b.w+a.w*c+a.l*s+2*pad&&
    Math.abs(dx*bz-dz*bx)*2<b.l+a.w*s+a.l*c+2*pad
}
function normalBraking(v){
  return (v.type==='bus'?2.45:v.type==='cycle'?1.9:2.95)-.36*v.caution
}
// Match the two mirror overhangs included in the player's contact checks.
// Walkers and bicycles retain their separate body clearance.
function playerMargin(v,o){
  if(o.w<1||v.type==='cycle')return .24
  const own=v.type==='bus'?.24:v.body.mirrorOverhang??mirrorWidth
  return own+(o.mirrorOverhang??mirrorWidth)+.035
}
function constrain(v,gap,speed=0,reserve=1.62,delay=.95){
  const clear=Math.max(0,gap-reserve)
  // Lower the planning deceleration and allow extra time behind a leader.
  // Precision stops at bus doors and signal bars retain their own targets.
  const b=3.36-.45*v.caution,d=b*(delay+v.caution*(delay>=.95?.49:.04))
  const safe=Math.max(0,Math.sqrt(speed*speed+d*d+2*b*clear)-d)
  if(safe<v.aim)v.aim=safe
  if(speed<.2)v.clear=Math.min(v.clear,clear)
}

function laneRoom(v,speed,dist,gap){
  const closing=dist>0?v.v-speed:speed-v.v
  const headway=Math.max(16,(dist>0?v.v:speed)*(1.32+.43*v.caution))
  return gap>=headway+Math.max(0,closing*4.75)
}
function laneCheck(v,o,dist){
  // Evaluate both the existing headway and the predicted end of a pass.
  // A driver's blinker is visible before any tyre crosses the lane line.
  const gap=Math.abs(dist)-(v.l+o.l)*.5
  const speed=o.v??0
  if(Math.abs(o.lane-v.lane)<.62){
    if(dist>0&&dist<95&&v.desired>speed+1.12)v.pass=true
  }else if(!laneRoom(v,speed,dist,gap))v.space=false
  if(o.manoeuvre&&gap<58)v.space=false
}
// At a junction the current tangent can miss a crawling car on the exit
// lane, or point straight at a car waiting outside the turn. Check the
// route that the vehicle will actually follow, including its front corners.
function turnClearance(v,o,range2,reserve){
  const {leg}=v
  const entering=Math.abs(leg.turn)>.32&&leg.end-v.s<leg.blend+18
  const leaving=Math.abs(leg.prev.turn)>.32&&v.s-leg.start<leg.prev.blend
  const changing=v.type!=='cycle'&&leg.road.lanes>1&&(
    leg.exitLane!=null&&leg.exitLane!==v.lane&&leg.end-v.s<173||
    leg.entryLane!=null&&leg.entryLane!==v.lane&&v.s-leg.start<93)
  if(!entering&&!leaving&&!changing)return false
  const look=Math.max(12,v.v*v.v/(6.72-.9*v.caution)+v.v*(.95+.49*v.caution)+reserve+4)
  if(range2>(look+(v.l+v.w+o.l+o.w)*.5)**2)return false
  const margin=playerMargin(v,o)+.095
  let last=v,s=v.s,travel=0
  for(let i=0;i<128&&travel<look;i++){
    // A corner of the rear bumper may only graze the clearance envelope
    // for a short part of a tight turn. Refine near the waiting vehicle.
    const span=overlaps(last,o,2)?.2:Math.min(1.25,1/last.scale)
    const p=sample(v,s+span)
    p.w=v.w;p.l=v.l;p.h=v.h
    const distance=Math.hypot(p.x-last.x,p.z-last.z)
    if(overlaps(p,o,margin)){
      // Resolve the first contact within the step to avoid quantising
      // the headway (and hence the commanded speed) in whole metres.
      let lo=0,hi=1
      const iterations=travel<reserve+1?13:6
      for(let j=0;j<iterations;j++){
        const f=(lo+hi)/2,q=sample(v,s+span*f)
        q.w=v.w;q.l=v.l;q.h=v.h
        if(overlaps(q,o,margin))hi=f
        else lo=f
      }
      constrain(v,travel+distance*lo,0,reserve)
      break
    }
    last=p;s+=span;travel+=distance
  }
  return true
}
// Evaluate the same priority in both directions, before any vehicle moves.
// A turning car waits on its own side. Once committed, it must be able to
// leave the intersection without stopping nose-to-nose with a late arrival.
function crossingTurn(turner,through,ours){
  const leg=turner.cross,point=leg.conflict
  const road=through.road||through.station?.road
  if(point.road!==road||through.route===turner.route)return false
  const dir=through.leg?.dir||Math.sign(Math.cos(through.yaw-through.station?.yaw))
  // On a right turn the oncoming lane is beyond the centre line.
  // A tangent drawn mid-turn points across it, but the vehicle never does.
  // A left turn from a feeder crosses the near side before merging
  // into the far side. Both traffic streams must have a suitable gap.
  const across=point.merge&&leg.turn<0&&dir===-point.dir
  if(dir!==point.dir&&!across)return !!through.leg&&point.merge&&leg.turn>0
  const merge=point.merge&&!across
  const d=(point.s-(through.local??through.station.s))*dir
  // A junction at the exact end of a leg is on the through route.
  // Subtracting the circuit origin can lose a fraction of a micrometre.
  if(d<-(through.l/2+3)||through.leg&&through.leg.end-through.s<d-1e-6)return false
  const remaining=leg===turner.leg?leg.end-turner.s:0
  if(point.right){
    // The incoming lane is retained by sample throughout the arc.
    // A rider exiting into a side street must never stop the main lanes.
    if(!remaining&&turner.s-turner.leg.start>=leg.blend)return false
    const offset=through.offset??through.station?.offset*dir
    // On a narrow street a bicycle may be following in the same lane.
    // Keep its normal headway until the car has actually turned away.
    if(offset-turner.offset<(turner.w+through.w)*.5+.3)return false
  }
  if(point.opposing&&through.leg&&Math.abs(through.leg.turn)>.5)return false
  // A vehicle too close to stop short of the curve has already committed.
  const waiting=remaining>leg.blend+1+turner.v*turner.v/12
  if(merge&&!waiting&&d<=0)return false
  if(waiting&&ours){
    const gap=remaining-leg.blend-2.5
    const eta=Math.max(0,gap)/Math.max(4.4,turner.v)
    const speed=Math.max(0,through.v),reach=d-through.l/2-2
    if(reach<6||speed>.6&&reach<speed*(eta+4.5+.6*turner.caution)){
      const before=turner.clear
      constrain(turner,gap,0,.15,.78)
      // Leave a small settling distance between the planned stop and
      // the swept path. A late arrival should not snap speed to zero.
      turner.clear=Math.min(before,remaining-leg.blend-1)
    }
  }else if(!waiting&&!ours&&d>0){
    const ahead=merge&&turner.leg!==leg?turner.s-turner.leg.start:0
    const offset=merge?turner.l/2+1:leg.next.road.width*.25+turner.w/2
    constrain(through,d+ahead-through.l/2-offset,ahead?turner.v:0,1.62,.71)
  }
  // Still evaluate the walking driver's and player car's actual hulls.
  return !through.external
}
// Indicate before leaving a lane. The route joins its selected approach
// between 93 and 38 metres before the junction, then makes the reverse
// transition on the way out of a single-lane feeder.
function laneChange(v){
  if(v.type==='cycle'||v.road.lanes<2)return 0
  const {leg,lane,s}=v
  const inLane=leg.entryLane,outLane=leg.exitLane
  if(inLane!=null&&s-leg.start>=20&&s-leg.start<93)return lane-inLane
  if(outLane!=null&&leg.end-s<117&&leg.end-s>=38)return outLane-lane
  return 0
}
function follow(v,o){
  if(o===v||Math.abs((v.y||0)-(o.y||0))>Math.max(v.h,o.h)+.1)return
  const dx=o.x-v.x,dz=o.z-v.z
  const range2=dx*dx+dz*dz
  if(range2>v.range2)return
  if(Math.abs(dx)<14&&Math.abs(dz)<14)v.near.push(o)
  if(v.cross&&crossingTurn(v,o,true)||o.cross&&crossingTurn(o,v,false))return
  const reserve=v.type==='cycle'?.75:v.road.kind==='alley'?.86:1.6
  const station=v.route.freeway&&o.station?.road===v.road?o.station:null
  const x=station?station.offset*v.leg.dir-v.offset:dz*v.fx-dx*v.fz
  const z=station?(station.s-v.local)*v.leg.dir:dx*v.fx+dz*v.fz
  if(o.kind==='pedestrian'&&o.walk>.12&&z>0&&z<26){
    const c=Math.abs(Math.cos(v.yaw-o.yaw)),s=Math.abs(Math.sin(v.yaw-o.yaw))
    const width=(v.w+o.w*c+o.l*s)*.5,half=(v.l+o.l*c+o.w*s)*.5
    // Check the moving person's crossing path before a shoulder or wheel
    // is actually inside the vehicle envelope. Ignore people on parallel
    // walks and those already leaving the lane.
    const across=o.vx==null?o.v*Math.sin(o.yaw-v.yaw):o.vz*v.fx-o.vx*v.fz
    const ahead=Math.min(1.4+v.caution*.45,(z-half)/Math.max(1,v.v)+.32)
    if(z>half&&x*across<0&&Math.abs(x)-Math.abs(across)*ahead<width+.28){
      constrain(v,z-half,0,reserve)
      return
    }
  }
  if(o.external&&!v.route.freeway&&Math.abs(o.v||0)<1.8&&turnClearance(v,o,range2,reserve))return
  const same=v.route===o.route
  if(v.road.id==='hutong'&&v.type==='car'&&o.w>1.25&&Math.abs(x)<4.5&&
     z>-(v.l+o.l)*.5-1&&z<31&&Math.cos(v.yaw-o.yaw)<-.82){
    v.meeting=true
    v.aim=Math.min(v.aim,1.72+2.44*smooth((z-7)/22))
    const clearance=o.road===v.road&&o.leg&&o.leg.dir!==v.leg.dir?v.offset+o.offset:Math.abs(x)
    if(z>0&&clearance<(v.w+o.w)*.5+.19)constrain(v,z-(v.l+o.l)*.5,0,.95)
  }
  if(v.route.freeway&&same){
    const distance=v.road===o.road?(o.local-v.local)*v.leg.dir:z
    laneCheck(v,o,distance)
    if(Math.abs(v.lane-o.lane)>.68||distance<0)return
    constrain(v,distance-(v.l+o.l)*.5,o.v,2.4,1.28)
    return
  }
  if(v.route.freeway){
    const lane=(1-2*v.lane)*3.75
    // A fast vehicle may be well outside the blind spot when the
    // indicator comes on, but alongside before the merge is complete.
    if(Math.abs(x-lane)<2.7){
      const speed=(o.v||0)*Math.cos(v.yaw-o.yaw)
      if(Math.abs(z)<55||!laneRoom(v,speed,z,Math.abs(z)-(v.l+o.l)*.5))v.space=false
    }
  }
  if(v.leftStop&&v.v<.2&&x<-.5&&x>-(v.w+o.w)*.5-(v.taxi?.91:.67)){
    // With doors closed, watch the driver's side for one last passing
    // vehicle before easing away from the kerb. A stopped queue behind
    // must not block an otherwise clear departure.
    const speed=(o.v||0)*Math.cos(v.yaw-o.yaw),half=(v.l+o.l)*.5
    if(speed>1.2&&z<half+.8&&z>-half-speed*(1.86+.43*v.caution)){
      v.aim=v.clear=0
      return
    }
  }
  if(o.route&&v.leg.dir!==o.leg.dir&&!v.route.cycleRoute&&!o.route.cycleRoute){
    // Opposing lanes have their own swept paths even while both round
    // the same 90 degree corner. Their tangents intersect there.
    if(v.road===o.road||v.route.length===o.route.length||
       v.leg.next.road===o.road&&o.leg.next.road===v.road)return
  }
  if(z<-.05)return
  const common=o.leg&&v.road===o.road&&v.leg.dir===o.leg.dir
  const c=Math.cos(v.yaw-o.yaw),s=Math.abs(Math.sin(v.yaw-o.yaw))
  const width=(v.w+o.w*Math.abs(c)+o.l*s)*.5
  const half=(v.l+o.l*Math.abs(c)+o.w*s)*.5
  const along=common?(o.local-v.local)*v.leg.dir:z
  if(common&&v.road.lanes>1&&v.type!=='cycle'&&o.type!=='cycle'){
    const diff=Math.abs(v.offset-o.offset)
    // Only vehicles actually changing lanes need a shared gap. Equal
    // stations are resolved in favour of the vehicle already in its lane.
    const changing=laneChange(v),other=laneChange(o)
    if((changing||other)&&Math.abs(along)<65){
      if(along>0||along===0&&(changing&&!other||!!changing===!!other&&v.id>o.id)){
        constrain(v,along-(v.l+o.l)*.5,o.v,reserve)
      }
      return
    }
    if(diff>(v.w+o.w)*.5+.41)return
  }
  // The station interval compresses around an inside corner. Follow the
  // lead bumper across the leg boundary even while the two headings are
  // nearly perpendicular. A chord gives a conservative gap in world metres.
  if(o.leg&&range2<34**2&&along>0){
    const single=v.road.lanes===1&&o.road.lanes===1
    const turning=same&&v.leg.turn>.5&&v.leg.next.road.lanes===1
    const next=v.leg.next
    const exit=next.road===o.road&&next.dir===o.leg.dir&&v.leg.end-v.s<34&&
      (o.local-next.origin)*next.dir>=0
    if((common||exit)&&(single||turning)){
      constrain(v,Math.min(common?along:Infinity,Math.sqrt(range2))-(v.l+o.l)*.5,o.v,reserve)
      return
    }
  }
  if((common||same)&&along>0&&c>.62){
    const diff=Math.abs(v.offset-o.offset)
    if(diff<.5*(v.w+o.w)+.41){
      constrain(v,along-(v.l+o.l)*.5,o.v,reserve)
      return
    }
  }
  if(Math.abs(x)>width+(o.external?playerMargin(v,o)+.04:.19)||z<half*.52)return
  // On a bend an oncoming car may be on our tangent even though its path
  // clears ours. Only constrain a conflicting crossing, not the next lane.
  if(o.route&&c<-.58&&v.road===o.road&&v.leg.dir!==o.leg.dir)return
  if(o.route&&v.road!==o.road&&c<.75&&z>half+7)return
  constrain(v,z-half,Math.max(0,(o.v||0)*c),reserve)
  if(v.route.freeway&&c>.75&&z<111&&v.desired>o.v+1.12)v.pass=true
}
function passing(v,t,dt){
  if(v.type!=='car')return
  if(!v.manoeuvre){
    if(t<v.cooldown||!v.space)return
    if(v.lane===1&&!v.pass||v.lane===0&&v.pass)return
    v.manoeuvre={from:v.lane,elapsed:0}
  }
  const change=v.manoeuvre
  if(!v.space&&change.elapsed<=1.2){v.manoeuvre=null;v.cooldown=t+3;return}
  // If the gap closes just after steering begins, ease back while the
  // whole car is still in its own lane. Match the lateral speed of the
  // outgoing cubic and end the return with zero lateral speed.
  if(!v.space&&change.elapsed<2.05)change.abort??=change.elapsed
  change.elapsed+=dt
  const direction=change.from?-1:1
  if(change.abort){
    const u=(change.abort-1.2)/4.1,duration=.84+4.35*u
    const r=clamp((change.elapsed-change.abort)/duration)
    const drift=smooth(u)*(1-smooth(r))+6*u*(1-u)*duration/4.1*r*(1-r)**2
    v.lane=change.from+direction*drift
    if(r>=1){v.manoeuvre=null;v.cooldown=t+3}
    return
  }
  v.signal=direction
  v.lane=change.from+v.signal*smooth((change.elapsed-1.2)/4.1)
  if(change.elapsed>=5.3){
    v.cooldown=t+7
    v.manoeuvre=null
  }
}

// Keep the leaf, the layover and the departure indicator on one clock.
// Wait on the last clear angle when a person approaches during the swing.
function freeDoor(v,angle,city,others){
  const leaf=v.leaf??={kind:'traffic',name:'出租车右后门',w:.134,l:1,h:1.39,v:0}
  placeRearDoor(leaf,v,1,angle)
  if(others.some(o=>overlaps(leaf,o,.15))||city.some(o=>o!==v&&overlaps(leaf,o,.14))){
    placeRearDoor(leaf,v,1,v.rearDoor||0)
    return false
  }
  return true
}
function dwell(v,dt,city,others){
  const d=wrap(v.stopAt-v.s,v.route.length)
  const coach=v.type==='bus'
  if(v.hold>=0){
    const pause=coach?8.65:v.pickupAt?4.78:6.24
    const next=v.hold+dt
    const open=smooth((next-.34)/.72)*smooth((pause-next-1.38)/.76)
    if(!v.taxi||open<.001||freeDoor(v,open,city,others)){
      v.hold=next
      if(coach)v.door=open
      else if(v.taxi)v.rearDoor=open
    }
    v.signal=v.hold>pause-1.33?-1:1
    if(v.hold<pause){
      v.clear=0;v.aim=0
    }else{v.hold=-1;v.leftStop=true}
  }else if(v.leftStop){
    if(d<v.route.length-14&&d>60)v.leftStop=false
    else v.signal=-1
  }else if(d<74){
    if(d<29)v.signal=1
    constrain(v,d,0,0,.21)
    if(d<.025&&!v.v){v.hold=0;v.aim=0;v.clear=0}
  }
}
function workSpeed(v,zone){
  const forward=v.leg.dir>0
  const ahead=(forward?zone.start-v.local:v.local-zone.end)-zone.taper
  if(ahead<zone.start-zone.end-2*zone.taper-v.l/2||ahead>75)return Infinity
  const target=(forward?4.85:6.42)*v.speedFactor*(1-.18*v.caution)
  return Math.sqrt(target*target+4*Math.max(0,ahead-v.l/2-3))
}
function approachZebra(v,zebra){
  const d=(zebra.s-v.local)*v.leg.dir-v.l*.5
  if(d<0||d>60){v.yieldTo=null;return}
  // An approaching driver lifts off before the stripes. Once someone
  // intends to cross, stop at the painted line, not at the person's feet.
  v.aim=Math.min(v.aim,Math.sqrt((5.5-v.caution)**2+3*Math.max(0,d-8)))
  const person=zebra.person
  if(!person?.visible||!person.yielding){v.yieldTo=null;return}
  const gap=d-stopLine
  // A late request never traps the tail of a passing car on the stripes.
  // The pedestrian remains on the pavement while this car clears.
  if(v.yieldTo!==person){
    if(!person.crossing&&gap<v.v*v.v/(9-v.caution)+.23*v.v)return
    // Only choose once. Re-evaluating the decision as the bumper gets
    // closer could make a braking driver accelerate again before the line.
    v.yieldTo=person
  }
  if(gap>0)constrain(v,gap,0,.53,.66)
}
function prepare(v,dt,rain,city,others){
  const leg=v.leg,free=v.route.freeway
  v.clear=Infinity;v.space=true;v.pass=false;v.signal=0
  v.meeting=false
  // Do not use the player's windscreen sensor. Traffic out in the rain
  // stays cautious even while the player is parked in the garage.
  const target=rain&&free?rain*(1-roadCover(v.road.id,v.local)):rain
  v.caution+=clamp(target-v.caution,-.43*dt,.53*dt)
  v.aim=v.desired=Math.min(v.cruise??Infinity,leg.speed*v.speedFactor)*(1-v.rainSlow*v.caution)
  if(!free){
    v.signal=laneChange(v)
    if(v.road.works)v.aim=Math.min(v.aim,workSpeed(v,v.road.works))
    if(v.road.zebra)approachZebra(v,v.road.zebra)
    const approach=leg.end-v.s,distance=v.s-leg.start
    const corner=(v.type==='bus'?3.31:v.type==='cycle'?2.84:4.61)*(1-.12*v.caution)
    if(Math.abs(leg.turn)>.32){
      if(approach<54)v.aim=Math.min(v.aim,Math.sqrt(corner*corner+5.4*Math.max(0,approach-13)))
      if(approach<34)v.signal=Math.sign(leg.turn)
    }else if(approach<70){
      v.aim=Math.min(v.aim,Math.sqrt(leg.next.speed**2+5.4*Math.max(0,approach-9)))
    }
    if(Math.abs(leg.prev.turn)>.32&&distance<13){
      v.aim=Math.min(corner,v.aim);v.signal=Math.sign(leg.prev.turn)
    }
    // Half of even the longest 12 m coach plus the 95 m stop horizon
    // fits the circuit's 102 m look-ahead. Fall back for oversized rigs.
    for(const stop of v.l<=12&&leg.stops||v.route.stops){
      const d=wrap(stop.s-v.s-v.l*.5,v.route.length)
      if(d>95)continue
      const lamp=v.route.cycleRoute&&stop.light.bike?stop.light.bikeLamp:stop.light.lamp
      if(lamp===2||lamp===1&&d<v.v*v.v/7+.25*v.v)continue
      constrain(v,d,0,.77,.38)
    }
    if(v.stopAt!=null)dwell(v,dt,city,others)
  }
  v.range2=free?185**2:80**2
  if(!v.near)v.near=[]
  else if(v.near.length)v.near.length=0
}
function hold(v,oldLane,prior,progress){
  v.lane=oldLane
  if(prior){prior.elapsed=progress;v.manoeuvre=prior}
  v.v=0;v.brake=true;syncBody(v)
}
function integrate(v,t,dt,pose){
  const oldLane=v.lane,prior=v.manoeuvre,progress=prior?.elapsed
  if(!v.v){
    if(v.aim<.025)v.delay=v.response+.17*v.caution
    else if(v.delay>0){
      v.delay=Math.max(0,v.delay-dt)
      if(v.delay)return hold(v,oldLane,prior,progress)
    }
  }
  if(v.route.freeway)passing(v,t,dt)
  const acc=v.type==='bus'||v.type==='truck'?1.18:v.type==='cycle'?1.04:2.16
  // A speed controller alone lags the falling target at a stop line.
  // Once normal braking is needed, follow the constant-deceleration
  // solution to the remaining distance, including the last rolling step.
  let a=clamp((v.aim-v.v)*2.41,-7.3,acc)
  if(v.clear>0&&v.clear<Infinity){
    const required=v.v*v.v/(2*v.clear)
    if(required>=normalBraking(v))a=Math.max(-7.3,Math.min(a,-required))
  }
  const speed=Math.min(v.clear/dt,Math.max(0,v.v+dt*a))
  const rolling=speed<.025&&v.v<=normalBraking(v)*dt&&v.aim<.025?0:speed
  const ds=Math.min(v.clear,(v.v+rolling)*.5*dt)
  if(ds<.00001)return hold(v,oldLane,prior,progress)
  const s=wrap(v.s+ds/v.scale,v.route.length)
  // Move towards the verge only as the tyres roll. Keep a margin for
  // mirrors and roll back the lateral step if the proposed pose is blocked.
  const previous=v.verge||0
  if(previous||v.meeting)v.verge=previous+clamp((v.meeting?.24:0)-previous,-ds*.034,ds*.041)
  const q=sample(v,s,pose)
  const distance=Math.hypot(q.x-v.x,q.z-v.z)
  // sample already follows the surveyed tangent and stationary lane
  // tapers. Only live steering corrections add a lateral displacement.
  if(v.route.freeway&&v.lane!==oldLane)q.yaw+=Math.atan2(3.75*(v.lane-oldLane),ds)
  let vergeYaw=v.vergeYaw||0
  if(previous||v.verge||vergeYaw){
    const target=Math.atan2((v.verge||0)-previous,ds)
    vergeYaw+=clamp(target-vergeYaw,-.19*dt,.19*dt)
    q.yaw+=vergeYaw
  }
  const body=v.body
  body.x=q.x;body.z=q.z;body.y=q.y;body.yaw=q.yaw
  for(const o of v.near){
    const margin=o.external?playerMargin(v,o):.07
    if(overlaps(body,o,margin)&&(!overlaps(v,o,margin)||overlaps(body,o,-.001))){
      // Never step through a stopped driver. In a queue the lead body may
      // depart first, even if a car behind has stopped inside the margin.
      v.verge=previous
      return hold(v,oldLane,prior,progress)
    }
  }
  v.vergeYaw=vergeYaw
  const angleStep=angle(q.yaw-v.yaw)
  v.travel+=distance;v.turnTravel+=angleStep
  v.steerCurve+=clamp(dt*9)*(clamp(angleStep/Math.max(distance,.03),-.27,.27)-v.steerCurve)
  v.brake=a<-.58||rolling<.16
  v.s=s;v.v=rolling
  v.x=q.x;v.y=q.y;v.z=q.z;v.yaw=q.yaw;v.scale=q.scale;v.offset=q.offset
  v.gradeAngle=q.gradeAngle;v.bankAngle=q.bankAngle||0
  updateLeg(v);syncBody(v)
}

function external(v,o){
  if(Math.abs(o.x-v.x)>190||Math.abs(o.z-v.z)>190)return
  follow(v,o)
}
// Index candidates in their original order. Each bin holds its own
// neighbourhood so crossing a cell boundary never changes who yields.
// The exact distances, braking and contact tests remain in follow/external.
const bins=new WeakMap(),empty=[]
function nearby(list,span,margin=0){
  let grid=bins.get(list)
  if(!grid||grid.span!==span){
    const cells=new Map(),pool=[]
    const key=o=>Math.floor(o.x/span)*65536+Math.floor(o.z/span)
    grid={span,cells,pool,key,at:o=>cells.get(key(o))||empty,anchors:[]}
    bins.set(list,grid)
  }
  const {cells,pool,key,anchors}=grid
  // Look up the querying car at its live position. A candidate that was
  // within 14 m of its indexed position must still be in the 96 m
  // neighbourhood for every interaction within 80 m. Its live reference
  // is used for all actual tests. Rebuild on any insertion or reordering.
  if(margin&&anchors.length===list.length){
    let i=0
    for(;i<list.length;i++){
      const a=anchors[i],v=list[i]
      if(a.o!==v||!(Math.abs(a.x-v.x)<=margin&&Math.abs(a.z-v.z)<=margin))break
    }
    if(i===list.length)return grid
  }
  cells.clear()
  for(let i=0;i<list.length;i++){
    const o=list[i]
    if(margin){
      const a=anchors[i]??={}
      a.o=o;a.x=o.x;a.z=o.z
    }
    const id=key(o)
    if(!Number.isFinite(id))continue
    for(let j=id-65536;j<=id+65536;j+=65536)for(let k=j-1;k<=j+1;k++){
      let row=cells.get(k)
      if(!row){
        row=pool[cells.size]??=[]
        row.length=0
        cells.set(k,row)
      }
      row.push(o)
    }
  }
  if(margin)anchors.length=list.length
  return grid
}
const byStation=(a,b)=>a.s-b.s
// Work by station on the long divided roads. The short routes share city
// junctions, so their broad phase works in world metres instead.
export function flowStep(city,highways,others,t,dt,weather){
  const rain=weather==='storm'?1.6:weather==='rain'?1:weather==='wet'?.48:0
  const streets=city.length>32?nearby(city,96,14):null
  const around=others.length>24?nearby(others,192):null
  // People, the player and the service vehicles are usually concentrated
  // near the observer. Reject distant rows before scanning those actors.
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  for(const o of others){
    if(o.x<left)left=o.x
    if(o.x>right)right=o.x
    if(o.z<top)top=o.z
    if(o.z>bottom)bottom=o.z
  }
  for(const v of city){
    prepare(v,dt,rain,city,others)
    for(const o of streets?streets.at(v):city)if(Math.abs(v.x-o.x)<82)follow(v,o)
    if(v.x>=left-82&&v.x<=right+82&&v.z>=top-82&&v.z<=bottom+82)
      for(const o of around?around.at(v):others)external(v,o)
  }
  for(const row of highways){
    // Most frames preserve the station order. Use the stable sort only
    // after an overtake, a wrap through zero or a roster change.
    for(let i=1;i<row.length;i++)if(row[i-1].s>row[i].s){row.sort(byStation);break}
    for(let i=0;i<row.length;i++){
      const v=row[i]
      prepare(v,dt,rain,city,others)
      for(let sign=-1;sign<=1;sign+=2){
        for(let j=1;j<row.length;j++){
          const o=row[(i+sign*j+row.length)%row.length]
          if(wrap((o.s-v.s)*sign,v.route.length)>190)break
          follow(v,o)
        }
      }
      if(v.x>=left-192&&v.x<=right+192&&v.z>=top-192&&v.z<=bottom+192)
        for(const o of around?around.at(v):others)external(v,o)
    }
  }
  // integrate copies scalar coordinates into the vehicle and contact
  // body before returning. Neither of them retains this scratch pose.
  const pose={}
  for(const v of city)integrate(v,t,dt,pose)
  for(const row of highways)for(const v of row)integrate(v,t,dt,pose)
}
