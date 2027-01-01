import {trafficPhase,blockedApproach,taxiingArrival,bayStatus} from './departure-traffic.js'
import {configurationSpeed} from './speed-limits.js'
import {radioHeight} from './radio-height.js'
import {surfaceWind} from './wind.js'
import {standbyState,updateStandby} from './standby.js'
import {rainExposure,stepGlass,showerRange} from './rain.js'
import {turnWiper,wiperMarks,wiperIndex} from './wipers.js'
import {conditionAir,overheadInfo,moveOverhead} from './overhead.js'
import {electrical} from './electrical.js'
import {airColumn,clamp,feet} from './aero.js'

// Local training radios are stepped in integer kHz. No transmitter or live
// service is involved. The airfield bulletin is generated from this flight.
export const tuning=(n)=>(n/1000).toFixed(3)
const band=19000,lower=118000
const wrap=(v,n)=>((v%n)+n)%n
export function panelState(a){
  const state={standby:standbyState(a),baro:a?.id==='cruise'?1013:a?.qnh??1013,std:a?.id==='cruise',preset:a?.qnh??1013,range:0,nd:0,n1Page:0,sysPage:0,
    dimPfd:1,dimNd:1,dimSys:1,dimStandby:1,backlight:1,overhead:1,
    dome:0,flood:0,source:0,volume:.55,monitor:false,squelch:true,
    radio:[{active:121900,standby:123450},{active:124850,standby:131100}],
    acknowledged:'',testUntil:-1,rainFilm:rainExposure(a),mist:0,chronometer:0,running:false,
    receive:0,defog:false,windowHeat:!!(a?.h>0&&!a.cold)}
  for(const side of ['L','R']){
    for(const key of ['map','read','shoulder','foot','vent','wiper'])state[key+side]=0
    state['temp'+side]=21
    state['tray'+side]=false
  }
  return state
}

