import {supportSpeed,maximumIAS} from '../sim/speed-limits.js'
import {standbySupply} from '../sim/standby.js'
import {flightModes,engineGauge,systemRows,baroAltitude,fuelFlow} from './instruments.js'
import {reverseCutoff,cockpitText} from '../sim/systems.js'
import {takeoffSpeeds} from '../sim/runway.js'
import {feet,knots,baroRate} from '../sim/aero.js'
import {headingOf,headingText,annunciations,approaching,deviation,manualFlare} from '../sim/guidance.js'
import {announcements,announcementNames,recommendedPA,beltModes,emergencyStatus,seatBelts,servicePower,zones,lights} from '../sim/cabin.js'

const on=v=>v?'已开启':'已关闭'
const percent=v=>Math.round(v*100)+'%'
const paired=(name,detail,value)=>[name,detail,value]
const knobs={
  speed:['指示空速 · IAS','设定自动油门的目标空速。',' 节'],
  heading:['预选航向 · HDG','设定磁航向，按 HDG 请求跟踪。','°'],
  altitude:['预选高度 · ALT','预选海拔高度，按 ALT 请求改变高度。',' 英尺'],
  vs:['垂直速度 · V/S','正值为爬升，负值为下降。',' 英尺/分'],
  brightness:['仪表亮度 · DISPLAYS','调节驾驶舱显示器和面板亮度。','']
}
const tools={
  fd:['飞行指引仪 · F/D','在主飞行显示器上显示俯仰与横滚指令。'],
  at:['自动油门 · A/T','地面预位起飞推力，空中调节推力以跟踪速度。'],
  cmd:['自动驾驶 · CMD','接通当前飞行引导。操作驾驶盘可手动接管。'],
  app:['进近模式 · APP','预位航向道和下滑道。自动拉平需另选「辅助着陆」。'],
  hdg:['航向选择 · HDG','跟踪所选航向。仅开飞行指引时需要手动跟随。'],
  direct:['直飞进近点 · DIR','引导飞机飞向目的地进近点，下降需单独控制。'],
  alt:['高度模式 · ALT','引导飞机接近预选高度，然后保持。'],
  vs:['垂直速度模式 · V/S','以选择的升降率飞行，接近目标高度后截获。'],
  disconnect:['驾驶盘断开按钮 · DISC','在本模拟器中同时退出自动驾驶、自动油门及地面方向辅助。'],
  manual:['断开自动控制 · DISC','断开自动驾驶、自动油门和滑行方向辅助。'],
  battery:['蓄电池 · BATTERY','接通或切断电池。发电机或辅助动力装置也能供电。'],
  gen:['发电机汇流条 · GEN BUS','允许运转中的发动机发电机向机载系统供电。'],
  hydPump:['液压泵 · HYD PUMP','为起落架、襟翼、制动和部分舵面提供液压。'],
  landing:['着陆灯 · LANDING','控制机翼根部和前起落架的白色照明。'],
  nav:['航行灯 · NAV','控制左红、右绿和机尾白灯，指示飞机方位。'],
  beacon:['防撞信标 · BEACON','控制机身上、下方的红色闪光灯。'],
  reverse:['反推 · REV','收油后在接地或中断起飞滑跑中使用，帮助减速。'],
  linked:['油门联动 · LINK','解除联动后，可分别拖动四台发动机的推力手柄。'],
  autobrake:['自动刹车 · A/B','切换着陆自动制动档位，手动制动会解除自动档。'],
  brake:['保持刹车 · BRAKE','主轮着地后持续制动，再按一次松开。'],
  gear:['起落架 · GEAR','收起或放下轮组。地面及近地时锁定。'],
  spoilers:['扰流板 · SPD BRK','点击预位接地升起。空中下拉或按 D 依次选半档、全档和收回。'],
  flaps:['襟翼 · FLAP','拖动、滚轮或点击选档，改变低速升力与阻力。'],
  yoke:['驾驶盘','左右拖动控制滚转，向下拉抬头，向上推低头。'],
  rto:['中断起飞自动制动 · RTO','预位后，高速起飞滑跑中收回全部油门会触发制动。'],
  apu:['辅助动力装置 · APU','提供地面电源和启动气源。等待转速达到 100%。'],
  parking:['驻车制动','停稳后设置，开始滑行前解除。'],
  startup:['辅助启动','依次接通电源、启动 APU 和四台发动机。再次点击可取消。'],
  idle:['全部慢车','将四台发动机的油门手柄收至慢车位置。'],
  taxi:['辅助滑行','沿黄线开往跑道或返回机位。操作转向、油门或刹车可接管。'],
  journey:['全程辅助','从机位启动，经推出、起飞、巡航和自动进近，滑至机位关车。按 X 接管，跨场飞行中可在姿态稳定后恢复。'],
  stand:['返回机位','在转向停机位前，依次切换 P1 至 P6 中仍可到达的机位。出发位置保持不变。'],
  shutdown:['关车','停稳并设置驻车后，关闭四台发动机，接通客舱地面电源。'],
  exitTaxi:['脱离跑道','接地后减速，收妥反推并进入前方可用出口，沿黄色引导线返回机位。'],
  push:['牵引车推出','在机位联接前轮牵引杆。推出中可点按暂停或恢复，脱离前油门锁定。'],
  lineup:['准备起飞','在跑道对正后退出落地滑行，重新检查起飞构型。'],
  belts:['系好安全带 · SEAT BELTS','循环切换关、自动、开。自动档根据驻车、飞行高度和构型点亮全舱标志。'],
  emergency:['应急照明 · EMER LIGHTS','循环切换关、预位、开。预位后遇主电源中断，备用电源点亮撤离路径。'],
  crewEmergency:['乘务应急照明','从客舱强制点亮撤离路径。解除后恢复驾驶舱设定。'],
}
const fmc={
  PREV:['上一页 · PREV','切换到上一页，取消尚未执行的修改。'],
  NEXT:['下一页 · NEXT','切换到下一页，取消尚未执行的修改。'],
  RTE:['航路页 · RTE','用 L1 选航向，L2 选高度。输入字母与数字组成的航班号后，按 L3 和 EXEC 确认。'],
  PERF:['性能页 · PERF','查看或修改空速与进近参考速度。'],
  PROG:['航程页 · PROG','查看到跑道入口的距离、地速和剩油。预计时长按当前接近速度估算，地面或远离入口时不显示。'],
  NAV:['导航参考页 · NAV','查看到目的地跑道入口的磁方位和距离，对照当前地面航迹及跑道磁航向。'],
  POS:['位置参考页 · POS','查看当前位置经纬度和相对海平面的几何高度。'],
  FUEL:['燃油参考页 · FUEL','显示剩油、四发瞬时总耗油率、总重和无油重量。续航按当前流量估算，未扣除备份油。'],
  TO:['起飞参考页 · T/O','显示模拟起飞速度 V1、VR、V2。须在地面放妥起飞襟翼，速度随重量、襟翼及道面变化。'],
  DEL:['回删 · DEL','删除输入行末位。要删除已存航班号，在空输入行按 DEL，再在 RTE 页按 L3、EXEC。'],
  CLR:['清除 · CLR','清空输入行，同时取消尚未执行的修改。'],
  EXEC:['执行 · EXEC','确认暂存的修改，使其生效。'],
  DIR:['直飞 · DIR','暂存直飞目的地进近点的指令，按 EXEC 确认。']
}
export function describeControl(a,code){
  const result=controlText(a,code)
  if(!result||a.model!=='a380')return result
  if(code==='reverse')return paired('内侧反推 · REV 2·3','接地或中断起飞后收油，仅 2、3 号发动机反推，1、4 号保持慢车。',result[2])
  return result.map(s=>cockpitText(a,s))
}
function controlText(a,code){
  const [key,part]=code.split(':'),i=Number(part),s=a.system,p=a.ap,c=s.cabin
  const dark=!s.bus?'航电断电':''
  if(key==='dial'){
    const [name,detail,unit]=knobs[part]
    return paired(name,detail+' 滚轮、拖动或点击左右两侧微调。',part==='brightness'?percent(s.lamps):dark||p[part]+unit)
  }
  if(key==='feed')return paired((i+1)+' 号供油泵 · PUMP '+(i+1),'控制对应发动机的供油。',on(s.feed[i])+' · '+(s.tank[i]/1000).toFixed(1)+' 吨')
  if(key==='power')return paired((i+1)+' 号发动机油门','向前推增加推力，向后拉减小推力。',percent(s.levers[i])+(s.linked?' · 联动':' · 独立'))
  if(key==='engine')return paired((i+1)+' 号发动机 · E'+(i+1),'驻车且 APU 就绪后可单独启动。再次点击关车。',!s.feed[i]||!s.tank[i]?'供油中断':s.start[i]?'启动 '+percent(s.idle[i]):s.idle[i]?'运转中':'已关车')
  if(key==='fmc'){
    const f=a.fmc
    if(/^L[123]$/.test(part)){
      const fields={RTE:['航向','高度','航班号'],PERF:['目标空速','进近参考速度','总重'],
        PROG:['距离','地速','剩油'],NAV:['跑道入口磁方位','地面航迹','跑道磁航向'],
        POS:['纬度','经度','海拔高度'],FUEL:['剩油','总重','估计续航'],TO:['决断速度','抬轮速度','安全速度']}
      const field=fields[f.page][Number(part[1])-1]
      const editable=f.page==='RTE'||f.page==='PERF'&&part!=='L3'
      const detail=!editable?field+'仅供查看。':part==='L3'?
        '暂存输入行中的航班号，按 EXEC 写入本次飞行。航班号须含字母和数字，最多 8 位。':
        '暂存'+field+'，按 EXEC 确认。输入行为空时复制当前值。'
      return paired('行选键 · '+part,detail,dark||field)
    }
    if(/^[A-Z]$/.test(part))return paired('字母键 · '+part,'在输入行追加字母 '+part+'。航班号用 RTE 页的 L3 暂存，再按 EXEC 确认。',dark||f.input||'航班号')
    const [name,detail]=fmc[part]||['数字 '+part,'在飞管计算机输入行追加数字 '+part+'。']
    return paired(name,detail,dark||(f.input?'输入 '+f.input:f.pending?'修改待执行':f.deleting?'待删除':''))
  }
  if(key==='ga')return a.grounded?paired('起飞推力 · TO/GA','在跑道对正并预位 A/T 后，指令自动油门增加起飞推力。',dark||(p.vertical==='TO'?p.thrust:p.at?'已预位':'等待预位')):
    paired('复飞 · TO/GA','在允许的进近阶段退出着陆并接通复飞爬升引导。',dark||(p.vertical==='GA'?'已接通':''))
  if(key==='pa'){
    const n=part===undefined?recommendedPA(a):i
    return paired('旅客广播 · '+announcementNames[n]+' / PA','提示音和全舱字幕。“'+announcements[n]+'”',!servicePower(a)?'断电':c.remaining?'广播中':'全舱')
  }
  if(key==='call'){
    const pending=c.calls.filter(Boolean).length
    return paired('呼叫'+(zones[i]||'全舱')+'乘务员 · CALL','在「客舱 → 乘务面板」应答，确认后本区指示熄灭。',!servicePower(a)?'断电':
      i===3?'待应答 '+pending+'/3':c.calls[i]?'等待应答':'待命')
  }
  if(key==='ack')return paired(zones[i]+'乘务应答','确认收到驾驶舱呼叫，并清除本区提示。',c.calls[i]?'等待应答':'未呼叫')
  if(key==='upperLight')return paired('上层照明 · '+lights[i],a.model==='a380'?'调节上层商务与经济舱、内梯照明，乘务呼叫分别对应前、中、后舱。':'调节上层商务舱灯带和内梯照明，乘务呼叫与前舱共用。',servicePower(a)?lights[c.upperLight]:'断电')
  if(key==='lighting')return paired(zones[Math.floor(i/4)]+'照明 · '+lights[i%4],'设置本区的顶灯和环境照明。其他区域保持原档位。',servicePower(a)?lights[c.levels[Math.floor(i/4)]]:'断电')
  const states={
    disconnect:p.cmd||p.at||a.ground.guide||a.ground.rollout?'可接管':'手动',fd:on(p.fd),at:p.at?(p.thrust||'速度控制'):'未接通',cmd:on(p.cmd),
    app:p.mode!=='APP'?'未预位':p.gs?'下滑道已捕获':p.loc?'航向道已捕获':'已预位',
    hdg:headingText(p.heading)+'°',alt:p.altitude+' 英尺',vs:p.vs+' 英尺/分',direct:on(annunciations(a).active[1]==='DIR'),
    battery:on(s.battery),gen:on(s.gen),hydPump:on(s.hydPump)+' · '+percent(s.hyd),
    landing:on(s.landing),beacon:on(s.beacon),nav:on(s.nav),
    reverse:s.reverse?'展开 '+percent(s.reversePower):s.reversePower?'收回中':a.grounded&&(a.touch||a.ground.rejected)&&a.vs<reverseCutoff?'低速锁定':'已收回',
    linked:s.linked?'联动':'独立',autobrake:s.rto?'中断起飞':s.autobrake?s.autobrake+' 档':'关',
    brake:s.parking?'驻车中':a.brake?'制动中':'已松开',gear:a.gear===a.gearTarget?a.gearTarget?'已放下':'已收起':a.gearTarget?'放下中':'收起中',
    spoilers:s.spoiler>0?'展开 '+percent(s.spoiler):s.spoilerArm?'已预位':'未预位',
    flaps:Math.round(a.flaps)+'° · 目标 '+a.flapTarget+'°',yoke:a.direct?'手动配平':'姿态辅助',
    rto:s.rto?'已预位':'关',apu:s.apu?(s.apuSpeed===1?'供气就绪':'启动中 · '+percent(s.apuSpeed)):s.apuSpeed?'停机中 · '+percent(s.apuSpeed):'已关闭',parking:s.parking?'已设置':'已解除',
    startup:a.ground.sequence?'启动中':'',taxi:a.ground.guide?'引导中':'',
    belts:beltModes[c.belts]+' · '+(seatBelts(a)?'亮':'灭'),
    emergency:emergencyStatus(a),crewEmergency:emergencyStatus(a)
  }
  if(!s.bus&&['gen','landing','nav','beacon','hydPump'].includes(key))
    return paired(...tools[key],on(s[key])+' · 航电断电')
  if(s.bus&&(!s.hydPump||s.hyd<.35)&&['cmd','at'].includes(key))
    return paired(...tools[key],'液压不足 · 暂不可接通')
  if(!s.hyd&&key==='gear'&&a.gear!==a.gearTarget)
    return paired(...tools.gear,'液压不足 · 等待'+(a.gearTarget?'放下':'收起'))
  if(!s.hyd&&key==='flaps'&&a.flaps!==a.flapTarget)
    return paired(...tools.flaps,'液压不足 · '+states.flaps)
  if(key==='app'){
    if(a.grounded)return paired(tools.app[0],'升空后在进近阶段预位航向道和下滑道。',dark||'地面不可用')
    if(p.mode==='APP')return paired(tools.app[0],(p.managed?'辅助着陆已接通。':'')+'再按将退出进近，断开自动驾驶和自动油门。',dark||states.app)
  }
  if(key==='at'&&(p.managed||p.vertical==='GA'||p.vertical==='TO'))return paired(tools.at[0],'此时按下将同时断开自动驾驶与自动油门。',dark||states.at)
  if(key==='cmd'&&p.cmd)return paired(tools.cmd[0],'再次按下将同时断开自动驾驶与自动油门。',dark||states.cmd)
  const [name,detail]=tools[key]||[]
  if(!name)return null
  const needsPower=['fd','at','cmd','app','hdg','direct','alt','vs','landing','nav','beacon','gen','feed'].includes(key)
  return paired(name,detail,(needsPower&&dark)||states[key]||'')
}

