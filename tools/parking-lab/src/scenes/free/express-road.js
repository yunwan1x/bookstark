import * as T from 'three'
import {patch} from './pavement.js'
import {cell,label,offset,sheet,tex} from '../city/geom.js'
import {signMaterial} from '../highway/highway-texture.js'

const W=0xf4f3e7,amber=0xffc02c,steel=0x90999d
const at=(p,y=0)=>[p.x,p.y+y,p.z]
const fixture=(b,p,w,h,l,y,c,id='solid')=>b.cuboid({...p,y:p.y+y},w,h,l,c,id)
const signs=[
  ['ETC 专用','20 km/h　↓'],['人工取卡','小客车　↓'],['人工缴费','小客车　↓'],
  ['G3　北岭方向','加速车道　↖'],['云栖服务区','停车　餐饮　加油　充电'],
  ['云栖服务区　↗','右侧驶入　减速慢行'],['G40　滨河','滨河出口　↑'],
  ['应急停车带　↗','非紧急情况禁止停车'],['滨河出口　↗','双桥路　市区'],
  ['G3　北岭　↑','东枢纽　继续环行'],['东枢纽　↗','滨河方向　返程匝道'],
  ['滨河收费站','ETC　｜　人工缴费'],['双桥路　↑','滨河街　市区'],
  ['G3　北岭高速','限速 100 km/h'],['G40　滨河高速','限速 100 km/h'],
  ['连续弯道','谨慎驾驶'],['左侧合流　↖','减速让行'],['↖　主线','注意汇入车辆'],
  ['青岚收费站','ETC　｜　人工取卡'],['云栖服务区　2 km','停车　餐饮　加油　充电'],
  ['滨河出口　1 km','提前选择右侧车道'],['滨河出口　500 m','右侧驶出　↗'],
  ['东枢纽　500 m','返程匝道　↗'],['返回市区　↑','滨河收费站'],
  ['青岚隧道','长度 501 m　开灯行驶'],['北岭隧道','长度 920 m　开灯行驶']
]
export function guideMaterial(){
  const board=tex(sheet(2048,1792,c=>{
    for(const [i,[title,sub]] of signs.entries()){
      c.save();c.translate(i%4*512,Math.floor(i/4)*256)
      c.fillStyle=i===12?'#195291':i===15?'#eeb630':'#086647'
      const white=i===15?'#222b28':i===0?'#fee458':'#f5fcf6'
      c.fillRect(0,0,512,256)
      c.lineWidth=6;c.strokeStyle=white;c.beginPath();c.roundRect(10,10,492,236,14);c.stroke()
      label(c,title,256,91,77,white,452,750)
      label(c,sub,256,189,45,white,454,600)
      c.restore()
    }
  }))
  return signMaterial({map:board,emissiveMap:board,emissive:0x474743,vertexColors:true,side:T.DoubleSide})
}
function rail(b,a,e,i){
  const angle=Math.atan2(e.x-a.x,a.z-e.z)
  const at=(p,h,u=0)=>[p.x+Math.cos(angle)*u,p.y+h,p.z+Math.sin(angle)*u]
  const strip=(u,v,d,t,c)=>b.quad('metal',at(a,v,u),at(a,t,d),at(e,t,d),at(e,v,u),c)
  strip(.078,.49,0,.575,0xaab3b3);strip(0,.575,.078,.668,0x899398)
  strip(.078,.668,0,.762,0xc1c7c6);strip(0,.762,.078,.84,0xa8b0ae)
  const length=Math.hypot(e.x-a.x,e.z-a.z)
  const count=length<2.2?(i%2):Math.ceil(length/5.2)
  for(let j=0;j<count;j++){
    const t=(j+.5)/count
    const p={x:a.x+t*(e.x-a.x),y:a.y+t*(e.y-a.y),z:a.z+t*(e.z-a.z),yaw:angle}
    fixture(b,p,.123,.895,.125,.446,steel,'metal')
    if((i+j)%5===1)fixture(b,p,.143,.16,.156,.948,W,'light')
  }
}
function apron(b,a,e,toll){
  const p=[a.l,a.r,e.r,e.l]
  const slab=toll&&Math.abs((a.d+e.d)/2)<94
  const uv=p.flatMap(k=>{
    if(!slab)return [k.x/6.2,k.z/6.2]
    const {l,s}=toll.local(k)
    return [l,s]
  })
  b.quad(slab?'cement':'road',...p.map(q=>at(q)),slab?0xd8d8d1:0xffffff,uv)
  // A rounded edge line parallel to the changing width, not the chord.
  const edge=(u,v)=>{
    const P=(a,b,dist)=>{
      const k=dist/Math.max(.001,Math.hypot(b.x-a.x,b.z-a.z))
      return [a.x+(b.x-a.x)*k,a.y+.012,a.z+(b.z-a.z)*k]
    }
    const a0=a[u],b0=a[v],a1=e[u],b1=e[v]
    if(Math.hypot(a0.x-b0.x,a0.z-b0.z)<1.2)return
    b.quad('paint',P(a0,b0,.375),P(a0,b0,.521),P(a1,b1,.521),P(a1,b1,.375),W)
  }
  if(a.left&&e.left)edge('l','r')
  if(a.right&&e.right)edge('r','l')
  if(Math.max(a.r.y,e.r.y)>.065){
    for(const [p,q] of [[a.r,e.r],[e.l,a.l]])b.quad('solid',at(p),at(q),at(q,-.78),at(p,-.78),0xa9aaa0)
    b.quad('solid',at(a.l,-.78),at(e.l,-.78),at(e.r,-.78),at(a.r,-.78),0x797d72)
  }
}
function gantry(b,p,left,right=undefined,width=7.8){
  const post=(x,y,h,w,c=steel)=>{
    const [u,Y,z]=offset(p,x,y)
    b.cuboid({x:u,y:Y,z,yaw:p.yaw},w,h,w,c)
  }
  const high=right===undefined?6.25:6.91
  const side=(right===undefined?.5:1)*width+.57
  for(const k of [-1,1]){
    post(side*k,high*.5,high,.196)
    post(side*k,.375,.75,.46,0x7a817e)
    post(side*k,.827,.095,.246,amber)
  }
  for(const y of [high-.69,high+.69])fixture(b,p,side*2+.28,.14,.153,y,steel)
  for(let j=-side;j<=side;j+=1.04)post(j,high,1.44,.07)
  const board=(x,i)=>{
    const h=width*.406
    const [X,y,z]=offset(p,x,high,-.17)
    b.cuboid({x:X,y,z,yaw:p.yaw},width+.04,h+.04,.128,0x687778)
    const [u,,v]=offset(p,x,high,-.241)
    b.plane('boards',{x:u,y,z:v,yaw:p.yaw},width,h,W,0,cell(i,4,7,.002))
  }
  if(right===undefined)board(0,left)
  else{board(-.514*width,left);board(.514*width,right)}
}
function arrow(b,p){
  const v=(x,z)=>offset(p,x,.019,z)
  b.quad('paint',v(-.117,-2.1),v(.117,-2.1),v(.117,1.04),v(-.117,1.04),W)
  for(const k of [-1,1])b.quad('paint',v(.577*k,.406),v(.663*k,.509),v(0,2.3),v(0,1.171),W)
}
function dash(put,a,c,width=.185){
  const u=(c.z-a.z),v=a.x-c.x,r=width*.5/Math.hypot(u,v)
  const point=(p,k)=>[p.x+u*k*r,p.y+.022,p.z+v*k*r]
  put(a,b=>b.quad('paint',point(a,1),point(a,-1),point(c,-1),point(c,1),W))
}
function taper(put,{p,pose,length}){
  // The broken line ends before the diagonal hatch and reflective nose.
  const d0=length-Math.min(66,length*.47)
  for(let d=0;d<d0;d+=9)dash(put,pose(d,8.04),pose(Math.min(d0,d+3.8),8.04))
  const outside=d=>8.04+1.88*(d-d0)/(length-d0)
  for(let d=d0;d<length;d+=4){
    const end=Math.min(length,d+4)
    dash(put,pose(d,8.04),pose(end,8.04))
    dash(put,pose(d,outside(d)),pose(end,outside(end)))
    if(d>d0+6&&end+2.2<length)dash(put,pose(d,8.05),pose(d+1.95,outside(d+1.95)),.36)
  }
  put(p,b=>{
    fixture(b,p,.48,.85,1.65,.448,0xe8a317)
    fixture(b,p,.494,.14,1.65,.188,0x303732)
    fixture(b,p,.494,.14,1.65,.578,0x303732)
    fixture(b,p,.082,1.4,.066,.963,steel)
    fixture(b,p,.51,.73,.073,1.494,0x145942)
    for(let i=0;i<3;i++){
      const a=1.16+.19*i
      const q=(x,y)=>offset(p,x,y,-.041)
      b.quad('light',q(-.225,a),q(.225,a+.193),q(.225,a+.28),q(-.225,a+.087),W)
    }
  })
}
export function expressRoad(net,put){
  const {rails,sites,strips,tapers}=net.express
  for(const t of tapers)taper(put,t)
  for(const [id,s,x,w,len] of [
    ['G3park',116,7.12,1.41,4.7],['G40bay',587,7.38,.83,3.79],
    ['emergencyLane',405,-.87,1.22,3.51],['serviceLane',98,.43,.71,3.18],
    ['returnRamp',124,1.23,.86,2.85]
  ]){
    const r=net.get(id)
    put(r.pose(s,x),b=>patch(b,r,s,x,w,len))
  }
  for(const id of ['G3park','G40bay']){
    const r=net.get(id)
    for(let d=-344;d<344;d+=9){
      const s=d+r.length*.5
      if(Math.abs(d)<(id==='G3park'?144:d<0?188:88))dash(put,r.pose(s,8.04),r.pose(s+9,8.04))
      else dash(put,r.pose(s,8.04),r.pose(s+3.8,8.04))
    }
  }
  for(const [i,[a,e]] of rails.entries())put(a,b=>rail(b,a,e,i))
  for(const {road,sections} of strips){
    for(let i=1;i<sections.length;i++)put(sections[i].r,b=>apron(b,sections[i-1],sections[i]))
    for(let s=330;s<road.length-310;s+=210){
      const p=road.pose(s)
      put(p,b=>arrow(b,p))
    }
  }
  for(const site of sites){
    const rows=site.bounds
    for(let i=1;i<rows.length;i++){
      // The city T-junction already owns the horizontal apron.
      if(site.toll&&Math.abs(rows[i].d+rows[i-1].d)>798)continue
      put(rows[i].r,b=>apron(b,rows[i-1],rows[i],site.toll?site:null))
    }
    if(!site.toll)continue
    for(const p of site.posts)put(p,b=>{
      fixture(b,p,.266,.928,.266,.464,0xd04b29)
      for(const y of [.58,.76])fixture(b,p,.272,.105,.272,y,0xf2f0d6)
    })
    for(const d of [-256,246]){
      const p=site.world(7.5,d)
      put(p,b=>gantry(b,p,d<0?site.entry?18:11:site.entry?3:12,undefined,8.02))
    }
    for(const s of [-330,-280,282,352]){
      if(s<(site.entry?-410:-304)||s>(site.entry?304:410))continue
      const p=site.world(7.5,s)
      put(p,b=>arrow(b,p))
    }
  }
  const signs=(id,list)=>{
    const road=net.get(id)
    for(const [s,left,right,width=6.7] of list){
      const p=road.pose(s<0?road.length+s:s,road.custom?0:4.38)
      put(p,b=>gantry(b,p,left,right,width))
    }
  }
  signs('merge',[[532,13],[2360,15],[-525,3]])
  signs('G3',[[160,13],[391,19],[1700,4],[-63,14,5,4.72]])
  signs('G40',[[177,14],[610,6],[-72,6,7,4.72]])
  signs('G40north',[[-1000,20],[-500,21],[-38,9,8,4.72]])
  signs('G40south',[[-500,22],[-42,9,10,4.72]])
  signs('returnRamp',[[474,23],[-499,16]])
  signs('G3south',[[660,13],[3590,15],[12600,14],[-456,17]])
  signs('leave',[[472,23]])
  signs('tollApproach',[[445,11]])
}
