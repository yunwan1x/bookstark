import {residentialCorner} from '../scene/residential.js'
import {movingViewport} from '../model/measures.js'
import {arc,motion,solve,finish} from '../model/drive.js'
import {mirror} from '../model/optics.js'
import {cars,local,inverse,ease,clamp} from '../model/vehicle.js'

const c=cars.b17,edge=1.98,outer=-2.43
const boll={id:'boll',label:'警示柱',x:edge+.245,z:edge+.245,h:.93,w:.164,l:.164,band:.814,radius:.08,color:0xeeb739}
// Aim at the face visible from the current mirror. The 24 facets use
// the same radii and angular phase as the physical bollard in the street.
const center=mirror('right').center
const faces=Array.from({length:24},(_,j)=>{
  const a=(2*j+1)*Math.PI/24
  return [Math.cos(a),Math.sin(a)]
})
const apothem=(boll.radius+.002)*Math.cos(Math.PI/24)
const goal={id:'bend.band',object:boll.id,label:'弯角警示柱的黄色反光带',short:'黄色反光带',planLabel:'反光带投影',
  point(f){
    const [x,,z]=local(f,center.x,center.z),dx=x-boll.x,dz=z-boll.z
    const scale=apothem/Math.max(...faces.map(([nx,nz])=>nx*dx+nz*dz))
    return [boll.x+scale*dx,boll.band,boll.z+scale*dz]
  },
  intersect(f,p,ray){
    const [x,y,z]=inverse(f,[boll.x,boll.band,boll.z])
    const c=Math.cos(f.yaw),s=Math.sin(f.yaw)
    let entry=0,exit=Infinity
    for(const [nx,nz] of faces){
      const u=c*nx+s*nz,v=-s*nx+c*nz
      const margin=apothem-u*(p.x-x)-v*(p.z-z)
      const scale=u*ray.x+v*ray.z
      if(scale<0)entry=Math.max(entry,margin/scale)
      else if(scale>0)exit=Math.min(exit,margin/scale)
      else if(margin<0)return null
      if(exit<entry)return null
    }
    return Math.abs(p.y+entry*ray.y-y)<=.082?entry:null
  }
}
const inner={id:'edge',label:'内侧路沿',kind:'stop',profile:'curb',wheel:3,
  x:edge+15,z:edge+15,w:30,l:30,h:.145,color:0x657864}
const objects=[inner,{...inner,id:'innerFront',ghost:true,wheel:1},boll,
  {id:'outer',label:'外侧围墙',x:12,z:outer-.172,w:31,l:.344,h:1.75},
  {id:'westWall',label:'左边围墙',x:outer-.172,z:12,w:.344,l:31,h:1.75}]
const outdoor={build:residentialCorner({edge,outer,boll}),origin:[2.3,0,2.4],limits:{west:outer+.23,front:outer+.23},
  sun:[.24,.925,-.19],corner:true,road:[edge,outer,4.02]}
