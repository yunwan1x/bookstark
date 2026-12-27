import {pedestrianGap} from './foot-traffic.js'
import {taxiId,updateTaxi} from './street-traffic.js'
import {avenue,clamp,lanes,outbound,rise} from './route.js'

// The queue upstream of Changqing Avenue originates at the yellow box.
// Follow each vehicle through the next junction instead of creating a
// different set at every marker. Longitudinal units are metres and seconds.
// During the early through phase only the first left-turning car can
// stage beyond the zebra. The rest stay behind the original stop bar.
export const stagingTime=6.2
export const stagingLine=1837.65
export const protectedLeft=q=>q.leftOnly?stagingTime+13.3:0
export const gridGreen=21.4
export const gridRelease=q=>q.slot?33.8:29.8
export const centreGreen=q=>q.slot?42.7:39.5
export const stationGreen=q=>q.slot?19.8:16.8
// Reserve the side-road crossing for the tail of the turning buses.
export const walkDelay=(key,side)=>key==='centre'?(side<0?22:14):key==='queue'&&side>0?8:0
export const centreLine=1826
export const cornerLine=6014
export const age=(q,k)=>q.starts[k]===undefined?0:q.t-q.starts[k]
export const lightTime=(q,key)=>key==='centre'?centreGreen(q):key==='home'?stationGreen(q):gridGreen
// A driver can wait through more than one green. Finish the first platoon
// before repeating, and only change to amber if the driver can still stop.
// A new phase map keeps earlier replay snapshots independent.
export const clearance=7.6
// Keep a full through phase after the protected left. At a five-lane
// crossing, cutting that phase short leaves the opposing queue inside
// the intersection as cross traffic starts its next green.
export const throughTime=(q,key)=>42+(key==='centre'?protectedLeft(q):0)
const approaches=[['queue',1330],['centre',centreLine],['home',cornerLine]]
export const phaseTime=(q,key)=>q.rounds[key]?q.t-q.rounds[key].at:age(q,key)
export const opens=(q,key)=>phaseTime(q,key)>=lightTime(q,key)
export function cycleSignals(q){
  for(const [key,stop] of approaches){
    if(q.s>stop+.01)continue
    // Keep cycling for an approaching driver, including a slow crawl. Only
    // extend the green once stopping safely would be difficult.
    if(q.v>.5&&stop-q.s<3+1.4*q.v+q.v*q.v/4.4)continue
    // A driver may pull up early, while the opposing stream is already
    // queuing. Do not let that queue grow until the car moves again.
    if(q.v<=.5&&q.starts[key]===undefined&&age(q,key+'Gate')>14)q.starts[key]=q.t
    if(phaseTime(q,key)<lightTime(q,key)+throughTime(q,key))continue
    const last=q.rounds[key]
    q.rounds={...q.rounds,[key]:{at:q.t+clearance,n:(last?.n||0)+1,previous:last?.at}}
  }
}
export const turns=(q,c)=>c.branch==='right'||(c.branch==='left'&&q.leftOnly)

// The nearest leading vehicle may be an actor changing lanes. The controller
// must check the actual bumper separation, not a single nominal lane ID.
export function platoon(){
  const cars=[]
  for(const [lane,n] of [[0,5],[1,7]]){
    for(let j=n-1;j>=0;j--){
      const branch=!lane?'left':j>=4?'right':'through'
      const order=!lane?4-j:j>=4?6-j:3-j
      const transit=lane===1&&j===4,freight=lane===1&&j===2
      const extra=lane?3.52*clamp(j-1,0,2)+3.21*clamp(j-3,0,2):0
      const reserve=lane?3.52*clamp(3-j,0,2):0
      const s=1368.42+j*7.15+lane*.96+extra
      cars.push({id:240+cars.length,lane,branch,order,j,s,transit,freight,offset:3.6*lane,
        stop:centreLine-order*7.32-reserve-(transit?3.21:0),signal:0,v:0,brake:true,turn:0})
    }
  }
  // The local lanes have their own queues. Keep them in the same car
  // following model, including following the player after a lane change.
  for(let lane=2;lane<=3;lane++){
    for(let order=0;order<(lane===2?6:5);order++){
      const stop=centreLine-order*7.58
      cars.push({id:500+(lane-2)*10+order,lane,branch:'local',order,j:0,
        s:stop,offset:3.6*lane,stop,signal:0,v:0,brake:true})
    }
  }
  return cars
}

