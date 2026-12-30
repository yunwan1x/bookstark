import {stepTurn} from './player-turn.js'
import {stepRoad} from './service-road.js'
import {terminalStep,terminalPush,terminalAction,useTerminal,rideStep,levels,stops,locate,resetTerminal,arriveAtStop,navigateTerminal} from './terminal.js'
import {a380} from './models.js'
import {upperDoors} from './a380-cabin.js'
import {atStand} from './runway.js'
import {clamp} from './aero.js'
import {ramps,boardingPlaces,boardingSurface,boardingHeight,boardingAction,boardingRoute,bridgeExit} from './boarding.js'
import {apronEnd,apronX,sideOf,stands} from './taxiways.js'

export const firstHall=()=>apronEnd+75
import {doorZ,floorHeight,footX,headX,steps,worldPoint} from './entry-frame.js'
export {doorZ,floorHeight,footX,headX,steps,worldPoint}
export const cockpitDoorZ=wide=>wide?-29.55:-30.23
const cockpitStart=wide=>cockpitDoorZ(wide)-1.08
export const aisle=1.245,clearance=.415,hallFloor=.09
export const insideTreads=15,upperRise=2.65,stairTop=-11.88,stairFoot=-7.34,landing=-6.48
const atStairFoot=(x,z)=>Math.abs(x)<.364&&z>=stairFoot&&z<=landing
export const upperRows=[-27.49,-25.83,-24.17,-21.38,-19.58,-17.78,-15.98,-14.18]
export const upperDoor=-22.93
export const upperCrossing=(x,z)=>Math.abs(x)<1.57&&Math.abs(z-upperDoor)<.205
export const firstRows=[-33.77,-31.59,-29.41]
export const firstSuites=[-30.88,-28.9]
const suiteEdge=wide=>(wide?firstSuites:firstRows).at(-1)+.406+.31
export const businessRows=[-25.11,-23.38,-21.65,-19.92,-18.19,-16.46,-5.33,-3.79]
export const premiumRows=[-2.41,-1.42,-.50,1.99]
export const economyRows=[...Array.from({length:12},(_,i)=>2.925+i*.808),
  ...Array.from({length:13},(_,i)=>14.65+i*.758)]
export const seatColumns=z=>premiumRows.includes(z)?[.235,.694,1.949,2.521]:
  z>21.94?[.235,.694,1.796,2.256]:[.235,.694,1.796,2.256,2.716]
export const stairBay=z=>z>stairTop-.53&&z<landing+.61
export const exits=[-13.94,.82,13.54]
export const cabinRows=[...premiumRows,...economyRows]
export const hallEntrance=a=>({side:a.region.id==='hk'?-1:1,z:-firstHall(a.region)-148})
export const hallPost={offset:1.5,width:.061}

