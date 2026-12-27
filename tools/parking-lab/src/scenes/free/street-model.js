import {stationModels,stationSheet} from './station-model.js'
import {stationAt} from './heavy-stations.js'
import {streetRepairs} from './road-features.js'
import {streetLamp,roadSigns,guideUV} from './roadside.js'
import {landmarks,streetBoards} from './landmarks.js'
import {inTunnel} from './valley.js'
import {roadCover} from './weather.js'
import {groundMaterials,patch,treeShadow,contact} from './pavement.js'
import {roadMarkings,bayNumber} from './markings.js'
import {riverMaterial} from './river.js'
import {crossroads} from './corners.js'
import {retainingWall,rampEquipment,speedHumps} from './ramp.js'
import {entrance,entranceMaterials} from './entrance.js'
import * as T from 'three'
import {StreetBatch as Batch,streetFinishes} from './finishes.js'
import {label,offset,sheet,tex,kerbDistances} from '../city/geom.js'
import {asphalt} from '../city/asphalt.js'
import {blockMaterials,streetBlocks,courtyard,entranceGarden} from './blocks.js'
import {busStation} from './traffic-path.js'
import {gapAt} from './streets.js'
import {streetEventSigns,eventFixtures} from './worksite.js'
import {curbHeight} from './street-events.js'

