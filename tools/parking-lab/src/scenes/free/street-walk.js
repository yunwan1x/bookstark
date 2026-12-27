import {offset} from '../city/geom.js'
import {shopDetails,shopProps} from '../city/building-plan.js'
import {busStation,schoolGate} from './traffic-path.js'
import {island,islandFence,bench,schoolFence} from './boarding.js'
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
function school(net,r){
  const put=(name,s,x,y,w,l,h)=>{
    const p=r.pose(s,x)
    p.y+=y
    net.solid({...p,name,w,l,h,walkOnly:true})
  }
  const {offset:spacing,x,pitch,post,top}=schoolFence
  for(const side of [-1,1]){
    const s=schoolGate+side*spacing
    put('校门护栏',s,r.edge(s,1)+x,.12,post,4*pitch+post,top)
  }
  for(const [a,z] of islandFence.sections){
    const {x,top,cap}=islandFence
    put('候车岛护栏',busStation+(a+z)/2,x,island.top,cap,z-a+cap,top+.0285)
  }
  // The bench is on the pavement across the cycle track, not the island.
  const edge=r.edge(busStation,1)
  put('候车座椅',busStation,edge+bench.depth,bench.pavement,.518,4*bench.pitch+.634,.811)
  put('候车亭背板',busStation,edge+2.51,bench.pavement,.194,12,2.64)
  put('站牌立柱',busStation+5.96,edge+.81,bench.pavement,.095,.095,3.3)
}

export function walkStreet(net,q){
  const {road:r,s,offset:x}=q
  if(!onStreet(r))return
  let ready=sections.get(r)
  if(!ready){
    sections.set(r,ready=new Set())
    if(r.id==='school')school(net,r)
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
  if(r.zebra&&Math.abs(s-r.zebra.s)<2)return q.y+curbHeight(s-r.zebra.s,Math.abs(x)-r.zebra.half)
}