export function canLeave(a){
  return !!a&&(!a.journey||a.system.parking&&!a.journey.auto)&&a.grounded&&a.gear>=.999&&Math.hypot(a.vs,a.vx)<.21&&a.throttle<.015&&
    !a.ground.tug&&!a.ground.rewind&&!a.system.reversePower&&!a.ground.guide&&!a.ground.sequence&&!a.system.start.some(Boolean)&&
    (!a.ended||a.ended==='着陆完成'||a.ended==='中断起飞已停稳')
}
function relative(a,x,z){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  return {x:c*(x-a.x)+s*(z+a.s),z:-s*(x-a.x)+c*(z+a.s)}
}
// Walk and passenger paths use nominal metres. Express the fixed station
// and the telescoping portion of the bridge in the actual L1 door frame.
export function gateAlignment(a){
  const side=sideOf(a.region),x=side*apronX,s=stands[a.ground.stand].s,yaw=side*Math.PI/2
  const origin=relative(a,x,-s),angle=Math.atan2(Math.sin(a.yaw-yaw),Math.cos(a.yaw-yaw))
  const c=Math.cos(angle),d=Math.sin(angle)
  const fixed=(u,v)=>({x:origin.x+u*c+v*d,z:origin.z-u*d+v*c,angle})
  function bridge(u,v){
    if(v<=-54)return fixed(u,v)
    if(v>=-30.2)return {x:u,z:v,angle:0}
    const start=fixed(u,-54),dx=u-start.x,dz=-30.2-start.z
    const t=(v+54)/23.8
    // Turn the walker through the two collars instead of snapping the
    // camera from the gate bearing to the slope at a single frame.
    const bearing=Math.atan2(dx,dz)
    const turn=angle+(bearing-angle)*Math.min(1,v+54)
    return {x:start.x+t*dx,z:start.z+t*dz,angle:turn*Math.min(1,-30.2-v)}
  }
  return {x,s,yaw,fixed,bridge}
}
export function walkerPosition(a,w,dock){
  const {x,z,zone}=w
  if(!w.jetway||['cabin','upper','internal','stairs'].includes(zone))return {x,z,angle:0}
  dock??=gateAlignment(a)
  return zone==='bridge'?dock.bridge(x,z):dock.fixed(x,z)
}
function newWalker(){
  return {time:0,phase:0,blend:0,running:false,first:false,distance:4.35,travel:0}
}
export function walkState(a,place='apron'){
  const w=newWalker()
  placeAt(a,w,place)
  return w
}
export function cabinWalkState(a){
  const w={...newWalker(),onboard:true,first:true,jetway:false}
  placeAt(a,w,'flightdeck')
  w.z=cockpitStart(w.wide)
  if(w.wide)w.pitch=-.201
  return w
}

// The only coordinates shared with an airborne walker are aircraft-local.
// Never resolve a terminal, parking stand or exit for an onboard shortcut.
function cabinPlaces(wide){
  return {
    cabin:[-aisle,-27.14,Math.PI,-.075],first:[-1.21,-28.65,0,-.179],
    upper:wide?[-aisle,-27.1,Math.PI,-.147]:[0,-28.64,Math.PI,-.147],
    flightdeck:[0,wide?-28.93:-29.45,Math.PI,-.136],
    internal:[0,stairFoot,0,.26],landing:[0,landing,0,.24],
    door:[-1.16,doorZ,-Math.PI/2,-.29]
  }
}
export function placeAt(a,w,place){
  const wide=a.model==='a380',inside=cabinPlaces(wide)
  if(w.onboard){
    if(!Object.hasOwn(inside,place))return false
    positionWalker(w,place,inside[place],wide)
    return true
  }
  const hall=hallEntrance(a)
  const entry=relative(a,hall.side*334,hall.z)
  const connected=!!a.full&&atStand(a)
  resetTerminal(w)
  if(connected&&place!=='gate'&&Object.hasOwn(stops,place)){
    w.wide=a.model==='a380';w.long=!!a.journey
    w.arriving=!!a.ground.afterLanding
    w.boardTime=w.arriving?72:place==='curb'?0:w.boardTime??0
    resetFootsteps(w)
    locate(w,place)
    return
  }
  if(!connected&&Object.hasOwn(stops,place))place='stairs'
  const boarding=Object.hasOwn(boardingPlaces,place)
  if(boarding&&!connected)place='stairs'
  if(!connected||['stairs','hall','captain','service','windsock'].includes(place))w.jetway=false
  else if(boarding)w.jetway=true
  w.jetway=!!w.jetway
  if(!w.jetway||w.boardTime===undefined)w.boardTime=0
  if(w.jetway&&a.ground.afterLanding)w.boardTime=Math.max(w.boardTime,72)
  w.arriving=!!a.ground.afterLanding
  w.toExit=place==='gate'&&w.arriving
  const road=relative(a,hall.side*542,-243)
  const sock=relative(a,-hall.side*68,-331)
  const positions={
    ...boardingPlaces,
    windsock:[sock.x,sock.z,-hall.side*1.07-a.yaw,.235],
    service:[road.x,road.z,hall.side*.81-a.yaw,-.11],
    captain:[-23.66,-41.7,2.206,.061],
    apron:[-22.5,-40,2.2,.085],stairs:[footX-1.04,doorZ,Math.PI/2,.21],
    ...inside,hall:[entry.x,entry.z,hall.side*Math.PI/2-a.yaw,-.032]
  }
  w.leaving=a.journey?.phase==='off'
  w.long=!!a.journey
  positionWalker(w,place,positions[place],wide)
}
function resetFootsteps(w){
  w.phase=0
  w.footTime=undefined
  w.previousSteps=[]
}
function positionWalker(w,place,[x,z,yaw,pitch],wide){
  const high=place==='upper'||place==='flightdeck'
  resetFootsteps(w)
  Object.assign(w,{wide,x,z,yaw,pitch,facing:yaw,zone:high?'upper':['landing','first','door'].includes(place)?'cabin':['stairs','captain','service','windsock'].includes(place)?'apron':place,
    height:high?floorHeight+upperRise:['cabin','door','landing','internal','first'].includes(place)?floorHeight:place==='hall'?hallFloor:0,blend:0,running:false,auto:null})
  if(w.jetway&&Object.hasOwn(boardingPlaces,place))w.height=boardingHeight(place,z)
  if(place==='captain')Object.assign(w,{first:false,facing:yaw+Math.PI+.14,distance:1.78})
  else w.distance=4.35
}

