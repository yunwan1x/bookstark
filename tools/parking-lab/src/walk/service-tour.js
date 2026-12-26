import {takeSeat} from './lounge.js'
import {routeBack} from './route.js'
import {distance} from './space.js'
import {entrance,entryPlane} from '../scenes/highway/service-plan.js'

// Destinations and sight lines use the same road stations as the meshes.
// The stopping points are in front of the counters, not on the props.
export const stops=[
  ['服务大厅',61.694,10.51,68.77,10.48,1.835],
  ['司机之家',61.441,14.397,61.75,19.36,1.329],
  ['茶饮店',66.412,4.427,68.72,.188,1.762],
  ['特产店',65.675,15.052,69.312,19.231,1.534],
  ['充电区',38.722,30.954,43.81,36.904,1.297],
  ['加油站',48.086,80.13,53.52,86.784,1.709],
  ['饮水处',68.444,4.548,71.276,4.292,1.462],
  ['返回车旁']
]

export function explore(q,site,index,detail=false){
  const {space,person:p}=q
  const [name,x,d,tx,td,h]=detail?closer[index]:stops[index]
  const at=(x,z)=>space.frame.point(site.s+z,x)
  const end=x?at(x,d):q.out.door
  const target=x?at(tx,td):space.anchor
  // The doorway is allowed during planning. Movement still tests the
  // two sliding panes every step and must wait for a clear opening.
  const route=[],plan={open:(x,z)=>space.open(x,z,.312,false,null,true)}
  function go(goal){
    const start=route.at(-1)??p
    if(distance(start,goal)<.075)return true
    const leg=routeBack(plan,start,goal,true)
    if(!leg)return false
    route.push(...leg)
    return true
  }
  const a=space.road(p.x,p.z),inside=a.l>entryPlane&&a.l<72.64&&a.s-site.s> -4&&a.s-site.s<24
  const entering=x>entryPlane
  // Pass round the fountain and follow the flush crossing, then go
  // straight through the centre of the sensor zone in either direction.
  const fuelSide=a.s-site.s>69
  if(fuelSide&&!(d>69)&&!go(at(48.238,57.214)))return false
  if(inside!==entering){
    const door=at(57.941,entrance),mat=at(54.568,entrance)
    const side=at(54.236,14.446),kerb=at(47.921,14.41),ramp=at(47.951,entrance)
    if(entering){
      if(a.l<46&&Math.abs(a.s-site.s)<23&&!go(ramp))return false
      if(a.l<49&&(!go(kerb)||!go(side)))return false
      if(a.l<entryPlane-.73&&!go(mat)||!go(door))return false
    }else{
      if(a.l>entryPlane+.79&&!go(door)||!go(mat)||!go(side)||!go(kerb))return false
      if(!x&&!go(ramp))return false
    }
  }
  // Long journeys keep to the promenade, around the charging canopy
  // columns. The fuel pylon is on the other side of the approach.
  if(d>69&&!fuelSide&&!go(at(48.238,57.214)))return false
  if(!go(end))return false
  const arrive=()=>{
    if(detail&&index===1){takeSeat(q,site);return}
    const dx=target.x-p.x,dz=target.z-p.z
    q.modeTo(x?'eyes':'follow')
    q.azimuth=p.yaw=Math.atan2(dx,-dz)
    q.pitch=x?Math.atan2(target.y+h-p.y-1.654,Math.hypot(dx,dz)):-.226
    q.notice=x?'已到'+stops[index][0]+'，拖动转头查看':'已回到车旁'
  }
  if(!route.length){arrive();return true}
  q.guide(route,arrive)
  q.destination={end,name:stops[index][0],metres:()=>distance(p,end)}
  return true
}

// A first stop gives an overview. A second approach stays on the same
// walkable mesh, outside the queue rails, parked cars and hose loops.
const closer=[
  ['到服务台',67.426,10.49,69.907,10.186,1.658,'服务咨询 · 路况信息'],
  ['坐下休息',62.585,15.482,63.26,15.482,.748,'靠窗休息椅'],
  ['看菜单',66.644,1.32,68.738,1.318,2.687,'点单和取餐区'],
  ['看商品',68.479,15.93,68.527,17.136,1.018,'地方特产 · 礼品'],
  ['看充电桩',43.668,37.453,45.24,36.127,1.388,'B03 · 直流快充'],
  ['看加油机',52.988,94.297,53.888,95.49,1.409,'02 号岛 · 汽油'],
  ['看饮水机',69.882,4.234,71.081,3.944,1.339,'温水和热水']
]
export function nearService(q,site){
  const {l,s}=q.space.road(q.person.x,q.person.z)
  let best,range=Infinity
  for(let i=0;i<closer.length;i++){
    const [,x,z]=stops[i],[action,u,v,,,,hint]=closer[i]
    const edge=Math.hypot(u-l,site.s+v-s)
    const r=Math.min(edge,Math.hypot(x-l,site.s+z-s))
    if(r>2.69||r>=range)continue
    range=r
    const close=edge<.281&&i!==1
    best={index:i,close,card:[stops[i][0],hint,close?'回到车旁':action,close?null:'回到车旁']}
  }
  return best
}
