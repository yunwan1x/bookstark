import {mall,park} from './parking-paving.js'
import {plots,frontage} from './frontage-plan.js'
import {cell,offset,rand} from '../city/geom.js'
import {tower,towerWidth,grass,courtWall,gardenPlan,recyclingBins} from './blocks.js'
import {officeCourt} from './office-court.js'
import {photoUV} from './blocks-materials.js'
import {contact} from './pavement.js'

// Geometry is baked into the existing street tiles. The glass, masonry,
// canopy lights and image atlas all follow the street's day/night controls.
const steel=0x454e52,sand=0xd3c9b7,bronze=0x9d805e
function frame(b,p,add){
  const pt=(x,y,z)=>offset(p,x,y,z)
  const pos=(u,v,w)=>{
    const [x,y,z]=pt(u,v,w)
    return {x,y,z,yaw:p.yaw}
  }
  const block=(x,y,z,w,h,l,tint,id='metal')=>{
    if(add)add(x,y,z,w,h,l)
    else b.cuboid(pos(x,y,z),w,h,l,tint,id)
  }
  const panel=(id,x,y,z,w,h,tint,uv)=>{
    if(add)return add(x,y+h/2,z,.01,h,w)
    b.quad(id,pt(x,y,z+w/2),pt(x,y,z-w/2),pt(x,y+h,z-w/2),pt(x,y+h,z+w/2),tint,uv)
  }
  return {pt,pos,block,panel}
}

function post(b,{base,id}){
  // Several plates share one atlas tile. Inset by two pixels so the lower
  // neighbouring panel never bleeds through the upper rim at a distance.
  const col=3*(1+Math.floor(id/6))+id%3,row=10+Math.floor((id%6)/3)
  const uv=cell(9*row+col,9,12,.0016)
  const slab=(y,w,h,l,c,id='metal')=>b.cuboid({...base,y:base.y+y},w,h,l,c,id)
  slab(.245,.293,.233,.272,0x757976,'stone')
  slab(1.47,.112,2.41,.11,steel)
  for(const y of [.46,.61,2.34,2.65])slab(y,.128,.058,.126,0xb7b6a6)
  slab(2.49,1.076,.829,.178,0x343d3d)
  slab(2.92,1.116,.044,.24,0x797b76)
  for(const x of [-.421,.421]){
    const [u,v,w]=offset(base,x,.371)
    b.cuboid({x:u,y:v+2.1,z:w,yaw:base.yaw},.018,.75,.195,0x898e87,'metal')
  }
  for(const [d,a] of [[-.097,0],[.097,Math.PI]]){
    const [x,y,z]=offset(base,0,2.49,d)
    b.plane('entryPrint',{x,y,z,yaw:base.yaw+a},1.024,.768,0xf1eee4,0,uv)
  }
  contact(b,base,.77,.76,.136,.43)
}

// One sloping slab per bay. Its local U origin is the row of bollards
// and V increases continuously along the shops, including at setbacks.
function forecourt(b,pt,i,far){
  const half=mall.pitch/2,u=(mall.near-14.26)/4,v=(far-14.26)/4
  const s=(i*mall.pitch-half)/4,t=(i*mall.pitch+half)/4
  b.quad('pavers',pt(mall.near,.116,-half),pt(mall.near,.116,half),
    pt(far,.114,half),pt(far,.114,-half),0xd6d4cb,[u,s,u,t,v,t,v,s])
  const part=b.parts.get('pavers')
  ;(part.forecourt??=[]).push(part.p.length/3-4)
}

