import {byKey,clamp,limits} from './route.js'
import {opens,centreLine,cornerLine,gridRelease,age} from './platoon.js'

// Distances belong to this one fictional route. The prompts and the recap
// refer to the same atlas keys as the signs and paint in the street.
export const points={brake:8,rule:5,skill:2}
export const groups={brake:'辅助制动',rule:'标志与标线',skill:'预判与操控'}
const advice={
 rightOnly:['S65','rightOnly','最右车道右转，本次路线要直行','skill'],
 '禁止驶入':['S4','noEntry','右侧是单行路出口，请直行'],
 '禁止通行':['S3','closed','左侧支路施工封闭'],
 '直行指示':['S48','straight','这里只准直行'],
 '港湾式停靠站':['M12','station','公交停靠区不能接人'],
 '专用时段':['S76','busOnly','公交专用时段，请走普通车道'],
 '白色虚实线':['M10','solid','本侧是实线，不能向左并线'],
 '临近路口':['M27','junction','导向车道内请保持车道'],
 '可变导向车道':['M6','leftOnly','左侧仅限左转，请走直行车道'],
 '潮汐车道':['M7','tidal','左侧亮红叉，禁止驶入'],
 '紧急停车带':['S191','emergency','不能当作行车道使用'],
 '导流线':['M4','gore','沿出口行驶，不能压线返回'],
 '黄色虚实线':['M11','center','本侧黄实线，不能越线'],
 '双黄实线':['M25','center','不能越过中央双黄线'],
 '禁止超车':['S29','noOvertake','窄路保持在本侧行驶'],
 '右侧间距不足':['M26','side','等右侧车辆驶过再并线','skill'],
 '相邻车辆':['M26','side','邻车太近，暂缓变道','skill'],
 '前车占道':['S116','side','右侧有公交车，请保持车道','skill'],
 white:['M10','solid','本侧实线，不能向左并线'],
 solid:['M27','solid','导向车道实线不能跨越'],
 rampSolid:['M31','solid','出口前白实线不能跨越'],
 horn:['S33','noHorn','学校安静区请勿鸣笛'],
 speed:['S38','speed',''],
 minimum:['S60','slow','留意最低限速 60 km/h'],
 kerb:['S31','park','黄实线禁停，请到东门接人'],
 longPark:['S32','noLong','临停等候过久，请驶至接人点','skill'],
 gridStop:['M5','gridStop','不要停在黄色网格内'],
 lateLane:['M6','lateLane','左侧只准左转，已帮你选道','skill'],
 exit:['M34','lateExit','请提前驶入右侧出口车道','skill'],
 tunnel:['M28','express','去快速路请走左侧两条车道','skill'],
 pullout:['S190','bay','请提前靠右进入错车道','skill'],
 pickup:['M3','end','到东门后靠右进入临停区','skill'],
 anticipate:['S116','fastBlind','公交车遮挡视线，应更早减速','skill'],
 yieldPace:['S1','fast','接近双白虚线时减速偏晚','skill'],
 stopSign:['S0','stopBrake','应在双白实线前完全停稳'],
 person:['S64','personBrake','横道上有行人，请停车让行'],
 green:['M5','queueBrake','网格出口受阻，线外等候'],
 redGrid:['S123','redBrake','红灯，请在网格外等候'],
 centreLight:['S123','redBrake','红灯前制动过晚'],
 homeLight:['S123','redBrake','红灯前制动过晚'],
 yield:['S1','yieldBrake','主路有车，请减速让行'],
 passHold:['S190','yieldBrake','靠右等对向车通过'],
 meet:['S2','yieldBrake','窄桥会车，应让对向车先行'],
 prior:['S61','yieldBrake','桥上还有车，请等待'],
 coachLane:['M12','follow','公交车出站，请留出距离'],
 localMerge:['M33','brake','左侧间距不足，暂缓并线'],
 end:['M3','brake','接近临停点，请提前减速']
}
// A restriction only applies at the outer edge of its lane. The same
// lookup handles a blocked lane request and a manual steering intervention.
const boundaries=[
 [94,152,1,'禁止驶入','右侧支路是单行路出口，红底白横杠朝向来车。'],
 [219,278,0,'禁止通行','左侧支路已封闭，沿主街直行。'],
 [332,394,2,'直行指示','圆形箭头指示这里只准直行。'],
 [940,1030,1,'港湾式停靠站','凹进去的区域供公交车停靠，不能开进去接人。',1],
 [1940,2195,0,'潮汐车道','左侧车道上方亮红叉，请保持在开放车道内。',0],
 [3050,3220,1,'紧急停车带','加宽的应急区域不能当普通行车道使用。',1],
 [3892,4030,0,'导流线','进入出口后不能跨导流线切回主路。'],
 [4575,4690,0,'黄色虚实线','本侧是黄实线，不能越过中心线。'],
 [4703,5455,0,'禁止超车','窄路会车时请留在本侧车道。'],
 [5670,5780,0,'双黄实线','两条连续黄线分开对向车流，请勿越线。']
]
export function boundary(s,side,lane){
  return boundaries.find(([a,b,d,,,outer])=>s>=a&&s<=b&&(d===2||d===side)&&(outer==null||lane===outer))
}
const following=['S149','follow','与前车距离过近']
const edge=['M16','edge','偏离行驶路线，已恢复循迹','skill']
const praise={
 stopSign:['S0','okStop','停车让行','已在停止线前停稳'],
 person:['S64','okWalk','礼让行人','行人通过后再起步'],
 green:['M5','okGrid','顺利通过黄网格','出口腾空后再驶入'],
 lateLane:['M6','okLane','选道正确','提前选好了直行车道'],
 exit:['M34','okExit','提前进入出口','在导流区之前完成变道'],
 yield:['S1','okGive','减速让行','已减速通过让行路口'],
 meet:['S2','okMeet','会车让行','已让对向车先过桥'],
 prior:['S61','okBridge','安全会车','已等桥上车辆驶离']
}
const approaching=[
 ['S42','area','区域限速','请将车速控制在 30 km/h 内'],
 ['S23','rightTurn','前方禁止右转','右侧是单行路出口'],
 ['S22','leftTurn','前方禁止左转','左侧支路施工封闭'],
 ['S0','aheadStop','停车让行','双白实线前要完全停稳'],
 ['S117','school','前方学校','减速观察路边的儿童'],
 ['S33','noHorn','禁止鸣笛','前方是学校安静区'],
 ['M22','blind','公交车遮挡','提前松油，留意横道两侧'],
 ['S64','walk','行人过街','停车让行',q=>q.crossing&&q.starts.ped!=null&&q.t-q.starts.ped<8.94],
 ['M12','busReady','公交停靠站','留意站内车辆和进出站行人'],
 ['S76','busTime','公交专用时段','请走普通车道',q=>q.peak],
 ['M5','gridAhead','前方黄色网格','确认出口有空间再驶入'],
 ['M6','variable','可变车道','左侧只准左转，提前选好直行道',q=>q.leftOnly&&q.to===0,1630],
 ['S123','light','前方红灯','留意停车线和前车',q=>!opens(q,'centre'),centreLine],
 ['M7','tide','潮汐车道','红叉下的车道不能进入'],
 ['M33','express','隧道分流','去快速路请走左侧两条车道',q=>q.to>1],
 ['S38','band','快速路限速','60–80 km/h，留意前方车流'],
 ['M14','distance','车距确认','结合路面标记观察车距'],
 ['M34','exit','准备驶离快速路','提前进入右侧出口车道',q=>q.to===0,3670],
 ['S103','turn','向右急弯','减速进入出口匝道'],
 ['S38','speed60','前方限速 60','提前松油减速',q=>q.v*3.6>60,3880],
 ['S38','speed40','前方限速 40','提前松油减速',q=>q.v*3.6>40,4200],
 ['S1','yield','减速让行','注意主路来车，必要时停车'],
 ['S38','speed30','前方限速 30','提前松油减速',q=>q.v*3.6>30,4630],
 ['S29','noOvertake','前方窄路','不要越线超车',q=>!q.passConflict],
 ['S190','pullout','前方有来车','靠右驶入加宽处等候',q=>q.passConflict&&!q.passBay,4720],
 ['S2','meet','会车让行','在桥前让对向车先行',q=>age(q,'narrow')<16.9],
 ['S61','first','桥上有来车','先等对方驶离桥面',q=>q.entered&&age(q,'priority')<9.65],
 ['M25','double','双黄实线','保持在本侧行驶'],
 ['S31','noPark','前方禁停','接人请继续开到东门'],
 ['S123','light','前方红灯','留意等灯车队',q=>!opens(q,'home'),cornerLine],
 ['M3','end','前方接人点','靠右进入东门临停区',null,6387]
].map(([sign,voice,title,text,when,s=byKey[sign].s])=>({sign,voice,title,text,when,s}))

