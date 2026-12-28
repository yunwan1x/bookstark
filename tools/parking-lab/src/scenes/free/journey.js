import {clearStop} from './wheel-stop.js'
import {cabinAir,advanceAir} from './cabin-air.js'
import {weatherFor,sheltered,raining} from './weather.js'
import {from520,releaseFixture} from './migrate.js'
import {parkingPlace} from '../highway/highway-stops.js'
import {pickupLayout} from '../../driver/trip.js'
import {nearest} from '../../physics/motor.js'
import {makeNetwork,floorY,indexBays} from './network.js'
import {configureStreets,updateBays} from './streets.js'
import {addExpress} from './express.js'
import {createTraffic} from './traffic.js'
import {accessControl,advanceGate} from './access.js'
import {updateCoach,coachSpec} from './bus-duty.js'
import {prepareFleet,snapshotFleet,updateHeavy} from './heavy-duty.js'
import {routeTo,garageStop,heavyRestriction} from './navigation.js'

const clamp=(a,b,c)=>Math.max(b,Math.min(c,a))
const key=car=>'parking.free.world.1.'+car.id
const home={x:0,z:6.15,yaw:0,y:floorY,gradeAngle:0,bankAngle:0}
const inRange=(p,b,r)=>Math.abs(b.x-p.x)<r+Math.max(b.l,b.w)&&Math.abs(b.z-p.z)<r+Math.max(b.l,b.w)
const sameFloor=(p,b)=>b.y==null||p.y==null||Math.abs(p.y-b.y)<2.5
const contactRange=14
const relevant=(p,b,walking,r)=>sameFloor(p,b)&&(walking?!b.carOnly:!b.walkOnly)&&inRange(p,b,r)

