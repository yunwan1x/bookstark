import {stopProjection} from '../sim/rollout-log.js'
import {canResumeJourney} from '../sim/journey.js'
import {heading,flightModes} from './instruments.js'
import {reverseCutoff} from '../sim/systems.js'
import {canChangeStand,nosePosition,stands,sideOf,apronX} from '../sim/taxiways.js'
import {feet,knots} from '../sim/aero.js'
import {takeoffSpeeds,departureWarning,atStand} from '../sim/runway.js'
import {unavailable} from '../sim/guidance.js'

const $=id=>document.getElementById(id)

// The dual-seat camera looks past the captain on the left. On the
// runway-side camera the tail occupies the opposite side from the nose.
// Change the layout once when selecting a view, never while dragging.
export function guidanceOnRight(view,seat,region){
  return view==='cockpit'&&seat==='wide'||view==='side'&&sideOf(region)>0
}

// A full-width plus can wrap separately from its Chinese control name.
// Keep that keycap intact, while the instruction may wrap on either side.
export function setCueLine(node,text){
  if(node.textContent===text)return
  const name='油门＋',i=text.indexOf(name)
  if(i<0){node.textContent=text;return}
  const key=document.createElement('kbd')
  key.textContent=name
  node.replaceChildren(text.slice(0,i),key,text.slice(i+name.length))
}

export function departureCue(a,mobile){
  const s=a.system,g=a.ground
  if(!a.grounded||a.touch)return ''
  if(g.rewind)return '正沿原轨迹回退 · 按空格或点停止回退'
  if(g.strike)return '已自动驻车 · 可沿原路回退'
  if(g.tug)return g.tug.paused?'牵引暂停 · 点继续推出':g.tug.phase==='connect'?'正在连接牵引杆':g.tug.phase==='tow'?'牵引车推出中 · 空格暂停':'驻车制动已设置 · 等待撤离'
  if(a.journey?.phase==='off')return '关车完成 · 按 J 或点离座，沿上层内梯下机'
  if(g.rejected)return s.braking?'正在中断起飞 · RTO 自动制动':a.vs<reverseCutoff?'中断起飞 · 保持刹车直至停稳':'中断起飞 · 保持刹车，按需使用反推'
  if(g.sequence)return s.apuSpeed<1?'APU 启动中 · 可用 4× 加速':'正在顺序启动发动机 · 保持驻车'
  if(!s.bus)return '接通电瓶，启动 APU，或使用辅助启动'
  if(s.feed.some((on,i)=>!on||s.tank[i]<=0))return '供油中断 · 检查各台油泵和剩余油量'
  if(s.idle.includes(0)||s.start.includes(true)){
    if(!s.apu||s.apuSpeed<1)return '启动 APU · 等待供气就绪'
    if(!s.overhead.apuBleed)return '接通顶板 APU 引气'
    if(!s.overhead.crossfeed&&s.idle.slice(2).includes(0))return '打开顶板引气交输阀'
    return '逐台启动发动机 · 检查 N1'
  }
  if(unavailable(a))return unavailable(a)
  if(g.guide)return '沿黄线滑往 '+(g.afterLanding?'P'+(g.stand+1):a.region.runway)+' · 操纵方向、油门或刹车可接管'
  if(atStand(a))return s.parking?'机位 P'+(g.stand+1)+' · 可请求推出或关车离座':'已到机位 · 收油停稳，设置驻车制动'
  if(g.taxi&&s.parking)return mobile?'点解除驻车，轻加油门滑行':'按 K 解除驻车 · W 加油滑行 · ← → 转向'
  if(g.soft>0)return '草地阻力较大 · 轻加油门驶回道面'
  if(a.launch?.taxiStart&&g.taxi&&!g.afterLanding)return mobile?'手轮转向 · 收油刹车后可驻车':'← → 转向 · I 收油 · 空格刹车 · K 驻车'
  if(g.afterLanding){
    if(s.parking)return '解除驻车后可继续滑行'
    if(Math.abs(a.x)>a.region.width/2+6)return '保持低速 · 沿滑行道返回 P'+(g.stand+1)
    return '保持低速 · 沿黄色标线滑出跑道'
  }
  if(a.journey&&!g.pushed)return '检查驻车制动 · 请求牵引车推出'
  if(g.pushed&&g.taxi)return '手轮转弯 · Q / E 脚舵微调 · 可选辅助滑行'
  if(g.taxi&&a.cold&&a.x< -55)return '沿 A1 滑行 · 可选辅助滑行至跑道'
  if(s.parking)return '驻车制动已设置 · 确认构型后解除'
  if(g.taxi)return '沿黄色引导线转弯 · 对正 '+a.region.runway
  const warn=departureWarning(a)
  if(warn)return warn
  const {v1,vr}=takeoffSpeeds(a)
  if(a.direct&&a.air.ias>=vr)return '到达 VR · 逐渐拉杆，注意抬头惯性'
  if(a.air.ias>=vr)return mobile?'到达 VR · 轻拉杆至 10°':'到达 VR · 按 ↓ 拉杆至 10°'
  if(a.air.ias>=v1)return 'V1 · 准备抬轮'
  if(a.ap.at&&a.ap.thrust==='ARM')return '自动油门预位 · 按 TO/GA 设置起飞推力'
  if(a.throttle<.94&&a.ap.mode!=='TO')return mobile?'按住 油门＋ 加速':'按住 W 加速，或预位自动推力后按 U'
  return '沿中线加速 · 等待 VR '+vr+' kt'
}

