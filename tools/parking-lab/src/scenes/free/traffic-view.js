import * as T from 'three'
import {makeHighwayTraffic} from '../highway/highway-traffic.js'
import {photo} from '../highway/highway-texture.js'
import {sceneUniforms} from '../highway/highway-environment.js'
import {loadCityModels} from '../city/city-assets.js'
import {pedestrians} from '../city/pedestrians.js'
import {cityVisibility} from '../city/visibility.js'
import {cityCrowd} from '../city/city-crowd.js'
import {bus} from '../city/people.js'
import {taxiSign} from '../city/taxi-sign.js'
import {lightViews} from './traffic-lights.js'
import {riders} from './traffic-riders.js'
import {tunnelMix} from './valley.js'
import {trafficWeather} from './traffic-weather.js'
import {sheltered} from './weather.js'
import {operatedHeavy} from '../../vehicles/heavy-operated.js'

const appearance=new Set(['riders','crowd','elder','visitor','casual','hiker','resident',
  'mei','mother','kenji','girl','pupil','builder'])
const range2=(p,q)=>(p.x-q.x)**2+(p.z-q.z)**2
// Both directions use the same road stations. A car can be under a portal
// while the observer (or a car reflected in a mirror) is still in daylight.
export function trafficExposure(v,day=1){
  const sky=.15+.85*day
  if(v.road?.kind!=='highway'||!Number.isFinite(v.local))return sky
  const roof=tunnelMix({road:v.road,s:v.local})
  return sky+(.47-sky)*roof
}
// Draw the exact pose used by the street contact index. Vacancy is the
// only mutable state of a parked entry, including after a coach handover.
export function parkedEntry(bay){
  return {bay,view:{...bay.car,id:bay.trafficId,type:'car',parked:true,travel:0,brake:false,signal:0,detailRange:12}}
}
// Index the existing streetLamp fittings once. Each lamp overlaps only
// the cells touched by its pool, so each vehicle needs a single lookup.
// The two sides blend continuously as a car crosses the centre line.
export function streetLampLight(roads=[]){
  const cells=new Map(),key=(i,j)=>i*131072+j,size=16
  for(const road of roads){
    if(!road.furniture||road.kind==='highway')continue
    const small=road.kind==='alley',along=small?6.9:11.4,across=small?4.76:7.18
    for(const {lamp,p,side} of road.furniture){
      if(!lamp)continue
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw),offset=side*(small?1.37:2.72)
      const x=p.x-offset*c,z=p.z-offset*s
      const source={x,z,y:p.y,c,s,along,across,h:small?5.8:9.25}
      for(let i=Math.floor((x-along)/size);i<=Math.floor((x+along)/size);i++)
        for(let j=Math.floor((z-along)/size);j<=Math.floor((z+along)/size);j++){
          const id=key(i,j)
          let list=cells.get(id)
          if(!list)cells.set(id,list=[])
          list.push(source)
        }
    }
  }
  return (v,out,strength)=>{
    const sources=cells.get(key(Math.floor(v.x/size),Math.floor(v.z/size)))
    if(!sources)return
    for(const o of sources){
      const x=o.x-v.x,z=o.z-v.z,y=o.y-(v.y||0)
      if(Math.abs(y)>2.6)continue
      const r2=((x*o.c+z*o.s)/o.across)**2+((z*o.c-x*o.s)/o.along)**2
      if(r2>=1)continue
      const h=y+o.h-.82
      const power=strength*(1-r2)**2/Math.sqrt(x*x+z*z+h*h)
      out.x+=x*power;out.y+=h*power;out.z+=z*power
    }
  }
}
export function journeyFleet(vault,textures,prepareTraffic){
  // Free driving has no recentered overpass shadow probe.
  const uniforms=sceneUniforms()
  uniforms.spanAxis.value.set(1e6,1e6,1,0)
  // The sky belongs to the journey. Cab reflections must follow its
  // longitude, drift and lifetime, including after context restoration.
  const fleet=makeHighwayTraffic(vault.map,vault.sky.material.uniforms.rotation.value,
    textures,null,vault.skyDrift,uniforms,trafficExposure)
  // The first passing car can switch to a detailed body long before
  // the motorway. Link its two paint variants ahead of distant buildings.
  prepareTraffic?.(fleet.userData.prepareCars(),{priority:true})
  if(prepareTraffic)fleet.userData.prepareStreet(prepareTraffic)
  let queued=false
  function approach(){
    if(queued||!prepareTraffic)return
    queued=true
    fleet.userData.prepareFreight(prepareTraffic)
  }
  return {fleet,approach}
}
export function buildTraffic(root,textures,net,traffic,prepareTraffic,vault,streetPaint){
  const group=new T.Group()
  group.name='自由行驶 · 车流与行人'
  root.add(group)
  const {fleet,approach}=journeyFleet(vault,textures,prepareTraffic)
  fleet.userData.streetLampLight=streetLampLight(net.roads)
  group.add(fleet)
  const effects=trafficWeather(net,trafficExposure)
  group.add(effects.group)
  prepareTraffic?.(effects.group)
  const lights=lightViews(group,traffic.lights,streetPaint)
  const crowdRoot=new T.Group(),fallback=pedestrians(crowdRoot),crowd=cityCrowd(crowdRoot,fallback)
  group.add(crowdRoot)
  crowdRoot.userData.cityBatches=new Set()
  // The driver's lens, rear camera and three glass feeds need separate
  // compact instance prefixes. Keep off-screen sun casters only for depth.
  root.userData.trafficVisibility=cityVisibility(crowdRoot,fleet.userData.batches)
  const cycles=riders(group,fallback,crowdRoot.userData.cityBatches)
  const coaches=new Map(),taxi=taxiSign(group)
  const transit=photo(textures.city_transit,6,false)
  function coachFor(v){
    let coach=coaches.get(v.id)
    if(!coach){
      coach=bus(v.routeNumber,transit,v.id,textures.city_upholstery,textures.city_polymer)
      coach.visible=false
      coaches.set(v.id,coach)
      group.add(coach)
    }
    return coach
  }
  let passengerModels,activeHeavy
  const models=loadCityModels(assets=>{
    crowd.attach(assets)
    const ridersGroup=cycles.attach(assets)
    passengerModels=assets
    fleet.userData.attachDrivers(assets)
    // These are the actual instanced meshes. Warm their map and program
    // over separate frames before riders and walkers enter the street.
    prepareTraffic?.(ridersGroup)
    prepareTraffic?.(crowdRoot)
    // Both routes share seat fabric, moulded trim and skin maps. Prepare
    // one real coach off screen, keeping the original LOD cutoffs.
    const first=traffic.city.find(v=>v.type==='bus')
    if(first&&prepareTraffic)prepareTraffic(coachFor(first).userData.prepareCabin(assets,traffic.time))
  },appearance)
  const parked=(net.bays||[]).map(parkedEntry)
  const cyclists=[],cars=[]
  const sim={stops:{parked:[]},city:true,time:0,traffic:cars,ego:{s:0,x:0,z:0},origin:{x:0,y:0,z:0}}
  // Only motorway traffic needs a station for tunnel cover. Canopies
  // use world coordinates even for cars parked off the carriageway.
  const kerb={kind:'street'},spot={road:kerb,s:0}
  sim.underRoof=v=>{
    spot.road=v.road||kerb
    spot.s=v.local??0
    return sheltered(net,v,spot)
  }
  function draw(v,p,range,operated=false){
    const distance2=range2(v,p)
    // Start before the 580 m cut, also for trucks parked in rest areas.
    if(v.type==='truck'&&distance2<900*900)approach()
    if(distance2>range*range)return
    if(v.type==='cycle'){cyclists.push(v);return}
    if(!operated&&distance2<94*94)effects.add(v,distance2)
    if(v.type==='bus'){
      const coach=coachFor(v)
      coach.userData.board(passengerModels,Math.sqrt(distance2),traffic.time,v)
      if(operated)root.userData.reliefCoach=coach
      coach.visible=true
      coach.position.set(v.x,v.y,v.z)
      coach.rotation.set(v.gradeAngle,-v.yaw,v.bankAngle||0,'YXZ')
      coach.userData.drive(v.travel,v.brake,traffic.time,v.signal,v.door,v.steerCurve,v.turnTravel,v.middleDoor)
      return
    }
    cars.push(v)
  }
  return {
    ready:models.ready,
    update(p,dt,state,streetWidth=0){
      const highway=state.info?.road.kind==='highway'
      lights.update(p)
      effects.begin(p,state)
      cars.length=cyclists.length=0
      for(const o of coaches.values())o.visible=false
      for(const {bay,view} of parked)if(bay.busy){
        if(bay.doorRisk)view.leftDoor=bay.leftDoor
        view.detailRange=view.leftDoor?40:streetWidth&&streetWidth<=736?9:12
        draw(view,p,218)
      }
      if(traffic.events?.rider)draw(traffic.events.rider,p,138)
      for(const v of traffic.city)draw(v,p,310)
      if(state.standbyBus)draw(state.standbyBus.model,p,310)
      for(const truck of state.heavyParked||[])draw(truck,p,310)
      const active=state.bus?.heavy
      if(activeHeavy&&activeHeavy.id!==active){
        activeHeavy.dispose()
        delete root.userData.activeHeavy
        activeHeavy=null
      }
      if(active){
        approach()
        if(!activeHeavy){
          activeHeavy=operatedHeavy(active,fleet.userData.cabParts(),textures)
          activeHeavy.id=active
          root.userData.activeHeavy=activeHeavy
          group.add(activeHeavy.group)
        }
        activeHeavy.update(state.bus,state,passengerModels,trafficExposure(state.bus.model,state.day))
      }else if(state.duty)draw(state.duty.model,p,310,true)
      // A motorway save may be much closer than the usual approach.
      if(highway)approach()
      for(const row of traffic.highways)for(const v of row)draw(v,p,highway?580:320)
      sim.stops.parked.length=0
      for(const v of net.expressTraffic||[]){
        if(v.parked)sim.stops.parked.push(v)
        draw(v,p,350)
      }
      effects.finish()
      sim.city=!highway
      sim.day=state.day
      sim.weather=state.weather
      sim.ego.x=p.x;sim.ego.z=p.z;sim.ego.s=state.info?.s||0
      sim.time=traffic.time
      fleet.userData.update(sim,p,streetWidth)
      taxi(sim)
      // World coordinates are passed as a frame. The scalar coordinates
      // rank walker distance to the observer even after leaving the car.
      crowd.begin({s:-p.z,off:p.x})
      for(const o of traffic.people){
        crowd.add(o.id,-o.z,o.x,o.y,0,traffic.time,o.walk,o.wave,
          .19*Math.sin(o.id+traffic.time*.81),o,o.options)
      }
      cycles.update(cyclists,traffic.time,p)
      crowd.end()
    },
    dispose(){
      root.userData.trafficVisibility.dispose()
      delete root.userData.trafficVisibility
      group.removeFromParent()
      taxi.dispose();lights.dispose();crowd.dispose();cycles.dispose()
      for(const o of coaches.values()){
        o.userData.displays?.dispose()
        o.userData.clearRiders()
      }
      delete root.userData.reliefCoach
      activeHeavy?.dispose()
      delete root.userData.activeHeavy
      fleet.userData.dispose()
      models.dispose()
      transit.dispose()
      // Release locally owned coach and fallback geometries. The skins and
      // the shared passenger car cache have their own lifetimes above.
      const owned=new Set()
      group.traverse(o=>{
        if(!o.isMesh)return
        owned.add(o.geometry)
        if(o.isInstancedMesh)owned.add(o)
        for(const mat of Array.isArray(o.material)?o.material:[o.material]){
          owned.add(mat)
          if(mat.map&&mat.map!==transit)owned.add(mat.map)
        }
      })
      for(const resource of owned)resource.dispose()
      group.clear()
    }
  }
}
