const bearing=(r,s,sign)=>r.pose(s).yaw+(sign<0?Math.PI:0)
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const metres=m=>m<995?Math.max(0,Math.round(m))+' 米':(m/1000).toFixed(1)+' 公里'
function section(road,a,b,sign){return {road,a,b,sign,length:Math.abs(b-a)}}
// Dijkstra over oriented ends. A divided road needs a real return ramp.
export function routeTo(net,info,yaw,target){
  if(!info||!target)return null
  const {road,s,offset}=info,goal=net.get(target.roadId)
  if(!goal)return null
  const forward=Math.cos(yaw-info.yaw)>=0?1:-1
  const onSite=road===goal&&road.kind==='service'&&Math.abs(s-target.s)<100
  if(onSite||road===goal&&Math.abs(s-target.s)<12){
    const lateral=target.offset-offset,total=Math.hypot(target.s-s,lateral)
    const serviceBay=target.key==='charge'||target.key==='fuel'
    const close=total<(serviceBay?3:12)
    const turn=Math.abs(lateral)>4?(lateral*forward>0?'右侧':'左侧'):forward*(target.s-s)<0?'后方':'前方'
    const label=close?'已到附近 · '+target.label:turn+' '+metres(total)+' · '+target.label
    return {path:[section(road,s,target.s,forward)],total,label,turn,behind:false,close}
  }
  const queue=[],seen=new Set()
  const enqueue=(prefix,cost,r,sign,a)=>{
    const cross=sign>0?r.crossings?.find(c=>c.s>a+.001):r.crossings?.findLast(c=>c.s<a-.001)
    const b=cross?.s??(sign>0?r.length:0),full=section(r,a,b,sign)
    const append=part=>{
      const prev=prefix.at(-1)
      return prev?.road===r&&prev.sign===sign?prefix.slice(0,-1).concat(section(r,prev.a,part.b,sign)):prefix.concat(part)
    }
    const price=length=>length*Math.max(.35,38/(r.limit||30))
    if(r===goal&&sign*(b-target.s)>=0&&sign*(target.s-a)>=0&&(!r.divided||!target.offset||target.offset*sign>0)){
      const last=section(r,a,target.s,sign)
      queue.push({cost:cost+price(last.length),path:append(last),finish:true})
    }
    queue.push({cost:cost+price(full.length),path:append(full),node:cross?.id??(sign>0?r.to:r.from)})
  }
  for(const sign of [1,-1]){
    if(road.oneWay&&sign<0)continue
    if((road.divided||road.kind==='highway'&&!road.oneWay)&&sign!==(Math.abs(offset)>.45?Math.sign(offset):forward))continue
    enqueue([],sign===forward?0:55,road,sign,s)
  }
  for(const c of road.crossings||[])if(Math.abs(c.s-s)<.001){
    for(const e of net.nodes.get(c.id).edges)if(e.road!==road)
      enqueue([section(road,s,s,forward)],0,e.road,e.sign,e.sign===1?0:e.road.length)
  }
  // The road graph splits at the start of a physical taper. A car still
  // in the right lane can take the diverging lane until the gore starts.
  if(road.taper&&forward>0&&offset>0&&s<road.taper.end){
    const {branch,end}=road.taper
    enqueue([section(road,s,end,1)],(end-s)*.38,branch,1,end)
  }
  while(queue.length){
    queue.sort((a,b)=>b.cost-a.cost)
    const {finish,path,cost,node}=queue.pop()
    if(finish){
      const first=path[0],next=path[1],total=path.reduce((n,k)=>n+k.length,0)
      const delta=next?wrap(bearing(next.road,next.a,next.sign)-bearing(first.road,first.b,first.sign)):0
      const behind=first.sign!==forward
      const spur=next&&['leave','returnRamp','serviceLane','emergencyLane'].includes(next.road.id)
      const turn=behind?'前方择路掉头':spur?'靠右驶出':Math.abs(delta)<.35?'直行':delta>0?'右转':'左转'
      const close=total<12
      const label=close?'已到附近 · '+target.label:behind?turn:metres(first.length)+' '+(next?turn+' · '+next.road.name:'到达 '+target.label)
      return {path,total,label,turn,behind,close}
    }
    const last=path.at(-1),key=node+'|'+last.road.id+'|'+last.sign
    if(seen.has(key))continue
    seen.add(key)
    for(const e of net.nodes.get(node).edges){
      const r=e.road
      if(r===last.road&&e.sign===-last.sign)continue
      const a=e.s??(e.sign===1?0:r.length)
      const delta=Math.abs(wrap(bearing(r,a,e.sign)-bearing(last.road,last.b,last.sign)))
      if(delta>2.6&&(r.divided||last.road.divided||r.kind==='highway'||last.road.kind==='highway'))continue
      enqueue(path,cost+delta*9,r,e.sign,a)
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
  ['错过出口','highway far bridge pickup base']
]
export function previewRoute(net,info,yaw,stops){
  if(!stops.length)return null
  const path=[]
  let total=0,label
  for(const target of stops){
    const route=routeTo(net,info,yaw,target)
    if(!route)return null
    label??=route.label
    total+=route.total
    path.push(...route.path)
    const end=path.at(-1)
    info=net.nearest(target.x,target.z,target.y)
    yaw=bearing(end.road,end.b,end.sign)
  }
  return {path,total,label}
}
