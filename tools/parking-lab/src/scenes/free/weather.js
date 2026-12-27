import {chargers,facade,hallBack} from '../highway/service-plan.js'
import {inTunnel,tunnels} from './valley.js'

export const conditions=[
  {id:'clear',name:'晴天',cloud:0,film:0},
  {id:'wet',name:'雨后',cloud:.38,film:.74},
  {id:'rain',name:'小雨',cloud:1,film:1},
  {id:'storm',name:'暴雨',cloud:1,film:1}
]
export const raining=id=>id==='rain'||id==='storm'
export const weatherFor=id=>conditions.find(w=>w.id===id)??conditions[0]

// Use the same station coordinates as the roofs. A rain sensor is a point
// on the vehicle. A person on foot can be under a different roof.
export function sheltered(net,p,info){
  if(!info||info.road.kind==='garage'||info.road.id==='ramp'&&info.s<=42||inTunnel(info))return true
  function overhead(site){
    if(site.refuge||Math.abs(site.base.x-p.x)>155||Math.abs(site.base.z-p.z)>155)return false
    const {l,s}=site.local(p)
    if(site.toll)return Math.abs(l-44.75)<35.925&&Math.abs(s)<10.72
    if(Math.abs(l-57)<12.12&&Math.abs(s-92)<13.838)return true
    if(site.fuelOnly)return false
    if(l>facade-3.6&&l<hallBack&&Math.abs(s)<25)return true
    return l>=39.8&&l<=46.2&&chargers.some(mid=>Math.abs(s-mid)<8.65)
  }
  return !!(net.pumps&&overhead(net.pumps)||net.express.sites.some(overhead))
}

// A short transition represents water carried under cover by tyres.
// Bake at road vertices so a tunnel mouth stays fixed as the camera moves.
export function roadCover(id,s){
  if(id==='ramp')return Math.min(1,Math.max(0,(43-s)/7))
  for(const [road,a,b] of tunnels)if(id===road)
    return Math.min(1,Math.max(0,(Math.min(s-a,b-s)+1)/19))
  return 0
}