export function groundNotice(a){
  const g=a.ground
  if(g.rewind)return '沿原路回退  '+Math.round(g.rewind.meters)+' m'
  const hit=g.strike||g.proximity
  if(hit&&g.strike)return hit.part+'接触'+hit.object+' · 已停稳'
  if(hit&&hit.gap<7&&!g.tug)return hit.part+'距'+hit.object+'约 '+Math.max(0,hit.gap).toFixed(1)+' m'
  if(g.soft>0)return (a.wet?'湿草地':'草地')+' · '+(g.soft>.85?'抓地力降低':'部分机轮离开道面')
  return ''
}
function standInfo(a){
  const side=sideOf(a.region),u=a.x*side
  if(u<225||u>356||side*Math.sin(a.yaw)<.88)return ''
  const target=stands.reduce((best,k)=>Math.abs(k.s-a.s)<Math.abs(best.s-a.s)?k:best)
  if(Math.abs(target.s-a.s)>34)return ''
  const d=apronX-u,delta=(target.s-a.s)*side
  const message=Math.abs(delta)<2?'对中':'向'+(delta>0?'左':'右')+'修正 '+Math.round(Math.abs(delta))+' m'
  return target.id+'  '+(Math.abs(d)<2?'停止':(d<0?'超出 ':'余 ')+Math.round(Math.abs(d))+' m')+' · '+message
}
export function departureHUD(a,hidden){
  const s=a.system,g=a.ground,p=a.ap
  const box=$('departurePanel')
  const visible=a.grounded&&!a.touch&&!hidden
  box.hidden=!visible
  if(!visible)return
  const speed=Math.hypot(a.vs,a.vx)*knots
  const incomplete=s.idle.some((t,i)=>t!==1||!s.feed[i]||s.tank[i]<=0)
  const starting=!g.tug&&(incomplete||s.apu||s.parking&&a.cold&&g.taxi&&!g.afterLanding&&!a.full)
  const canPush=atStand(a)&&!g.rewind&&!g.guide&&speed<.2
  const parked=canPush&&s.parking
  const off=a.journey?.phase==='off'
  const {v1,vr,v2}=takeoffSpeeds(a)
  const stage=g.rewind?'滑行回退':g.strike?'接触停车':off?'已关车':g.tug?'地面牵引':parked?'已到机位':g.rejected?'中断起飞':g.guide?'辅助滑行':starting?'启动检查':g.taxi?(a.launch?.taxiStart?'自由滑行':'地面滑行'):'起飞准备'
  const stop=g.rejected?stopProjection(a):null
  const remaining=Math.max(0,Math.round(a.region.length-nosePosition(a)[1]))
  $('groundPhase').textContent=stage
  $('groundSpeed').textContent='GS '+Math.round(speed)+' kt'
  const info=!g.tug&&!g.guide&&!starting&&standInfo(a)
  const reading=info||(g.tug?'TOW   '+Math.round(g.tug.travel)+' / '+Math.round(g.tug.total)+' m':
    g.guide?'剩余 '+Math.round(g.remaining)+' m  '+(g.afterLanding?'A'+(g.exit+1)+' → P'+(g.stand+1):'A1 → '+a.region.runway):
    g.rejected?'余 '+remaining+' m'+(stop===null?'':' · 估停 '+Math.round(stop)+' m'):
    starting?'APU '+Math.round(s.apuSpeed*100)+'%   HYD '+Math.round(s.hyd*100)+'%':
    g.taxi?(a.launch?.taxiStart&&!g.afterLanding?'P'+(g.stand+1)+'   ':'')+'HDG '+heading(a)+'°   '+a.region.runway:'')
  const data=$('groundData')
  data.className=reading?'':'referenceSpeeds'
  data.textContent=reading||'V1\u202f'+v1+'   VR\u202f'+vr+'   V2\u202f'+v2
  const alert=groundNotice(a),display=$('groundAlert')
  if(display){
    display.hidden=!alert
    display.textContent=alert
    display.className=g.strike?'impact':''
  }
  const rewind=$('rewind')
  if(rewind){
    rewind.hidden=!g.rewind&&(!g.trackBack?.length||!s.parking||g.tug||g.sequence||g.guide||a.journey?.auto||s.reversePower||speed>.1)
    rewind.textContent=g.rewind?'停止回退':'沿原路回退'
  }
  $('engineControls').hidden=!starting||g.rewind||a.journey?.auto===true
  $('departControls').hidden=g.rejected||incomplete||g.taxi
  $('standControls').hidden=!!g.rewind||speed>2||g.rejected||!!g.tug||off||!!a.journey?.auto
  $('rollControls').hidden=speed<25&&!g.rejected
  $('lineup').hidden=!g.afterLanding||Math.abs(a.x)>12||Math.cos(a.yaw)<.985
  $('guideTaxi').hidden=!!g.rewind||!!g.strike||g.soft>0||!g.taxi||incomplete||canPush||parked||!!g.tug||!!a.journey?.auto
  $('guideTaxi').textContent=g.guide?'接管滑行':'辅助滑行至 '+(g.afterLanding?'P'+(g.stand+1):a.region.runway)
  $('push').hidden=!g.tug&&(!canPush||g.sequence||!s.bus)
  $('push').textContent=g.tug?(g.tug.paused?'继续推出':'暂停牵引'):'请求推出'
  $('shutdown').hidden=!parked||off||incomplete
  $('turnControls').hidden=incomplete||!!g.tug||speed>36||s.parking||g.rejected
  const angle=Math.round(g.steer*180/Math.PI)
  $('steerAngle').textContent=(angle===0?'':angle>0?'右 ':'左 ')+Math.abs(angle)+'°'
  $('brakeHeat').textContent=g.temps.map(Math.round).join(' / ')+'°C'
  $('groundMode').textContent=g.rejected?(s.braking?'RTO  ·  BRAKING':'MANUAL BRAKE'):
    g.tug?(g.tug.paused?'HOLD':g.tug.phase.toUpperCase()):s.parking?'PARK BRAKE':g.taxi?(g.afterLanding?'TAXI   /   P'+(g.stand+1):'TAXI   /   '+a.region.runway):
    [...flightModes(a).active.filter(Boolean),p.at&&p.thrust==='ARM'?(a.model==='a380'?'A/THR ARM':'A/T ARM'):'',s.rto?'RTO':''].filter(Boolean).join('  ')||'MANUAL'
  const states={parking:s.parking,rto:s.rto,at:p.at,ga:p.vertical==='TO',battery:s.battery,apu:s.apu,reverse:s.reverse,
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
    if(key==='reverse'){
      el.hidden=!g.rejected
      el.disabled=!s.reverse&&a.vs<reverseCutoff
    }
  }
}

