import * as T from 'three'
import {trafficModel,trafficPaint} from '../highway/highway-sim.js'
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

const appearance=new Set(['riders','crowd','elder','visitor','casual','hiker','resident',
  'mei','mother','kenji','girl','pupil'])
const range2=(p,q)=>(p.x-q.x)**2+(p.z-q.z)**2
// Each ID selects both the model and a fixed palette entry. Allocate a
// distinct block per space, retaining the exact underlying collision model.
function parkedEntry(bay,index){
  const car=bay.car,start=100000+index*70
  const target=new T.Color(car.color),paint=new T.Color()
  let best=Infinity,id
  for(let candidate=start;candidate<start+70;candidate++){
    if(trafficModel(candidate).id!==car.id)continue
    paint.setHex(trafficPaint(candidate))
    const diff=(target.r-paint.r)**2+(target.g-paint.g)**2+(target.b-paint.b)**2
    if(diff<best){best=diff;id=candidate}
  }
  return {bay,view:{...car,id,type:'car',parked:true,travel:0,brake:false,signal:0,detailRange:12}}
}
export function buildTraffic(root,textures,net,traffic,prepareCoach){
  const group=new T.Group()
  group.name='自由行驶 · 车流与行人'
  root.add(group)
  // This scene has no recentered expressway probe. Let the car's original
  // glass use the outdoor light, without a stale overpass shadow at (0,0).
  const uniforms=sceneUniforms()
  uniforms.spanAxis.value.set(1e6,1e6,1,0)
  const sky=photo(textures.sky,4,false)
  const fleet=makeHighwayTraffic(sky,0,textures,null,undefined,uniforms)
  group.add(fleet)
  const lights=lightViews(group,traffic.lights)
  const crowdRoot=new T.Group(),fallback=pedestrians(crowdRoot),crowd=cityCrowd(crowdRoot,fallback)
  group.add(crowdRoot)
  crowdRoot.userData.cityBatches=new Set()
  // The driver's lens, rear camera and three glass feeds need separate
  // compact instance prefixes. Keep off-screen sun casters only for depth.
  root.userData.trafficVisibility=cityVisibility(crowdRoot,fleet.userData.batches)
  const cycles=riders(group,fallback)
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
  let passengerModels
  const models=loadCityModels(assets=>{
    crowd.attach(assets);cycles.attach(assets);passengerModels=assets
    // Both routes share seat fabric, moulded trim and skin maps. Prepare
    // one real coach off screen, keeping the original LOD cutoffs.
    const first=traffic.city.find(v=>v.type==='bus')
    if(first&&prepareCoach)prepareCoach(coachFor(first).userData.prepareCabin(assets,traffic.time))
  },appearance)
  const parked=(net.bays||[]).map(parkedEntry)
  const cyclists=[],cars=[]
  const sim={stops:{parked:[]},city:true,time:0,traffic:cars,ego:{s:0,x:0,z:0},origin:{x:0,y:0,z:0}}
  function draw(v,p,range,operated=false){
    if(range2(v,p)>range*range)return
    if(v.type==='cycle'){cyclists.push(v);return}
    if(v.type==='bus'){
      const coach=coachFor(v)
      coach.userData.board(passengerModels,Math.sqrt(range2(v,p)),traffic.time,v)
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
    update(p,dt,state){
      const highway=state.info?.road.kind==='highway'
      lights.update(p)
      cars.length=cyclists.length=0
      for(const o of coaches.values())o.visible=false
      for(const entry of parked)if(entry.bay.busy)draw(entry.view,p,218)
      for(const v of traffic.city)draw(v,p,310)
      if(state.duty)draw(state.duty.model,p,310,true)
      for(const row of traffic.highways)for(const v of row)draw(v,p,highway?580:320)
      sim.stops.parked.length=0
      for(const v of net.expressTraffic||[]){
        if(v.parked)sim.stops.parked.push(v)
        draw(v,p,350)
      }
      sim.city=!highway
      sim.ego.x=p.x;sim.ego.z=p.z;sim.ego.s=state.info?.s||0
      sim.time=traffic.time
      fleet.userData.update(sim,p,0)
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
      models.dispose()
      fleet.userData.dispose()
      sky.dispose();transit.dispose()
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
