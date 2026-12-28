import {curb,wrap,smooth,clamp,busStation,schoolGate} from './traffic-path.js'
import {actor,paced,moving,look,facing,blocker,commit} from './pedestrian-motion.js'
import {raining} from './weather.js'
import {walkAcross,inspection,busSight} from './street-activity.js'
import {mall,park} from './parking-paving.js'
import {curbHeight} from './street-events.js'
import {island,islandEdge,bench} from './boarding.js'

function guardPoint(){return {x:101.09,y:.12,z:5.69,yaw:0}}

// Check the waiting end of a zebra for an approaching vehicle that cannot
// stop in the next step. A vehicle moving away never blocks a crossing.
function crossingRisk(p,others,rain){
  for(const b of others){
    if(!(Math.abs(b.v)>.9)||Math.abs(b.x-p.x)>26||Math.abs(b.z-p.z)>26)continue
    const dx=p.x-b.x,dz=p.z-b.z,s=Math.sin(b.yaw),c=Math.cos(b.yaw)
    const ahead=(dx*s-dz*c)*Math.sign(b.v)-b.l/2
    if(ahead<-.2||ahead>Math.abs(b.v)*(.78+.41*rain)+.36)continue
    if(Math.abs(dx*c+dz*s)<b.w*.5+.64)return b
  }
}
function zebra(light,n,id){
  const family=light.key==='school',child=family&&n===1,pair=family&&n<2
  const o=actor(id,family?(child?{model:'pupil',bag:true,scale:.89}:{model:n===0?'mother':'visitor'}):{})
  const {road,s,duration,width}=light,span=width+1.25
  const offset=n===0?-.64:n===1?.04:.92
  const speed=width>=9?1.44:1.33,ramp=.38,seconds=span*2/speed+ramp
  let sign,turn,finishing
  function update(t,dt,others,rain){
    if(!o.visible||turn!==light.turn){
      // Reverse only on reaching the far side. A missed green leaves
      // the walker at the original kerb through the entire car phase.
      finishing=o.visible&&Math.abs(o.progress)<width
      if(!o.visible)sign=(light.turn%2===0?1:-1)*(n===2?-1:1)
      else if(!finishing)sign=o.progress<0?1:-1
      turn=light.turn
    }
    const run=light.elapsed-(n===2?1.46:.69)
    const target=sign*span*(finishing?1:2*paced(run,seconds,ramp)-1)
    if(!o.visible)o.progress=target
    const old=o.progress,step=sign*clamp(sign*(target-old),0,speed*dt)
    const next=old+step
    const p=road.pose(s+offset,next)
    p.y+=.008+curbHeight(offset,Math.abs(next)-width)
    const flip=smooth(light.elapsed-duration+light.walkStart+1.46)*smooth((next*sign-width)/(span-width))
    p.yaw+=sign*Math.PI*(.5-flip)
    // Parent and child scan together, but the child also looks up at
    // the accompanying adult. Check both footprints before either moves.
    let watch=.108*Math.sin(1.17*t+id)
    if(run>-2.24&&run<1.64){
      const scan=run-(child?.23:0)
      watch+=.69*smooth((scan+2.24)/.43)-1.21*smooth((scan+1.37)/.53)
        +1.12*smooth((scan+.52)/.5)-.6*smooth((scan-.59)/.6)
    }
    const parent=child?smooth((run-2.6)/.41)*smooth((4.15-run)/.59):0
    o.options.nod=.13*rain-(child?.2*parent:0)
    if(o.visible&&Math.abs(step)>1e-6){
      const q=pair?road.pose(s-.30,next):p
      q.w=pair?1.2:o.w;q.h=o.h;q.l=o.l;q.yaw=p.yaw
      const previous=pair?road.pose(s-.30,old):o
      if(pair){previous.w=q.w;previous.h=q.h;previous.l=q.l;previous.yaw=p.yaw}
      let stop=blocker(previous,q,others)||crossingRisk(q,others,rain)
      if(!stop&&old*sign<=-width&&next*sign>-width-.38){
        // Look one stride into the cycle track while both feet can still
        // stay on the pavement. A bicycle may be stuck right at its edge.
        const edge=road.pose(s+(pair?-.30:offset),next+sign*.63)
        edge.w=q.w;edge.l=q.l;edge.h=q.h;edge.yaw=q.yaw
        stop=blocker(previous,edge,others)||crossingRisk(edge,others,rain)
      }
      // A delayed family should not start from the kerb as the protected
      // crossing phase ends. Once on the asphalt, finish crossing.
      const left=duration-light.walkStart-light.elapsed
      const late=old*sign<-width&&left<(width-old*sign)/speed+.25
      if(stop||late){
        o.v=0;o.walk=0
        look(o,stop?facing(o,stop):watch,dt)
        return
      }
    }
    look(o,watch-.5*sign*parent,dt)
    const walking=o.visible&&dt>0?Math.abs(step)/(dt*speed):moving(run,seconds,ramp)
    commit(o,p,walking,span+sign*next,dt,others,true)
    if(o.visible)o.progress=next
  }
  return {o,update,base:light.frame}
}
function pavement(road,s,sign,id,rand,options,range=13,margin=1.52,path){
  const o=actor(id,options),off=rand()*35
  const v=.92+rand()*.44,pause=1+rand()*4.2,ramp=.46,travel=range*2/v+ramp,half=travel+pause
  let lead=0
  return {o,base:path?path(s):road.pose(s),update(t,dt,others,rain){
    const elapsed=t+off-o.wait+lead,dir=wrap(elapsed,half*2)<half?1:-1
    const along=wrap(elapsed,half),d=range*2*paced(along,travel,ramp)
    const finish=along-travel
    const station=s+dir*(d-range)
    const p=path?path(station):road.pose(station,sign*((road.edge?.(station,sign)??curb(road))+margin))
    if(!path)p.y+=.128
    // Some people stop to check a message, others look into the window
    // or back at traffic. The courier always turns toward the storefront.
    const visit=Math.floor(elapsed/half)+id
    const browse=!!o.options.delivery||visit%3!==0
    const side=(browse?sign:-sign)*dir
    const turn=smooth((finish+.12)/.59)+smooth((finish-pause+.53)/.49)
    p.yaw+=(dir<0?Math.PI:0)+side*Math.PI*.5*turn
    const check=!o.options.bag&&(o.options.delivery||visit%4===1)
    o.options.phone=check?smooth((finish-.28)/.52)*smooth((pause-finish-.34)/.54)*(o.options.delivery?1:1-rain):0
    o.options.nod=.18*rain
    look(o,-.46*side*smooth((finish+.68)/.41)*smooth((.3-finish)/.48)+.095*Math.sin(t*.9+id),dt)
    commit(o,p,moving(along,travel,ramp),d,dt,others)
    // Shorten the time spent outdoors, never the route or a blocked
    // step. Distance-based gait then remains continuous on sky changes.
    if(o.visible&&o.v>0)lead+=dt*rain*(.09+.024*(id%5))*o.walk
  }}
}