// Preserve identities from the signal to the exit. Once the taper is
// clear the passing hatchback joins the through queue. The driver in the
// mirror can accelerate independently on the inside lane. Subsequent
// arrivals enter well behind the visible stretch of road.
export function joinFlow(q){
  if(q.s>=1735&&!q.merged){
    q.merged=true
    q.platoon.splice(q.platoon.findIndex(c=>c.branch==='local'),0,{id:11,lane:1,branch:'through',order:4,j:0,
      s:q.s+q.sideOffset,v:q.passSpeed,offset:3.6,stop:centreLine-4*7.32-7.04,signal:0,brake:q.passSpeed<.1})
  }
  if(q.s>=1889&&!q.expressArrivals){
    q.expressArrivals=true
    const at=q.platoon.findIndex(c=>c.lane)
    const head=Math.min(q.tail-46,q.s-138)
    const incoming=[91,93,94,95,96].map((id,i)=>({
      id,lane:0,branch:'main',order:i,j:0,s:i?head-52*(i-1):q.tail,
      v:i?13.7:q.tailV,offset:0,stop:0,signal:0,brake:false
    }))
    q.platoon.splice(at,0,...incoming)
    q.tail=q.s-142;q.tailX=3.6;q.tailV=12.66
  }
}
function pace(c,q){
  // Keep moving with the through lanes. The exit stream eases off before
  // the gore. The left stream stays on the elevated main line.
  if(turns(q,c)){
    if(c.s<1764)return 13.25
    const turn=c.transit?6.4:c.lane?6.05:7.6
    return c.s<1856?turn:10.1
  }
  if(c.s<1858)return c.lane?11.28:12.13
  if(!c.lane){
    if(c.branch==='main')return c.s<2340?14.19:c.s<2490?16.83:22.18
    return c.s<2340?12.93:c.s<2510?15.32:21.58
  }
  if(c.s<2340)return 12.71
  if(c.s<2510)return 15.35
  // The elevated road exits into a tight turn onto Shuangqiao Road.
  if(c.s>4450)return c.s<4476?Math.min(8.45,Math.sqrt(5.66**2+3.5*(4476-c.s))):c.s<4496?5.66:9.3
  return c.s<2770?19.58:c.s<3550?20.89:c.s<3790?18.44:
    c.s<4000?14.71:c.s<4310?11.82:8.45
}
function follow(c,ahead,hold,pace,dt,clear=Infinity){
  const prior=c.v
  const extra=(c.transit||ahead?.transit?3.21:0)+(c.freight||ahead?.freight?3.52:0)
  let target=hold?0:Math.min(pace,Math.sqrt(4.4*clear))
  if(ahead){
    const gap=Math.max(0,ahead.s-c.s-6.89-extra)
    // Solve v = lead + .78 * (gap - 1.27 * v) at this step. Substituting
    // the previous speed feeds almost the entire error back with opposite
    // sign on each frame, magnifying small changes down the queue.
    target=Math.min(target,Math.sqrt(ahead.v*ahead.v+4.4*gap),
      (ahead.v+.78*gap)/(1+.78*1.27))
  }
  c.v=clamp(target,Math.max(0,prior-dt*3.3),prior+dt*(2.33-c.order*.045))
  if(clear!==Infinity)c.v=Math.min(c.v,clear/dt)
  if(ahead)c.v=Math.min(c.v,Math.max(0,(ahead.s-c.s-6.32-extra)/dt))
  c.s+=dt*c.v
  // Lower the release threshold as pedal pressure eases. A short brake
  // application in crawling traffic should also last more than one frame.
  const pressing=c.v<prior-dt*(c.brake ? .14 : .53)
  c.brakeHold=pressing ? .18 : Math.max(0,(c.brakeHold??0)-dt)
  c.brake=c.v<.065||c.brakeHold>0
}
export function updatePlatoon(q,dt,person){
  if(q.s<1080||q.s>4620)return
  const elapsed=age(q,'queue')-gridRelease(q)
  const departure=phaseTime(q,'centre')-centreGreen(q)
  const repeat=!!q.rounds.centre
  let last=null
  for(const c of q.platoon){
    if(c.s>4576||c.branch==='local'&&c.s>avenue.out+avenue.covered-4||turns(q,c)&&c.s>1934)continue
    const left=q.leftOnly&&c.branch==='left'
    const staging=left&&departure>=0&&departure<stagingTime
    // If a pedestrian held the queue through green, its original slots
    // are no longer valid. Keep cars beyond the line moving and let the
    // remaining queue form behind the current leader at the stop bar.
    const stop=repeat?centreLine:staging?(c.order?c.stop+7.32:stagingLine):c.stop
    const red=(!repeat||c.s<=centreLine)&&
      (staging||departure<0||(!left&&departure<c.order*1.01+(c.branch==='local'?c.lane*.21:0)))
    const wait=elapsed+1.15+c.j*1.14+c.lane*.42<0
    const samePath=last&&last.lane===c.lane&&
      (last.branch===c.branch||last.s<1710||c.branch==='main'&&!q.leftOnly)
    let predecessor=samePath?last:null
    if(!turns(q,c)&&c.s<q.s&&(!predecessor||predecessor.s>q.s)&&
      (c.lane||q.s<3930)&&(Math.abs(c.offset-q.off)<2.3||q.to===c.lane||c.lane&&q.s>=3490)){
      predecessor=q
    }
    const target=red?Math.min(pace(c,q),Math.sqrt(Math.max(0,stop-c.s)*4.18)):pace(c,q)
    let gap=Infinity
    if(person){
      const [s,x,yaw]=bend(c,q)
      gap=pedestrianGap(person,s,x,yaw,c.transit||c.freight)
    }
    follow(c,predecessor,wait,target,dt,gap)
    if(red&&c.s>=stop){c.s=stop;c.v=0;c.brake=true}
    c.signal=0
    if(c.branch==='right'){
      c.offset=rightLane(c.s)
      c.signal=c.s>1400&&c.s<1635||c.s>1770&&c.s<(c.transit?1850:1849)?1:0
    }else{
      c.offset=c.lane*3.6*lanes(c.s)
      if(c.branch==='left'&&q.leftOnly&&c.s>=1715&&c.s<1855)c.signal=-1
      else if(c.lane&&(c.s>3820&&c.s<4050||c.s>4430&&c.s<4495))c.signal=1
    }
    last=c
  }
}
const rightLane=s=>3.6*(1+Math.min(3,outbound(Math.min(s-17,1630))))
const exitStart=c=>c.freight?4475.6:4478
// Average the curvature command across the ends of a quarter-circle.
// A parked or replayed vehicle uses exactly the same rack position.
export const cornerCurve=(d,r)=>rise(-2,2,d)*rise(-2,2,r*Math.PI/2-d)/r
export function laneCurve(line,s){
  const before=line(s-2),after=line(s+2),slope=(after-before)*.25
  return (after+before-2*line(s))*.25/(1+slope*slope)**1.5
}
export function bend(c,q){
  // Arc length parametrisation prevents a speed-up halfway through the
  // corner. Outbound trajectories stay on the right half of each street.
  const off=exitStart(c)
  if(c.s>=off-2&&c.lane){
    const d=c.s-off,r=4487.76-off,a=clamp(d/r,0,Math.PI*.5)
    if(d<0)return [c.s,c.offset,0,cornerCurve(d,r)]
    return [off+r*Math.sin(a),r*(1-Math.cos(a))+Math.max(0,d-r*Math.PI*.5),a,cornerCurve(d,r)]
  }
  const sign=c.branch==='left'?-1:1
  const r=sign<0?15.8:c.transit?13.17:10.8,travel=c.s-(sign<0?1830:c.transit?1829.03:1831.4)
  if(!turns(q,c)||travel<0){
    const sweep=c.branch==='right'&&c.s>1405&&c.s<1635
    return [c.s,c.offset,sweep?Math.atan(.5*(rightLane(c.s+1)-rightLane(c.s-1))):0,
      sweep?laneCurve(rightLane,c.s):turns(q,c)?sign*cornerCurve(travel,r):0]
  }
  const a=clamp(travel/r,0,Math.PI/2)
  return [c.s-travel+r*Math.sin(a),c.offset+sign*(r*(1-Math.cos(a))+Math.max(0,travel-r*Math.PI/2)),sign*a,sign*cornerCurve(travel,r)]
}
export function aheadOfEgo(q){
  if(q.s<1170||q.s>4500)return
  const lane=q.off,x=q.to*3.6*lanes(q.s)
  let lead
  const test=(s,offset,v,oversize=false)=>{
    if(s<q.s-.5||s-q.s>110||lead&&s>=lead.s||Math.min(Math.abs(offset-lane),Math.abs(offset-x))>2.15)return
    lead={s,v,oversize}
  }
  for(const c of q.platoon){
    if(c.branch==='local'&&c.s>avenue.out+avenue.covered-4)continue
    // The long wheelbase starts the exit earlier. Project the lead
    // speed onto our road until the turning body is clear of our path.
    const turning=turns(q,c)&&c.s>=1829.03
    if(turning&&c.s>=1847)continue
    if(turning||c.lane&&c.s>=exitStart(c)){
      const [s,x,angle]=bend(c,q)
      test(s,x,c.v*Math.cos(angle),c.freight||c.transit)
    }else if(c.lane||c.s<3930)test(c.s,c.offset,c.v,c.freight||c.transit)
  }
  if(!q.merged&&q.sideOffset>0&&q.s>1398)test(q.s+q.sideOffset,3.6,q.passSpeed)
  return lead
}
export function passingLimit(q){
  // The passing car catches the right-lane queue and brakes with it.
  return q.platoon.findLast(c=>c.lane===1).s-8
}

// The final neighbourhood junction operates independently of the city centre.
export function homeQueue(){
  return Array.from({length:4},(_,order)=>({id:order===3?taxiId-1:290+order,order,s:cornerLine-order*7.52,v:0,brake:true}))
}
export function updateHome(q,dt,person){
  if(q.s<5660)return
  const since=phaseTime(q,'home')-stationGreen(q)
  for(let i=0;i<q.homeCars.length;i++){
    const c=q.homeCars[i]
    if(c.id===taxiId-1&&c.s>=6172){updateTaxi(q,c,dt,person);continue}
    const waiting=c.s<=cornerLine&&since<.94*i
    const clear=Math.min(pedestrianGap(person,c.s),waiting?cornerLine-c.s:Infinity)
    follow(c,q.homeCars[i-1],waiting,10.9+.25*(3-i),dt,clear)
  }
}