const modes=['地图','全向罗盘','着陆引导'],pages=['综合','燃油','液压与操纵','轮组与制动','大气与载荷','风场剖面']
const pct=n=>Math.round(n*100)+'%'
const binary=['关闭','开启']
const sweep=['停止','间歇','低速','高速']
const brightness={
  dimPfd:'主飞行显示器',dimNd:'导航显示器',dimSys:'发动机与系统屏',
  dimStandby:'备用仪表',backlight:'面板背光',overhead:'顶板'
}
export function alertState(a){
  const s=a.system,d=s.instruments
  if(!s.bus)return ''
  if(a.terrainRisk?.urgent)return 'PULL UP'
  if(a.warning)return a.warning
  if(!a.grounded&&a.vh<0&&radioHeight(a)<110&&a.gear<.99)return 'GEAR'
  if(s.overhead.altitude*feet>10000)return 'CAB ALT'
  if(blockedApproach(a))return 'RWY OCC'
  if(a.grounded&&a.taxiConflict)return 'TRAFFIC'
  if(d.speedWarning)return d.speedWarning
  if(d.testUntil>a.time)return 'TEST'
  if(a.terrainRisk)return 'TERRAIN'
  if(!s.hydPump||s.hyd<.33)return 'HYD'
  if(!a.grounded&&s.feed.some((f,i)=>!f||!s.tank[i]))return 'FUEL'
  if(!a.grounded&&!s.overhead.active.includes(true))return 'PACK'
  if(a.ground.brakesHot)return 'BRK HOT'
  return ''
}
// Simplified priority classes shared by both glare shields. Only a
// deliberate lamp test illuminates both lenses at the same time.
const cautions=new Set(['TRAFFIC','TERRAIN','HYD','FUEL','PACK','BRK HOT'])
export function masterLamps(a){
  const message=alertState(a),test=message==='TEST'
  const caution=cautions.has(message),ack=a.system.instruments.acknowledged===message
  const flash=test||!!message&&!ack&&a.time%1<.6
  return {message,red:flash&&!caution,amber:flash&&(test||caution)}
}
export const timerText=t=>[Math.floor(t/60)%100,Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':')
export function receiveReport(a){
  const d=a.system.instruments
  if(!a.system.bus||!d.monitor)return '监听已关闭'
  if(d.source===2)return '内话 · '+(a.system.cabin.calls.some(Boolean)?'客舱呼叫中':'线路接通')
  const radio=d.radio[d.source],channel='VHF '+(d.source+1)+' · '+tuning(radio.active)
  if(radio.active!==121900&&radio.active!==124850)return channel+(d.squelch?' · 静噪':' · 空频')
  let traffic=''
  if(radio.active===121900&&(a.grounded||blockedApproach(a))&&a.taxiTraffic?.length){
    const t=a.taxiTraffic.find(t=>t.id===a.taxiConflict)??a.taxiTraffic.find(t=>!t.clear)
    const arrival=taxiingArrival(a)
    if(arrival)traffic=' · '+arrival.id+' '+bayStatus(arrival)
    if(t&&t!==arrival){
      const onTaxiway=['taxi','hold','yield'].includes(t.phase)
      traffic+=' · '+(onTaxiway?'B 滑行道 ':'')+t.id+' '+trafficPhase[t.phase]+(t.exit?' '+t.exit.id:'')+
        (t.phase==='taxi'?' '+Math.round(t.speed*1.94384)+' kt':'')
    }
  }
  const {head,cross}=surfaceWind(a)
  const detail=radio.active===121900?'跑道 '+a.region.runway+' · '+(a.wet?'道面湿滑 · 雨中能见度约 '+showerRange/1000+' km':'道面干燥'):
    (head<0?'顺风 ':'逆风 ')+Math.round(Math.abs(head)*1.94384)+' kt · 侧风 '+Math.round(cross*1.94384)+' kt'
  return channel+' · '+a.region.airport+' 模拟通报 · '+detail+(a.gust?' · 低空阵风增量 '+Math.round(a.gust*1.94384)+' kt':'')+' · QNH '+(a.qnh??1013)+' hPa · 气温 '+Math.round(airColumn(a,a.region.elevation).temperature-273.15)+' °C'+traffic
}
// [Chinese label, interaction, current value]. The three-dimensional panel and
// keyboard / touch controls all use the same state and transition functions.
export function panelInfo(a,key){
  const d=a.system.instruments,s=a.system
  const extra=overheadInfo(a,key)
  if(extra)return extra
  const info=(name,what,value)=>[name,what,String(value)]
  if(brightness[key])return info(brightness[key]+'亮度','滚轮、拖动或点击两侧调光。',pct(d[key]))
  const side=key.slice(-1),part=key.slice(0,-1)
  const seat=side==='L'?'机长':'副驾驶'
  if(side==='L'||side==='R'){
    const heat='座位附近模拟温度 '+d['temp'+side].toFixed(1)+' °C。'
    const aux={
      shoulder:['肩部加热',heat],foot:['脚部加热',heat],vent:['通风量',heat],
      map:['地图灯','调节该座仪表边的局部照明。'],read:['阅读灯','调节该侧顶缘的阅读照明。']
    }
    if(aux[part])return info(seat+aux[part][0],aux[part][1]+' 滚轮或拖动调整。',pct(d[key]))
    if(part==='taskLamp')return info(seat+'阅读灯开关','按灯罩切换，READ 旋钮可连续调节。',pct(d['read'+side]))
    if(part==='tray')return info(seat+'折叠桌','停稳后可拉出或收回。滑行前自动收起。',d[key]?'已展开':'已收起')
    if(part==='wiper'){
      const mode=d[key],motor=s.wiperDrive?.motors[side==='L'?0:1]
      const status=!s.bus?'失电停转':!mode&&motor?.phase?'回位中':sweep[mode]
      const marks=wiperMarks(a.model),detent=marks[wiperIndex(a.model,mode)]??'INT'
      const selected='选定 '+detent+'。'
      const detail=selected+marks.join(' · ')+'。上拖或点右侧加挡，下拖或点左侧减挡。'
      return [seat+'风挡雨刷',detail,status,selected]
    }
  }
  if(/^radio[12](MHz|KHz|Swap)$/.test(key)){
    const i=+key[5]-1,r=d.radio[i],mode=key.slice(6)
    return info('无线电 '+(i+1)+' · '+({MHz:'兆赫粗调',KHz:'25 千赫微调',Swap:'主备互换'})[mode],
      mode==='Swap'?'换用备用频率。仅接收本地模拟通报。':'滚轮、左右点击或拖动可修改备用频率。',
      tuning(r.active)+' / '+tuning(r.standby))
  }
  const m=alertState(a)
  switch(key){
    case 'trim':return info('俯仰配平','切到手动配平后，用滚轮或拖动调节配平角。',a.direct&&!a.ap.cmd?(a.trim*180/Math.PI).toFixed(1)+'°':'自动')
    case 'baro':return info('气压基准 · BARO',d.std?'预选当地气压，按 STD 切回。':'调整气压高度，雷达高度不变。',(d.std?'预选 ':'QNH ')+(d.std?d.preset:d.baro)+' hPa')
    case 'std':return info('标准气压 · STD','在标准气压与当地气压之间切换。',d.std?'STD · 预选 '+d.preset+' hPa':'QNH '+d.baro+' hPa')
    case 'range':return info('导航范围 · RANGE','调节机场图或空中导航显示比例。',d.range?a.grounded&&!d.nd?100*2**(d.range-1)+' m':[0,3,6,10,20,40][d.range]+' NM':'自动')
    case 'nd':return info('导航方式 · ND','切换地图、全向罗盘与着陆引导。',modes[d.nd])
    case 'sysPage':return info('系统页 · SYS','轮流查看综合、燃油、液压操纵、轮组、大气数据和风场剖面。',pages[d.sysPage])
    case 'n1Page':return info('发动机页 · ENG','切换风扇转速和发动机明细。',d.n1Page?'明细':'转速')
    case 'dome':return info('驾驶舱顶灯','调整驾驶舱整体照明。',pct(d.dome))
    case 'flood':return info('仪表板泛光灯','调节遮光罩下方的暖色泛光。',pct(d.flood))
    case 'defog':
    case 'windowHeat':{
      const fan=key==='defog',g=d.glassClimate
      const name=fan?'风挡除雾':'风挡加热'
      const tip=fan?'向内侧玻璃送风，空调组件供气可加快除雾。':'电热膜逐渐加热玻璃，接近目标温度时自动减小功率。'
      const state=s.bus?binary[+d[key]]:'电源断开'
      if(!g)return info(name,tip,state)
      const air='舱内湿度 '+pct(g.humidity)+' · 露点 '+g.dew.toFixed(1)+' °C'
      const glass='玻璃中央 '+g.pane.toFixed(1)+' °C · 边缘 '+g.edge.toFixed(1)+' °C'
      const load=fan?'风量 '+pct(g.flow):'加热 '+pct(s.bus?g.heat:0)
      return info(name,tip+(fan?air:glass),state+' · '+load+' · 凝雾 '+pct(d.mist))
    }
    case 'warning':return info('主警告 · MASTER','按下确认当前告警，原因消除前保留提示。无告警时执行两秒灯光测试。',!m?'正常':m===d.acknowledged?'已确认 · '+m:m)
    case 'clock':return info('计时器 · CHR','按下启动或暂停，使用 RESET 清零。',timerText(d.chronometer))
    case 'reset':return info('计时器复位','停止本次计时并将读数清零。',timerText(d.chronometer))
    case 'source':return info('音源选择 · MIC','选择 1、2 号接收机或内话。无线电为离线模拟。',['VHF 1','VHF 2','内话'][d.source])
    case 'volume':return info('监听音量','调整无线电和内话测试音量。',pct(d.volume))
    case 'squelch':return info('静噪 · SQ','静噪开启时滤掉空频道底噪。',binary[+d.squelch])
    case 'monitor':return info('通讯监听 · RX','121.900 接收模拟跑道通报，124.850 接收风况。',receiveReport(a))
    case 'handset':return info('机内通话手柄','摘机接入内话，再按一次挂机。',d.monitor&&d.source===2?receiveReport(a):'已挂机')
    case 'check':return info('内话与无线电自检','触发本地提示音并查看当前模拟通报。',receiveReport(a))
  }
}