// Retail arcade on the east side of the same block as the west entrance
// on Mall St. Alternate deep glazed bays with stone piers and service risers.
function shopBay(b,p,i,add){
  const {pt,pos,block,panel}=frame(b,p,add)
  const entry=Math.abs(i)<=1,corner=i===-5||i===11
  const recessed=i===-3||i===5||i===9
  const face=entry?29.4:recessed?30.8:28.1
  const h=entry?21.3:recessed?15.8:18.6
  const trim=entry?0x9c8062:recessed?0x5c584f:0xc5bdb1
  block(face+15,h/2,0,29.8,h,12,0xc5bdaf,'stone')
  block(face+14.7,h+.16,0,30.3,.35,12.02,0x8e8b83,'stone')
  if(i%3===0){
    block(face+11,h+1.56,0,8.3,2.89,8,0x858b89)
    for(let j=0;j<7;j++)block(face+6.77,h+.55+j*.334,0,.198,.121,7.6,steel)
  }
  const far=face+.4,end=face-.32
  if(b)forecourt(b,pt,i,far)
  if(corner||recessed){
    for(const z of [-5.08,5.08])block(face-.19,h/2,z,.46,h,1.67,sand,'stone')
  }
  const upper=entry?6.3:5.18
  panel('blockPhoto',face-.035,upper,0,11.98,h-upper-.49,entry?0xd1d8d4:0xd7d3c9,
    photoUV('towers',cell(entry?1:recessed?3:2,2)))
  // Extruded spandrels and caps cast a different shadow to the glazing.
  for(let j=-2;j<=2;j++)block(face-.28,(h+upper)/2,j*2.99,.63,h-upper,j%2===0?.28:.11,trim)
  for(let j=0;j<4;j++){
    const y=upper+j*(h-upper)/4
    block(face-.44,y,0,1.06,.27,12.01,steel)
    block(face-.92,y+.092,0,.143,.18,12,trim)
  }
  block(face-.24,h-.23,0,1.02,.54,12,trim,'stone')
  // Each row of eight signs is keyed to the same eight shop photos.
  // Use the foyer between the two illuminated entrance display windows.
  const sign=[6,3,2,7,0,4,1,8,14,19,5,1,23,21,10,16,9][i-mall.first]
  const store=sign%8
  panel('blockPhoto',face-.091,.15,0,11.96,upper-.42,0xe9e4db,photoUV('shop',cell(store,2,4)))
  panel('entryGlass',end,.29,0,11.94,upper-.61,0xc4d0ce)
  for(let j=-4;j<=4;j++)block(face-.42,upper/2,j*1.485,.176,upper,.081,steel)
  block(face-.45,3.29,0,.227,.106,12,steel)
  if(!entry){
    block(face-1.91,4.72,0,5.19,.29,12.04,0x604f42)
    block(face-4.52,4.68,0,.16,.66,12.01,bronze)
    // Backlit box on a separate lintel. The nameplate art is 4:1.
    block(face-.612,3.936,0,.21,1.16,11.94,0x444742)
    for(const z of [-5.29,-3.82,3.82,5.29])block(face-.728,3.936,z,.046,1.139,.024,steel)
    block(face-.75,3.94,0,.151,1.117,4.41,bronze)
    panel('blockPhoto',face-.833,3.42,0,4.283,1.04,0xf5eddf,photoUV('fascia',cell(sign,4,10,.003)))
    for(const z of [-5.72,5.72]){
      block(face-3.78,2.36,z,.42,4.65,.411,0xb9b1a5,'stone')
      block(face-3.78,.41,z,.52,.616,.53,0x5a5854,'stone')
    }
  }
  if(b)contact(b,pos(face-2.52,0,0),6.68,10.6,.132,.85)
  return {far,end}
}
function eastDoor(b,p,add){
  const {block,pos,panel}=frame(b,p,add)
  block(24.4,5.96,0,10.28,.38,33,0x5e6664)
  block(19.22,6.15,0,.44,.92,33.25,bronze)
  block(19.33,5.69,0,.41,.13,33.22,steel)
  block(25.57,9.66,0,6.83,6.89,11.2,0x2a403e,'enamel')
  panel('entryPrint',22.09,7.35,0,9.68,4.84,0xe3d4bc,cell(15,3,6,.002))
  for(const d of [-5.5,5.5])block(21.99,9.65,d,.29,6.86,.19,bronze)
  block(22.07,13.07,0,.55,.184,11.33,bronze)
  for(let k=-5;k<=5;k++){
    block(24.43,5.706,k*3.11,9.97,.129,.16,steel)
    block(24.43,5.621,k*3.11,8.82,.047,.076,0xffe2be,'lamps')
  }
  for(const d of [-15,-9,9,15]){
    block(20.26,2.91,d,.63,5.76,.63,sand,'stone')
    block(20.26,.57,d,.79,.91,.79,0x645f54,'stone')
    for(const y of [1.1,5.33])block(20.26,y,d,.74,.12,.74,bronze)
    if(b)contact(b,pos(20.26,0,d),1.91,1.5,.143,.86)
  }
  for(const d of [-6.7,0,6.7]){
    block(28.26,3.88,d,1.61,.22,6.5,steel)
    block(27.2,.13,d,2.34,.024,5.13,0x514e4b,'rubber')
    for(const side of [-1,1]){
      block(27.61,1.94,d+side*3.09,.29,3.71,.31,bronze)
      block(27.45,1.25,d+side*1.55,.09,.092,3.08,0x957d54)
    }
    panel('entryGlass',27.6,.15,d,5.97,3.6,0x8ea6a9)
  }
  for(const side of [-1,1]){
    block(16.87,.51,side*6.68,3.23,.79,4.28,0x65645f,'stone')
    block(16.87,.91,side*6.68,3.36,.13,4.46,0xc1baa9,'stone')
    if(!b)continue
    const q=pos(16.87,.91,side*6.68)
    for(const d of [-1.27,0,1.27])grass(b,q,d,0,d?1.42:1.92,d?6:14)
  }
  for(let i=-3;i<=3;i++){
    block(14.26,.55,i*1.48,.172,.88,.172,steel)
    block(14.26,.838,i*1.48,.178,.087,.178,0xb2ad96,'foil')
  }
}