export function describeDisplay(a,key){
  const s=a.system,round=Math.round
  const state=text=>s.bus?text:'航电断电'
  const {n1Page,sysPage,nd,std,baro=1013}=s.instruments||{}
  if(key==='attitude'||key==='compass'){
    const source=standbySupply(a)
    const power=source==='OFF'?'已断电':source==='BUS'?'主电源':'备用电池 · 剩余约 '+Math.ceil(s.instruments.standby.seconds/60)+' 分钟'
    return [key==='attitude'?'备用姿态仪':'备用航向仪','空中主电源中断后自动切入独立电池，落地持续断电一分钟后关闭。',power]
  }
  if(key.startsWith('n1-')){
    const i=Number(key.slice(3))
    const {on,n1,reverse}=engineGauge(a,i)
    if(n1Page===1)return [(i+1)+' 号发动机 · 明细','上方为风扇转速百分比，中间为油门手柄开度或反推状态，下方为按当前转速估算的燃油流量。',state((on?reverse||percent(s.levers[i]):'关车')+' · '+n1.toFixed(1)+'% · '+round(fuelFlow(a,i))+' 千克/时')]
    const value=n1.toFixed(1)+'% · '+round(a.air.engines[i]/1000)+' 千牛'
    const info=a.model==='a380'?(i===1||i===2?'内侧发动机可反推。':'外侧发动机无反推。')+'弧形表指示风扇转速百分比，下方为推力。':'风扇转速占参考转速的百分比。紫线为油门指令，下方为推力。'
    return [(i+1)+' 号发动机 · N1',info,state(on?(reverse?reverse+' · ':'')+value:
      n1>.05?(s.windmill[i]>=n1?'关车风车转动 · ':'关车余转 · ')+value:'关车')]
  }
  if(sysPage&&(key==='status'||key.startsWith('system-'))){
    const rows=systemRows(a)
    if(key==='status')return [['','燃油 · FUEL','液压操纵 · F/CTL','轮组 · WHEEL','大气 · AIR DATA','风场 · WIND'][sysPage],
      ['','四个油箱的油泵与存量，下方为总油量和总流量。','查看液压余量、舵面实际偏转和配平角。','查看起落架状态、前轮角度与左右制动温度。','教学页，显示当前位置气流、空气密度与机翼受力。','磁风向和节数按高度排列，箭头表示相对于机头的下风方向。'][sysPage],
      state(rows[0].join(' · '))]
    const i=Number(key.slice(7)),[label,val]=rows[i]
    const desc=sysPage===1?(i<4?['油箱 '+(i+1),'ON 表示油泵接通，余量以吨显示。']:i===4?['总油量','四个油箱的剩余燃油之和。']:['总流量','按四台发动机当前转速估算，每小时消耗的燃油质量。']):
      sysPage===2?[['液压','液压系统可用比例，低于 35% 时指示为琥珀色。'],['副翼','实际横滚操纵量，正值向右。'],['升降舵','实际俯仰操纵量，正值抬头。'],['方向舵','实际偏航操纵量，正值向右。'],['扰流板','实际展开比例。'],['俯仰配平','模拟配平角，单位为度。']][i]:
      sysPage===5?[['地面风','跑道地面磁风向与风速，CALM 表示静风。'],['150 米风','离地 150 米稳态风，不含阵风。'],['300 米风','低空风层顶部的稳态风。'],['当前风','当前位置的风，包含阵风。'],['迎风分量','相对机头，TAIL 表示顺风。'],['侧风分量','相对机头，L 来自左侧，R 来自右侧。']][i]:
      sysPage===4?[['逆风','跑道轴向风，负值为顺风。'],['横风','相对跑道向右为正。'],['垂直气流','空气向上运动为正，区别于飞机升降率。'],['空气密度','由局部静压和温度计算。'],['迎角','机翼相对来流的角度。'],['升重比','升力除以重量，横条以 1 为中心。']][i]:
      [['起落架','DOWN 已放下，UP 已收起，TRANSIT 正在收放。'],['前轮转向','角度为正时前轮向右。'],['左轮制动','左侧实际制动力比例。'],['右轮制动','右侧实际制动力比例。'],['左刹车温度','480°C 以上制动效率开始下降。'],['右刹车温度','480°C 以上制动效率开始下降。']][i]
    return [desc[0]+' · '+label,desc[1],state(val)]
  }
  if(key.startsWith('system-')){
    const rows=[
      ['起落架 · GEAR','DOWN 已放下，UP 已收起，TRANSIT 表示正在收放。',describeControl(a,'gear')[2]],
      ['襟翼 · FLAPS','显示实际放出角度。收放动作需要时间。',describeControl(a,'flaps')[2]],
      ['油门 · THR','四台发动机推力手柄的平均位置。',percent(a.throttle)],
      ['制动 · BRAKE','PARK 表示驻车，RTO 表示预位中断起飞制动，ARM 表示预位着陆制动。',
        s.parking?'驻车':s.rto?'中断起飞':a.brake?'制动中':describeControl(a,'autobrake')[2]],
      ['马赫数 · MACH','真空速与当地音速的比值。',a.air.mach.toFixed(3)],
      ['飞机总质量 · MASS','含机体、载荷及剩余燃油的总质量。',(a.mass/1000).toFixed(1)+' 吨']
    ]
    const [name,text,val]=rows[Number(key.slice(7))]
    return [name,text,state(val)]
  }
  if(key==='fma'){
    const f=flightModes(a)
    const modes=f.active.map((value,i)=>{
      const armed=f.armed[i]
      if(!armed)return value||'—'
      return value?value+'（预位 '+armed+'）':'预位 '+armed
    })
    const roll=f.active.includes('ROLLOUT')?'自动保持跑道中线。操纵方向舵、前轮或差动刹车可接管方向。单独着陆练习中，对称刹车保留方向引导。':
      f.armed.includes('ROLLOUT')?'已预位跑道中线引导，主轮接地后生效。':''
    return ['飞行模式显示 · FMA',roll?roll:a.model==='a380'?'简化三栏依次为推力、垂直和横向引导。绿色表示已生效，青色表示已预位。':'从左到右依次是推力、横向和垂直引导。绿色表示已生效，白色表示已预位。',state(modes.join(' / '))]
  }
  if(key==='ias'){
    const v=a.grounded&&!a.touch&&!a.ground.rejected&&a.flaps>=9.99?takeoffSpeeds(a):null
    return ['指示空速 · IAS','白框为空速，单位为节。'+(v?'起飞标记 1、R、2 分别对应决断、抬轮和起飞安全速度。':'上限按构型和马赫数取小值。下带按当前载重、襟翼和坡度估算平飞所需速度，瞬时失速另看迎角。'),
      state(v?'V1 '+v.v1+' · VR '+v.vr+' · V2 '+v.v2:round(a.air.ias)+' 节 · 约 '+round(supportSpeed(a))+'–'+round(maximumIAS(a))+' 节')]
  }
  if((key==='glide'||key==='course')&&!approaching(a))key='pfd'
  if(key==='nd'&&nd===1)return ['全向罗盘 · ROSE','机头朝上，顶端为当前航向。绿色线表示地面航迹，内圈为半量程。',state(headingText(headingOf(a))+'°')]
  if(key==='nd'&&nd===2)return ['进近罗盘 · ILS','洋红色指针沿跑道方向，中央横移线为航向道偏差，右侧菱形为下滑偏差。',state(approaching(a)?'偏离中线 '+Math.abs(a.x).toFixed(1)+' 米':'未进入进近范围')]
  if(key==='engines'&&n1Page===1)return ['发动机明细','上方为风扇转速，下方为各台发动机估计燃油流量。',state(round(s.tank.reduce((sum,_,i)=>sum+fuelFlow(a,i),0))+' 千克/时')]
  const readings={
    glide:['下滑偏差 · G/S','紫色方块表示下滑道相对飞机的位置。',round(deviation(a)*feet)+' 英尺'],
    course:['航向道偏差 · LOC','紫色方块表示跑道中线相对飞机的位置。',(a.x<0?'左偏 ':'右偏 ')+Math.abs(a.x).toFixed(1)+' 米'],
    altitude:['海拔高度 · ALT','白框按当前气压修正高度，RA 为近地相对高度。气压设定 '+(std?'STD':baro+' hPa')+'。',round(baroAltitude(a))+' 英尺'],
    rate:['垂直速度 · FT/MIN','每分钟气压高度变化量，正值为爬升，负值为下降。',round(baroRate(a)*60*feet)+' 英尺/分'],
    pfd:['主飞行显示器 · PFD','蓝色为天，棕色为地，黄色标记代表飞机。速度带箭头按当前加速度外推 10 秒。手飞时关闭 FD，绿色圆圈显示对地飞行轨迹。'+(a.ap.fd&&!a.grounded?
      (manualFlare(a)?'手动拉平阶段只显示横向指引。':(a.model==='a380'?'绿色':'紫色')+'指引线表示目标俯仰和坡度。'):'左侧为空速，右侧为高度。'),round(a.air.ias)+' 节 · '+round(baroAltitude(a))+' 英尺'],
    nd:['导航显示器 · ND',a.grounded?'机头朝上，白色机标指向前轮，洋红线为滑行辅助路线，青线为牵引路线。':'左下为量程，右下为至跑道入口的水平距离，单位海里。白线指示地面航迹，洋红线指示引导路径。',headingText(headingOf(a))+'° · '+round(Math.hypot(a.vx,a.vs)*knots)+' 节'],
    engines:['发动机指示 · N1',a.model==='a380'?'简化 ECAM 发动机页，四具弧形表从左至右对应四台发动机，仅 2 和 3 号可反推。':'四具圆弧表从左至右对应四台发动机。下方显示推力与燃油流量。',round(a.air.thrust/1000)+' 千牛'],
    status:['系统状态显示','显示起落架、襟翼、油门、制动、马赫数和机重。',(a.mass/1000).toFixed(1)+' 吨'],
    cdu:a.model==='a380'?['飞行管理系统 · FMS','输入目标或航班号后，按行选键暂存，再按 INSERT 确认。',cockpitText(a,a.fmc.page)]:['飞管计算机 · CDU','输入目标或航班号后，按行选键暂存，再按 EXEC 确认。',a.fmc.page],
    progress:['航程与系统监视器','显示距离、地速、油量、液压和供油状态。','只读']
  }
  const entry=readings[key]
  if(entry&&!s.bus)entry[2]='航电断电'
  return entry
}
