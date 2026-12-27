// Station, transverse position and dimensions are shared by the road mesh
// and the tyres. This survey has no dependency on the renderer or its LOD.
import {atJunction} from './districts.js'
import {busStation} from './traffic-path.js'
import {gateX} from './access.js'

export const nearChannel=(r,s,pad=0)=>r.id==='forecourt'&&Math.abs(r.length/2-s)<36+pad||atJunction(r,s,pad+2)||r.channel&&Math.abs(s-r.channel)<80+pad||r.id==='bridge'&&
  (Math.abs(s-334)<129+pad||Math.abs(s-788)<129+pad)
export const onStreet=r=>(r.kind==='city'||r.kind==='alley')&&r.id!=='yard'
export const gateDrain=side=>gateX+side*11.51
export const rampDrains=[[0,6.11,6.4],[43,43.33,43.61]]
export const bridgeSpans=[['G40',221,684],['G3south',680,1340],['G3south',4630,5054],
  ['G3south',6850,7720],['G3south',8904,9703],['G3south',12650,13138]]
export const expressRepairs=[
  ['G3park',116,7.12,1.41,4.7],['G40bay',587,7.38,.83,3.79],
  ['emergencyLane',405,-.87,1.22,3.51],['serviceLane',98,.43,.71,3.18],
  ['returnRamp',124,1.23,.86,2.85]
]
export function* bridgeSeams(road){
  if(road.id==='returnRamp')for(let s=360;s<3280;s+=126)yield [s,-3.11,3.11]
  for(const [id,a,z] of bridgeSpans)if(road.id===id){
    for(let s=a+26;s<z;s+=126)for(const side of [-1,1])yield [s,side*.72,side*7.91]
  }
}

// A patch starts at the first saw cut, whereas the steel covers, channels
// and humps are dimensioned about their centres.
export function* streetRepairs(r,a,z){
  if(r.kind==='highway'||r.id==='ramp'||r.id==='yard')return
  for(let s=Math.ceil((a-53)/163)*163+53;s<z&&s<r.length-22;s+=163)
    yield [s,(s%2?1:-1)*(r.width*.25+.12),.71+.16*(s%5),1.12+.26*(s%4)]
}
export function* streetDrains(r,start,end){
  for(let s=33*Math.ceil(start/33);s<end;s+=33){
    if(nearChannel(r,s,2)||r.id==='school'&&Math.abs(s-busStation)<13)continue
    for(const side of [-1,1])yield [s,side*(r.edge(s,side)-.29)]
  }
}
export function* streetCovers(r,start,end){
  for(let s=72*Math.ceil(start/72);s<end;s+=72)
    if(!nearChannel(r,s,2))yield [s,(s%144?-1:1)*(r.width*.25-.16)]
}

// Keep the two directions clear of the centre island, detector loops
// and zebra markings. Heights above the running surface are in metres.
export const gateHumps=[{s:68.34,x:1.86},{s:89.66,x:-1.86}]
export const hump={width:3.16,length:.49,height:.043}
export function crown(t){
  const x=Math.min(1,Math.abs(t))
  return (1-x*x)**2
}

const cache=new WeakMap()
export function roadFeatures(r){
  let list=cache.get(r)
  if(list)return list
  list=[]
  function feature(kind,s,x,w,l,h){
    const p=r.pose(s,x)
    list.push({kind,s,x,w,l,h,p,sin:Math.sin(p.yaw),cos:Math.cos(p.yaw)})
  }
  if(r.id==='ramp'){
    for(const [,a,b] of rampDrains)feature('grate',(a+b)*.5,0,7.116,b-a,.014)
    for(const side of [-1,1])feature('grate',gateDrain(side)-r.pose(0).x,side*1.83,3.66,.32,.014)
    for(const {s,x} of gateHumps)feature('hump',s,x,hump.width,hump.length,hump.height)
  }
  if(r.stretches){
    for(const [s,x,w,l] of streetRepairs(r,0,r.length))feature('patch',s+l/2,x,w,l,.004)
    if(onStreet(r)){
      for(const [s,x] of streetCovers(r,30,r.length-30))feature('cover',s,x,.78,.78,.014)
      for(const [s,x] of streetDrains(r,30,r.length-30))feature('grate',s,x,.378,.638,.015)
    }
  }
  for(const [s,left,right] of bridgeSeams(r))
    feature('joint',s,(left+right)/2,Math.abs(right-left),.264,.010)
  for(const [id,s,x,w,l] of expressRepairs)if(id===r.id)feature('patch',s+l/2,x,w,l,.004)
  list.sort((a,b)=>a.s-b.s)
  cache.set(r,list)
  return list
}