const upperLanding=-13.27,frontLobby=-27.16
export function upperOpen(x,z){
  const u=Math.abs(x)
  if(z< -29.09||z>19.26)return false
  if(Math.abs(u-aisle)<.129)return true
  if(u<1.37&&(z<=frontLobby+.19||Math.abs(z-upperLanding)<.34))return true
  if(u<=.31&&z>=upperLanding&&z<=stairTop)return true
  return u<1.99&&upperDoors.some(d=>Math.abs(z-d)<.332)
}

function cabinFree(x,z,wide){
  if(wide&&(z< -32.26||z>19.99))return false
  if(z< -34.96||z>23.96||x>2.68)return false
  if(z<suiteEdge(wide))return Math.abs(Math.abs(x)-1.21)<.19||z< -31&&Math.abs(x)<1.26
  if(x< -2.68)return Math.abs(z-doorZ)<clearance
  if(z< -26.14)return true
  if(Math.abs(x)>2.782-.101/2-.31&&exits.some(exit=>Math.abs(z-exit)<.817))return false
  if(Math.abs(x)>1.347&&exits.some(exit=>Math.abs(z-exit+.931)<.268))return false
  if(Math.abs(x)<1.4&&Math.abs(z-landing)<.45)return true
  if(Math.abs(Math.abs(x)-aisle)<.155)return true
  if(Math.abs(x)<1.1&&stairBay(z))return atStairFoot(x,z)
  if(z< -2.95&&Math.abs(x)>1.38&&stairBay(z))return false
  return businessRows.every(row=>Math.abs(z-row)>.885)&&cabinRows.every(row=>Math.abs(z-row)>.586)
}

export function undercarriage(wide,x,z){
  const near=(cx,cz,dx,dz)=>Math.abs(Math.abs(x)-cx)<dx&&Math.abs(z-cz)<dz
  if(wide){
    for(const [cx,cz] of a380.trucks){
      if(cx<0)continue // near mirrors left and right
      const half=cx?a380.mainHalfTrack+a380.mainHalfWidth:a380.noseHalfTrack+a380.noseHalfWidth
      const end=cx?a380.mainRadius+(cx>4?a380.wingAxles:a380.bodyAxles).at(-1):a380.noseRadius
      if(near(cx,cz,half+.31,end+.31))return true
    }
    if(near(a380.engineArms[0],2.64,2.35,4.2)||near(a380.engineArms[1],-6.45,2.35,4.2))return true
  }else if(near(0,-27,1.19,1.39)||near(5.5,1.12,1.41,2.07)||near(1.92,4.19,1.4,2.21)||
     near(11.4,-5.1,2.24,3.82)||near(21.8,2.78,2.24,3.82))return true
  return false
}