export function climbCue(a){
  if(a.ap.protect)return '低速保护 · 检查推力与俯仰'
  if(a.descent||a.grounded||a.h*feet>8000||a.maxHeight>2500)return ''
  if(a.vh>0&&a.gearTarget&&a.h>5)return '上升率为正 · 按 G 收起起落架'
  if(a.flapTarget>0&&a.h>120&&a.air.ias>(a.flapTarget===20?185:210))return '加速爬升 · 按 F 收小襟翼'
  return ''
}

const phaseLabel={stand:'停机位',start:'启动检查',push:'推出',taxi:'离场滑行',takeoff:'跑道起飞',
  climb:'爬升',cruise:'本场巡航',descend:'下降',approach:'进近',roll:'接地滑跑',return:'返回机位',park:'停靠',off:'关车完成',done:'航程完成'}
export function journeyHUD(a,hidden){
  const g=a.ground,j=a.journey,bar=$('journeyPanel')
  bar.hidden=hidden||(!j&&!g.afterLanding&&!a.touch)
  if(bar.hidden)return
  $('leg').textContent=a.launch?.taxiStart&&j?.phase==='taxi'?'机坪 P'+(g.stand+1):a.route&&j?.phase==='cruise'?'航路巡航':j?phaseLabel[j.phase]:a.touch?'接地':'滑回'
  $('elapsed').textContent=(a.time>=3600?Math.floor(a.time/3600)+'h ':'')+Math.floor(a.time%3600/60)+'′'+String(Math.floor(a.time%60)).padStart(2,'0')+'″'
  $('returnStand').hidden=!canChangeStand(a)
  $('returnStand').textContent='机位 P'+(g.stand+1)+' ⇄'
  const resume=canResumeJourney(a)
  $('tripPilot').hidden=!j||!j.auto&&!resume&&j.phase!=='stand'
  $('tripPilot').textContent=j?.auto?'手动接管':resume?'恢复全程辅助':'全程辅助'
}
