import {trafficModel,freightSize} from '../highway/highway-sim.js'
import {angle,clamp,sample,smooth,wrap} from './traffic-path.js'

const dims={cycle:{l:1.78,w:.68,h:1.68},bus:{l:11.0,w:2.53,h:3.29},truck:freightSize}
const names={cycle:'骑行者',bus:'公交车',truck:'货车',car:'社会车辆'}
export function vehicle(id,route,s,type,rand,lane=0){
  const model=dims[type]||trafficModel(id),{l,w,h}=model
  const v={id,type,l,w,h,s,route,lane,travel:0,turnTravel:0,v:0,signal:0,brake:false,
    speedFactor:.82+.165*rand(),cooldown:0,door:0,turn:0,delay:0,hold:-1,
    body:{x:0,z:0,y:0,l,w,h,kind:'traffic',name:names[type],yaw:0,id},
    routeNumber:12,steerCurve:0}
  if(type==='car'){
    const {wb,track,rear,front}=model
    Object.assign(v.body,{wb,track,rear,front,id:model.id,trafficId:id})
  }
  if(type==='cycle'){
    v.electric=id%4!==0;v.delivery=id%4===1
    v.cruise=v.electric?5.1+rand()*1.55:3.34+rand()*1.04
  }
  if(route.freeway){
    v.cruise=type==='truck'?19.4+rand()*4.4:24.7+rand()*7.4
    v.speedFactor=1
  }
  Object.assign(v,sample(v,s))
  updateLeg(v)
  v.v=Math.min(v.cruise??Infinity,v.leg.speed*v.speedFactor)
  syncBody(v)
  return v
}
function updateLeg(v){
  v.leg=v.route.legAt(v.s)
  v.road=v.leg.road
  v.local=v.leg.origin+(v.s-v.leg.start)*v.leg.dir
  v.fx=Math.sin(v.yaw);v.fz=-Math.cos(v.yaw)
}
function syncBody(v){
  const b=v.body
  b.x=v.x;b.y=v.y;b.z=v.z;b.yaw=v.yaw;b.v=v.v
}
// Orient both rectangles on the road. Do not let a pedestrian, truck corner
// or the tail of an 11 m bus move into a stationary player's swept volume.
export function overlaps(a,b,pad=.05){
  const dx=b.x-a.x,dz=b.z-a.z
  const range=(a.l+a.w+b.l+b.w)*.5+pad
  if(Math.abs(dx)>range||Math.abs(dz)>range||Math.abs((a.y||0)-(b.y||0))>Math.max(a.h,b.h)+.1)return false
  const r=Number.isFinite(a.yaw)?a.yaw:0,u=Number.isFinite(b.yaw)?b.yaw:0
  const c=Math.abs(Math.cos(u-r)),s=Math.abs(Math.sin(u-r))
  const ax=Math.cos(r),az=Math.sin(r),bx=Math.cos(u),bz=Math.sin(u)
  return Math.abs(dx*ax+dz*az)*2<a.w+b.w*c+b.l*s+2*pad&&
    Math.abs(dx*az-dz*ax)*2<a.l+b.w*s+b.l*c+2*pad&&
    Math.abs(dx*bx+dz*bz)*2<b.w+a.w*c+a.l*s+2*pad&&
    Math.abs(dx*bz-dz*bx)*2<b.l+a.w*s+a.l*c+2*pad
}
function constrain(v,gap,speed=0,reserve=1.62,delay=.95){
  const clear=Math.max(0,gap-reserve)
  const b=3.36,d=delay*b
  const safe=Math.max(0,Math.sqrt(speed*speed+d*d+2*b*clear)-d)
  if(safe<v.aim)v.aim=safe
  if(speed<.2)v.clear=Math.min(v.clear,clear)
}

