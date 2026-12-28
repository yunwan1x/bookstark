import {crossingPlan,busStation,schoolGate} from './traffic-path.js'

// Station and offset are measured along the original road, even where the
// navigator splits it at an intermediate junction. An edge only exists in
// a permitted direction. In particular a one-way outlet is not an entrance.
function directions(node,road,s,dir){
  const yaw=road.pose(s).yaw+(dir<0?Math.PI:0)
  const exits=[]
  for(const e of node.edges){
    if(e.road===road&&e.sign!==dir)continue
    const at=e.s??(e.sign>0?0:e.road.length)
    const delta=e.road.pose(at).yaw+(e.sign<0?Math.PI:0)-yaw
    if(Math.cos(delta)<-.85)continue
    const turn=Math.cos(delta)>.85?'直':Math.sin(delta)<0?'左':'右'
    exits.push({id:e.road.id,sign:e.sign,turn,lanes:e.road.lanes})
  }
  return exits
}

function approach(road,node,s,dir,stops){
  const exits=directions(node,road,s,dir)
  if(!exits.length)return
  const turns=new Set(exits.map(e=>e.turn))
  const width=road.width/(road.oneWay?1:2)/road.lanes
  // The only outlet may narrow to one lane. Use the same side and
  // completion point as the traffic path, before its stop-line pocket.
  const narrow=road.lanes===2&&exits.every(e=>e.lanes===1)
  const merge=narrow&&exits.every(e=>e.turn==='右')?1:narrow&&!turns.has('右')?-1:0
  const lanes=[]
  for(let i=0;i<road.lanes;i++){
    const left=i===0&&turns.has('左'),right=i===road.lanes-1&&turns.has('右')
    const through=turns.has('直')
    const text=(through?'直':'')+(left?'左':'')+(right?'右':'')
    // Both lanes of a bend such as the end of Mingzhu Rd continue round
    // the corner. Never put a straight arrow into the closed side of a T.
    const closing=merge&&(i===0?merge>0:merge<0)
    const label=closing?'':text||exits[0].turn
    const offset=dir*((i+.5)*width-(road.oneWay?road.width*.5:0))
    lanes.push({label,offset})
  }
  const stop=stops.find(b=>b.dir===dir&&b.key===node.id&&Math.abs(b.s-s)<21)
  // Short private aisles, old streets with no centreline and the garage
  // entrance have their own paint. Leave narrow/shared areas unmarked.
  const striped=road.width>=7&&!road.oneWay&&!road.lot&&road.id!=='ramp'
  const lead=stop?Math.abs(s-stop.s)+9.75:node.half+12
  const arrows=[]
  if(striped&&(stop||road.lanes>1||!node.through||node.through.road!==road)){
    const stations=road.lanes>1&&stop?[lead,lead+27]:[lead]
    for(const distance of stations){
      const d=s-dir*distance
      if(d<road.startTrim+3||d>road.length-road.endTrim-3)continue
      if(road.crossings?.some(c=>Math.abs(c.s-d)<c.half+3))continue
      if(road.zebra&&Math.abs(road.zebra.s-d)<13)continue
      if(road.id==='school'&&(Math.abs(d-busStation)<15||Math.abs(d-schoolGate)<47))continue
      if(stops.some(b=>Math.abs(b.s-d)<5))continue
      arrows.push(d)
    }
  }
  return {id:node.id,s,dir,lanes,exits,arrows,stop:stop?.s,merge}
}

