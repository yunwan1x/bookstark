import * as T from 'three'
import {offset,cell,label,sheet,tex} from '../city/geom.js'
import {busStation,schoolGate} from './traffic-path.js'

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
  const slab=(s,x,w,l,h,c,id='solid')=>b.cuboid({...r.pose(s,x),y:h},w,.016,l,c,id)
  // The two gaps match the actual bus doors. A raised waiting island
  // separates the queue from bicycles passing behind the passengers.
  slab(busStation,8.32,1.61,23.95,.12,0xb9b4a9,'pave')
  for(const x of [7.68,9.03])slab(busStation,x,.097,23.96,.138,amber)
  for(const [s,i] of [[busStation+4.555,4],[busStation-.865,5]]){
    for(const d of [-1,1])slab(s+d*.817,8.37,1.17,.075,.14,white)
    const p=r.pose(s,8.38)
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
