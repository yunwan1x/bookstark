import {atStand} from './runway.js'
import {feet} from './aero.js'
import {headingOf} from './guidance.js'
import {rad,regions} from './regions.js'

// Per-aircraft data stays outside the force model. One time unit is a 120 Hz
// physics tick. Local positions are runway decimetres. Inter-airport logs
// use longitude/latitude in microdegrees, true heading and MSL altitude.
// Neither coordinate nor icon orientation depends on the active airport.
const buffers=new WeakMap(),limit=768
export const phases=['机位','推出','滑行','起飞滑跑','爬升','平飞','下降','进近','接地','滑回','复飞','中断起飞','关车']
const round=Math.round
function phase(a){
  const g=a.ground
  if(a.touch)return 8
  if(a.grounded){
    if(g.tug)return 1
    if(g.rejected)return 11
    if(a.journey?.phase==='off'||a.journey?.phase==='done')return 12
    if(g.afterLanding){
      const s=a.system
      if(s.parking&&atStand(a))return g.sequence||s.start.some(Boolean)||s.idle.some(Boolean)?0:12
      return 9
    }
    if(a.journey&&!g.pushed)return 0
    return g.taxi?2:3
  }
  if(a.ap.vertical==='GA')return 10
  if(a.ap.mode==='TO'&&a.h<20&&a.vh>=0)return 4
  if(a.ap.mode==='APP'||a.arrival&&!a.missed)return 7
  return a.vh>1.5?4:a.vh< -1.5?6:5
}
function point(a,t,p){
  // Ground contact has already zeroed (or rebounded) the vertical speed.
  const rate=a.touch?.time===a.time?a.touch.rate:a.vh
  const altitude=a.route?a.h+a.region.elevation:a.h
  const pnt=[t,round(a.x*10),round(a.s*10),round(altitude*feet),round(a.air.ias),
    round(headingOf(a))%360,p,round(rate*feet*60),round(a.bank/rad*10)]
  if(a.route){
    pnt[1]=round(a.route.lon*1e6)
    pnt[2]=round(a.route.lat*1e6)
    pnt.push((round(a.region.bearing+a.yaw/rad)%360+360)%360)
  }
  return pnt
}
function thin(buf){
  const src=buf.points
  // Preserve the first sample of each flight phase, and the endpoints.
  // Even unbounded repeated phase changes cannot grow the saved record.
  const keep=p=>[3,8,9,10,11].includes(p)
  const pinned=(p,i)=>!i||i===src.length-1||p===buf.handoff
  let next=src.filter((p,i)=>pinned(p,i)||i%2===0||p[6]!==src[i-1][6])
  if(next.length>limit*.8)next=src.filter((p,i)=>pinned(p,i)||i%3===0||keep(p[6])&&p[6]!==src[i-1][6])
  if(next.length>limit*.8)next=src.filter((p,i)=>pinned(p,i)||i%2===0)
  buf.points=next
  buf.interval=Math.min(120*120,buf.interval*2)
}
export function recordStep(a){
  const tick=round(a.time*120),p=phase(a)
  let buf=buffers.get(a)
  if(!buf){buf={points:[],interval:120};buffers.set(a,buf)}
  const last=buf.points.at(-1)
  // Retain the exact airport handover even after hours of cruise thinning.
  const handoff=a.route&&buf.region&&buf.region!==a.region
  if(last&&(last[0]>=tick||!handoff&&last[6]===p&&tick-last[0]<buf.interval))return
  const sample=point(a,tick,p)
  if(handoff)buf.handoff=sample
  buf.region=a.region
  buf.points.push(sample)
  if(buf.points.length>=limit)thin(buf)
}
export function flightTrack(a){
  const buf=buffers.get(a)
  if(!buf)return
  const points=buf.points.slice(),tick=round(a.time*120)
  if(points.at(-1)?.[0]===tick)points.pop()
  points.push(point(a,tick,phase(a)))
  if(points.length<2)return
  const track={region:a.region.id,model:a.model,points}
  if(a.route)track.route=track.msl=true
  return track
}
export function readTrack(data){
  if(!data||typeof data.region!=='string'||!Object.hasOwn(regions,data.region))return
  const pts=data.points
  if(!Array.isArray(pts)||pts.length<2||pts.length>limit)return
  const bounds=[1e9,1e8,1e8,2e5,2000,359,phases.length-1,3e5,7200]
  if(data.route===true){
    bounds[1]=180e6
    bounds[2]=90e6
    bounds.push(359)
  }
  for(let i=0;i<pts.length;i++){
    const p=pts[i]
    if(!Array.isArray(p)||p.length!==bounds.length||
      bounds.some((bound,j)=>!Number.isInteger(p[j])||Math.abs(p[j])>bound)||
      p[4]<0||p[5]<0||p[9]<0||p[6]<0||p[0]<0||i&&p[0]<=pts[i-1][0])return
  }
  const track={region:data.region,points:pts}
  if(data.route===true){
    track.route=true
    if(data.msl===true)track.msl=true
  }
  if(data.model==='a380'||data.model==='b748')track.model=data.model
  return track
}
export function atTick(pts,tick){
  let l=0,r=pts.length-1
  if(tick<=pts[l][0])return pts[l]
  if(tick>=pts[r][0])return pts[r]
  while(r-l>1){
    const m=(l+r)>>1
    if(pts[m][0]<=tick)l=m
    else r=m
  }
  const a=pts[l],b=pts[r],f=(tick-a[0])/(b[0]-a[0])
  const p=a.map((v,j)=>j===6?v:j===5||j===9?(v+((b[j]-v+540)%360-180)*f+360)%360:v+(b[j]-v)*f)
  // Cross the date line on the short arc and keep the public value in ±180°.
  if(a.length===10&&Math.abs(a[1]-b[1])>180e6){
    const lon=p[1]+Math.sign(a[1]-b[1])*360e6*f
    p[1]=(lon+540e6)%360e6-180e6
  }
  return p
}