function pergola(b,p,add){
  const {block,pos}=frame(b,p,add)
  const {near,step,end,half,top}=park
  block((near+step)/2,.056,0,step-near,.12,half*2,0xbdb8ad,'stone')
  block((step+end)/2,top-.126,0,end-step,.252,half*2,0xb5b0a4,'stone')
  for(let i=-4;i<=4;i++){
    for(const x of [21.11,27.47]){
      block(x,2.07,i*3.64,.285,3.83,.285,0x775239,'teak')
      block(x,.52,i*3.64,.54,.68,.54,0x787775,'stone')
      if(b)contact(b,pos(x,0,i*3.64),1.3,1.29,.195,.44)
    }
    block(24.31,4.08,i*3.64,8.74,.26,.31,0x553725,'teak')
    if(i<4)block(27.47,.56,(i+.5)*3.64,.62,.27,3.57,0x835738,'teak')
  }
  for(const x of [20.98,27.71])block(x,3.86,0,.27,.32,30.44,0x674328,'teak')
  for(let i=-26;i<=26;i++)block(24.26,4.26,i*.59,8.41,.233,.21,0x91684a,'teak')
}

export function parkingScene(b,r,a,z){
  const inside=s=>a<=s&&s<z
  for(const zone of r.zones)if(zone.base&&inside(zone.s))post(b,zone)
  const [first,last,side]=r.bays[0]
  if(r.id==='mallLot'){
    // Steering eases out of the bend through the first parking spaces.
    // The shop fronts meet on the straight surveyed row used by plan().
    const door=r.pose(mall.s)
    for(let i=mall.first;i<=mall.last;i++){
      const d=mall.s+i*mall.pitch
      if(inside(d))shopBay(b,{...r.pose(d),yaw:door.yaw},i)
    }
    if(inside(mall.s))eastDoor(b,door)
  }
  if(r.id==='parkLot'&&inside(park.s)){
    const p=r.pose(park.s)
    p.yaw+=Math.PI
    pergola(b,p)
  }
  const home=r.id==='homesLot'
  // The outlying groves sit on the verge, below the contained beds'
  // 65 mm of soil. Lower the roots, shrub bases and contact decals as
  // one planting. Seat the tower walls in the same ground.
  function lawn(d,x){
    const p=r.pose(d,x)
    p.y-=.065
    return p
  }
  for(let d=first;d<last;d+=18){
    if(!inside(d))continue
    if(home){
      const p=r.pose(d,18.8)
      courtWall(b,(u,x,y)=>offset(p,x,y,9.01-u),18.02,d)
    }
    for(const k of [-1,1]){
      if(k===side&&r.id==='mallLot')continue
      for(let j=0;j<4;j++){
        const seed=d+137*j+2.81*k
        const depth=k===side&&Math.abs(d-park.s)<29?34:18
        const x=k*(depth+rand(seed)*17),v=d+rand(seed,3)*17-8
        const p=lawn(v,x)
        grass(b,p,0,0,6.2+rand(seed,8)*8,Math.floor(rand(seed,9)*4))
        grass(b,p,3,-2,1.45+rand(seed,7)*1.89,10)
      }
    }
  }
  if(r.id==='parkLot')return
  for(let d=first+13,i=0;d<last;d+=49,i++){
    if(!inside(d))continue
    const depth=56+11*rand(d)
    tower(b,lawn(d,-depth),d*19,!home,7+Math.floor(rand(d,4)*8))
    if(r.id==='mallLot'){
      const p=r.pose(d)
      p.yaw+=Math.PI
      officeCourt(b,frame(b,p),i,depth-towerWidth(d*19)/2)
    }
    if(home)tower(b,lawn(d,42+8*rand(d,6)),d+17,false,9+i*2)
  }
}

