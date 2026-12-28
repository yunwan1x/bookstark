import {boardingOffset} from './boarding.js'
import {narrowedOffset} from './street-events.js'
// Metres in the same world as the player. Going around the circuit never
// replaces the car, its wheel travel or the driver's selected destination.
export const clamp=(u,l=0,h=1)=>Math.max(l,Math.min(h,u))
export const smooth=u=>{u=clamp(u);return u*u*(3-2*u)}
export const wrap=(u,length)=>u-Math.floor(u/length)*length
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const cycleway=r=>r.id==='school'||r.id==='avenue'
export const curb=r=>r.width*.5+(cycleway(r)?1.8:0)
export const busStation=512,schoolGate=225,villageGate=24
export const outside=['village','school','avenue','south','bridge','river','home']
export const inside=['village','shops','hutong','old','river','home']
export const motorway=['G3','G3park','G40','G40bay','G40north','G40south','G3south']

export const throughSignals=[['schoolSide','campus',12],['mallNorth','mall',29],
    ['upperBank','quay',39],['freightNorth','outer',5],['freightSouth','outer',21]]

// A protected pedestrian interval follows the last vehicle clearance.
// The actual stop lines and the signal faces use this same clock.
export function crossingPlan(net){
  const lights=[]
  function add(id,station,dirs,key,phase,side=false,walk=true){
    const road=net.get(id)
    if(!road)return
    const s=station>=0?station:road.length+station,width=curb(road)
    const junction=!!net.nodes.get(key)?.through,minor=junction||key==='jade'||key==='stop'||key==='hubEast'
    const bike=id==='school'&&key==='jade'||id==='avenue'&&key==='split'
    const dedicated=key==='jade'||key==='split'
    const greenEnd=minor?31:29,sideStart=greenEnd+5
    const bikeStart=sideStart+(minor?18:0)
    const walkStart=bikeStart+(dedicated?22:0)
    const duration=walkStart+(walk?(junction||key==='jade'||key==='school'?21:14):0)
    const a={road,s,width,key,side,walk,phase,greenEnd,sideStart,bike,bikeStart,walkStart,duration,
      stopBars:dirs.map(dir=>({s:s-dir*3.25,dir})),frame:road.pose(s)}
    lights.push(a)
  }
  add('village',villageGate,[1,-1],'gate',8)
  add('school',schoolGate,[1,-1],'school',34)
  for(const [key,phase,main,back,side] of [
    ['jade',19,'village','school','shops'],['stop',42,'bridge','river','old']
  ]){
    add(main,-16,[1],key,phase)
    add(back,16,[-1],key,phase)
    add(side,key==='jade'?16:-16,[key==='jade'?-1:1],key,phase,true)
  }
  add('avenue',-16,[1],'split',9,false,false)
  add('south',16,[-1],'split',9,false,false)
  add('south',-16,[1],'hubEast',26,false,false)
  add('bridge',16,[-1],'hubEast',26,false,false)
  for(const road of net.roads){
    if(outside.includes(road.id))continue
    if(road.from==='hubEast'&&!road.oneWay)add(road.id,16,[-1],'hubEast',26,true,false)
    if(road.to==='hubEast')add(road.id,-16,[1],'hubEast',26,true,false)
    if(road.to==='split')add(road.id,-16,[1],'split',9,true,false)
    if(road.from==='split'&&!road.oneWay)add(road.id,16,[-1],'split',9,true,false)
  }
  for(const [key,branch,phase] of throughSignals){
    const node=net.nodes.get(key)
    if(!node?.through)continue
    const {road,s}=node.through
    add(road.id,s-16,[1],key,phase)
    add(road.id,s+16,[-1],key,phase)
    const from=net.get(branch).from===key
    add(branch,from?16:-16,[from?-1:1],key,phase,true)
  }
  return lights
}
// The renderer also needs the surveyed stop lines before traffic starts.
// Only the live simulation registers posts in the collision grid.
export function buildCrossings(net){
  const lights=crossingPlan(net)
  for(const {road,s,width,stopBars,walk} of lights){
    const pole=(station,offset,r)=>{
      const p=road.pose(station,offset)
      net.solid({...p,w:r,l:r,h:3.3,kind:'signal',name:'信号灯杆'})
    }
    for(const {dir} of stopBars)pole(s+dir*2.7,dir*(width+.61),.24)
    if(walk)for(const dir of [-1,1])pole(s-dir*2.13,dir*(width+.48),.13)
  }
  return lights
}
export function lightTime(light,time){
  const t=time+light.phase,local=wrap(t,light.duration)
  const go=light.side?light.sideStart:0,end=light.side?light.bikeStart-5:light.greenEnd
  light.turn=Math.floor(t/light.duration)
  light.lamp=local>=go&&local<end?2:local>=end&&local<end+3?1:0
  light.left=light.lamp===2?end-local:light.lamp===1?end+3-local:
    local<go?go-local:light.duration-local+go
  // Riders reverse direction on this arm without entering the expressway.
  // End their green early enough for the last U-turn to clear the crossing.
  const bike=local-light.bikeStart
  light.bikeLamp=light.bike&&bike>=0&&bike<8?2:light.bike&&bike>=8&&bike<10?1:0
  light.elapsed=local-light.walkStart
  light.ped=light.walk&&light.elapsed>=0&&local<light.duration-1.5?
    local>light.duration-4.5&&local%1>=.56?2:1:0
}

