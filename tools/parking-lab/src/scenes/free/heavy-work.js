// Navigation arrival is intentionally more permissive than docking.
import {actor} from './pedestrian-motion.js'
import {dockingHint} from './heavy-stations.js'
export const consignments={
  cases:{label:'日用百货',tonnes:8},produce:{label:'果蔬周转筐',tonnes:4},steel:{label:'金属制品',tonnes:16}
}
export const faults={tyre:'轮胎失压',air:'气路漏气',engine:'启动故障'}
export const phases={
  free:'自由驾驶',load:'装货',secure:'捆扎货物',cover:'覆盖篷布',scale:'过地磅',
  tickets:'售检票与行李',boarding:'排队上车',outbound:'前往终点',unload:'卸货',returning:'空车回场',arrived:'回场收车'
}
export const stopped=d=>d.state.gear==='P'&&!d.state.v&&(!d.state.rigid||d.state.rigid.still)
export function stationHint(d,i){
  const p=d.state.pose,b=d.stations[i],c=Math.cos(b.yaw),s=Math.sin(b.yaw)
  const x=p.x-b.x,z=p.z-b.z,lat=c*x+s*z,along=x*s-z*c
  if(Math.hypot(lat,along)>32||Math.abs(p.y-b.y)>1)return '驶往'+b.label
  return dockingHint(b,lat,along,p.yaw-b.yaw)
}
export const atBay=(d,i)=>!stationHint(d,i)
export const nextBay=d=>d.phase==='scale'?2:['outbound','unload'].includes(d.phase)?1:0
export function dispatch(d,layout,via=false){
  const dest=d.stations[nextBay(d)],stop=via&&!d.visited&&layout.net.places.find(o=>o.key==='service')
  if(stop)layout.navigate(stop,[dest])
  else layout.navigate(dest)
}
export function workLabel(d){
  if(d.operation){
    const {duration,elapsed,name}=d.operation
    const jobs={boarding:'检票上车',alight:'乘客下车',load:'装货中',unload:'卸货中',repair:'维修中'}
    return jobs[name]+' · '+Math.ceil(duration-elapsed)+' 秒'
  }
  const coach=d.heavy==='coach'
  switch(d.phase){
    case 'free':return coach?'接客运班次':'接货运订单'
    case 'tickets':return d.luggageOpen?'装入行李':'开启行李舱'
    case 'boarding':return d.luggageOpen?'关闭行李舱':!d.frontOpen||d.front<1?'开前门检票':'检票上车'
    case 'load':return '装车 '+consignments[d.cargo].tonnes+' 吨'
    case 'secure':return '捆扎固定'
    case 'cover':return '盖好篷布'
    case 'scale':return '地磅读数'
    case 'outbound':return coach?d.passengers?!d.middleOpen||d.middle<1?'开中门下客':'乘客下车':d.luggageOpen?'取走行李':'开启行李舱':'揭开篷布'
    case 'unload':return d.strapped?'解除绑带':'卸货'
    case 'returning':return d.luggageOpen?'关闭行李舱':'结算行程'
    case 'arrived':return '熄火收车'
  }
}
export function workHint(d){
  if(d.operation)return workLabel(d)
  if(d.fault)return faults[d.fault]+' · U 检修'
  if(d.luggageOpen||['secure','cover','unload'].includes(d.phase))return workLabel(d)
  if(d.frontOpen||d.middleOpen||d.front||d.middle)return d.phase==='boarding'&&d.frontOpen||
    d.phase==='outbound'&&d.middleOpen&&d.passengers?workLabel(d):'关稳车门'
  if(d.belt===false)return '系安全带 8'
  if(d.phase==='free')return d.engine?'自由驾驶':'接单 T · 调度 U'
  const i=nextBay(d)
  return d.phase!=='free'&&atBay(d,i)?workLabel(d):stationHint(d,i)
}
export function driveLock(d){
  if(!d?.heavy)return
  if(d.operation)return '请等待'+workLabel(d)
  if(d.luggageOpen)return '先合上行李舱'
  if(d.load&&(!d.tarp||!d.strapped))return '货物尚未固定或覆盖'
  if(d.belt===false)return '请按 8 系好安全带'
  if(!d.fuel)return '油量耗尽 · U 呼叫救援'
  if(!d.engine)return '按 5 启动发动机'
  if(d.air<480)return '气压不足 · 等待补气或检修'
}
function begin(d,name,duration){
  const resumed=name==='boarding'?d.passengers*.85:name==='alight'?(d.booked-d.passengers)*.72:0
  d.operation={name,duration,elapsed:resumed>0?1+resumed:0}
  return workLabel(d)
}
export function requestWork(d,layout){
  if(d.operation)return workLabel(d)
  if(!stopped(d))return '车辆停稳并挂 P 挡后操作'
  if(d.walking)return '请先回到驾驶位'
  if(d.phase==='returning'&&d.luggageOpen){d.luggageOpen=false;dispatch(d,layout);return '行李舱已关 · 返回始发站'}
  const i=nextBay(d)
  if(!atBay(d,i)){
    dispatch(d,layout,d.phase==='outbound'&&d.viaService&&!d.rested)
    return d.stations[i].label+' · '+stationHint(d,i)
  }
  const coach=d.heavy==='coach'
  switch(d.phase){
    case 'free':
      if(d.fault)return '出车前请先排除故障'
      d.phase=coach?'tickets':'load'
      d.billStart=d.metres;d.score=100;d.rested=d.visited=false;d.weighed=0;d.delivered=0
      return coach?'已接班 · 长青至滨河 · '+d.booked+' 人':'已接单 · '+consignments[d.cargo].label+' · 在装货区熄火'
    case 'tickets':
      if(!d.luggageOpen){d.luggageOpen=true;return '行李舱已开'}
      d.baggage=Math.ceil(d.booked*.65);d.phase='boarding'
      return '已装入 '+d.baggage+' 件行李'
    case 'boarding':
      if(d.luggageOpen){d.luggageOpen=false;return '行李舱已关 · 按 K 开前门'}
      if(!d.frontOpen||d.front<1)return '请按 K 打开前门，等车门开稳'
      return begin(d,'boarding',d.booked*.85+2.3)
    case 'load':
      if(d.engine)return '请按 5 熄火后装货'
      return begin(d,'load',6)
    case 'secure':
      d.strapped=true;d.phase='cover';return '绑带已收紧'
    case 'cover':
      d.tarp=true;d.phase='scale';dispatch(d,layout);return '篷布就位 · 驶向地磅'
    case 'scale':
      d.weighed=d.massKg
      d.phase='outbound';dispatch(d,layout,d.viaService)
      return '地磅毛重 '+(d.weighed/1000).toFixed(2)+' 吨 · 可以发车'
    case 'outbound':
      if(coach){
        if(d.passengers){
          if(!d.middleOpen||d.middle<1)return '按 L 开中门，等车门开稳'
          return begin(d,'alight',d.booked*.72+3.2)
        }
        if(!d.luggageOpen){d.luggageOpen=true;return '行李舱已打开'}
        d.baggage=0;d.phase='returning';return '行李已取完 · 关闭行李舱后回场'
      }
      if(d.engine)return '请按 5 熄火后卸货'
      d.tarp=false;d.phase='unload';return '篷布已收起'
    case 'unload':
      if(d.engine)return '卸货前先熄火'
      if(d.strapped){d.strapped=false;return '已解开绑带'}
      return begin(d,'unload',5)
    case 'returning':
      d.phase='arrived';layout.navigate(null)
      return '回场完成 · 请关门、熄火收车'
    case 'arrived':
      if(d.engine||d.front||d.middle||d.frontOpen||d.middleOpen)return '关好车门并熄火后收车'
      d.trips++;d.phase='free'
      d.lastTrip={km:(d.metres-d.billStart)/1000,score:Math.round(d.score),delivered:d.delivered,rested:d.rested}
      d.checks=d.checked=0
      return '收车完成 · '+d.lastTrip.km.toFixed(1)+' 公里 · '+d.lastTrip.score+' 分'
  }
}
export function repair(d,layout){
  if(!stopped(d)||d.engine||d.operation)return '请等待作业完成，停稳挂 P 挡并熄火'
  const shop=atBay(d,0)||atBay(d,1)||layout.atSite(d.state.pose)?.kind==='service'
  if(!d.fault&&d.fuel>.05)return '未发现需要维修的问题'
  return begin(d,'repair',shop?5:12)
}
export function progressWork(d,dt,layout){
  const s=d.state
  if(d.phase!=='free'&&d.phase!=='arrived'){
    const accel=dt?Math.abs(s.v-(d.lastV??s.v))/dt:0
    const lateral=Math.abs(d.model.steerCurve*s.v*s.v)
    const harsh=Math.max(0,Math.min(accel,7)-3,lateral-2.35)
    if(harsh>.1||s.hit&&!d.colliding)d.score=Math.max(0,d.score-harsh*dt*1.8-(s.hit&&!d.colliding?10:0))
    d.colliding=!!s.hit
  }
  d.lastV=s.v
  const op=d.operation
  if(!op||!stopped(d))return
  if(op.name==='boarding'&&(!d.frontOpen||d.front<1)||op.name==='alight'&&(!d.middleOpen||d.middle<1)){
    d.operation=null
    return
  }
  op.elapsed=Math.min(op.duration,op.elapsed+dt)
  const count=Math.floor(Math.max(0,op.elapsed-1)/(op.name==='boarding'?.85:.72))
  if(op.name==='boarding')d.passengers=Math.min(d.booked,count)
  if(op.name==='alight')d.passengers=Math.max(0,d.booked-count)
  if(op.elapsed<op.duration)return
  d.operation=null
  if(op.name==='repair'){
    d.fault='';d.air=740;d.brakeTemp=38;d.fuel=Math.max(.15,d.fuel)
  }else if(op.name==='boarding'){
    d.passengers=d.booked;d.phase='outbound'
    dispatch(d,layout,d.viaService)
  }else if(op.name==='alight'){
    d.delivered=d.booked;d.passengers=0
  }else if(op.name==='load'){
    d.load=consignments[d.cargo].tonnes;d.phase='secure'
  }else if(op.name==='unload'){
    d.delivered=d.load;d.load=0;d.phase='returning';dispatch(d,layout)
  }
  layout.persist()
}
// A short queue advances at the door. People on the steps are already
// in the coach footprint and should not be counted as a second collision.
export function platformPeople(d,people){
  if(d?.heavy!=='coach'||!stopped(d))return
  const op=d.operation,down=op?.name==='alight',boarding=op?.name==='boarding'
  if(!down&&!boarding&&!(atBay(d,0)&&['tickets','boarding'].includes(d.phase)))return
  d.queue??=Array.from({length:9},(_,i)=>actor(7420+i))
  const p=d.state.pose,c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  const lead=down?(op.elapsed-.3)/.72:boarding?(op.elapsed-1)/.85:0
  const first=Math.max(0,Math.floor(lead)-(down?4:0))
  for(let j=first;j<Math.min(d.booked,first+8);j++){
    const a=down?lead-j:j-lead
    if(down&&(a<0||a>=3.55)||!down&&a<0)continue
    const dist=down||boarding?a:a+1/.85
    const x=.84+Math.min(down?3.8:2.59,dist*1.21)
    const z=down?.794+Math.max(0,dist-1)*.6:-4.884+Math.max(0,dist-2.14)*.759
    const o=d.queue[j%d.queue.length]
    o.x=p.x+c*x-s*z;o.z=p.z+s*x+c*z
    o.y=p.y+.12+Math.max(0,2.27-x)*.59
    o.yaw=p.yaw+(down?1.57:dist>2.14?0:-1.57)
    o.visible=true;o.onBoard=x<1.61
    o.v=boarding||down?1:0;o.walk=o.v;o.phase=dist;o.options.stride=dist*1.13
    people.push(o)
  }
}
