// The lower road runs north in local space. A station is measured along
// the selected itinerary. The other road and the ramp have their own axes.
export const firstExit=2160,interval=12600,approach=1080,departure=1800
export const auxiliary=7.5,split=5.625,deck=9,bridge=156
export const routes=[['G3','京台高速'],['G40','沪陕高速'],['G42','沪蓉高速'],['G35','济广高速']]
export const blend=t=>t<=0?0:t>=1?1:t*t*t*(10+t*(-15+6*t))
// Every connector ends with the same length of merging lane. Derive the
// crossing road from the final tangent, rather than snapping the car to it.
const lead=24,wide=18
function bend(length,degrees){
  const delta=degrees*Math.PI/180,k=delta/(length-lead)
  function angle(t){
    if(t<lead)return k*t*t/(2*lead)
    if(t>length-lead)return delta-angle(length-t)
    return k*(t-lead/2)
  }
  return {length,delta,angle}
}
function alignment(id,name,limit,segments){
  const samples=[{x:wide,z:0,yaw:0}]
  for(const [length,degrees] of segments){
    const arc=bend(length,degrees),start=samples.at(-1).yaw
    for(let i=0;i<length;i++){
      const a=start+arc.angle(i+.5),p=samples.at(-1)
      samples.push({x:p.x+Math.sin(a),z:p.z-Math.cos(a),yaw:start+arc.angle(i+1)})
    }
  }
  const end=samples.at(-1),dir=Math.sign(Math.sin(end.yaw))
  const stop=id==='loop'?bridge+wide+end.z+samples.length-1:turnEnd
  const start=stop-(samples.length-1)
  return {id,name,limit,samples,start,dir,yaw:end.yaw,
    crossAt:stop-dir*end.x,bridge:start-end.z+dir*wide}
}
const leaf=alignment('loop','环形',40,[[414,270]])
export const turnStart=leaf.start,turnEnd=turnStart+414
export const crossAt=leaf.crossAt,join=turnEnd+182,mergeEnd=join+315
export const designs=[
  leaf,
  alignment('mountain','山区',50,[[110,23],[137,-38],[262,105]]),
  alignment('stack','多层',60,[[135,38],[374,-128]]),
  alignment('semi','半定向',70,[[130,14],[379,-104]])
]
const shift=t=>10.5*blend(t/150)
const slope=t=>t<=0||t>=150?0:2.1*(t/150)**2*(1-t/150)**2
// Integrate constant grade with parabolic vertical curves at either end.
function climb(t,length){
  const l=length*.2
  if(t<=0)return 0
  if(t>=length)return 1
  if(t<l)return t*t/(2*l*(length-l))
  if(t>length-l)return 1-climb(length-t,length)
  return (t-.5*l)/(length-l)
}
function height(d,design){
  if(design===leaf)return deck*blend((d-bridge-42)/(turnEnd-bridge+12))
  if(design.id==='mountain')return 12*climb(d-62,344)-3*climb(d-432,213)
  const stack=design.id==='stack'
  return 18*climb(d-58,stack?412:401)-9*climb(d-(stack?609:574),stack?223:252)
}
export function axis(d,road,design=leaf){
  if(road==='flyover'){
    const yaw=1.19
    return {x:d*Math.sin(yaw),z:-324-d*Math.cos(yaw),yaw,y:26.5}
  }
  if(road==='west'||road==='loop'&&d>=join){
    return {x:design.dir*(d-design.crossAt),z:-design.bridge,y:deck,yaw:design.yaw}
  }
  if(road!=='loop'||d<=0)return {x:0,z:-d,y:0,yaw:0}
  const t=d-design.start
  let x,z,yaw
  if(t<0){
    x=auxiliary+shift(d);z=-d;yaw=Math.atan(slope(d))
  }else if(d>=turnEnd){
    x=design.dir*(d-design.crossAt);z=-design.bridge+design.dir*(auxiliary+shift(join-d))
    yaw=design.yaw-Math.atan(slope(join-d))
  }else{
    const i=Math.min(design.samples.length-2,Math.floor(t)),p=design.samples[i],q=design.samples[i+1],f=t-i
    x=p.x+(q.x-p.x)*f
    z=-design.start+p.z+(q.z-p.z)*f
    yaw=p.yaw+(q.yaw-p.yaw)*f
  }
  return {x:x-auxiliary*Math.cos(yaw),z:z-auxiliary*Math.sin(yaw),yaw,y:height(d,design)}
}
export function atAxis(d,road,offset=0,design=leaf){
  const p=axis(d,road,design)
  p.x+=offset*Math.cos(p.yaw);p.z+=offset*Math.sin(p.yaw)
  return p
}
export function rampBank(d,design=leaf){
  if(design===leaf)return -.044*blend((d-turnStart+9)/42)*blend((turnEnd+9-d)/42)
  // Average the signed curvature across the transition. The crossfall
  // passes through level between successive bends of opposite hand.
  const i=d-design.start
  if(i<=0||i>=design.samples.length-1)return 0
  function bearing(t){
    const k=Math.max(0,Math.min(design.samples.length-1,t))
    const n=Math.min(Math.floor(k),design.samples.length-2)
    return design.samples[n].yaw*(1-k+n)+design.samples[n+1].yaw*(k-n)
  }
  return Math.max(-.056,Math.min(.056,-.23*(bearing(i+18)-bearing(i-18))))*blend(i/27)*blend((turnEnd-d)/27)
}
export const laneWidthAt=d=>blend((d+300)/70)*blend((mergeEnd+78-d)/78)
export function rampSpeed(d,design=leaf){
  const {start,limit}=design
  // Reserve time for throttle release and brake build-up before the
  // first curve, including the faster semi-directional connector.
  const settle=limit/3.6*6
  if(d<start)return Math.sqrt((limit/3.6)**2+3.55*Math.max(0,start-settle-d))*3.6
  return d<turnEnd?limit:Math.min(96,limit+(d-turnEnd)*.45)
}
function rotate(p,a){
  const c=Math.cos(a),s=Math.sin(a)
  return {x:p.x*c-p.z*s,y:p.y,z:p.x*s+p.z*c,yaw:p.yaw+a}
}
function transform(p,frame){
  const q=rotate(p,frame.yaw)
  q.x+=frame.x;q.y+=frame.y;q.z+=frame.z
  return q
}
function match(target,point){
  const yaw=target.yaw-point.yaw,p=rotate(point,yaw)
  return {x:target.x-p.x,y:target.y-p.y,z:target.z-p.z,yaw}
}
const origin={x:0,y:0,z:0,yaw:0}
// Shared by glass, exposure, engine reverb and moving reflections.
export function overpass(sim,site){
  const h=sim.network?.current
  if(!h||!sim.network.locate(site.bridge)&&!sim.network.locate(sim.ego.s))return site
  const d=sim.ego.s-h.s
  const {design}=h
  if(design.id==='stack'&&d<440){
    if(h.chosen&&d>0)return {bridge:h.s+392,skew:0}
    const fly=axis(0,'flyover'),skew=Math.cos(fly.yaw)/Math.sin(fly.yaw)
    return {bridge:h.s-fly.z+7.125*(1/Math.sin(fly.yaw)-skew),skew}
  }
  if(h.chosen&&design!==leaf)return {bridge:h.s-approach,skew:0}
  return {bridge:h.s+design.bridge+7.125*design.dir,skew:0}
}
export function guidance(sim){
  const {network,ego}=sim,h=network?.current
  if(!h)return ''
  const d=ego.s-h.s
  if(d< -2000||d>mergeEnd+200)return ''
  if(d<0){
    const m=Math.ceil(-d/50)*50
    if(sim.mode==='auto'&&network.through)return '↑ '+h.from[0]+' 直行'
    return '↗ '+h.to[0]+' '+(m>=1000?(m/1000).toFixed(1)+' km':m+' m')
  }
  if(!h.chosen)return d<250?'↑ '+h.from[0]+' 直行':''
  if(d<turnEnd){
    const turn=axis(d+24,'loop',h.design).yaw-axis(d,'loop',h.design).yaw
    return d<h.design.start-70?'↗ 匝道减速':(turn<0?'↶':'↷')+' 限速 '+h.design.limit
  }
  if(ego.lane===2)return d<join?'↑ 加速':'↖ 并入 '+h.to[0]
  return '↑ '+h.to.join(' ')
}
export function junctionNetwork(base,start=0){
  let prior=origin,next=firstExit,sequence=0
  // A practice shortcut starts a fresh trip on the selected stretch.
  while(start>=next+departure){next+=interval;sequence=(sequence+1)%designs.length}
  const network={current:null,through:false,route:0,advance,pose,point,locate,rails,heading,step,choose,select,other,frame:()=>prior}
  function advance(ego){
    if(!network.current&&ego.s>=next-approach-1350){
      const route=network.route
      const entry=base(next-approach),exit=base(next+departure)
      const anchor=match(transform(entry,prior),axis(-approach,'main'))
      const after=road=>match(transform(axis(departure,road),anchor),exit)
      network.current={design:designs[sequence],s:next,anchor,prior,after:after('main'),entry,exit,chosen:null,route,
        from:routes[route],to:routes[(route+1)%routes.length]}
    }
    const hub=network.current
    if(!hub)return
    const d=ego.s-hub.s
    if(hub.chosen===null&&d>=0){
      hub.chosen=ego.offset>=split
      if(hub.chosen)hub.after=match(transform(axis(departure,'west',hub.design),hub.anchor),hub.exit)
    }
    // Change the itinerary when the merge is complete. The previous
    // geometry stays alive until it is safely behind the mirrors.
    if(hub.chosen&&d>=mergeEnd)network.route=(hub.route+1)%routes.length
    if(d>departure+1150){
      prior=hub.after
      sequence=(sequence+1)%designs.length
      network.current=null;next+=interval;network.through=false
    }
  }
  // Only allow staging a different exercise before traffic on the
  // crossing road spawns. The approach and car coordinates stay fixed.
  function select(id){
    const h=network.current,index=designs.findIndex(d=>d.id===id)
    if(!h||h.s!==firstExit||h.side||index<0)return false
    sequence=index
    if(h.design!==designs[index])network.current={...h,design:designs[index]}
    return true
  }
  function choose(straight){
    if(network.current?.chosen!=null)return
    network.through=!!straight
  }
  function locate(s){
    const hub=network.current
    return hub&&s>=hub.s-approach&&s<hub.s+departure?hub:null
  }
  function leg(s){
    const hub=network.current
    return hub&&s>=hub.s+departure?hub.after:prior
  }
  function other(d,road,x=0){
    const h=network.current,p=atAxis(d,road,x,h.design)
    if(road==='loop')p.y+=(x-auxiliary)*rampBank(d,h.design)
    return transform(p,h.anchor)
  }
  function point(s,x=0,road){
    const hub=locate(s)
    if(!hub){
      const p=base(s,x)
      return {...p,...transform(p,leg(s))}
    }
    const d=s-hub.s
    road??=hub.chosen?'loop':'main'
    const p=other(d,road,x)
    const ramp=road==='loop'&&d>0&&d<join
    let cross=ramp?rampBank(d,hub.design):0,grade=0
    if(ramp){
      const a=atAxis(d-.25,road,x,hub.design),b=atAxis(d+.25,road,x,hub.design)
      grade=Math.atan2(b.y-a.y+(x-auxiliary)*(rampBank(d+.25,hub.design)-rampBank(d-.25,hub.design)),Math.hypot(b.x-a.x,b.z-a.z))
    }
    // Match the bank and longitudinal grade at both tiled-road seams.
    const u=d+approach,v=d-departure
    if(u<72||v>-72){
      const t=u<72?u:v,b=u<72?hub.entry:hub.exit
      if(u<72||road===(hub.chosen?'loop':'main')||road==='west'&&hub.chosen){
        const f=1-Math.abs(t)/72,g=Math.tan(b.gradeAngle)
        cross=b.crossSlope*f*f
        p.y+=(t*g+x*b.crossSlope)*f*f
        grade=Math.atan(g*f*f-(t*g+x*b.crossSlope)*2*f*Math.sign(t)/72)
      }
    }
    return {...p,gradeAngle:grade,crossSlope:cross,bankAngle:Math.atan(cross*Math.cos(grade))}
  }
  function pose(s,x=0,o=0,road){
    const p=point(s,x,road),q=point(o)
    p.x-=q.x;p.y-=q.y;p.z-=q.z
    return p
  }
  function heading(s){return point(s).yaw}
  function step(s,x,distance,delta){
    if(!locate(s))return null
    const d=s-network.current.s
    if(!network.current.chosen||d<=0||d>=join)return Math.sign(distance)*Math.sqrt(Math.max(0,distance**2-delta**2))
    const a=atAxis(d-.5,'loop',x,network.current.design),b=atAxis(d+.5,'loop',x,network.current.design)
    return Math.sign(distance)*Math.sqrt(Math.max(0,distance**2-delta**2))/Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
  }
  function rails(obj){
    const h=locate(obj.s)
    if(!h||obj.opposite)return network.stops?.rails(obj)
    const d=obj.s-h.s
    if(d<0)return [-6.3,8.9+1.65*laneWidthAt(d)]
    if(obj.lane===2&&d<join)return [5.625,10.55]
    if(!h.swapped&&obj.id)return [-6.3,5.625+3.275*blend(d/136)]
    if(h.chosen)return [-6.3,8.9+1.65*laneWidthAt(d)]
    return [-6.3,5.625+3.275*blend(d/136)]
  }
  return network
}