// The platform is fixed, but the doorways move with the parked bus. Aim
// just inside the aisle using the two openings in city/bus.js.
function doorway(bus,along){
  const c=Math.cos(bus.yaw),s=Math.sin(bus.yaw)
  const x=bus.x+s*along+c*.2,z=bus.z-c*along+s*.2
  const edge=bus.road.pose(bus.local+along,islandEdge)
  return {x,z,kerb:(edge.x-x)*c+(edge.z-z)*s}
}
function crossDoor(o,p,door,progress,direction){
  p.x+=(door.x-p.x)*progress
  p.z+=(door.z-p.z)*progress
  const distance=Math.hypot(p.x-door.x,p.z-door.z)
  // The yellow sill is at 1.143 m, relative to the coach centre, and
  // the target is .2 m inside the aisle. Leave room for the heel / toe
  // on the support side before the other foot crosses the gap.
  const inner=direction>0?.81:.69,outer=Math.max(1,door.kerb)+(direction>0?.24:.14)
  const transfer=outer-(outer-inner)*(direction>0?.44:.25)
  const lift=.353*smooth((transfer-distance)/(transfer-inner+.18))
  p.y+=lift
  if(distance<transfer+.81&&distance>inner-.54){
    const tread=o.tread??={}
    Object.assign(tread,{distance,lift,inner,outer,transfer,direction,kerb:door.kerb})
    o.options.boarding=tread
  }
  // Exclude the moving passenger from the vehicle collision list while
  // their body is crossing the threshold, including the step outside.
  return distance<1.6
}
function passengers(road){
  const queue=[actor(8101,{model:'visitor'}),actor(8102,{model:'resident'})]
  const seated=actor(8103,{model:'elder',seatHeight:bench.seat,seatOffset:bench.seatOffset,plantFeet:true})
  const exit=actor(8104,{model:'hiker'})
  let lastBus,departed=-Infinity,alighting
  return {queue:[...queue,seated,exit],update(t,dt,bus,others){
    const stopped=bus?.hold>=0
    // Taking over a stopped coach before it opens its doors must not
    // count as leaving with the waiting passengers.
    if(stopped&&bus.hold>=1.1){
      if(lastBus!==bus){
        lastBus=bus
        exit.visible=false
        alighting={start:t-(bus.hold-1.1),door:doorway(bus,island.rear),station:bus.local+island.rear}
      }
    }else if(lastBus){departed=t;lastBus=null}
    // Only the passengers using these doors may cross the driven bus.
    // Keep the other vehicles and the walking driver in their path checks.
    const clearance=stopped?others.filter(o=>o.coach!==bus):others
    // The waiting passenger stands when the coach appears and looks at
    // the timetable, staying behind the cycle lane. Use the actual bench.
    const distance=bus?busStation-bus.local:Infinity
    if(distance<34&&distance>=-4)seated.until=t+2.7
    const interested=t<seated.until?1:0
    const duration=interested?1.41:1.67
    seated.stand=clamp((seated.stand||0)+(interested?dt:-dt)/duration)
    const shift=smooth(seated.stand)
    seated.options.sit=1-shift
    // In the seated pose the ankles are .311 m ahead of the hips.
    // Bring the hips above the feet, without walking into the guide strip.
    const chair=road.pose(busStation+bench.pitch,road.edge(busStation,1)+bench.depth-bench.hips-.311*shift)
    chair.y+=bench.pavement+.004;chair.yaw-=Math.PI/2
    look(seated,bus&&distance<54?facing(chair,bus):.18*Math.sin(.84*t),dt)
    commit(seated,chair,0,0,dt,others)
    // A passenger alights through the rear door, then walks back along
    // the platform. The next boarding cycle can reuse that same actor.
    if(alighting){
      // Once on the platform the passenger keeps walking even if the
      // driver holds the doors open or leaves immediately after boarding.
      const elapsed=t-alighting.start
      const down=paced(elapsed,1.87,.262),leaving=elapsed-2.08
      const along=6.84*paced(leaving,6.22,.36)
      const p=road.pose(alighting.station-along,island.exit)
      p.y+=island.top
      p.yaw+=Math.PI*.5*(1+smooth((elapsed-1.74)/.47))
      exit.options.boarding=null
      exit.onBoard=down<1&&crossDoor(exit,p,alighting.door,1-down,-1)
      exit.options.phone=smooth((leaving-6)/.67)
      look(exit,-.56*smooth((elapsed-1.25)/.44)*smooth((2.15-elapsed)/.42),dt)
      const walk=moving(elapsed,1.87,.262)+moving(leaving,6.22,.36)
      commit(exit,p,walk,along+1.88*down,dt,clearance)
    }
    for(let i=0;i<queue.length;i++){
      const o=queue[i],at=busStation+island.front
      const wait=bus?.hold>=0?bus.hold:-10
      const move=wait-1.14-i*2.03,from=t-departed-12-i*4.2
      if(move>=1.67||from<0){o.visible=false;continue}
      const crossing=paced(move,1.59,.193),step=move+1.48
      const shift=i*(1-paced(step,1.03,.245))
      const approach=4.4*(1-paced(from,4.62,.35))
      // A coach stopping short changes the approach angle. Nobody is
      // pulled along the kerb while standing still as the doors open.
      const gap=stopped?bus.local-busStation:0
      const align=smooth(crossing/.377)
      const p=road.pose(at-shift-approach+gap*align,island.queue)
      p.y+=island.top
      // Finish the forward shuffle before pivoting to face the door.
      const angle=Math.atan(gap*1.28)*(1-align)*smooth((move+.49)/.42)
      p.yaw-=(Math.PI*.5-angle)*(i?smooth((move+.54)/.53):smooth((from-4.48)/.5))
      o.wave=wait<0&&i===0?smooth((30-distance)/5)*smooth((distance-7)/7):0
      o.options.phone=i===1?smooth((from-4.6)/.48)*smooth((-move-1.55)/.66):0
      look(o,bus&&distance<43?facing(p,bus):.18*Math.sin(.73*t+i),dt)
      o.options.boarding=null
      o.onBoard=crossing>0&&crossDoor(o,p,doorway(bus,island.front),crossing,1)
      const walk=Math.max(moving(move,1.59,.193),i*moving(step,1.03,.245),moving(from,4.62,.35))
      commit(o,p,walk,crossing*1.84-shift-approach,dt,crossing>0?clearance:others)
    }
  }}
}

