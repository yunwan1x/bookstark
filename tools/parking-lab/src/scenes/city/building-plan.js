import {footway,inPlaza} from './cycleway.js'
import {pose,junctions} from './route.js'
import {rand} from './geom.js'
import {compound,lotAt,school} from './lots.js'

// The platform is above the road. Seat height is measured from the platform.
// Forward offsets are toward the kerb, from the centre of the canopy.
export const busBench={x:9.68,platform:.2325,height:.428,centre:.208,depth:.386,hips:.305}

// Use the same envelope for the near shop rows and the skyline behind them.
// A straight 18 m shop module is too wide on the inside of a bend. Measure
// both ends of the buildable strip in the tangent at the middle of the lot.
export function streetLot(s,side){
  if((s+(side>0?0:4))%18||s>=2340&&s<5550||inPlaza(s))return
  if(junctions.some(j=>(!j.side||side===j.side)&&Math.abs(s-j.s)<j.half+14))return
  const setback=Math.max(...[-9,0,9].map(d=>side*footway(s+d,side)))+4.35+rand(s,side)*1.17
  const depth=12+rand(s+1,side)*2.4
  const back=setback+depth+5.45
  const mid=pose(s),dx=Math.sin(mid.yaw),dz=-Math.cos(mid.yaw)
  let width=17.32
  for(const u of [s-9,s+9])for(const offset of [setback,back]){
    const end=pose(u,side*offset)
    const half=Math.abs((end.x-mid.x)*dx+(end.z-mid.z)*dz)
    width=Math.min(width,2*half-.62)
  }
  if(!(width>0))return
  const plan=buildingPlan({s,side})
  const yard=lotAt(s,side)?4.63:plan.form==='garden'||plan.form==='school'?5.45:0
  return {s,side,setback,width,depth,back,front:setback+yard,plan}
}

// Fixed addresses give the driver a sequence of recognisable landmarks.
// Each entry is [station, sign, curtain wall finish, occupied upper floors].
const lobbies=new Map([
  [1512,[36,1,8]],[1598,[38,3,5]],[1674,[37,2,10]],
  [1778,[20,1,7]],[1872,[12,0,9]],[1958,[38,3,6]],[2142,[36,2,8]]
])

function buildingPlan({s,side}){
  if(side>0){
    if(s===180)return {form:'garage'}
    if(s===324)return {form:'promenade'}
    if(s===864)return {form:'station'}
  }
  if(school(s,side))return {form:'school',levels:4,kind:2}
  const parking=lotAt(s,side)
  if(!parking&&compound(s,side))return {form:'estate'}
  if(lobbies.has(s)){
    const [sign,kind,levels]=lobbies.get(s)
    return {form:'lobby',kind,levels,sign}
  }
  // A glazed atrium and a lower retail wing on either side of it.
  if(side>0&&s>=1746&&s<=1782)return {form:s===1764?'atrium':'gallery',levels:s===1764?4:3,kind:3,sign:39}
  const k=rand(s,side+71),variant=rand(s,side+19)
  if(s>1390&&s<2340){
    const kind=Math.floor(rand(Math.floor(s/54),side+9)*4)
    if(!parking&&k<.105)return {form:'pavilion',kind,levels:0}
    if(k>.86||s===1818||s===1868)return {form:'gallery',kind,levels:2}
    return {form:'office',kind,levels:2+Math.floor(variant*5)}
  }
  if(s<540){
    if(!parking&&(s>=0&&s<54&&side>0||k<.095))return {form:'pavilion',levels:0}
    return {form:k<.64?'brick':'mansion',kind:k<.64?2:0,levels:2+Math.floor(variant*4)}
  }
  const kind=variant<.46?1:3
  if(!parking&&k>.79)return {form:'garden',kind,levels:7+Math.floor(variant*5)}
  if(k<.14)return {form:'mansion',kind:0,levels:3+Math.floor(variant*4)}
  if(s>5500&&k<.36)return {form:'brick',kind:2,levels:2+Math.floor(variant*2)}
  return {form:'loggia',kind,levels:2+Math.floor(variant*4)}
}

export function shopBay({width,side,plan},d){
  const split=plan.form==='brick'?width*.098*side:0
  return {split,u:d*width*.25+split*.5,span:width*.5-d*split-.34}
}

