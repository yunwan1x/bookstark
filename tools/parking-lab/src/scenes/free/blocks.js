import {plazaPlot} from './parking-paving.js'
import {stationAt} from './heavy-stations.js'
import {streetDrains,streetCovers} from './road-features.js'
import {market,nearChannel,onStreet,template,frontage,plots,plotSite} from './frontage-plan.js'
import {contact} from './pavement.js'
import {cell,offset,rand} from '../city/geom.js'
import {pose} from '../city/route.js'
import {housingDetails} from './housing.js'
import {address} from '../city/neighbourhood.js'
import {shadeTree,groundCover,lowPlanter} from './planting.js'
import {willow} from '../city/greenery.js'
import {villageHouse} from '../city/waterside.js'
import {curtainUV} from '../city/skyline.js'
import {photoUV,place,towerFace} from './blocks-materials.js'
import {schoolGate,busStation} from './traffic-path.js'
import {bench,schoolFence} from './boarding.js'
export {blockMaterials} from './blocks-materials.js'

const sides=[-1,1],pi=Math.PI

export function planted(b,p,variant,river=false){
  const station=78+18*variant
  const height=6.7+rand(variant,1)*2.41
  if(!river)return shadeTree(b,p,height,true,variant%3===0)
  place(b,'willow'+variant,p,source=>{
    willow(source,station,6,height)
    return pose(station,6)
  })
}
export function house(b,p,variant,scale=1){
  const s=4895+variant*17
  place(b,'house'+variant,p,source=>{
    villageHouse(source,s,12,pi/2,variant%3===0?4.07:5.94+rand(s)*1.68)
    return pose(s,12)
  },scale)
}
export function grass(b,frame,u,x,h,v){
  const [X,y,z]=offset(frame,x,0,u)
  const p={x:X,y,z,yaw:frame.yaw}
  if(h>4)return shadeTree(b,p,h,false,v===1)
  groundCover(b,p,h,v,X+z*31)
}
export function gardenPlan(r,seed,width){
  const park=r.district==='park'
  const open=park||rand(seed,31)<.36
  return {park,open,span:Math.min(17.83,width),verge:open?3.3:1.32}
}
function garden(b,p,seed,r={},width=17.83,apron=.13){
  const box=(x,y,d,w,h,l,c,mat='stone')=>{
    const [X,Y,Z]=offset(p,x,y,d)
    b.cuboid({x:X,y:Y,z:Z,yaw:p.yaw},w,h,l,c,mat)
  }
  const {park,open,span,verge}=gardenPlan(r,seed,width)
  const low=park?.14:.34+rand(seed,6)*.21
  const top=(d,x)=>offset(p,x,apron,d)
  const half=span*.5
  b.quad('stone',top(-half,-.2),top(half,-.2),top(half,verge),top(-half,verge),0xb8b4a6)
  box(verge,.05,0,.31,low+.16,span,park?0x938e7c:0xabaa9d)
  box(verge,.151+low/2,0,.399,.079,span,0x737467)
  contact(b,p,1.42,half,apron+.014,.28)
  const count=7+Math.floor(rand(seed,9)*4)
  const soil=(d,x)=>offset(p,x,.065,d)
  b.quad('blockPhoto',soil(-half,verge),soil(half,verge),soil(half,verge+8),soil(-half,verge+8),
    0x657345,photoUV('stone'))
  const [x,y,z]=offset(p,verge+2.22,0)
  contact(b,{x,y,z,yaw:p.yaw},5.78,half,.079,.74)
  for(let i=0;i<count;i++){
    const d=((i+.3+.52*rand(seed,11+i))/count-.5)*span
    const depth=verge+.94+rand(seed,i)*1.28
    const h=.79+rand(seed,i+21)*1.29
    grass(b,p,d,depth,h,[6,10,14,6][Math.floor(rand(seed,i+28)*4)])
    const [x,y,z]=offset(p,depth,0,d)
    contact(b,{x,y,z,yaw:p.yaw},h,h*1.3,.084,.72)
    if(i%2===0)grass(b,p,d+.42,verge+.62,.46+rand(seed,i+54)*.45,11)
  }
  for(let i=-1;i<=1;i++){
    const d=i*span*.33+(rand(seed,i+4)-.5)*2.1
    const h=5.4+rand(seed,i+16)*6.2
    grass(b,p,d,verge+2+rand(seed,i)*5.4,h,[0,1,2,3,8,9][Math.floor(rand(seed,44+i)*6)])
  }
  if(park&&rand(seed,30)<.52){
    // Sawn slats on two cast supports facing the path.
    for(const d of [-.74,.74]){
      box(2.08,.347,d,.51,.445,.096,0x444744,'metal')
      box(2.35,.756,d,.075,.66,.087,0x444744,'metal')
    }
    for(let k=0;k<4;k++){
      box(1.91+k*.114,.586,0,.092,.052,2.05,0x98694a,'teak')
      box(2.31,.715+k*.11,0,.045,.088,2.05,0x875841,'teak')
    }
    contact(b,p,2.86,1.92,.14,.43)
  }else if(r.lot&&!park&&open){
    recyclingBins(box)
    const pt=(u,v)=>offset(p,2.852,v,u)
    b.quad('blockPhoto',pt(-.96,1.37),pt(.96,1.37),pt(.96,2.09),pt(-.96,2.09),0xd7e5de,photoUV('banner'))
  }
}

