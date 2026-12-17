import {advance} from '../physics/physics.js'
import {scenes} from '../scenes/garage/layout.js'

function narrowMilestones(exit,frames){
  // The stop is the last instant of travel, before turning the steering
  // wheel in place. This also works with a single keyframe per arc.
  const stops=[]
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i]
    if(!b.v&&(a.pose.x!==b.pose.x||a.pose.z!==b.pose.z))stops.push(i)
  }
  const tips=exit?[
    ['短进','D 挡左打满缓慢前进。看右前角与前车尾部，留意车尾向右靠墙。'],
    ['后退','停稳后挂 R 挡，向右打满短退。交替看后车与右侧墙面，留出停车余量。'],
    ['驶出','停稳后挂 D 挡，向左打满前进。看右前角绕过前车，再查左前角与对排车。'],
    ['摆正','停稳后保持 D 挡，向右打满。注意左前角与对排立柱，右镜确认车尾离开车位。'],
    ['出库','车身与通道平行，完全进入出库达标区。停稳回正，挂 P 挡。']
  ]:[
    ['倒入','R 挡向右打满倒车，右镜找前车尾角与车位线。留意左前角向对排立柱外摆。'],
    ['反打','停稳后保持 R 挡，向左打满倒车。右镜看车身与墙边夹角，交替看后车与右后角。'],
    ['短进','停稳后挂 D 挡，向右打满短进。留意右前角与前车的间距。'],
    ['倒正','停稳后挂 R 挡，向左打满慢退。右镜看车身与墙边趋于平行，检查后车余量。'],
    ['入位','车身完全进入车位。停稳回正，挂 P 挡，核对前后、两侧余量。']
  ]
  return [0,...stops.slice(0,3),frames.length-1].map((i,j)=>{
    const [label,tip]=tips[j]
    const angle=Math.abs((frames[i].pose.yaw-frames[0].pose.yaw)*180/Math.PI)
    return [i,label,(j>0&&j<4?'车头向左偏转 '+angle.toFixed(1)+'°。':'')+tip]
  })
}

function outdoorMilestones(index, frames, layout) {
  const stops = []
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1], b = frames[i]
    if (!b.v && (a.pose.x !== b.pose.x || a.pose.z !== b.pose.z)) stops.push(i)
  }
  const phases = layout?.phases || []
  const full = [0, ...stops.slice(0, Math.max(0, phases.length - 1))]
  if (full.at(-1) !== frames.length - 1) full.push(frames.length - 1)
  // Keep milestone strip concise (max 6 buttons) so it never collides with bottom-right HUD
  let picks = full.map((f, j) => [f, j])
  if (picks.length > 6) {
    const keep = [picks[0]]
    for (let k = 1; k <= 4; k++) {
      const idx = Math.round(k * (picks.length - 1) / 5)
      if (picks[idx][0] !== keep.at(-1)[0]) keep.push(picks[idx])
    }
    if (keep.at(-1)[0] !== picks.at(-1)[0]) keep.push(picks.at(-1))
    picks = keep
  }
  return picks.map(([frameIdx, j], pos) => {
    const ph = phases[Math.min(j, phases.length - 1)]
    if (!ph) return [frameIdx, pos === picks.length - 1 ? '停稳' : '阶段 ' + (pos + 1), scenes[index].hint]
    const label = pos === picks.length - 1 && full.length > phases.length ? '停稳' : ph.label
    return [frameIdx, label, ph.koujue + '　' + ph.principle + '　参照：' + ph.ref]
  })
}

