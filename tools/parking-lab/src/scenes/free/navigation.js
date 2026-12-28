import {dockingHint} from './heavy-stations.js'

// Return fresh vehicle-specific markers. Personal and bus routes share
// the original place objects, so never rewrite those coordinates.
export function heavyTarget(net,p){
  if(!p||p.heavyStop||!['service','fuel','forecourt'].includes(p.key))return p
  const rest=p.key==='service'
  const site=p.key==='forecourt'?net.pumps:net.express.sites.find(s=>s.key==='service')
  const point=rest?site.world(15.05,0):site.world(46.4,92)
  const {s,offset}=net.nearest(point.x,point.z,point.y)
  return {...p,...point,s,offset,heavyStop:true,label:p.label+(rest?' · 斜列大车位':' · 0 号柴油岛')}
}

const bearing=(r,s,sign)=>r.pose(s).yaw+(sign<0?Math.PI:0)
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
// Route labels refer to this map's physical clearances, not public road
// regulations. The long-body lanes may use a slip road or a mainline lane,
// but not the low garage, blind alleys or a small-car parking aisle.
function clearance(r){
  if(!r)return '地点不可达'
  if(r.kind==='garage'||r.id==='ramp')return '地库限高'
  if(r.lot)return '车位过短'
  if(r.kind==='alley'||r.kind==='city'&&r.width<7.4)return '道路限宽'
  return ''
}
export function heavyRestriction(net,p){
  if(p?.key==='charge')return '柴油车请前往加油站'
  return clearance(net.get(p?.roadId))
}
const divided=r=>r.divided||r.kind==='highway'&&!r.oneWay
export const metres=m=>m<995?Math.max(0,Math.round(m))+' 米':(m/1000).toFixed(1)+' 公里'
function section(road,a,b,sign){return {road,a,b,sign,length:Math.abs(b-a)}}
// The road survey keeps through traffic on the main street across the mouth
// of a side street. Once the car turns into that street, guide it from there.
function enteringStreet(net,info,yaw){
  const host=info.road
  if(!host.crossings)return info
  for(const c of host.crossings){
    if(Math.abs(c.s-info.s)>c.half)continue
    const p=host.pose(info.s,info.offset)
    for(const {road,sign} of net.nodes.get(c.id).edges){
      if(road===host)continue
      const start=sign>0?0:road.length,edge=road.pose(start)
      if(Math.cos(yaw-edge.yaw)*sign<.8)continue
      const x=p.x-edge.x,z=p.z-edge.z,cos=Math.cos(edge.yaw),sin=Math.sin(edge.yaw)
      const along=x*sin-z*cos,offset=x*cos+z*sin
      if(along*sign>.05&&along*sign<=c.half&&Math.abs(offset)<road.width/2)
        return {road,s:start+along,offset,yaw:edge.yaw}
    }
  }
  return info
}
// Dijkstra over oriented ends. A divided road needs a real return ramp.
export function routeTo(net,info,yaw,target,coach=false){
  if(!info||!target)return null
  info=enteringStreet(net,info,yaw)
  const {road,s,offset}=info,goal=net.get(target.roadId)
  if(!goal)return null
  const heavy=coach==='coach'||coach==='stake'
  if(heavy&&heavyRestriction(net,target))return null
  // Both modelled forecourts have two petrol aisles and a blue diesel
  // island on the left. Route around the occupied car at the next pump.
  const diesel=heavy&&(target.key==='fuel'||target.key==='forecourt')
  if(heavy)target=heavyTarget(net,target)
  const forward=Math.cos(yaw-info.yaw)>=0?1:-1
  const direction=divided(road)?(Math.abs(offset)>.45?Math.sign(offset):forward):road.oneWay?1:0
  const wrongWay=direction!==0&&direction!==forward&&road.kind!=='service'
  const sameSide=!divided(road)||!target.offset||target.offset*direction>0
  // The boarding island is on the right of the northbound carriageway.
  // A bus on the other side cannot exchange passengers at this stop.
  const yard=!!target.heavy
  const boarding=yard||coach&&target.key==='bus'
  if(yard&&road===goal&&forward>0&&Math.abs(target.s-s)<70){
    // The adjacent through lane is only a few metres from the platform.
    // Never claim arrival while the driver is passing on the main road.
    const lateral=target.offset-offset,along=target.s-s
    const total=Math.hypot(along,lateral),alignment=dockingHint(target,-lateral,-along,yaw-target.yaw)
    const close=!alignment
    const receiving=target.key==='stakeEast'
    const turn=receiving&&along>2&&!close?'从卸货台左侧绕过，再倒车入位':
      Math.abs(lateral)>1?(lateral>0?'靠右驶入':'向左调整'):
      along< -3?(receiving?'对准车位倒车':'后方'):'前方'
    const label=close?'停稳挂 P · '+target.label:total<10?alignment+' · '+target.label:turn+' '+metres(total)+' · '+target.label
    return {path:[section(road,s,target.s,forward)],total,label,turn,behind:false,close}
  }
  const onSite=road===goal&&road.kind==='service'&&Math.abs(s-target.s)<100
  if(onSite||road===goal&&sameSide&&!wrongWay&&Math.abs(s-target.s)<12&&(!boarding||forward>0)){
    const lateral=target.offset-offset,total=Math.hypot(target.s-s,lateral)
    const serviceBay=target.key==='charge'||target.key==='fuel'
    const close=diesel?Math.abs(lateral)<1&&Math.abs(target.s-s)<6:total<(serviceBay?3:12)
    const turn=Math.abs(lateral)>4?(lateral*forward>0?'右侧':'左侧'):forward*(target.s-s)<0?'后方':'前方'
    const label=close?'已到附近 · '+target.label:turn+' '+metres(total)+' · '+target.label
    return {path:[section(road,s,target.s,forward)],total,label,turn,behind:false,close}
  }
  const queue=[],seen=new Set()
  const enqueue=(prefix,cost,r,sign,a)=>{
    if(heavy&&r!==road&&clearance(r))return
    const cross=sign>0?r.crossings?.find(c=>c.s>a+.001):r.crossings?.findLast(c=>c.s<a-.001)
    const b=cross?.s??(sign>0?r.length:0)
    const weight=Math.max(.35,38/(r.limit||30))
    const extend=prefix?.part.road===r&&prefix.part.sign===sign
    // Store only the tail of each branch. Continue through side streets
    // as a single section and only assemble the selected path on arrival.
    const push=(end,node,finish)=>{
      const part=section(r,extend?prefix.part.a:a,end,sign)
      const price=cost+Math.abs(end-a)*weight
      // Keep cheapest last. Inserting after equal costs retains the
      // previous stable sort + pop order at symmetric forks.
      let i=queue.length
      while(i&&queue[i-1].cost<price)i--
      queue.splice(i,0,{part,node,finish,cost:price,parent:extend?prefix.parent:prefix})
    }
    if(r===goal&&(!boarding||sign>0)&&sign*(b-target.s)>=0&&sign*(target.s-a)>=0&&(!divided(r)||!target.offset||target.offset*sign>0)){
      push(target.s,null,true)
    }
    push(b,cross?.id??(sign>0?r.to:r.from),false)
  }
  for(const sign of [1,-1]){
    if(direction&&sign!==direction)continue
    // These parking aisles loop back to a through street. Continue to
    // the exit instead of asking for a U-turn between occupied spaces.
    if(road.lot&&goal!==road&&sign!==forward)continue
    // Keep an 11 m bus moving through the next junction instead of
    // asking it to turn around in the middle of a bridge or avenue.
    if(coach&&!direction&&sign!==forward&&net.nodes.get(forward>0?road.to:road.from).edges.length>1)continue
    enqueue(null,sign===forward?0:55,road,sign,s)
  }
  for(const c of road.crossings||[])if(Math.abs(c.s-s)<.001){
    for(const e of net.nodes.get(c.id).edges)if(e.road!==road)
      enqueue({part:section(road,s,s,forward)},0,e.road,e.sign,e.sign===1?0:e.road.length)
  }
  // The road graph splits at the start of a physical taper. A car still
  // in the right lane can take the diverging lane until the gore starts.
  if(road.taper&&forward>0&&offset>0&&s<road.taper.end){
    const {branch,end}=road.taper
    enqueue({part:section(road,s,end,1)},(end-s)*.38,branch,1,end)
  }
  while(queue.length){
    const entry=queue.pop(),{finish,part:last,cost,node}=entry
    if(finish){
      const path=[]
      for(let link=entry;link;link=link.parent)path.push(link.part)
      path.reverse()
      const first=path[0],next=path[1],total=path.reduce((n,k)=>n+k.length,0)
      const delta=next?wrap(bearing(next.road,next.a,next.sign)-bearing(first.road,first.b,first.sign)):0
      const behind=first.sign!==forward
      const spur=next&&['leave','returnRamp','serviceLane','emergencyLane'].includes(next.road.id)
      const turn=wrongWay?'逆向 · 请注意车道方向':behind?'前方择路掉头':spur?'靠右驶出':Math.abs(delta)<.35?'直行':delta>0?'右转':'左转'
      const close=!yard&&!wrongWay&&total<12
      // Inside a taper the first interval ends where leaving becomes
      // impossible. Its length is not the distance to the start of the exit.
      const ahead=next&&first.road.taper?.branch===next.road?'':metres(first.length)+' '
      const label=close?'已到附近 · '+target.label:behind?turn:ahead+(next?turn+' · '+next.road.name:'到达 '+target.label)
      return {path,total,label,turn,behind,close}
    }
    const key=node+'|'+last.road.id+'|'+last.sign
    if(seen.has(key))continue
    seen.add(key)
    const incoming=bearing(last.road,last.b,last.sign)
    for(const e of net.nodes.get(node).edges){
      const r=e.road
      if(r===last.road&&e.sign===-last.sign)continue
      const a=e.s??(e.sign===1?0:r.length)
      const delta=Math.abs(wrap(bearing(r,a,e.sign)-incoming))
      if(delta>2.6&&(r.divided||last.road.divided||r.kind==='highway'||last.road.kind==='highway'))continue
      enqueue(entry,cost+delta*9,r,e.sign,a)
    }
  }
  return null
}
export function clockLabel(seconds){
  const minutes=Math.floor(seconds/60)%1440
  const pad=n=>String(n).padStart(2,'0')
  return pad(Math.floor(minutes/60))+':'+pad(minutes%60)
}