// Replay just the rigid shapes once per road, even if a facade's render
// tile is currently unloaded. The lens also meets overhead beams and signs.
const plans=new WeakMap()
function plan(r){
  if(plans.has(r))return plans.get(r)
  const floors=[],mats=[],sections=new Map()
  function shapes(s,side,base=0){
    return (x,y,z,w,h,l)=>{
      const box={x:side*(base+x),z:s+side*z,w,l,lo:y-h/2,hi:y+h/2}
      if(box.lo>13.3)return
      if(box.hi<=.19){
        if(r.id==='mallLot'&&box.hi>.13)mats.push(box)
        return
      }
      for(let i=Math.floor((box.z-l/2-1)/12);i<=(box.z+l/2+1)/12;i++){
        if(!sections.has(i))sections.set(i,[])
        sections.get(i).push(box)
      }
    }
  }
  if(r.id==='mallLot'){
    for(let i=mall.first;i<=mall.last;i++){
      const s=mall.s+i*mall.pitch
      const bay=shopBay(null,null,i,shapes(s,1))
      floors.push({s,half:mall.pitch/2,near:mall.near,...bay,side:1})
    }
    eastDoor(null,null,shapes(mall.s,1))
  }else if(r.id==='parkLot'){
    pergola(null,null,shapes(park.s,-1))
    floors.push({...park,side:-1})
  }else if(r.id==='homesLot'){
    const [a,b,side]=r.bays[0]
    plots(r,a,b,side,(s,seed)=>{
      const {front,width,wall}=frontage(r,s,side)
      if(wall)return
      const {open,span,verge}=gardenPlan(r,seed,width)
      floors.push({s,half:span/2,near:front-.2,end:front+verge-.2,side})
      if(open)recyclingBins(shapes(s,side,front))
    })
  }
  const value={floors,mats,sections}
  plans.set(r,value)
  return value
}

export function parkingFloor({road,s,offset,y},radius=0){
  const {floors,mats}=plan(road)
  for(const f of floors){
    const depth=offset*f.side
    if(depth<f.near-radius||depth>=f.end-radius||Math.abs(s-f.s)>f.half)continue
    // A tapered row leaves turf between the sidewalk and the first slab.
    if(depth<f.near+radius&&road.edge(s,f.side)+3.5<f.near)continue
    // Adjacent shop bays share a joint. At a setback the exposed end
    // wall must still clear the whole body, as must the outer paving edge.
    if(Math.abs(s-f.s)>f.half-radius){
      const next=f.s+Math.sign(s-f.s)*2*f.half
      if(!floors.some(n=>n.s===next&&depth<n.end-radius))continue
    }
    if(road.id==='homesLot')return y+.13
    if(road.id==='parkLot')return y+(depth>=park.step?park.top:.116)
    for(const m of mats)if(Math.abs(offset-m.x)<=m.w/2&&Math.abs(s-m.z)<=m.l/2)return y+m.hi
    return y+.116-.002*(depth-f.near)/(f.far-f.near)
  }
}

export function parkingClear(q,r,lensY){
  const boxes=plan(q.road).sections.get(Math.floor(q.s/12))
  if(!boxes)return true
  const ground=lensY==null?(parkingFloor(q)??q.y+.12)-q.y:0
  const bottom=lensY==null?ground+.249:lensY-q.y-r,top=lensY==null?ground+1.756:lensY-q.y+r
  for(const b of boxes){
    if(b.lo>=top||b.hi<=bottom)continue
    const dx=Math.max(0,Math.abs(q.offset-b.x)-b.w/2)
    const dz=Math.max(0,Math.abs(q.s-b.z)-b.l/2)
    if(dx*dx+dz*dz<r*r)return false
  }
  return true
}
