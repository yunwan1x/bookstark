import {takeoffSpeeds} from '../sim/runway.js'
import {feet,knots} from '../sim/aero.js'
import {headingOf,annunciations,approaching,deviation,manualFlare} from '../sim/guidance.js'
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
  direct:['直飞进近点 · DIR','引导飞机飞向本场进近点，下降需单独控制。'],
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
  spoilers:['扰流板 · SPD BRK','预位后，在接地收油时自动升起，减小机翼升力。'],
  flaps:['襟翼 · FLAP','拖动、滚轮或点击选档，改变低速升力与阻力。'],
  yoke:['驾驶盘','左右拖动控制滚转，向下拉抬头，向上推低头。'],
  rto:['中断起飞自动制动 · RTO','预位后，高速起飞滑跑中收回全部油门会触发制动。'],
  apu:['辅助动力装置 · APU','提供地面电源和启动气源。等待转速达到 100%。'],
  parking:['驻车制动','停稳后设置，开始滑行前解除。'],
  startup:['辅助启动','依次接通电源、启动 APU 和四台发动机。再次点击可取消。'],
  idle:['全部慢车','将四台发动机的油门手柄收至慢车位置。'],
  taxi:['辅助滑行','沿黄线开往跑道或返回机位。操作转向、油门或刹车可接管。'],
  journey:['全程辅助','从机位启动，经推出、起飞、绕场和自动进近，滑回机位关车。可以随时手动接管。'],
  stand:['返回机位','在转向停机位前切换 P1 和 P2。出发位置保持不变。'],
  shutdown:['关车','停稳并设置驻车后，关闭四台发动机，接通客舱地面电源。'],
  exitTaxi:['脱离跑道','接地后减速，收妥反推并进入前方可用出口，沿黄色引导线返回机位。'],
  push:['牵引车推出','在机位联接前轮牵引杆。推出中可点按暂停或恢复，脱离前油门锁定。'],
  lineup:['准备起飞','在跑道对正后退出落地滑行，重新检查起飞构型。'],
  belts:['系好安全带 · SEAT BELTS','循环切换关、自动、开。自动档根据驻车、飞行高度和构型点亮全舱标志。'],
  emergency:['应急照明 · EMER LIGHTS','循环切换关、预位、开。预位后遇主电源中断，备用电源点亮撤离路径。'],
  crewEmergency:['乘务应急照明','从客舱强制点亮撤离路径。解除后恢复驾驶舱设定。'],
}
const fmc={
  RTE:['航路页 · RTE','查看或修改目标航向和高度。'],
  PERF:['性能页 · PERF','查看或修改空速与进近参考速度。'],
  PROG:['航程页 · PROG','查看至入口距离和地速，页面只读。'],
  CLR:['清除 · CLR','清空输入行，同时取消尚未执行的修改。'],
  EXEC:['执行 · EXEC','确认暂存的修改，使其生效。'],
  DIR:['直飞 · DIR','暂存直飞本场进近点的指令，按 EXEC 确认。']
}
export function describeControl(a,code){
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
    if(part==='L1'||part==='L2'){
      const field=({RTE:['航向','高度'],PERF:['目标空速','进近参考速度'],PROG:['距离','地速']})[f.page][part==='L1'?0:1]
      return paired('行选键 · '+part,f.page==='PROG'?'进度页只读。':'将输入行的数值写入'+field+'，再按 EXEC。',dark||field)
    }
    const [name,detail]=fmc[part]||['数字 '+part,'在飞管计算机输入行追加数字 '+part+'。']
    return paired(name,detail,dark||(f.input?'输入 '+f.input:f.pending?'修改待执行':''))
  }
  if(key==='ga')return a.grounded?paired('起飞推力 · TO/GA','在跑道对正并预位 A/T 后，指令自动油门增加起飞推力。',dark||(p.mode==='TO'?p.thrust:p.at?'已预位':'等待预位')):
    paired('复飞 · TO/GA','在允许的进近阶段退出着陆并接通复飞爬升引导。',dark||(p.mode==='GA'?'已接通':''))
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
  if(key==='upperLight')return paired('上层照明 · '+lights[i],'调节上层商务舱灯带和内梯照明，乘务呼叫与前舱共用。',servicePower(a)?lights[c.upperLight]:'断电')
  if(key==='lighting')return paired(zones[Math.floor(i/4)]+'照明 · '+lights[i%4],'设置本区的顶灯和环境照明。其他区域保持原档位。',servicePower(a)?lights[c.levels[Math.floor(i/4)]]:'断电')
  const states={
    disconnect:p.cmd||p.at||a.ground.guide||a.ground.rollout?'可接管':'手动',fd:on(p.fd),at:p.at?(p.thrust||'速度控制'):'未接通',cmd:on(p.cmd),
    app:p.mode!=='APP'?'未预位':p.gs?'下滑道已捕获':p.loc?'航向道已捕获':'已预位',
    hdg:p.heading+'°',alt:p.altitude+' 英尺',vs:p.vs+' 英尺/分',direct:on(p.mode==='DIR'),
    battery:on(s.battery),gen:on(s.gen),hydPump:on(s.hydPump)+' · '+percent(s.hyd),
    landing:on(s.landing),beacon:on(s.beacon),nav:on(s.nav),
    reverse:s.reverse?'展开 '+percent(s.reversePower):s.reversePower?'收回中':'已收回',
    linked:s.linked?'联动':'独立',autobrake:s.rto?'中断起飞':s.autobrake?s.autobrake+' 档':'关',
    brake:s.parking?'驻车中':a.brake?'制动中':'已松开',gear:a.gear===a.gearTarget?a.gearTarget?'已放下':'已收起':a.gearTarget?'放下中':'收起中',
    spoilers:s.spoiler>0?'展开 '+percent(s.spoiler):s.spoilerArm?'已预位':'未预位',
    flaps:Math.round(a.flaps)+'° · 目标 '+a.flapTarget+'°',yoke:a.direct?'手动配平':'姿态辅助',
    rto:s.rto?'已预位':'关',apu:percent(s.apuSpeed),parking:s.parking?'已设置':'已解除',
    startup:a.ground.sequence?'启动中':'',taxi:a.ground.guide?'引导中':'',
    belts:beltModes[c.belts]+' · '+(seatBelts(a)?'亮':'灭'),
    emergency:emergencyStatus(a),crewEmergency:emergencyStatus(a)
  }
  if(key==='app'){
    if(a.grounded)return paired(tools.app[0],'升空后在进近阶段预位航向道和下滑道。',dark||'地面不可用')
    if(p.mode==='APP')return paired(tools.app[0],(p.managed?'辅助着陆已接通。':'')+'再按将退出进近，断开自动驾驶和自动油门。',dark||states.app)
  }
  if(key==='at'&&(p.managed||p.mode==='GA'||p.mode==='TO'))return paired(tools.at[0],'此时按下将同时断开自动驾驶与自动油门。',dark||states.at)
  if(key==='cmd'&&p.cmd)return paired(tools.cmd[0],'再次按下将同时断开自动驾驶与自动油门。',dark||states.cmd)
  const [name,detail]=tools[key]||[]
  if(!name)return null
  const needsPower=['fd','at','cmd','app','hdg','direct','alt','vs','landing','nav','beacon','gen','feed'].includes(key)
  return paired(name,detail,(needsPower&&dark)||states[key]||'')
}