// The camera can query a point without triggering a deck transition.
export function onboardOpen(w,x,z){
  if(w.zone==='cabin'){
    // Leave shoulder clearance at the closed L1 door and its handle.
    if(x< -2.68||x< -2.55&&Math.abs(z-doorZ)<.91)return false
    return cabinFree(x,z,w.wide)
  }
  const stairs=Math.abs(x)<=.31&&z>=stairTop&&z<=stairFoot
  if(w.zone==='internal')return stairs
  if(w.zone!=='upper')return false
  if(z<(w.wide?-29.09:-29.84))return Math.abs(x)<=.26&&z>=cockpitDoorZ(w.wide)-1.33
  if(stairs)return true
  return w.wide?upperOpen(x,z):z<=stairTop&&(Math.abs(x)<=.31||upperCrossing(x,z))
}

function surface(w,a,x,z,barriers){
  if(w.onboard&&w.zone==='upper'&&z<=stairTop)return onboardOpen(w,x,z)?'upper':null
  // The stairwell overlaps the lower aisles in plan. Change level only at a landing.
  if(w.wide&&w.zone==='upper'){
    if(w.z<=stairTop&&z>stairTop&&Math.abs(x)<=.31)return 'internal'
    return upperOpen(x,z)?'upper':null
  }
  if(w.zone==='upper'&&upperCrossing(x,z))return 'upper'
  if(w.zone==='upper'||w.zone==='internal'){
    if(Math.abs(x)>.31||z< -29.84)return null
    return z<=stairTop?'upper':z<stairFoot?'internal':'cabin'
  }
  if(w.zone==='cabin'&&w.z>=stairFoot&&z<stairFoot&&Math.abs(x)<.31)return 'internal'
  if(w.onboard)return onboardOpen(w,x,z)?'cabin':null
  const ground=w.jetway&&(w.zone==='apron'||w.zone==='hall')?gateAlignment(a).fixed(x,z):null
  if(w.jetway){
    const result=terminalStep(w,x,z)
    if(result!==undefined)return result
    if(w.zone==='apron'&&z< -91.6&&z> -203.35&&Math.abs(x+12)<54.36)return null
    // The wheeled lift follows the elbow. The rotunda and stairs stay fixed.
    if(ground&&w.zone==='apron'&&z> -39){
      if(Math.abs(ground.x+12)<2.11&&Math.abs(ground.z+30.9)<1.13)return null
    }else{
      const level=boardingSurface(w,x,z)
      if(level!==undefined)return level
    }
  }
  // Resolve the doorway and the handrails on both sides of the staircase.
  if(w.zone==='cabin'||w.zone==='stairs'){
    if(x>=-3.06)return cabinFree(x,z,w.wide)?'cabin':null
    if(x>footX)return Math.abs(z-doorZ)<clearance?'stairs':null
  }else if(!w.jetway&&x>footX&&x< -3.06){
    if(w.x<=footX&&Math.abs(z-doorZ)<clearance)return 'stairs'
    // Keep the walker's shoulder clear of the rail and the wider stabilizer feet.
    const chassis=Math.abs(x+7.66)<3.68+.31
    if(Math.abs(z-doorZ)<(chassis?.993:.902)+.31)return null
  }
  const p=ground?worldPoint(a,ground.x,ground.z):worldPoint(a,x,z)
  const {side,z:entrance}=hallEntrance(a)
  const u=p.x*side-331,v=p.z-entrance
  if(p.z> -3||p.z< -a.region.length+3||u< -503||u>574)return null
  if(u>-.77&&u<27&&Math.abs(v)<22){
    if(u<.51&&Math.abs(v)>hallPost.offset-hallPost.width/2-.31)return null
    if(u>25.9||Math.abs(v)>21.28)return null
    if(u>21.12&&u<23.86&&Math.abs(v)<14.42)return null
    if(Math.abs(v)>4.6&&Math.abs(v)<17.3&&[6,10,14].some(d=>Math.abs(u-d)<.95))return null
    return u>.08?'hall':'apron'
  }
  for(const [cx,cz,hx,hz] of barriers)if(Math.abs(p.x-cx)<hx+.31&&Math.abs(p.z-cz)<hz+.31)return null
  if(undercarriage(w.wide,ground?.x??x,ground?.z??z))return null
  return 'apron'
}

