import {roadAttitude} from './highway-route.js'
import {blend} from './highway-junction.js'
import {railFaces} from './highway-contact.js'
import {channels,tollTraffic,tollEdge,islands,limitLine,medianEnd} from './toll-layout.js'
import {stopNear,stopStart,stopEnd,parkingPlace,spurPath,divided,outerEdge,stopObstacles} from './highway-stops.js'
import {serviceFleet} from './service-plan.js'

const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
const stopSpeed=(distance,acc=1.49)=>Math.sqrt(2*acc*Math.max(0,distance))
// A low-speed interlock at a closed barrier supplements the ordinary
// highway contact solver. Check the swept step in station/lateral space.
// The booth islands and parking rows use the same footprint as the meshes.
function blocked(e,heading,objects,site){
  const a=e.yaw-heading
  // Separating axes of both footprints matter in angled lorry bays and
  // narrow gaps between parked cars. Reject distant objects first.
  function clear(angle,w,l,other,c,s,dx,dz){
    const co=Math.cos(angle),si=Math.sin(angle)
    return Math.abs(dx*co-dz*si)*2>=w+other.w*c+other.l*s||
      Math.abs(dx*si+dz*co)*2>=l+other.l*c+other.w*s
  }
  return objects.some(b=>{
    const x=e.offset-b.x,z=e.s-site.s-b.d
    if(Math.abs(z)+Math.abs(x)>e.l+e.w+b.l+b.w)return false
    const u=b.angle||0,c=Math.abs(Math.cos(a-u)),s=Math.abs(Math.sin(a-u))
    return !clear(u,b.w,b.l,e,c,s,x,z)&&!clear(a,e.w,e.l,b,c,s,x,z)
  })
}
export function visits(sim,entry,model,truck){
  const {ego:e,network}=sim
  let obstacles=[],steer,hold=false,previous
  const state={place:null,selected:null,ticket:false,departing:false,warning:'',
    gates:channels.map(()=>0),lane:0,atBarrier:false,paid:false,read:false,finished:false,channel:-1,
    door:0,parked:[],plaza:null,update,step,available,request,depart,pay,steerTo,limit,after,remember,rails,canWalk,
    get active(){return !!state.place&&state.place===state.selected&&!!steer},
    // The scenery loads before the turnout. Use the same physical entrance
    // for selection, speed control and traffic, including the divider.
    get inSpur(){
      if(!state.place||e.offset<=6.97)return false
      const d=state.distance
      return d>stopStart&&d<stopEnd&&(e.offset>railFaces.shoulder||!divided(state.place,d))
    },
    get waiting(){return hold},
    get stop(){
      const p=state.place
      return p?.toll?p.s+limitLine-e.l/2:p?.s
    },
    get distance(){return state.place?e.s-state.place.s:Infinity}}
  function reset(site){
    state.place=site
    state.door=0;state.visitor=state.walker=null
    state.departing=state.paid=state.read=state.finished=false
    state.paidLane=-1
    state.warning='';state.channel=-1;state.atBarrier=false
    state.plaza=site?.toll?tollTraffic(model,truck):null
    state.gates.fill(0)
    hold=steer=false
    obstacles=site?stopObstacles(site):[]
    state.parked=site?.kind==='service'?serviceFleet(site.s,model,truck):[]
    for(const v of state.parked)obstacles.push({x:v.offset,d:v.s-site.s,w:v.w,l:v.l,angle:v.angle})
  }
  function update(){
    state.time=sim.time
    state.plaza?.update(network,state.place.s,e.s,sim.time)
    for(const obj of state.parked){
      const p=network.pose(obj.s,obj.offset,e.s)
      Object.assign(obj,p)
      obj.yaw+=obj.angle
      roadAttitude(obj,p)
    }
  }
  function canWalk(){return parkingPlace(state.place,e,network.heading(e.s))}
  function available(site){
    return site&&e.signal!==-1&&e.s<site.s-370-159*Math.max(0,1-e.lane)
  }
  function request(site,ticket=true){
    if(!available(site))return false
    state.selected=site;state.ticket=site.toll&&ticket;state.lane=+state.ticket
    return true
  }
  function depart(){
    if(!state.inSpur||state.place.toll)return false
    state.departing=true
    hold=false
    return true
  }
  function pay(){
    if(!state.place?.toll||state.channel<1||state.paid||e.v>.036||
      state.distance< -10||state.distance>1)return false
    state.paid=true;state.lane=state.paidLane=state.channel
    return true
  }
  function gates(dt,d){
    const index=channels.findIndex(x=>Math.abs(e.offset-x)<1.86)
    state.channel=index
    // Antenna reads only the ETC channel. The other channel needs an
    // explicit button press at rest. Keep the arm up until the rear clears.
    if(index===0&&d>=-15&&d<1&&e.v<=20/3.6)state.read=true
    if(index>=0&&d>5+e.l/2&&(index?state.paidLane===index:state.read))state.finished=true
    for(let i=0;i<channels.length;i++){
      const open=(i===0?state.read:i===state.paidLane)&&d<7+e.l/2
      state.gates[i]=clamp(state.gates[i]+dt*(open?1.14:-.74),0,1)
    }
  }
  function path(s){
    const d=s-state.place.s
    return spurPath(state.place,d,state.ticket,state.lane)
  }
  function align(){
    const d=state.distance
    const from=e.s,err=e.offset-path(from)
    const k=turn(network.heading(from+.1)-network.heading(from-.1))*5
    const rate=clamp((1-k*e.offset)*Math.tan(turn(e.pathYaw-network.heading(from))),-.58,.58)-
      (path(from+.05)-path(from-.05))*10
    const span=clamp(Math.sqrt(Math.abs(err))*24+Math.abs(rate)*60+13,12,d< -150?90:59)
    steer={from,span,err,rate}
  }
  function steerTo(s){
    const {from,span,err,rate}=steer
    const u=clamp((s-from)/span,0,1)
    return path(s)+err*(1-blend(u))+rate*span*u*(1-u)**3*(1+3*u)
  }
  function rails(o){
    if(o!==e||!state.place)return
    const d=o.s-state.place.s,outer=outerEdge(state.place,d)
    if(divided(state.place,d)){
      if(o.offset>railFaces.shoulder)return [9.13,outer]
      return [railFaces.median,railFaces.shoulder]
    }
    return [railFaces.median,outer]
  }
  function step(dt){
    const site=stopNear(e.s,410)
    if(site!==state.place)reset(site)
    if(state.selected&&e.s>state.selected.s+372)state.selected=null
    if(!site)return
    const d=state.distance
    if(site.toll)gates(dt,d)
    if(d>=368){
      if(state.selected===site){state.selected=null;if(steer)e.signal=0}
      steer=false
      return
    }
    if(sim.mode!=='auto')steer=false
    // A manual driver can use the same turnout, independently of the
    // navigator. Taking the wheel never teleports the car back to a lane.
    const inSpur=state.inSpur
    if(inSpur&&state.selected!==site){
      state.selected=site;state.ticket=site.toll&&e.offset>islands[5];state.lane=+state.ticket
    }
    if(site.toll&&sim.mode!=='auto'&&state.channel>=0&&Math.abs(d)<86){
      state.lane=state.channel
      state.ticket=state.channel>0
    }
    if(site!==state.selected)return
    if(!inSpur&&divided(site,d)){
      // The driver stayed on the motorway. Don't steer through the rail
      // when handing control back to the pilot.
      if(steer)e.signal=0
      state.selected=null;hold=steer=false
      return
    }
    if(!steer&&sim.mode==='auto'&&!e.roadMotion){
      // A late but clear right-lane change can finish a little past the
      // first taper. Leave the full 90 m alignment before the -144 m wall.
      const entering=d>=-368&&d<=-244&&e.offset>3.18&&e.lane===1
      if(entering||inSpur)align()
      else if(d> -244&&e.offset<5.62){
        state.selected=null
        state.warning='未能安全并入入口，已继续直行'
        return
      }
    }
    if(d>6&&(!site.toll||state.finished))state.departing=true
    // Only the through traffic may be allowed to continue under a deck.
    if(steer)e.signal=d< -105?1:d>55?-1:0
  }
  function limit(dt){
    const p=state.place,d=state.distance
    if(!p||!state.inSpur&&!state.active||sim.mode==='manual')return
    let speed=sim.target/3.6
    const etc=p.toll&&!state.ticket
    const base=etc?3.85:p.toll?4.22:p.refuge?10:5.25
    speed=Math.min(speed,Math.sqrt(base**2+3.2*Math.max(0,Math.abs(d)-49)))
    if(d< -100)speed=Math.min(speed,Math.sqrt(14**2+2.5*Math.max(0,-163-d)))
    if(!p.refuge)speed=Math.min(speed,Math.sqrt(15.15**2+3*Math.max(0,Math.abs(d)-231)))
    // 5 km/h past the yellow manual-lane sign, until the gate is clear.
    if(p.toll&&state.ticket&&!state.finished)speed=Math.min(speed,
      Math.sqrt((5/3.6)**2+2.66*Math.max(0,-22-d)))
    if(d>116&&state.active){
      // When moving out of the acceleration lane match the right-hand
      // stream early. Let cars that are already alongside pass first.
      for(const o of sim.traffic){
        const gap=o.s-e.s-(e.l+o.l)/2
        if(o.lane!==1||o.s<e.s||gap>145)continue
        speed=Math.min(speed,Math.max(6,o.v+clamp((gap-63)/6.4,-7.5,7.5)))
      }
      if(d>=264)return
    }
    const gate=state.gates[state.lane]
    const stop=p.toll?!state.finished&&d<1&&(state.ticket?gate<.91:gate<.91&&d> -7):!state.departing
    // Derive the stop line from this site even on the first assisted
    // steering step, before any automatic approach has been planned.
    const dist=state.stop-e.s
    if(stop){
      speed=Math.min(speed,stopSpeed(dist))
      if(p.toll&&dist<0) speed=0
    }
    if(hold&&!stop)hold=false
    // Brake onto the exact stop line. Unlike the cruising controller this
    // includes a true holding state independent of the road gradient.
    if(stop&&(hold||e.v===0&&dist<1||dist<=.045&&e.v<.78)){
      hold=true;e.v=0;e.a=0;e.brake=true
      return
    }
    const desired=clamp((speed-e.v)*2.8,-3.65,2.1)
    e.a+=clamp(desired-e.a,-dt*4.8,dt*3.7)
    if(stop&&dist<10&&e.v>.2)e.a=Math.min(e.a,-.5*e.v**2/Math.max(.05,dist))
    e.a=Math.max(-e.v/dt,e.a)
    e.brake=e.a<-.3
  }
  function remember(){
    previous=state.place&&e.offset>6?{s:e.s,offset:e.offset,yaw:e.yaw,pathYaw:e.pathYaw,travel:e.travel}:null
  }
  function after(){
    const p=state.place
    if(!p||!previous)return
    const d=state.distance
    let warning=''
    const stop=2.25-e.l/2
    const atGate=p.toll&&e.offset>10&&(d>stop||state.atBarrier)&&previous.s-p.s<=stop&&
      (state.channel===-1||state.gates[state.channel]<.91)
    if(atGate)warning='请等栏杆完全抬起'
    if(p.toll&&e.offset>9&&Math.abs(d)<medianEnd){
      const span=(e.w+e.l*Math.abs(Math.sin(e.yaw-network.heading(e.s))))/2
      if(e.offset-span<tollEdge(d,islands[4])+.36||e.offset+span>tollEdge(d,islands[7])-.36)
        warning='请走小客车通道'
    }
    if(e.offset>9&&Math.abs(d)<215&&blocked(e,network.heading(e.s),obstacles,p))
      warning='前方有障碍，请重新驶入'
    if(warning){
      Object.assign(e,previous,{v:0,a:0,brake:true,roadMotion:null})
      state.warning=warning
      state.atBarrier=atGate
    }else if(e.v>.1||state.atBarrier&&state.gates[state.channel]>=.91){
      state.warning='';state.atBarrier=false
    }
  }
  if(entry){
    reset(entry.place)
    state.selected=entry.place
    state.ticket=entry.ticket;state.lane=+entry.ticket
  }
  return state
}
