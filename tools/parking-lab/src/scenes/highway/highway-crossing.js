import {nearestStructure} from './highway-route.js'
import {roadPose} from './highway-sim.js'

// Traffic on the local road crossing the motorway. The faces of the slab
// run parallel to (1,skew) in the highway's right/forward axes. The routes
// are at different elevations and never enter one another's lane planner.
export function crossingTraffic(sim){
  const {ego,time}=sim
  const {bridge:s,skew,index}=nearestStructure(ego.s)
  if(sim.network?.locate(s)||sim.network?.crossing?.length)return sim.network.crossing??[]
  if(Math.abs(ego.s-s)>350)return []
  const site=(sim.network?.pose??roadPose)(s,-7.125,ego.s)
  const cs=Math.cos(site.yaw),sn=Math.sin(site.yaw)
  const factor=Math.hypot(1,skew),traffic=[]
  for(const dir of [1,-1]){
    const speed=dir===1?12.5:10.2
    const period=dir===1?254:342
    const epoch=dir===1?10.38:4.12
    const travel=(time-epoch)*speed+index*173
    const n=Math.round(travel/period),distance=travel-n*period
    if(Math.abs(distance)>96)continue
    const across=dir*distance/factor
    const forward=skew*across-dir*1.92*factor
    const x=site.x+cs*across+sn*forward
    const z=site.z+sn*across-cs*forward
    const yaw=site.yaw+Math.atan2(dir,dir*skew)
    const id=7001+((n*137+index*23+dir+32768)%128+128)%128
    const heavy=dir===1&&(n+index)%3===0
    traffic.push({s,x,y:site.y+7.865,z,yaw,gradeAngle:0,v:speed,id,travel,
      type:heavy?'truck':'car',w:heavy?2.5:1.91,l:heavy?11.8:4.85,crossing:true})
  }
  return traffic
}
