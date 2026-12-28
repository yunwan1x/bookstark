import {lotDeparture} from './traffic-lot.js'
import {buildCrossings,lightTime,circuit,outside,inside,motorway,busStation} from './traffic-path.js'
import {vehicle,flowStep,overlaps} from './traffic-flow.js'
import {citizens} from './traffic-people.js'
import {platformPeople} from './heavy-work.js'
import {encounters} from './encounters.js'

function generator(seed){
  let k=Math.imul((Number(seed)||0)|0,0x45d9f3b)^0x1abd343
  return ()=>{k=(Math.imul(k,1664525)+1013904223)>>>0;return k/4294967296}
}
export const localCircuits=[
  ['campus',['shops','schoolShops','jade'],['school','jade','schoolSide']],
  ['mall',['hutong','mallSouth','curb'],'-shops','school',['avenue','ave','mallNorth']],
  ['quay',['old','oldBank','stop'],'-bridge',['south','hubEast','upperBank']],
  ['embankment',['home','lowerBank','gate'],'village','shops','hutong',['old','bend','oldBank']],
  ['residence',['home','southCourt','gate'],['village','gate','eastCourt']],
  ['outer',['school','freightSouth','freightNorth']],
  ['depot',['outer','depotGate','truckGate']],
  ['arcade',['hutong','eastArch','westArch']]
]
function district(net,lights,rand){
  const city=[],highways=[]
  let id=50
  function add(v){
    // No initial queue inside the swept path at a junction or red signal.
    if(city.some(o=>(o.x-v.x)**2+(o.z-v.z)**2<12**2))return
    if(v.route.stops.some(stop=>Math.abs(stop.s-v.s)<15))return
    if(v.leg.end-v.s<15||v.s-v.leg.start<15)return
    city.push(v)
  }
  for(const reverse of [false,true]){
    for(const ids of [outside,inside]){
      const route=circuit(net,ids,reverse,lights)
      if(!route)continue
      const inner=ids===inside
      if(!inner&&!reverse){
        const school=route.legs.find(a=>a.road.id==='school')
        for(const [serial,s] of [[11,school.local(465)],[13,route.length*.48]]){
          const bus=vehicle(serial,route,s,'bus',rand,1)
          bus.stopAt=school.local(busStation);bus.routeNumber=serial===11?12:37
          add(bus)
        }
        const river=route.legs.find(a=>a.road.id==='river')
        const taxi=vehicle(17,route,river.local(178),'car',rand)
        taxi.taxi=true;taxi.taxiAt=222;taxi.stopAt=river.local(taxi.taxiAt)
        taxi.body.name='滨河出租'
        add(taxi)
      }
      if(inner){
        for(const leg of route.legs){
          if(leg.road.kind!=='alley')continue
          for(let d=34;d<leg.road.length;d+=163+rand()*88){
            const type=rand()<.30?'cycle':'car'
            add(vehicle(++id,route,leg.local(d),type,rand))
          }
        }
      }else{
        for(let s=35+62*rand();s<route.length;s+=88+rand()*87){
          add(vehicle(++id,route,s,'car',rand,rand()>.53?1:0))
        }
      }
    }
    const highway=circuit(net,motorway,reverse,lights)
    if(highway){
      const row=[]
      const n=Math.round(highway.length/130),span=highway.length/n
      for(let j=0;j<n;j++){
        const lane=rand()<.56?1:0
        const type=lane&&rand()<.28?'truck':'car'
        row.push(vehicle(++id,highway,(j+.18+rand()*.64)*span,type,rand,lane))
      }
      highways.push(row)
    }
  }
  // Directional cycle tracks on both sides form a protected return, with
  // U-turns at the two outer crossings. No scooter enters the expressway.
  const rides=circuit(net,['school','avenue','-avenue','-school'],false,lights)
  if(rides)for(let s=38;s<rides.length;s+=93+rand()*93)add(vehicle(++id,rides,s,'cycle',rand))
  for(const ids of localCircuits){
    const route=circuit(net,ids,false,lights)
    if(!route)continue
    for(let d=60;d<route.length;d+=223+rand()*141){
      const type=ids[0]==='arcade'||ids[0]==='campus'&&rand()<.45?'cycle':'car'
      add(vehicle(++id,route,d,type,rand))
    }
  }
  // Opposing drivers on the streets with a crossing or a work site.
  // Keep the existing vehicle colours and pedestrian schedules stable.
  const counterflow=generator(id)
  for(const ids of localCircuits){
    const road=net.get(ids[0])
    if(!road?.zebra&&!road?.works)continue
    const route=circuit(net,ids,true,lights)
    const leg=route?.legs.find(a=>a.road===road)
    if(!leg)continue
    for(let s=117;s<leg.span-36;s+=296+counterflow()*89){
      add(vehicle(++id,route,leg.local(s),'car',counterflow))
    }
  }
  return {city,highways}
}
// Keep the distant district moving at a lower integration rate. Positions
// remain in the same metres and every junction is simulated while away.
// The warm zone is wider than the horizon, so it never alters a visible car.
function districtClock(net,ids,horizon){
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity,carry=0
  for(const id of ids)for(const {x,z} of net.get(id)?.points||[]){
    x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)
  }
  return (p,dt)=>{
    carry+=dt
    if(carry<.17&&(p.x<x0-horizon||p.z<z0-horizon||p.x>x1+horizon||p.z>z1+horizon))return 0
    const elapsed=carry
    carry=0
    return elapsed
  }
}
function player(p,car={},v=0){
  return {...p,w:car.w||1.96,l:car.l||5,h:car.h||1.53,mirrorOverhang:car.mirrorOverhang,yaw:p.yaw||0,v,external:true}
}
export function createTraffic(net,seed=1){
  const rand=generator(seed),lights=buildCrossings(net)
  for(const light of lights)lightTime(light,0)
  const {city,highways}=district(net,lights,rand),crowd=citizens(net,lights,rand)
  const obstacles=[],others=[]
  const events=encounters(net),lot=lotDeparture(net)
  const urban=districtClock(net,[...outside,'outer'],490),express=districtClock(net,motorway,850)
  const empty=[]
  let time=0,started=false,previousWalker
  const people=crowd.people
  function update(p,dt,state={}){
    others.length=0
    const pose=state.vehicle?.pose||p
    const driver=player(pose,state.car,state.vehicle?.v)
    driver.station=state.info
    if(state.bus)driver.coach=state.bus.model
    others.push(driver)
    if(state.parkedBody)others.push({...state.parkedBody,v:0,external:true})
    for(const o of state.heavyParked||[])others.push({...o,external:true})
    if(state.standbyBus)others.push({...state.standbyBus.model,v:0,external:true})
    const walker=state.walker
    if(walker){
      const person=player(walker,{w:.59,l:.59,h:1.79})
      person.kind='pedestrian'
      // The driver can sidestep or walk backwards while looking at the
      // car. Measure travel separately from the orientation of the hull.
      if(previousWalker&&dt>0&&dt<=.25){
        const vx=(walker.x-previousWalker.x)/dt,vz=(walker.z-previousWalker.z)/dt
        const speed=Math.hypot(vx,vz)
        if(speed>.12&&speed<5){
          person.walk=1
          person.vx=vx;person.vz=vz
        }
      }
      others.push(person)
      previousWalker=person
    }else previousWalker=null
    if(!started){
      // Loading a parked car from the last run can place it on a seeded
      // spawn. Only before the very first view, choose the empty slots.
      for(const row of [city,...highways]){
        for(let i=row.length-1;i>=0;i--){
          const v=row[i]
          if(others.some(o=>overlaps(v,o,1.2)))row.splice(i,1)
        }
      }
      started=true
    }
    const count=Math.max(1,Math.ceil(dt/.05))
    const actors=others.length,step=dt/count
    for(let i=0;i<count;i++){
      time+=step
      others.length=actors
      for(const light of lights)lightTime(light,time)
      crowd.update(p,time,step,others,city,state.bus?.heavy?null:state.bus?.model,state.weather)
      platformPeople(state.bus,people)
      for(const o of people)if(!o.onBoard)others.push(o)
      events.update(p,step,city,others)
      lot?.update(p,step,others)
      if(lot?.body)others.push(lot.body)
      for(const o of net.expressTraffic||[])others.push(o)
      if(step>0){
        const local=urban(p,step),fast=express(p,step)
        if(local)flowStep(city,empty,others,time,local,state.weather)
        if(fast)flowStep(empty,highways,others,time,fast,state.weather)
      }
    }
    obstacles.length=0
    function near(o){
      if(Math.abs(o.y-pose.y)>Math.max(2,o.h)&&!walker)return
      if((o.x-pose.x)**2+(o.z-pose.z)**2<38**2||walker&&(o.x-p.x)**2+(o.z-p.z)**2<32**2)obstacles.push(o)
    }
    for(const v of city){
      near(v.body)
      if(v.taxi&&v.rearDoor>.001)near(v.leaf)
    }
    for(const row of highways)for(const v of row)near(v.body)
    for(const o of people)if(!o.onBoard)near(o)
    if(events.leaf)near(events.leaf)
    if(lot?.body)near(lot.body)
    if(events.rider)near(events.rider)
  }
  return {update,obstacles,lights,city,highways,people,events,lot,get time(){return time}}
}