export function describeDisplay(a,key){
  const s=a.system,round=Math.round
  const state=text=>s.bus?text:'航电断电'
  if(key.startsWith('n1-')){
    const i=Number(key.slice(3))
    const on=s.idle[i]>0&&s.feed[i]&&s.tank[i]>0
    return [(i+1)+' 号发动机 · N1','风扇转速占参考转速的百分比。紫线为油门指令，下方为推力。',state(on?
      (21*s.idle[i]+a.spool[i]*79).toFixed(1)+'% · '+round(a.air.engines[i]/1000)+' 千牛':'关车')]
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
    const f=annunciations(a),modes=f.active.map((value,i)=>value||f.armed[i]||'—')
    return ['飞行模式显示 · FMA','从左到右依次是推力、横向和垂直引导。绿色表示已生效，白色表示已预位。',state(modes.join(' / '))]
  }
  if(key==='ias'){
    const v=a.grounded&&!a.touch&&!a.ground.rejected&&a.flaps>=9.99?takeoffSpeeds(a):null
    return ['指示空速 · IAS','白框为空速，单位为节。'+(v?'起飞标记 1、R、2 分别对应决断、抬轮和起飞安全速度。':'刻度每大格 20 节。'),
      state(v?'V1 '+v.v1+' · VR '+v.vr+' · V2 '+v.v2:round(a.air.ias)+' 节')]
  }
  if((key==='glide'||key==='course')&&!approaching(a))key='pfd'
  const readings={
    glide:['下滑偏差 · G/S','紫色方块表示下滑道相对飞机的位置。',round(deviation(a)*feet)+' 英尺'],
    course:['航向道偏差 · LOC','紫色方块表示跑道中线相对飞机的位置。',(a.x<0?'左偏 ':'右偏 ')+Math.abs(a.x).toFixed(1)+' 米'],
    altitude:['海拔高度 · ALT','白框显示海拔高度。姿态仪底部的 RA 则为近地相对高度。',round((a.h+a.region.elevation)*feet)+' 英尺'],
    rate:['垂直速度 · FT/MIN','每分钟高度变化量，正值为爬升，负值为下降。',round(a.vh*60*feet)+' 英尺/分'],
    pfd:['主飞行显示器 · PFD','蓝色为天，棕色为地，黄色标记代表飞机。'+(a.ap.fd&&!a.grounded?
      (manualFlare(a)?'手动拉平阶段只显示紫色横向指引。':'紫色指引线表示目标俯仰和坡度。'):'左侧为空速，右侧为高度。'),round(a.air.ias)+' 节 · '+round((a.h+a.region.elevation)*feet)+' 英尺'],
    nd:['导航显示器 · ND','显示磁航向、地速及跑道方向。',round(headingOf(a))+'° · '+round(Math.hypot(a.vx,a.vs)*knots)+' 节'],
    engines:['发动机指示 · N1','四根柱对应从左至右的四台发动机。下方显示各台推力。',round(a.air.thrust/1000)+' 千牛'],
    status:['系统状态显示','显示起落架、襟翼、油门、制动、马赫数和机重。',(a.mass/1000).toFixed(1)+' 吨'],
    cdu:['飞管计算机 · CDU','使用行选键和数字键输入目标值，按 EXEC 执行。',a.fmc.page],
    progress:['航程与系统监视器','显示距离、地速、油量、液压和供油状态。','只读']
  }
  const entry=readings[key]
  if(entry&&!s.bus)entry[2]='航电断电'
  return entry
}