export function recyclingBins(box){
  for(let i=0;i<3;i++){
    const d=i*.694-.69
    box(2.72,.56,d,.53,.84,.572,[0x406e58,0x456573,0x616463][i],'plastic')
    box(2.71,1.02,d,.58,.104,.607,0x414846,'rubber')
    box(2.444,.72,d,.02,.14,.26,0xdad9c5,'enamel')
  }
  box(2.92,1.72,0,.12,.91,2.12,0x4e6567,'metal')
  for(const d of [-.99,.99])box(2.92,.68,d,.068,1.25,.068,0x666869,'metal')
}

function laneFront(b,p,seed){
  // Keep the walking strip clear. Pipes, cables and pots stay against
  // the garden wall in the recessed part of the frontage.
  const at=(d,x,h)=>offset(p,x,h,d)
  const box=(d,x,y,w,h,l,c,mat='metal')=>{
    const [X,Y,Z]=at(d,x,y)
    b.cuboid({x:X,y:Y,z:Z,yaw:p.yaw},w,h,l,c,mat)
  }
  box(-4.27,-.097,1.2,.104,2.19,.104,0x85867a)
  for(const h of [.47,1.87])box(-4.27,-.086,h,.183,.062,.178,0x444544)
  // The cable is tensioned between two wall cleats on this wall, never
  // across the break between plots. Its low point clears the meter doors.
  const sag=.158+.197*rand(seed,71)
  for(const d of [-8.84,-2.51])box(d,-.096,2.251,.216,.103,.104,0x454540)
  for(let j=0;j<6;j++){
    const pos=(i,h)=>at(-8.84+1.055*i,-.16,2.24-sag*Math.sin(i*pi/6)+h)
    b.quad('solid',pos(j,0),pos(j+1,0),pos(j+1,.026),pos(j,.026),0x343438)
  }
  const service=rand(seed,77)
  if(service<.54){
    const d=-3.402,y=1.437+rand(seed,72)*.148
    box(d,-.204,y,.399,.706,.982,0xb9b5a8,'enamel')
    b.quad('blockPhoto',at(d+.492,-.408,y-.351),at(d-.492,-.408,y-.351),
      at(d-.492,-.408,y+.351),at(d+.492,-.408,y+.351),0xe5e0cd,photoUV('kit',cell(2,3)))
    for(const k of sides){
      const u=d+k*.353
      box(u,-.225,y-.387,.47,.074,.069,0x56544d)
      b.quad('metal',at(u,-.031,y-.655),at(u,-.391,y-.41),
        at(u,-.337,y-.41),at(u,-.031,y-.58),0x6e6b62)
    }
    box(-4.015,-.115,y-.15,.057,.058,.352,0xb2a899)
    box(-4.175,-.115,(y+.04)/2,.056,y-.31,.056,0xafa79a)
  }else if(service<.8){
    const d=-3.331
    box(d,-.191,.772,.391,1.108,.91,0x636e61,'enamel')
    box(d,-.181,.172,.421,.144,.963,0x817e73,'stone')
    b.quad('blockPhoto',at(d+.437,-.392,.25),at(d-.437,-.392,.25),
      at(d-.437,-.392,1.314),at(d+.437,-.392,1.314),0xd6d9c6,photoUV('kit',cell(6,3)))
  }
  contact(b,p,.92,8.45,.139,.48)
  if(rand(seed,33)<.4)return
  for(let i=0;i<3;i++){
    const d=-6.95+.57*i,x=-.31
    const h=.22+rand(seed,i)*.17
    box(d,x,.12+h*.5,.394,h,.426,i?0x854f3a:0x625443,'stone')
    box(d,x,.12+h,.435,.073,.467,0xab745a,'stone')
    grass(b,{...p,y:p.y+h},d,x,.64+.55*rand(seed,17+i),10)
  }
}

export function courtWall(b,point,w,seed){
  const n=Math.ceil(w/2.12)
  for(let j=0;j<n;j++){
    const a=w*j/n,t=w*(j+1)/n
    const start=rand(seed,j+8)*.24,end=.77+.23*rand(seed,j+12)
    const [low,high]=rand(seed,j+16)<.5?[start,end]:[end,start]
    const finish=[low,0,high,0,high,1,low,1]
    const strip=(id,x,y,z,h,c)=>b.quad('blockPhoto',
      point(a,x,y),point(t,x,y),point(t,z,h),point(a,z,h),c,photoUV(id,id==='plaster'?finish:undefined))
    strip('brick',0,-.48,0,.57,0xb8b4a8)
    strip('plaster',0,.57,0,2.31,rand(seed,j+34)<.4?0xc6c4bc:0xd4d0c6)
    strip('brick',0,2.31,-.22,2.39,0x8a8a81)
    strip('roof',-.22,2.39,.19,2.62,0xaaa6a1)
    strip('roof',.19,2.62,.56,2.39,0x989799)
    strip('brick',.36,2.39,.36,-.48,0xbeb8a7)
    if(j===0||j===n-1){
      const k=j===0?a:t
      b.quad('blockPhoto',point(k,0,-.34),point(k,.36,-.34),point(k,.36,2.39),point(k,0,2.39),0xb3b3af,photoUV('brick'))
    }
  }
  if(w<2||rand(seed,27)<.24)return
  const ad=rand(seed,8)>.77
  const width=ad?1.68:.613,h=ad?.91:.65
  const a=(w-width)/2,z=(w+width)/2
  b.quad('blockPhoto',point(a,-.028,1.03),point(z,-.028,1.03),point(z,-.028,1.03+h),point(a,-.028,1.03+h),
    0xffffff,photoUV(ad?'notice':'meter'))
  if(!ad){
    // Recessed meter box with the feed travelling up into the eaves.
    for(const v of [a+.103,a+.209,z-.086]){
      b.quad('solid',point(v,-.031,1.67),point(v+.027,-.031,1.67),point(v+.027,-.031,2.34),point(v,-.031,2.34),0x444841)
    }
    b.quad('solid',point(a,-.028,1.03),point(z,-.028,1.03),point(z,0,1.03),point(a,0,1.03),0x524d42)
    for(const u of [a,z])b.quad('solid',point(u,0,1.03),point(u,-.028,1.03),point(u,-.028,1.68),point(u,0,1.68),0x605e56)
  }else{
    // A shallow framed public notice board instead of a floating print.
    for(const u of [a,z])b.quad('metal',point(u,0,1.027),point(u,-.039,1.027),
      point(u,-.039,1.944),point(u,0,1.944),0x615748)
    for(const y of [1.027,1.944])b.quad('metal',point(a,0,y),point(a,-.047,y),
      point(z,-.047,y),point(z,0,y),0x887865)
  }
}

