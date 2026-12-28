import {offset} from '../city/geom.js'

// Only a real continuation can carry a line across an apron. Do not
// connect a toll exit in reverse or paint a phantom road into a T.
function continuation(node){
  if(node.through){
    const {road,s}=node.through
    return {a:road,b:road,yaw:road.pose(s).yaw,turn:0}
  }
  const roads=node.edges.filter(e=>!e.road.oneWay&&e.road.id!=='ramp')
  for(const a of roads)for(const b of roads){
    if(a===b)continue
    const axis=e=>e.road.pose(e.sign>0?0:e.road.length).yaw+(e.sign<0?Math.PI:0)
    const yaw=axis(a)+Math.PI,angle=axis(b)-yaw
    if(Math.cos(angle)>.93)return {a:a.road,b:b.road,yaw,turn:0}
    if(node.arms.size===2&&Math.abs(Math.sin(angle))>.93)
      return {a:a.road,b:b.road,yaw,turn:Math.sign(Math.sin(angle))}
  }
}

const white=0xd6d6cd,amber=0xe6b341
export function junctionPaint(b,node){
  const link=continuation(node)
  if(!link)return
  const {a,b:exit,yaw,turn}=link,h=node.half
  if(a.oneWay||a.width<7||exit.width<7||a.lot||exit.lot)return
  const origin={...node,yaw}
  // Tangent arcs at a bend, a short taper between two unequal widths.
  // The endpoints match roadSlice's exact lane survey.
  function point(u,x,y,height){
    if(!turn)return offset(origin,x+(y-x)*u,height,(2*u-1)*h)
    const rad=u*Math.PI/2
    return offset(origin,turn*h+(x-turn*h)*Math.cos(rad),height,-h+(h-turn*y)*Math.sin(rad))
  }
  function band(x,y,w,c,dashed,depth=.014){
    const length=turn?(h-turn*(x+y)/2)*Math.PI/2:h*2
    const count=dashed?Math.max(1,Math.round(length/3.35)):1
    for(let i=0;i<count;i++){
      const first=(i+(dashed?.21:0))/count,last=(i+(dashed?.79:1))/count
      const n=turn?Math.ceil((last-first)*24):1
      for(let k=0;k<n;k++){
        const lo=first+(last-first)*k/n,hi=first+(last-first)*(k+1)/n
        const q=(u,v)=>point(u,x+w*.5*v,y+w*.5*v,depth)
        b.quad('paint',q(lo,-1),q(lo,1),q(hi,1),q(hi,-1),c)
      }
    }
  }
  const multi=a.lanes>1&&exit.lanes>1
  if(turn&&multi)for(const side of [-1,1])band(side*.135,side*.135,.115,amber,false)
  else band(0,0,.12,amber,!turn)
  for(const side of [-1,1]){
    if(multi)band(side*a.width/4,side*exit.width/4,.14,white,true)
    const arm=Math.round((yaw+side*Math.PI/2)*2/Math.PI+8)%4
    const open=!turn&&node.arms.has(arm)
    if(!open&&a.cycle&&exit.cycle){
      band(side*(a.width/2+.87),side*(exit.width/2+.87),1.66,0xab604c,false,.005)
    }
    if(!open||multi)band(side*(a.width/2-.21),side*(exit.width/2-.21),.112,white,open)
  }
}