function laneCheck(v,o,dist){
  // Evaluate both the existing headway and the predicted end of a pass.
  // A driver's blinker is visible before any tyre crosses the lane line.
  const gap=Math.abs(dist)-(v.l+o.l)*.5
  const speed=o.v??0,closing=dist>0?v.v-speed:speed-v.v
  if(Math.abs(o.lane-v.lane)<.62){
    if(dist>0&&dist<95&&v.cruise>speed+1.12)v.pass=true
  }else if(gap<Math.max(16,(dist>0?v.v:speed)*1.32)+Math.max(0,closing*4.75))v.space=false
  if(o.manoeuvre&&gap<58)v.space=false
}
function follow(v,o){
  if(o===v||Math.abs((v.y||0)-(o.y||0))>Math.max(v.h,o.h)+.1)return
  const dx=o.x-v.x,dz=o.z-v.z
  if(dx*dx+dz*dz>v.range2)return
  if(Math.abs(dx)<14&&Math.abs(dz)<14)v.near.push(o)
  const x=dz*v.fx-dx*v.fz,z=dx*v.fx+dz*v.fz
  const same=v.route===o.route
  if(v.route.freeway&&same){
    laneCheck(v,o,z)
    if(Math.abs(v.lane-o.lane)>.68||z<0)return
    constrain(v,z-(v.l+o.l)*.5,o.v,2.4,1.28)
    return
  }
  if(o.route&&v.leg.dir!==o.leg.dir&&!v.route.cycleRoute&&!o.route.cycleRoute){
    // Opposing lanes have their own swept paths even while both round
    // the same 90 degree corner. Their tangents intersect there.
    if(v.road===o.road||v.route.length===o.route.length)return
  }
  if(z<-.05)return
  const common=o.leg&&v.road===o.road&&v.leg.dir===o.leg.dir
  const c=Math.cos(v.yaw-o.yaw),s=Math.abs(Math.sin(v.yaw-o.yaw))
  const width=(v.w+o.w*Math.abs(c)+o.l*s)*.5
  const half=(v.l+o.l*Math.abs(c)+o.w*s)*.5
  const along=common?(o.local-v.local)*v.leg.dir:z
  const reserve=v.type==='cycle'?.75:v.road.kind==='alley'?.86:1.6
  if((common||same)&&along>0&&c>.62){
    // A merging lane starts checking its shared corridor before it narrows.
    const diff=Math.abs(v.offset-o.offset)
    const merge=common&&v.road.lanes>1&&o.leg.end-o.s<126&&v.type!=='cycle'&&o.type!=='cycle'
    if(diff<.5*(v.w+o.w)+.41||merge){
      constrain(v,along-(v.l+o.l)*.5,o.v,reserve)
      return
    }
  }
  if(Math.abs(x)>width+.19||z<half*.52)return
  // On a bend an oncoming car may be on our tangent even though its path
  // clears ours. Only constrain a conflicting crossing, not the next lane.
  if(o.route&&c<-.58&&v.road===o.road&&v.leg.dir!==o.leg.dir)return
  if(o.route&&v.road!==o.road&&c<.75&&z>half+7)return
  constrain(v,z-half,Math.max(0,(o.v||0)*c),reserve)
  if(v.route.freeway&&c>.75&&z<111&&v.cruise>o.v+1.12)v.pass=true
}
function passing(v,t,dt){
  if(v.type!=='car')return
  if(!v.manoeuvre){
    if(t<v.cooldown||!v.space)return
    if(v.lane===1&&!v.pass||v.lane===0&&v.pass)return
    v.manoeuvre={from:v.lane,elapsed:0}
  }
  const change=v.manoeuvre
  change.elapsed+=dt
  if(change.elapsed<1.2&&!v.space){v.manoeuvre=null;v.cooldown=t+3;return}
  v.signal=change.from?-1:1
  v.lane=change.from+v.signal*smooth((change.elapsed-1.2)/4.1)
  if(change.elapsed>=5.3){
    v.cooldown=t+7
    v.manoeuvre=null
  }
}