function lot(b,r,s,side,seed){
  if(plazaPlot(r,s,side))return
  const {frame,width,front,wall,scale}=frontage(r,s,side)
  if(wall){
    // Follow both kerbs through the two blind corners, leaving the full
    // pedestrian strip and the sight line between neighbouring lampposts.
    const at=(u,x,y)=>{
      const p=r.pose(s+side*(9-u),side*(front+x))
      return [p.x,p.y+y,p.z]
    }
    courtWall(b,at,18,seed)
    if(width>10)grass(b,frame,0,5.12,8.4,2)
    return
  }
  const id=template(r,s,side,seed)
  if(id==='garden')return garden(b,frame,seed,r,width)
  if(id==='house'){
    // Street-facing stone thresholds, ridge tiles and downpipes. The
    // setback keeps the roof edge outside the walking strip.
    const [x,y,z]=offset(frame,5.56,0,1.85)
    house(b,{x,y,z,yaw:frame.yaw},Math.floor(rand(seed,11)*10),Math.min(1,width/14))
    if(width>16){
      courtWall(b,(u,x,y)=>offset(frame,x,y,-2.35-u),6.65,seed)
      grass(b,frame,-5.38,3.38,4.74,2)
      if(r.district==='old'||r.kind==='alley')laneFront(b,frame,seed)
    }
    return
  }
  contact(b,frame,1.01,width*.57,.136,.46)
  if(market.includes(id)){
    const pane=(x,z)=>offset(frame,x,.141,z)
    for(const u of [-4.3,4.3])b.quad('pool',pane(-2.61,u-4.36),pane(1.6,u-4.36),
      pane(1.6,u+4.36),pane(-2.61,u+4.36),0xffedcf)
  }
  // The pavement is 12 cm above the road here (15.4 cm in training).
  // The outside corner of a direction sign must remain legible, even
  // when the adjacent shop projects into that line of sight.
  const flush=r.guides?.some(g=>side===g.side&&Math.abs(s-g.s)<12)
  place(b,(flush?'flush':'plot')+id,frame,source=>{
    const site=plotSite(id)
    site.flushSigns=flush
    address(source,site,housingDetails)
    return pose(id,site.setback,.034)
  },scale,seed)
}

export function skyline(b,r,s,side,seed){
  // Use repeated four-floor facade panels and a recessed roof plant instead
  // of a featureless background block. The far row needs no shop fittings.
  const business=r.id==='avenue'||r.id==='south'
  const p=r.pose(s,side*(49+rand(seed,24)*16))
  const levels=business?8+Math.floor(rand(seed,16)*12):6+Math.floor(rand(seed,16)*8)
  tower(b,p,seed,business,levels)
}

export const towerWidth=seed=>17+10*rand(seed)
const towerDepth=seed=>13+6*rand(seed,4)
export function tower(b,p,seed,business,levels){
  const w=towerWidth(seed),d=towerDepth(seed)
  const rise=business?3.8:3.1,h=levels*rise,kind=Math.floor(rand(seed,19)*4)
  const pt=(u,y,v)=>offset(p,u,y,v)
  // Retreat on a complete floor line. Carry the lower footprint through
  // the podium and finish the open terrace before starting the crown.
  const retreat=levels>=9&&rand(seed,37)<.58
  const step=retreat?4*Math.floor((levels-3)/4):levels
  const recess=retreat?1.29+rand(seed,38)*1.39:0
  const cap=business?0x8d999f:0xb6b2a9
  const tints=business?[0xc3cfd5,0xd7d8cd,0xd7e4dd,0xd0dee6]:[0xe6dfd1,0xcacdd2,0xdec5ab,0xd9d6ce]
  const skin=Math.floor(rand(seed,39)*tints.length)
  for(let i=0;i<levels;i+=4){
    const height=Math.min(4,levels-i)*rise
    const x=w*.5-(i>=step?recess:0),z=d*.5-(i>=step?recess*.61:0)
    for(const side of sides){
      const panel=(direction,j)=>{
        const span=direction?z:x,v=side*(direction?x:z)
        const at=(u,y)=>direction?pt(v,y,u):pt(u,y,v)
        // Mirror whole photographic bays, never a partial storey.
        const reverse=rand(seed+i,j+side*11+(direction?34:71))<.5
        const a=span*(reverse?j+1:j),end=span*(reverse?j:j+1)
        const A=at(a,i*rise),B=at(end,i*rise),C=at(end,i*rise+height),D=at(a,i*rise+height)
        const tint=tints[(skin+(direction?0:1)+(j?0:2))%4]
        if(business)towerFace(b,A,B,C,D,curtainUV(kind,span,height/rise),tint)
        else{
          const uv=cell(kind,2)
          uv[5]=uv[7]=uv[1]+.49*height/(4*rise)
          b.quad('blockPhoto',A,B,C,D,tint,photoUV('blocks',uv))
        }
      }
      for(const axis of [true,false])for(const j of [-1,0])panel(axis,j)
    }
  }
  const topWidth=w-recess*2,topDepth=d-1.22*recess
  if(retreat)b.cuboid({...p,y:p.y+step*rise},w+.22,.47,d+.22,cap)
  b.cuboid({...p,y:p.y+h+.25},topWidth+.28,.54,topDepth+.28,cap)
  const coreHeight=1.58+rand(seed,42)*2.1
  const [x,y,z]=pt((rand(seed,43)-.5)*topWidth*.39,h+.51+coreHeight/2,0)
  b.cuboid({x,y,z,yaw:p.yaw},topWidth*(.24+.28*rand(seed,41)),coreHeight,topDepth*.43,0x939699)
}

