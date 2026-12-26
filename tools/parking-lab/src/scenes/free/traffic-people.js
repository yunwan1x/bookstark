import {curb,wrap,smooth,clamp,busStation,schoolGate} from './traffic-path.js'
import {overlaps} from './traffic-flow.js'

const looks=['elder','visitor','casual','hiker','resident','mei','mother','kenji']
function guardPoint(){return {x:101.09,y:.12,z:5.69,yaw:0}}
function actor(id,opt={}){
  const options={model:looks[id%looks.length],...opt}
  return {id,options,x:0,z:0,y:0,yaw:0,v:0,walk:0,w:.52,l:.5,h:1.73,
    name:'行人',kind:'pedestrian',wait:0,phase:0,visible:false}
}
function commit(o,p,walk,phase,dt,others){
  if(!p){o.visible=false;return}
  p.w=o.w;p.l=o.l;p.h=o.h
  if(!o.visible&&others.some(b=>overlaps(p,b,.13)))return
  if(o.visible&&walk>.02){
    for(const b of others){
      if(Math.abs(b.x-p.x)>9||Math.abs(b.z-p.z)>9)continue
      if(overlaps(p,b,.20)&&!overlaps(o,b,.20)){
        o.wait+=dt;o.walk=0;o.v=0
        return
      }
    }
  }
  o.v=dt>0&&o.visible?clamp(Math.hypot(p.x-o.x,p.z-o.z)/dt,0,2.4):0
  o.x=p.x;o.y=p.y;o.z=p.z;o.yaw=p.yaw
  o.walk=walk;o.options.phase=phase;o.visible=true
}
function zebra(light,n,id){
  const family=light.key==='school',child=family&&n===1
  const o=actor(id,family?(child?{model:'pupil',bag:true,scale:.89}:{model:n===0?'mother':'visitor'}):{})
  const {road,s,duration,width}=light,span=width+1.25
  const offset=n===0?-.64:n===1?.04:.92
  function update(t,dt,others){
    const turn=light.turn
    const sign=(turn%2===0?1:-1)*(n===2?-1:1)
    const speed=width>=9?1.44:1.33
    // A parent and a pupil wait, start together and keep the same stride
    // speed. Nobody is teleported across the road at the next signal phase.
    if(turn!==o.turn){
      o.turn=turn
      if(!o.visible)o.progress=-1
    }
    if(o.progress===undefined)o.progress=-1
    const run=light.elapsed-(n===2?1.46:.69)
    const target=sign*(clamp(run*speed,0,span*2)-span)
    const old=o.progress
    if(!o.visible)o.progress=target
    else o.progress+=clamp(target-old,-speed*dt,speed*dt)
    const p=road.pose(s+offset,o.progress)
    p.y+=.008+.12*smooth((Math.abs(o.progress)-width+.06)/.45)
    const flip=smooth((light.elapsed-duration+light.walkStart+1.46)/1.0)
    p.yaw+=sign*Math.PI*(.5-flip)
    const walking=clamp((span-Math.abs(o.progress))*3.55)
    commit(o,p,walking,span+sign*o.progress,dt,others)
    if(o.walk===0&&walking>0)o.progress=old
  }
  return {o,update}
}
function pavement(road,s,sign,id,rand,options,range=13,margin=1.52){
  const o=actor(id,options),off=rand()*35
  const v=.92+rand()*.44,pause=1+rand()*4.2,half=range*2/v+pause
  return {o,base:road.pose(s),update(t,dt,others){
    const a=wrap(t+off-o.wait,half*2),dir=a<half?1:-1
    const along=wrap(a,half),d=Math.min(range*2,along*v)
    const finish=along-2*range/v
    const station=s+dir*(d-range)
    const x=(road.edge?.(station,sign)??curb(road))+margin
    const p=road.pose(station,x*sign)
    p.y+=.128
    const turn=smooth((finish+.18)/.62)+smooth((finish-pause+.57)/.52)
    p.yaw+=(dir<0?Math.PI:0)+Math.PI*.5*turn
    const walk=range?smooth(d/.58)*smooth((range*2-d)/.49):0
    o.options.phone=o.options.bag?0:smooth((finish-.33)/.47)*smooth((pause-finish-.41)/.46)
    commit(o,p,walk,d,dt,others)
  }}
}

