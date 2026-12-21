// Signed lateral coordinates. Lane directions are relative to increasing
// route distance, independent of which side of the avenue the path is on.
import {edge,far,rise,signals} from './route.js'

export const crossing=signals.find(j=>j.key==='centre')
export const track={begin:1390,end:2296,bed:2,width:5,radius:6,stop:17.45}
const {begin,end,bed,width,radius}=track
export const inTrack=s=>s>=begin&&s<=end
export const inPlaza=s=>s>=begin-12&&s<begin||s>=end&&s<end+12
export const roadside=(s,side)=>side>0?edge(s):far(s)
// Carry the same tangent across the junction. The right-turn pocket
// disappears under the turn, the cycleway bends inward only on the far side.
export function divider(s,side){
  if(side<0||s<1835||s>1920)return roadside(s,side)
  return 16.26-3.6*rise(1860,1920,s)
}
export const trackCentre=(s,side)=>divider(s,side)+side*(bed+width/2)
export const footway=(s,side)=>inTrack(s)?divider(s,side)+side*(bed+width):roadside(s,side)
export const laneYaw=(s,side)=>Math.atan(divider(s+.5,side)-divider(s-.5,side))

// The red surface turns into the neighbourhood at either end. Parameter u
// measures distance on its centreline. Each parallel arc has its own radius.
const quarter=radius*Math.PI/2
export const trackRun=quarter+22
export function trackPoint(u,side,offset=0){
  if(inTrack(u))return {s:u,x:trackCentre(u,side)+offset,yaw:laneYaw(u,side)}
  const sign=u<begin?-1:1,at=sign<0?begin:end
  const d=(u-at)*sign,angle=Math.min(d,quarter)/radius,r=radius-side*offset
  return {s:at+sign*r*Math.sin(angle),
    x:trackCentre(at,side)+side*(radius-r*Math.cos(angle)+Math.max(0,d-quarter)),
    yaw:side*sign*angle}
}
