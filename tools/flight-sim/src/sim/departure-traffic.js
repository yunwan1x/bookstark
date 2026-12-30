// Local teaching model. Distances in metres, angles in radians. Track the
// main gear through the B1 connector, then transform back to the nose.
import {transferStatus,shuttle,stair} from './stand-transfer.js'
import {serviceStatus} from './baggage-service.js'
import {airColumn,clamp,jet} from './aero.js'
import {surfaceWind} from './wind.js'
import {countLinks,linkAt,sideOf} from './taxiways.js'

const radius=34,arc=radius*Math.PI/2,straight=116-2*radius
const arm=23
export function lineupPose(side,station,distance){
  return connectorPose(side,station,distance,121+arm-station-radius)
}
function connectorPose(side,station,distance,approach){
  const u=distance-approach
  const end=approach+2*arc+straight
  let x=116,s=station+radius-u,turn=0
  if(u>=0&&u<arc){
    turn=u/radius
    x-=radius*(1-Math.cos(turn))
    s=station+radius*(1-Math.sin(turn))
  }else if(u>=arc&&u<arc+straight){
    turn=Math.PI/2
    x-=radius+u-arc
    s=station
  }else if(u>=arc+straight){
    turn=Math.min(Math.PI,Math.PI/2+(u-arc-straight)/radius)
    x=radius*(1+Math.cos(turn))
    s=station+radius*(1-Math.sin(turn))+Math.max(0,distance-end)
  }
  return {x:side*(x-arm*Math.sin(turn)),s:s-arm*Math.cos(turn),turn:side*turn,end}
}

// Mirror the entry path about the midpoint of the connector. The main
// wheels begin on the centreline, heading towards increasing station.
function exitPose(side,route){
  const p=connectorPose(side,route.station,route.distance,route.approach)
  return {x:side*116-p.x,s:2*route.station-p.s,turn:side*Math.PI+p.turn,end:p.end}
}

// Keep a pending reject cancellable even if the camera switches to BW73.
export function drillTarget(a){
  return a.taxiTraffic?.find(t=>t.drill)??trackedJet(a)
}
export function canDrill(t){
  return !!t&&(['taxi','hold','yield','entry','lined'].includes(t.phase)||
    t.phase==='roll'&&t.speed<32)
}

export function recovery(field,a,t,dt,walker,clear){
  // Keep the reservation until the *whole* aircraft has completed both
  // turns. A fresh obstruction resets the inspection timer.
  if(t.phase==='stopped'){
    t.wait=clear&&a.grounded?t.wait+dt:0
    if(t.wait<8)return
    for(let i=1;i<countLinks(a.region);i++){
      const station=linkAt(a.region,i,field.side)
      const approach=station-radius-(t.s-arm)
      if(approach<20)continue
      t.exit={station,approach,distance:0,id:'B'+(i+1)}
      t.phase='vacating'
      break
    }
    if(!t.exit)return
  }
  const route=t.exit
  const pedestrian=walker&&Math.abs(walker.x)<155&&-walker.z>t.s-70&&-walker.z<route.station+50
  t.blocked=!clear||!!pedestrian
  if(t.blocked)a.taxiConflict=t.id
  const bend=Math.max(0,route.approach-route.distance)
  const target=t.blocked?0:Math.min(a.wet?6:8,Math.sqrt((a.wet?4:5)**2+1.5*bend))
  t.speed+=clamp(target-t.speed,-1.6*dt,.6*dt)
  route.distance+=t.speed*dt
  const pose=exitPose(field.side,route)
  Object.assign(t,pose)
  if(route.distance<pose.end)return
  // Queue priority changes only after the physical merge. Keep the
  // render slots fixed so the liveries and collision bodies don't swap.
  field.owner=null
  field.release=field.clock+5
  if(t.inbound)t.clear=true
  else field.rejoin=t
  t.turn=0
  t.phase=t.inbound?'inboundTaxi':'taxi'
  t.wait=0
  t.exit=null
}

