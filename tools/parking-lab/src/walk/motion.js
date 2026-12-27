import {clamp,rise} from '../scenes/city/route.js'
import {distance,localPoint} from './space.js'
import {doorAngles} from './door.js'
import {routeBack} from './route.js'

const mix=(a,b,t)=>a+(b-a)*t
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const bearing=(p,q)=>Math.atan2(q.x-p.x,p.z-q.z)
const chase=(a,b,f,dt)=>mix(a,b,1-Math.exp(-f*dt))

// 0 is seated, 1 is clear of the car. Play the same contact geometry in
// reverse on return so a hand stays on the moving door in both directions.
export function dismount(anchor,car,out,u){
  const {frame,side,angle,spread}=out
  if(car.heavy){
    const coach=car.heavy==='coach'
    // Move across the aisle first. Descend the three treads in rhythm
    // with the shoes, facing the grab rail on the high truck cab.
    const across=rise(.13,.49,u),down=rise(.38,.81,u),settle=rise(.72,.97,u)
    const x=mix(mix(-.61,side*1.11,across),side*(car.w*.5+spread),down)
    const z=frame.z+.57+(coach?0:.35*down)
    const p=localPoint(anchor,x,z)
    const floor=coach?1.027:1.155
    const level=(rise(.36,.51,u)+rise(.51,.66,u)+rise(.66,.81,u))/3
    const y=mix((anchor.y||0)+floor-z*Math.tan(anchor.gradeAngle||0),out.door.y,level)
    const yaw=side*(coach?1.56:-1.56)*rise(.105,.361,u)*(1-settle)
    const swing=side*angle*rise(0,.19,u)*(1-rise(.81,1,u))
    return {...p,y,yaw:anchor.yaw+yaw,swing,seat:.49,sit:1-rise(.105,.31,u),side,
      travel:across*(coach?1.78:.54)+down*1.53,motion:rise(.2,.36,u)*(1-rise(.74,.9,u)),
      front:coach?1:-1,duck:.24*rise(.18,.34,u)*(1-rise(.61,.82,u)),look:0,
      reach:{d:side,x:.36*side,y:1.14,z:.4,weight:rise(.24,.38,u)*(1-rise(.68,.82,u))}}
  }
  const swing=side*angle*rise(.015,.306,u)*(1-rise(.568,.888,u))
  const turn=rise(.115,.387,u),cross=rise(.218,.578,u)
  // Turn along the body as soon as the first foot lands in a narrow
  // space. This keeps the leading shoulder behind the glass.
  const tight=clamp((doorAngles[0]-angle)/(doorAngles[0]-doorAngles.at(-1)))
  const pinch=rise(.365,1,tight),stand=rise(.395,.562+.072*tight,u)
  const back=mix(rise(.545,.78,u),rise(.456,.662,u),tight)
  const face=mix(rise(.561,.807,u),rise(.46,.685,u),tight)
  const yaw=side*1.649*(turn-face)
  const edge=car.w*.5,seatX=car.w*.213
  const leaveSeat=rise(.214,.488-.032*pinch,u)
  const clearSill=mix(rise(.385,.637,u),rise(.401,.668,u),tight)
  const x=side*(mix(seatX,edge,leaveSeat)+spread*clearSill)
  const z=frame.end-.236-.078*turn+.599*back
  const p=localPoint(anchor,x,z)
  const push=rise(.015,.084,u)*(1-rise(.168,.29,u))
  const pull=rise(.287,.405,u)*(1-rise(.779,.886,u))
  // The glass slopes inwards above the belt. Approach its inside face
  // first, slide to the trailing edge, then let the hand wrap around it
  // as the driver comes clear of the door. Work in hinge coordinates.
  const edgeGrip=rise(.586,.709,u),outside=rise(.714,.784,u)
  const hinge=frame.end-frame.z-(push?.384:.122-.207*edgeGrip)
  const inside=frame.glassInset+.037*tight*(1-edgeGrip)
  const inset=-side*(push?.177:inside-(.107+.04*tight)*outside)
  const dx=frame.x+inset*Math.cos(swing)+hinge*Math.sin(swing)-x
  const dz=frame.z-inset*Math.sin(swing)+hinge*Math.cos(swing)-z
  const reach=push||pull?{d:push?-side:side,x:-dx*Math.cos(yaw)-dz*Math.sin(yaw),y:frame.belt+(push?-.106:.125),
    z:dx*Math.sin(yaw)-dz*Math.cos(yaw)-.017,weight:push+pull}:null
  const sit=1-stand
  const grade=anchor.gradeAngle||0
  const y=(anchor.y||0)-z*Math.tan(grade)+x*Math.tan(anchor.bankAngle||0)/Math.cos(grade)
  const stance={u,x,z,yaw,side,seatX,edge,spread,end:frame.end,sill:frame.sill,tight}
  return {...p,y:mix(y,out.door.y,cross),swing,yaw:anchor.yaw+yaw,reach,stance,
    seat:frame.seatY+.104*rise(.254,.35,u)-.075*pinch*rise(.217,.356,u),sit,side,
    lean:side*.638*tight*rise(.354,.558,u)*(1-rise(.56,.665,u)),
    duck:.135*sit+(.588-.443*pinch)*Math.sin(Math.PI*rise(.145,.64,u)),look:side*(.55*pull-.325*(1-turn))}
}

