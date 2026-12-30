import {radioHeight} from '../sim/radio-height.js'
import {stopProjection} from '../sim/rollout-log.js'
import {nosePosition} from '../sim/taxiways.js'
import {reverseCutoff,leversIdle} from '../sim/systems.js'
import {clamp,feet,knots} from '../sim/aero.js'
import {rad} from '../sim/regions.js'
import {flightModes} from './instruments.js'
import {approaching,deviation,goAroundWarning,rolloutMode} from '../sim/guidance.js'

const $=id=>document.getElementById(id)
const round=Math.round
const distance=x=>Math.abs(x)>1100?(x/1000).toFixed(1)+'\u202fkm':round(x)+'\u202fm'
const side=x=>Math.abs(x)<.5?'中线':(x<0?'左偏 ':'右偏 ')+round(Math.abs(x))+' m'
const lateral=a=>a.x+a.vx*5
export function cues(a,touch){
  const s=a.system,p=a.ap
  if(!s.bus)return '航电断电 · 在顶板接通电源'
  if(s.hyd<.5)return '液压低 · 检查顶板液压泵'
  if(s.feed.includes(false))return '供油中断 · 检查顶板油泵'
  if(a.touch){
    if(!a.grounded)return '接地弹跳 · 暂时离地'
    if(a.vs<reverseCutoff&&!a.ground.exitArmed)return !leversIdle(s)?'收油至慢车 · 使用轮刹减速':'保持制动，等待停稳'
    if(!leversIdle(s))return touch?'请收油至慢车 · 再使用反推':'按 I 收油至慢车 · 检查扰流板和制动'
    if(a.ground.exitArmed)return touch?'减速后自动脱离 · 转向或刹车接管':'减速后自动转出跑道 · 操作方向或刹车可接管'
    if(!a.ground.rollout&&Math.abs(a.crosswind)*knots>=5&&a.vs>=reverseCutoff){
      const stop=s.reverse?'反推中 · 保持制动':a.brake?'保持制动':touch?'点「保持刹车」':'按住空格刹车'
      return stop+(touch?' · 侧风下用左右键保持中线':' · 侧风下用 Q / E 修正方向')
    }
    if(s.reverse)return '反推工作 · '+(a.brake?'保持制动':'同时使用刹车')
    if(s.autobrake)return '自动刹车 '+s.autobrake+' 档 · 可加反推'
    return a.brake?'保持刹车直至停稳':touch?'点「保持刹车」减速，按需开反推':'按住空格刹车 · 按 R 开反推'
  }
  if(p.vertical==='GA'){
    if(a.vh>0&&a.gearTarget)return '复飞爬升 · 按 G 收起起落架'
    if(a.flapTarget===30&&a.air.ias>160)return '复飞爬升 · 按 F 收小襟翼'
    return '正在复飞爬升 · 手动操纵即可接管'
  }
  if(a.missed)return '已退出进近 · 可点重来重新练习'
  if(!a.descent&&!approaching(a))return ''
  if(!a.gearTarget||a.flapTarget!==30)return '确认起落架放下、襟翼 30°'
  if(p.mode==='APP'&&!p.managed){
    if(a.h<20)return 'APP 仅引导进近 · 手动接管并拉平'
    return [p.loc?'LOC 已捕获':'LOC 预位',p.gs?'G/S 已捕获':'G/S 预位',p.cmd?(a.model==='a380'?'AP1':'CMD'):'手动'].join(' · ')
  }
  if(p.managed)return a.h>15.5?'正在跟踪中线与下滑道 · 手动操纵即可接管':(s.autobrake?'自动拉平 · 接地后自动刹车':'自动拉平 · 接地后请手动刹车')
  if(p.cmd)return '自动驾驶已接通 · 选择辅助着陆或手动接管'
  if(a.s>a.region.threshold+1050||a.h<12&&Math.abs(a.x)>23)
    return !goAroundWarning(a)?'接地点不理想 · 可点复飞':'接地点不理想 · 模拟复飞不可用，可重新练习'
  if(a.h<15.5){
    if(a.direct)return '手动配平 · 收油，轻拉杆减小下降率，留意俯仰惯性'
    if(a.pitchTarget>5.5*rad)return '抬头过多 · 轻推回 4° 至 5°'
    if(a.pitchTarget>=4.25*rad)return a.throttle>.01?'松开拉杆 · 继续收油至 0%':'松开拉杆 · 接地后刹车'
    return touch?'收油到底 · 短按拉杆至 4.5°':'按 S 收油 · 短按 ↓ 拉杆至 4.5°'
  }
  if(Math.abs(lateral(a))>7)return '轻向'+(lateral(a)>0?'左':'右')+'修正 · 提前回正'
  if(a.h<33)return '准备拉平 · 离地 50 ft 时收油、轻拉杆'
  if(Math.abs(deviation(a))>8)return deviation(a)>0?'高于下滑道 · 轻推杆':'低于下滑道 · 轻拉杆'
  return '保持对正 · 目标 '+p.vref+' kt · 等待拉平提示'
}
export function landingHUD(a,analysis,focused){
  const s=a.system,p=a.ap,t=a.touch,roll=!!t
  const visible=((a.descent&&!a.missed)||approaching(a)||roll)&&!analysis&&!focused
  $('landingCoach').hidden=!visible
  $('modeLine').hidden=analysis||a.grounded||visible&&!focused||(!p.cmd&&!p.at&&s.bus&&s.hyd>.5&&!s.feed.includes(false))
  $('modeLine').textContent=!s.bus?'电源断开':s.hyd<=.5?'液压低':s.feed.includes(false)?'供油中断':
    [p.cmd?(a.model==='a380'?'AP1':'CMD'):'手动',...flightModes(a).active].filter(Boolean).join('  ')
  if(!visible)return
  $('exitTaxi').hidden=!roll
  $('exitTaxi').textContent=a.ground.exitArmed?'取消自动脱离':'自动脱离至 P'+(a.ground.stand+1)
  $('arrival').textContent=a.region.airport+'  '+a.region.runway
  const remaining=Math.max(0,a.region.length-(roll?nosePosition(a)[1]:a.s))
  const stop=roll?stopProjection(a):null
  $('phase').textContent=roll?(!a.grounded?'接地弹跳':rolloutMode(a)==='active'?'自动对正':'手动方向'):p.vertical==='GA'?'复飞':a.h<15.5?'拉平':p.managed?'辅助着陆':p.mode==='APP'?'APP 引导':p.cmd?p.mode+' · '+p.vertical:a.challenge?'偏航挑战':'手动进近'
  const range=$('arrivalRange')
  range.classList.toggle('short',stop!==null&&stop>remaining)
  range.textContent=stop!==null?'余 '+distance(remaining)+' · 估停 '+distance(stop):a.s<a.region.threshold?'距入口 '+distance(a.region.threshold-a.s):'跑道剩余 '+distance(remaining)
  $('valueA').textContent=roll?'地速  kt':'离地  ft'
  $('valueB').textContent=roll?'滑跑  m':'垂直速度  ft/min'
  $('readingA').textContent=round(roll?Math.hypot(a.vx,a.vs)*knots:radioHeight(a)*feet)
  $('readingB').textContent=round(roll?a.s-t.s:a.vh*feet*60)
  $('localizer').style.setProperty('--deflection',clamp(-a.x*1.45,-48,48)+'%')
  const vs=deviation(a)
  const track=roll?(s.spoiler>.1?'扰流板展开':'扰流板收起'):a.h<15.5?'俯仰指令 '+(a.pitchTarget/rad).toFixed(1)+'°':
    Math.abs(vs)<3?'下滑正常':(vs>0?'偏高 ':'偏低 ')+round(Math.abs(vs)*feet)+' ft'
  $('correction').textContent=side(a.x)+'  ·  '+track
  $('assistLand').textContent=roll?(s.manualBrake?'松开刹车':'保持刹车'):p.cmd?'手动接管':'辅助着陆'
  $('goAround').textContent=roll?(s.reverse?'收反推':'开反推'):'复飞'
  $('assistLand').classList.toggle('current',roll?s.manualBrake:p.cmd)
  $('goAround').classList.toggle('current',s.reverse)
  $('goAround').disabled=roll?!a.grounded||!s.reverse&&a.vs<reverseCutoff:!!goAroundWarning(a)
}
export function landingReport(a){
  const t=a.touch||a.landing
  const success=a.ended==='着陆完成'
  const feedback={
    '中断起飞已停稳':'已在跑道内停稳。可以继续滑行或停机离座。',
    '驶离道面':'轮组越过滑行道边缘。下次降低滑行速度，沿黄色引导线转弯。',
    '持续过载':'载荷持续超出模拟范围。下次减小持续压杆或拉杆的时间。',
    '超出模拟速度范围':'已超出当前亚声速气动模型的适用范围。',
    '超出模拟姿态范围':'极端姿态超出当前模型的计算范围。',
    '机尾擦地':'抬轮时机头仰角过大。下次稍早减小拉杆量。',
    '接地下降率过大':'下次在拉平提示出现时短按拉杆，减小下降率。',
    '接地姿态异常':'接地前回正机翼，按提示保持轻微抬头。',
    '接地偏离中线':'对准中线后，提前向相反方向轻点修正。',
    '滑出跑道侧边':'修正过多，接地后短按方向键保持中线。',
    '偏出跑道接地':'参考横向偏差，进近期间小幅修正方向。',
    '接地过早':'保持下滑道，飞过入口再接地。',
    '未到跑道即接地':'降低下降率，检查油门和下滑偏差。',
    '越过跑道末端':'拉平过早或过久，偏高时可用复飞。',
    '冲出跑道末端':'落地即刹车并开启反推，过晚接地可提前复飞。',
    '起落架未放下':'等待起落架状态显示 DOWN 后再接地。'
  }
  if(!t)return {tip:feedback[a.ended]||'',stats:[]}
  const tip=success?(a.ground.rebounds?'已停稳，但接地弹跳。下次减小接地下降率。':t.rate< -3?'接地偏重，下次尝试短按拉杆减小下降率。':Math.abs(t.x)>8?'已停稳，下次可进一步修正中线偏差。':
    t.s-a.region.threshold>900?'接地点较远，下次减少拉杆时间。':'已在跑道内停稳。'):feedback[a.ended]||''
  const stats=[['接地方式',t.auto?'辅助着陆':t.assisted?'手动接管':'手动'],['接地质量',a.ground.rebounds?'弹跳':t.rate< -3?'偏重':t.power>.02?'带油门接地':t.rate< -2?'较重':'平稳'],['接地速度',round(t.speed)+' kt'],
    ['接地下降率',round(t.rate*feet*60)+' ft/min'],['距入口',round(t.s-a.region.threshold)+' m'],['中线偏差',side(t.x)],
    ['滑跑距离',round((t.rollEnd??a.s)-t.s)+' m'],['剩余跑道',round(Math.max(0,a.region.length-(t.rollEnd??a.s)))+' m']]
  return {tip,stats}
}
