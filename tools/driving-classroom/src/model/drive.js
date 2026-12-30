import {cars,clamp,ease,lerp,FPS,move,steering,gaps} from './vehicle.js'
export function motion(total,start,end,ramp=1.25) {
  const v=total/(end-start-ramp)
  const at=t=>t<start?0:t>=end?total:t<start+ramp?v*(t-start)**2/(2*ramp):
    t>end-ramp?total-v*(end-t)**2/(2*ramp):v*(t-start-ramp/2)
  return {at,time:s=>s<=0?start:s>=total?end:s<v*ramp/2?start+Math.sqrt(2*s*ramp/v):
    s>total-v*ramp/2?end-Math.sqrt(2*(total-s)*ramp/v):start+s/v+ramp/2}
}
// Solve the length of a constant-rack arc with smooth turn-in and unwind.
// The cumulative heading is independent of playback speed and source FPS.
export function arc(car,angle,radius,ramp) {
  const peak=Math.atan(car.wb/radius)*car.ratio*180/Math.PI*Math.sign(angle)
  if(Math.abs(peak)>car.lock)throw Error('rack travel exceeded')
  let delta=0
  const n=500
  for(let i=0;i<n;i++)delta+=Math.abs(steering(car,peak*ease((i+.5)/n)).k)*2*ramp/n
  const length=2*ramp+(Math.abs(angle)-delta)*radius
  if(length<2*ramp)throw Error('arc too short')
  const rack=d=>peak*ease(Math.min(d,length-d)/ramp)
  const p={x:0,z:0,yaw:0}
  const steps=Math.ceil(length/.003)
  for(let i=0;i<steps;i++)move(p,car,rack((i+.5)*length/steps),length/steps)
  return {length,rack,peak,displacement:p,ramp}
}
// Stop a parking demonstration at the first geometric contact. This is a
// limit of a kinematic prediction, not a simulation of riding over a barrier.
function atContact(a,b,car,objects,spec){
  const target=b.gaps[0].id
  const nearby=objects.filter(o=>o.id===target||b.gaps.find(g=>g.id===o.id)?.d<=0)
  const between=(v,w,u)=>v.map((x,j)=>lerp(x,w[j],u))
  const state=u=>({
    ...b,...(spec.traffic?{traffic:spec.traffic(lerp(a.t,b.t,u))}:{}),x:lerp(a.x,b.x,u),z:lerp(a.z,b.z,u),yaw:lerp(a.yaw,b.yaw,u),
    s:lerp(a.s,b.s,u),wheel:lerp(a.wheel,b.wheel,u),roll:between(a.roll,b.roll,u),
    front:between(a.front,b.front,u),brake:1,gas:0,speed:0
  })
  let low=0,high=1
  for(let j=0;j<19;j++){
    const mid=(low+high)/2
    const pose=state(mid)
    const at=spec.traffic?spec.obstacles(pose):nearby
    if(gaps(pose,car,at)[0].d>0)low=mid
    else high=mid
  }
  const stopped=state(low)
  stopped.gaps=gaps(stopped,car,spec.traffic?spec.obstacles(stopped):objects)
  return stopped
}
// A lesson can be solved in small batches while the user watches the
// baseline. The synchronous exporter consumes exactly the same generator.
export function finish(task){
  let step=task.next()
  while(!step.done)step=task.next()
  return step.value
}
export const timeline=spec=>finish(solve(spec))
export function* solve(spec) {
  const c=cars[spec.car],p={...spec.start,roll:[0,0,0,0]}
  const frames=[],min={},n=Math.round(spec.duration*FPS)
  const dynamics=spec.dynamics?.(c,p,spec.drive)
  let traveled=0,prev=spec.drive(0),contact=null
  for(let i=0;i<=n;i++){
    if(i&&!(i%3))yield
    const t=i/FPS,state=spec.drive(t),step=state.at-prev.at
    if(contact){
      const held=frames[contact.i]
      frames.push({...held,i,t})
      continue
    }
    if(dynamics&&i){
      dynamics.frame(p,i)
      traveled=p.traveled
    }else if(i!==0){
      const sub=Math.max(3,Math.ceil(Math.abs(step)/.03))
      for(let j=0;j<sub;j++){
        const tb=(i-1+(j+1)/sub)/FPS,ta=(i-1+j/sub)/FPS
        move(p,c,spec.drive((ta+tb)/2).wheel,spec.drive(tb).at-spec.drive(ta).at)
      }
      traveled+=Math.abs(step)
    }
    const speed=p.speed??state.u??(spec.drive(t+.001).at-spec.drive(t-.001).at)/.002
    const wheel=state.wheel
    const pose=spec.pose?.(p,state,t)??p
    let f={...pose,roll:[...pose.roll],i,t,s:traveled,speed,wheel,front:steering(c,wheel).front,
      gear:state.gear,brake:state.brake??clamp(1-Math.abs(speed)/.46),gas:state.gas??0,
      ...spec.animate?.(t,pose,state)}
    if(spec.traffic)f.traffic=spec.traffic(t)
    const objects=spec.obstacles(f)
    const before=frames[i-1]
    const still=spec.staticObstacles&&before&&before.x===f.x&&before.z===f.z&&before.yaw===f.yaw&&before.wheel===wheel
    f.gaps=still?before.gaps:gaps(f,c,objects)
    if(spec.stopAtContact&&f.gaps[0]?.d<=0){
      if(i)f=atContact(frames[i-1],f,c,objects,spec)
      const hit=f.gaps[0],o=objects.find(o=>o.id===hit.id)
      // A grazing shoulder can be less than 1 mm from a block but
      // travel several mm before reaching it. Only combine the second
      // tyre if the same movement would reach that block within 1 mm.
      const adjacent=objects.filter(v=>o.kind==='stop'&&v.kind==='stop'&&
        f.gaps.some(g=>g.id===v.id&&g.d<=.001&&g.d>.000001))
      const witness={...f,roll:[...f.roll]}
      move(witness,c,f.wheel,Math.sign(step)*.001)
      const close=adjacent.length?gaps(witness,c,adjacent):[]
      const touches=f.gaps.filter(g=>g.d<=.000001||close.some(a=>a.id===g.id&&a.wheel===g.wheel&&a.d<=0))
        .map(g=>({id:g.id,wheel:g.wheel}))
      const bothRear=[2,3].every(j=>touches.some(h=>h.wheel===j))
      contact={i,id:o.id,part:hit.part,label:bothRear?'两侧挡轮器':o.label,wheel:hit.wheel,bothRear,touches,s:f.s,kind:o.kind||'body'}
      f.contact=contact
    }
    for(const g of f.gaps)if(!min[g.id]||min[g.id].d>g.d)min[g.id]={...g,i}
    frames.push(f)
    prev=state
  }
  const eventIndex=Object.fromEntries(spec.events.map(e=>[e.id,Math.round(e.t*FPS)]))
  return {...spec,frames,min,eventIndex,car:c,contact,last:n}
}
export function align(origin,target,i,mode='distance'){
  if(mode==='time')return Math.min(i,target.last)
  if(mode==='event'){
    const b=target.eventIndex
    // An early merge can skip the entire waiting section. Interpolate
    // between landmarks that actually exist on both time lines.
    const a=origin.events.filter(e=>b[e.id]!=null)
    const e=a.findLastIndex(e=>origin.eventIndex[e.id]<=i)
    const id=a[Math.max(0,e)].id,mid=origin.eventIndex[id]
    if(b[id]==null)return Math.min(i,target.last)
    const next=a[e+1]?.id
    const at=origin.eventIndex[next]??origin.last,bt=b[next]??target.last
    return clamp(Math.round(b[id]+(i-mid)*(bt-b[id])/Math.max(1,at-mid)),0,target.last)
  }
  const s=origin.frames[i].s
  if(target.contact&&s>=target.contact.s)return target.contact.i
  if(Math.abs(target.frames[Math.min(i,target.last)].s-s)<1e-6)return Math.min(i,target.last)
  let l=0,r=target.last
  while(l<r){const m=(l+r)>>1;if(target.frames[m].s<s)l=m+1;else r=m}
  return l>0&&s-target.frames[l-1].s<target.frames[l].s-s?l-1:l
}
