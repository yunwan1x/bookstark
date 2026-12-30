import {Vector3} from 'three'
import {cars,clamp,ease,local} from '../model/vehicle.js'

// All distances are metres in the same world as the garage mesh. The
// helper moves only the inspection camera. Driver and mirrors never use it.
export function garageEnvelope(course,background){
  const solids=[]
  const place=({x,z,w,l,h,yaw=0})=>solids.push({
    x,z,w:w*.5,l:l*.5,radius:Math.hypot(w*.5+.145,l*.5+.145),h,cs:Math.cos(yaw),sn:Math.sin(yaw)
  })
  for(const o of [...course.objects,...background]){
    if(o.moving)continue
    if(o.car){
      const c=cars[o.car]
      place({...o,w:c.width,l:c.wb+c.front+c.rear,h:c.height})
    }else if(o.h>.5&&o.w&&o.l&&o.id!=='wall')place(o)
  }
  if(course.outdoor){
    for(const o of course.cameraSolids||[])place(o)
    return {solids,west:-120,east:120,front:-160,rear:160,...course.outdoor.limits,course,plan:null}
  }
  for(let i=-4;i<=4;i++){
    const x=3.96+i*7.92
    place({x,z:i===0?-.265:.36,w:.54,l:.685,h:3.55})
    if(i!==0&&i!==-1)place({x,z:-5.84,w:.54,l:.685,h:3.55})
    if(i%2===0)place({x:x-1.38,z:5.462,w:.83,l:.266,h:1.72})
  }
  return {solids,west:-27.2,east:27.2,front:-11.09,rear:5.46,course,plan:null}
}

// If an obstruction sits just behind the camera, it should not push the
// camera over the roof. For each padded box only its near-facing sides
// can be first along a ray. Cover these edges in short polar intervals.
// The closest point on each segment bounds EVERY ray in that interval,
// including a ray tangent to a corner, without marching along a boom.
const tau=2*Math.PI
function wraps(x){return x-tau*Math.round(x/tau)}
function horizon(at,room,max,yaw,traffic){
  const arcs=[]
  function face(a,b,c,side,offset,h){
    const count=Math.max(1,Math.ceil((c-b)/.92)),stride=(c-b)/count
    const direction=k=>(side?Math.atan2(a,k):Math.atan2(k,a))-offset
    for(let i=0;i<count;i++){
      const p=b+stride*i,q=p+stride,r=Math.hypot(a,clamp(0,p,q))
      if(r>=max)continue
      const start=direction(p),half=wraps(direction(q)-start)*.5
      const centre=wraps(start+half),span=Math.abs(half)
      // Close inspection allows a shorter arm beside the doors than at
      // either bumper. Bound this minimum over the whole arc. Using the
      // cursor's instantaneous angle here creates a jump when r is exactly
      // the extension required to stay outside the car.
      const nose=Math.abs(wraps(centre+yaw))
      const offset=Math.max(0,Math.min(nose,Math.PI-nose)-span)
      const end=2.38+1.05*Math.cos(offset)**4
      arcs.push(r,Math.atan2(h,r),centre,span,end)
    }
  }
  const extra=traffic?.map(a=>{
    const c=cars[a.car],w=c.width/2,l=(c.front+c.wb+c.rear)/2
    return {x:a.x,z:a.z,w,l,radius:Math.hypot(w+.145,l+.145),h:c.height,cs:Math.cos(a.yaw),sn:Math.sin(a.yaw)}
  })
  for(const o of extra?room.solids.concat(extra):room.solids){
    const ox=at.x-o.x,oz=at.z-o.z
    // Long fences can be near the car even when their centre is far away.
    if(ox*ox+oz*oz>(max+o.radius)**2)continue
    const u=ox*o.cs+oz*o.sn,v=oz*o.cs-ox*o.sn
    const w=o.w+.145,l=o.l+.145
    const h=o.h+.18-at.y
    const yaw=Math.atan2(o.sn,o.cs)
    if(Math.abs(u)>w)face(Math.sign(u)*w-u,-l-v,l-v,true,yaw,h)
    if(Math.abs(v)>l)face(Math.sign(v)*l-v,-w-u,w-u,false,yaw,h)
  }
  for(const x of [room.west-at.x,room.east-at.x])if(Math.abs(x)<max)face(x,-max,max,true,0,Infinity)
  for(const z of [room.front-at.z,room.rear-at.z])if(Math.abs(z)<max)face(z,-max,max,false,0,Infinity)
  return new Float64Array(arcs)
}

