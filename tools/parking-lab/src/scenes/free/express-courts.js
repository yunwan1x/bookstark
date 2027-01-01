import * as T from 'three'
import {photo,surfaceMap} from '../highway/highway-texture.js'
import {travellers,buildFacility} from '../highway/stop-world.js'

const interior=new Set(['shelf','cafeSet','indoor','counter','mural','tile','lit'])
const nearStuff=new Set(['readings','shade','sliding'])

// Two extra glyphs on the existing 3-D roof lettering frame. Strokes are
// in the same 248-unit design grid as the stock station, with raised edges.
function stroke(x,y,u,v,r=10){
  const h=Math.hypot(u-x,v-y),dx=(y-v)*r/h,dy=(u-x)*r/h
  return [x+dx,y+dy,u+dx,v+dy,u-dx,v-dy,x-dx,y-dy]
}
const water=[stroke(-108,105,-68,73,12),stroke(-120,41,-78,9,12),stroke(-116,-102,-73,-26,13)]
const roofLetters={
  '滨':[...water,stroke(1,116,19,96),stroke(-51,87,113,87),
    stroke(-51,95,-51,60),stroke(103,91,103,60),
    stroke(-31,52,85,66,9),stroke(-27,59,-27,-37),stroke(-29,14,101,14),
    stroke(52,15,52,-35),stroke(-62,-36,119,-36),stroke(2,-60,-51,-102,12),
    stroke(57,-59,111,-104,12)],
  '河':[...water,stroke(-65,94,121,94,12),stroke(87,95,87,-102,12),
    stroke(30,-102,88,-102,12),stroke(-39,48,-39,-59),stroke(-43,45,34,45),
    stroke(35,53,35,-44),stroke(-46,-35,35,-35)]
}
const trim=(image,packed)=>({map:photo(image),roughnessMap:surfaceMap(packed)})
export function expressMaterials(textures,foliage,road,trimMaps,sky,hills){
  // Free driving owns the texture lifetimes, including the panorama. Keep
  // the original UVs and sampler wrap for the hall and its fountain.
  if(trimMaps)return {...trimMaps,road,foliage,sky,hills,dispose(){}}
  const steel=trim(textures.zinc,textures.zincSurface)
  const stone=trim(textures.pier,textures.pierSurface)
  return {steel,stone,road,foliage,dispose(){
    for(const m of [steel,stone]){
      m.map.dispose()
      m.roughnessMap.dispose()
    }
  }}
}
// Split out the thousands of small cable, dispenser and socket faces
// by location. The intact large silhouettes stay in one draw. Detail
// shares the vertex buffers and becomes eligible near its own island,
// even if the hall itself is far behind the driver.
function fittingDetails(group,site){
  if(site.refuge)return
  const body=group.children.find(o=>o.name==='solid')
  if(!body)return
  const geometry=body.geometry,position=geometry.attributes.position.array
  const indices=geometry.index.array,zones=new Map()
  let count=0
  const cut=site.toll?.22:.324,vertex=new T.Vector3(),corners=[0,1,2,5]
  for(let i=0;i<indices.length;i+=6){
    const a=indices[i]*3,c=indices[i+2]*3
    const x=position[a],y=position[a+1],z=position[a+2]
    const diag=(position[c]-x)**2+(position[c+1]-y)**2+(position[c+2]-z)**2
    if(diag<cut*cut){
      const station=Math.round(-z/42)*42
      let zone=zones.get(station)
      if(!zone)zones.set(station,zone={indices:[],bounds:new T.Box3()})
      zone.indices.push(indices[i],indices[i+1],indices[i+2],indices[i+3],indices[i+4],indices[i+5])
      for(const k of corners){
        const j=indices[i+k]*3
        zone.bounds.expandByPoint(vertex.fromArray(position,j))
      }
    }else{
      // The solid has not reached the GPU yet. Compact it in place;
      // the write cursor never passes the next unread face.
      for(let j=i;j<i+6;j++)indices[count++]=indices[j]
    }
  }
  const items=[]
  for(const {indices,bounds} of zones.values()){
    if(indices.length<2100){
      geometry.index.array.set(indices,count)
      count+=indices.length
      continue
    }
    const g=new T.BufferGeometry()
    for(const [id,attr] of Object.entries(geometry.attributes))g.setAttribute(id,attr)
    g.setIndex(indices)
    g.boundingBox=bounds
    g.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
    const mesh=new T.Mesh(g,body.material)
    mesh.name='近景配件'
    mesh.matrixAutoUpdate=false
    mesh.receiveShadow=body.receiveShadow
    group.add(mesh)
    items.push({mesh,bounds})
  }
  if(count<indices.length)geometry.setIndex(new T.BufferAttribute(indices.slice(0,count),1))
  const eye=new T.Vector3()
  return (l,s)=>{
    eye.set(l,1.5,-s)
    for(const {mesh,bounds} of items)mesh.visible=bounds.distanceToPoint(eye)<39
  }
}
// The large steel batch includes hundreds of fittings and trim strips.
// Put structural faces first once, before upload. The colour, reflection
// and picking passes keep every face, as do visits inside the building.
function structuralShade(steel){
  const g=steel.geometry,idx=g.index.array,p=g.attributes.position
  const a=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3()
  const small=[]
  let n=0
  for(let i=0;i<idx.length;i+=6){
    a.fromBufferAttribute(p,idx[i])
    u.fromBufferAttribute(p,idx[i+1]).sub(a)
    v.fromBufferAttribute(p,idx[i+5]).sub(a)
    // Keep deck, beams and columns including the caps of 67 cm posts.
    if(u.cross(v).lengthSq()>=.36**2){
      for(let j=0;j<6;j++)idx[n++]=idx[i+j]
    }else for(let j=0;j<6;j++)small.push(idx[i+j])
  }
  idx.set(small,n)
  let partial=false
  steel.onBeforeShadow=()=>{if(partial)g.setDrawRange(0,n)}
  steel.onAfterShadow=()=>g.setDrawRange(0,Infinity)
  return enabled=>{partial=enabled}
}
export function expressCourts(root,textures,shared,sites){
  // The four fixed courts use the same stock buildings, glazed chambers,
  // glTF actors, fuel and charging props as the individual motorway drills.
  // Keep construction out of the first frame of a high-speed approach.
  const courts=sites.map(site=>{
    const plate=site.toll?[Array.from(site.name).join(' '),
      site.entry?'QINGLAN  TOLL  STATION':'BINHE  TOLL  STATION','#204861']:null
    const group=new T.Group()
    group.name=site.name
    root.add(group)
    const building=buildFacility(group,{...site,levelCourt:true,plate,roofLetters},textures,shared)
    const detail=fittingDetails(building.group,site)
    // The fixed shell keeps the same meshes for the whole trip. The
    // shared motorway renderer resets their ranges and shadows each draw.
    const parts=building.group.children,fixed=parts.length
    const indoor=parts.filter(m=>interior.has(m.name))
    const close=parts.filter(m=>nearStuff.has(m.name))
    const casters=parts.filter(m=>m.castShadow)
    const roofs=building.group.userData.reflectionCovers,point=new T.Vector3()
    const steel=roofs&&casters.find(mesh=>mesh.name==='alloy')
    const structural=steel&&structuralShade(steel)
    group.visible=false
    let actors,updated=-Infinity
    return {group,update(p){
      const {network,sim,base}=site
      const distance=Math.hypot(p.x-base.x,p.z-base.z)
      const view=distance<(site.fuelOnly?355:site.toll?490:680)
      if(!view&&!group.visible)return
      group.visible=view
      const visitor=view?site.local(p):null
      if(view){
        building.draw(network,distance)
        const {l,s}=visitor
        detail?.(l,s)
        // The highly detailed checkout counter, drinks and magazines
        // behind the glazing are only visible from the promenade.
        const inside=!site.toll&&!site.refuge&&l>42&&s> -24&&s<42
        // The last pump lies on the fringe of the hall's detail range.
        // Keep its own meter and contact shadow through the exit lane.
        const nearFuel=site.kind==='service'&&(l-57)**2+(s-92)**2<49**2
        for(const mesh of indoor)mesh.visible=inside
        if(distance>121)for(const mesh of close)if(!nearFuel||mesh.name==='sliding')mesh.visible=false
        structural?.(!inside)
        if(!inside){
          // The forecourt can be far from the station origin. Keep its
          // actual deck and steel supports in the sun pass whenever the
          // light frustum can reach them, including from the exit road.
          point.set(p.x,p.y||0,p.z)
          const shade=roofs?.some(box=>box.distanceToPoint(point)<60)
          for(const mesh of casters)mesh.castShadow=mesh===steel&&!!shade
        }
        // Interior props are attached lazily and removed at departure.
        // Do not keep references to these in the fixed lists.
        for(let i=fixed;i<parts.length;i++){
          const mesh=parts[i]
          if(mesh.name==='服务区陈设')mesh.visible=inside
          if(!inside&&mesh.castShadow)mesh.castShadow=false
        }
      }
      if(site.refuge||site.fuelOnly)return
      const staff=view&&site.toll&&Math.abs(visitor.s)<128
      const entering=view&&!site.toll&&visitor.l>10&&Math.abs(visitor.s)<210
      if(staff||entering){
        actors??=travellers(group,site.toll)
        // Sample the staff at 24 Hz from a passing car. Retain collision
        // positions between samples. On foot always update at full rate.
        const frame=Math.floor(sim.time*24)
        if(!sim.walker&&frame===updated&&actors.models)return
        updated=actors.models?frame:-Infinity
        sim.people.length=0
        if(site.toll){sim.visitor=visitor;sim.actorRange=41}
        actors.draw(sim,network,0,0)
        building.interior(network,0,actors.models)
      }else if(actors){
        sim.people.length=0
        building.leave()
        actors.dispose();actors=null
      }
    },dispose(){
      building.dispose();actors?.dispose();group.removeFromParent()
    }}
  })
  return {groups:courts.map(c=>c.group),
    update(p){for(const c of courts)c.update(p)},
    dispose(){for(const c of courts)c.dispose()}}
}