const cameraSolids=[{x:edge+12.9,z:edge+12.9,w:24,l:24,h:1.12},{x:edge+15.5,z:edge+15.5,w:21,l:21,h:19.2}]
const diagram={
  ground(ctx){
    ctx.fillStyle='#4c6653'
    ctx.fillRect(-48,-48,96,48+outer);ctx.fillRect(-48,outer,48+outer,96)
    ctx.fillStyle='#dbc36b';ctx.fillRect(edge-.2,2.1,.066,22);ctx.fillRect(2.1,edge-.2,22,.066)
  },
  line(x,z){
    if(x<outer||z<outer||Math.min(x,z)>edge)return 0x688665
    if(Math.abs(Math.min(x,z)-edge+.175)<.035&&Math.max(x,z)>2.14)return 0xfbe0a3
    return 0x656968
  }
}
const arc90=arc(c,Math.PI/2,4.02,1.12)
const start={x:0,z:3.25+arc90.displacement.x,yaw:0}
// Integrate a smooth change of crawl speed, slowing to give the learner
// time to see the kerb. The rack and pose are functions of distance.
function rampIntegral(t,a,b){
  const u=clamp((t-a)/(b-a))
  return (b-a)*(u**3-.5*u**4)+Math.max(0,t-b)
}
const clock=t=>t-.47*rampIntegral(t,14.2,16.2)+.772*rampIntegral(t,22.05,25.2)
const path=motion(6.5+arc90.length,4.22,30.4,1.26)
function time(m){
  let a=0,b=34
  for(let j=0;j<31;j++){
    const mid=(a+b)/2
    if(clock(mid)<path.time(m))a=mid
    else b=mid
  }
  return b
}
export const turnCorner=opts=>finish(prepareTurn(opts))
export function* prepareTurn({variant=0}={}){
  const startS=3.25+[0,-.66,.66][variant]
  const begin=m=>(Math.round(time(startS+m)*30)+1)/30
  const events=[
    {id:'intro',t:0,name:'准备',look:'小区里，前面是个直角弯',see:'右侧路沿拐角有一根警示柱，前方是一段围墙。',effect:'想一想，哪只轮子会最靠近路沿？'},
    {id:'scan',t:3.45,name:'观察',look:'看人、看车，也看遮挡',see:'右侧的绿化遮住了部分出口。',effect:'先慢下来，确认安全再转弯，看不清就停。'},
    {id:'approach',t:7.02,name:'接近',look:'前后轮会走同一条线吗？',see:'直行时，本车同侧前后轮的轨迹重合。',effect:'点「从上面看」比较转弯后的四轮路径。'},
    {id:'turn',t:begin(0),name:'起打',look:'慢慢向右转动方向盘',see:'车头开始转入，后轮还没有到弯角。',effect:'白条每转一圈都会经过正上方，看圈数读数确认转角。'},
    {id:'front',t:12.77,name:'前轮',look:'右前轮已经过了弯角吗？',see:'车头右转时，右前轮正逐渐远离来路一侧的路沿。',effect:'后轮不会沿着前轮的轨迹走。'},
    {id:'look',t:15.6667,name:'右镜',look:'找右镜里黄色的反光带',see:'警示柱靠近右后侧。',effect:'不要只凭镜中的远近估计车轮间隙。'},
    {id:'inside',t:18.4,name:'内轮差',look:'比较右侧两条弧线',see:'右后轮更贴近弯角。',effect:'看右前轮已经过去时，右后轮还有多少余量。'},
    {id:'outside',t:21.20,name:'车头',look:'左前角距离外墙还有多少？',see:'内侧后轮靠近路沿时，左前角也在接近围墙。',effect:'过晚转向会压缩外侧余量。'},
    {id:'steady',t:24.10,name:'准备回正',look:'留意车身与路沿的夹角',see:'方向盘还在保持。',effect:'等车身接近平行，向左逐渐回正。'},
    {id:'straight',t:begin(arc90.length-arc90.ramp),name:'回正',look:'车身接近平行时，逐渐回正',see:'前轮向左回到正中。',effect:'白条经过顶端时，还可能差一整圈。看下方的转角读数。'},
    {id:'clear',t:begin(arc90.length),name:'通过',look:'前轮和后轮都已通过',see:'车身顺直后平稳驶离。',effect:'起打位置会随路宽、车型、视野改变，不能照搬示例。'},
    {id:'stop',t:time(6.5+arc90.length),name:'结束',look:'停车复看两条弧线',see:'换个转向时机，留意哪一处间隙先消失。',effect:'所有读数只针对本次演示。'}
  ]
  const b=yield* solve({id:'turn',title:'小区内直角转弯',name:'直角转弯',place:'小区道路',car:'b17',
    variant,start,events,objects,obstacles:()=>objects,staticObstacles:true,stopAtContact:true,goal,diagram,
    outdoor,cameraSolids,surroundings:()=>[],duration:34,branchLabels:['基准','早转','晚转'],
    angleNames:{front:'左前角',end:'出弯检查'},
    drive(t){
      const at=path.at(clock(t))
      return {at,wheel:arc90.rack(at-startS),gear:t<3.55?'P':'D'}
    },
    animate(t,p){
      const a=ease(t/3.45),corner=ease((t-7.3)/10.52),end=ease((t-22.5)/10.5)
      const [fx,,fz]=local(p,-.88,-3.595)
      const focusX=.26+1.86*corner+7*end,focusZ=5.27-3.91*corner-1.54*end
      const director=t<3.45?'intro':t<7.1?'driver':t<10.25?'top':t<12.78?'wheel':t<15.6666?'top':
        t<18.40?'right':t<21.20?'top':t<24.43?'front':t<27.69?'wheel':t<30.5?'driver':'end'
      return {director,head:-.32+.93*ease((t-3.46)/1.69)-.61*ease((t-5.89)/1.21),
        lenses:{
          intro:{pos:[2.06-.675*a,2.35-.31*a,-1.82+.48*a],at:[.34,.597,4.921],fov:48},
          top:{pos:[focusX,18,focusZ],at:[focusX,0,focusZ],up:[0,0,-1],preserveZ:true,cut:true,
            orthographic:9.68-2.21*corner+1.32*end,fitWidth:8.26},
          front:{pos:[Math.max(-1.96,fx-3.25),1.978,Math.max(-2.05,fz-2.28)],at:[fx-.224,.48,fz-.147],fov:48},
          end:{pos:[p.x+7.375,1.28,-1.579],at:[p.x+1.84,.608,p.z],fov:39}
        }}
    }})
  b.study={
    category:'低速转弯',wheels:true,strip:true,view:'right',preferred:508,lookRange:[471,555],find:'找镜里的反光带',
    tip:'点警示柱上黄色反光带的中间。',confirm:'从上面看，对比右前轮、右后轮与弯角的距离。',
    heading:'转弯时机',compare:'比较起打时机',hypothesis:'同一段路，分别少走或多走 66 厘米再向右转。路沿按轮胎截面、围墙按车身外接框估算。',
    targets:[['edge','右后轮'],['innerFront','右前轮'],['outer','外侧围墙'],['boll','警示柱']],
    sections:{approach:{wheels:true,mark:false},front:{wheels:true,mark:false},look:{wheels:true},inside:{wheels:true,mark:false},
      outside:{wheels:false,focus:'outer',inspect:'回看外侧最近时刻',mark:false},steady:{wheels:false,focus:'outer',inspect:'回看外侧最近时刻',mark:false},straight:{wheels:false,focus:'outer',inspect:'回看外侧最近时刻',mark:false}},
    loop:[365,629],question:'右前轮已经绕开内侧路沿，接下来还要防哪只轮子蹭上这个弯角？',
    answers:['左后轮','右后轮'],answer:1,why:'右后轮的弧线更靠内。即使前轮有空间，早转时右后轮也可能触及路沿。还要留意左前角和周围交通。',
    focus:'edge',inspect:'看右后轮离路沿最近时刻',detailEvent:'inside',result:'前后轮绕过路沿，左前角未触及外墙',
    viewport:entries=>movingViewport(entries,7.89),
    reading(run,i,fmt,focus){
      const gap=id=>fmt(run.frames[i].gaps.find(o=>o.id===id).d)
      if(focus==='outer')return '<div class="eyebrow">外接框至围墙 · 估算</div><strong>当前 '+gap('outer')+'</strong><p>全程最小 '+fmt(run.min.outer.d)+'</p>'
      return '<div class="eyebrow">轮胎至内侧路沿 · 估算</div><p>右前轮　'+gap('innerFront')+'<br>右后轮　'+gap('edge')+'<br>车身至外墙　'+gap('outer')+'</p>'
    }
  }
  return b
}