function shelter(b,r){
  const frame=r.pose(busStation,r.edge(busStation,1))
  const pos=(d,y,u)=>{
    const [x,h,z]=offset(frame,d,y+bench.pavement,u)
    return {x,y:h,z,yaw:frame.yaw}
  }
  const box=(d,y,u,w,h,l,c,id='metal')=>b.cuboid(pos(d,y,u),w,h,l,c,id)
  const steel=0x334643,cap=0x357263,alloy=0xa8b1b0
  box(1.71,2.78,0,2.92,.18,12.65,cap)
  box(1.76,2.67,0,2.53,.078,12.42,0xbcbab2)
  box(.253,2.72,0,.096,.245,12.67,steel)
  for(const u of [-5.92,-2.02,2.02,5.92]){
    box(2.52,1.36,u,.13,2.72,.157,steel)
    box(2.52,.133,u,.21,.26,.24,alloy)
    box(1.79,2.53,u,2.46,.212,.127,steel)
    const p=(d,y)=>offset(frame,d,y,u)
    contact(b,pos(2.52,0,u),.46,.51,.011,.6)
    b.quad('metal',p(2.49,2.14),p(2.49,2.31),p(1.72,2.65),p(1.44,2.65),alloy)
  }
  for(const sign of sides){
    const u=sign*4.01
    box(2.52,1.46,u,.09,1.85,3.65,steel)
    if(sign===1){
      // A portrait timetable next to a local bakery advert. Leave the
      // narrow mullion between the two under the same protective glass.
      b.plane('blockPhoto',pos(2.46,1.46,u+.94),1.6,1.69,0xffffff,pi/2,photoUV('schedule'))
      const bread=[.048,.769,.187,.769,.187,.941,.048,.941]
      b.plane('blockPhoto',pos(2.46,1.268,u-.825),1.83,1.306,0xf7ead6,pi/2,photoUV('shop',bread))
      b.plane('blockPhoto',pos(2.46,2.113,u-.825),1.83,.384,0xffffff,pi/2,photoUV('fascia',cell(0,4,10)))
      box(2.46,1.46,u+.111,.028,1.69,.06,alloy)
    }else b.plane('blockPhoto',pos(2.46,1.46,u),3.48,1.69,0xffffff,pi/2,photoUV('banner'))
    b.plane('entryGlass',pos(2.427,1.46,u),3.48,1.69,0xddeef6,pi/2)
    box(2.434,.592,u,.057,.056,3.52,0x1f3232,'rubber')
    for(const y of [.498,2.423])box(2.52,y,u,.192,.124,3.75,alloy)
    for(const d of [-1,1])box(2.52,1.46,u+d*1.82,.164,1.82,.077,alloy)
  }
  // Wind screen held between the inner uprights. The waist rail is
  // behind the seats, leaving the standing and boarding paths clear.
  for(const sign of sides){
    b.plane('entryGlass',pos(2.51,1.46,sign*.986),1.924,1.972,0x9bbab7,pi/2)
    box(2.48,1.274,sign*.986,.022,.048,1.944,cap)
    box(2.48,1.217,sign*.986,.022,.029,1.944,alloy)
  }
  for(const y of [.46,2.476])box(2.52,y,0,.093,.071,4.02,steel)
  box(2.522,1.464,0,.082,2.003,.064,alloy)
  box(2.44,1.57,0,.084,.127,4.14,steel)
  for(let i=-2;i<=2;i++){
    const u=i*bench.pitch
    box(bench.depth,bench.seat-.0435,u,.518,.087,.634,0xb48759,'teak')
    box(2.304,.626,u,.088,.369,.634,0xb48b60,'teak')
    contact(b,pos(2.078,0,u),.53,.58,.015,.51)
    box(2.078,.201,u,.224,.402,.127,steel)
  }
  box(.81,1.65,5.96,.095,3.3,.095,alloy)
  box(.81,.113,5.96,.212,.226,.212,steel)
  // The perpendicular blade clears the roof instead of sinking into it.
  box(1.224,3.264,5.96,2.178,.698,.14,steel)
  for(const sign of sides)b.plane('blockPhoto',pos(1.224,3.264,5.96+sign*.081),2.119,.619,
    0xffffff,sign>0?pi:0,photoUV('station'))
  box(.239,2.903,0,.152,.685,2.202,steel)
  b.plane('blockPhoto',pos(.154,2.903,0),2.115,.618,0xffffff,pi/2,photoUV('station'))
}