export function planLanes(net){
  const signals=crossingPlan(net)
  return road=>{
    if(road.kind==='highway'||road.custom&&!signals.some(l=>l.road===road))return
    const stops=[],gaps=[],solid=[],ramps=[]
    for(const light of signals)if(light.road===road){
      if(light.walk)ramps.push(light.s)
      for(const bar of light.stopBars){
        stops.push({...bar,key:light.key})
        if(road.lanes>1){
          const a=bar.s-bar.dir*31,b=bar.s-bar.dir*.18
          solid.push({start:Math.min(a,b),end:Math.max(a,b),dir:bar.dir})
        }
      }
    }
    if(road.zebra)ramps.push(road.zebra.s)
    for(const s of ramps)gaps.push([s-2,s+2])
    const guides=[]
    const add=(id,s,dir)=>{
      const node=net.nodes.get(id)
      if(!node?.half||dir<0&&road.oneWay)return
      const guide=approach(road,node,s,dir,stops)
      if(guide)guides.push(guide)
    }
    add(road.from,0,-1)
    for(const c of road.crossings||[])for(const dir of [1,-1])add(c.id,c.s,dir)
    add(road.to,road.length,1)
    const tapers=[]
    for(const g of guides)if(g.merge){
      const a=g.s-g.dir*65,b=g.s-g.dir*38
      tapers.push({start:Math.min(a,b),end:Math.max(a,b),dir:g.dir})
      for(const k of solid){
        if(k.dir!==g.dir||g.stop==null||Math.abs(g.stop-(g.dir>0?k.end:k.start))>.2)continue
        if(g.dir>0)k.start=g.s-38
        else k.end=g.s+38
      }
    }
    road.guidance={guides,gaps,solid,stops,ramps,tapers}
  }
}

// Split paint, never the surveyed asphalt or collision segments. Retain
// the global dash phase on both sides of a zebra or a tile boundary.
export function laneStripes(road,a,b,draw){
  const plan=road.guidance
  if(!plan||!plan.gaps.length&&!plan.solid.length&&!plan.tapers.length)return draw(a,b,false,false)
  const cuts=[a,b],cut=d=>{if(d>a&&d<b)cuts.push(d)}
  for(const [s,t] of plan.gaps){cut(s);cut(t)}
  for(const {start,end} of plan.solid){cut(start);cut(end)}
  for(const {start,end} of plan.tapers){cut(start);cut(end)}
  cuts.sort((x,y)=>x-y)
  for(let i=1;i<cuts.length;i++){
    const s=cuts[i-1],t=cuts[i],m=(s+t)/2
    if(t-s<1e-5||plan.gaps.some(([start,end])=>start<m&&m<end))continue
    const solid=dir=>plan.solid.some(k=>k.dir===dir&&k.start<m&&m<k.end)
    const taper=plan.tapers.find(k=>k.start<m&&m<k.end)
    draw(s,t,solid(1),solid(-1),taper?.dir)
  }
}

// The turn instruction is a preview, not a command to change lanes at
// the stop bar. Suppress it on a wrong-way or reversed route.
export function laneAdvice(route,info,vehicle){
  if(!route||route.behind||route.close||vehicle.gear==='R')return ''
  const [first,next]=route.path||[]
  if(!next||first.road!==info?.road||first.length>145||first.length<20||
    first.road.lanes<2||Math.cos(vehicle.pose.yaw-info.yaw)*first.sign<.74)return ''
  const arm=first.road.guidance?.guides.find(g=>Math.abs(g.s-first.b)<.1&&g.dir===first.sign)
  const exit=arm?.exits.find(e=>e.id===next.road.id&&e.sign===next.sign)
  if(!exit)return ''
  const {road,s,offset}=info
  // The same heading can belong to an oncoming lane, the cycle track
  // or a parallel parking bay. Such positions are not approach lanes.
  if(Math.abs(offset)>road.width/2||!road.oneWay&&offset*first.sign<=.15)return ''
  const half=road.width/(road.oneWay?1:2)/road.lanes/2
  const here=lane=>Math.abs(lane.offset-offset)<=half
  if(arm.merge){
    if(arm.lanes.some(l=>l.label&&here(l)))return ''
    if((arm.s-s)*arm.dir<=38)return '注意导流区'
    return arm.merge>0?'向右合流':'向左合流'
  }
  if(exit.turn==='直')return ''
  const available=arm.lanes.filter(l=>l.label.includes(exit.turn))
  if(available.length!==1)return ''
  if(road.guidance.solid.some(k=>k.dir===arm.dir&&s>=k.start&&s<=k.end))
    return here(available[0])?'':'按本车道行驶'
  return exit.turn==='左'?'左侧车道':'右侧车道'
}