export function circuit(net,ids,reverse,lights){
  let length=0
  const legs=[],stops=[]
  for(const ref of reverse?[...ids].reverse():ids){
    // A local circuit can enter or exit a host street between its ends.
    const [id,from,to]=Array.isArray(ref)?ref:[ref.replace(/^-/,'')]
    const station=key=>key===road.from?0:key===road.to?road.length:net.nodes.get(key).through.s
    const road=net.get(id)
    if(!road)return null
    const a=from?station(from):ref[0]==='-'?road.length:0
    const b=to?station(to):ref[0]==='-'?0:road.length
    const dir=Math.sign(b-a)*(reverse?-1:1),origin=reverse?b:a
    if(!dir||dir<0&&road.oneWay)return null
    const span=Math.abs(b-a),start=length,end=length+span
    const local=s=>start+(s-origin)*dir
    const leg={road,start,end,dir,origin,span,local}
    legs.push(leg)
    for(const light of lights)if(light.road===road){
      for(const bar of light.stopBars)if(dir===bar.dir&&local(bar.s)>=start&&local(bar.s)<end)stops.push({light,s:local(bar.s)})
    }
    length=end
  }
  const freeway=ids===motorway
  for(let i=0;i<legs.length;i++){
    const a=legs[i],b=legs[(i+1)%legs.length]
    a.index=i
    // Include stops immediately after the junction and through station
    // zero. Keep live lamp references and the original constraint order.
    a.stops=stops.filter(stop=>wrap(stop.s-a.start,length)<a.span+102)
    a.next=b;b.prev=a
    const pa=a.road.pose(a.origin+a.dir*a.span),pb=b.road.pose(b.origin)
    if(Math.hypot(pa.x-pb.x,pa.z-pb.z)>1)return null
    a.turn=angle(pb.yaw-pa.yaw+(a.dir===b.dir?0:Math.PI))
    const wide=a.road.lanes>1||b.road.lanes>1
    const tight=!wide&&(a.road.district||b.road.district)
    // Parallel turning lanes need room for the overhang of an 11 m bus.
    // Keep the cycle track on its own tighter radius inside the kerb.
    a.parallelTurn=wide&&a.road.lanes===b.road.lanes&&a.turn>.5&&ids[0]!=='school'
    // Both cycle tracks and the outside pair of car lanes follow the
    // concentric quarter circles of the marked Mingzhu bend.
    const circle=a.road.id==='avenue'&&b.road.id==='school'&&a.dir<0||
      ids[0]==='school'&&a.road.id==='school'&&b.road.id==='avenue'
    const size=circle?(net.nodes.get('ave')?.half||11):a.parallelTurn?15:tight?9:13
    a.blend=freeway?0:Math.min(size,a.span*.32,b.span*.32)
    // Tune the tangent handles once per approach. A longer handle
    // keeps the inside rear wheel clear of a rounded kerb.
    a.handle=(a.turn<-.5?1.31:1)*4/3/(1+Math.cos(a.turn/2))
    if(circle)a.handle=4/3*Math.tan(Math.PI/8)
    else if(wide&&a.turn>.5)a.handle=.62
    const pair=a.road.id+'>'+b.road.id
    if(pair==='home>village'||pair==='old>river'||pair==='bridge>old')a.handle=.85
    if(pair==='quay>south')a.handle=.68
    if(pair==='south>bridge')a.busHandle=.693
    if(!freeway&&wide&&a.road.lanes!==b.road.lanes){
      const lane=a.turn>.5?1:0
      if(a.road.lanes>1)a.exitLane=lane
      else b.entryLane=lane
    }
    // A branch in the middle of a street can either cross opposing
    // lanes on the way out or merge with a through lane on entry.
    const branch=a.origin+a.dir*a.span
    if(a.turn<-.5&&branch>12&&branch<a.road.length-12){
      a.conflict={road:a.road,s:branch,dir:-a.dir,merge:false}
    }else if(a.turn>.5&&branch>12&&branch<a.road.length-12){
      // A right turn off a through road crosses the outside lane and
      // (where present) the protected cycle track in the same direction.
      a.conflict={road:a.road,s:branch,dir:a.dir,right:true}
    }else if(Math.abs(a.turn)>.5&&b.origin>12&&b.origin<b.road.length-12){
      a.conflict={road:b.road,s:b.origin,dir:b.dir,merge:true}
    }
    if(!freeway&&!a.conflict&&a.turn<-.5){
      // At a T junction the oncoming approach can have a different
      // road id. Find the continuation using the surveyed end tangents.
      const node=net.nodes.get(a.dir>0?a.road.to:a.road.from)
      for(const {road,sign} of node?.edges||[]){
        if(road.oneWay||road===b.road||road===a.road)continue
        const s=sign>0?0:road.length
        if(Math.cos(road.pose(s).yaw-pa.yaw)*sign*a.dir>.9){
          a.conflict={road,s,dir:-sign,opposing:true}
          break
        }
      }
    }
    a.speed=Math.max(1,a.road.limit/3.6)
  }
  function legAt(s,hint){
    if(hint&&s>=hint.start&&s<hint.end&&legs[hint.index]===hint)return hint
    for(const leg of legs)if(s<leg.end)return leg
    return legs[0]
  }
  return {length,legs,legAt,freeway,reverse,stops,cycleRoute:ids[0]==='school'}
}