function schoolRail(b,r){
  // Short modules leave the centre free for the crossing and the kerb
  // ramps. The tactile strip, queueing children and cycle lane stay clear.
  for(const side of sides){
    const {offset:spacing,x,pitch,post:band,top}=schoolFence
    const origin=schoolGate+side*spacing
    const pos=(u,h)=>{
      const p=r.pose(origin+u,r.edge(origin+u,1)+x)
      p.y+=h+.12
      return p
    }
    const post=(u,h,w,l,tint,id='metal')=>b.cuboid(pos(u,h),w,l,w,tint,id)
    for(let i=-2;i<=2;i++){
      const u=i*pitch
      post(u,top/2,.087,top,0x4a5251)
      post(u,.101,.159,.202,0x3a4343)
      post(u,.861,band,.104,0xf6bb44,'foil')
      contact(b,pos(u,0),.261,.26,.011,.55)
    }
    for(const h of [.276,.81])b.cuboid(pos(0,h),.056,.063,4*pitch,0xced0c2,'enamel')
    for(let i=-20;i<=20;i++)if(i%10){
      const u=i*pitch/10,p=(d,y)=>offset(pos(u,y),0,0,d)
      b.quad('metal',p(-.021,.293),p(.021,.293),p(.021,.791),p(-.021,.791),0x727c79)
    }
  }
}

function waterside(b,r,a,z){
  // Continue the village around the *far* side of each channel. A low
  // retaining wall masks the join to the water from a driver's eye level.
  for(const mid of [334,788])for(const side of sides){
    const start=Math.max(a,mid-132),end=Math.min(z,mid+132)
    const bank=(s,x,y)=>{
      const p=r.pose(s,side*(72+x+6*Math.cos((s-mid)*.031)))
      return [p.x,y,p.z]
    }
    for(let s=start;s<end;s+=4){
      const t=Math.min(end,s+4)
      b.quad('blockPhoto',bank(s,0,-1.2),bank(t,0,-1.2),bank(t,0,.09),bank(s,0,.09),0x857e70,photoUV('brick'))
      b.quad('solid',bank(s,0,.09),bank(t,0,.09),bank(t,37,.09),bank(s,37,.09),0x7c8d68)
    }
    for(let j=-8;j<=8;j++){
      const s=mid+j*14
      if(s<start||s>=end)continue
      const [x,y,z]=bank(s,10+rand(j,side)*4,.09)
      const yaw=r.pose(s).yaw+(side<0?pi:0)
      if(rand(j,side+9)>.23)house(b,{x,y,z,yaw},(j+10+side)%10)
      const [u,h,v]=bank(s+5,2.55,.09)
      planted(b,{x:u,y:h,z:v,yaw},(j+9)%5,true)
      grass(b,{x,y,z,yaw},-3,12,14+rand(s,side)*5,2)
    }
  }
  for(const river of [334,788])for(const end of sides){
    const shore=river+end*139
    if(shore<a||shore>=z)continue
    const span=r.stretches.filter(o=>o.bridge&&Math.abs(o.m-river)<132)
    const line=end>0?span.at(-1).t:span[0].s
    for(const side of sides){
      const at=(x,s,h)=>{
        const p=r.pose(line+end*s,side*x)
        return [p.x,h,p.z]
      }
      // Close the vertical edge between the last water quad and the
      // first stretch of dry land. End the coping against the bridge.
      for(let x=4;x<84;x+=4){
        b.quad('blockPhoto',at(x,-.15,-1.12),at(x+4,-.15,-1.12),at(x+4,-.15,.12),at(x,-.15,.12),0x998973,photoUV('brick'))
        b.quad('blockPhoto',at(x,-.15,.12),at(x+4,-.15,.12),at(x+4,1.65,.12),at(x,1.65,.12),0xa29275,photoUV('stone'))
        b.quad('solid',at(x,1.65,.12),at(x+4,1.65,.12),at(x+4,19,.02),at(x,19,.02),0x7e895e)
      }
      for(let i=0;i<5;i++){
        const p=r.pose(shore+end*2,side*(17+13.1*i))
        p.yaw+=end*pi*.5
        house(b,p,(i+(side+end)*2+10)%10)
        const q=r.pose(shore-end*7,side*(12+13.1*i))
        planted(b,q,(i+side+8)%6,true)
        for(let j=-2;j<=2;j++)grass(b,q,j*1.57,1.8,.97+rand(j,i)*.66,10)
      }
    }
  }
}

function pavementReturn(b,r,start,end){
  // Follow the recess of a parked car as well as each bend. A house may be
  // set back from the footpath, but there should never be open air under it.
  for(const side of sides)for(let a=start;a<end;a+=2){
    const z=Math.min(a+2,end)
    if(nearChannel(r,(a+z)/2))continue
    const point=(s,d)=>{
      const width=r.edge(s,side)+3.36
      const p=r.pose(s,side*(width+d))
      return [p.x,p.y+.11-.017*d,p.z]
    }
    const w=r.id==='hutong'&&a>310&&a<370?1.4:5
    b.quad('blockPhoto',point(a,0),point(a,w),point(z,w),point(z,0),0xc4bdb0,photoUV('stone'))
  }
}

function ironwork(b,r,start,end){
  for(const [s,x] of streetDrains(r,start,end)){
    const p=r.pose(s,x)
    const at=(x,z)=>offset(p,x,.015,z)
    // The slots run across the path of a bicycle. Leave a narrow
    // rebated frame in the asphalt, below the cast-iron insert.
    const lip=(x,z)=>offset(p,x,.012,z)
    b.quad('blockPhoto',lip(-.219,-.353),lip(.219,-.353),lip(.219,.353),lip(-.219,.353),0x52504c,photoUV('stone'))
    b.quad('blockPhoto',at(-.189,.319),at(-.189,-.319),at(.189,-.319),at(.189,.319),0xe6e1d9,photoUV('drain'))
  }
  for(const [s,x] of streetCovers(r,start,end)){
    const p=r.pose(s,x)
    // A rough saw cut and compacted fill surround the circular manhole.
    // Vary the repair perimeter without perturbing its cast rim.
    const ring=Array.from({length:16},(_,i)=>{
      const a=pi*i/8,d=.47+rand(s+r.width,i)*.108
      return offset(p,d*Math.cos(a),.009,d*Math.sin(a))
    })
    const pt=a=>offset(p,.39*Math.cos(a),.014,.39*Math.sin(a))
    const uv=(...angles)=>photoUV('cover',angles.flatMap(a=>[.5+.5*Math.cos(a),.5+.5*Math.sin(a)]))
    for(let i=0;i<8;i++){
      const q=pi*i/8,t=q+pi/8
      b.quad('blockPhoto',ring[i],ring[i+1],ring[15-i],ring[(16-i)%16],s%216?0x686769:0x505054,
        photoUV('stone',[i/8,0,(i+1)/8,0,(i+1)/8,1,i/8,1]))
      b.quad('blockPhoto',pt(q),pt(t),pt(-t),pt(-q),0xe6e3df,uv(q,t,-t,-q))
    }
  }
}

