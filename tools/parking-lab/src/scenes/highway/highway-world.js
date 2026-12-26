import {outerEdge,divided,barrier,vergeRail,stopNear} from './highway-stops.js'
import {highwayFacilities} from './stop-world.js'
import * as T from 'three'
import {photo} from './highway-texture.js'
import {groundOcclusion} from './highway-ground.js'
import {infrastructure} from './highway-route.js'
import {junctionWorld} from './highway-junction-world.js'
import {departure,routes} from './highway-junction.js'
import {roadPose} from './highway-sim.js'
import {railFaces} from './highway-contact.js'
import {highwayMaterials,signs,signPixels,signFaces,railSection,railFinish} from './highway-scenery-materials.js'
import {landscape,mountains} from './highway-scenery-land.js'

// One batch per material and stretch of road. All dimensions, including
// the reflective posts and the corrugations of the rail, are in metres.
const span=180
const palette=new Map()
function rgb(hex){
  if(!palette.has(hex))palette.set(hex,new T.Color(hex).toArray())
  return palette.get(hex)
}
class Batch{
  xyz=[];uv=[];colors=[];exposure=[];levels=[];index=[];detail=[];near=false
  vertex(p,tint,u=0,v=0){
    const i=this.xyz.length/3
    this.xyz.push(...p)
    this.levels.push(p.base??0)
    if(tint)this.colors.push(...(typeof tint==='number'?rgb(tint):tint))
    this.uv.push(u,v)
    return i
  }
  face(a,b,c,d){(this.near?this.detail:this.index).push(a,b,c,a,c,d)}
  quad(a,b,c,d,color,rect){
    const [x,y,w,h]=rect||[0,0,1,1]
    const i=this.vertex(a,color,x,y)
    this.vertex(b,color,x+w,y);this.vertex(c,color,x+w,y+h);this.vertex(d,color,x,y+h)
    this.face(i,i+1,i+2,i+3)
  }
  box(point,x,y,z,w,h,depth,color,front=true,bottomFace=true){
    const bottom=y-h/2,top=y+h/2
    const l=x-w/2,r=x+w/2,n=z-depth/2,f=z+depth/2
    const a=point(l,bottom,n),b=point(r,bottom,n),c=point(r,top,n),d=point(l,top,n)
    const e=point(l,bottom,f),g=point(r,bottom,f),j=point(r,top,f),k=point(l,top,f)
    if(front)this.quad(a,b,c,d,color)
    this.quad(g,e,k,j,color)
    this.quad(e,a,d,k,color);this.quad(b,g,j,c,color)
    this.quad(d,c,j,k,color)
    if(bottomFace)this.quad(e,g,b,a,color)
  }
  rod(a,b,r,tint,segments=6,tip=r){
    const dir=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize()
    const side=new T.Vector3().crossVectors(dir,Math.abs(dir.y)<.95?up:across).normalize()
    const rise=new T.Vector3().crossVectors(dir,side)
    let initial=this.xyz.length/3
    for(let i=0;i<segments;i++){
      const theta=i*Math.PI*2/segments
      const n=side.clone().multiplyScalar(Math.cos(theta)).addScaledVector(rise,Math.sin(theta))
      const p=[a[0]+r*n.x,a[1]+r*n.y,a[2]+r*n.z],q=[b[0]+tip*n.x,b[1]+tip*n.y,b[2]+tip*n.z]
      p.base=a.base;q.base=b.base
      this.vertex(p,tint);this.vertex(q,tint)
      const j=initial+2*i,k=initial+2*((i+1)%segments)
      this.face(j,k,k+1,j+1)
    }
  }
  geometry(localHeight=false){
    const geo=new T.BufferGeometry()
    geo.setIndex(this.index.concat(this.detail))
    geo.userData.coarse=this.index.length
    geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    if(this.colors.length)geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    if(localHeight)geo.setAttribute('level',new T.Float32BufferAttribute(this.levels,1))
    if(this.exposure.length)geo.setAttribute('rock',new T.Float32BufferAttribute(this.exposure,3))
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
}
const up=new T.Vector3(0,1,0),across=new T.Vector3(1,0,0)

// Distances along the road increase into the scene (-Z). Cache one tangent
// frame per station. Vertical props stay plumb even when the road curves.
function route(start,site){
  const cache=new Map()
  return (s,dir=1)=>{
    let p=cache.get(s)
    if(!p){
      const {x,y,z,yaw,crossSlope}=roadPose(s,0,start)
      p={x,y,z,c:Math.cos(yaw),t:Math.sin(yaw),crossSlope,limit:site?outerEdge(site,s-site.s)+.5:9.4}
      cache.set(s,p)
    }
    return (x,y=0,d=0)=>{
      const lateral=dir>0?x:railFaces.oppositeOrigin-x
      // Carry the outside shoulder elevation into the bank. Extending the
      // road's crossfall to the distant forest would tip entire hillsides.
      const level=p.y+p.crossSlope*Math.min(p.limit,Math.max(-23.65,lateral))
      const v=[p.x+lateral*p.c+dir*d*p.t,level+y,p.z+lateral*p.t-dir*d*p.c]
      v.base=level
      return v
    }
  }
}

function pavement({pavement,stone,steel,boards},at,start,site){
  const extra=s=>site?outerEdge(site,s-site.s)-8.9:0
  // Keep near-plane intersections short. A strip spanning several metres
  // across the eye plane can lose perspective UV precision at zero pitch.
  for(let s=start;s<=start+span;s++){
    const p=at(s),v=(s-start)/4
    const i=pavement.vertex(p(-23.65),null,-23.65/4,v)
    const rim=9.4+extra(s)
    pavement.vertex(p(rim),null,rim/4,v)
    if(i)pavement.face(i-2,i-1,i+1,i)
  }
  // Position-dependent resurfacing. The profile is generated from the
  // block, independent of the lifetime or order of the recycled meshes.
  const seed=((start/180*193+151)%924+924)%924
  const age=[seed/924,((seed*173+59)%881)/881,((seed*37+159)%587)/587]
  // Only the tiles under the service plaza need its station. Pack the
  // signed offset above the 0..1 weathering seed, constant per tile.
  if(site?.kind==='service'&&Math.abs(start+span/2-site.s)<=span/2+25)
    age[1]+=32+site.s-start
  for(let i=0;i<pavement.xyz.length/3;i+=2){
    const s=start+i/2
    // Negative Z denotes an open deceleration / acceleration lane. Keep
    // the six mainline markings continuous across the moving tile edge.
    const u=site?s-site.s:0
    const open=site&&Math.abs(u)<352&&!divided(site,u)
    // A negative second component encodes the local concrete toll slab.
    const slab=site?.toll&&Math.abs(u)<=92
    const profile=slab?[age[0],-1,age[2]]:open?[age[0],age[1],-1]:age
    pavement.exposure.push(...profile,...profile)
  }
  for(let s=start;s<start+span;s+=4){
    const a=at(s),b=at(s+4)
    stone.quad(a(-7.83,.12),a(-6.42,.12),b(-6.42,.12),b(-7.83,.12),0x4d5436)
    for(const dir of [-1,1]){
      const base=at(s,dir),end=at(s+4,dir)
      let p=base,q=end
      const strip=(x,y,u,v,tint,layer=stone)=>layer.quad(p(x,y),p(u,v),q(u,v),q(x,y),tint,layer===steel?[2,0,1,1]:undefined)
      strip(-6.47,.14,-6.28,.14,0xc6c1ab);strip(-6.28,.14,-6.24,-.01,0x979589)
      const a=dir>0?extra(s):0,b=dir>0?extra(s+4):0
      const rim=(x,h,d)=>base(x+a,h,d),far=(x,h,d)=>end(x+b,h,d)
      p=rim;q=far
      strip(8.63,.005,8.86,.012,0x8c8779);strip(8.86,.012,8.98,.079,0x858579)
      strip(8.98,.079,9.4,.07,0xc0bca8)
      const div=site&&dir===1&&divided(site,s+2-site.s)
      const walk=site?.refuge&&dir===1&&vergeRail(s+2-site.s)
      const rails=div||walk?[-1,1,...(div?[2]:[]),...(walk?[3]:[])]:[-1,1]
      for(const id of rails){
        const side=Math.sign(id)
        p=id===1?rim:base;q=id===1?far:end
        // Start the first beam inside the impact absorber. The road's
        // four-metre section boundary is a metre ahead of its centre.
        if(id===3&&!vergeRail(s-2-site.s))p=at(s+1)
        const edge=id===3?barrier:side<0?railFaces.median:railFaces.shoulder
        const post=edge+.181*side
        // Rolled lips and two projecting ridges. The continuous curved
        // normal at each fold is reconstructed in the zinc material.
        const section=railSection,silver=railFinish
        for(let j=1;j<section.length;j++){
          const [dx,h]=section[j-1],[ex,k]=section[j]
          strip(edge+dx*side,h,edge+ex*side,k,silver[j-1],steel)
        }
        steel.near=stone.near=boards.near=true
        // Spend the buried bottom face on the visible bracket between
        // the rail and the upright. Its outer flange tucks under the lip.
        steel.box(p,post,.459,0,.122,.918,.12,0x929c9c,true,false)
        const flange=edge+.043*side,foot=post-.059*side
        steel.quad(p(flange,.863,-.086),p(foot,.863,-.086),p(foot,.863,.086),p(flange,.863,.086),0x737e80)
        if(s%12===0){
          steel.box(p,post,1.017,0,.112,.207,.058,0xced2c5,false,false)
          tile(boards,p,post,1.017,-.031,.111,.206,signs.reflect)
          const plate=edge-.027*side
          steel.quad(p(plate,.685,-.061),p(plate,.685,.061),p(plate,.763,.061),p(plate,.763,-.061),0x525757)
          stone.quad(p(plate,.693,-.062),p(post,.693,-.063),p(post,.755,-.063),p(plate,.755,-.062),side<0?0xffb329:0xfff4c3)
          stone.quad(p(plate-.003*side,.695,-.05),p(plate-.003*side,.695,.05),p(plate-.003*side,.753,.05),p(plate-.003*side,.753,-.05),side<0?0xef9822:0xeeeede)
        }
        steel.near=stone.near=boards.near=false
      }
    }
  }
}

function tile(batch,p,x,y,d,w,h,rect){
  const [u,v,a,b]=rect
  // Leave a gutter for mip levels at the outer edges of atlas tiles.
  batch.quad(p(x-w/2,y-h/2,d),p(x+w/2,y-h/2,d),p(x+w/2,y+h/2,d),p(x-w/2,y+h/2,d),
    null,[(u+3)/signPixels,1-(v+b-3)/signPixels,(a-6)/signPixels,(b-6)/signPixels])
}

function portal({steel,stone,boards},p,kind){
  const [first,right]=signFaces(kind)
  const silver=0xaebabc
  for(const x of [-7.125,9.77]){
    stone.box(p,x,.32,0,.84,.89,1.13,0xbcb8aa)
    steel.box(p,x,.803,0,.68,.12,.77,0x747f80)
    if(kind===2){
      for(const d of [-.315,.315])steel.rod(p(x,.82,d),p(x,8.54,d),.146,0x8e9c9f,9,.12)
      for(let i=0;i<6;i++){
        const d=i%2?.315:-.315
        steel.rod(p(x,.91+i*.95,d),p(x,1.86+i*.95,-d),.051,silver,4)
      }
    }else steel.rod(p(x,.82),p(x,8.54),.237,silver,12,.189)
    for(const y of [6.63,8.28])steel.box(p,x,y,0,.56,.27,.76,silver)
  }
  if(kind===1){
    for(const y of [6.63,8.28])steel.box(p,1.32,y,0,16.88,.394,.669,0xb9bfba)
    for(let i=0;i<=6;i++)steel.box(p,-6.28+i*2.51,7.46,0,.143,1.56,.462,0x859196)
  }else{
    for(const d of [-.34,.34])for(const y of [6.63,8.28])
      steel.rod(p(-7.15,y,d),p(9.8,y,d),.093,silver,8)
    for(let j=0;j<14;j++){
      const x=-7.125+j*1.207,y=j%2?6.63:8.28
      for(const d of [-.34,.34])
        steel.rod(p(x,y,d),p(x+1.207,14.91-y,d),.053,silver,5)
      steel.rod(p(x,y,-.34),p(x,y,.34),.064,silver)
    }
  }
  for(const [x,w,face] of [[-1.875,7.38,first],[3.75,3.44,right]]){
    // The retroreflective sheet IS the front wall of this box. A second
    // metal face a few millimetres behind it flickers at highway distances.
    steel.box(p,x,7.22,-.57,w,2.748,.15,0x91a098,false)
    for(let i=0;i<5;i++)steel.box(p,x,6.01+.586*i,-.466,w,.062,.082,0x899591)
    tile(boards,p,x,7.22,-.645,w,2.748,face)
  }
}

function sideSigns({steel,boards},p,s){
  if(s%1000===0){
    const km=String(((s/1000+268)%1000+1000)%1000).padStart(3,'0')
    steel.box(p,9.62,.89,0,.07,1.86,.07,0x939e9d)
    tile(boards,p,9.62,1.75,-.064,.98,.63,signs.marker)
    for(let i=0;i<3;i++)tile(boards,p,9.62+(i-1)*.209,1.603,-.068,.21,.23,[576+146*Number(km[i]),1792,146,256])
  }else if(s%500===0){
    const rect=(s%2000+2000)%2000===500?signs.reminder:signs.belt
    for(const x of [10.17,12.41])steel.rod(p(x,-.5),p(x,3.9),.084,0xb1b9b5)
    steel.box(p,11.29,3.27,-.117,3.86,1.58,.082,0x8c9a95,false)
    tile(boards,p,11.29,3.27,-.158,3.86,1.58,rect)
  }else if((s%500+500)%500===200){
    steel.rod(p(10.2,-.5),p(10.2,3.32),.07,0xb1b9b5)
    tile(boards,p,10.2,2.68,-.11,1.47,1.2,signs.route)
  }else{
    const n=(s/100%10+10)%10
    steel.near=boards.near=true
    steel.box(p,9.21,.65,0,.052,1.34,.052,0x838f91)
    tile(boards,p,9.21,1.26,-.039,.344,.273,[n*200,1632,200,160])
    steel.near=boards.near=false
  }
}

// Three bridge profiles share the same lane clearance. The bearings sit
// between each cap and the webs, with drains running down the end columns.
function overpass({stone,steel},frame,{skew,deck}){
  const p=(x,y,z=0)=>frame(x,y,z+skew*(x+7.125))
  const pier=deck===1?0xaca89f:0xb3b2a6
  const beam=deck===2?0xa9ada8:0xa9a699
  for(const x of [-32,-7.125,17.75]){
    for(const d of [-3.12,3.12]){
      if(deck===1)stone.box(p,x,1.06,d,1.32,9.04,1.69,pier)
      else{
        stone.rod(p(x,-3.2,d),p(x,5.48,d),.661,pier,20,.687)
        stone.rod(p(x,4.93,d),p(x,5.38,d),.689,0xa4a394,20,.845)
        stone.near=true
        for(const y of [1.56,3.06,4.56])stone.rod(p(x,y,d),p(x,y+.017,d),.694,0x827f75,16)
        stone.near=false
      }
      if(deck===2){
        const side=Math.sign(d)
        for(const dir of [-1,1])stone.rod(p(x,3.65,d),p(x,5.48,d+dir*side*1.71),.39,pier,5,.54)
      }
    }
    stone.box(p,x,5.77,0,1.61,.99,11.56,0xaaa99d)
    stone.box(p,x,6.273,0,1.69,.084,11.61,0xbeb8a8)
    for(let j=-3;j<=3;j++){
      stone.box(p,x,6.36,j*1.58,1.12,.116,1.026,0x75736b)
      stone.box(p,x,6.472,j*1.58,1.02,.15,.969,0x373532)
    }
    // Cast joint down the fascia and a white drain strapped to each pier.
    for(const side of [-1,1]){
      const d=side*6.186,dx=x+(x===-7.125?-.911:.911)
      stone.box(p,x,8.016,d,.066,1.17,.087,0x514f46)
      steel.near=stone.near=true
      steel.rod(p(dx,7.97,d),p(dx,6.082,d),.087,0xabaca4,9)
      steel.rod(p(dx,6.082,d),p(dx,5.24,side*3.39),.087,0xa2a69f,8)
      steel.rod(p(dx,5.24,side*3.39),p(dx,.12,side*3.39),.088,0xadafab,9)
      for(const y of [.41,1.89,3.37,4.85])steel.box(p,dx-.105,y,side*3.39,.453,.073,.213,0x645d54)
      steel.near=stone.near=false
    }
  }
  for(let i=-3;i<=3;i++){
    const d=i*1.58
    stone.box(p,-7,7.07,d,83,1.032,deck===1?1.34:.812,beam)
    if(deck!==1)stone.box(p,-7,6.593,d,83,.153,1.226,0x949289)
    for(const x of [-19.56,5.31])stone.box(p,x,7.14,d,.267,.842,1.617,0x99978b)
  }
  stone.box(p,-7,7.71,0,83,.31,12.02,0xbeb9a9)
  const paint=deck===2?0x466869:deck===1?0x7f8984:0x647d78
  for(const side of [-1,1]){
    const d=5.92*side
    stone.box(p,-7,8.203,d,83,.81,.47,0xbcb9af)
    stone.box(p,-7,7.56,d,83,.102,.48,0x74756f)
    stone.box(p,-7,8.618,d,83,.082,.533,0xd0c8be)
    stone.box(p,-7,7.877,d,83,.084,.496,0x938f81)
    for(let j=0;j<(deck===2?2:4);j++)steel.box(p,-7,8.77+j*(deck===2?.387:.242),d,83,.044,.054,paint)
    for(let j=-19;j<=19;j++)steel.box(p,-7+2.13*j,8.98,d,.064,deck===2?.62:1.051,.066,paint)
    if(deck===1)for(let j=-19;j<19;j++){
      const a=-7+2.13*j
      steel.rod(p(a,8.74,d),p(a+2.13,9.46,d),.018,paint,3)
      steel.rod(p(a,9.46,d),p(a+2.13,8.74,d),.018,paint,3)
    }
    const offset=-7.125+side*72.5
    stone.box(p,offset,7.734,0,62.5,.262,12.02,0x595a55)
    for(const dir of [-1,1])steel.box(p,offset,8.58,dir*5.83,62.5,.32,.162,0x9da09f)
  }
  for(const x of [-45,31])stone.box(p,x,1,0,8,13.41,12.02,0xaaa797)
}

function section(group,materials,index,site){
  const start=index*span,at=route(start,site)
  group.userData.site=site
  const batches=Object.fromEntries(Object.keys(materials).map(name=>[name,new Batch()]))
  pavement(batches,at,start,site)
  const block=infrastructure(start)
  for(let s=start;s<start+span;s++){
    const apron=site&&Math.abs(s-site.s)<314
    if(s===block.sign&&!apron)portal(batches,at(s),block.kind)
    if(s===block.back)portal(batches,at(s,-1),block.reverse)
    if(s===block.bridge)overpass(batches,at(s),block)
    if((s-64)%100===0&&!apron)sideSigns(batches,at(s),s-64)
  }
  // Move the verge with the outside rail. Stretch only the right bank,
  // fading the displacement before the far terrain skirt. Its drainage,
  // plants, ledges and villages use this very same sampler.
  const bank=(s,dir=1)=>{
    const p=at(s,dir)
    if(dir<0)return p
    const extra=outerEdge(site,s-site.s)-8.9
    return (x,h,d)=>p(x>=9?x+extra*T.MathUtils.clamp((180-x)/128,0,1):x,h,d)
  }
  landscape(batches,site?bank:at,start,span)
  for(const [name,batch] of Object.entries(batches)){
    let mesh=group.getObjectByName(name)
    if(!batch.xyz.length){
      if(mesh){mesh.geometry.dispose();group.remove(mesh)}
      continue
    }
    if(!mesh){
      mesh=new T.Mesh(batch.geometry(name==='steel'||name==='stone'),materials[name])
      mesh.name=name
      mesh.receiveShadow=name!=='boards'
      group.add(mesh)
    }else{
      mesh.geometry.dispose()
      mesh.geometry=batch.geometry(name==='steel'||name==='stone')
    }
  }
  group.userData.plants=batches.land.plants
  group.userData.index=index
  const point=roadPose(start)
  group.userData.z=point.z;group.userData.y=point.y
}

export function buildHighway(scene,textures){
  const root=new T.Group()
  root.name='Highway'
  const shade=groundOcclusion(12,span)
  const materials=highwayMaterials(textures,shade.map)
  const ridge=photo(textures.ridge,4,false)
  ridge.wrapS=T.MirroredRepeatWrapping
  const skyline=mountains(Batch,photo(textures.hillside,2),ridge)
  let junction,facilities
  root.userData.dispose=()=>{
    junction?.dispose()
    facilities?.dispose()
    ridge.dispose();shade.map.dispose()
    const {canopy,cut,paddy,strata,cliffSurface,turfSurface}=materials.land.userData
    canopy.dispose();cut.dispose();paddy.dispose();strata.dispose()
    cliffSurface.dispose();turfSurface.dispose()
    // The settlement material can be out of the live mesh pool.
    if(!root.getObjectByName('settlement')){
      materials.settlement.map.dispose();materials.settlement.dispose()
    }
  }
  root.add(skyline)
  const slots=Array.from({length:12},()=>{
    const group=new T.Group()
    group.name='Road section'
    root.add(group)
    return group
  })
  root.userData.update=(s,network)=>{
    const h=network?.current,origin=network?.point(s)
    if(h!==junction?.hub){
      junction?.dispose()
      junction=h?junctionWorld(root,Batch,materials,network):null
    }
    junction?.update(origin)
    if(network?.stops){
      facilities??=highwayFacilities(root,textures,{foliage:materials.foliage,hills:skyline.material.map,
        sky:root.userData.sky,steel:materials.steel,stone:materials.stone,road:materials.pavement})
      facilities.update(network,s)
    }else if(facilities){facilities.dispose();facilities=null}
    if(network)materials.boards.map.userData.setRoute(h?.chosen?h.to[0]:routes[network.route][0])
    const {y,z}=roadPose(s)
    let newRoad=false
    const first=Math.floor(s/span)-5
    for(let i=first;i<first+slots.length;i++){
      const slot=slots[(i%slots.length+slots.length)%slots.length]
      if(network?.locate(i*span)){
        slot.visible=false
        slot.userData.plants??=[]
        continue
      }
      const site=network?.stops?stopNear((i+.5)*span,352+span/2):null
      if(slot.userData.index!==i||slot.userData.site!==site){
        section(slot,materials,i,site);newRoad=true
      }
      const frame=h&&i*span>=h.s+departure?h.after:network?.frame()
      if(frame){
        const z0=slot.userData.z
        slot.rotation.y=-frame.yaw
        slot.position.set(frame.x-z0*Math.sin(frame.yaw)-origin.x,
          frame.y+slot.userData.y-origin.y,frame.z+z0*Math.cos(frame.yaw)-origin.z)
      }else slot.position.set(0,slot.userData.y-y,slot.userData.z-z)
      // At 200 m a 12 cm post occupies under half a pixel across a 1920
      // pixel, 104 degree view. Keep the continuous rails and skyline, and
      // let the nearer stretches cast into the 110 m directional shadow map.
      const range=Math.abs((i+.5)*span-s)-span/2
      slot.visible=range<900
      for(const mesh of slot.children){
        const g=mesh.geometry
        g.setDrawRange(0,range<195?g.index.count:g.userData.coarse)
        mesh.castShadow=range<92&&mesh.name!=='pavement'&&mesh.name!=='land'
      }
    }
    if(newRoad)shade.update(slots)
    skyline.userData.travel(y,z)
  }
  root.userData.update(0)
  scene.add(root)
  return root
}
