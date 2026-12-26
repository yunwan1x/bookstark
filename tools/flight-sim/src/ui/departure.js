import {feet,knots} from '../sim/aero.js'
import {takeoffSpeeds,departureWarning} from '../sim/runway.js'
import {annunciations,unavailable} from '../sim/guidance.js'

const $=id=>document.getElementById(id)
export function departureCue(a,mobile){
  const s=a.system,g=a.ground
  if(!a.grounded||a.touch)return ''
  if(g.rejected)return s.braking?'正在中断起飞 · RTO 自动制动':'中断起飞 · 保持刹车，按需使用反推'
  if(g.sequence)return s.apuSpeed<1?'APU 启动中 · 可用 4× 加速':'正在顺序启动发动机 · 保持驻车'
  if(!s.bus)return '接通电瓶，启动 APU，或使用辅助启动'
  if(s.feed.some((on,i)=>!on||s.tank[i]<=0))return '供油中断 · 检查各台油泵和剩余油量'
  if(s.idle.includes(0)||s.start.includes(true))return s.apuSpeed<1?'启动 APU · 等待供气就绪':'逐台启动发动机 · 检查 N1'
  if(unavailable(a))return unavailable(a)
  if(g.afterLanding)return s.parking?'解除驻车后可继续滑行':'保持低速 · 沿黄色标线滑出跑道'
  if(g.guide)return '辅助滑行至 07R · 操作转向、油门或刹车可接管'
  if(g.taxi&&a.cold&&a.x< -55)return '沿 A1 滑行 · 可选辅助滑行至跑道'
  if(s.parking)return '驻车制动已设置 · 确认构型后解除'
  if(g.taxi)return '沿黄色引导线转弯 · 对正 07R'
  const warn=departureWarning(a)
  if(warn)return warn
  const {v1,vr}=takeoffSpeeds(a)
  if(a.direct&&a.air.ias>=vr)return '到达 VR · 逐渐拉杆，注意抬头惯性'
  if(a.air.ias>=vr)return mobile?'到达 VR · 轻拉杆至 10°':'到达 VR · 按 ↓ 拉杆至 10°'
  if(a.air.ias>=v1)return 'V1 · 准备抬轮'
  if(a.ap.at&&a.ap.thrust==='ARM')return '自动油门预位 · 按 TO/GA 设置起飞推力'
  if(a.throttle<.94&&a.ap.mode!=='TO')return mobile?'按住油门 ＋ 加速':'按住 W 加速，或预位 A/T 后按 U'
  return '沿中线加速 · 等待 VR '+vr+' kt'
}

export function departureHUD(a,hidden){
  const s=a.system,g=a.ground,p=a.ap
  const box=$('departurePanel')
  const visible=a.grounded&&!a.touch&&!hidden
  box.hidden=!visible
  if(!visible)return
  const speed=Math.hypot(a.vs,a.vx)*knots
  const incomplete=s.idle.some((t,i)=>t!==1||!s.feed[i]||s.tank[i]<=0)
  const starting=incomplete||s.apu||s.parking&&a.cold&&g.taxi&&!g.afterLanding
  const {v1,vr,v2}=takeoffSpeeds(a)
  const stage=g.rejected?'中断起飞':g.guide?'辅助滑行':starting?'启动检查':g.taxi?'地面滑行':'起飞准备'
  $('groundPhase').textContent=stage
  $('groundSpeed').textContent='GS '+Math.round(speed)+' kt'
  $('groundData').textContent=g.rejected?'余长 '+Math.round(a.region.length-a.s)+' m':starting?
    'APU '+Math.round(s.apuSpeed*100)+'%   HYD '+Math.round(s.hyd*100)+'%':
    g.taxi?'HDG '+Math.round((a.region.magnetic+a.yaw*180/Math.PI+360)%360)+'°   '+a.region.runway:
    'V1 '+v1+'   VR '+vr+'   V2 '+v2
  $('engineControls').hidden=!starting
  $('departControls').hidden=g.rejected||incomplete||g.taxi
  $('standControls').hidden=speed>2||g.rejected
  $('rollControls').hidden=speed<25&&!g.rejected
  $('lineup').hidden=!g.afterLanding||Math.abs(a.x)>12||Math.cos(a.yaw)<.985
  $('guideTaxi').hidden=g.afterLanding||!g.taxi||!a.cold||incomplete
  $('guideTaxi').textContent=g.guide?'接管滑行':'辅助滑行至 07R'
  $('groundMode').textContent=g.rejected?(s.braking?'RTO  ·  BRAKING':'MANUAL BRAKE'):
    s.parking?'PARK BRAKE':g.taxi?(g.afterLanding?'TAXI   /   ':'A1   /   ')+a.region.runway:
    [...annunciations(a).active.filter(Boolean),p.at&&p.thrust==='ARM'?'A/T ARM':'',s.rto?'RTO':''].filter(Boolean).join('  ')||'MANUAL'
  const states={parking:s.parking,rto:s.rto,at:p.at,ga:p.mode==='TO',battery:s.battery,apu:s.apu,reverse:s.reverse,
    taxi:g.guide,startup:g.sequence,brake:s.manualBrake}
  for(const el of box.querySelectorAll('[data-ground]')){
    const [key,n]=el.dataset.ground.split(':')
    const engine=key==='engine'
    const fueled=engine&&s.feed[n]&&s.tank[n]>0
    el.classList.toggle('active',engine?fueled&&s.idle[n]===1:!!states[key])
    if(engine)el.textContent='E'+(+n+1)+(!fueled?' !':s.start[n]?'…':s.idle[n]===1?' ✓':'')
    if(key==='startup')el.textContent=g.sequence?'取消顺序启动':'辅助启动'
    if(key==='parking')el.textContent=s.parking?'解除驻车':'设置驻车'
    if(key==='brake')el.textContent=s.manualBrake?'松刹车':'刹车'
    if(key==='reverse')el.hidden=!g.rejected
  }
}

export function climbCue(a){
  if(a.ap.protect)return '低速保护 · 检查推力与俯仰'
  if(a.descent||a.grounded||a.h*feet>8000||a.maxHeight>2500)return ''
  if(a.vh>0&&a.gearTarget&&a.h>5)return '上升率为正 · 按 G 收起起落架'
  if(a.flapTarget>0&&a.h>120&&a.air.ias>(a.flapTarget===20?185:210))return '加速爬升 · 按 F 收小襟翼'
  return ''
}
