// Distances are road stations measured on the middle lane. The training
// spurs leave the right lane, run beside the motorway, then join it again.
// Both mesh generation and the driving / walking boundaries sample these
// same profiles. All three entrances stay clear of the interchange tiles.
import {firstExit,interval,departure,blend,routes} from './highway-junction.js'
import {channels,fan,islands,nose,cones,medians} from './toll-layout.js'
import {checkBay,serviceObjects} from './service-plan.js'
import {blockLength} from './highway-route.js'

export const stopLabels={service:'云栖服务区',toll:'青岚收费站',emergency:'应急停车带'}
export const refugeCabinets=[-179,6],refugeLights=[-199,-129,-54,28],refugeDirections=[-121,-50,-12]
export const layBy=11.8,walkway=15.48,barrier=14.12
export const refugeBoard={x:15.55,d:15,w:4,h:1.94,above:2.48}
export const boardPosts=width=>width>2?[-.31*width,.31*width]:[0]
export const stopStart=-304,stopEnd=304
const cache=new Map()
function site(s,kind){
  return Object.freeze({s,kind,name:stopLabels[kind],refuge:kind==='emergency',toll:kind==='toll'})
}
const first=site(744,'service')
function cycle(i){
  if(cache.has(i))return cache.get(i)
  // Overpasses stand near the middle of a block. Reserve block seams,
  // including a clear strip of land at both ends of every taper.
  const a=Math.ceil((firstExit+i*interval+departure+360)/blockLength)*blockLength
  const list=[site(a,'emergency'),site(a+2160,'toll'),site(a+4320,'service'),site(a+6480,'emergency')]
  if(cache.size>8)cache.delete(cache.keys().next().value)
  cache.set(i,list)
  return list
}
export function nextStop(s){
  if(s<=first.s)return first
  const i=Math.max(0,Math.floor((s-firstExit-departure)/interval))
  return cycle(i).find(p=>p.s>=s)??cycle(i+1)[0]
}
export function stopNear(s,range=stopEnd){
  const p=nextStop(s-range)
  return Math.abs(s-p.s)<=range?p:null
}
export function practiceStart(key,parked=false){
  const ticket=key==='toll'
  const place=key==='service'?first:cycle(0)[key==='emergency'?0:1]
  const d=parked?(place.toll?-6:0):place.refuge?-222:-203
  const offset=spurPath(place,d,ticket)
  const gradient=10*(spurPath(place,d+.05,ticket)-spurPath(place,d-.05,ticket))
  return {place,s:place.s+d,offset,ticket,gradient,speed:parked?0:place.refuge?17:15.5}
}
export const changeAt=(u,a,b)=>blend((u-a)/(b-a))
// A double-sided bell lets both the entry and the exit use the same
// shoulder. The channel divider ends *before* a driver can cross its nose.
function profile(d,a,b){return changeAt(d,-a,-b)*changeAt(d,a,b)}
export function outerEdge(site,d){
  if(!site||Math.abs(d)>=stopEnd)return 8.9
  if(site.refuge)return 8.9+8.9*changeAt(d,-304,-225)*changeAt(d,272,94)
  if(site.toll)return 8.9+3.6*profile(d,304,244)+70.5*profile(d,280,81)
  return 8.9+3.2*profile(d,304,242)+72*profile(d,277,104)
}
export function divided(site,d){
  return site.refuge?d>=-188&&d<=88:Math.abs(d)<=144
}
export const vergeRail=d=>d>=-148&&d<=-21
export function spurPath(site,d,ticket=false,channel=ticket?1:0){
  const approach=3.75+3.75*profile(d,368,225)
  if(site.refuge)return approach+(layBy-7.5)*changeAt(d,-276,-186)*changeAt(d,209,89)
  if(site.toll)return approach+fan(d,channels[channel])-7.5
  return approach+(checkBay-7.5)*profile(d,267,77)
}
export function parkingPlace(place,e,heading){
  if(!place||place.toll||e.v>.036||e.roadMotion)return false
  const d=e.s-place.s
  const delta=e.yaw-heading
  if(Math.cos(delta)<.94)return false
  if(place.refuge)return Math.abs(d)<=13&&Math.abs(e.offset-layBy)<.87
  return Math.abs(d)<=5.5&&Math.abs(e.offset-checkBay)<1.47
}
// Solid footprints are also used by the low-speed driving interlock.
export function stopObstacles(site){
  if(site.refuge)return [
    {x:barrier,d:-84.5,w:.25,l:127,h:1.08},
    ...[-147,-20].map(d=>({x:14.14,d,w:.47,l:1.48,h:1.94})),
    ...refugeCabinets.map(d=>({x:16.76,d,w:.742,l:.77,h:2.23})),
    ...refugeLights.map(d=>({x:17.08,d,w:.42,l:.42,h:7.4})),
    ...refugeDirections.map(d=>({x:16.99,d,w:.11,l:3.17,h:2.43})),
    ...boardPosts(refugeBoard.w).map(dx=>({x:refugeBoard.x+dx,d:refugeBoard.d,w:.094,l:.095,h:refugeBoard.above})),
    // The standalone walking space uses the rendered triangles directly.
    // In a continuous journey, keep the printed panel above head height.
    ...(site.base?[{x:refugeBoard.x,d:refugeBoard.d,w:refugeBoard.w+.046,l:.11,
      h:refugeBoard.h+.046,y:site.base.y+refugeBoard.above-.023,walkOnly:true}]:[]),
    {x:9.72,d:21,w:1.705,l:.11,h:2.56}
  ]
  if(site.toll)return [
    ...cones,...medians,
    ...islands.map(x=>({x,d:0,w:2.38,l:2*nose,h:3.5})),
    {x:60.25,d:-18,w:4.7,l:7,h:1.4}
  ]
  return serviceObjects()
}
// Local road coordinates can have heading > 2π after several interchanges.
// Solve along the centreline, not a tangent approximation 160 m behind us.
export function stopFrame(sim){
  const {network,ego}=sim,o=network.point(ego.s)
  function road(x,z){
    const X=x+o.x,Z=z+o.z
    let s=ego.s,p=o
    for(let i=0;i<5;i++){
      const step=(X-p.x)*Math.sin(p.yaw)-(Z-p.z)*Math.cos(p.yaw)
      if(Math.abs(step)<.0001)break
      s+=step;p=network.point(s)
    }
    const l=(X-p.x)*Math.cos(p.yaw)+(Z-p.z)*Math.sin(p.yaw)
    return {s,l,y:p.y-o.y+p.crossSlope*l,yaw:p.yaw}
  }
  return {road,route:routes[network.route]?.[0]??routes[0][0],point:(s,x)=>network.pose(s,x,ego.s)}
}
