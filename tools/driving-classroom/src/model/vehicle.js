import {shellGap,stopGap} from './contact.js'
// Right handed, metres. Origin on the ground below the centre of the rear axle.
// In vehicle space +X right, +Y up, nose -Z. A positive heading turns right.
export const rad=Math.PI/180
export const deg=180/Math.PI
export const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n))
export const lerp=(a,b,t)=>a+(b-a)*t
export const ease=t=>(t=clamp(t),t*t*(3-2*t))
export const FPS=30
export const cars={
  b17:{id:'b17',name:'轩逸 B17',width:1.760,height:1.495,wb:2.700,front:.895,rear:1.015,tf:1.540,tr:1.540,tire:.195,unloaded:.319,radius:.313,ratio:15.0,lock:540},
  golf:{id:'golf',name:'Golf 8',width:1.788,height:1.471,wb:2.631,front:.884,rear:.781,tf:1.535,tr:1.510,tire:.205,radius:.309,ratio:14.6,lock:520}
}
export function local(p,x,z,y=0) {
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  if(p.pitch){
    const a=Math.cos(p.pitch),b=Math.sin(p.pitch),depth=a*z+b*y
    return [p.x+c*x-s*depth,p.y+a*y-b*z,p.z+s*x+c*depth]
  }
  return [p.x+c*x-s*z,y+(p.y||0),p.z+s*x+c*z]
}
export function inverse(p,[x,y,z]) {
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  const depth=-s*(x-p.x)+c*(z-p.z),height=y-(p.y||0)
  if(p.pitch){
    const a=Math.cos(p.pitch),b=Math.sin(p.pitch)
    return [c*(x-p.x)+s*(z-p.z),a*height+b*depth,a*depth-b*height]
  }
  return [c*(x-p.x)+s*(z-p.z),height,depth]
}
export function steering(car,rack) {
  const k=Math.tan(clamp(rack,-car.lock,car.lock)*rad/car.ratio)/car.wb
  const l=1+k*car.tf/2,r=1-k*car.tf/2,b=k*car.wb
  return {k,front:[Math.atan2(b,l),Math.atan2(b,r)],
    speed:[Math.hypot(l,b),Math.hypot(r,b),1+k*car.tr/2,1-k*car.tr/2]}
}
export function move(p,car,rack,ds) {
  const {k,speed}=steering(car,rack),d=ds*k,h=d/2
  const chord=ds*(Math.abs(h)<1e-7?1-h*h/6:Math.sin(h)/h)
  p.x+=chord*Math.sin(p.yaw+h)
  p.z-=chord*Math.cos(p.yaw+h)
  p.yaw+=d
  if(p.roll)for(let i=0;i<4;i++)p.roll[i]-=ds*speed[i]/car.radius
  return p
}
export function tyres(p,car) {
  if(p.contacts)return p.contacts
  return [[-car.tf/2,-car.wb],[car.tf/2,-car.wb],[-car.tr/2,0],[car.tr/2,0]].map(([x,z])=>local(p,x,z))
}
export function outline(p,c){
  const w=c.width/2, f=-c.wb-c.front, b=c.rear
  return [local(p,-w,f),local(p,w,f),local(p,w,b),local(p,-w,b)]
}
export const rectangle=(x,z,w,l,yaw=0)=>outline({x,z,yaw},{width:w,wb:0,front:l/2,rear:l/2})
export function obstacle(o) {
  const c=cars[o.car]
  return rectangle(o.x,o.z,c?.width??o.w,c?c.front+c.wb+c.rear:o.l,o.yaw||0)
}
// Euclidean distance between two oriented rectangles, including containment
// and side/side crossings. Negative values give SAT penetration depth.
function project(v,x,z){
  let a=Infinity,b=-Infinity
  for(const p of v){const d=p[0]*x+p[2]*z;a=Math.min(a,d);b=Math.max(b,d)}
  return [a,b]
}
export function distance(a,b) {
  let sep=-Infinity
  for(const r of [a,b])for(let i=0;i<2;i++){
    const v=r[i],w=r[i+1],sx=w[0]-v[0],sz=w[2]-v[2],l=Math.hypot(sx,sz)
    const [u,V]=project(a,sx/l,sz/l),[x,y]=project(b,sx/l,sz/l)
    sep=Math.max(sep,x-V,u-y)
  }
  let d2=Infinity,from,to
  for(let j=0;j<2;j++){
    const p=j?b:a,q=j?a:b
    for(const v of p)for(let k=0;k<4;k++){
      const o=q[k],w=q[(k+1)%4],dx=w[0]-o[0],dz=w[2]-o[2]
      const t=clamp(((v[0]-o[0])*dx+(v[2]-o[2])*dz)/(dx*dx+dz*dz))
      const x=o[0]+dx*t,z=o[2]+dz*t,g=(v[0]-x)**2+(v[2]-z)**2
      if(g<d2){d2=g;const point=[x,0,z];from=j?point:v;to=j?v:point}
    }
  }
  return {d:sep<=0?sep:Math.sqrt(d2),from,to}
}
// At the height of a low wheel stop, only the tyre can contact it. The
// horizontal section is the chord of a loaded tyre at the top of the stop.
// Use the complete section as a conservative rectangle for rounded edges.
export function tyreSections(p,car,h){
  const r=car.unloaded??car.radius
  const chord=2*Math.sqrt(Math.max(0,r*r-Math.max(0,car.radius-h)**2))
  return tyres(p,car).map(([x,,z],i)=>rectangle(x,z,car.tire,chord,p.yaw+(p.front?.[i]||0)))
}
export function gaps(p,car,objects){
  const shape=outline(p,car),sections=new Map(),wheels=tyres(p,car),result=[]
  for(const o of objects){
    if(o.solid===false)continue
    if(o.kind==='limit'){
      // The near edge of a painted stop line is a signed reference, not
      // a solid obstacle. Retain negative values after crossing the line.
      const a=shape[0],b=shape[1],k=o.z+o.l/2
      const from=[(a[0]+b[0])/2,a[1],(a[2]+b[2])/2]
      result.push({id:o.id,d:from[2]-k,from,to:[from[0],0,k]})
    }else if(o.kind==='pier'&&car.id==='b17'){
      const body=distance(shape,obstacle(o))
      const right=shellGap(p,o,'right'),left=shellGap(p,o,'left')
      const near=left.d<right.d?left:right
      const part=near.d<body.d?(near===left?'左外镜':'右外镜'):'车身外接框'
      result.push({...near.d<body.d?near:body,id:o.id,part,body:body.d,mirror:near.d})
    }else if(o.kind==='mirror')result.push(shellGap(p,o))
    else if(o.kind==='stop'&&car.id==='b17'&&o.profile==='garage')result.push(stopGap(wheels,p,o))
    else if(o.kind==='stop'){
      if(!sections.has(o.h))sections.set(o.h,tyreSections(p,car,o.h))
      const q=obstacle(o)
      let best
      const radius=Math.hypot(car.unloaded??car.radius,car.tire/2)
      for(const [wheel,w] of sections.get(o.h).entries()){
        if(o.wheel!=null&&o.wheel!==wheel)continue
        // Lower bound eliminates outlying wheels without skipping a contact.
        const dx=Math.max(0,Math.abs((w[0][0]+w[2][0])/2-o.x)-radius)
        const dz=Math.max(0,Math.abs((w[0][2]+w[2][2])/2-o.z)-radius)
        if(best&&Math.hypot(dx,dz)>Math.max(0,best.d)+Math.hypot(o.w,o.l)/2)continue
        const g=distance(w,q)
        if(o.profile==='curb')g.from[1]=g.to[1]=o.h
        if(!best||g.d<best.d)best={id:o.id,...g,wheel}
      }
      if(best)result.push(best)
    }else result.push({id:o.id,...distance(shape,obstacle(o))})
  }
  return result.sort((a,b)=>a.d-b.d)
}
