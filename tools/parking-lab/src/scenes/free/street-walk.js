import {offset} from '../city/geom.js'
import {shopDetails,shopProps} from '../city/building-plan.js'
import {busStation} from './traffic-path.js'
import {island} from './boarding.js'
import {frontage,onStreet,plots,plotSite,shopFixtures,template} from './frontage-plan.js'
import {curbHeight} from './street-events.js'

// Register static walk obstacles on foot, independent of which streamed
// tiles happen to be resident. Never rebuild a street on camera rotation.
const sections=new WeakMap(),fixtures=new Map()
const shops=new Set(['pavilion','brick','mansion','loggia','office','gallery'])
const names={table:'咖啡桌',chair:'座椅',bench:'长椅',flowers:'花篮',bread:'面包架',
  menu:'折叠菜单',produce:'果蔬架',meal:'取餐架'}
function displays(id){
  if(fixtures.has(id))return fixtures.get(id)
  const site=plotSite(id)
  const list=[]
  if(shops.has(site.plan.form)){
    list.push(...shopFixtures(site,shopProps(site)))
    for(const side of [-1,1]){
      const {u,produce,pickup}=shopDetails(site,side)
      if(produce!=null)list.push({name:'produce',u:produce,d:-.466,width:1.885,depth:.932,top:1.292})
      if(pickup)list.push({name:'meal',u,d:-.441,width:1.229,depth:.511,top:1.773})
    }
    for(const o of list)o.d+=site.front-site.setback
  }
  fixtures.set(id,list)
  return list
}
function shopRow(net,r,a,z,side){
  plots(r,a,z,side,(s,seed)=>{
    const id=template(r,s,side,seed)
    if(typeof id!=='number')return
    const objects=displays(id)
    if(!objects.length)return
    const {frame,scale,wall}=frontage(r,s,side)
    if(wall)return
    for(const {name,u,d,dir,width,depth,top} of objects){
      // Match place(): a bend compresses only the dimension along the
      // shop, and the opposite pavement already has a half-turn in frame.
      const [x,y,z]=offset(frame,d,.176,-u*scale)
      const skew=name==='menu'?.19*dir/scale:0
      const yaw=frame.yaw-Math.atan(skew)
      net.solid({x,y,z,yaw,w:depth,l:width*scale*Math.hypot(1,skew),h:top-.21,
        name:names[name],walkOnly:true})
    }
  })
}
// Walk the same six straight facets that the front tyres touch. At the
// back of a T the closest road is still the main street, even on the path.
function cornerHeight(node,x,z){
  if(!node?.kerbs)return
  const dx=x-node.x,dz=z-node.z,h=node.half
  if(Math.abs(dx)>h||Math.abs(dz)>h){
    const side=Math.abs(dx)>Math.abs(dz)?(dx>0?1:3):(dz>0?2:0)
    const width=node.arms.get(side)
    if(!width||(side%2?Math.abs(dz):Math.abs(dx))>width)return .12
    return 0
  }
  const arc=node.kerbs[dx>=0?(dz<=0?0:1):(dz>0?2:3)]
  if(!arc)return 0
  for(let i=1;i<arc.length;i++){
    const a=arc[i-1],b=arc[i]
    if((b.x-a.x)*(z-a.z)>(b.z-a.z)*(x-a.x))return 0
  }
  return .119
}

export function walkStreet(net,q,worldX,worldZ){
  const {road:r,s,offset:x}=q
  if(!onStreet(r))return
  let ready=sections.get(r)
  if(!ready){
    sections.set(r,ready=new Set())
  }
  // A shop or a wall can straddle a section boundary. Load both
  // neighbours before the first footstep at that boundary.
  for(let i=Math.floor((s-12)/90);i<=Math.floor((s+12)/90);i++){
    if(ready.has(i)||i<0||i*90>=r.length)continue
    for(const side of [-1,1])shopRow(net,r,i*90,i*90+90,side)
    ready.add(i)
  }
  if(r.id==='school'&&Math.abs(s-busStation)<=island.length/2&&Math.abs(x-island.centre)<=island.width/2)
    return q.y+island.top
  const mouth=r.guidance?.ramps.find(v=>Math.abs(s-v)<2)
  if(mouth!=null)return q.y+curbHeight(s-mouth,Math.abs(x)-r.edge(s,Math.sign(x)))
  if(worldX!=null){
    const junction=s<=r.startTrim?r.from:r.length-s<=r.endTrim?r.to:
      r.crossings?.find(c=>Math.abs(c.s-s)<=c.half)?.id
    if(junction){
      const h=cornerHeight(net.nodes.get(junction),worldX,worldZ)
      if(h!=null)return q.y+h
    }
  }
}
