import {boardingFixtures} from './boarding.js'
import {wheelStop} from './wheel-stop.js'
import {indexParking} from './parking-guide.js'
import {planLanes} from './lane-guidance.js'
import {stationLanes,stationAt,laneEdge} from './heavy-stations.js'
import {atJunction} from './districts.js'
import {streetEvents} from './street-events.js'
import {parkRow,refreshBay} from './kerb-parking.js'
import {busStation,schoolGate,villageGate,throughSignals} from './traffic-path.js'

// Locate warnings and enforcement cameras by distance to the actual
// signal in that direction. Unsigned side streets have no signal heads.
export const postedSpeeds=[10,15,20,30,40,50,60]
export function lampType(road,s,dir){
  if(road.kind==='highway'||road.lot||road.oneWay&&dir<0)return null
  if(road.zebra){
    const ahead=(road.zebra.s-s)*dir
    if(ahead>24&&ahead<=64)return {notice:1}
  }
  if(road.id==='school'){
    const children=dir*(schoolGate-s)
    if(children>=60&&children<100)return {notice:0}
    if(children>=20&&children<60)return {camera:true}
    if(dir>0&&busStation-s>=30&&busStation-s<70)return {notice:2}
  }
  if(road.id==='village'&&dir<0&&s-villageGate>=30&&s-villageGate<70)return {notice:1}
  if(road.lanes>1)for(const j of road.crossings||[]){
    if(!throughSignals.some(([key])=>key===j.id))continue
    const approach=(j.s-s)*dir
    if(approach>=36&&approach<76)return {camera:true}
    if(approach>=76&&approach<116)return {notice:3}
  }
  const distance=dir>0?s:road.length-s
  if(distance>=24&&distance<64||road.id==='village'&&dir>0&&s===70){
    const speed=postedSpeeds.indexOf(road.limit)
    if(speed>=0){
      // A nearby guide in front of the mast hides a low roundel from a
      // driver's eye. Give it its own high arm over the approach lane.
      const overhead=road.guides?.some(g=>g.side===dir&&(s-g.s)*dir>=0&&(s-g.s)*dir<12)
      return {speed,overhead}
    }
  }
  return null
}

