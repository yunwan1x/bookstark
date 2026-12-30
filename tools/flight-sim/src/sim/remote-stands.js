import {transferStep} from './stand-transfer.js'
import {newService,chockTime,serviceStep} from './baggage-service.js'

// Remote bays outside B, on the opposite side from the passenger concourse.
// Follow the main gear round a quarter circle and transform back to the nose.
export const remoteBays=[{id:'R2',s:980},{id:'R1',s:890}]
export const pad={inner:133,outer:231,start:838,end:1050}
const radius=38,arm=23,arc=radius*Math.PI/2,stop=197
const end=arc+stop-arm-116-radius
export function bayPose(side,bay,d){
  const angle=Math.min(Math.PI/2,Math.max(0,d/radius))
  const x=116+radius*(1-Math.cos(angle))+Math.max(0,d-arc)
  const s=bay.s+radius*(1-Math.sin(angle))-Math.min(0,d)
  return {x:side*(x+arm*Math.sin(angle)),s:s-arm*Math.cos(angle),turn:-side*angle}
}
export function bayLine(side,bay){
  const line=[]
  for(let i=0;i<=32;i++){
    const u=i*Math.PI/64
    line.push([side*(116+radius*(1-Math.cos(u))),bay.s+radius*(1-Math.sin(u))])
  }
  line.push([side*(stop-6),bay.s])
  return line
}
function blocked(side,bay,a,w){
  return a.grounded&&side*a.x>143&&side*a.x<313&&Math.abs(a.s-bay.s)<73||
    !!w&&side*w.x>143&&side*w.x<pad.outer&&Math.abs(-w.z-bay.s)<36
}
function receive(t,side,a,w,dt){
  const tug=t.bay.tug
  t.spool*=Math.exp(-dt/2.1)
  if(t.spool>.01)return
  t.spool=0
  t.blocked=blocked(side,t.bay,a,w)
  if(t.phase==='parked'){
    if(t.transfer){
      if(t.transfer.stage==='done')t.blocked=false
      transferStep(t,side,dt)
      return
    }
    const previous=t.service.belt
    serviceStep(t,dt)
    if(t.service.belt===previous)return
    // Eight short sections keep the diagonal belt passable on either side.
    for(const [i,section] of t.beltSections.entries()){
      const u=(i+.5)/8
      const {body,bounds}=section
      body.active=i/8<t.service.belt
      body.x=side*(194.6-6.8*u)
      body.z=-t.s-8.12+6.4*u
      body.top=.9+2.62*u
      bounds[0]=body.active?body.x:Infinity
      bounds[1]=body.z
    }
    return
  }
  if(t.service.crew<chockTime){
    t.phase='chocking'
    if(!t.blocked)t.service.crew=Math.min(chockTime,t.service.crew+dt)
    t.service.chocked=t.service.crew>=10
    return
  }
  t.phase='unloading'
  const gap=tug.x-190
  const target=t.blocked?0:Math.min(2.4,Math.sqrt(1.5*gap))
  tug.speed+=Math.max(-1.8*dt,Math.min(.75*dt,target-tug.speed))
  tug.x-=Math.min(gap,tug.speed*dt)
  for(const {body,bounds,offset} of tug.parts){
    body.x=bounds[0]=side*(tug.x+offset)
  }
  if(tug.x===190){
    tug.speed=0
    t.phase='parked'
  }
}
export function taxiIn(field,a,t,dt,w){
  const side=field.side
  if(t.service){
    receive(t,side,a,w,dt)
    return
  }
  if(!t.bay){
    t.bay=field.bays.find(b=>!blocked(side,b,a,w))
    if(t.bay)t.distance=t.bay.s+radius-arm-t.s
  }
  const bay=t.bay
  const forward=t.s-(a.wet?39:55)
  const player=a.grounded&&Math.abs(a.x-side*116)<72&&a.s>forward-50&&a.s<t.s+60
  const person=w&&Math.abs(w.x-side*116)<26&&-w.z>forward&&-w.z<t.s+48
  t.blocked=!bay||blocked(side,bay,a,w)||player||!!person
  if(t.blocked)a.taxiConflict=t.id
  const target=t.blocked?0:Math.min(a.wet?6:8,Math.sqrt(9+1.45*Math.max(0,-t.distance)),
    Math.sqrt(1.25*(end-t.distance)))
  t.speed+=Math.max(-(t.blocked?1.7:.95)*dt,Math.min(.62*dt,target-t.speed))
  if(!bay){t.s-=t.speed*dt;return}
  t.distance=Math.min(end,t.distance+t.speed*dt)
  Object.assign(t,bayPose(side,bay,t.distance))
  if(t.distance>=0)t.phase='docking'
  if(t.distance===end){
    t.transferBodies=field.createTransfer()
    t.beltSections=field.createBelt()
    t.service=newService()
    t.phase='shutdown'
    t.speed=0
  }
}
