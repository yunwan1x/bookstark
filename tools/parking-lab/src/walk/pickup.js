import {parkedInBay} from '../driver/trip.js'
import {floorShift} from './foyer.js'
import {distance,localPoint} from './space.js'
import {routeBack} from './route.js'
import {rise,clamp} from '../scenes/city/route.js'

const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
const face=(from,to)=>Math.atan2(to.x-from.x,from.z-to.z)
const blend=(a,b,u)=>a+(b-a)*u
const turn=(a,b,u)=>a+angle(b-a)*u
const cm=v=>Math.round(v*100)
const duration={unlock:2.04,open:1.94,load:2.37,take:2.37,shut:1.67,lock:2.01,check:2.3,lift:8.81}
const labels={unlock:'遥控解锁',open:'打开行李厢',load:'放入旅行包',take:'取回旅行包',shut:'关闭行李厢',lock:'遥控锁车',check:'障碍物净距',lift:'乘梯至一楼'}

// Cast from each face of the body rectangle, not from the car centre.
// Clip the obstacle to that face's finite span first. This includes
// oblique corners and short bollards between the two ends of the car.
export function parkingDistances(anchor,car,obstacles){
  const bodies=obstacles.map(o=>{
    const c=Math.cos(anchor.yaw),s=Math.sin(anchor.yaw)
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>{
      const p=localPoint({...o,yaw:o.yaw||0},x*o.w/2,z*o.l/2)
      const a=p.x-anchor.x,b=p.z-anchor.z
      return [c*a+s*b,-s*a+c*b]
    })
  })
  function side(swapped,sign){
    const extent=(swapped?car.w:car.l)*.5,offset=(swapped?car.l:car.w)*.5
    let gap=Infinity,at=0
    for(const box of bodies){
      let path=box.map(p=>[sign*p[+swapped]-offset,p[+!swapped]])
      for(const [a,b,k] of [[0,1,extent],[0,-1,extent],[1,0,0]]){
        const next=[]
        for(let i=0;i<path.length;i++){
          const [x,y]=path[i],[u,v]=path[(i+1)%path.length]
          const d=k+x*a+y*b,e=k+u*a+v*b
          if(d>=0)next.push([x,y])
          if((d>=0)!==(e>=0))next.push([blend(x,u,d/(d-e)),blend(y,v,d/(d-e))])
        }
        path=next
      }
      if(!path.length)continue
      const nearest=Math.min(...path.map(([x])=>x))
      if(nearest<gap){
        const span=path.filter(([x])=>x<=nearest+.001).map(([,y])=>y)
        at=(Math.min(...span)+Math.max(...span))*.5
        gap=nearest
      }
    }
    const from=sign*offset,to=sign*(offset+gap)
    return {gap,from:swapped?[at,from]:[from,at],to:swapped?[at,to]:[to,at]}
  }
  return [side(false,-1),side(false,1),side(true,-1),side(true,1)]
}