// When the full length is not available, pull back the arm by up to
// one metre. For a blocker closer than the short arm we can either look
// over it, or make the horizontal projection stop before its near face.
// The greater of the bounds across obstacles works in both cases.
function clearance(arcs,f,angle,elevation,distance){
  const end=2.38+1.05*Math.cos(angle+f.yaw)**4
  const d=Math.max(distance,end),preferred=d-Math.min(1.04,d*.18)
  const capacity=d-Math.max(end,preferred)
  let pitch=elevation,shrink=0
  for(let i=0;i<arcs.length;i+=5){
    const r=arcs[i],above=arcs[i+1]
    if(r>=Math.max(d,arcs[i+4])+.19||above<elevation-.09)continue
    const gap=Math.max(0,Math.abs(wraps(angle-arcs[i+2]))-arcs[i+3])
    if(gap>1.6)continue
    // Gradually meet the protected pitch before crossing a box edge.
    const delta=1.14*(gap<.1?5*gap*gap:gap-.05)
    const short=Math.max(arcs[i+4],distance-Math.min(1.04,distance*.18))
    // The circular boundary is vertical at tangency. Continue its
    // concave graph along a tangent for the last 8 cm of extension.
    // This is an upper bound and it also softens the mouse-wheel zoom.
    if(r<short+.19){
      const base=r+.08
      const tangent=short<base?Math.acos(r/base)+(short-base)*r/(base*Math.sqrt(base*base-r*r)):Math.acos(r/short)
      pitch=Math.max(pitch,Math.min(above,tangent)-delta)
    }
    if(capacity&&r<d&&gap<.46){
      const amount=Math.min(capacity,d-r)
      const rolloff=ease((above+.09-elevation)/.09)
      shrink=Math.max(shrink,amount*rolloff*ease(1-gap/.46))
    }
  }
  return {pitch,shrink,d,capacity}
}

// Dilate then average over equal radii. Each term in the average is
// at least as high as the required value on the centre frame, even
// when reversing or jumping across a peak in the clearance profile.
function smooth(values,rate){
  const half=10,last=values.length-1,wide=new Float64Array(values.length)
  for(let i=1;i<=last;i++)values[i]=Math.max(values[i],values[i-1]-rate)
  for(let i=last-1;i>=0;i--)values[i]=Math.max(values[i],values[i+1]-rate)
  for(let i=0;i<=last;i++){
    let high=values[i]
    for(let j=Math.max(0,i-half);j<=Math.min(last,i+half);j++)high=Math.max(high,values[j])
    wide[i]=high
  }
  for(let i=0;i<=last;i++){
    let sum=0
    for(let j=i-half;j<=i+half;j++)sum+=wide[clamp(j,0,last)]
    values[i]=sum/(2*half+1)
  }
}
function plan(room,angle,elevation,distance){
  const frames=room.course.frames
  const angles=new Float64Array(frames.length),pull=new Float64Array(frames.length)
  const at=new Vector3()
  const limit=distance<=7?7:15
  if(!room.arcs||room.limit<limit){
    room.limit=limit
    room.arcs=frames.map(f=>horizon(at.fromArray(local(f,0,-1.22,.68)),room,limit,f.yaw,f.traffic))
  }
  for(let i=0;i<frames.length;i++){
    const {pitch,shrink}=clearance(room.arcs[i],frames[i],angle,elevation,distance)
    angles[i]=pitch;pull[i]=shrink
  }
  smooth(angles,.0098);smooth(pull,.021)
  return {angle,elevation,distance,angles,pull}
}
export function boom(f,at,angle,elevation,distance,room){
  let profile=room.plan
  if(!profile||profile.angle!==angle||profile.elevation!==elevation||profile.distance!==distance){
    profile=room.plan=plan(room,angle,elevation,distance)
  }
  const base=room.course.frames[f.i]===f
  const {pitch,shrink,d,capacity}=clearance(base?room.arcs[f.i]:horizon(at,room,room.limit,f.yaw,f.traffic),f,angle,elevation,distance)
  const alpha=base?profile.angles[f.i]:pitch
  const length=d-Math.min(capacity,base?profile.pull[f.i]:shrink)
  const horizontal=length*Math.cos(alpha)
  const pos=at.clone()
  pos.x+=horizontal*Math.sin(angle);pos.y+=length*Math.sin(alpha);pos.z+=horizontal*Math.cos(angle)
  return {pos,cut:pos.y>2.78,lifted:Math.abs(alpha-elevation)>.025||Math.abs(length-distance)>.05,scale:d/length}
}
