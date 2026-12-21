import {Batch,point,offset,rand} from './geom.js'
import {pose,list,edge,center,express,junctions,signals,rise} from './route.js'
import {pavement,bridge,expressZone,west} from './pavement.js'
import {address} from './neighbourhood.js'
import {furniture} from './furniture.js'
import {foliage,tree} from './greenery.js'
import {riverside,canal,surface,villageHouse} from './waterside.js'
import {rod} from './roadside.js'
const urban=s=>s<2340||s>=5550
const base=s=>-.18-express(s)*7.2
const occupies=(s,side,padding)=>junctions.some(j=>(!j.side||side===j.side)&&Math.abs(s-j.s)<j.half+padding)
const valid=(s,side)=>!occupies(s,side,14)&&!bridge(s)
const signs=[18,83,262,559,616,989,1061,1207,1430,1444,1595,1895,2340,2614,2700,2750,2800,3875,4196,4460,4627,4891,5291,5605,6381,...list.filter(it=>it.sign).map(it=>it.s)]
const frames=[1680,1810,1975,2078,2173,2298,2510,3430,3730,3902]
const overhead=[1061,1207,...frames,...signals.map(j=>j.s+j.walk+4.75)]
function free(s,side){
 if(Math.abs(s-808)<9||signals.some(j=>Math.abs(s-j.s)<j.walk+10))return false
 // The closed side road at 269, one-way exit at 145 and the approach
 // round the bend to the pedestrian warning at 691 need longer sight lines.
 if(side<0)return s<234||s>274
 if(s>114&&s<140||s>664&&s<692)return false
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
  if(!urban(s)&&!canal(s)&&s%16===0){
   for(let side of [-1,1]){
    if(side<0&&s>=3750&&s<4144)continue
    const hill=(u,k)=>point(u,side*(55+k*44),base(u)+k*rise(12,34,Math.abs(u-4490))*(21+7*Math.sin(u/35+side*1.67)+4*Math.cos(u/14.7))-.7)
    b.quad('hills',hill(s,0),hill(s+16,0),hill(s+16,1),hill(s,1),0xa4b1ab,[s/104,0,(s+16)/104,0,(s+16)/104,1,s/104,1])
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
 b.box(s,x,.199,.364,.175,.342,0x555e60,'post')
 rod(b,p,[0,.278,0],[0,1.11,0],.146,.107,0x656f72)
 rod(b,p,[0,1.08,0],[0,height-.779,0],.106,.066,col)
 rod(b,p,[0,height-.82,0],[-side*.35,height-.351,0],.065,.061,col,6)
 rod(b,p,[-side*.346,height-.36,0],[-side*2.17,height,0],.063,.043,col,6)
 b.box(s,x-side*2.372,height,.752,.075,.328,0x485159,'post')
 b.box(s,x-side*2.32,height+.077,.536,.109,.287,0x626a70,'post')
 b.box(s,x-side*2.378,height-.051,.665,.036,.252,0xe5e3da,'glow')
}
function skyline(b,s,side){
 const y=base(s),x=side*(38+rand(s,7)*36),p=pose(s,x,y),w=13+rand(s,12)*9,h=21+rand(s,4)*41
 const tone=[0xbcc7c6,0xadaeab,0xcfc7bd,0xb0bfca][Math.floor(rand(s,5)*4)]
 b.box(s,x,h/2+y,w,h,w,tone,'wall')
 b.box(s,x,h+y+1.35,w*.5,2.7,w*.68,0x9da2a5)
 for(let k=0;k<4;k++){
  let a=k*Math.PI/2,dx=-w*.497,r=w*.497
  for(let j=0;j<2;j++)for(let f=0;f<h;f+=11){
    let l=j===0?dx:0,u=j===0?0:r,cap=Math.min(f+11,h)
    const left=(s%2?.505:.005),v=s%3?.007:.506
    const uv=[left,v,left+.49,v,left+.49,v+.486,left,v+.486]
    b.quad('blocks',offset(p,l,f,-w*.5-.067,a),offset(p,u,f,-w*.5-.067,a),offset(p,u,cap,-w*.5-.067,a),offset(p,l,cap,-w*.5-.067,a),0xd1dce2,uv)
  }
 }
}
function shelter(b,s){
 let x=9.68
 b.box(s,x,.19,2.15,.085,13,0xb6bbb8,'slab')
 for(let j=-6;j<=6;j+=3)b.box(s+j,x+.48,1.62,.122,2.96,.11,0x426067,'post')
 b.box(s,x+.48,1.5,.086,1.93,11.8,0x819398,'glass')
 b.box(s,x,3.12,2.42,.23,12.54,0x197060)
 b.box(s,x-.15,2.98,2.12,.11,12.24,0xe3dfc6)
 b.box(s,x-.25,.68,.5,.136,5.7,0x825342)
 for(let d of [-1,1])b.box(s+d*2,x-.25,.46,.34,.6,.24,0x374a4f)
 for(let d of [-1,1])b.face('ad',s+4.38*d,x+.41,1.58,1.76,2.1,0xffffff,-Math.PI/2)
}
function buildings(b,a,z){
 for(let s=a;s<z;s++){
  if(s===1005)shelter(b,s)
  if(s%43===2&&(s>624&&s<727||s>841&&s<1218||s>1430&&s<1580))
    tree(b,s,center(s)-.575,.26,8.98+rand(s,6)*1.38,false)
  for(let side of [-1,1]){
   const x=side===1?edge(s):west(s)
   const gap=side>0?0:4
   if(urban(s)){
    if((s+gap)%18===0&&valid(s,side)){
     const at=Math.max(...[-9,0,9].map(d=>side>0?edge(s+d):-west(s+d)))
     const v=rand(s,side),sunlit=side>0&&(s>695&&s<925||s>1250&&s<1395||s>1635&&s<1880)
     // Taller blocks sit behind low retail frontages on these boulevards.
     // Intervening gaps let sunlight through the planted canopy.
     const floors=(s<540?4:5)+Math.floor(rand(s,side+15)*(sunlit?2:s>550&&s<2240?7:4))
     address(b,s,side,at+4.35+v*1.17,17.32,floors)
    }
    if((s+gap)%10===0&&valid(s,side)&&free(s,side)){
     const pruned=side>0&&overhead.some(u=>s>u-45&&s<u)
     tree(b,s,x+side*.877,.154,9.81+rand(s)*2.52,true,pruned)
    }
    if((s+gap)%30===7&&valid(s,side)&&free(s,side)){
     lamp(b,s,x+side*.52,side,s<520?6.9:8.2)
    }
   }else if(canal(s)||bridge(s))continue
   else if(expressZone(s)){
    if((s+gap)%39===0&&free(s,side)&&!((s>=3875&&s<4250)&&side<0))lamp(b,s,x+side*.33,side,9.8)
    if((s+gap)%11===0&&!(s>3780&&s<4410&&side<0)){
     const size=9+rand(s,side)*9
     const u=x+side*(size*.553+1.81+rand(s,2)*6)
     foliage(b,s,u,base(s)-.1,size,Math.floor(rand(s,6)*4),rand(s,8),0xd5e4cd)
    }
   }else if(valid(s,side)){
    if((s+gap)%9===0&&free(s,side))tree(b,s,x+side*(1.9+rand(s)*2),base(s),8+rand(s+side)*4.6,false)
    if((s+gap)%5===0&&free(s,side))foliage(b,s,x+side*2.48,base(s),1.75+rand(s+20),4+Math.floor(rand(s)*3),rand(s),0xe0e8dd)
    if((s+gap*4)%42===0&&valid(s+14,side)&&valid(s-14,side)&&
        !canal(s+49)&&!canal(s-49))
      villageHouse(b,s,x+side*(12+rand(s)*4),side*Math.PI*.5)
   }
   if((s+gap)%33===0&&(urban(s)||expressZone(s))&&valid(s,side)&&!(side<0&&s>3690&&s<4470))skyline(b,s,side)
   if((s+gap)%17===0&&!urban(s)&&!canal(s)&&!occupies(s,side,8)&&!(side<0&&s>3780&&s<4390)){
    for(let i=0;i<2;i++){
     let r=22+rand(s,i)*34
     foliage(b,s,x+side*r,base(s)-1,11+rand(s,i+20)*12,[0,2][i],rand(s),0xc8d9c6)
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