// Junction aprons continue across the entire gap between the arms. Only the
// closed sides get a kerb. This includes the back of each T-junction.
// A 4.5 m inside fillet at the return to the garage leaves room for
// the inner rear tyre on a right turn off the village street.
export const junctionSize={gate:8.5,jade:11,ave:11,split:11,hubEast:11,stop:8,corner:8,curb:6,endYard:5}
// Place the boards between lamp posts, with a clear approach in the
// direction of travel. Keep the support on the kerb side of the guide strip.
const wayfinding={
  mall:[[132,1,32]],quay:[[49,1,33],[570,1,38]],residence:[[27,1,34]],campus:[[50,1,37]],
  arcade:[[47,1,35]],mews:[[47,1,39]],forecourt:[[147,1,36]],outer:[[455,1,26]],
  depot:[[27,1,27]],
  village:[[447,1,4],[492,1,5],[52,-1,19]],
  school:[[97,1,23],[1065,1,10],[125,-1,9]],
  avenue:[[1133,1,2],[1285,1,3],[84,-1,20]],
  south:[[1287,1,17],[136,-1,22]],
  shops:[[147,1,14],[780,1,24],[84,-1,18]],
  hutong:[[93,-1,6]],yard:[[45,1,15]],
  bridge:[[1090,1,21],[1147,1,8]],river:[[262,1,19]],
  home:[[2290,1,16],[116,-1,7]],old:[[887,1,25]]
}
function guidePosts(net,r){
  return (wayfinding[r.id]||[]).map(([s,side,index])=>{
    const p=r.pose(s,side*(r.edge(s,side)+1.86))
    if(side<0)p.yaw+=Math.PI
    const c=Math.cos(p.yaw),t=Math.sin(p.yaw)
    const support=net.solid({...p,x:p.x-.62*c+.15*t,z:p.z-.62*t-.15*c,
      w:.269,l:.269,h:3.86,name:'指路牌',kind:'fixture'})
    return {s,side,index,p,support}
  })
}
const shoulders={
  school:[[491,533,1,1.65,9]],
  shops:[[156.4,310,1,2.65],[386,430,-1,2.6]],
  river:[[69,153,1,2.7]],
  village:[[517,563,1,2.65]],
  campus:[[79,166,1,2.7],[265,407,-1,2.7]],
  mall:[[224,375,1,2.7]],quay:[[408,547,-1,2.7]],
  homesLot:[[135,281,1,5.6]],parkLot:[[182,355,-1,5.6]],mallLot:[[222,423,1,5.6]],
  home:[[370,455,1,2.65],[1300,1380,-1,2.65]],
  hutong:[[134,157,1,2.2],[395,420,-1,2.25],[806,832,1,2.25]],
  old:[[460,487,-1,2.2],[868,892,1,2.3]]
}
export const gapAt=(r,s,side)=>r.openings.some(o=>o.side===side&&s>=o.start&&s<=o.end)
export const cityRoad=r=>r.kind==='city'||r.kind==='alley'||r.id==='ramp'
export const armEnd=(r,node)=>cityRoad(r)?junctionSize[node]||0:0
export function bridgeAt(r,s){return r.channel!=null&&Math.abs(s-r.channel)<78||r.id==='bridge'&&(Math.abs(s-334)<129||Math.abs(s-788)<129)}
function sideWidth(r,s,side){
  let w=r.width/2+(r.cycle||0)
  for(const [a,b,d,u,taper=4] of r.bays){
    if(side===d&&s>=a&&s<=b)w+=u*Math.min(1,(s-a)/taper,(b-s)/taper)
  }
  const lane=stationAt(r,s,side)
  return lane?laneEdge(lane,s,w):w
}
export function between(a,b,w,h,kind){
  return {x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:(a.y+b.y)/2,w,name:kind==='kerb'?'路缘石':undefined,l:Math.hypot(a.x-b.x,a.z-b.z)+.012,h,
    yaw:Math.atan2(b.x-a.x,a.z-b.z),kind}
}
export function configureStreets(net,seed){
  const bays=[],ends=[]
  stationLanes(net)
  net.junctions={...junctionSize}
  for(const p of net.nodes.values())if(p.half)net.junctions[p.id]=p.half
  for(const [id,half] of Object.entries(net.junctions)){
    const node=net.nodes.get(id)
    if(node)node.half=half
  }
  const plan=planLanes(net)
  for(const r of net.roads){
    r.bays=r.id==='forecourt'?[1,-1].map(side=>[r.length/2-54,r.length/2+54,side,9.7,22]):shoulders[r.id]||[]
    r.pitch=r.lot?2.85:r.id==='shops'?7:6.6
    r.edge=(s,side)=>sideWidth(r,s,side)
    r.startTrim=net.junctions[r.from]||0
    r.endTrim=net.junctions[r.to]||0
    // A toll outlet can meet a signal even though its surface is built
    // by the expressway, outside the standard street tiler.
    if(r.custom){plan(r);continue}
    if(r.id==='school')boardingFixtures(net,r,busStation,schoolGate)
    streetEvents(net,r)
    plan(r)
    r.furniture=[]
    r.guides=guidePosts(net,r)
    if(cityRoad(r)&&r.id!=='ramp'){
      const fixture=(s,side,lamp,variant=0)=>{
        if(stationAt(r,s,side,lamp?2:7))return
        if(r.zebra&&Math.abs(s-r.zebra.s)<(lamp?5:10))return
        if(r.guidance?.ramps.some(k=>Math.abs(s-k)<4.2))return
        if(atJunction(r,s,5)||bridgeAt(r,s)||r.id==='forecourt'&&Math.abs(s-r.length/2)<55)return
        const p=r.pose(s,side*(r.edge(s,side)+(lamp?.37:.71)))
        if(!lamp&&side<0)p.yaw+=Math.PI
        r.furniture.push({s,p,lamp,variant,side})
        // The low concrete shoe is wider than the steel column. Mirrors
        // pass above it, but a bumper or tyre can strike either one.
        if(lamp)net.solid({...p,w:.34,l:.34,h:.34,name:'路灯基座',carOnly:true,kind:'fixture'})
        const w=lamp?.234:.34
        net.solid({...p,w,l:w,h:3,name:lamp?'路灯':'行道树',round:!lamp,kind:'fixture'})
      }
      for(const side of [-1,1]){
        if(r.id==='yard'){
          for(let i=0;i<4;i++)net.solid({...r.pose(21+i*16,side*4.85),w:.34,l:.34,h:3,kind:'fixture',round:true,name:'行道树'})
          continue
        }
        for(let s=30;s<r.length-24;s+=40){
          if(r.id==='school'&&(Math.abs(s-busStation)<25||Math.abs(s-schoolGate)<15)||r.id==='village'&&s<45)continue
          if(!gapAt(r,s,side))fixture(s,side,true)
        }
        const signs=r.furniture.filter(f=>f.lamp&&f.side===side&&lampType(r,f.s,side))
        const seed=r.length*.371+r.width+side*15.63
        const roll=i=>{const f=Math.sin(seed*873.13+i*675.263)*13354.1231;return f-Math.floor(f)}
        for(let j=2;8+j*13<r.length-30;j++){
          const s=8+j*13+(roll(j+81)-.5)*4.8
          if((s+10)%40<1.56||(s+10)%40>38.44||r.id==='bridge'&&(Math.abs(s-334)<140||Math.abs(s-788)<140))continue
          if(r.id==='school'&&side>0&&(Math.abs(s-schoolGate)<42||Math.abs(s-busStation)<11))continue
          if(r.bays.some(([a,b,d])=>side===d&&s>=a-2&&s<=b+2))continue
          if(r.kind==='alley'&&roll(j)<.46)continue
          if(r.guides.some(g=>g.side===side&&(g.s-s)*side>-3&&(g.s-s)*side<14))continue
          if(signs.some(f=>(f.s-s)*side>-4&&(f.s-s)*side<17))continue
          fixture(s,side,false,Math.floor(roll(j+31)*8))
        }
      }
    }
    const a=r.startTrim,b=r.length-r.endTrim
    const marks=new Set([a,b])
    for(const k of r.stations||[])for(const s of [k.start,k.begin,k.end,k.finish])marks.add(s)
    for(const v of r.guidance?.ramps||[])for(const d of [-2,-1.45,1.45,2])marks.add(v+d)
    if(r.channel)for(const d of [-78,78])marks.add(r.channel+d)
    for(const c of r.crossings||[])for(const t of [-1,1])marks.add(c.s+t*c.half)
    if(r.id==='ramp')for(const d of [75,83])marks.add(d)
    for(const p of r.points)if(p.s>a&&p.s<b)marks.add(p.s)
    for(const o of r.openings)for(const d of [o.start,o.end])if(d>a&&d<b)marks.add(d)
    for(const [start,end,side,width,taper=4] of r.bays){
      for(const s of [start,start+taper,end-taper,end])marks.add(s)
      if(width<2.5||r.id==='forecourt')continue
      const first=bays.length
      let j=0
      for(let s=start+7.3;s<end-7.2;s+=r.pitch){
        const p=r.pose(s,side*(r.width/2+width/2))
        if(r.lot)p.yaw-=side*Math.PI/2
        else if(side<0)p.yaw+=Math.PI
        const slot={...p,s,side,road:r,w:width,l:r.pitch,key:r.id+'-'+side+'-'+j}
        if(r.lot){
          Object.assign(slot,{w:r.pitch,l:5.6,number:j+1})
          slot.stop=net.solid(wheelStop(r,s,side,width))
        }
        // Change occupancy only while the kerb is out of view. Keep a
        // marked arrival space and a training gap between two parked cars.
        slot.reserved=r.lot&&j===11||(r.id==='shops'&&side===1&&j===9)||(r.id==='river'&&j===5)
        slot.fixed=r.id==='shops'&&side===1&&(j===8||j===10)
        if(r.id==='shops'&&side===1&&j===16)r.doorBay=Object.assign(slot,{doorRisk:true})
        bays.push(slot)
        j++
      }
      parkRow(bays,first,seed)
    }
    const samples=[...marks].sort((x,y)=>x-y)
    r.stretches=[]
    for(let k=1;k<samples.length;k++){
      const s=samples[k-1],t=samples[k]
      if(t-s<.0001)continue
      const m=(s+t)/2,high=r.kind==='highway',ramp=r.id==='ramp',bridge=bridgeAt(r,m)
      if(atJunction(r,m))continue
      const seg={s,t,m,high,ramp,bridge,borders:[]}
      r.stretches.push(seg)
      for(const side of high?[-1,0,1]:[-1,1]){
        if(gapAt(r,m,side))continue
        const l=side*r.edge(s,side),u=side*r.edge(t,side)
        const hard=high||bridge||ramp
        const o=between(r.pose(s,l),r.pose(t,u),side===0?.68:hard?.23:.16,hard?.88:.12,hard?'rail':'kerb')
        if(ramp&&s>=67)o.carOnly=true
        net.solid(o);seg.borders.push({side,l,u,o})
      }
    }
  }
  for(const [id,half] of Object.entries(net.junctions)){
    const p=net.nodes.get(id)
    if(!p)continue
    const arms=new Map()
    if(p.through){
      const {road,s}=p.through
      const k=Math.round(road.pose(s).yaw*2/Math.PI+4)%4
      for(const d of [k,(k+2)%4])arms.set(d,road.width/2+(road.cycle||0))
    }
    for(const r of net.roads){
      if(r.from!==id&&r.to!==id)continue
      const from=r.from===id,pos=r.pose(from?0:r.length)
      const dir=Math.round((pos.yaw+(from?0:Math.PI))*2/Math.PI+4)%4
      arms.set(dir,r.width/2+(r.cycle||0))
    }
    p.arms=arms
    p.kerbs=[]
    // The raised paving and tyre contacts share a surveyed outline.
    // Omit the two straight caps under a rounded corner.
    for(let i=0;i<4;i++){
      const a=arms.get(i),b=arms.get((i+1)%4)
      if(!(a<half&&b<half)||id==='endYard')continue
      const yaw=i*Math.PI/2,c=Math.cos(yaw),s=Math.sin(yaw)
      const path=[]
      for(let j=0;j<=6;j++){
        const x=half-(half-a)*Math.cos(j*Math.PI/12)
        const z=half-(half-b)*Math.sin(j*Math.PI/12)
        const q={x:p.x+x*c+z*s,z:p.z+x*s-z*c,y:0}
        if(j)net.solid(between(path[j-1],q,.16,.12,'kerb'))
        path.push(q)
      }
      p.kerbs[i]=path
    }
    for(let side=0;side<4;side++){
      const width=arms.get(side)||0,yaw=side*Math.PI/2,c=Math.cos(yaw),s=Math.sin(yaw)
      for(const sign of [-1,1]){
        if(width>=half||p.kerbs[(side+(sign>0?0:3))%4])continue
        const off=sign*(width+half)/2
        const o={x:p.x+c*off+s*half,z:p.z+s*off-c*half,y:0,yaw,w:half-width,l:.18,h:id==='endYard'&&side!==0?2.45:.12,kind:id==='endYard'&&side!==0?'wall':'kerb'}
        net.solid(o);ends.push(o)
      }
    }
  }
  net.ends=ends
  indexParking(net,bays)
  net.bays=bays
  return net
}
const inView=(p,b)=>p&&(p.x-b.x)**2+(p.z-b.z)**2<=340**2
export function updateBays(net,vehicle,time,seed,walker,parked,fleet,standby){
  const epoch=Math.floor(time/67)
  for(const b of net.bays){
    if(b.epoch===epoch||b.reserved||b.fixed||b.doorRisk)continue
    if(b.epoch!=null){
      // A bay may be far from the current car but still under a walker
      // or occupied by the vehicle left behind at a coach handover.
      if(inView(vehicle.pose,b)||inView(walker,b)||inView(parked,b)||inView(standby,b)||fleet?.some(v=>Math.abs(b.x-v.x)<13&&Math.abs(b.z-v.z)<13))continue
      b.busy=refreshBay(b,seed,epoch)
    }
    b.epoch=epoch
  }
}