export function streetBlocks(b,road,a,z){
  if(!onStreet(road))return
  const id=road.id,salt=road.length*.371+road.width
  if(id==='school'&&a<=busStation&&busStation<z)shelter(b,road)
  if(id==='school'&&a<=schoolGate&&schoolGate<z)schoolRail(b,road)
  if(id==='bridge')waterside(b,road,a,z)
  const start=Math.max(30,a),end=Math.min(z,road.length-30)
  pavementReturn(b,road,Math.max(a,20),Math.min(z,road.length-20))
  ironwork(b,road,start,end)
  for(const side of sides){
    const seed=salt+side*15.63
    plots(road,start,end,side,(s,seed)=>lot(b,road,s,side,seed))
    if(road.works){
      // Back the row of cottages with walled gardens. Leave the truck
      // gate and the bend clear of this second row.
      const {start:from,end:to}=road.works
      for(let d=18*Math.ceil(Math.max(from-144,a)/18);d<Math.min(z,to+144);d+=18){
        const f=road.pose(d,side*26)
        if(side<0)f.yaw+=pi
        courtWall(b,(u,x,y)=>offset(f,x,y,9.1-u),18.2,seed+d)
        for(const k of [-4,5])grass(b,f,k,2+rand(d,k)*3,6+4*rand(seed+d,k),2)
        if(!(d%36))house(b,road.pose(d,side*39),d%10,.94)
      }
    }
    if(id==='old'||id==='hutong'){
      // Fences and a second row of pitched roofs close the gaps between
      // the historic frontages, including the seam joining the two lanes.
      for(let d=18*Math.ceil(a/18);d<Math.min(z,road.length);d+=18){
        if(nearChannel(road,d,34)||id==='hutong'&&(d<30||d>292&&d<524)||id==='old'&&d>road.length-35)continue
        const frame=road.pose(d,side*12.84)
        if(side<0)frame.yaw+=pi
        const at=(u,x,y)=>offset(frame,x,y,9.1-u)
        courtWall(b,at,18.2,seed+d)
        for(const v of [-5.4,5.4])grass(b,frame,v,2.1,5.2+rand(d,v)*2,2)
        if(d%36===0){
          const q=road.pose(d,side*22)
          if(side<0)q.yaw+=pi
          house(b,q,Math.floor(rand(seed,d)*10))
        }
      }
    }
    if(!road.lot&&!['rural','depot','park','old','fuel'].includes(road.district)&&!['bridge','old','hutong'].includes(id)){
      for(let s=72*Math.ceil(Math.max(72,a)/72);s<Math.min(z,road.length-72);s+=72)
        if(!stationAt(road,s,side,18)&&!nearChannel(road,s,48)&&!(id==='mall'&&side===-1&&Math.abs(s-311)<75))skyline(b,road,s,side,seed+s)
    }
  }
  for(const {s,p,lamp,variant,side} of road.furniture){
    if(s<a||s>=z)continue
    if(!lamp)planted(b,{...p,y:p.y+.12},variant)
    // Follow the flared kerb on the approach to lay-bys.
    const w=lamp?.32:.63,l=lamp?.45:1.16
    const foot=(u,v)=>{
      const d=s+v,edge=road.edge(d,side)
      const q=road.pose(d,side*(edge+(lamp?.37:.71)+u))
      return [q.x,q.y+.134,q.z]
    }
    b.quad('contact',foot(-w,-l),foot(w,-l),foot(w,l),foot(-w,l),lamp?0xb1b1b1:0xcacaca)
  }
}