const W=0xf3f2e6,Y=0xf3b532,G=0x768072
const boards=[
 ['小区出口  ↑','明珠路  ←     滨河街  ↑'],['B2  地下车库','住户车辆  ↑   限高 2.3m'],['青岚收费站  ←','G3  /  G40     云栖服务区'],['南环快速路  ↑','双桥路   ·   滨河街'],
 ['榆林老巷  →','老街停车场   P'],['明珠路  ↑','小学   ·   公交站'],['←  尽头小院','巷内会车请慢行'],['←  滨河街','东门接人点'],
 ['滨河街  ↑','东门接人点'],['←  榆林老巷','临街商铺   P'],['长青大道  →','南环快速路   ·   高速入口'],['↓  坡道  ↑','双向通行     减速慢行'],
 ['住户通道','车牌识别   ·   一车一杆'],['访客登记','榆林新苑   /   值班室'],['P   路内停车','收费时段  08:00 – 20:00'],['此路不通','尽头小院   ·   请掉头'],
 ['地库入口  ↑','榆林新苑   ·   住户车道'],['双桥路  →','滨河街   ·   小区方向'],['←  小区车库','榆林新苑   ·   地下车库'],['小区车库  →','榆林新苑   ·   地下车库'],
 ['←  明珠路','榆林巷   ·   小区车库'],['榆林老巷  →','会车让行  ·  限速 15'],['高速入口  →','青岚收费站  ·  云栖服务区'],['明珠小学','学校区域    注意儿童'],
 ['榆林老巷  ↑','尽头小院  →   进巷慢行'],['滨河街  →','←  双桥路   ·   快速路'],...streetBoards
]
export function streetMaterials(textures){
  const paper=sheet(2048,2560,c=>{
    c.scale(1,10/12)
    roadSigns(c,textures.city_signs)
    streetEventSigns(c)
    for(const [i,[name,sub]] of boards.entries()){
      c.save();c.translate(i%4*512,Math.floor(i/4)*256)
      c.fillStyle=[2,22].includes(i)?'#006647':[12,13,1,0,11].includes(i)?'#095544':i===15?'#973a29':'#1a5390'
      c.fillRect(0,0,512,256)
      c.beginPath();c.roundRect(9,9,494,238,19);c.strokeStyle='#ecf1f3';c.lineWidth=6;c.stroke()
      label(c,name,256,92,76,'#fff',458,800)
      label(c,sub,256,188,40,'#fff',454,500)
      c.restore()
    }
  })
  const lam=(params={})=>new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,...params})
  const pool=sheet(96,96,c=>{
    const light=c.createRadialGradient(48,48,0,48,48,48)
    light.addColorStop(0,'rgba(255,235,197,.81)')
    light.addColorStop(.46,'rgba(252,214,154,.36)')
    light.addColorStop(.81,'rgba(250,210,160,.08)')
    light.addColorStop(1,'rgba(242,210,176,0)')
    c.fillStyle=light;c.fillRect(0,0,96,96)
  })
  const road=asphalt(textures,true)
  return {...blockMaterials(textures),...entranceMaterials(textures),...streetFinishes(textures),...groundMaterials(textures,road),road,solid:lam(),
    turf:lam({map:tex(textures.verge,true,2)}),
    cover:lam({map:tex(textures.concrete,true)}),
    pool:new T.MeshBasicMaterial({map:tex(pool),vertexColors:true,forceSinglePass:true,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}),
    lamps:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),
    beacon:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),
    stationBoards:lam({map:stationSheet(),emissive:0x171e23}),
    signs:lam({map:tex(paper),alphaTest:.43,emissive:0x3a4348,emissiveMap:null}),
    water:riverMaterial(textures)}
}
export function point(p,h){return [p.x,p.y+h,p.z]}
const at=(r,s,x,h=0)=>point(r.pose(s,x),h)
const box=(b,p,w,h,l,y,c,id='solid',rot=0)=>b.cuboid({...p,y:p.y+y},w,h,l,c,id,rot)
function strip(b,r,id,s,t,l,u,L,U,h,c,scale=6){
  b.quad(id,at(r,s,l,h),at(r,s,u,h),at(r,t,U,h),at(r,t,L,h),c,id==='paint'?undefined:[l/scale,s/scale,u/scale,s/scale,U/scale,t/scale,L/scale,t/scale])
}
function dash(b,r,s,t,x,w,c,period=0,len=0){
  if(!period)return strip(b,r,'paint',s,t,x-w/2,x+w/2,x-w/2,x+w/2,.012,c)
  for(let k=Math.floor(s/period)*period;k<t;k+=period){
    const lo=Math.max(k,s),hi=Math.min(k+len,t)
    if(hi>lo)dash(b,r,lo,hi,x,w,c)
  }
}
function wall(b,r,s,t,l,u,y,h,col,id='solid'){
  b.quad(id,at(r,s,l,y),at(r,t,u,y),at(r,t,u,h),at(r,s,l,h),col,[s/4,0,t/4,0,t/4,(h-y)/4,s/4,(h-y)/4])
}
function panel(b,p,y,w,index){
  const h=w*.5
  box(b,p,w+.08,h+.08,.1,y,0x676f70)
  b.plane('signs',{x:p.x-Math.sin(p.yaw)*.055,z:p.z+Math.cos(p.yaw)*.055,y:p.y+y,yaw:p.yaw},w,h,W,0,guideUV(index))
}
function pole(b,{p,support,index},w){
  box(b,support,.128,support.h,.128,support.h*.5,0x9aa2a2)
  box(b,support,support.w,.26,support.l,.14,0x6a6964)
  for(const h of [3.43-w*.154,3.43+w*.154]){
    const [x,,z]=offset(p,0,0,.089)
    box(b,{...p,x,z},w*.92,.071,.074,h,0x858e8c)
  }
  panel(b,p,3.43,w,index)
}
// The front post is 0.81 m from the kerb and the bench starts at 1.80 m.
// Bend the guide strip through that gap before reaching the shelter. Keep
// texture U local to the tile so all four ridges follow the bend.
function tactile(b,r,s,t,side,l,u){
  const station=r.id==='school'&&side===1
  const corners=station?[busStation-11.5,busStation-7,busStation+7,busStation+11.5]:[]
  const point=(d,x)=>{
    const near=station?Math.max(0,Math.min(1,(11.5-Math.abs(d-busStation))/4.5)):0
    const edge=l+(u-l)*(d-s)/(t-s)
    return at(r,d,edge+side*(1.8-.72*near+x),.126)
  }
  let a=s
  const lay=z=>{
    b.quad('pavers',point(a,0),point(a,.37),point(z,.37),point(z,0),0xffc05d,
      [0,a/4,.0925,a/4,.0925,z/4,0,z/4])
    a=z
  }
  for(const d of corners)if(d>s&&d<t)lay(d)
  lay(t)
}
function roadSlice(b,r,seg){
  const {s,t,m,high,ramp,bridge,borders}=seg
  const normal=r.width/2,base=normal+(r.cycle||0)
  const right=r.edge(s,1),left=-r.edge(s,-1),R=r.edge(t,1),L=-r.edge(t,-1)
  const bore=high&&inTunnel({road:r,s:m})
  const tone=bore?0xaeafb1:ramp?0xdadbd7:W
  strip(b,r,r.id==='yard'?'court':'road',s,t,left,right,L,R,0,tone,6.2)
  if(!high&&!ramp&&!bridge&&r.id!=='yard'&&r.id!=='forecourt'&&!gapAt(r,m,1)&&!gapAt(r,m,-1)){
    kerbDistances(b.parts.get('road'),right-left,R-L)
  }
  if(high){
    wall(b,r,s,t,-normal,-normal,-.94,0,0x89847b,'stone')
    wall(b,r,s,t,normal,normal,-.94,0,0x89847b,'stone')
    strip(b,r,'stone',s,t,-normal,normal,-normal,normal,-.94,0x837e71)
  }
  if(!ramp&&!bridge){
    for(const side of [-1,1]){
      const near=high?side*normal:side*base
      const a=at(r,s,near,-.18),c=at(r,t,near,-.18)
      const d=at(r,s,side*98,0),e=at(r,t,side*98,0)
      d[1]=e[1]=-.51
      if(high){a[1]=c[1]=-.51}
      const uv=[a,d,e,c].flatMap(p=>[p[0]/9,p[2]/9])
      b.quad('turf',a,d,e,c,high?0x88906c:0x98a37d,uv)
    }
  }
  if(!high&&r.id!=='yard'&&!r.oneWay&&!r.lot){
    if(r.width>10)for(const side of [-1,1])dash(b,r,s,t,side*.135,.115,Y)
    else if(r.width>=7&&(!ramp||m<75||m>83)&&!(r.zebra&&Math.abs(m-r.zebra.s)<2))
      dash(b,r,s,t,0,.115,Y,r.id==='ramp'?0:6,3.3)
  }
  for(const side of [1,-1]){
    if(r.lanes>1)dash(b,r,s,t,side*(high?4.27:normal/2),.14,W,high?15:9,high?6:3)
    const layby=stationAt(r,m,side)
    if(!gapAt(r,m,side))dash(b,r,s,t,side*(high?8.04:normal-.21),high?.18:.112,W,layby?4:0,2.3)
    if(high)dash(b,r,s,t,side*.58,.18,Y)
    if(r.cycle){
      const v=layby?base:side>0?right:left,V=layby?base:side>0?R:L
      strip(b,r,'paint',s,t,v-1.76*side,v-.1*side,V-1.76*side,V-.1*side,.005,0xab604c)
    }
  }
  for(const {l,u,side} of borders){
    if(high||bridge){
      const w=side===0?.35:.13
      strip(b,r,'stone',s,t,l-w,l+w,u-w,u+w,.29,0xa9aaa1)
      wall(b,r,s,t,l-w,u-w,0,.28,0x777873,'stone')
      wall(b,r,s,t,l+w,u+w,0,.28,0x878983,'stone')
      if(bridge){
        wall(b,r,s,t,l,u,.58,.68,0x607473,'metal')
        wall(b,r,s,t,l-.03,u-.03,.64,.68,0x7a8186,'metal')
      }else{
        const fold=(i,x)=>at(r,i?s:t,(i?l:u)+(x%2?0:.076)*(side||1),.49+x*.086)
        for(let i=0;i<4;i++)b.quad('metal',fold(1,i),fold(0,i),fold(0,i+1),fold(1,i+1),
          i%2?0x909ca0:0xbac2c2)
      }
      if(!bridge)for(let d=Math.ceil(s/4)*4;d<t;d+=4){
        const p=r.pose(d,l)
        box(b,p,.132,.86,.12,.43,0x999b93,'metal')
        if(!(d%16))box(b,p,.12,.15,.174,.77,side===0?Y:W,'lamps')
      }
      if(bridge){
        wall(b,r,s,t,l,u,-1,0,0xa09e98,'stone')
        const x=at(r,s,l,0),z=at(r,t,u,0),v=at(r,s,side*116,0),w=at(r,t,side*116,0)
        x[1]=z[1]=v[1]=w[1]=-1
        if(r.id==='bridge')b.quad('water',x,z,w,v,W,[l,s,u,t,side*116,t,side*116,s])
        // A continuous handrail follows the changing grade. Close-spaced
        // uprights and granite posts distinguish this bridge from G3.
        wall(b,r,s,t,l,u,.935,1.031,0x4b6363,'metal')
        wall(b,r,s,t,l,u,.281,.374,0x606c69,'metal')
        for(let d=Math.ceil(s/.81)*.81;d<t;d+=.81){
          const q=r.pose(d,l),i=Math.round(d/.81)
          if(i%10===0){
            box(b,q,.263,1.09,.246,.54,0xa6a499,'stone')
            if(i%20===0)box(b,r.pose(d,l-side*.14),.032,.15,.174,.79,W,'lamps')
          }
          else box(b,q,.064,.69,.065,.637,0x5f706d,'metal')
        }
      }
    }else if(ramp){
      retainingWall(b,r,s,t,side)
    }else if(r.zebra&&Math.abs(m-r.zebra.s)<2){
      const v=r.zebra.s
      const pt=(d,x)=>at(r,d,l+side*x,curbHeight(d-v,x))
      b.quad('stone',at(r,s,l,-.03),at(r,t,u,-.03),pt(t,0),pt(s,0),0x979688)
      for(const [i,j] of [[0,.19],[.19,1.42],[1.42,3.5]]){
        b.quad(i?'pavers':'stone',pt(s,i),pt(s,j),pt(t,j),pt(t,i),i?0xf3f0e9:0xb8b9b4,
          [(l+side*i)/4,s/4,(l+side*j)/4,s/4,(u+side*j)/4,t/4,(u+side*i)/4,t/4])
      }
      tactile(b,r,s,t,side,l,u)
    }else{
      const w=3.5*side
      wall(b,r,s,t,l,u,-.03,.124,0xa6a698,'stone')
      strip(b,r,'pavers',s,t,l,l+w,u,u+w,.12,0xf3f0e9,4)
      strip(b,r,'stone',s,t,l,l+side*.19,u,u+side*.19,.125,0xb8b9b4)
      if(r.kind==='city')tactile(b,r,s,t,side,l,u)
    }
  }
  if(ramp){
    if(m<42){
      strip(b,r,'cover',s,t,-3.71,3.71,-3.71,3.71,3.37,0x747877)

    }
    if(m>7&&m<66)for(const k of [.22,.66])for(const side of [-1,1]){
      const d=s+k,shift=.047*Math.sin(d*.26)
      const track=[.2,.884+shift,1.229+shift,2.455+shift,2.817+shift,3.53]
      for(let j=1;j<track.length;j++){
        const l=side*track[j-1],u=side*track[j],polished=j%2===0
        strip(b,r,'road',d,d+.053,l,u,l,u,.005,polished?0xadaaa3:0x929089)
        strip(b,r,'road',d+.053,d+.082,l,u,l,u,.006,polished?0xb6b3a8:0xc6c2b7)
      }
    }
  }
}