function move(w,a,x,z,barriers){
  const zone=surface(w,a,x,z,barriers)
  if(!zone)return false
  if(w.jetway){
    if(w.zone==='bridge'&&zone==='gate'){
      w.toExit=true
      w.arriving=!!a.ground.afterLanding
      if(a.journey?.phase==='off'&&a.landing)a.journey.phase='done'
      w.leaving=false
    }
    if(w.zone==='gate'&&zone!=='gate')w.toExit=false
  }
  w.zone=zone
  w.x=x;w.z=z
  w.height=zone==='terminal'?(w.ramp?w.height:levels[w.level]):Object.hasOwn(boardingPlaces,zone)?boardingHeight(zone,z):zone==='upper'?floorHeight+upperRise:zone==='internal'?
    floorHeight+upperRise*(stairFoot-z)/(stairFoot-stairTop):zone==='cabin'?floorHeight:zone==='hall'?hallFloor:zone==='stairs'?floorHeight*clamp((x-footX)/(headX-footX),0,1):0
  return true
}
const atFlightDeck=w=>w.zone==='upper'&&(w.wide?w.z< -28.6&&Math.abs(w.x)<.4:w.z< -29)
export function walkAction(w){
  if(w.auto)return '停止步行'
  if(w.onboard)return atFlightDeck(w)?'返回驾驶位':'走到驾驶舱'
  if(w.zone==='terminal')return terminalAction(w)
  if(w.arriving&&w.zone==='gate'&&w.toExit)return '前往入境大厅'
  if(w.jetway){
    const action=boardingAction(w)
    if(action)return action
  }
  if(w.leaving&&['upper','internal','cabin','stairs'].includes(w.zone))return '继续下机'
  if(w.zone==='stairs')return Math.sin(w.facing)>0?'登机':'下机'
  if(w.zone==='upper')return atFlightDeck(w)?'进入驾驶舱':'走到驾驶舱'
  if(w.zone==='internal')return Math.cos(w.facing)>=0?'上楼':'下楼'
  if(w.zone==='cabin'&&(w.wide||w.long||Math.abs(w.z-landing)<1.2))return '沿内梯上楼'
  if(w.zone==='cabin')return w.z< -26?'进入驾驶舱':'回到前舱'
  if(Math.hypot(w.x-footX,w.z-doorZ)<2.2)return '沿客梯登机'
  return '回到客梯'
}
function interiorPath(w,up){
  const side=w.x>0?aisle:-aisle
  const points=[]
  const main=w.zone==='cabin',high=w.zone==='upper',shaft=w.zone==='internal'
  const center=atStairFoot(w.x,w.z)
  const inThroat=high&&w.wide&&Math.abs(w.x)<=.31&&w.z>=upperLanding&&w.z<=stairTop
  const inLobby=w.onboard&&up&&high&&w.wide&&w.z<=frontLobby+.19
  if(high&&!w.wide&&Math.abs(w.x)>.31)points.push([0,w.z])
  if(w.wide&&high&&!inThroat&&!inLobby){
    // Leave the narrow cockpit passage before moving across to a side aisle.
    if(w.onboard&&w.z< -29.09)points.push([0,frontLobby],[side,frontLobby])
    else points.push([side,w.z])
  }
  if(up){
    if(main){
      if(!center)points.push([side,w.z],[side,landing],[0,landing])
      points.push([0,stairFoot])
    }
    if(!high)points.push([0,stairTop])
    if(inLobby)points.push([0,w.z])
    else if(w.wide){
      if(!high||inThroat)points.push([0,upperLanding],[side,upperLanding])
      points.push([side,frontLobby],[0,frontLobby])
    }
    points.push([0,w.onboard?cockpitStart(w.wide):w.wide?-28.93:-29.44])
  }else{
    if(high&&w.wide&&!inThroat)points.push([side,upperLanding],[0,upperLanding])
    if(high)points.push([0,stairTop])
    if(high||shaft)points.push([0,stairFoot])
    if(high||shaft||center)points.push([0,landing],[-aisle,landing])
    // From the nose, cross to an aisle before the centre seats narrow the path.
    if(main&&!center&&(w.z> -26.14||w.z<suiteEdge(w.wide)))points.push([side,w.z],[side,doorZ])
    else if(high||shaft||center)points.push([-aisle,doorZ])
    else if(main)points.push([w.onboard?side:w.x,doorZ])
    if(!w.onboard){
      if(w.jetway)points.push(...bridgeExit())
      else points.push([footX-.92,doorZ])
    }
  }
  const goal=up?'驾驶舱':w.onboard?'主舱':w.jetway?'候机厅':'机坪'
  return {points,up,goal}
}