// Old neighbourhood boundary at the dead end. The 10 m turning square
// stays clear up to the same three masonry faces used by the physics.
export function courtyard(b,r){
  const p=r.pose(r.length)
  const at=(x,h,z)=>offset(p,x,h,z)
  const solid=(x,y,z,w,h,l,c,id='stone')=>{const [u,v,t]=at(x,y,z);b.cuboid({x:u,y:v,z:t,yaw:p.yaw},w,h,l,c,id)}
  const [dx,dy,dz]=at(0,0,4.88)
  contact(b,{x:dx,y:dy,z:dz,yaw:p.yaw},2.64,.84,.022,.67)
  solid(0,.069,4.91,3.12,.116,.37,0x706960)
  for(const side of sides){
    solid(side*.245,1.206,4.978,.058,.088,.104,0x8f7351,'metal')
    // Dropped bronze pulls remain silhouettes at a grazing angle.
    for(let i=0;i<12;i++){
      const pt=(n,r)=>at(side*.245+Math.sin(n*Math.PI/6)*r,1.127+Math.cos(n*Math.PI/6)*r,4.92)
      b.quad('metal',pt(i,.074),pt(i,.098),pt(i+1,.098),pt(i+1,.074),i<4||i>8?0x9e875e:0x584837)
    }
  }
  for(const side of sides){
    courtWall(b,(u,x,y)=>at(side*(5+x),y,u-5),10,side+4)
    for(let j=0;j<4;j++){
      const s=17+j*16
      const frame=r.pose(s,side*6.5)
      if(side<0)frame.yaw+=pi
      const point=(u,x,y)=>offset(frame,x,y,8-u)
      if((j+side+1)%3===0){
        // Local steel doors sit in real breaks in the courtyard wall.
        courtWall(b,point,6.68,j+side*8)
        courtWall(b,(u,x,y)=>point(u+9.32,x,y),6.68,j+side*8+1)
        const panel=(a,z,start,end,x,c,id='solid',uv)=>
          b.quad(id,point(a,x,start),point(z,x,start),point(z,x,end),point(a,x,end),c,uv)
        panel(6.64,9.36,0,2.37,.17,0x343831)
        panel(6.74,9.26,.112,2.22,.15,0xd9d3c8,'yardDoor',cell(1,2,2,.004))
        panel(6.44,9.56,2.26,2.41,-.19,0x504e43)
        b.quad('blockPhoto',point(6.35,-.34,2.41),point(9.65,-.34,2.41),point(9.65,.27,2.68),point(6.35,.27,2.68),0xa7a7a4,photoUV('roof'))
      }else courtWall(b,point,16,j+side*8)
      const q=r.pose(s,side*13)
      if(side<0)q.yaw+=pi
      house(b,q,(j+4+side*3)%9,.96)
      const tree=r.pose(s+4,side*4.85)
      tree.y+=.12
      planted(b,tree,(j+3+side*2)%8)
    }
    courtWall(b,(u,x,y)=>at(side*(5+u),y,x-5),1.56,side+9)
    for(let j=0;j<3;j++){
      const [u,v,t]=at(side*12,0,j*9-5)
      const q={x:u,y:v,z:t,yaw:p.yaw}
      grass(b,q,0,0,9+rand(j,side)*2,2)
      if(j===1)house(b,q,side+6,.8)
    }
    const [x,y,z]=at(side*7.8,0,2)
    planted(b,{x,y,z,yaw:p.yaw},side+3)
    const q=r.pose(77,side*6.5)
    if(side<0)q.yaw+=pi
    courtWall(b,(u,x,y)=>offset(q,x,y,4-u),8,side+22)
    const start=side===1?1.74:-5
    courtWall(b,(u,x,y)=>at(start+u,y,5+x),3.26,side+5)
    solid(side*1.64,1.26,5.05,.23,2.53,.33,0x56534d)
    solid(side*.78,1.15,5.11,1.55,2.3,.18,0x3e2c24,'teak')
    const [u,v,t]=at(side*8,0,13)
    house(b,{x:u,y:v,z:t,yaw:pi/2},side+4)
  }
  b.quad('yardDoor',at(-1.553,.03,5.008),at(1.553,.03,5.008),at(1.553,2.29,5.008),at(-1.553,2.29,5.008),0xf4e1d2,cell(0,2,2,.004))
  solid(0,2.39,5.1,3.85,.21,.88,0x3c403e)
  solid(0,2.517,5.1,4.08,.133,1.14,0x646a66)
  for(let i=0;i<2;i++){
    const u=-2.064+i*2.064
    b.quad('blockPhoto',at(u,2.52,4.44),at(u+2.064,2.52,4.44),at(u+2.064,2.84,5.12),at(u,2.84,5.12),0xb5b2ac,photoUV('roof'))
  }
  solid(0,2.84,5.13,4.14,.112,.142,0x50504d)
  const [x,y,z]=at(0,0,16)
  house(b,{x,y,z,yaw:pi/2},4)
}

