import {stationAt} from './heavy-stations.js'
import {nearChannel} from './road-features.js'
export {nearChannel,onStreet} from './road-features.js'
import {schoolGate} from './traffic-path.js'
import {rand} from '../city/geom.js'
import {shopDetails,streetLot} from '../city/building-plan.js'

// These are templates in the original training street, not distances in
// the new world. The local shop, gate and facade poses stay together.
export const market=[0,18,108,126,216,234,252,270,288,342,360,414,450,468,504,5922]
// Each plot contains two tenants. Separate matching windows both at the
// joins and across the main shopping street. Keep the addresses together
// with their props and walk contacts, including around the end of the row.
const shopRow=[360,468,414,504,108,0,342,252,288,216,450,270,5922,234,126,18]
const homes=[666,810,846,918,954,990,1044,1062,1116,1134,1206,1260,1314,5670,5976,6138,6282]
const business=[1404,1458,1494,1512,1530,1584,1674,1710,1764,1818,1872,1944,1998,2124,2142,2214]
const pi=Math.PI
export function template(r,s,side,seed){
  // Permute a frontage row instead of drawing with replacement. Identical
  // restaurant signs shouldn't appear in two adjacent shop windows.
  const index=Math.floor(s/18)+(side<0?9:0)+Math.floor(rand(r.length,side)*53)
  const choose=list=>list[7*index%list.length]
  if(r.id==='school'&&side>0){
    if(s>=schoolGate-54&&s<=schoolGate+36)return s-schoolGate+756
    if(s===693)return 864
  }
  if(r.lot||r.district==='fuel')return 'garden'
  if(r.district==='mall'||r.id==='avenue'){
    if(index%7===1||index%7===4)return choose(market)
    return choose(business)
  }
  if(r.district==='school'&&index%5<2)return choose(market)
  if(r.id==='south')return rand(seed)<.6?'garden':choose(business)
  if(r.id==='bridge'||r.district==='rural')return 'house'
  if(r.district==='park')return 'garden'
  if(r.district==='old'||r.id==='old'||r.id==='hutong')return rand(seed)<.64?'house':choose(market)
  if(r.id==='shops')return shopRow[(Math.floor(s/18)+(side<0?shopRow.length/2:0))%shopRow.length]
  if(r.id==='river'&&side>0&&s===108)return 5850
  if(r.id==='village'&&side<0&&s===90)return 612
  if(r.id==='home'||r.id==='village'){
    const n=Math.round(s/18)+(side>0?0:6),k=n%17
    if(k<5)return (n%34<17?5814:576)+18*k
    if(k===9&&side>0)return 324
    if(k>=13)return choose(market)
  }
  return choose(homes)
}

// A rigid front must fit the narrower of the front and rear lot lines on
// an inside corner. Do not place a tangential block across the return leg
// of the old lane's dogleg, even if the middle sample itself is straight.
export function frontage(r,s,side){
  const p=r.pose(s),q=Math.sin(p.yaw),c=Math.cos(p.yaw)
  let edge=0,width=17.5
  for(const d of [-9,-5,0,5,9])edge=Math.max(edge,r.edge(s+d,side))
  const front=edge+3.65
  for(const d of [-9,9])for(const x of [front,front+18]){
    const end=r.pose(s+d,side*x)
    const half=Math.sign(d)*((end.x-p.x)*q-(end.z-p.z)*c)
    width=Math.min(width,2*half-.44)
  }
  const frame=r.pose(s,side*front)
  if(side<0)frame.yaw+=pi
  const wall=width<10.8||r.id==='hutong'&&s>306&&s<385
  return {frame,width,front,wall,scale:Math.min(1,width/17.5)}
}

export function plotSite(id){
  const site=streetLot(id,1)
  site.width=17.32
  // The training route has a recessed loading bay at the school gate.
  // Here the kerb stays straight. Keep its masonry on the same boundary.
  if(id===738){
    site.setback=streetLot(756,1).setback
    site.front=site.setback+5.45
  }
  return site
}

// Street meshes and walk-only contacts use identical lots, including the
// clear approaches to bridges, courtyards, malls and cul-de-sacs.
export function plots(road,start,end,side,visit){
  const id=road.id,phase=id==='school'?9:0
  const seed=road.length*.371+road.width+side*15.63
  for(let s=phase+18*Math.ceil((Math.max(30,start)-phase)/18);s<Math.min(end,road.length-30);s+=18){
    if(id==='mallLot'&&side===1&&s===288)continue
    if(id==='depot'||id==='mall'&&side===-1&&Math.abs(s-311)<68||nearChannel(road,s,25)||id==='hutong'&&s>294&&s<514)continue
    const station=stationAt(road,s,side)
    if(station&&s>station.begin-10&&s<station.end+10)continue
    visit(s,seed+s)
  }
}

// Width runs along the threshold. Depth is perpendicular to the window.
// Do not give the driver a collision with a streamed prop that was omitted.
const dimensions={
  table:[.611,.611,.928],chair:[.417,.405,1.096],bench:[1.695,.421,.692],
  flowers:[.579,.522,.986],bread:[1.49,.455,1.36],menu:[.698,.418,1.294]
}
export function shopFixtures(site,props){
  const list=[]
  function add(name,u,d,dir,k){
    const [width,depth,top]=dimensions[name]
    list.push({name,u,d,dir,k,width,depth,top})
  }
  const table=props.find(p=>p.name==='table')
  for(const {name,u,d} of props){
    if(!Object.hasOwn(dimensions,name))continue
    add(name,u,d,name==='chair'?Math.sign(u-table.u):0)
  }
  if(site.s<=540)for(const dir of [-1,1]){
    const {n,k,u,width,shutter,pickup}=shopDetails(site,dir)
    if(shutter||pickup||width<6.3)continue
    const x=u+dir*width*.289
    const occupied=name=>props.some(p=>p.name===name&&Math.abs(p.u-u)<width/2)
    if(n===0&&!occupied('bench'))add('bread',x,-.507,dir)
    if((n===3||n===7)&&!occupied('table'))add('menu',x,-.449,dir,k)
  }
  return list
}
