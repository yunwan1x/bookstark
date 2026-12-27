// The six inspection points are relative to the actual axles and bumpers.
// Only the walking body may complete a task. Panning a detached camera
// past a checkpoint never advances the exercise.
import {distance,localPoint} from './space.js'
import {routeBack} from './route.js'
import {walkway,barrier} from '../scenes/highway/highway-stops.js'
import {rise,clamp} from '../scenes/city/route.js'

const angle=a=>Math.atan2(Math.sin(a),Math.cos(a))
const face=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
function place(space,p){return {...p,y:space.height(p.x,p.z)}}
export function inspectionSpots(space,car){
  const rear=car.l/2-car.rear,front=rear-car.wb,half=car.w/2
  const spot=(name,x,z,check,detail)=>{
    const side=Math.sign(x)
    return {name,check,detail,wheel:!!x,done:false,
      spot:place(space,localPoint(space.anchor,x+side*.883,z+(x?0:Math.sign(z)*1.05))),
      focus:place(space,localPoint(space.anchor,x,z))}
  }
  if(car.heavy){
    const wheels=side=>car.axles.map((z,i)=>spot((side<0?'左':'右')+'侧第'+(i+1)+'轴',
      side*half,z,'检查轮组',i<car.steering?'胎面、转向拉杆与轮毂':'双胎间隙、胎侧与紧固件'))
    const side=car.heavy==='coach'?1:-1
    return [...wheels(side),spot('车尾',0,car.l/2,'检查车后',car.heavy==='coach'?'后舱盖与制动灯':'尾门锁扣、绑带和反光标识'),
      ...wheels(-side).reverse(),spot('车头',0,-car.l/2,'检查灯光','前照灯、玻璃与盲区')]
  }
  return [
    spot('左后轮',-half,rear,'查看胎侧','注意鼓包和划伤'),
    spot('左前轮',-half,front,'查看胎面','观察花纹和异物'),
    spot('车头',0,-car.l/2,'检查车前','查看灯罩与前方盲区'),
    spot('右前轮',half,front,'查看轮边','查看轮毂和轮胎外观'),
    spot('右后轮',half,rear,'移开空罐','轮边有饮料罐'),
    spot('车尾',0,car.l/2,'检查车后','检查尾灯与车后盲区')
  ]
}

// Integrate actual arc length on the sloping shoulder starting at the
// rear bumper. A lateral stroll, including using the free camera, cannot
// make a warning marker pass the distance check.
export function shoulderMetric(space,car){
  const {anchor,road,frame}=space
  const rear=localPoint(anchor,0,car.l/2)
  const {s}=road(rear.x,rear.z)
  const points=[0]
  let last=frame.point(s,anchor.offset)
  for(let i=1;i<=248;i++){
    const p=frame.point(s-i,anchor.offset)
    points.push(points[i-1]+Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z))
    last=p
  }
  return {rear:s,metres(station){
    const d=s-station
    if(d<=0)return d
    const i=Math.min(Math.floor(d),points.length-2)
    return points[i]+(points[i+1]-points[i])*(d-i)
  }}
}
function guided(q,path,arrive){
  if(!q.guide(path,arrive))q.notice='请绕过障碍，再靠近目标'
}
function turnTo(q,heading,pitch=-.23,zoom=3.91){
  q.modeTo('follow')
  q.azimuth=heading;q.pitch=pitch;q.zoom=zoom
}
function marker(space,p){
  const {x,z}=p
  return {x,z,y:space.height(x,z),yaw:p.yaw||0}
}