function laneOffset(v,leg,d){
  const {road,dir,span}=leg,s=leg.origin+d*dir,side=road.width/2
  let offset
  if(v.route.freeway)offset=2.4+3.75*v.lane
  else if(v.type==='cycle'){
    offset=side+(cycleway(road)?.90:-.59)
    if(!cycleway(road)){
      const approach=(Math.min(d,span-d)-13)/23
      const corner=Math.min(1.58,side*.48)
      offset=corner+(offset-corner)*smooth(approach)
    }
    // The through cycle track passes behind the raised boarding island.
    if(road.id==='school'&&dir>0)offset+=1.65*smooth((21-Math.abs(s-busStation))/9)
  }else{
    const near=Math.min(d,span-d)
    if(road.lanes>1){
      let lane=v.lane
      if(leg.entryLane!=null&&d<93)lane+=(leg.entryLane-lane)*smooth((93-d)/55)
      if(leg.exitLane!=null&&span-d<93)lane+=(leg.exitLane-lane)*smooth((93-span+d)/55)
      offset=side*(.25+.5*lane)
      const bend=leg.parallelTurn?span-d:leg.prev.parallelTurn?d:Infinity
      if(bend<40)offset-=(.51-.16*lane)*smooth((40-bend)/25)
    }else offset=Math.min(2.12,side*.51)
    if(road.kind==='alley')offset=Math.min(1.48,side*.49)
    if(road.id==='hutong'&&v.verge)offset+=v.verge*smooth((near-9)/12)
    if(dir<0&&road.kind!=='alley'&&road.lanes===1)offset+=.27*smooth((36-near)/19)
    if(v.type==='bus'){
      if(road.id==='school'&&dir>0)offset+=(boardingOffset-side*.75)*smooth((35-Math.abs(s-busStation))/21)
      if(road.lanes===1&&leg.prev.road.lanes===1)offset-=.29*smooth((35-near)/20)
    }else if(v.taxi&&road.id==='river')offset+=.62*smooth((23-Math.abs(s-v.taxiAt))/17)
    else if(v.pickupAt&&road.id==='mall')offset+=1.09*smooth((26-Math.abs(s-v.pickupAt))/24)
  }
  if(road.works&&dir>0)offset=narrowedOffset(road.works,s,offset)
  return offset
}
function onRoad(v,leg,d,out){
  const {road,dir}=leg,offset=laneOffset(v,leg,d)
  const p=road.pose(leg.origin+d*dir,dir*offset,out)
  if(dir<0){
    p.yaw+=Math.PI;p.gradeAngle=-(p.gradeAngle||0);p.bankAngle=-(p.bankAngle||0)
  }
  // The surveyed yaw is continuous between polyline segments. Add only
  // the tangent of the lane's lateral profile, including stops and tapers.
  if(!v.route.freeway){
    const delta=laneOffset(v,leg,d+.2)-laneOffset(v,leg,d-.2)
    if(delta)p.yaw+=Math.atan2(delta,.4)
  }
  p.offset=offset
  return p
}

