import {assess,advance,curvature} from '../physics/physics.js'
import {scenes} from '../scenes/garage/layout.js'
import * as motor from '../physics/motor.js'

const rad=180/Math.PI
export function reverseAngle(layout,car){
  const segment=layout.route[0]
  return Math.abs(segment.ds*curvature(car,segment.wheel))*rad
}
export function hintFor(index,layout,car){
  if(layout.narrowLane){
    let yaw=0
    const [a,b,c]=layout.route.map(({ds,wheel})=>{
      yaw+=ds*curvature(car,wheel)
      return Number((Math.abs(yaw)*rad).toFixed(1))+'°'
    })
    const steps=layout.exit?
      'D 左满短进到 '+a+'，R 右满退到 '+b+'，D 左满驶出到 '+c+'，D 右满摆正，回正停进达标区。':
      'R 右满倒到 '+a+'，R 左满倒到 '+b+'，D 右满短进到 '+c+'，R 左满倒正，回正停入车位。'
    return '从示范起点算车头向左偏角。'+steps+'每段先停稳，再换挡或打方向，最后挂 P 挡。'
  }
  if(index!==2)return scenes[index].hint
  const angle=reverseAngle(layout,car).toFixed(1)
  return '按示范起点向右打满倒入，提前减速。车头向左偏转 '+angle+'° 时停稳，再向左打满倒至与墙平行。停稳回正，检查右镜和前后余量。'
}

// Estimate the remaining yaw during a continuous return at the current speed.
// This is distinct from the basic lesson, which stops before steering changes.
export function unwind(car,wheel,v){
  const seconds=Math.abs(wheel)/360
  const n=Math.ceil(seconds*120)
  let yaw=0
  for(let i=0;i<n;i++)yaw+=curvature(car,wheel*(1-(i+.5)/n))*v*seconds/n
  return {seconds,travel:Math.abs(v)*seconds,yaw:yaw*rad}
}

export function newAttempt(mode='自由练习'){
  return {mode,assisted:false,first:null,moved:false,submitted:false}
}
export function observeTrial(trial,s,time,moved){
  if(trial.submitted)return
  trial.moved||=moved
  if(s.hit&&!trial.first)trial.first={time,name:s.contact?.name||'障碍',part:s.contact?.part||'车身'}
}
export function evaluateTrial(trial,s,car,bay){
  const err=assess(s.pose,car,bay)
  const a=err.angle/rad,co=Math.abs(Math.cos(a)),si=Math.abs(Math.sin(a))
  const across=(bay.w-car.w*co-car.l*si)/2
  const along=(bay.l-car.l*co-car.w*si)/2
  // Longitudinal in assess is positive toward the FRONT of the bay.
  const edges={left:across+err.lateral,right:across-err.lateral,front:along-err.longitudinal,back:along+err.longitudinal}
  const parked=s.v===0&&s.gear==='P'&&err.inside&&Math.abs(err.angle)<=5&&!s.hit&&s.gap>.00001
  const independent=trial.mode==='独立练习'&&!trial.assisted&&!trial.first&&trial.moved&&parked
  return {err,edges,parked,independent}
}
// Never round a small overshoot to ‘0 cm’. Signs are relative to the bay.
const cm=v=>Math.abs(v)<1e-8?'0':Math.abs(v)<.01?(v<0?'−':'')+'<1':String(Math.sign(v)*Math.round(Math.abs(v)*100))
const side=(v,neg,pos)=>Math.abs(v)<1e-8?'':v<0?neg:pos
export function resultText(trial,s,car,bay){
  const {err,edges:e,parked,independent}=evaluateTrial(trial,s,car,bay)
  const first=trial.first
  const category=independent?'独立完成':trial.assisted?'辅助练习':trial.mode
  const where=parked?(bay.exit?'已出库':'已入位'):!err.inside?(bay.exit?'车身未完全进入出库达标区':'车身超出车位'):Math.abs(err.angle)>5?'角度未达标':'尚未完成'
  const contact=first?'本次有接触 · '+first.time.toFixed(2)+' 秒 '+first.part+'碰到'+first.name:'本次无接触'
  const overflow=['front','back','left','right'].flatMap((k,i)=>e[k]<-1e-8?['前后左右'[i]]:[]).join('、')
  const offset=(v,neg,pos)=>cm(Math.abs(v))+' cm'+side(v,neg,pos)
  const angle=Math.abs(err.angle)
  const edgeLabel=bay.exit?'车身距达标区边界':bay.intrusion?'车身距位线，不含突出柱':'车身距位线'
  return category+' · '+where+'　'+contact+'\n横偏 '+offset(err.lateral,' 向左',' 向右')+'　纵偏 '+offset(err.longitudinal,' 靠后',' 靠前')+'　偏角 '+(angle>5&&angle<5.05?'>5':angle.toFixed(1))+'°'+(angle>=.05?side(err.angle,' 向左',' 向右'):'')+'\n'+edgeLabel+'（cm）　前 '+cm(e.front)+'　后 '+cm(e.back)+'　左 '+cm(e.left)+'　右 '+cm(e.right)+(overflow?'　'+overflow+'侧超线':'')
}

// Construct a solvable start by extending a verified nominal path in reverse.
// The straight lesson also varies its remaining run-up by up to 2.6 metres.
export function randomStart(layout,car,index,rng=Math.random){
  const original=layout.start
  for(let i=0;i<32;i++){
    const lead=index===1?rng()*2.6+.5:0
    const base=advance(original,car,0,-lead)
    const wheel=car.lock*(.19+rng()*.42)*(rng()<.5?-1:1)
    // Vary the departure pose inside its slot. The first move of the
    // validated return path then stays in D, as in the standard lesson.
    const distance=layout.exit?-(.08+rng()*.18):.35+rng()*.95
    const start=advance(base,car,wheel,distance)
    if(layout.exit&&!assess(start,car,layout.slot).inside)continue
    const route=[{wheel,ds:-distance},...layout.route.map((seg,j)=>({...seg,ds:seg.ds+(j?0:lead)}))]
    const variant={...layout,start,route,obstacles:layout.obstacles.slice(),props:layout.props?.slice()||[]}
    if(motor.nearest(start,layout,car)<.025)continue
    const test=motor.demoFrames(variant,car,{keyframesOnly:true}).at(-1)
    const end=assess(test.pose,car,layout.target)
    if(!test.hit&&test.gap>0&&test.gear==='P'&&end.inside&&Math.abs(end.angle)<.001)return variant
  }
  return null
}