// Board through the actual right front door. The centre of the model is
// 4.555 m behind that doorway. Keep waiting figures on the raised island.
function passengers(road){
  const queue=[actor(8101,{model:'visitor'}),actor(8102,{model:'resident'})]
  const seated=actor(8103,{model:'elder',seatHeight:.458}),exit=actor(8104,{model:'hiker'})
  let lastBus,departed=-Infinity
  return {queue:[...queue,seated,exit],update(t,dt,bus,others){
    if(bus?.hold>=0)lastBus=bus
    else if(lastBus){departed=t;lastBus=null}
    // The waiting passenger stands when the coach appears and looks at
    // the timetable, staying behind the cycle lane. Use the actual bench.
    const interested=bus&&bus.local<=busStation+4?smooth((62-busStation+bus.local)/28):0
    seated.stand=clamp((seated.stand||0)+clamp(interested-(seated.stand||0),-dt,dt))
    seated.options.sit=1-smooth(seated.stand*1.7)
    const shift=smooth((seated.stand-.51)*2.05)
    const chair=road.pose(busStation+.693,road.edge(busStation,1)+2.06-.87*shift)
    chair.y+=.124;chair.yaw-=Math.PI/2
    commit(seated,chair,4*shift*(1-shift),.87*shift,dt,others)
    // A passenger alights through the rear door, then walks back along
    // the platform. The next boarding cycle can reuse that same actor.
    if(bus?.hold>=1.1||Number.isFinite(departed)){
      const elapsed=bus?.hold>=0?bus.hold-1.1:7.55+t-departed
      const down=clamp(elapsed/1.87),along=clamp((elapsed-1.87)*1.16,0,6.84)
      const p=road.pose(busStation-.865-along,6.50+1.88*down)
      p.y+=.128+.353*smooth((.42-down)/.26)
      p.yaw+=Math.PI*.5*(1+smooth((elapsed-1.45)/.79))
      exit.onBoard=down<.48
      exit.options.phone=smooth((along-6.13)/.71)
      if(elapsed>=0)commit(exit,p,smooth((6.84-along)/.47),along+1.88*down,dt,others)
    }
    for(let i=0;i<queue.length;i++){
      const o=queue[i],at=busStation+4.555
      const wait=bus?.hold>=0?bus.hold:-10
      const move=wait-1.14-i*2.03,from=t-departed-12-i*4.2
      if(move>=1.67||from<0){o.visible=false;continue}
      const crossing=clamp(move/1.59),shift=i*(1-smooth((move+1.18)/.92))
      const approach=Math.max(0,4.4-from)
      const p=road.pose(at-shift-approach,8.54-crossing*1.84)
      p.y+=.128+.353*smooth((crossing-.52)/.38)
      p.yaw-=Math.PI*.5*(1-shift)*smooth((.44-approach)/.44)
      o.wave=wait<0&&i===0&&bus&&busStation-bus.local<27&&busStation>bus.local
      o.options.phone=i===1?smooth(-move-1):0
      o.onBoard=crossing>.50
      const walk=move>0?smooth(move/.25):approach>0?1:4*shift*(1-shift)
      commit(o,p,walk,crossing*1.84-shift-approach,dt,others)
    }
  }}
}

export function citizens(net,lights,rand){
  const plans=[],people=[],road=net.get('school')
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
      const p=guardPoint()
      p.yaw-=.31+.29*Math.sin(.37*t)
      commit(guard,p,0,0,dt,others)
    }},{o:resident,base:{x:97,z:-6},update(t,dt,others){
      resident.options.phone=.45+.45*Math.cos(t*.92)
      commit(resident,{x:96.95,y:.122,z:-6.35,yaw:-.21},0,0,dt,others)
    }})
    walker(ramp,89.4,1,{model:'elder'},3.4,1.76)
  }
  const shops=net.get('shops')
  if(shops)walker(shops,217,1,{model:'resident',delivery:true,meal:.9},5.4,1.19)
  return {people,update(p,t,dt,others,city,driven){
    people.length=0
    for(const task of plans){
      if(task.base&&(Math.abs(task.base.x-p.x)>168||Math.abs(task.base.z-p.z)>168)){
        task.o.visible=false
        continue
      }
      task.update(t,dt,others)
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