export function buildNodes(parent,net,materials){
  const b=new Batch(materials),nodes=[]
  for(const [id,half] of Object.entries(net.junctions)){
    const p=net.nodes.get(id)
    const corners=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,z])=>[p.x+x*half,0,p.z+z*half])
    if(id!=='endYard')nodes.push(crossroads(parent,p,materials))
    const k=half/3
    b.quad(id==='endYard'?'court':'road',...corners,W,[0,0,k,0,k,k,0,k])
  }
  for(const p of net.ends)if(p.h<1)box(b,p,p.w,p.h,p.l,p.h/2,0xb4b3a9)
  const ramp=net.get('ramp')
  const fittings=new Batch(materials)
  rampEquipment(fittings,ramp)
  for(const z of [-.62,.62])box(fittings,ramp.pose(3.05,z),.08,.156,.08,3.327,0x595f5d)
  panel(fittings,ramp.pose(3),2.84,1.82,11)
  panel(fittings,{...ramp.pose(3.12),yaw:-Math.PI/2},2.84,1.82,1)
  for(const _ of fittings.bake()){}
  for(const _ of b.bake()){}
  fittings.freeze()
  b.freeze()
  parent.add(b.root)
  const updateGate=entrance(parent,materials)
  parent.userData.canopy.add(fittings.root)
  return (state,p)=>{
    for(const update of nodes)update(p)
    updateGate(state,p)
  }
}
// The edge, drains, rails and lane paint all sample the same stations.
// Reuse the surveyed centreline and its right vector during this bake.
// Each lateral sample is independent; some fixtures adjust their own yaw.
function sectionFrames(road){
  const stations=new Map()
  return {...road,pose(s,offset=0){
    let axis=stations.get(s)
    if(!axis){
      const p=road.pose(s)
      axis={p,dx:Math.cos(p.yaw),dz:Math.sin(p.yaw)}
      stations.set(s,axis)
    }
    const {p,dx,dz}=axis
    return {x:p.x+dx*offset,z:p.z+dz*offset,y:p.y,yaw:p.yaw,gradeAngle:p.gradeAngle}
  }}
}
export function buildSlice(materials,r,chunk){
  const {a,z}=chunk
  const b=new Batch(materials)
  const frames=sectionFrames(r)
  for(const seg of chunk.segments)roadSlice(b,frames,seg)
  const high=r.kind==='highway'
  const asphalt=b.parts.get('road')
  if(asphalt){
    const width=high?4.27:r.oneWay?-r.width:r.width/(2*(r.lanes||1))
    asphalt.level=new Float32Array(asphalt.p.length/3).fill(width)
    if(high||r.id==='ramp'){
      asphalt.roof=asphalt.level.map((_,i)=>roadCover(r.id,asphalt.uv[i*2+1]*6.2))
    }
  }
  if(!high)roadMarkings(b,r,a,z)
  if(r.zebra||r.works)eventFixtures(b,r,a,z)
  for(const args of streetRepairs(r,a,z))patch(b,r,...args)
  if(r.id==='ramp')speedHumps(b,r,a,z)
  for(const {s:d,side,lamp:light,p} of r.furniture){
    if(d<a||d>=z)continue
    if(!light){
      treeShadow(b,r,d,side)
      continue
    }
    streetLamp(b,p,side,r,d)
    // A lamp is above the carriageway, not directly above the kerb.
    // Use a single elliptical footprint across all three surfaces.
    const small=r.kind==='alley',span=small?1:2.35
    const along=small?6.9:11.4,radius=small?4.76:7.18
    const edge=r.edge(d,side),u=x=>.5+(x+span)/(radius*2)
    const end=Math.min(3.53,radius-span),inner=Math.max(-r.width,-span-radius)
    const point=(t,x,h)=>at(r,d+t,side*(edge+x),h)
    const lit=(l,y,u0,q,h,u1,tint)=>b.quad('pool',
      point(-along,l,y),point(-along,q,h),point(along,q,h),point(along,l,y),
      tint,[u0,0,u1,0,u1,1,u0,1])
    lit(inner,.041,0,0,.041,u(0),small?0xffe2b6:0xf2f7ff)
    lit(-.007,.006,u(-.025),-.007,.133,u(0),0xffd197)
    lit(0,.139,u(0),end,.139,u(end),0xfff6e7)
  }
  if(high)for(let d=Math.ceil((a-30)/40)*40+30;d<z&&d<r.length-24;d+=40){
    for(const side of [-1,1])if(!inTunnel({road:r,s:d},8)&&!gapAt(r,d,side))streetLamp(b,r.pose(d,side*(r.edge(d,side)+.37)),side,r,d)
  }
  for(const sign of r.guides)if(sign.s>=a&&sign.s<z)pole(b,sign,r.kind==='alley'?2.25:3.1)
  for(const [start,end,side,width] of r.bays){
    if(width<2.5||r.id==='forecourt')continue
    if(r.lot)for(let d=start+7.3;d<end-7.2;d+=r.pitch){
      if(d<a||d>=z)continue
      const number=Math.round((d-start-7.3)/r.pitch)
      bayNumber(b,r.pose(d,side*(r.width*.5+.49)),number,side)
      const x=side*(r.width*.5+width-.36),p=r.pose(d,x)
      contact(b,p,.59,1.42,.032,.59)
      box(b,p,.191,.124,1.64,.064,0x353536,'rubber')
      for(const k of [-.54,.54])box(b,r.pose(d+k,x),.195,.129,.24,.066,0xe4b547,'enamel')
      const lane=r.pose(d,x-side*2.07)
      contact(b,lane,1.98,1.17,.027,.13+.047*Math.cos(d*3))
    }
    for(let d=start+7.3-r.pitch/2;d<end-4;d+=r.pitch){
      if(d<a||d>=z)continue
      box(b,r.pose(d,side*(r.width+width)/2),width-.15,.012,.11,.017,W,'paint')
    }
  }
  if(r.stations)stationModels(b,r,a,z)
  if(r.district)landmarks(b,r,a,z)
  if(r.id==='yard')courtyard(b,r)
  else if(r.id==='ramp'&&a===0)entranceGarden(b)
  else if(!high&&r.id!=='ramp')streetBlocks(b,r,a,z)
  const facade=b.parts.get('blockPhoto')
  if(facade){
    // Bake only the distance attenuation. Daylight still follows session time.
    const lamps=r.furniture.filter(f=>f.lamp&&f.s>a-22&&f.s<z+22)
    const p=facade.p,level=facade.level=new Float32Array(p.length/3)
    for(const {p:light} of lamps)for(let j=0;j<p.length;j+=3){
      const dx=p[j]-light.x,dz=p[j+2]-light.z,dy=p[j+1]-light.y-3.45
      const fade=1-(dx*dx+dz*dz+1.39*dy*dy)/83
      if(fade>0)level[j/3]=Math.max(level[j/3],fade*fade)
    }
  }
  for(const _ of b.bake()){}
  return b
}