// Only dispatch from a quiet, parked session. Keep both training approaches
// and automated taxi routes reserved for the player.
function available(a,walker){
  return a.grounded&&a.system?.parking&&Math.abs(a.x)>230&&Math.hypot(a.vs,a.vx)<.2&&
    !a.ground?.guide&&!a.ground?.tug&&!a.journey?.auto&&!a.touch&&
    !(walker&&Math.abs(walker.x)<150&&walker.z<0)
}
export function clearAhead(a,walker){
  if(walker&&Math.abs(walker.x)<155&&walker.z<0&&(-walker.z<240||Math.abs(walker.x)<75&&-walker.z<a.region.length+90))return false
  if(!a.grounded)return a.h>600||Math.abs(a.x)>500||a.vs<=0&&a.s< -4000
  return Math.abs(a.x)>155||a.s< -100||a.s>a.region.length+90
}
export function departureStep(field,a,t,dt,walker){
  if(t.phase==='departed')return true
  if(field.arriving&&t.phase==='hold')t.wait=0
  if(!field.owner&&!field.arriving&&t.phase==='hold'&&field.clock>=field.release){
    t.wait=available(a,walker)?(t.wait||0)+dt:0
    if(t.wait>=5){
      field.owner=t
      t.path=0
      t.phase='entry'
      t.wait=0
    }
  }
  if(field.owner!==t&&!t.clear)return false
  if(t.clear&&t.s>22000){t.phase='departed';return true}
  const clear=clearAhead(a,walker)
  if(!clear&&t.h<30)a.taxiConflict=t.id
  t.blocked=!clear
  if(t.phase==='stopped'||t.phase==='vacating'){
    recovery(field,a,t,dt,walker,clear)
    return true
  }
  if(t.phase==='entry'){
    const side=field.side,station=linkAt(a.region,0,side)
    const {end}=lineupPose(side,station,t.path)
    const desired=clear?Math.min(a.wet?4:5.3,Math.sqrt(1.6*(end-t.path))):0
    t.speed+=clamp(desired-t.speed,-1.6*dt,.65*dt)
    t.path=Math.min(end,t.path+t.speed*dt)
    Object.assign(t,lineupPose(side,station,t.path))
    if(t.path>=end){
      t.speed=0
      t.phase='lined'
    }
    return true
  }
  if(t.phase==='lined'){
    t.wait=clear&&a.grounded?t.wait+dt:0
    if(t.wait>=4)t.phase='roll'
    return true
  }
  // A low-speed incursion cancels the roll. Once committed, keep the
  // runway reserved until the departing aircraft is airborne and clear.
  if(t.phase==='roll'&&t.speed<55&&(!clear||t.drill&&t.speed>=32)){
    t.phase='reject'
    t.drill=false
    t.wait=0
  }
  if(t.phase==='reject'){
    t.spool+=(.13-t.spool)*(-Math.expm1(-dt/1.6))
    t.speed=Math.max(0,t.speed-(a.wet?2.2:3)*dt)
    t.s+=t.speed*dt
    if(!t.speed){t.phase='stopped';t.spool=.13}
    return true
  }
  const {density}=airColumn(a,a.region.elevation+t.h)
  const {head}=surfaceWind(a)
  const tas=Math.max(0,t.speed+head),ias=tas*Math.sqrt(density/1.225)
  // Generic twin, not the player's four-engine flight model. Estimate
  // thrust lapse, induced drag, wheel loading and climb on a 2-D path.
  const mass=87000,qS=.5*density*tas*tas*168
  const gamma=Math.atan2(t.vh,Math.max(1,t.speed))
  const target=ias<69?0:clamp(.17+(80-ias)*.002,.12,.19)
  t.pitch+=clamp(target-t.pitch,-.035*dt,.052*dt)
  const cl=clamp(.93+5*(t.pitch-gamma),0,2)
  const lift=qS*cl,drag=qS*(.041+.048*cl*cl)
  // Engine response from taxi idle to takeoff, then climb power.
  t.spool=(t.spool??.13)+((t.h>300?.85:1)-(t.spool??.13))*(-Math.expm1(-dt/2.1))
  const thrust=254000*t.spool*(density/1.225)**.78*(1-.00085*tas)
  const friction=t.h?0:.019*Math.max(0,mass*jet.g-lift)
  t.speed+=dt*(thrust*Math.cos(t.pitch)-drag-lift*Math.sin(gamma)-friction)/mass
  t.vh=Math.max(0,t.vh+dt*((lift*Math.cos(gamma)+thrust*Math.sin(t.pitch)-drag*Math.sin(gamma))/mass-jet.g))
  t.h+=t.vh*dt
  t.s+=t.speed*dt
  if(t.h>.2)t.phase='climb'
  if(t.h>12)t.gear=Math.max(0,t.gear-dt/7)
  if(t.s>a.region.length+350&&t.h>100&&!t.clear){
    t.clear=true
    field.owner=null
    field.release=field.clock+30
  }
  return true
}

