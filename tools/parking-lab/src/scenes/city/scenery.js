import {shade} from './ground-shade.js'
import {Batch,point,offset,rand} from './geom.js'
import {pose,list,edge,center,express,junctions,signals,rise,speedPlates} from './route.js'
import {pavement,bridge,expressZone,west} from './pavement.js'
import {skyline,fitCanopy} from './skyline.js'
import {address} from './neighbourhood.js'
import {furniture} from './furniture.js'
import {foliage,tree} from './greenery.js'
import {riverside,canal,surface,villageHouse} from './waterside.js'
import {rod} from './roadside.js'
import {inPlaza,inTrack} from './cycleway.js'
import {streetLot,busBench} from './building-plan.js'
const urban=s=>s<2340||s>=5550
const base=s=>-.18-express(s)*7.2
const occupies=(s,side,padding)=>junctions.some(j=>(!j.side||side===j.side)&&Math.abs(s-j.s)<j.half+padding)
const valid=(s,side)=>!occupies(s,side,14)&&!bridge(s)
const signs=[60,262,559,989,1061,1207,1444,1595,1895,2614,2700,2750,2800,4460,4891,5291,6381,
 ...speedPlates.map(([s])=>s),...list.filter(it=>it.sign).map(it=>it.s)]
const frames=[1612,1680,1810,1975,2078,2024,2298,2510,3430,3730,3902]
const overhead=[1061,1207,...frames,...signals.map(j=>j.s+j.walk+4.75)]
function free(s,side){
 if(Math.abs(s-808)<9||signals.some(j=>Math.abs(s-j.s)<j.walk+10))return false
 // The closed side road at 269, one-way exit at 145 and the approach
 // round the bend to the pedestrian warning at 691 need longer sight lines.
 if(side<0)return s<234||s>274
 if(s>=706&&s<=769||s>=5844&&s<=5858||s>=6214&&s<=6270||[66,210,354].some(u=>Math.abs(s-u)<3))return false
 if(s>114&&s<140||s>622&&s<652||s>664&&s<692)return false
 // Leave the outside of the final bend open to the garage and e-bike signs.
 if(s>=5817&&s<=5982&&[5850,5940,5982].some(u=>s>u-32&&s<u))return false
 if(s>6375&&s<6420||s>949&&s<1038)return false
 return !signs.some(x=>s>x-17&&s<x+5)&&!frames.some(x=>s>x-19&&s<x+6)
}
function ground(b,a,z){
 const origin=pose(3930)
 const clear=(s,x)=>{
  const p=pose(s,x),dx=p.x-origin.x,dz=p.z-origin.z
  const across=dx*Math.cos(origin.yaw)+dz*Math.sin(origin.yaw),along=dx*Math.sin(origin.yaw)-dz*Math.cos(origin.yaw)
  const l=across+.00194*along*along
  return along>0&&(l>10||l< -25)
 }
 riverside(b,a,z)
 for(let s=a;s<z;s+=4){
  const river=canal(s)
  if(river)surface(b,s,river)
  else b.strip('grass',s,s+4,-105,105,base,0xb5bca1,4,8)
  if(expressZone(s)||bridge(s)){
   for(let f of [edge,west])b.wall('slab',s,s+4,f,-1.18,0,0xb9b6ac,2)
  }
  if(bridge(s)&&s%16===0){
    for(let side of [-1,1])b.box(s,side*1.21,-2.98,1.1,4.7,1.49,0xc3b6a4,'slab')
  }
  if(!urban(s)&&!canal(s)&&s%16===0&&s>=3984){
   for(let side of [-1,1]){
    if(side<0&&s>=3750&&s<4144)continue
    const hill=(u,k)=>{
      const gap=Math.abs(u-4490),shoulder=rise(14,69,gap)
      const high=(19+7*Math.sin(u/35+side*1.67)+4*Math.cos(u/14.7))*shoulder
      return point(u,side*(55+k*44),base(u)+k*high-.7)
    }
    // Round off the near shoulders of the cut visible at the give-way
    // line without increasing the density of the rest of the valley.
    const step=Math.abs(s-4490)<92?4:16
    for(let t=s;t<s+16;t+=step){
      b.quad('hills',hill(t,0),hill(t+step,0),hill(t+step,1),hill(t,1),0xa4b1ab,[t/104,0,(t+step)/104,0,(t+step)/104,1,t/104,1])
    }
   }
  }
 }
 // Keep a low belt of scrub in the foreground of the cut. Leave the
 // priority road and both sight triangles open to crossing traffic.
 for(let s=a;s<z;s++){
  if(s<4360||s>4620||Math.abs(s-4490)<13||s%8)continue
  for(const side of [-1,1]){
   const x=side*(48+rand(s,side+12)*9)
   foliage(b,s,x,base(s)-.65,11+rand(s,side)*7,s%3,rand(s)*.73,0xcbd3c4)
   foliage(b,s+2,x-side*6,base(s)-.16,4.5+rand(s)*3.3,4+s%3,.27,0xccd3bd)
  }
 }
 // A continuous low valley floor behind the turn masks the edge of the bent tiles.
 if(a===4000){
   const p=pose(4030,-44,-13)
   b.quad('grass',offset(p,-325,0,-325),offset(p,325,0,-325),offset(p,325,0,325),offset(p,-325,0,325),0x9ca794,[0,0,65,0,65,65,0,65])
 }
 for(let j=3996;j<4390;j+=9){
  if(j<a||j>=z)continue
  for(let k=0;k<6;k++){
   const x=-13.1-15.5*k-rand(j,k+9)*6
   if(!clear(j,x))continue
   const size=(k===0?9.1:10.8)+rand(j,k+18)*(k===0?7:10)
   foliage(b,j,x,base(j)-1.4,size,rand(j,k)>.31?0:2,.31,0xcdded3)
   if(k>2&&j%27===0)foliage(b,j+4,x-6,base(j)-1.2,size*.87,0,-.61,0xc7d9d2)
  }
 }
 // Continue the skyline on the far side of the through road.
 for(let j=3810;j<=4095;j+=14)if(j>=a&&j<z){
   let x=-(34+rand(j)*21)-.0027*Math.max(0,j-3930)**2
   if(j>4012)x-=Math.min(84,(j-4012)*.92)
   for(let i=0;i<2;i++)if(clear(j,x-i*21)||j<3930)foliage(b,j,x-i*21,base(j)-.55,14+rand(j,i)*14,i*2,.2,0xd4dfd7)
 }
}
function lamp(b,s,x,side,height){
 const p=pose(s,x),col=0x8c989e
 const foot=(x,z)=>offset(p,x,.161,z)
 shade(b,foot(-.53,-.48),foot(.53,-.48),foot(.53,.48),foot(-.53,.48),.54)
 b.box(s,x,.199,.364,.175,.342,0x555e60,'post')
 rod(b,p,[0,.278,0],[0,1.11,0],.146,.107,0x656f72)
 rod(b,p,[0,1.08,0],[0,height-.779,0],.106,.066,col)
 rod(b,p,[0,height-.82,0],[-side*.35,height-.351,0],.065,.061,col,6)
 rod(b,p,[-side*.346,height-.36,0],[-side*2.17,height,0],.063,.043,col,6)
 b.box(s,x-side*2.372,height,.752,.075,.328,0x485159,'post')
 b.box(s,x-side*2.32,height+.077,.536,.109,.287,0x626a70,'post')
 b.box(s,x-side*2.378,height-.051,.665,.036,.252,0xe5e3da,'glow')
}
function shelter(b,s){
 const {x,platform,height,centre,depth}=busBench,seat=platform+height
 b.box(s,x,platform-.0425,2.15,.085,13,0xb6bbb8,'slab')
 for(let j=-6;j<=6;j+=3)b.box(s+j,x+.48,1.62,.122,2.96,.11,0x426067,'post')
 b.box(s,x+.48,1.5,.086,1.93,11.8,0x819398,'glass')
 b.box(s,x,3.12,2.42,.23,12.54,0x197060)
 b.box(s,x-.15,2.98,2.12,.11,12.24,0xe3dfc6)
 b.box(s,x-centre,seat-.052,depth,.066,5.7,0x825342)
 const support=height-.085
 for(let d of [-1,1])b.box(s+d*2,x-centre,platform+support/2,.30,support,.24,0x374a4f)
 // Face the boards toward the kerb and keep the bench in front of them.
 for(let d of [-1,1]){
   b.box(s+4.38*d,x+.385,1.58,.046,2.19,1.85,0x364d57,'trim')
   b.face(d<0?'ad':'timetable',s+4.38*d,x+.349,1.58,1.76,2.1,0xffffff,Math.PI/2)
 }
 b.face('station',s,x+.39,2.16,2.69,.76,0xffffff,Math.PI/2)
 for(let i=-2;i<=2;i++)b.box(s,x-centre+i*.076,seat-.0095,.065,.019,5.68,0xa27456,'trim')
}
function buildings(b,a,z){
 for(let s=a;s<z;s++){
  skyline(b,s)
  if(s===1005)shelter(b,s)
  if(s%43===2&&(s>624&&s<727||s>841&&s<1218||s>1430&&s<1580))
    tree(b,s,center(s)-.575,.26,8.98+rand(s,6)*1.38,false)
  for(let side of [-1,1]){
   const x=side===1?edge(s):west(s)
   const gap=side>0?0:4
   if(urban(s)){
    const site=streetLot(s,side)
    if(site)address(b,site)
    if(inPlaza(s))continue
    if((s+gap)%10===0&&valid(s,side)&&free(s,side)){
     const pruned=side>0&&overhead.some(u=>s>u-45&&s<u)
     tree(b,s,x+side*(inTrack(s)?1:.877),.154,9.81+rand(s)*2.52,!inTrack(s),pruned)
    }
    if((s+gap)%30===7&&valid(s,side)&&free(s,side)){
     lamp(b,s,x+side*.52,side,s<520?6.9:8.2)
    }
   }else if(canal(s)||bridge(s))continue
   else if(expressZone(s)){
    if((s+gap)%39===0&&free(s,side)&&!((s>=3875&&s<4250)&&side<0))lamp(b,s,x+side*.33,side,9.8)
    if((s+gap)%11===0&&!(s>3780&&s<4410&&side<0)){
     const size=9+rand(s,side)*9
     const crown=fitCanopy(s,x,side,size*.56+1.81+rand(s,2)*6,size)
     if(crown)foliage(b,s,crown.x,base(s)-.1,crown.height,Math.floor(rand(s,6)*4),rand(s,8),0xd5e4cd)
    }
   }else if(valid(s,side)){
    if((s+gap)%9===0&&free(s,side))tree(b,s,x+side*(1.9+rand(s)*2),base(s),8+rand(s+side)*4.6,false)
    if((s+gap)%5===0&&free(s,side))foliage(b,s,x+side*2.48,base(s),1.75+rand(s+20),4+Math.floor(rand(s)*3),rand(s),0xe0e8dd)
    if((s+gap*4)%42===0&&valid(s+14,side)&&valid(s-14,side)&&
        !canal(s+49)&&!canal(s-49))
      villageHouse(b,s,x+side*(12+rand(s)*4),side*Math.PI*.5)
   }
   if((s+gap)%17===0&&!urban(s)&&!canal(s)&&!occupies(s,side,8)&&!(side<0&&s>3780&&s<4390)){
    for(let i=0;i<2;i++){
     const crown=fitCanopy(s,x,side,22+rand(s,i)*34,11+rand(s,i+20)*12)
     if(crown)foliage(b,s,crown.x,base(s)-1,crown.height,i*2,rand(s),0xc8d9c6)
    }
   }
  }
 }
}
// Each tile is assembled off scene. Spread the next one over several frames
// so that crossing the 100 m boundary does not stall a busy junction.
function* prepare(b,a){
 b.root.name='route-'+a
 ground(b,a,a+100)
 yield
 pavement(b,a,a+100)
 yield
 for(let i=a;i<a+100;i+=25){
  buildings(b,i,i+25)
  yield
 }
 furniture(b,a,a+100)
 yield
 yield* b.bake()
}
export function city(scene,m){
 const cache=new Map(),seen=new Set(),visible=new Set()
 let index=null,next=null
 function queue(a){
  const tile=new Batch(m)
  return {a,tile,job:prepare(tile,a)}
 }
 function attach(a){
  const batch=next?.a===a?next:queue(a)
  if(batch===next)next=null
  // A reset, seek or fast replay can skip the prefetch window.
  while(!batch.job.next().done){}
  const b=batch.tile
  for(const key of b.built)seen.add(key)
  cache.set(a,b)
  scene.add(b.root)
  return b
 }
 function update(q){
  const k=Math.floor(q.s/100)*100
  if(k!==index){
   index=k
   for(const [a,b] of cache){
    if(a<k-400||a>k+600){b.dispose();cache.delete(a)}
    else b.root.visible=false
   }
   visible.clear()
   for(let a=k-200;a<=k+400;a+=100){
    const b=cache.get(a)||attach(a)
    b.root.visible=true;visible.add(b)
   }
   next?.tile.dispose()
   next=cache.has(k+500)?null:queue(k+500)
  }else if(next&&!next.ready)next.ready=next.job.next().done
  for(const b of visible)for(const fn of b.live)fn(q)
 }
 function dispose(){
  next?.tile.dispose()
  next=index=null
  for(const b of cache.values())b.dispose()
  cache.clear();visible.clear();seen.clear()
 }
 return {update,seen,cache,dispose}
}