export function movePanel(a,key,amount=1){
  if(a.ended||!Number.isFinite(amount)||!amount)return
  const s=a.system,d=s.instruments
  const step=Math.trunc(amount)
  if(overheadInfo(a,key)){
    if(a.ground.tug)return '请等待牵引车撤离'
    const message=moveOverhead(a,key,step)
    if(message)return message
    electrical(a)
    return
  }
  if(key==='trayL'||key==='trayR'){
    if(!d[key]&&(!a.grounded||Math.hypot(a.vs,a.vx)>.5))return '请停稳后再展开折叠桌'
    d[key]=!d[key]
    return
  }
  if(!s.bus)return '航电电源已断开'
  if(key==='taskLampL'||key==='taskLampR'){
    const channel='read'+key.slice(-1)
    d[channel]=d[channel]>0?0:.8
    return
  }
  if(key==='trim'){
    if(!a.direct||a.ap.cmd)return '先切换到手动配平'
    a.trim=clamp(a.trim+step*Math.PI/1800,-Math.PI/30,Math.PI/15)
    return
  }
  if(/^radio[12](MHz|KHz|Swap)$/.test(key)){
    const r=d.radio[+key[5]-1]
    if(key.endsWith('Swap')){
      ;[r.active,r.standby]=[r.standby,r.active]
      if(d.monitor){d.receive++;return receiveReport(a)}
    }else r.standby=lower+wrap(r.standby-lower+step*(key.endsWith('MHz')?1000:25),band)
    return
  }
  if(key==='wiperL'||key==='wiperR'){
    d[key]=turnWiper(a.model,d[key],step)
    return
  }
  const counts={nd:3,range:6,sysPage:pages.length,n1Page:2,source:3}
  if(Object.hasOwn(counts,key)){
    d[key]=wrap(d[key]+step,counts[key])
    if(key==='source'&&d.monitor){d.receive++;return receiveReport(a)}
    return
  }
  if(Object.hasOwn(brightness,key)||/^(map|read|vent|shoulder|foot)[LR]$/.test(key)||['dome','flood','volume'].includes(key)){
    d[key]=clamp(Math.round(d[key]*20+step)/20,brightness[key]?.15:0,brightness[key]?1.25:1)
    if(key==='volume')d.receive++
    return
  }
  switch(key){
    case 'baro':
      if(d.std)d.preset=clamp(d.preset+step,950,1050)
      else d.baro=clamp(d.baro+step,950,1050)
      break
    case 'std':
      if(d.std)d.baro=d.preset
      else {d.preset=d.baro;d.baro=1013}
      d.std=!d.std
      break
    case 'defog':case 'windowHeat':case 'squelch':d[key]=!d[key];break
    case 'monitor':d.monitor=!d.monitor;d.receive++;return receiveReport(a)
    case 'handset':
      d.monitor=!(d.source===2&&d.monitor)
      d.source=2
      d.receive++
      return receiveReport(a)
    case 'check':d.receive++;return '通讯自检 · '+receiveReport(a)
    case 'clock':d.running=!d.running;break
    case 'reset':d.chronometer=0;d.running=false;break
    case 'warning':{
      const alert=alertState(a)
      if(alert){d.acknowledged=alert;d.testUntil=-1;return '主警告已确认 · '+alert}
      d.testUntil=a.time+2;d.acknowledged=''
      return '主警告灯测试'
    }
  }
}
export function stepPanel(a,dt){
  conditionAir(a,dt)
  updateStandby(a,dt)
  const s=a.system,d=s.instruments
  if(a.grounded||!a.air||!s.bus)d.speedWarning=''
  else{
    const limit=configurationSpeed(a)
    d.speedWarning=a.air.ias>limit.max-(d.speedWarning?3:0)?limit.source+' SPD':''
  }
  if(d.running&&s.bus)d.chronometer+=dt
  if(d.acknowledged&&alertState(a)!==d.acknowledged)d.acknowledged=''
  if(!a.grounded||Math.abs(a.vs)+Math.abs(a.vx)>.5)d.trayL=d.trayR=false
  stepGlass(a,dt)
  for(const side of ['L','R']){
    if(!s.bus)continue
    const target=s.overhead.cockpitTemp+3*d['foot'+side]+2*d['shoulder'+side]-4*d['vent'+side]
    d['temp'+side]+=(target-d['temp'+side])*dt*.105
  }
}