export function interiorRoute(w,up){
  w.auto=interiorPath(w,up)
}

const boardingGoals={'经廊桥登机':'主舱','进入候机厅':'候机厅','返回候机厅':'候机厅','前往出口梯':'出口梯','走下出口梯':'机坪'}

// Project the actual waypoint list onto the walkable slopes. Each rise
// replaces only the horizontal portion inside its own ramp.
function slopeExtra(from,to,lo,hi,rise){
  const overlap=Math.min(Math.max(from,to),hi)-Math.max(Math.min(from,to),lo)
  return overlap>0?overlap*(Math.hypot(1,rise/(hi-lo))-1):0
}

export function routeDistance(w,route=w.auto){
  if(!route||route.terminal)return null
  let {x,z}=w
  if(!route.points){
    if(!Number.isFinite(route.target))return null
    const start=route.approach?footX-.28:x
    return Math.abs(start-x)+Math.abs(z-doorZ)+Math.abs(route.target-start)
      +slopeExtra(start,route.target,footX,headX,floorHeight)
  }
  let distance=0
  for(const [u,v] of route.points){
    distance+=Math.hypot(u-x,v-z)
    if(Math.abs(x)<.4&&Math.abs(u)<.4)distance+=slopeExtra(z,v,stairTop,stairFoot,upperRise)
    if(w.jetway){
      for(const {axis,width,lo,hi,rise} of ramps){
        if(Math.abs(x-axis)<=width&&Math.abs(u-axis)<=width)distance+=slopeExtra(z,v,lo,hi,rise)
      }
    }else if(!w.onboard&&Math.abs(z-doorZ)<clearance&&Math.abs(v-doorZ)<clearance){
      distance+=slopeExtra(x,u,footX,headX,floorHeight)
    }
    x=u;z=v
  }
  return distance
}

export function walkGuidance(w,action=walkAction(w)){
  if(w.zone==='terminal')return ''
  if(w.auto?.terminal)return '前往'+stops[w.auto.terminal][4]
  let route=w.auto
  if(!route&&['沿内梯上楼','走到驾驶舱','上楼','继续下机','经廊桥下机'].includes(action)){
    route=interiorPath(w,!['继续下机','经廊桥下机'].includes(action))
  }
  if(route){
    const remaining=routeDistance(w,route)
    if(remaining===null)return ''
    const goal=route.goal||(route.up?'主舱':'机坪')
    return goal+' '+(remaining<1?'即将到达':Math.round(remaining)+' m')
  }
  if(w.zone==='upper')return w.onboard?'驾驶位':'驾驶舱入口'
  if(w.zone==='stairs'||action==='沿客梯登机'){
    const up=action!=='下机'
    const distance=routeDistance(w,{target:up?-aisle:footX-.9,approach:w.zone==='apron'&&w.x>footX})
    return (up?'主舱 ':'机坪 ')+Math.round(distance)+' m'
  }
  if(w.zone==='internal')return '主舱 '+Math.round(Math.hypot(stairFoot-w.z,w.height-floorHeight)+landing-stairFoot)+' m'
  if(w.zone==='cabin')return '前舱 '+Math.round(Math.hypot(w.x+aisle,w.z-doorZ))+' m'
  return '客梯 '+Math.round(Math.hypot(w.x-footX,w.z-doorZ))+' m'
}