// These are directions only. No steering, stop condition or teleport is
// attached to a recommended route, including the deliberately missed exit.
export const itineraries=[
  ['高速往返','service bridge alley yard shops base'],
  ['市区环线','school south bridge pickup base'],
  ['胡同停车','shops yard alley pickup base'],
  ['错过出口','highway far bridge pickup base'],
  ['西郊养护','outer forecourt base'],
  ['沿街礼让','mall arcade quay parkLot base']
]
export const coachItineraries=[
  ['高速往返','service bridge bus'],
  ['市区环线','depot south bridge school bus'],
  ['滨河接人','south pickup bus'],
  ['错过出口','highway far bridge bus']
]
export const garageStop=p=>p?.roadId==='garage'||p?.roadId==='ramp'
export function previewRoute(net,info,yaw,stops,coach=false){
  if(!stops.length)return null
  const path=[]
  let total=0,label
  for(const target of stops){
    const route=routeTo(net,info,yaw,target,coach)
    if(!route)return null
    label??=route.label
    total+=route.total
    path.push(...route.path)
    const end=path.at(-1)
    const endPoint=coach==='coach'||coach==='stake'?heavyTarget(net,target):target
    info=net.nearest(endPoint.x,endPoint.z,endPoint.y)
    yaw=bearing(end.road,end.b,end.sign)
  }
  return {path,total,label}
}