export function walkMotion(space,out,car){
  const {anchor}=space,{side,door}=out
  const person={...door,yaw:anchor.yaw}
  const q={space,out,person,mode:'follow',azimuth:anchor.yaw-side*.67,pitch:-.184,
    zoom:4.18,time:0,still:0,travel:0,motion:0,auto:false,fly:null,phase:'out',progress:0,trail:null}
  let vx=0,vz=0,stuck=0,waiting=0,arrival,gait=0,front=1,lateral=0
  const egress=anchor.yaw-side*.67
  let departure=true
  function stop(){
    q.trail=q.arrive=q.destination=null;q.auto=false;vx=vz=stuck=waiting=0
  }
  function mode(next){
    if(q.phase!=='walk')return
    stop()
    const prev=q.mode
    if((q.rest||departure)&&(next==='eyes'||next==='free'))q.azimuth=q.rest?.yaw??person.yaw
    departure=false
    q.mode=next;q.still=0
    if(next==='free'){
      q.fly={x:person.x,y:person.y+1.63,z:person.z}
      q.pitch=-.091
    }else if(next==='orbit'){
      q.pitch=-.204;q.zoom=car.heavy?9.25:5.85
    }else{
      if(prev==='orbit'||prev==='free')q.azimuth=person.yaw
      q.pitch=next==='eyes'?-.076:-.184
      q.zoom=4.18
    }
  }
  function turn(dx,dy){
    if(q.phase!=='walk')return
    departure=false
    q.still=0
    q.azimuth=wrap(q.azimuth+dx)
    q.pitch=clamp(q.pitch+dy,-1.38,q.mode==='follow'?.396:1.29)
  }
  function zoom(delta){
    if(q.phase!=='walk')return
    if(q.mode==='eyes'||q.mode==='free')return
    q.still=0
    q.zoom=clamp(q.zoom*Math.exp(delta),q.mode==='orbit'?3.7:1.35,9.6)
  }
  function auto(){
    if(q.mode==='orbit'||q.trail||q.phase!=='walk')return
    q.auto=!q.auto
  }
  function guide(route,arrive){
    if(!route?.length||q.phase!=='walk')return false
    mode('follow')
    q.trail=route.slice()
    q.arrive=arrive
    return true
  }
  function board(){
    stop()
    // The gap may have filled with traffic since the player left.
    const clear=space.exit(side)
    if(!clear||clear.angle<out.angle){q.phase='return';q.progress=0;return}
    const turn=wrap(anchor.yaw-person.yaw),pan=wrap(egress-q.azimuth)
    arrival={...person,turn,pan,azimuth:q.azimuth,pitch:q.pitch,zoom:q.zoom,motion:q.motion,
      duration:.14+.145*Math.max(Math.abs(turn),Math.abs(pan))}
    q.phase='align';q.progress=0;q.mode='follow'
  }
  function align(dt){
    q.progress=clamp(q.progress+dt/arrival.duration)
    const f=rise(0,1,q.progress)
    for(const k of ['x','y','z'])person[k]=mix(arrival[k],door[k],f)
    person.yaw=arrival.yaw+arrival.turn*f
    q.azimuth=arrival.azimuth+arrival.pan*f
    q.pitch=mix(arrival.pitch,-.184,f)
    q.zoom=mix(arrival.zoom,4.18,f)
    q.motion=arrival.motion*(1-f)
    if(q.progress===1){
      Object.assign(person,door,{yaw:anchor.yaw})
      q.phase='in'
    }
  }
  function back(quick=false){
    if(quick&&q.phase==='in'){q.phase='done';return}
    if(q.phase==='out'){q.phase='in';return}
    if(quick&&q.phase==='align'){q.phase='return';q.progress=0;return}
    if(q.phase!=='walk')return
    const d=distance(person,door)
    if(!quick&&!q.trail&&d>.095&&(d<16||q.task?.trip)){
      mode('follow')
      const route=routeBack(space,person,door)||(q.task?.trip&&routeBack(space,person,door,true))
      if(route){
        q.trail=route
        return
      }
    }
    if(quick||q.trail||d>.21||q.mode==='free'||q.mode==='orbit'){
      stop();q.phase='return';q.progress=0
    }else board()
  }
  function move(dt,input){
    const {right=0,forward=0,rise:vertical=0,fast=false}=input
    if(q.mode==='orbit'){
      q.azimuth=wrap(q.azimuth+.216*dt)
      return
    }
    if((right||forward||vertical)&&(q.trail||q.auto))stop()
    const fly=q.mode==='free',p=fly?q.fly:person
    const pace=fly?(fast?7.2:3.14):fast?2.45:1.42
    let dir=q.azimuth,speed=0
    if(q.trail){
      const waypoint=q.trail[0],remaining=distance(p,waypoint)
      if(remaining<.07){
        q.trail.shift()
        if(!q.trail.length){
          const done=q.arrive
          if(done){stop();done()}else board()
        }
        return
      }
      dir=bearing(person,waypoint)
      const pan=dir+(!q.arrive&&q.trail.length===1?wrap(egress-dir)*rise(1.91,.12,remaining):0)
      q.azimuth=wrap(q.azimuth+wrap(pan-q.azimuth)*Math.min(1,5*dt))
      speed=Math.min(q.arrive?2.38:1.95,remaining/dt)
    }else if(right||forward||q.auto){
      // The opening shot looks across the sill. An untouched forward
      // control should walk parallel to the car, never into its side.
      if(departure&&(right||forward<0||q.travel>=1.39))departure=false
      if(departure){
        dir=anchor.yaw
        q.azimuth=mix(egress,anchor.yaw,rise(0,1.38,q.travel))
      }else dir+=Math.atan2(right,q.auto?1:forward)
      speed=pace*(q.auto?1:Math.min(1,Math.hypot(forward,right)))
      if(q.mode==='eyes'){
        const side=Math.sin(dir-q.azimuth),ahead=Math.cos(dir-q.azimuth)
        speed/=Math.hypot(side/.46,ahead/(ahead<0?.69:1))
      }
    }
    if(!fly&&(q.auto||q.trail)&&space.crossing(p,speed*Math.sin(dir),-speed*Math.cos(dir))){
      if(q.trail){
        if(!waiting)q.notice='等来车通过，再走回车旁'
        waiting+=dt
        if(waiting>4.2){back(true);return}
      }else{
        stop()
        q.notice='前方有来车，已停止自动前进'
      }
      vx=vz=speed=0
    }else waiting=0
    const amount=q.trail?1:1-Math.exp(-dt*15)
    vx=mix(vx,speed*Math.sin(dir),amount);vz=mix(vz,-speed*Math.cos(dir),amount)
    if(!speed&&Math.abs(vx)+Math.abs(vz)<.014)vx=vz=0
    const x=p.x,z=p.z,y=p.y
    if(vx||vz||fly&&vertical)space.move(p,vx*dt,vz*dt,fly,fly?vertical*pace*dt:0)
    const moved=Math.hypot(p.x-x,p.z-z)
    let stride=moved
    if(!fly){
      p.y=chase(y,vx||vz?p.y:space.height(p.x,p.z),23,dt)
      // In first person the body faces the lens heading, independently
      // of the direction of travel. Use actual displacement after sliding
      // along obstacles and the same side-step length as the rig.
      if(moved>.000001){
        if(q.mode==='eyes'){
          const c=Math.cos(q.azimuth),s=Math.sin(q.azimuth)
          const dx=((x-p.x)*c+(z-p.z)*s)/.39,dz=(p.x-x)*s+(z-p.z)*c
          stride=Math.hypot(dx,dz)
          front=dz/stride;lateral=dx/stride
        }else{front=1;lateral=0}
      }
      gait+=stride
      q.travel+=moved
      if(moved>.00012||q.mode==='eyes'){
        const heading=q.mode==='eyes'?q.azimuth:Math.atan2(p.x-x,z-p.z)
        const delta=wrap(heading-p.yaw)
        p.yaw=wrap(p.yaw+clamp(delta,-dt*8.8,dt*8.8))
      }
    }
    q.motion=chase(q.motion,fly?0:clamp(stride/(1.25*dt)),14,dt)
    if(q.motion<.001)q.motion=0
    q.still=moved>.00001||Math.abs(p.y-y)>.00001||q.motion>.02?0:q.still+dt
    if(q.auto||q.trail){
      stuck=moved<speed*dt*.15?stuck+dt:0
      if(stuck>(q.destination?2.62:.28)){
        const returning=q.trail&&!q.arrive
        stop()
        if(returning)back(true)
        else q.notice='前方空间不足，已停止自动前进'
      }
    }
  }
  function advance(dt,input={}){
    const n=Math.ceil(Math.min(.25,dt)/.029)
    if(!n)return
    dt=Math.min(.25,dt)/n
    for(let i=0;i<n;i++){
      q.time+=dt
      space.sensor?.(q,dt)
      if(q.phase!=='walk'||q.mode==='orbit')q.still=0
      if(q.phase==='walk'&&q.task?.trip&&q.task.animation){
        q.motion=chase(q.motion,0,20,dt)
        if(q.motion<.001)q.motion=0
        q.still=0
        continue
      }
      if(q.phase==='walk'&&q.rest?.step(dt,input))continue
      if(q.phase==='walk')move(dt,input)
      else if(q.phase==='align')align(dt)
      else if(q.phase==='return'){
        q.progress+=dt/.26
        if(q.progress>=1)q.phase='done'
      }else if(q.phase==='out'){
        q.progress=clamp(q.progress+dt/(car.heavy?3.25:2.05))
        if(q.progress===1)q.phase='walk'
      }else if(q.phase==='in'){
        q.progress=clamp(q.progress-dt/(car.heavy?3.16:1.83))
        if(!q.progress)q.phase='done'
      }
    }
  }
  function actor(){
    if(q.phase==='out'||q.phase==='in')return {...dismount(anchor,car,out,q.progress),time:q.time}
    // Keep looking ahead when a spectator crosses behind the shoulders.
    const angle=wrap(person.yaw-q.azimuth)
    const look=q.mode==='eyes'?0:clamp(angle,-.73,.73)*(1-rise(1.57,2.96,Math.abs(angle)))*(1-q.motion*.63)
    const p={...person,yaw:q.mode==='eyes'?q.azimuth:person.yaw,travel:gait,front,strafe:lateral,time:q.time,motion:q.motion,swing:0,
      look:q.phase==='align'?look*(1-q.progress):look}
    return q.rest?q.rest.pose(p):p
  }
  return Object.assign(q,{guide,stop,modeTo:mode,turn,zoomBy:zoom,autoMove:auto,back,advance,actor})
}