// Locate teaching stops by steering phase, not by wall-clock time or screen pixels.
export function milestones(index, frames, layout){
  if(scenes[index]?.outdoor)return outdoorMilestones(index,frames,layout)
  if(index===5||index===6)return narrowMilestones(index===6,frames)
  const parallel=index===2,straight=index===1
  const {kind,side:direction,intrusion}=scenes[index]
  const side=direction===-1?'左':'右',outside=side==='右'?'左':'右'
  const start=frames.findIndex(f=>f.v!==0)
  const stop=frames.findIndex((f,i)=>i>start&&f.v===0)
  const mid=Math.floor((start+stop)/2)
  if(kind&&kind!=='normal'){
    const obstacle=kind==='double'?'两根立柱':kind==='wall'?side+'侧墙角':side+'侧立柱'
    const tip={
      double:'交替看左右镜，核对两边镜壳通过柱角的余量。',
      single:'先看'+side+'镜与柱角的间距，再看'+outside+'镜中的邻车。',
      wall:'看'+side+'镜中墙脚与车身是否平行，沿墙直退时继续检查镜壳间距。',
      protruding:'立柱越过库线中心 '+Math.round(intrusion*100)+' cm。以柱面检查'+side+'镜壳余量。'
    }[kind]
    return [
      [0,'起打','先找库口'+obstacle+'。从示范起点向'+side+'打满倒车，留意'+outside+'前角外摆。'],
      [mid,'观察',(kind==='double'?'交替看左右镜，观察两边后车角与柱面的间距。':'从'+side+'镜观察后车角与'+obstacle+'的间距。')+'看不清时停稳，切俯视核对。'],
      [stop,'回正','车身与库线平行，停稳回正。'+tip],
      [frames.length-1,'停稳','检查两边库线和车尾距后墙的余量。停稳挂 P 挡，切俯视核对。']
    ]
  }
  const entry=parallel?'对照右镜里的邻车和墙边。看邻车尾角与本车侧面的位置关系。':
    straight?'在两侧镜中各找一条白线，比较白线与本车侧面的走向。':
    '先看'+side+'镜里的目标位和邻车，再切俯视找后轴与库口的相对位置。'
  return [
    [0,straight?'对齐':'起打',entry],
    [mid,straight?'直退':'观察',straight?'比较同一侧白线和车身边缘的夹角。两侧镜面视场不同，画面里的左右间距不必相等。':
      '看'+side+'镜中库角相对镜框的位置，再看'+outside+'侧 A 柱旁的邻车。切俯视核对车头外摆。'],
    [straight?Math.floor(.82*stop):stop,parallel?'反打':straight?'减速':'回正',parallel?
      '车头向左偏转 '+Math.abs((frames[stop].pose.yaw-frames[0].pose.yaw)*180/Math.PI).toFixed(1)+'°。对照右镜中的后车和墙边。停稳后向左打满，再继续倒车。':
      straight?'看后墙与车位线末端在镜中的位置，切俯视比较实际剩余距离。':
      '对照两边镜中车身与库线的走向。此时车身已经摆正，示范停稳后回正方向盘。'],
    [frames.length-1,'停稳',parallel?'对照右镜中的墙边与车身，再查前后邻车余量。停稳回正，挂 P 挡。':'比较两侧白线和后墙在镜中的位置。切俯视核对车身是否居中，再保存自己的停车参照点。']
  ]
}

// Only use the demonstrated manoeuvre as an angle reference near its actual
// path. Equal headings occur several times, so never infer a leg from yaw alone.
export function laneGuide(layout,car){
  const arcs=[]
  let start=layout.start
  for(const {wheel,ds} of layout.route){
    const end=advance(start,car,wheel,ds)
    arcs.push({start,end,ds,wheel,angle:Math.abs((end.yaw-layout.target.yaw)*180/Math.PI)})
    start=end
  }
  return (state,err)=>{
    const label=Math.abs(err.angle)<.05?'车头平行':'车头'+(err.angle<0?'左':'右')+'偏 '+Math.abs(err.angle).toFixed(1)+'°'
    if(state.hit||state.gear==='P'||err.inside&&Math.abs(err.angle)<=5)return ''
    const pose=state.pose
    let best=Infinity,index=0
    for(const [i,a] of arcs.entries()){
      const t=Math.min(1,Math.max(0,(pose.yaw-a.start.yaw)/(a.end.yaw-a.start.yaw)))
      const p=advance(a.start,car,a.wheel,a.ds*t)
      const distance=Math.hypot(p.x-pose.x,p.z-pose.z,2*(p.yaw-pose.yaw))
      if(distance<best){best=distance;index=i}
    }
    if(best>.14)return label+' · 已偏离示范路线'
    const a=arcs[index]
    const near=Math.hypot(a.end.x-pose.x,a.end.z-pose.z)<.075&&Math.abs(a.end.yaw-pose.yaw)<.022
    if(near){
      if(state.v!==0)return label+' · 接近示范停点'
      if(index===arcs.length-1)return label
      index++
    }
    const {ds,wheel,angle}=arcs[index]
    return label+'　示范 '+(index+1)+'/'+arcs.length+' · '+(ds>0?'D':'R')+' '+(wheel>0?'右':'左')+'满 → '+Number(angle.toFixed(1))+'°'
  }
}