export function interact(w,a){
  const action=walkAction(w)
  if(w.auto){w.auto=null;return}
  if(w.onboard){
    if(atFlightDeck(w))return true
    interiorRoute(w,true)
    return
  }
  if(w.zone==='terminal'){useTerminal(w,a);return}
  if(action==='前往入境大厅'){navigateTerminal(w,'immigration');return}
  if(action==='继续下机'||action==='经廊桥下机'){interiorRoute(w,false);return}
  if(w.jetway){
    const points=boardingRoute(w,action)
    if(points){
      if(points.length)w.auto={points,goal:boardingGoals[action],up:action==='经廊桥登机'||action==='进入候机厅'}
      return
    }
  }
  if(action==='进入驾驶舱')return true
  if(action==='下楼'){w.auto={points:[[0,stairFoot],[0,landing]],goal:'主舱',up:false};return}
  if(['走到驾驶舱','上楼','沿内梯上楼'].includes(action)){interiorRoute(w,true);return}
  if(action==='回到客梯'){placeAt(a,w,'stairs');return}
  if(action==='回到前舱'){placeAt(a,w,'cabin');return}
  const up=action!=='下机'
  w.auto={target:up?-aisle:footX-.9,up}
  w.yaw=up?Math.PI/2:-Math.PI/2
  w.pitch=up?.19:-.31
  if(w.zone==='apron'&&w.x>footX)w.auto.approach=true
}
const crossed=(a,b)=>b>a?Math.floor(b)>Math.floor(a):Math.ceil(b)<Math.ceil(a)
export function walkStep(w,a,axes,dt,barriers=[]){
  // Break long frames into physical strides so a sprint cannot tunnel
  // through a post or jump from the apron onto the raised landing.
  if((w.jetway||w.onboard)&&dt>1/30){
    const n=Math.ceil(dt*30)
    for(let i=0;i<n;i++)walkStep(w,a,axes,dt/n,barriers)
    return
  }
  if(w.turn){
    stepRoad(barriers,a,dt)
    const previous=w.turn.seconds
    stepTurn(a,w.turn,dt)
    w.showerElapsed=(w.showerElapsed??0)+(w.turn.seconds-previous)
    return
  }
  if(w.jetway&&w.zone!=='terminal')w.boardTime=(w.boardTime??0)+dt
  w.time+=dt
  if(!w.onboard)stepRoad(barriers,a,dt,w.zone==='apron'?worldPoint(a,w.x,w.z):undefined)
  if(w.ride){rideStep(w);return}
  const {ahead=0,across=0,look=0,run=false}=axes
  w.yaw+=look*dt*1.64
  if(ahead||across||look)w.auto=null
  const speed=w.ramp?.96:w.zone==='entrance'?.97:['stairs','internal'].includes(w.zone)?.75:w.zone==='bridge'?run?2.39:1.56:['cabin','upper'].includes(w.zone)?1.33:run?4.28:1.62
  const length=Math.max(1,Math.hypot(ahead,across))
  const d=speed*dt/length
  let dx=(Math.sin(w.yaw)*ahead+Math.cos(w.yaw)*across)*d
  let dz=(-Math.cos(w.yaw)*ahead+Math.sin(w.yaw)*across)*d
  if(w.auto?.points){
    const [u,v]=w.auto.points[0],l=Math.hypot(u-w.x,v-w.z)
    const f=1-Math.exp(-dt*7)
    if(l>.001){
      const angle=Math.atan2(u-w.x,w.z-v)-w.yaw
      w.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*f
      const tilt=w.ramp?(w.auto.up?.16:-.31):w.auto.terminal?-.038:w.zone==='entrance'?(w.auto.up?.26:-.39):w.zone==='internal'?(w.auto.up?.32:-.48):w.zone==='stairs'?-.31:-.12
      w.pitch+=(tilt-w.pitch)*f
      const k=Math.min(d/l,1)
      dx=(u-w.x)*k;dz=(v-w.z)*k
    }else{
      w.auto.points.shift()
      if(!w.auto.points.length){
        if(w.auto.terminal)arriveAtStop(w,w.auto.terminal)
        w.auto=null
        if(w.jetway&&w.zone==='cabin'&&w.x===-aisle){w.yaw=w.facing=Math.PI;w.pitch=-.08}
      }
    }
  }else if(w.auto?.approach){
    dz=0
    dx=-d
    if(w.x<=footX-.28)w.auto.approach=false
  }else if(w.auto){
    dz=clamp(doorZ-w.z,-d,d)
    dx=Math.abs(w.z-doorZ)>.01?0:clamp(w.auto.target-w.x,-d,d)
    if(Math.abs(w.auto.target-w.x)<.01){
      const up=w.auto.up
      w.auto=null
      if(up){w.yaw=w.facing=Math.PI;w.pitch=-.08}
    }
  }
  const carried=!w.auto&&w.zone==='terminal'?terminalPush(w):[0,0]
  dx+=carried[0]*dt;dz+=carried[1]*dt
  const x=w.x,z=w.z,oldZone=w.zone
  if(!(w.jetway&&dx&&dz&&move(w,a,x+dx,z+dz,barriers))){
    if(dx)move(w,a,x+dx,z,barriers)
    if(dz)move(w,a,w.x,z+dz,barriers)
  }
  const distance=Math.hypot(w.x-x,w.z-z)
  if((w.jetway||w.onboard)&&w.auto&&distance===0&&(dx||dz))w.auto=null
  if(!w.jetway&&w.zone==='apron'&&a.journey?.phase==='off'&&w.x<=footX){
    // An aborted departure can also return to the stand without a landing.
    if(a.landing)a.journey.phase='done'
    w.leaving=false
  }
  w.running=!!(run&&distance>0&&speed>3)
  const still=(carried[0]||carried[1])&&!ahead&&!across
  w.blend+=((distance>0&&!still?1:0)-w.blend)*(1-Math.exp(-dt*16))
  if(distance>.000001&&!still){
    const delta=Math.atan2(w.x-x,z-w.z)-w.facing
    w.facing+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*14))
    w.travel+=distance
    const previous=w.phase
    w.phase+=distance*Math.PI*2/(w.zone==='entrance'?.6:w.zone==='stairs'?.64:w.running?2.31:1.43)
    // At a level stride the raised foot returns when the cosine crosses
    // zero. On either staircase the shoe rig instead tracks tread centres.
    const zone=oldZone==='stairs'||oldZone==='internal'?oldZone:w.zone
    const hit=zone==='stairs'?
      crossed((x-footX)/(headX-footX)*steps,(w.x-footX)/(headX-footX)*steps):
      zone==='internal'?
        crossed((stairFoot-z)/(stairFoot-stairTop)*insideTreads,(stairFoot-w.z)/(stairFoot-stairTop)*insideTreads):
        crossed(previous/Math.PI+.5,w.phase/Math.PI+.5)
    if(hit&&w.time-(w.footTime??-1)>.13){
      // A single UI interval can span 90 ms plus a 250 ms simulation
      // frame. At >130 ms per contact keep two preceding impacts.
      if(w.footTime!==undefined){
        const previous=w.previousSteps??=[]
        if(previous.length===2)previous.shift()
        previous.push({footZone:w.footZone,footRun:w.footRun,footTime:w.footTime})
      }
      w.footTime=w.time
      w.footZone=zone
      w.footRun=w.running
    }
  }
}
