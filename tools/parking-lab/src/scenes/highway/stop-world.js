import * as T from 'three'
import {loadCityModels} from '../city/city-assets.js'
import {heroPeople} from '../city/hero-people.js'
import {courtMaterials,canopyFootprints} from './stop-materials.js'
import {stopNear} from './highway-stops.js'
import {emergencyBay,stopModel} from './stop-model.js'
import {tollCourt,tollGates} from './toll-court.js'
import {strolls,promenadeWalk} from './service-people.js'
import {serviceProps} from './service-props.js'
import {serviceCourt} from './stop-buildings.js'

// Borrow the same skinned figures as the city. No downloads for passing
// through on the main carriageway. Share the rigs inside and outside.
export function travellers(root,toll){
  const group=new T.Group()
  group.name=toll?'收费员':'服务区旅客'
  root.userData.cityActors=group
  root.add(group)
  const passers=toll?[]:strolls.map(promenadeWalk)
  let crowd,modelsReady
  const people=loadCityModels(models=>{
    modelsReady=models
    if(models.casual||models.hiker)crowd=heroPeople(group,models)
  },new Set(toll?['casual']:['casual','hiker','elder','mei','mother','worker']))
  return {get models(){return modelsReady},draw(sim,network,s,origin){
    if(!crowd)return

    const t=sim.time,contacts=sim.people
    contacts.length=0
    crowd.begin()
    function add(key,id,x,d,angle,walk,options){
      if(sim.actorRange&&sim.visitor&&Math.hypot(x-sim.visitor.l,d+s-sim.visitor.s)>sim.actorRange)return
      const p=network.pose(s+d,x,origin)
      p.y+=toll?.397:.127
      const rig=modelsReady[key]?key:modelsReady.casual?'casual':'hiker'
      if(crowd.add(rig,id,p,angle,t,walk,0,.21*Math.sin(t*.92+id),options)&&!toll)
        contacts.push({x:p.x,z:p.z,radius:.33,moving:options?.phase!==undefined})
    }
    if(toll){
      // Only the two manual windows have an attendant. Their monitors
      // sit to one side so the view through the sliding pane stays open.
      for(const x of [44,50.5])add('casual',22,x-.087,-4.155,Math.PI/2+.08*Math.sin(t+x),0,
        {sit:1,scale:1.018,seatHeight:.761})
    }else{
      add('casual',20,51.496,16,-Math.PI/2,0,{sit:1,seatHeight:.443,phone:.85})
      add('hiker',23,49.352,-8.1,-1.9,0,{phone:.72+.255*Math.sin(t*.93)})
      add('casual',37,51.52,-3,-1.67,0,{sit:1,seatHeight:.443})
      for(const stroll of passers)add(...stroll(t,sim.walker,s))
    }
    crowd.end()
  },dispose(){
    crowd?.dispose()
    people.dispose();group.removeFromParent()
    root.userData.cityActors=null
  }}
}
export function buildFacility(root,site,textures,shared){
  const tools=stopModel(site,textures)
  const {origin,b,materials}=tools,group=b.root
  const disposeFinish=courtMaterials(tools,shared,textures)
  tools.textures=textures
  canopyFootprints(tools)
  if(site.refuge)emergencyBay(tools)
  else if(site.toll)tollCourt(tools)
  else serviceCourt(tools,shared)
  const gates=site.toll?tollGates(tools):null
  for(const _ of b.bake()){/* compact into one indexed batch per finish */}
  group.name=site.name
  root.add(group)
  const parts=[...group.children]
  for(const mesh of parts){
    if(['alloy','timber','masonry'].includes(mesh.name))mesh.castShadow=mesh.receiveShadow=true
    if(mesh.name==='paving'||mesh.name==='apron'||mesh.name==='lawn')mesh.receiveShadow=true
    if(mesh.name==='shade')mesh.renderOrder=1
  }
  for(const mesh of parts){
    mesh.userData.sun=mesh.castShadow
    mesh.userData.range=['shelf','cafeSet','readings','shade','sliding'].includes(mesh.name)?184:
      ['indoor','tile','counter','mural'].includes(mesh.name)?261:
      ['shop','trim','glass','detail'].includes(mesh.name)?370:Infinity
  }
  let fittings,arrival,visit
  return {site,group,interior(network,origin,models){
    if(site.kind!=='service')return
    if(network.stops!==visit){
      visit=network.stops
      arrival=visit.time||0
    }
    const seconds=Math.max(0,(network.stops.time||0)-arrival)
    tools.progress(seconds)
    fittings??=serviceProps(tools)
    fittings.draw(network.stops,network,origin,models,seconds)
  },leave(){
    fittings?.dispose();fittings=null
  },draw(network,s){
    const frame=network.pose(site.s,0,s),d=Math.abs(s-site.s)
    group.position.set(frame.x,frame.y,frame.z)
    group.rotation.y=origin.yaw-frame.yaw
    for(const mesh of parts){
      mesh.castShadow=d<123&&mesh.userData.sun
      mesh.visible=d<mesh.userData.range
    }
    gates?.draw(network.stops)
    if(materials.front)materials.front.userData.poolTime.value=network.stops.time||0
    tools.drawDoors?.(network.stops.door)
  },dispose(){
    fittings?.dispose()
    b.dispose()
    gates?.dispose();disposeFinish()
    for(const m of Object.values(materials)){
      if(m===shared.foliage)continue
      if(m!==materials.led)m.map?.dispose()
      m.dispose()
    }
  }}
}
export function highwayFacilities(root,textures,shared){
  let active,visitors
  return {update(network,s){
    const site=stopNear(s,947),sim=network.stops
    sim.people??=[]
    if(active?.site!==site){
      active?.dispose()
      if(visitors){visitors.dispose();visitors=null;sim.people.length=0}
      active=site?buildFacility(root,site,textures,shared):null
      root.userData.court=active?.group
    }
    if(active)active.draw(network,s)
    const near=site&&!site.refuge&&Math.abs(site.s-s)<148&&sim.inSpur
    if(near){
      visitors??=travellers(root,site.toll)
      sim.people.length=0
      visitors.draw(sim,network,site.s,s)
      active.interior(network,s,visitors.models)
    }else if(visitors){
      active?.leave()
      visitors.dispose();visitors=null;sim.people.length=0
    }
  },dispose(){
    active?.dispose();visitors?.dispose()
    root.userData.court=null
  }}
}