// Facades and gate pillars are rigid even where the pavement bends.
// Return road coordinates so a person still takes part in collision tests.
export function frontageSpot(site,u,d){
  const {s:station,side}=site
  const p=pose(station,side*d),x=p.x-side*u*Math.sin(p.yaw),z=p.z+side*u*Math.cos(p.yaw)
  let s=station-side*u
  for(let i=0;i<4;i++){
    const a=pose(s)
    s+=(x-a.x)*Math.sin(a.yaw)-(z-a.z)*Math.cos(a.yaw)
  }
  const a=pose(s)
  return {s,x:(x-a.x)*Math.cos(a.yaw)+(z-a.z)*Math.sin(a.yaw),yaw:p.yaw-a.yaw,level:p.y-a.y}
}

export const foodPickups=[72,216,360].map(shop=>{
  const site=streetLot(shop,1),{u}=shopBay(site,1)
  const {s,x}=frontageSpot(site,u,site.front-1.11)
  return {shop,s,x,side:1}
})

// The facade and the streamed props must agree on the actual tenant,
// which entrance has a shutter and where the fixed window begins.
export function shopDetails(site,d){
  const {s,side,plan:{form}}=site
  const block=Math.round((s+(side>0?0:4))/18)
  const urban=form==='office'||form==='gallery'
  const n=((block*5+side*11+(d<0?3:0))%8+8)%8
  const k=urban&&n===4?(block%2?12:20):n+Math.floor(rand(s*7-d,side)*3)*8
  const {u,span:width}=shopBay(site,d)
  const pickup=d===1&&side>0&&foodPickups.some(a=>a.shop===s)
  const shutter=!pickup&&!urban&&n!==4&&rand(s,d+14)<(form==='brick'?.185:.044)
  const produce=!pickup&&!shutter&&n===1&&!urban&&width>6.35&&!lotAt(s,side)?u+d*width*.306:null
  return {u,width,n,k,pickup,shutter,produce}
}

// Keep the whole prop on the raised threshold. A shop on a narrow inside
// bend, a parking apron and the stand at a takeaway window stay clear.
export function shopProps(site){
  const {s,side,plan:{form}}=site,items=[]
  if(form==='garage')return [{name:'paystation',u:4.04,d:-.413,angle:.087,scale:1,lift:-.042}]
  if(!['pavilion','brick','mansion','loggia','office','gallery'].includes(form)||lotAt(s,side))return items
  if(s>1390&&s<2350)return items
  for(const d of [-1,1]){
    const {u,width,n,pickup,shutter}=shopDetails(site,d)
    if(pickup||shutter||width<6.3)continue
    const along=u+d*width*.235
    const station=s-side*along,room=site.front-side*footway(station,side)
    if(room<4.43)continue
    const chance=rand(s,side*23+d*.3)
    function place(name,du=0,angle=0,scale=1,lift=0){
      items.push({name,u:along+du,d:-.412,angle,scale,lift})
    }
    if(n===0&&s===36&&side>0){
      items.push({name:'bakes',u:along,d:-.815,angle:0,scale:.94,lift:0})
      place('chalkboard',d*1.81,-d*.33,.97)
    }else if(n===2&&room>4.53&&chance<.64){
      place('basketbike',0,d*.052,.96)
    }else if(n===1&&chance<.81){
      // The original grocer's rack occupies the outside panel.
      place('apples',-d*width*.485,d*.09)
      if(chance<.34)place('apples',-d*width*.485+d*.73,-d*.036)
    }else if(n===3&&room>4.52){
      place('table',0,0,.85)
      place('chair',-.713,1.51+.23*chance,.94)
      place('chair',.734,-1.69+.19*chance,.94)
      place('cup',-.147,0,1,.717)
      place('cup',.155,1.28,1,.717)
      place('chalkboard',-d*width*.471,d*.306,.987)
    }else if((n===4||n===1)&&room>4.62&&chance<.75){
      place('vending',0,0,.892)
    }else if(n===6){
      place('flowers',0,0,.65,.375)
      place('flowers',.663,.73,.52,.375)
      place('geranium',-.546,.27,1.1)
      place('geranium',-.95,-.528,.856)
    }else if((n===0||n===5)&&chance<.43&&room>4.57){
      place('bench',0,0,.975)
    }
  }
  return items
}

export const parkEntrance=streetLot(324,1)
export const parkPath={halfWidth:3.812,depth:22.25}
export const parkSeating={name:'bench',u:2.844,d:2.27,angle:.41,scale:1,lift:-.046}
export const shadeSeat={...parkSeating,u:-1.239,d:18.49,angle:0}
export const streetCart={name:'cart',u:-1.935,d:1.827,angle:0,scale:1,lift:-.046}