export function pickupTask(q,car,layout,request){
  const {pickup,drive}=request
  let boardAfterUnlock=false
  const {space,person:p}=q,{anchor}=space
  const {lift}=layout.pickup
  const lobby={x:lift.x,z:lift.z+lift.l/2+(drive?2.35:.739)}
  const rear=localPoint(anchor,.173,car.l/2+.668)
  const door=localPoint(anchor,q.out.side*(car.w/2+.706),car.l*.337)
  const dims=parkingDistances(anchor,car,layout.obstacles)
  const inBay=parkedInBay(anchor,car,layout.target)
  const canOpen=space.open(rear.x,rear.z)&&dims[3].gap>1.01
  const report=dims.map(({gap},i)=>'左右前后'[i]+(gap>9.99?'方空旷':' '+cm(gap)+' cm')).join('　')
  const task={trip:true,pickup,stage:pickup?'unlock':'check',animation:null,dims,report,inBay,
    bag:pickup&&!drive?0:1,stowed:!!request.stowed,lid:0,flash:false,remote:0,locked:pickup,lift:0,
    lobby,shaft:lift,measure:false,hide:false,act,tick,prompt,pose,board,cancel}
  if(pickup){
    q.phase='walk';q.progress=1
    q.modeTo('follow')
    Object.assign(p,lobby,{yaw:face(lobby,anchor)})
    q.azimuth=.12;q.pitch=-.199;q.zoom=4.38
  }
  function abort(){
    task.result={cancel:true}
    q.stop();q.phase='return';q.progress=0
  }
  function cancel(){
    if(task.stage==='arrive')act()
    else abort()
  }
  function board(){
    if(task.animation||q.phase!=='walk')return
    if(q.trail){q.stop();return}
    if(drive&&task.stage==='unlock')boardAfterUnlock=true
    if(!pickup||task.stage!=='board'){act();return}
    task.result={stowed:task.stowed}
    q.back()
  }
  function prompt(){
    if(q.trail)return [q.arrive?'正在走向'+task.waypoint:'正在走回驾驶位','可用方向键或摇杆接管','停止引导']
    if(task.animation)return [labels[task.stage],task.stage==='lift'?task.lift<.342?'B2 · 正在进梯':task.lift<.454?'已选 1F · 正在关门':task.lift<.486?'B2 · 轿厢上行':task.lift<.6?'B1 · 轿厢上行':task.lift<.822?'1F · 到达开门':'1F · 正在出梯':task.stage==='check'?report:'']
    const atRear=distance(p,rear)<.105
    switch(task.stage){
      case 'unlock':return ['B2 · 电梯厅',(drive?'026 号位　':'008 号位　')+distance(p,anchor).toFixed(1)+' 米','取钥匙解锁']
      case 'check':return ['下车检查','查看车身四个方向的净距','检查车距']
      case 'open':
        if(!pickup&&!inBay)return ['车身尚未停入 026',report,'回车调整']
        if(!canOpen)return ['车后空间不足','请挪车后再开行李厢','回驾驶位']
        return [task.measure?(inBay?'026 已入位 · 障碍物净距':'尚未完全停入 026'):pickup?'装入行李':'取回行李',
          task.measure?report:atRear?'车尾操作区':'到车尾 '+distance(p,rear).toFixed(1)+' 米',
          atRear?'打开行李厢':'走到车尾',pickup?null:'回车调整']
      case 'load':case 'take':return ['行李厢已打开','旅行包 · '+(pickup?'放在厢内':'随身携带'),atRear?labels[task.stage]:'回到车尾']
      case 'shut':return [pickup?'旅行包已放好':'旅行包已取出','确认物品后关好尾门',atRear?'关闭行李厢':'回到车尾']
      case 'board':return ['上车准备','前往驾驶位 · Y 也可上车','走到车门上车']
      case 'lock':return ['离开车辆','车门和行李厢均已关闭','取钥匙锁车']
      case 'lift':return ['车辆已上锁','B2 电梯厅　'+distance(p,lobby).toFixed(1)+' 米',distance(p,lobby)>.11?'去电梯厅':'乘电梯上楼']
      case 'arrive':return ['1F · 商场入口','可自由走动 · 旅行包已取回','完成出行']
    }
  }
  function start(focus){
    q.modeTo('follow')
    task.animation={start:q.time,u:0,from:p.yaw,heading:face(p,focus),camera:q.azimuth,pitch:q.pitch,zoom:q.zoom,
      x:p.x,z:p.z}
  }
  function near(to,name,arrive){
    if(distance(to,p)<.105){arrive();return}
    const route=routeBack(space,p,to)||routeBack(space,p,to,true)
    if(!route||!q.guide(route,arrive)){q.notice='过道受阻，请走到开阔处重试';return}
    task.waypoint=name
  }
  function act(alt=false){
    if(task.animation||q.phase!=='walk')return
    if(q.trail){q.stop();return}
    if(task.stage==='arrive'){
      task.result={complete:true};q.phase='return';q.progress=0;return
    }
    if(task.stage==='board'){board();return}
    if(task.stage==='check'){
      near(space.open(door.x,door.z)?door:q.out.door,'车身侧面',()=>start(anchor));return
    }
    if(task.stage==='unlock'||task.stage==='lock'){start(anchor);return}
    if(task.stage==='lift'){
      near(lobby,'电梯厅',()=>start(lift));return
    }
    if(!pickup&&(!inBay||!canOpen||alt)){
      task.result={adjust:true}
      q.back()
      return
    }
    if(!canOpen){abort();return}
    task.measure=false
    near(rear,'行李厢',()=>start(localPoint(anchor,.173,0)))
  }
  function tick(){
    if(q.phase!=='walk')return
    const a=task.animation
    if(!a)return
    const k=task.stage
    const u=a.u=clamp((q.time-a.start)/duration[k])
    const f=rise(0,.235,u)
    p.yaw=turn(a.from,a.heading,f)
    const key=k==='unlock'||k==='lock',inspect=k==='check'
    const pan=inspect?anchor.yaw+.55:key?a.heading+(pickup?-2.2:-2.0):anchor.yaw-1.29
    q.azimuth=turn(a.camera,pan,rise(0,.31,u))
    const wide=k==='unlock'&&distance(p,lobby)<.27&&u>=.597
    if(k==='unlock'&&Math.abs(a.camera-.12)<.3&&distance(p,lobby)<.27)q.azimuth=pan
    q.pitch=blend(a.pitch,inspect?-.536:key?-.172:-.255,f)
    q.zoom=blend(a.zoom,inspect?4.4:key?2.57:2.64,f)
    if(wide){q.azimuth=drive?a.heading:.12;q.zoom=5.52;q.pitch=-.22}
    if(key){
      task.remote=rise(.08,.45,u)*(1-rise(.741,.962,u))
      task.flash=u>=.435&&u<.566||pickup&&u>=.657&&u<.8
      if(u>.434)task.locked=!pickup
    }
    if(inspect)task.measure=u>.185
    if(k==='open'||k==='shut'){
      task.lid=k==='open'?rise(.32,.944,u):1-rise(.152,.837,u)
    }
    if(k==='take'||k==='load'){
      const weight=rise(.04,.401,u)*(1-rise(.665,.963,u))
      const here=localPoint(anchor,.173,car.l*.5+.668-weight*.269)
      p.x=blend(a.x,here.x,f);p.z=blend(a.z,here.z,f)
      task.bag=k==='load'?rise(.417,.623,u):1-rise(.377,.583,u)
    }
    if(k==='lift'){
      task.lift=u
      const enter=rise(.14,.336,u),leave=rise(.825,1,u)
      p.x=blend(a.x,lift.x,f)
      p.z=blend(a.z,lift.z,enter)+leave*2.73+(u>=.55?floorShift:0)
      p.yaw=turn(a.from,0,f)+Math.PI*rise(.344,.43,u)
      q.azimuth=p.yaw-.163*leave;q.pitch=-.105+.139*leave;q.zoom=3.31
    }
    if(u<1)return
    task.animation=null
    if(k==='unlock'&&drive){
      task.stage='board'
      if(boardAfterUnlock)board()
    }else if(k==='unlock'||k==='check')task.stage='open'
    if(k==='open')task.stage=pickup?'load':'take'
    if(k==='load'||k==='take'){task.stage='shut';task.stowed=pickup}
    if(k==='shut')task.stage=pickup?'board':'lock'
    if(k==='lock')task.stage='lift'
    if(k==='lift'){task.stage='arrive';q.still=0}
  }
  function pose(body){
    if(q.phase!=='walk')return body
    const k=task.stage,u=task.animation?.u??0
    if((pickup||!task.stowed)&&task.bag<1){
      body.carry={d:1,weight:1,x:.352,y:.856,z:.057+.062*Math.cos(q.travel*4.51)}
    }
    if(!task.animation)return body
    body.look=0
    if(k==='lift'){
      const entry=rise(.14,.336,u),leave=rise(.825,1,u)
      body.motion=Math.sin(Math.PI*entry)+Math.sin(Math.PI*leave)
      body.travel=1.896*entry+leave*2.73
    }
    const flex=rise(.061,.351,u)*(1-rise(.648,.948,u))
    if(k==='check'){body.duck=.501*flex;body.lean=-.098*flex}
    if(task.remote){
      body.reach={d:-1,x:-.209,y:1.233,z:.385,weight:task.remote,pitch:-1.244}
    }
    if(k==='open'||k==='shut'){
      const w=rise(.04,.255,u)*(1-rise(.545,.845,u))
      body.duck=w*(.711-.656*task.lid)
      body.reach={d:-1,x:-.158,y:.917+.71*task.lid,z:.573-.168*task.lid,weight:w,pitch:-1.2}
    }
    if(k==='load'||k==='take'){
      const kf=k==='load'?u:1-u,up=rise(.065,.32,kf),inward=rise(.272,.573,kf)
      body.duck=.811*flex;body.kneel=.201*flex
      body.carry={d:1,x:blend(.352,.169,inward),y:.857+.424*up-.277*inward,z:.061+.265*up+.315*inward,
        weight:1-rise(.61,.926,kf),pitch:-.422}
    }
    return body
  }
  return task
}
