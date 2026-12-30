import {remoteBays} from './remote-stands.js'
import {arrivalStep,arrivalPending,canStartArrival,startArrival} from './arrival-traffic.js'
// Two departure aircraft on the B parallel taxiway. Positions are nose
// stations in metres. No runway entry without a departure clearance.
import {departureStep} from './departure-traffic.js'
import {sideOf} from './taxiways.js'
const fields=new WeakMap()
export const holdNose=121
export function createTraffic(region,obstacles,barriers){
  const x=-sideOf(region)*116
  const queue=[{id:'OC21',s:532},{id:'MD58',s:825}]
  for(const t of queue)Object.assign(t,{x,turn:0,h:0,vh:0,pitch:0,gear:1,spool:.13,speed:5,parts:[],bounds:[],phase:'taxi'})
  const inbound={id:'BW73',inbound:true,x:0,s:-4200,turn:0,h:250,vh:0,pitch:0,gear:1,spool:0,speed:0,phase:'idle'}
  const createTransfer=()=>[[1.22,4.19,5.1],[6.25,1.46,3.4]].map(([hx,hz,top])=>{
    const body={kind:'vehicle',x:0,z:0,hx,hz,bottom:0,top,active:false}
    const bounds=[Infinity,0,hx,hz]
    obstacles.push(body)
    barriers.push(bounds)
    return {body,bounds}
  })
  const createBelt=()=>Array.from({length:8},()=>{
    const body={kind:'vehicle',x:0,z:0,hx:.75,hz:.75,bottom:0,top:0,active:false}
    const bounds=[Infinity,0,.75,.75]
    obstacles.push(body)
    barriers.push(bounds)
    return {body,bounds}
  })
  const bays=remoteBays.map(b=>({...b,tug:{x:218,speed:0,parts:[]}}))
  const field={createTransfer,createBelt,queue,bays,inbound,slots:[...queue,inbound],order:[...queue],clock:0,side:-sideOf(region),release:0,owner:null}
  fields.set(obstacles,field)
  fields.set(barriers,field)
  return field
}

// Closest approach on a short linear extrapolation. Use a conservative
// envelope around each centre; physical contact uses individual sections.
export function trafficConflict(a,t){
  if(!a.grounded)return false
  const x=t.x-a.x,s=t.s+24-a.s
  const vx=a.vx||0,vs=(a.vs||0)+t.speed
  const closing=x*vx+s*vs
  if(closing<=0)return false
  const time=Math.min(5,closing/(vx*vx+vs*vs))
  return Math.hypot(x-time*vx,s-time*vs)<72
}
export function canRequestArrival(list,a){
  return canStartArrival(fields.get(list),a)
}
export function requestArrival(list,a){
  return startArrival(fields.get(list),a)
}
export function stepTraffic(list,a,dt,walker){
  const field=fields.get(list)
  if(!field||dt<=0)return
  const {order}=field
  a.taxiTraffic=order
  field.clock+=dt
  let previous=null
  a.taxiConflict=''
  field.arriving=arrivalPending(field)
  for(const t of order){
    if(t.inbound){
      if(t.phase==='departed')continue
      arrivalStep(field,a,t,dt,walker)
      if(t.phase!=='parked')syncTrafficShape(t)
      continue
    }
    if(departureStep(field,a,t,dt,walker)){
      if(t.phase==='entry')previous={s:holdNose}
      syncTrafficShape(t)
      continue
    }
    const stop=previous?previous.s+83:holdNose
    const conflict=trafficConflict(a,t)
    const aircraft=a.grounded&&Math.abs(t.x-a.x)<77&&a.s>=t.s-114&&a.s<=t.s+57
    const person=walker&&Math.abs(t.x-walker.x)<23&&-walker.z>=t.s-65&&-walker.z<t.s+48
    if(aircraft||person||conflict)t.delay=1.5
    else t.delay=Math.max(0,(t.delay||0)-dt)
    if(conflict&&!a.taxiConflict)a.taxiConflict=t.id
    const gap=Math.max(0,t.s-stop)
    const limit=a.wet?5.4:7.4
    const desired=t.delay?0:Math.min(limit,Math.sqrt(2*(a.wet?.65:.9)*gap))
    const speed=Math.max(t.speed-(t.delay?1.65:1.1)*dt,Math.min(desired,t.speed+.58*dt))
    const travel=Math.min(gap,speed*dt)
    t.speed=travel/dt
    t.s-=travel
    t.phase=t.delay?'yield':gap<=travel+.001?'hold':'taxi'
    previous=t
    if(!travel)continue
    if(t.geometry)syncTrafficShape(t)
    else{
      for(const p of t.parts)p.z+=travel
      for(const b of t.bounds)b[1]+=travel
    }
  }
  if(field.rejoin){
    order.splice(order.indexOf(field.rejoin),1)
    order.push(field.rejoin)
    field.rejoin=null
  }
}

// Cache local component offsets once. Both player collision modes use
// the same rigid transform, including the two mirrored connector turns.
export function bindTrafficShape(t,parts,barriers){
  t.geometry=parts.map(p=>{
    p.kind='traffic'
    let bounds
    if(p.bottom<1.85){
      bounds=[p.x,p.z,p.hz,p.hx]
      barriers.push(bounds)
    }
    return {p,bounds,x:p.x-t.x,z:p.z+t.s,low:p.bottom,high:p.top}
  })
  if(t.inbound)syncTrafficShape(t)
}
function syncTrafficShape(t){
  if(!t.geometry||t.detached&&t.h>25)return
  const c=Math.cos(t.turn),s=Math.sin(t.turn)
  t.detached=t.h>25
  for(const {p,bounds,x,z,low,high} of t.geometry){
    p.x=t.x+c*x-s*z
    p.z=-t.s+s*x+c*z
    p.angle=Math.PI/2-t.turn
    const height=t.h+(23+z)*Math.sin(t.pitch)
    p.bottom=low+height
    p.top=high+height
    p.active=!t.detached
    if(bounds){
      bounds[0]=p.bottom>1.85?Infinity:p.x
      bounds[1]=p.z
      bounds[2]=Math.abs(c)*p.hz+Math.abs(s)*p.hx
      bounds[3]=Math.abs(c)*p.hx+Math.abs(s)*p.hz
    }
  }
}