export function freeLayout(car,modsOnly=false,ids=[],storage,restart=false){
  let saved
  try{if(!restart)saved=JSON.parse(storage?.getItem(key(car)))}catch{}
  const seed=Number.isSafeInteger(saved?.seed)?saved.seed:Math.floor(Math.random()*100000)
  const net=configureStreets(makeNetwork(addExpress),seed)
  const deck=pickupLayout(car,modsOnly,ids)
  deck.portal=true
  deck.target.yaw=0
  deck.obstacles=deck.obstacles.filter(b=>b.kind!=='perimeter'||b.x<23)
  for(const side of [-1,1])deck.obstacles.push({x:23.1,z:side*6.4,w:.2,l:5.4,yaw:0,kind:'perimeter'})
  for(const b of deck.obstacles){b.y=floorY;net.solid(b)}
  for(const b of deck.parked){b.gradeAngle=0;b.bankAngle=0}
  const gates=accessControl(net)
  const traffic=createTraffic(net,seed)
  const findPlace=k=>net.places.find(p=>p.key===k)
  const state={car,seed,traffic,gates,vehicle:null,walker:null,dt:0,info:null,time:0,
    weather:weatherFor(saved?.weather).id,rain:0,air:cabinAir(),
    seconds:Number.isFinite(saved?.seconds)?saved.seconds:16*3600+35*60,
    metres:Number.isFinite(saved?.metres)?Math.max(0,saved.metres):0,day:1,
    destination:findPlace(saved?.destination),route:null,
    remaining:Array.isArray(saved?.remaining)?saved.remaining.slice(0,8).map(findPlace).filter(Boolean):[]}
  const layout={freeDrive:true,outdoor:true,outdoorKind:'journey',decor:[],outdoorSpec:{theme:'journey',buildings:[]},
    includeMirrors:true,parked:deck.parked,deck,walls:[],pillars:deck.pillars,bays:deck.bays,target:deck.target,
    obstacles:[],route:[{wheel:0,ds:1}],start:{...home},net,session:state,surface,contacts,advance,persist,atSite,navigate}
  const entry=[],dynamic=[],localBays=indexBays(net.bays,contactRange)
  function surface(x,z,yaw=0,previousY){
    const info=net.nearest(x,z,previousY)
    if(!info)return {y:previousY??0,gradeAngle:0,bankAngle:0,kind:'city',limit:10}
    const a=yaw-info.yaw
    return {y:info.y,gradeAngle:info.gradeAngle*Math.cos(a),bankAngle:-info.gradeAngle*Math.sin(a),
      kind:info.road.kind,limit:info.road.limit}
  }
  function atSite(p){
    for(const site of net.express.sites){
      if(site.toll)continue
      const {l,s}=site.local(p)
      if(site.refuge){
        if(parkingPlace(site,{s,offset:l,yaw:p.yaw,v:0},site.base.yaw))return site
      }else if(l>9.2&&l<88&&s> -106&&s<113)return site
    }
  }
  function contacts(p,out=layout.obstacles,walking=false){
    out.length=0
    const r=walking?5:contactRange
    for(const b of net.nearby(p.x,p.z))if(relevant(p,b,walking,walking?4:contactRange))out.push(b)
    // Preserve the original collision priority and bay insertion order
    // even for queries at the walker or the former driver's parked car.
    for(const b of entry)if(relevant(p,b,walking,r))out.push(b)
    for(const b of localBays(p))if(b.busy&&relevant(p,b.car,walking,r))out.push(b.car)
    for(const b of dynamic)if(relevant(p,b,walking,r))out.push(b)
    return out
  }
  function collect(){
    dynamic.length=0
    entry.length=0
    if(state.parkedBody)entry.push(state.parkedBody)
    for(const v of state.heavyParked)entry.push(v)
    if(state.standbyBus)entry.push({...state.standbyBus.model,kind:'traffic',name:'公交车'})
    if(state.car===coachSpec||state.bus?.heavy)entry.push({x:100.5,z:0,y:0,w:.35,l:9.9,yaw:0,kind:'wall',name:'地库限高'})
    for(const g of gates)if(g.angle<.92)entry.push(g.angle>0?g.arm:g.box)
    for(const list of [traffic.obstacles,net.express.obstacles])for(const b of list||[])dynamic.push(b)
  }
  function navigate(target,remaining=[]){
    if(state.bus&&(garageStop(target)||remaining.some(garageStop)))return false
    if(state.bus?.heavy&&target&&[target,...remaining].some(o=>heavyRestriction(net,o)))return false
    state.remaining=remaining.slice()
    state.destination=target
    state.route=routeTo(net,state.info,state.vehicle?.pose.yaw||0,target,state.bus?.heavy||!!state.bus)
  }
  let lastVehicle,lastSave=-1,lastRoad,lastNav=-1,lastP,wasParked
  function persist(){
    const s=state.bus?.personal||state.vehicle
    if(!s||!storage||!state.info)return
    try{
      const {x,y,z,yaw}=s.pose
      const trip=state.bus?.parkedTrip||state
      storage.setItem(key(car),JSON.stringify({survey:2,heavy:snapshotFleet(state,net),pose:{x,z,yaw,y},destination:trip.destination?.key,remaining:trip.remaining.map(p=>p.key),seed,
        metres:state.metres,seconds:state.seconds,weather:state.weather,express:net.express.snapshot?.(),wheel:s.wheel,lights:s.headlampMode}))
      lastSave=state.time
      return true
    }catch{return false}
  }
  function advance(s,dt,walker=null){
    const p=s.pose
    state.time+=dt;state.dt=dt
    state.seconds=(state.seconds+dt*6)%86400
    const sun=Math.sin((state.seconds/86400-.25)*Math.PI*2)
    state.day=clamp(.37+sun*2.45,.12,1)
    state.dusk=clamp(1-Math.abs(sun-.082)*5.5,0,1)
    state.vehicle=s;state.walker=walker
    if(s!==lastVehicle){lastP=null;lastNav=-1;lastVehicle=s}
    if(lastP&&!state.bus)state.metres+=Math.min(16,Math.hypot(lastP.x-p.x,lastP.z-p.z))
    lastP=p
    state.info=net.nearest(p.x,p.z,p.y)
    state.rain=raining(state.weather)&&!sheltered(net,p,state.info) ? (state.weather==='storm'?1:.51) : 0
    const parkedPose=state.bus?.personal?.pose
    if(parkedPose&&state.bus.underCover==null){
      state.bus.underCover=sheltered(net,parkedPose,net.nearest(parkedPose.x,parkedPose.z,parkedPose.y))
    }
    advanceAir(state.air,state,dt,raining(state.weather)&&!!parkedPose&&!state.bus.underCover)
    if(state.bus?.heavy)updateHeavy(layout,dt)
    else updateCoach(state,dt)
    for(const g of gates)advanceGate(g,p,walker,dt,state.car.h,!state.bus)
    if(lastNav+.24<state.time||lastRoad!==state.info?.road){
      lastNav=state.time;lastRoad=state.info?.road
      updateBays(net,s,state.time,seed,walker,state.parkedBody,state.heavyParked,state.standbyBus?.model)
      let target=state.destination
      // The passenger forecourt, diesel island and truck bays are all
      // behind the same divider. Visiting any of them satisfies the
      // waypoint. Only a correctly parked rig earns a rest break.
      if(state.bus?.heavy&&state.info?.road.id==='serviceLane'){
        const site=atSite(p)
        if(site?.key==='service'&&site.local(p).s>=-56){
          if(state.bus.phase==='outbound'&&state.bus.viaService)state.bus.visited=true
          if(target?.key==='service'&&state.remaining.length)
            state.destination=target=state.remaining.shift()
        }
      }
      state.route=routeTo(net,state.info,p.yaw,target,state.bus?.heavy||!!state.bus)
      if(state.route?.close&&state.remaining.length&&state.info.road.id===target.roadId&&
        Math.abs(state.info.s-target.s)<(target.key==='yard'?5:11)){
        state.destination=state.remaining.shift()
        state.route=routeTo(net,state.info,p.yaw,state.destination,state.bus?.heavy||!!state.bus)
      }
    }
    net.express.update(dt,state)
    traffic.update(walker||p,dt,state)
    collect();contacts(p)
    // Auto hold and waiting in Park skip the motor step. Traffic, walkers
    // and rising gates can still enter or leave the sensor range. Refresh
    // the common broad-phase distance, preserving the actual rack angle.
    if(!walker&&s.v===0)s.gap=nearest(p,layout,state.car,null,s.wheel)
    const parked=s.gear==='P'&&!s.v
    if((parked&&!wasParked&&wasParked!=null)||state.time-lastSave>12)persist()
    wasParked=parked
  }
  prepareFleet(layout,saved?.heavy)
  // A parked heavy vehicle is up to twelve metres long. Protect the full
  // footprint before starting traffic or offering a resumed driving seat.
  for(const v of state.heavyParked)for(const bay of localBays(v)){
    if(bay.busy&&nearest(v,layout,state.heavyFleet[v.heavy].spec,null,0,[bay.car])<=.05)bay.busy=false
  }
  collect()
  if(saved?.pose&&saved.survey==null)saved.pose=from520(net,saved.pose)
  if(saved?.pose&&(saved.survey==null||saved.survey===2)){
    const {x,y,z,yaw}=saved.pose
    const near=[x,y,z,yaw].every(Number.isFinite)&&net.nearest(x,z,y)
    if(near&&Math.abs(y-near.y)<1&&near.dist<(near.road.searchWidth||16)){
      const wheel=Number.isFinite(saved.wheel)?clamp(saved.wheel,-car.lock,car.lock):0
      // An epoch change can put another car in the space we saved in.
      // Keep the neighbours used as references for parallel parking.
      const displaced=[]
      for(const b of localBays(saved.pose)){
        if(!b.busy||!sameFloor(saved.pose,b.car)||nearest({x,y,z,yaw},layout,car,null,wheel,[b.car])>0)continue
        displaced.push(b)
        b.busy=false
      }
      for(const g of gates)if(Math.abs(x-102)<5&&Math.abs(z-g.side*1.8)<2)g.angle=1
      collect();contacts(saved.pose)
      let spawn={x,y,z,yaw}
      // An earlier save can be parked against the kerb now occupied by
      // the work crew. Only correct that specific conflict, on this road
      // and at the same station. Never relocate an unobstructed car.
      if(near.road.works&&nearest(spawn,layout,car)<=0&&
          nearest(spawn,layout,car,null,0,layout.obstacles.filter(o=>o.kind!=='roadworks'))>0){
        const q=near.road.pose(near.s,1.54)
        spawn={x:q.x,y:q.y,z:q.z,yaw}
        contacts(spawn)
      }
      // An older save may predate the tyre stops. Only correct this new
      // overlap, then require clearance against the entire street again.
      const stops=layout.obstacles.filter(o=>o.kind==='wheelStop')
      if(stops.length&&nearest(spawn,layout,car,null,wheel,stops)===0&&
          nearest(spawn,layout,car,null,wheel,layout.obstacles.filter(o=>o.kind!=='wheelStop'))>0){
        for(const stop of stops)clearStop(spawn,car,wheel,stop)
        contacts(spawn)
      }
      releaseFixture(spawn,near,layout,car,wheel)
      contacts(spawn)
      if(nearest(spawn,layout,car,null,wheel)>0){
        layout.start=spawn
        state.restored=true
        state.wheel=wheel
        state.lights=saved.lights
        net.express.restore?.(saved.express)
      }else{
        for(const b of displaced)b.busy=true
      }
    }
  }
  if(saved&&!state.restored){
    // Never move a live gate or a toll ticket to the fallback garage.
    state.lights=saved.lights
    const {refuel,charge,paid,odometer}=saved.express||{}
    net.express.restore({refuel,charge,paid,odometer})
  }
  contacts(layout.start)
  return layout
}