export function inspection(q,car,site,duty){
  const {space,person:p}=q,{anchor}=space
  const emergency=site.refuge
  const locationLabel=emergency&&site.key?site.name+' · '+space.frame.route:emergency?(space.frame.route??'高速')+' K'+(268+Math.floor(anchor.s/1000))+'+'+String(Math.floor(anchor.s%1000)).padStart(3,'0'):''
  const checks=emergency?null:inspectionSpots(space,car)
  const metric=emergency?shoulderMetric(space,car):null
  const point=(s,x)=>marker(space,space.frame.point(s,x))
  const target=emergency?point(metric.rear-164,walkway):null
  const refuge=emergency?point(anchor.s-3.6,walkway):null
  const can=emergency||car.heavy?null:place(space,localPoint(anchor,car.w*.5+.191,car.l/2-car.rear+.226))
  if(duty&&checks){
    checks.forEach((c,i)=>{c.done=!!(duty.checked&(1<<i))})
    const defect={tyre:'轮胎失压 · 回驾驶位按 U 报修',air:'气路漏气 · 回驾驶位按 U 报修',engine:'启动故障 · 回驾驶位按 U 报修'}[duty.fault]
    if(defect)checks[duty.fault==='tyre'?0:duty.fault==='engine'?car.steering===1?car.axles.length:checks.length-1:1].detail=defect
  }
  const state={checks,can,metric,target,refuge,emergency,alarm:false,warning:null,animation:null,
    tick,prompt,act,pose,guide:null,hide:false,finished:!!checks?.every(o=>o.done)}
  let last='',until=0
  function hint(str){last=str;until=q.time+2.25}
  function nearest(){
    const list=checks.filter(o=>!o.done)
    return list.find(o=>distance(o.spot,p)<.98)||list[0]
  }
  function location(){
    const road=space.road(p.x,p.z),d=road.s-site.s
    const metres=metric.metres(road.s)
    const safe=road.l>barrier+.42
    return {...road,d,metres,safe,allowed:safe&&metres>150&&d< -150.5&&d>=-198.7}
  }
  function prompt(){
    const moving=!!q.arrive,a=state.animation
    if(!emergency){
      const count=checks.filter(o=>o.done).length
      const title='绕车检查  '+count+' / '+checks.length
      if(a)return [title,a.check.name+' · '+a.check.detail]
      if(state.finished)return [title,'已完成一圈外观观察','返回车内','再检查一次']
      const check=nearest(),dist=distance(p,check.spot)
      const label=check.name+' · '+(dist<.98?check.detail:dist.toFixed(1)+' m')
      return [title,q.time<until?last:label,moving?'停止引导':dist<.98?check.check:'走到'+check.name]
    }
    const {s,d,safe,allowed,metres}=location()
    const at=metres<=0?'车尾前方':'车后 '+Math.floor(metres*10)/10+' m'
    if(a)return ['放置三角警示牌',at+' · 朝向来车']
    if(state.warning)return ['牌距车尾 '+state.warning.metres.toFixed(1)+' m','模拟报警完成 · 在护栏外等候','结束演练','看警示牌']
    if(!state.alarm){
      if(moving)return ['故障演练 · 双闪已开','正向右撤到护栏外','停止引导']
      if(!safe)return ['故障演练 · 双闪已开','携带警示牌，向右撤离',moving?'停止引导':'撤到护栏外']
      return ['已到护栏外',locationLabel+' · 上行','模拟报警']
    }
    if(moving&&state.guide==='placing')return ['布设警示 · '+at,'靠近布设点','停止引导']
    if(allowed&&!moving)return ['布设警示 · '+at,'位置符合要求 · 远离行车道','放置三角警示牌']
    const ahead=metres<0||s>metric.rear
    const gap=Math.max(0,Math.ceil(150-metres))
    const info=gap>0?(ahead?'沿护栏往来车方向走':'离 150 m 线还有 '+gap+' m'):d< -198.7?'靠近布设点':'站在护栏外的布设点'
    return ['警示牌 · '+at,q.time<until?last:info,moving?'快进至布设点':'沿护栏走',moving?'停止引导':'尝试放置']
  }
  function placeCase(){
    const at=location()
    if(!state.alarm||!at.allowed){
      hint(at.metres<=0?'方向不对，请往车后走':at.metres<=150?'距离不够，需在车后 150 m 以外':'请先到护栏外的布设点')
      return
    }
    state.guide='placing'
    const spot=point(at.s,barrier+.458)
    const put=()=>{
      const now=location()
      if(!now.allowed||!state.alarm||distance(p,spot)>.14){
        hint('请站在护栏外的布设点')
        return
      }
      // Use the final footprint, including the last fractional walking
      // step, to keep the reflector under the hand on either rig.
      const l=now.l-.468
      const warning={...point(now.s,l),s:now.s,l,metres:now.metres}
      start({warning},warning)
    }
    if(distance(spot,p)<.084)put()
    else guided(q,routeBack(space,p,spot),put)
  }
  function start(item,focus){
    q.stop()
    const a=face(p,focus)
    q.modeTo('follow')
    state.animation={...item,focus,start:q.time,from:p.yaw,heading:a,camera:q.azimuth,
      pitch:q.pitch,zoom:q.zoom,u:0}
  }
  function walkToCase(){
    until=0
    const at=location(),to=metric.rear-164
    const near=point(at.s,walkway)
    const path=routeBack(space,p,near)
    if(path){
      const steps=Math.max(1,Math.ceil(Math.abs(at.s-to)/6))
      for(let i=1;i<=steps;i++)path.push(point(at.s+(to-at.s)*i/steps,walkway))
    }
    guided(q,path,()=>turnTo(q,target.yaw-Math.PI-.23))
  }
  function act(alt=false){
    if(state.animation||q.phase!=='walk')return
    if(!emergency){
      if(q.arrive){q.stop();return}
      if(state.finished){
        if(alt){
          for(const item of checks)item.done=false
          if(duty)duty.checked=duty.checks=0
          state.finished=false;last='';until=0
        }else q.back()
        return
      }
      const check=nearest()
      if(distance(check.spot,p)>.126){
        const ready=()=>{
          turnTo(q,face(p,check.focus)+.669,-.28,3.38)
          if(distance(check.spot,p)<.21)start({check},check.focus)
        }
        guided(q,routeBack(space,p,check.spot),ready)
      }else start({check},check.focus)
      return
    }
    if(state.warning){
      if(alt)lookAtWarning()
      else q.back(true)
      return
    }
    if(!state.alarm){
      if(q.arrive)q.stop()
      else if(location().safe){
        state.alarm=true
        hint('已模拟报警 · '+locationLabel)
        turnTo(q,refuge.yaw+Math.PI)
      }else guided(q,routeBack(space,p,refuge),()=>turnTo(q,refuge.yaw+Math.PI))
      return
    }
    if(q.arrive){
      if(alt||state.guide==='placing'){q.stop();return}
      // Explicit time skip only on the guided, protected footpath.
      // Recheck the landing instead of placing a sign from the vehicle.
      if(state.guide==='approach'&&space.open(target.x,target.z)){
        q.stop();Object.assign(p,target,{yaw:target.yaw+Math.PI})
        q.motion=0
        turnTo(q,p.yaw-.23)
      }
    }else if(location().allowed||alt)placeCase()
    else{state.guide='approach';walkToCase()}
  }
  function lookAtWarning(){
    const w=state.warning
    if(!w)return
    const eye=point(w.s-1.475,13.395)
    q.modeTo('free')
    q.fly={x:eye.x,y:eye.y+.563,z:eye.z}
    q.azimuth=face(q.fly,w);q.pitch=-.138
  }
  function tick(){
    if(q.phase!=='walk'){state.animation=null;return}
    const a=state.animation
    if(!a)return
    a.u=clamp((q.time-a.start)/1.96)
    const f=rise(0,.256,a.u)
    p.yaw=a.from+angle(a.heading-a.from)*f
    q.azimuth=a.camera+angle(a.heading+(a.warning?1.19:.733)-a.camera)*rise(0,.46,a.u)
    q.pitch=a.pitch+(-.33-a.pitch)*f
    q.zoom=a.zoom+(2.625-a.zoom)*f
    if(a.u<1)return
    state.animation=null
    if(a.warning){
      state.warning=a.warning;state.finished=true
      lookAtWarning()
    }else{
      a.check.done=true
      if(duty){
        duty.checked|=1<<checks.indexOf(a.check)
        duty.checks=checks.filter(o=>o.done).length
      }
      hint(can&&a.check===checks[4]?'已移开轮边空罐':a.check.name+' · 已查看')
      state.finished=checks.every(o=>o.done)
    }
  }
  function pose(body){
    if(q.phase!=='walk')return body
    const a=state.animation,carrying=emergency&&!state.warning
    if(carrying)body.reach={d:-1,x:-.329,y:.814,z:.041,weight:.81}
    if(!a)return body
    const weight=rise(.19,.49,a.u)*(1-rise(.755,1,a.u))
    const low=a.warning||a.check?.wheel
    body.duck=weight*(low?.86:.364)
    body.kneel=low?weight:0
    body.look=0
    if(a.warning){
      const open=rise(.47,.721,a.u)
      const tilt=1.483*(1-open)
      body.reach={d:-1,x:.079-.484*Math.sin(tilt),y:.106+.391*Math.cos(tilt),z:.673,weight}
    }else if(low)body.reach={d:-1,x:-.111,y:.386,z:.595,weight}
    return body
  }
  state.marker=()=>{
    if(q.phase!=='walk'||q.trail&&!q.arrive||state.finished||state.hide)return
    if(q.destination)return
    if(!emergency)return nearest()?.spot
    if(state.animation||state.alarm&&location().allowed)return
    return state.alarm?target:refuge
  }
  return state
}