function dwell(v,dt){
  const d=wrap(v.stopAt-v.s,v.route.length)
  const coach=v.type==='bus'
  if(v.hold>=0){
    const pause=coach?8.65:6.24
    v.hold+=dt
    v.signal=v.hold>pause-1.33?-1:1
    const open=smooth((v.hold-.34)/.72)*smooth((pause-v.hold-1.38)/.76)
    if(coach)v.door=open
    else v.rearDoor=open
    if(v.hold<pause){
      v.clear=0;v.aim=0
    }else{v.hold=-1;v.leftStop=true}
  }else if(v.leftStop){
    if(d<v.route.length-14&&d>60)v.leftStop=false
    else v.signal=-1
  }else if(d<74){
    if(d<29)v.signal=1
    constrain(v,d,0,0,.21)
    if(d<.025&&v.v<.24){v.hold=0;v.aim=0;v.clear=0}
  }
}
function prepare(v,dt){
  const leg=v.leg,free=v.route.freeway
  v.clear=Infinity;v.space=true;v.pass=false;v.signal=0
  v.aim=Math.min(v.cruise??Infinity,leg.speed*v.speedFactor)
  if(!free){
    const approach=leg.end-v.s,distance=v.s-leg.start
    const corner=v.type==='bus'?3.31:v.type==='cycle'?2.84:4.61
    if(Math.abs(leg.turn)>.32){
      if(approach<54)v.aim=Math.min(v.aim,Math.sqrt(corner*corner+5.4*Math.max(0,approach-13)))
      if(approach<34)v.signal=Math.sign(leg.turn)
    }else if(approach<70){
      v.aim=Math.min(v.aim,Math.sqrt(leg.next.speed**2+5.4*Math.max(0,approach-9)))
    }
    if(Math.abs(leg.prev.turn)>.32&&distance<13){
      v.aim=Math.min(corner,v.aim);v.signal=Math.sign(leg.prev.turn)
    }
    for(const stop of v.route.stops){
      const d=wrap(stop.s-v.s-v.l*.5,v.route.length)
      if(d>95)continue
      const lamp=v.route.cycleRoute&&stop.light.bike?stop.light.bikeLamp:stop.light.lamp
      if(lamp===2||lamp===1&&d<v.v*v.v/7+.25*v.v)continue
      constrain(v,d,0,.77,.38)
    }
    if(v.stopAt!=null)dwell(v,dt)
  }
  v.range2=free?185**2:80**2
  if(!v.near)v.near=[]
  v.near.length=0
}
function hold(v,oldLane,prior,progress){
  v.lane=oldLane
  if(prior){prior.elapsed=progress;v.manoeuvre=prior}
  v.v=0;v.brake=true;syncBody(v)
}
function integrate(v,t,dt){
  const oldLane=v.lane,prior=v.manoeuvre,progress=prior?.elapsed
  if(v.route.freeway)passing(v,t,dt)
  const acc=v.type==='bus'||v.type==='truck'?1.18:v.type==='cycle'?1.04:2.16
  const a=clamp((v.aim-v.v)*2.41,-7.3,acc)
  const speed=Math.min(v.clear/dt,Math.max(0,v.v+dt*a))
  const rolling=speed<.025&&v.aim<.025?0:speed
  const ds=Math.min(v.clear,(v.v+rolling)*.5*dt)
  if(ds<.00001)return hold(v,oldLane,prior,progress)
  const s=wrap(v.s+ds/v.scale,v.route.length)
  const q=sample(v,s)
  const distance=Math.hypot(q.x-v.x,q.z-v.z)
  // Orient the model and its contact hull along the changing lane centre.
  // This includes boarding approaches and the bus-island cycle bypass.
  if(distance>.001){
    const tangent=Math.atan2(q.x-v.x,v.z-q.z)
    q.yaw+=angle(tangent-q.yaw)*.94
  }
  const body=v.body
  body.x=q.x;body.z=q.z;body.y=q.y;body.yaw=q.yaw
  for(const o of v.near){
    const margin=o.external?.24:.07
    if(overlaps(body,o,margin)&&(!overlaps(v,o,margin)||overlaps(body,o,-.001))){
      // Never step through a stopped driver. In a queue the lead body may
      // depart first, even if a car behind has stopped inside the margin.
      return hold(v,oldLane,prior,progress)
    }
  }
  const angleStep=angle(q.yaw-v.yaw)
  v.travel+=distance;v.turnTravel+=angleStep
  v.steerCurve+=clamp(dt*9)*(clamp(angleStep/Math.max(distance,.03),-.27,.27)-v.steerCurve)
  v.brake=a<-.58||rolling<.16
  v.s=s;v.v=rolling
  v.x=q.x;v.y=q.y;v.z=q.z;v.yaw=q.yaw;v.scale=q.scale;v.offset=q.offset
  v.gradeAngle=q.gradeAngle;v.bankAngle=q.bankAngle||0
  updateLeg(v);syncBody(v)
}

function external(v,o){
  if(Math.abs(o.x-v.x)>190||Math.abs(o.z-v.z)>190)return
  follow(v,o)
  if(!v.route.freeway)return
  const dx=o.x-v.x,dz=o.z-v.z
  const z=dx*v.fx+dz*v.fz,x=dz*v.fx-dx*v.fz
  if(Math.abs(z)<55&&Math.abs(x-(1-2*v.lane)*3.75)<2.7)v.space=false
}
// Index candidates in their original order. Each bin holds its own
// neighbourhood so crossing a cell boundary never changes who yields.
// The exact distances, braking and contact tests remain in follow/external.
const bins=new WeakMap(),empty=[]
function nearby(list,span){
  let grid=bins.get(list)
  if(!grid||grid.span!==span){
    const cells=new Map(),pool=[]
    const key=o=>Math.floor(o.x/span)*65536+Math.floor(o.z/span)
    grid={span,cells,pool,key,at:o=>cells.get(key(o))||empty}
    bins.set(list,grid)
  }
  const {cells,pool,key}=grid
  cells.clear()
  for(const o of list){
    const id=key(o)
    if(!Number.isFinite(id))continue
    for(let j=id-65536;j<=id+65536;j+=65536)for(let k=j-1;k<=j+1;k++){
      let row=cells.get(k)
      if(!row){
        row=pool[cells.size]??=[]
        row.length=0
        cells.set(k,row)
      }
      row.push(o)
    }
  }
  return grid
}
// Work by station on the long divided roads. The short routes share city
// junctions, so their broad phase works in world metres instead.
export function flowStep(city,highways,others,t,dt){
  const streets=city.length>32?nearby(city,82):null
  const around=others.length>24?nearby(others,192):null
  for(const v of city){
    prepare(v,dt)
    for(const o of streets?streets.at(v):city)if(Math.abs(v.x-o.x)<82)follow(v,o)
    for(const o of around?around.at(v):others)external(v,o)
  }
  for(const row of highways){
    row.sort((a,b)=>a.s-b.s)
    for(let i=0;i<row.length;i++){
      const v=row[i]
      prepare(v,dt)
      for(const sign of [-1,1]){
        for(let j=1;j<row.length;j++){
          const o=row[(i+sign*j+row.length)%row.length]
          if(wrap((o.s-v.s)*sign,v.route.length)>190)break
          follow(v,o)
        }
      }
      for(const o of around?around.at(v):others)external(v,o)
    }
  }
  for(const v of city)integrate(v,t,dt)
  for(const row of highways)for(const v of row)integrate(v,t,dt)
}