// The two offset lanes meet at different radii. Join their actual tangents
// to keep the car on the correct side through a turn.
export function sample(v,s,out){
  if(s<0||s>=v.route.length)s=wrap(s,v.route.length)
  const leg=v.route.legAt(s,v.leg)
  if(out)out.bankAngle=0
  if(!leg.blend||s>=leg.start+leg.prev.blend&&s<=leg.end-leg.blend){
    const p=onRoad(v,leg,s-leg.start,out)
    p.scale=1
    return p
  }
  const entering=s<leg.start+leg.prev.blend
  const a=entering?leg.prev:leg,b=a.next,d=a.blend
  const t=.5+(entering?s-leg.start:s-leg.end)/(2*d),r=1-t
  const p=onRoad(v,a,a.span-d,out),q=onRoad(v,b,d)
  const v0x=Math.sin(p.yaw),v0z=-Math.cos(p.yaw)
  const v1x=Math.sin(q.yaw),v1z=-Math.cos(q.yaw)
  const dx=q.x-p.x,dz=q.z-p.z,det=v0x*v1z-v0z*v1x
  let h0=d*.66,h1=d*.66
  if(Math.abs(det)>.34){
    const k=a.parallelTurn?(v.lane?.65:.7):v.type==='bus'&&a.busHandle||a.handle
    const minimum=v.route.cycleRoute?0:d*.28
    h0=clamp((dx*v1z-dz*v1x)/det*k,minimum,d*1.35)
    h1=clamp((dz*v0x-dx*v0z)/det*k,minimum,d*1.35)
  }
  const t0=3*r*r*t,t1=3*t*t*r,u=t*t*(1+2*r)
  const ax=v0x*h0,az=v0z*h0,bx=v1x*h1,bz=v1z*h1
  const ux=3*(r*r*ax+2*t*r*(dx-ax-bx)+t*t*bx)
  const uz=3*(r*r*az+2*t*r*(dz-az-bz)+t*t*bz)
  p.x+=u*dx+t0*ax-t1*bx;p.z+=u*dz+t0*az-t1*bz
  p.gradeAngle=Math.atan2(q.y-p.y,2*d)
  p.y+=t*(q.y-p.y)
  p.yaw=Math.atan2(ux,-uz)
  p.scale=clamp(Math.hypot(ux,uz)/(2*d),.25,2)
  return p
}