// Messages are immutable. Rewind snapshots can share them without retaining
// a live queue or any DOM/audio objects. Only a second mistake may wait.
function show(q,msg){
 q.feedback={...msg,at:q.t,until:q.t+3}
 q.lastCoach=q.t
}
function publish(q,msg){
 if(q.auto||q.exam&&msg.level!=='bad')return
 const current=q.feedback
 if(current&&current.until>q.t){
   if(msg.level==='ok'||msg.level==='warn'&&current.level==='bad')return
   if(current.level==='bad'&&msg.level==='bad'){
     if(msg.id===current.id)return
     if(msg.group!=='brake'||current.group==='brake'){
       q.pending={...msg,queued:q.t}
       return
     }
     // A late brake takes precedence. Keep the interrupted mistake if
     // the driver had less than one second to read it.
     if(q.t-current.at<1)q.pending={...current,queued:q.t}
   }
 }
 show(q,msg)
}
export function guideDriver(q){
 if(q.auto){q.feedback=q.pending=null;return}
 if(q.feedback&&q.feedback.until<=q.t){
   q.feedback=null
   if(q.pending&&q.t-q.pending.queued<=3.05)show(q,q.pending)
   q.pending=null
 }
 if(q.exam||q.s<2||q.t<q.introUntil)return
 // The first junction can turn green while its exit is still blocked.
 if(q.s>1270&&q.s<1331&&!q.warnedGrid&&opens(q,'queue')&&age(q,'queue')<gridRelease(q)-1.5&&
    !q.feedback&&q.t-q.lastCoach>4){
   q.warnedGrid=true
   publish(q,{level:'warn',sign:'M5',voice:'grid',title:'绿灯也要等',text:'出口仍有车，请在网格外等候'})
   return
 }
 while(q.ahead<approaching.length&&q.s>=approaching[q.ahead].s)q.ahead++
 const next=approaching[q.ahead]
 if(!next||q.feedback||q.t-q.lastCoach<4.6)return
 const left=next.s-q.s
 if(left>clamp(q.v*6+6,36,119)||left<4||next.when&&!next.when(q))return
 q.ahead++
 publish(q,{level:'warn',sign:next.sign,voice:next.voice,title:next.title,text:next.text,
   speed:next.sign==='S38'?limits(next.s):0,distance:Math.round(left),target:next.s})
}
function good(q,id){
 if(id==='person'&&!q.crossing||id==='prior'&&!q.entered||
    id==='lateLane'&&(!q.leftOnly||q.done.solidCentre||q.done['可变导向车道'])||
    id==='yield'&&q.events.some(e=>e.id==='yieldPace'&&!e.ok)||
    id==='green'&&q.done.gridStop||id==='exit'&&q.done.rampSolid)return null
 return praise[id]
}
function warning(q,id,title,braking){
 const [sign,voice,detail,group]=advice[id==='green'&&!opens(q,'queue')?'redGrid':id]||
   (id.startsWith('follow')?following:title==='侧后方来车'?advice['相邻车辆']:edge)
 const speed=id==='speed'?limits(q.s):0
 const text=speed?'当时车速 '+Math.round(q.v*3.6)+' · 限速 '+speed+' km/h':detail
 return {level:'bad',id,sign:speed&&q.s<543?'S42':sign,voice,title:speed?'超速':title,text,speed,group:braking?'brake':group||'rule'}
}
export function note(q,id,ok,title,reason,action=''){
 const key=id==='speed'?'speed'+q.speedZone:
   id==='临近路口'||id==='solid'?'solid'+(q.s<1400?'Bus':'Centre'):
   id==='white'?'白色虚实线':id
 if(q.done[key]){
   // Repeated presses deserve the reason again, never a second charge.
   if(!ok&&(action==='block'||id==='speed'||action==='steer'||id==='horn')&&!q.auto&&q.t-q.lastCoach>=4){
     publish(q,{...warning(q,id,title,false),action})
   }
   return
 }
 q.done[key]=true
 const feedback=!ok?warning(q,id,title,action==='brake'):null
 if(id==='green'&&feedback?.voice==='redBrake'){
   title=feedback.title='黄网格前红灯'
   reason='红灯时在停止线外等候。绿灯亮后也要等到出口腾空。'
 }
 const cost=feedback&&!q.auto?points[feedback.group]:0
 q.events.push({s:q.s,t:q.t,speed:q.v*3.6,auto:q.auto,lane:q.to,id,ok,title,reason,
   cost,group:feedback?.group,sign:feedback?.sign,limit:feedback?.speed,action})
 if(!ok){
   if(!q.auto)q.notices++
   publish(q,{...feedback,action})
 }else if(!q.auto&&!q.exam){
   const response=good(q,id)
   if(response&&q.t-q.lastCoach>4.2){
     const [sign,voice,heading,text]=response
     publish(q,{level:'ok',sign,voice,title:heading,text})
   }
 }
}
export function blocked(q,id,reason,title=id){
 note(q,id,false,title,reason+' 本次操作已被阻止。','block')
}
export function scoreTrip(q){
 const losses={brake:0,rule:0,skill:0}
 for(const e of q.events)if(e.cost&&!e.auto)losses[e.group]+=e.cost
 const total=Object.values(losses).reduce((a,b)=>a+b,0)
 return {losses,score:Math.max(0,100-total),demo:q.autoM>0||q.events.some(e=>e.auto)}
}