export function aboveRamp(b){
  // The descending driveway is an opening in a planted podium. Continue
  // the estate beyond the tunnel head when looking back from the street.
  const bed=(x,y,z,w,h,l,c)=>b.cuboid({x,y,z,yaw:0},w,h,l,c,'pave')
  // The level planting deck sits at 1.65 m. Over the last three metres
  // its underside rises clear of the last light housing and the sloping
  // roof, which reaches 1.564 m at the lintel. Retain the full thickness
  // under the tower and keep the upper face and its texture continuous.
  const section=(x,y)=>[[x,y,-18.5],[x,y,18.5],[x,1.65,18.5],[x,1.65,-18.5]]
  const back=section(19,1.29),knee=section(62,1.29),lip=section(65,1.60)
  const face=(...p)=>b.quad('pave',...p,0x839067)
  for(const [a,c] of [[back,knee],[knee,lip]]){
    face(a[0],c[0],c[3],a[3])
    face(c[1],a[1],a[2],c[2])
    face(a[1],c[1],c[0],a[0])
  }
  face(...lip)
  face(back[1],back[0],back[3],back[2])
  face(back[3],lip[3],lip[2],back[2])
  for(const side of sides){
    bed(42,.57,side*13.4,46,2.11,18.61,0x8b8a7d)
    bed(64.98,1.61,side*13.52,.43,.21,18.82,0x646460)
    for(let j=0;j<8;j++){
      const p={x:65.67,y:.08,z:side*(5.53+2.14*j),yaw:0}
      grass(b,p,0,0,1.76+rand(j,side)*.52,10)
    }
  }
  bed(55,1.87,0,1.32,.58,30,0x555b45)
  for(let j=-7;j<=7;j++){
    const p={x:55,y:1.65,z:2.03*j,yaw:0}
    grass(b,p,0,0,1.98+rand(j)*.75,10)
    if(!(j%4))planted(b,{...p,x:51},4+j/4)
  }
  for(let j=-2;j<=2;j++){
    const p={x:26+rand(j,3)*7,y:1.65,z:j*28,yaw:pi/2},seed=31+j
    // Only the middle tower stands on the ramp slab. Carry the other
    // facades down to the garden on a concrete base with a projecting lip.
    if(j){
      const w=towerWidth(seed),d=towerDepth(seed)
      b.cuboid({...p,y:.61},w+.19,1.84,d+.19,0xa5a295,'stone')
      b.cuboid({...p,y:1.59},w+.39,.12,d+.39,0x777771,'stone')
    }
    skyline(b,{id:'village',pose:()=>p},0,1,seed)
  }
}
// Behind the gate planting, a walk follows the edge of a raised lawn.
// Section vertices are shared by the paving, kerb and grass. Anchor the
// shrubs at those same sections, independently of the ramp elevation.
function rearLawn(b,side){
  const sections=[],shade=[]
  for(let i=0;i<=19;i++){
    const x=42+4*i,seed=side*51+i
    const z=24.5+Math.sin(i*.54+side)*1.35
    const rise=.10+Math.min(1,i/3,(19-i)/4)*(.72+.42*Math.cos(i*.88+side))
    const at=(d,y)=>[x,y,side*(z+d)]
    sections.push([at(-2.1,-.024),at(-1.87,.064),at(.15,.064),at(.15,.16),
      at(.37,.16),at(3.3,rise),at(6.5,rise*.86),at(10,-.024)])
    shade.push(1)
    if(!i||i===19){
      const edge=sections[i]
      for(let j=1;j<7;j++){
        const [a,c]=[edge[j],edge[j+1]]
        if(j!==2)b.quad('stone',a,c,[x,-.024,c[2]],[x,-.024,a[2]],0x898773)
      }
      continue
    }
    const p={x,y:rise-.071,z:side*(z+3.3),yaw:side*pi/2}
    if(i%3===1&&i<14){
      shadeTree(b,p,6.3+3.2*rand(seed,14),false,!!(i%2),true)
      shade[i]=.44
    }
    // Leave alternating views through the stems into the courtyard.
    if(rand(seed,4)<.73){
      for(let j=-1;j<=1;j++){
        const h=.96+rand(seed,j+21)*1.55
        const depth=.4+.31*rand(seed,j+7)
        const y=rise+(.16-rise)*depth/(3.3-.37)-.17
        grass(b,{...p,y},j*.97,-depth,h,j===0?14:6)
      }
    }
  }
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1],c=sections[i]
    for(let j=0;j<7;j++){
      const q=[a[j],a[j+1],c[j+1],c[j]]
      if(j===1)b.quad('pavers',...q,0xc9bca5,[0,i-1,.5,i-1,.5,i,0,i])
      else if(j===2||j===3)b.quad('stone',...q,j===2?0x76776b:0xb1ad98)
      else{
        b.quad('turf',...q,j<5?0x76845a:0x939973,q.flatMap(([x,,z])=>[x/9,z/9]))
        // Bake root occlusion into the slope instead of suspending a
        // horizontal shadow decal over the drop towards the footpath.
        if(j===4||j===5){
          const {c}=b.parts.get('turf'),k=c.length-12+(j===4?3:0)
          for(let t=0;t<3;t++){
            c[k+t]*=shade[i-1]
            c[k+t+(j===4?3:9)]*=shade[i]
          }
        }
      }
    }
  }
}

export function entranceGarden(b){
  for(const side of sides){
    // Roadside turf stops at the ramp. Keep both lawns outside its open
    // carriageway and meet the retaining walls along their outer face.
    const inner=side*4.068,outer=side*84
    const edge=[[12,-.024,inner],[12,-.024,outer],[126,-.024,outer],[126,-.024,inner]]
    b.quad('turf',...edge,0x98a37d,edge.flatMap(([x,,z])=>[x/9,z/9]))
    rearLawn(b,side)
    // Carry the gate apron to the planter by the tunnel. The upper
    // retaining-wall paving starts at x = 84 and meets this surface.
    const at=(x,z,y=.12)=>[x,y,side*z]
    b.quad('pavers',at(65.4,5.1),at(65.4,10.04),at(84,10.04),at(84,5.1),
      0xcac5b7,[0,0,0,1.235,4.65,1.235,4.65,0])
    b.quad('stone',at(65.4,10.04,.01),at(65.4,10.04),at(84,10.04),at(84,10.04,.01),0x837d70)
    for(let j=0;j<3;j++){
      const p={x:68+j*9,y:.12,z:side*9.31,yaw:pi/2}
      planted(b,p,3+side+j)
    }
    // Leave the footprint and forecourt of the house at x = 99 clear.
    // The four beds meet edge to edge instead of overlapping each other
    // and the paving. The soil and foliage stand above the 12 cm apron.
    for(const [x,width,seed] of [[72.5,13,16+side],[85.5,13,side*11],
      [111,10,1+side*11],[121,10,2+side*11]]){
      garden(b,{x,y:.08,z:side*8.7,yaw:side*pi/2},seed,{},width,.05)
    }
    for(let i=0;i<3;i++){
      const p={x:92+i*16,y:.12,z:side*7.76,yaw:side*pi/2}
      planted(b,p,i+3+side*2)
    }
    const p={x:99,y:0,z:side*16,yaw:side*pi/2}
    house(b,p,4+side)
    // Two window beds flank a three-metre clear entrance, beyond the
    // footpath and the pedestrian gate, in front of the porch posts.
    for(const dir of sides){
      lowPlanter(b,{x:99+dir*2.88,y:.12,z:side*9.85,yaw:p.yaw},2.74,side*61+dir)
    }
    planted(b,{...p,x:116,y:.12,z:side*15.31},side+2)
  }
}
