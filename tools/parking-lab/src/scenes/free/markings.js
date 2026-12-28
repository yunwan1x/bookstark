import * as T from 'three'
import {offset,cell,label,sheet,tex} from '../city/geom.js'
import {busStation,schoolGate} from './traffic-path.js'
import {island,islandFence} from './boarding.js'
import {stopLine,curbHeight} from './street-events.js'

const white=0xe7e6da,amber=0xe8ac39
export function paintStencils(){
  const map=tex(sheet(1024,768,c=>{
    for(let i=0;i<80;i++){
      label(c,String(i+1).padStart(2,'0'),(i%16+.5)*64,512+(Math.floor(i/16)+.5)*51.2,42,'#fff',58,800)
    }
    for(const [i,t] of ['学校','慢行','公交','停靠','上车','下车','让'].entries()){
      const x=128+256*(i%4),y=128+256*Math.floor(i/4)
      label(c,t,x,y,208,'#fff',221,800)
    }
    c.translate(768,256);c.lineWidth=12;c.strokeStyle='#fff'
    for(const x of [62,193]){
      c.beginPath();c.arc(x,162,46,0,7);c.stroke()
    }
    c.beginPath();c.moveTo(193,162)
    for(const [x,y] of [[155,53],[187,52],[155,53],[166,86],[103,86],[62,162],[133,162],[166,86],[133,162],[91,61],[69,61],[112,61]])c.lineTo(x,y)
    c.stroke()
  }))
  return new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true,alphaTest:.43,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
}
function stencil(b,p,i,w,l,h,c=white){
  b.quad('streetInk',offset(p,-w/2,h,-l/2),offset(p,w/2,h,-l/2),
    offset(p,w/2,h,l/2),offset(p,-w/2,h,l/2),c,cell(i,4,3,.003))
}
export function bayNumber(b,p,number,side){
  p.yaw+=side*Math.PI*.5
  b.quad('streetInk',offset(p,-.445,.021,-.28),offset(p,.445,.021,-.28),
    offset(p,.445,.021,.28),offset(p,-.445,.021,.28),white,cell(160+number,16,15,.0016))
}
function arrow(b,p,text){
  const pt=(x,y)=>offset(p,x,.021,y)
  const draw=(...points)=>b.quad('paint',...points.map(([x,y])=>pt(x,y)),white)
  const through=text.includes('直')
  const end=through?1.1:.27
  draw([-.104,-2.16],[.104,-2.16],[.104,end],[-.104,end])
  if(through)draw([-.456,1.07],[.456,1.07],[.009,2.34],[-.009,2.34])
  for(const d of [-1,1])if(text.includes(d===1?'右':'左')){
    const y=through?-.45:.25
    draw([-.104,y],[.104,y],[.104+d*.48,y+.66],[-.104+d*.48,y+.66])
    // The reflex vertex must meet the tip on the quad's 0–2 diagonal.
    draw([d*.41,y+.56],[d*.72,y+.36],[d*1.06,y+1.49],[d*.12,y+.86])
  }
}
// Hatch the space surrendered by the disappearing lane. The edge is
// tangent to the surviving lane at 38 m, clear of the traffic envelope.
function taper(b,r,{s,dir,merge,lanes,stop},inside){
  const width=r.width/4,inner=lanes.find(l=>!l.label)
  for(const d of [107,78]){
    if(!inside(s-dir*d))continue
    const p=r.pose(s-dir*d,inner.offset)
    if(dir<0)p.yaw+=Math.PI
    arrow(b,p,merge>0?'右':'左')
  }
  if(!inside(s-dir*38))return
  const start=merge>0?.34:r.width/2-.39,end=width-merge*.075
  const edge=d=>start+(end-start)*Math.min(1,(65-d)/27)
  const point=(d,x)=>offset(r.pose(s-dir*d,dir*x),0,.017)
  b.quad('paint',point(65,start),point(65,start+.14*merge),
    point(38,end+.14*merge),point(38,end),white)
  const limit=stop==null?17:Math.abs(s-stop)+.42
  for(let d=60;d>limit+1.55;d-=2.55){
    const x=edge(d)-.08*merge,skew=Math.abs(x-start)*.5
    if(d-skew<limit)continue
    b.quad('paint',point(d,start),point(d+.34,start),point(d+.34-skew,x),point(d-skew,x),white)
  }
}
function diamond(b,p){
  const pt=(x,v)=>offset(p,x,.018,v)
  for(const i of [-1,1])for(const j of [-1,1])
    b.quad('paint',pt(0,i*1.55),pt(.595*j,0),pt(.449*j,0),pt(0,i*1.15),white)
}
function platform(b,r){
  const box=(s,x,w,l,h,high,c,id='solid')=>{
    const p=r.pose(s,x)
    p.y+=h
    b.cuboid(p,w,high,l,c,id)
  }
  const slab=(s,x,w,l,h,c,id)=>box(s,x,w,l,h,.016,c,id)
  const {centre,width,length,top,front,rear}=island
  const low=centre-width/2,high=centre+width/2,a=busStation-length/2,z=a+length
  // Fill the full kerb depth. Continue the pavement at its actual texel
  // density and mark both sides without extruding paint into passengers.
  box(busStation,centre,width,length,top/2-.003,top,0xa59e90,'stone')
  const point=(s,x,h=top)=>offset(r.pose(s,x),0,h)
  b.quad('pavers',point(a,low),point(a,high),point(z,high),point(z,low),
    0xe0dccc,[low/4,a/4,high/4,a/4,high/4,z/4,low/4,z/4])
  for(const x of [low+.152,high-.102]){
    const p=(s,d)=>point(s,x+d,top+.004)
    b.quad('paint',p(a,-.048),p(a,.048),p(z,.048),p(z,-.048),amber)
  }
  // Protect the cycle-facing edge, leaving an unobstructed opening at
  // each zebra even if the bus stops a little short of the painted line.
  for(const [from,to] of islandFence.sections){
    const x=islandFence.x,n=Math.ceil((to-from)/2.34)
    for(let j=0;j<=n;j++){
      const s=busStation+from+(to-from)*j/n
      box(s,x,.074,.075,top+.422,.844,0x52635e,'metal')
      box(s,x,.083,.084,top+.747,.104,0xe6c073,'foil')
    }
    for(const y of [.356,islandFence.top])box(busStation+(from+to)/2,x,.066,to-from+islandFence.cap,top+y,.057,0x94a29e,'metal')
  }
  for(const [s,i] of [[busStation+front,4],[busStation+rear,5]]){
    for(const d of [-1,1])slab(s+d*.817,island.exit,1.17,.075,top+.009,white)
    const p=r.pose(s,island.exit)
    p.yaw+=Math.PI/2
    stencil(b,p,i,1.06,.64,.15,0x3f4b47)
    for(let k=-2;k<=2;k++)slab(s+k*.395,10.03,1.58,.202,.021,white,'paint')
  }
  for(let j=0;j<9;j++)slab(busStation-11+j*2.67,3.73,.115,1.64,.025,amber,'paint')
  for(const d of [-1,1])slab(busStation+11.84*d,5.56,3.7,.115,.025,amber,'paint')
  for(const [s,i] of [[503,2],[500.59,3]])stencil(b,r.pose(s,5.6),i,2.14,1.96,.023,amber)
}
export function roadMarkings(b,r,a,z){
  const inside=s=>s>=a&&s<z
  if(r.zebra&&inside(r.zebra.s)){
    const {s,half}=r.zebra
    for(let i=-Math.floor((half-.32)/.82);i*.82<=half-.32;i++){
      const x=i*.82,worn=Math.abs(Math.abs(x)-half*.5)
      const p=(k,x)=>offset(r.pose(s+k,x),0,.022)
      b.quad('paint',p(-1.88,x-.226),p(-1.88,x+.226),p(1.88,x+.226),p(1.88,x-.226),
        Math.abs(worn-.8)<.34?0xcacbc1:white)
    }
    for(const dir of [-1,1]){
      const x=dir*half*.5
      const line=r.pose(s-dir*stopLine,x)
      line.y+=.019
      b.cuboid(line,half-.52,.004,.23,white,'paint')
      const p=r.pose(s-dir*8.66,x)
      if(dir<0)p.yaw+=Math.PI
      stencil(b,p,6,1.34,2.73,.021)
      for(const d of [18,34])diamond(b,r.pose(s-dir*d,x))
    }
  }
  for(const s of r.guidance?.ramps||[])if(inside(s))for(const dir of [-1,1]){
    const edge=(d,depth)=>offset(r.pose(s+d,dir*(r.edge(s+d,dir)+depth)),0,curbHeight(d,depth)+.008)
    // A warning field across the walking line joins the through strip.
    for(const [k,l,t,u] of [[-1.45,1.45,.33,.88],[-.19,.19,.88,1.42],[-.19,.19,1.42,1.8]]){
      b.quad('pavers',edge(k,t),edge(l,t),edge(l,u),edge(k,u),0xffbd52,
        [0,0,0,(l-k)/4,(u-t)/4,(l-k)/4,(u-t)/4,0])
    }
  }
  if(r.cycle){
    for(const sign of [-1,1])for(let s=43;s<r.length-32;s+=119){
      if(!inside(s)||r.id==='school'&&Math.abs(s-busStation)<35||
        r.guidance?.ramps.some(k=>Math.abs(k-s)<6)||r.crossings?.some(c=>Math.abs(c.s-s)<c.half+2))continue
      const p=r.pose(s,sign*(r.width/2+.9))
      if(sign<0)p.yaw+=Math.PI
      stencil(b,p,7,1.09,2.42,.022)
    }
  }
  for(const guide of r.guidance?.guides||[]){
    const {dir,lanes,arrows,merge}=guide
    if(merge)taper(b,r,guide,inside)
    for(const s of arrows)if(inside(s))for(const lane of lanes){
      if(!lane.label)continue
      const p=r.pose(s,lane.offset)
      if(dir<0)p.yaw+=Math.PI
      arrow(b,p,lane.label)
    }
  }
  for(const sign of [-1,1]){
    if(r.id==='school'){
      for(const d of [18,44])if(inside(schoolGate-sign*d)){
        for(let i=0;i<2;i++)diamond(b,r.pose(schoolGate-sign*d,sign*(1.875+i*3.75)))
      }
      for(let i=0;i<2;i++){
        const d=schoolGate-sign*(27+i*2.91)
        if(!inside(d))continue
        const p=r.pose(d,sign*5.6)
        if(sign<0)p.yaw+=Math.PI
        stencil(b,p,i,2.22,2.59,.021,amber)
      }
    }
  }
  if(r.id==='school'&&inside(busStation))platform(b,r)
  if(r.id==='ramp'&&inside(93))stencil(b,r.pose(93,1.8),6,1.29,2.37,.024)
}
