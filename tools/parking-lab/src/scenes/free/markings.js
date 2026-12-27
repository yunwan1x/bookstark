import * as T from 'three'
import {offset,cell,label,sheet,tex} from '../city/geom.js'
import {busStation,schoolGate} from './traffic-path.js'
import {island,islandFence} from './boarding.js'
import {stopLine,curbHeight} from './street-events.js'

const white=0xe7e6da,amber=0xe8ac39
const directions={
  village:['左右','直右'],school:['直左','右'],avenue:['左','左直'],
  south:['直右','右'],bridge:['左','直右'],river:['直左','右'],
  home:['左','直右'],shops:['左右','直右'],yard:['左右',null],
  hutong:['直左',null],old:[null,'左右']
}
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
  const end=text.includes('直')?1.01:.45
  draw([-.102,-2.08],[.102,-2.08],[.102,end],[-.102,end])
  if(text.includes('直'))draw([-.45,.98],[.45,.98],[.01,2.34],[-.01,2.34])
  for(const sign of [-1,1])if(text.includes(sign===1?'右':'左')){
    draw([-.102,-.18],[.102,-.18],[.102+sign*.45,.62],[-.102+sign*.45,.62])
    draw([sign*.34,-.018],[sign*1.12,1.12],[sign*.34,1.03],[sign*.34,.54])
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
      const edge=(d,depth)=>offset(r.pose(s+d,dir*(half+depth)),0,curbHeight(d,depth)+.008)
      // A warning field across the walking line joins the through strip.
      for(const [k,l,t,u] of [[-1.45,1.45,.33,.88],[-.19,.19,.88,1.42],[-.19,.19,1.42,1.8]]){
        b.quad('pavers',edge(k,t),edge(l,t),edge(l,u),edge(k,u),0xffbd52,
          [0,0,0,(l-k)/4,(u-t)/4,(l-k)/4,(u-t)/4,0])
      }
    }
  }
  if(r.cycle){
    for(const sign of [-1,1])for(let s=43;s<r.length-32;s+=119){
      if(!inside(s)||r.id==='school'&&Math.abs(s-busStation)<35)continue
      const p=r.pose(s,sign*(r.width/2+.9))
      if(sign<0)p.yaw+=Math.PI
      stencil(b,p,7,1.09,2.42,.022)
    }
  }
  for(const sign of [-1,1]){
    const s=sign===1?r.length-29:29
    const options=directions[r.id]?.[sign===1?1:0]
    if(options&&inside(s))for(let i=0;i<r.lanes;i++){
      const p=r.pose(s,(i+.5)*r.width*.5/r.lanes*sign)
      if(sign<0)p.yaw+=Math.PI
      const text=options.length===2&&r.lanes===2?(options.includes('左')?(i?'直':'直左'):(i?'直右':'直')):options
      arrow(b,p,text)
    }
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