export const trafficPhase={
  final:'五边进近',cleared:'获准着陆',flare:'拉平',rollout:'着陆滑跑',pullup:'复飞',
  inboundTaxi:'滑入',docking:'进位',shutdown:'关车',chocking:'放置轮挡',unloading:'地勤接近',parked:'地勤就位',
  taxi:'滑行',yield:'避让中',hold:'等待许可',entry:'获准进入跑道',lined:'对正等待',
  roll:'起飞滑跑',climb:'已离地',reject:'中断起飞',stopped:'跑道占用',vacating:'脱离跑道',departed:'已离场'
}
export function taxiingArrival(a){
  return a.taxiTraffic?.find(t=>t.inbound&&(t.bay||t.phase==='inboundTaxi'))
}
export function bayStatus(t){
  if(!t.bay)return '等待机位'
  const state=t.transfer?transferStatus(t.transfer):t.phase==='parked'?serviceStatus(t.service):trafficPhase[t.phase]
  return (t.blocked?'等待避让':state)+' '+t.bay.id
}
export function trackedJet(a){
  const arrival=taxiingArrival(a)
  if(arrival?.watch)return arrival
  return a.taxiTraffic?.find(t=>!t.clear)??arrival
}

// A travelling camera, independent of the walker's ground position.
// Open out on narrow screens so the tips stay within the frame.
export function trafficCamera(a,aspect){
  const t=trackedJet(a)
  if(!t)return null
  if(t.transfer?.camera){
    const rear=t.transfer.camera===2,side=-sideOf(a.region)
    const narrow=clamp((1/aspect-1)/1.16,0,1)
    if(t.transfer.camera===3){
      const zoom=1+1.45*narrow
      const dx=side*9*zoom,ds=4*zoom,dy=.48*zoom
      const range=Math.hypot(dx,ds,dy)
      return {x:side*stair.x+dx,s:t.s-6.4-t.transfer.offset-ds,y:2.06+dy,
        range,dip:Math.asin(dy/range),yaw:Math.atan2(-dx,ds),mix:0}
    }
    const aim=side*(t.transfer.bus+(rear?-2:3.3)*narrow)
    const dx=side*(rear?-10:10),ds=9,dy=.68
    const range=Math.hypot(dx,ds,dy)
    return {x:aim+dx,s:t.s-shuttle.z+ds,y:2.1,range,dip:Math.asin(dy/range),yaw:Math.atan2(-dx,-ds),mix:0}
  }
  let x=t.x+arm*Math.sin(t.turn),s=t.s+arm*Math.cos(t.turn)
  const k=clamp(1.12/aspect,1,2.6)
  const climb=clamp(t.speed/70,0,1)
  const dock=t.bay?clamp(t.distance/65,0,1):0
  let dx=-k*(58-34*dock)*sideOf(a.region),ds=k*(30-47*climb+26*dock),dy=k*(33-22*climb-11*dock)
  let targetHeight=t.h+5
  if(t.service){
    const u=clamp(t.service.crew/7,0,1),blend=u*u*(3-2*u)
    const zoom=1+Math.max(0,1/aspect-1)*.49
    x+=blend*(t.x+7*sideOf(a.region)-x)
    s+=blend*4.1
    targetHeight-=blend*2.8
    dx+=blend*(-zoom*5*sideOf(a.region)-dx)
    ds+=blend*(zoom*16.5-ds)
    dy+=blend*(zoom*4-dy)
    if(t.transfer){
      // Orbit around the nose, outside the fuselage and above the stairs.
      const p=t.transfer,v=p.view*p.view*(3-2*p.view)
      const angle=.2942+v*1.83
      // Keep the bus entrance and sill in the same portrait frame.
      const portrait=clamp((1/aspect-1)/1.16,0,1)
      const radius=zoom*(17.24+v*(7+21*portrait))
      x-=1.3*v*sideOf(a.region)
      const exit=clamp((p.bus-187)/33,0,1)
      const pan=exit*exit*(3-2*exit)
      x-=pan*27*sideOf(a.region)
      const walk=clamp((p.time-22)/30,0,1)
      s-=v*(15+walk*4+portrait*4*(1-pan)*(1-walk)+pan*8)
      dx=-sideOf(a.region)*radius*Math.sin(angle)
      ds=radius*Math.cos(angle)
      dy+=zoom*(3*v+3*Math.sin(v*Math.PI))
    }
  }
  const range=Math.hypot(dx,ds,dy)
  return {x:x+dx,s:s+ds,y:targetHeight+dy,range,dip:Math.asin(dy/range),yaw:Math.atan2(-dx,-ds),mix:0}
}

// The runway remains reserved after liftoff until the departure clears
// the far end. Do not announce unrelated parallel traffic as an incursion.
export function runwayOccupant(a){
  return a.taxiTraffic?.find(t=>!t.clear&&
    ['cleared','flare','rollout','entry','lined','roll','climb','reject','stopped','vacating'].includes(t.phase))
}
export function blockedApproach(a){
  if(a.grounded||!a.taxiTraffic||a.h>360||a.vh>=0||a.vs<30)return
  const distance=a.region.threshold-a.s
  if(distance< -400||distance>5500)return
  const lateral=a.x+Math.max(0,distance)*a.vx/a.vs
  if(Math.abs(lateral)>95||Math.abs(a.x)>450)return
  return runwayOccupant(a)
}