export function citizens(net,lights,rand){
  const plans=[],people=[],roadUsers=[],road=net.get('school')
  let id=7001
  for(const l of lights)if(l.walk){
    for(let i=0;i<(l.key==='school'?3:l.key==='gate'?2:1);i++)plans.push(zebra(l,i,id++))
  }
  const station=road&&passengers(road)
  const walker=(r,s,side,opt,range,margin)=>plans.push(pavement(r,s,side,id++,rand,opt,range,margin))
  for(const r of net.roads){
    if(!['village','school','avenue','shops','river','home','mall','campus','quay','depot','residence','arcade'].includes(r.id))continue
    for(const sign of [-1,1]){
      const rhythm=r.id==='shops'?43:r.id==='home'?158:76
      for(let s=72+rand()*rhythm;s<r.length-52;s+=rhythm*(.74+rand()*.53)){
        if(lights.some(l=>l.road===r&&Math.abs(l.s-s)<30))continue
        if(r.crossings?.some(o=>Math.abs(o.s-s)<32)||r.channel&&Math.abs(s-r.channel)<96)continue
        if(r.id==='school'&&Math.abs(s-busStation)<42)continue
        if(r.bays?.some(([start,end,side])=>sign===side&&s>=start-21&&s<=end+21))continue
        walker(r,s,sign,{},13,1.38+rand()*.51)
      }
    }
  }
  if(road){
    walker(road,schoolGate+23,1,{model:'girl',bag:true,scale:.90},9,1.14)
    walker(road,schoolGate-19,1,{model:'mother'},8,1.47)
  }
  const ramp=net.get('ramp')
  if(ramp){
    walker(ramp,88,-1,{model:'resident'},3.1,1.65)
    const guard=actor(id++,{model:'kenji',sit:1,seatHeight:.52})
    const resident=actor(id++,{model:'mei'})
    plans.push({o:guard,base:guardPoint(),update(t,dt,others){
      const p=guardPoint(),driver=others[0]
      // Follow the vehicle with the head, keeping the seated guard's
      // pelvis and shoes still on the stool and floor.
      p.yaw=-.19
      const arriving=driver&&driver.z>0&&driver.z<4&&Math.abs(driver.x-p.x)<12
      look(guard,arriving?facing(p,driver):.23*Math.sin(.53*t),dt)
      guard.options.nod=arriving?.046:.123+.039*Math.cos(t*.81)
      commit(guard,p,0,0,dt,others)
    }},{o:resident,base:{x:97,z:-6},update(t,dt,others){
      const scan=wrap(t,14.6)
      resident.options.phone=smooth((scan-.43)/.68)*smooth((6.39-scan)/.81)
      look(resident,.49*smooth((scan-6.13)/.61)*smooth((8.99-scan)/.76),dt)
      commit(resident,{x:96.95,y:.122,z:-6.35,yaw:-.21},0,0,dt,others)
    }})
    walker(ramp,89.4,1,{model:'elder'},3.4,1.76)
  }
  const shops=net.get('shops')
  if(shops)walker(shops,217,1,{model:'resident',delivery:true,meal:.9},5.4,1.19)
  for(const r of net.roads){
    if(r.zebra)plans.push(walkAcross(r,id++))
    if(r.works)plans.push(inspection(r,id++))
  }
  if(road)plans.push(busSight(road,id++))
  // Walk along the shop windows behind the planters, well beyond the
  // parked cars. Keep the original street and bus passenger IDs stable.
  const arcade=net.get('mallLot'),canopy=net.get('parkLot')
  function stroll(r,s,range,depth,model,bag=false){
    const gallery=r===arcade
    plans.push(pavement(r,s,Math.sign(depth),id++,rand,{model,bag},range,0,d=>{
      const q=r.pose(d,depth)
      q.y+=gallery?.115:park.top
      return q
    }))
  }
  if(arcade){
    stroll(arcade,239,10,21.7,'casual')
    stroll(arcade,261,10,18.84,'mei',true)
    stroll(arcade,278,6,22.57,'visitor')
    stroll(arcade,305,12,22.52,'resident')
    stroll(arcade,337,16,16.52,'mother')
    stroll(arcade,370,13,21.37,'hiker',true)
    stroll(arcade,404,15,16.96,'kenji')
    // Use the gap between two bollards and turn back on the mat.
    plans.push(pavement(arcade,19.91,1,id++,rand,{model:'elder'},6.72,0,d=>{
      const q=arcade.pose(mall.s+.74,d)
      q.y+=d>26.03?.142:.115
      q.yaw+=Math.PI/2
      return q
    }))
  }
  if(canopy){
    stroll(canopy,park.s,13.8,-22.78,'hiker')
    stroll(canopy,park.s+2,10.3,-25.39,'visitor')
  }
  let rain
  return {people,update(p,t,dt,others,city,driven,weather){
    const falling=+raining(weather)
    rain=rain==null?falling:rain+clamp(falling-rain,-dt*.89,dt*.89)
    people.length=0
    // A cyclist or car already stranded across the zebra cannot yield
    // again. Include nearby traffic before walkers take their own step.
    roadUsers.length=0
    for(const o of others)roadUsers.push(o)
    for(const o of city)if(Math.abs(o.x-p.x)<145&&Math.abs(o.z-p.z)<145)roadUsers.push(o)
    for(const task of plans){
      if(task.base&&(Math.abs(task.base.x-p.x)>168||Math.abs(task.base.z-p.z)>168)){
        task.o.visible=false
        continue
      }
      task.update(t,dt,roadUsers,rain,p)
      const o=task.o
      if(o.visible&&(o.x-p.x)**2+(o.z-p.z)**2<132**2)people.push(o)
    }
    if(station){
      const bus=driven?.road===road&&Math.abs(driven.local-busStation)<18?driven:city.find(v=>v.type==='bus'&&v.road===road&&Math.abs(v.local-busStation)<73)
      station.update(t,dt,bus,others)
      for(const o of station.queue)if(o.visible&&(o.x-p.x)**2+(o.z-p.z)**2<132**2)people.push(o)
    }
  }}
}
