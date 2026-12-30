// One optional arrival per airport session. Heights refer to main wheels.
// Use an IAS target and local density, then subtract runway headwind.
import {taxiIn} from './remote-stands.js'
import {airColumn,clamp} from './aero.js'
import {surfaceWind,layerWind,gustField} from './wind.js'
import {recovery,clearAhead} from './departure-traffic.js'

const slope=Math.tan(Math.PI/60),arm=23
const flareStart=90,flareLength=340
const flareHeight=15-slope*flareStart
// The arrival is not at the parked player's position. Sample its own
// air column, wind layer and gust packet before solving the wind triangle.
export function finalFlow(a,h,s,time){
  const {density}=airColumn(a,a.region.elevation+h)
  const layer=a.windLayer?layerWind(a.windLayer,h):surfaceWind(a)
  const gust=a.gust?gustField({gust:a.gust,h,s,time,x:0,yaw:0}):null
  const head=layer.head+(gust?.head??0),cross=layer.cross+(gust?.cross??0)
  const tas=70*Math.sqrt(1.225/density)
  const forward=Math.sqrt(Math.max(1,tas*tas-cross*cross))
  const u=clamp(h/18,0,1)
  return {speed:clamp(forward-head,52,85),crab:-Math.atan2(cross,forward)*u*u*(3-2*u)}
}
function align(field,t,crab){
  t.turn=field.side*Math.PI+crab
  t.x=arm*Math.sin(crab)
}
export function canStartArrival(field,a){
  return field?.inbound.phase==='idle'&&a.grounded&&a.system?.parking&&Math.abs(a.x)>230
}
export function startArrival(field,a){
  if(!canStartArrival(field,a))return false
  const t=field.inbound
  const h=15+4200*slope,{speed,crab}=finalFlow(a,h,a.region.threshold-4200,field.clock)
  Object.assign(t,{phase:'final',turn:field.side*Math.PI,pitch:.04,spool:.42,
    h,speed,vh:-speed*slope,s:a.region.threshold-4200+arm})
  align(field,t,crab)
  field.order.unshift(t)
  return true
}
export function arrivalPending(field){
  const t=field.inbound
  return t.phase!=='idle'&&!t.clear
}
function missed(field,a,t,dt){
  t.spool+=(1-t.spool)*(-Math.expm1(-dt/2))
  t.pitch=Math.min(.17,t.pitch+.045*dt)
  t.speed=Math.min(105,t.speed+1.8*t.spool*dt)
  t.vh=Math.min(11,t.vh+dt*(.6+2*t.spool))
  t.h=Math.max(0,t.h+t.vh*dt)
  if(t.vh>0&&t.h>12)t.gear=Math.max(0,t.gear-dt/7)
  t.s+=t.speed*dt
  if(!t.clear&&t.s>a.region.length+350){
    t.clear=true
    field.release=Math.max(field.release,field.clock+20)
  }
  if(t.s>22000)t.phase='departed'
}
export function arrivalStep(field,a,t,dt,walker){
  const clear=clearAhead(a,walker)
  if(t.phase==='vacating'){
    recovery(field,a,t,dt,walker,clear)
    return
  }
  if(t.phase==='pullup'){
    missed(field,a,t,dt)
    return
  }
  if(t.clear||t.phase==='inboundTaxi'){
    taxiIn(field,a,t,dt,walker)
    return
  }
  if(t.phase==='rollout'){
    t.pitch=Math.max(0,t.pitch-.024*dt)
    t.spool+=(.13-t.spool)*(-Math.expm1(-dt/1.4))
    const limit=a.wet?6:8
    const brake=a.wet?1.65:2.15
    t.speed=Math.max(limit,t.speed-brake*dt)
    t.s+=t.speed*dt
    if(!clear)a.taxiConflict=t.id
    if(t.speed<=limit){
      t.phase='stopped'
      t.wait=8
      recovery(field,a,t,dt,walker,clear)
    }
    return
  }
  if(t.phase==='stopped'){
    t.speed=Math.max(0,t.speed-1.6*dt)
    t.s+=t.speed*dt
    recovery(field,a,t,dt,walker,clear)
    return
  }
  const threshold=a.region.threshold
  // Never displace the occupant. Once on short final, keep checking for
  // a fresh incursion through the flare, down to the last metre.
  if(t.s-arm>=threshold-2400){
    if(t.h>1&&(field.owner&&field.owner!==t||!clear||!a.grounded||field.clock<field.release)){
      if(field.owner===t)field.owner=null
      t.phase='pullup'
      missed(field,a,t,dt)
      return
    }
    field.owner=t
    if(t.phase==='final')t.phase='cleared'
  }
  const flow=finalFlow(a,t.h,t.s-arm,field.clock)
  t.speed+=clamp(flow.speed-t.speed,-dt,dt)
  align(field,t,flow.crab)
  t.s+=t.speed*dt
  const distance=t.s-arm-threshold
  const u=clamp((distance-flareStart)/flareLength,0,1)
  // Quadratic meets the 3 degree path with continuous vertical speed.
  const height=u?flareHeight*(1-u*u)-slope*flareLength*u*(1-u):15-distance*slope
  t.vh=(height-t.h)/dt
  t.h=height
  if(u){
    t.phase='flare'
    t.pitch=.04+.045*u
    t.spool=.42-.29*u
  }
  if(u===1){align(field,t,0);t.phase='rollout';t.vh=0}
}
