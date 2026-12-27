import {pedestrianGap} from './foot-traffic.js'
import {roadAcceleration} from '../../physics/road-drive.js'
import {pickupDuration,advanceMeeting} from './meeting.js'
import {schoolWalker,observeSchool,schoolClear} from './school-crossing.js'
import {residentCar,updateResident,homeLead} from './street-traffic.js'
import {guideDriver,note,boundary,blocked} from './coach.js'
import {age,platoon,joinFlow,updatePlatoon,gridRelease,cycleSignals,opens,centreLine,aheadOfEgo,passingLimit,homeQueue,cornerLine,updateHome} from './platoon.js'
import {LEN,clamp,rise,throughLane,limits,list,sector,opposite,lanes,pinch} from './route.js'
export const SZ=1/60
export {pickupDuration}
export const target=(s,q)=>s<230?29:s<520?26:s<643?36:s<698?32:s<763?23:s<822?16:
 s<935?31:s<1420?38:s<1710?44:s<1870?32:s<2280?47:s<2340?49:s<2510?58:
 s<3350?76:s<3580?72:s<3740?65:s<3890?57:s<4100?50:s<4420?39:
 s<4510?17:s<4620?34:s<4770?26:s<5015?19:s<5275?28:s<5415?21:s<5670?28:
 s<6160?36:s<6310?26:s<6365?14:8
const thresholds={stop:454,coach:644,ped:771,station:933,queueGate:1078,queue:1141,centreGate:1570,centre:1640,homeGate:5830,home:5900,side:4402,passing:4753,narrow:4861,priority:5290,secondExit:5417}
export const CUES=[
 [0,'↑','榆林巷','沿单行路出发'],[96,'↑','榆林巷','沿主街行驶'],[411,'↑','明珠路','前方支路出口'],
 [541,'↑','明珠路','途经公交站'],[849,'↑','明珠路','保持直行'],[1060,'↑','长青大道','前方路口直行'],
 [1370,'↑','长青大道','沿主路直行'],[1870,'↖','南环快速路','走左侧两车道'],[2330,'↑','南环快速路','前往滨河出口'],
 [3240,'↗','滨河出口','靠右驶离快速路'],[3950,'↗','双桥路','沿匝道下行'],[4310,'↑','双桥路','注意主路来车'],
 [4503,'↑','双桥路','沿河过桥'],[5050,'↑','二号桥','前往滨河街'],[5550,'↑','滨河街','寻找接人位置'],
 [6000,'↑','滨河街','前往东门'],[6240,'↗','滨河街东门','靠边接人']]
export const cue=s=>CUES.findLast(e=>s>=e[0])
export function start(seed=0,auto=false){
 return {s:0,v:0,t:0,seed,auto,off:0,lane:0,from:0,to:0,elapsed:3,dir:0,blink:0,
   slot:!!(seed&1),crossing:!(seed&2),peak:!(seed&4),leftOnly:!(seed&8),entered:!!(seed&16),
   scout:32,scoutV:0,scoutWait:0,tail:-27,tailV:0,tailX:0,busS:755,busV:0,busBrake:true,coachS:994.6,coachV:0,coachBrake:true,starts:{},rounds:{},done:{},events:[],visited:0,flashed:'',flashUntil:0,notices:0,
   stopped:false,stopLook:0,finish:false,eased:0,parked:0,braking:false,gas:false,brake:false,
   minSpeed:0,maxSpeed:0,speedZone:0,speedCap:limits(0),speeding:false,recovered:0,protect:0,autoM:0,
   exam:false,ahead:0,feedback:null,pending:null,lastCoach:-10,introUntil:0,gridWait:0,bayWait:0,platoon:platoon(),homeCars:homeQueue(),resident:residentCar(),passSpeed:0,sideOffset:-35,passBay:false,passConflict:!(seed&1)}
}
export const moment=age
export function past(q,key){return q.starts[key]!==undefined}
export function cleared(q){return opens(q,'queue')&&age(q,'queue')>=gridRelease(q)}
export function passClear(q){return !q.passConflict||moment(q,'passing')>10.8}
export function bridgeFree(q){return moment(q,'narrow')>16.9}
export function secondClear(q){return !q.entered||moment(q,'priority')>9.65}
export function lateral(q){
 let progress=rise(0,2.6,q.elapsed)
 return (q.from+(q.to-q.from)*progress)*3.6*lanes(q.s)+(q.passBay?2.55*rise(4740,4759,q.s)*(1-rise(4779,4800,q.s)):0)+2.25*rise(6300,6360,q.s)
}
// A waiting car builds speed from rest. Hold it half a ramp's travel
// nearer so that it reaches the conflict point at the scheduled time.
const rollOut=(t,duration)=>t>=duration?t:(duration+t*t/duration)/2
export function actorState(q){
 const t=moment(q,'narrow'),u=moment(q,'priority')
 const bridgeCar=5042-(rollOut(t,1.98)-1.4)*6.7
 const free=moment(q,'secondExit')
 const bridge2=q.entered?5400-rollOut(u,1.98)*6.7:5426-(free<3?free*free*1.2:10.8+(free-3)*7.2)
 const time=moment(q,'side'),cross=moment(q,'stop'),passing=moment(q,'passing')
 return {...schoolWalker(q),bridgeCar,bridge2,bridgeSpeed:6.7*clamp(t/1.98),
  secondSpeed:q.entered?6.7*clamp(u/1.98):Math.min(7.2,free*2.4),
  passSpeed:7.3*clamp(passing/1.98),passCar:q.passConflict?4826-rollOut(passing,1.98)*7.3:null,
  sideX:(q.slot?13:5)*7-rollOut(time,2.9)*7,sideWait:time<(q.slot?14.5:6.5),sideSpeed:7*clamp(time/2.9),
  stopX:-76+rollOut(cross,3.6)*8,stopWait:cross<10.8,stopSpeed:8*clamp(cross/3.6),
  overtaking:!q.merged&&q.passS!==undefined?q.passS:null}
}
function say(q,msg,seconds=2.0){q.flashed=msg;q.flashUntil=q.t+seconds}
function protect(q,id,name,text){
 if(!q.done[id]){note(q,id,false,name,text,'brake');q.protect++}
}
function checkLane(q,side){
 const s=q.s,fail=(name,reason)=>({name,reason})
 if(q.elapsed<2.6||q.to===side)return fail('','')
 if(s<623||s>=3800)return fail('当前路段不支持并线','本段处于单车道、匝道或出入口。')
 if(s<862&&side)return fail('前车占道','右侧是停在斑马线前的公交车。')
 if(side&&s>909&&s<1344&&q.coachS-s<18&&q.coachS-s> -24)
   return fail('相邻车辆','公交车正在驶出港湾站，请留出并入空间。')
 if(s>862&&s<1395&&side&&q.peak)return fail('专用时段','公交专用时段内请走普通车道。')
 if(s>1600&&s<1870&&!side&&q.leftOnly)return fail('可变导向车道','本车需要直行，左车道已切换为左转。')
 if((s>1278&&s<1385)||(s>1690&&s<1870))return fail('临近路口','导向车道实线段不可随意跨线。')
 if(s>=1460&&s<1602&&!side)return fail('白色虚实线','本侧是实线。应先核对本侧线型，再找间隙。')
 if(s>=1410&&s<1680&&side===1&&q.sideOffset<12&&q.sideOffset> -Math.max(23,10+(18-q.v)*3.25))return fail('右侧间距不足','邻车正在接近。应看相对速度，不能只看前方有没有空位。')
 if(s>=1550&&s<3920){
   for(const c of q.platoon){
     if((c.branch==='right'?Math.abs(c.offset-side*3.6)>2.55:c.lane!==side)||!side&&q.leftOnly&&c.branch==='left')continue
     const gap=c.s-s
     if(gap<(c.freight?14:10)+Math.max(0,q.v-c.v)*2.5&&gap>(c.freight?-16:-12)-Math.max(0,c.v-q.v)*2.8)
        return fail('相邻车辆','相邻车道前后间距不足，等车流拉开后再变道。')
   }
 }
 if(s>=3150&&!side)return fail('出口准备','本次训练沿固定路线，保留右侧出口。')
 return null
}
function move(q,side){
 q.from=q.to;q.to=side;q.elapsed=0;q.blink=3.25;q.dir=q.to>q.from?1:-1
}
export function requestLane(q,side){
 if(q.finish||q.elapsed<2.6)return
 const s=q.s
 if(s>=4695&&s<4743&&side===1&&!q.passBay){q.passBay=true;q.dir=1;q.blink=3.5;if(!q.exam)say(q,'准备进入错车道');return}
 const wrong=boundary(s,side,q.to)
 if(wrong){blocked(q,wrong[3],wrong[4]);return}
 if(s>=1550&&s<2110){
   const target=q.to+(side?1:-1)
   if(target<0)return
   if(target>throughLane(s)||side&&s>1910&&target>1){
     if(s<1854)blocked(q,'rightOnly','最右车道只允许右转，去滨河街要直行。','右转专用车道')
     else blocked(q,'tunnel','右侧两车道去长青隧道，请靠左进入快速路。','快速路选道')
     return
   }
   side=target
 }
 if(q.v<.4||q.to===side)return
 const why=checkLane(q,side)
 if(!why){move(q,side);return}
 if(['白色虚实线','临近路口','专用时段','右侧间距不足','前车占道','可变导向车道','相邻车辆'].includes(why.name))
   blocked(q,why.name,why.reason)
 else if(why.name)say(q,why.reason||why.name)
}
// The first car runs its own stop at the end of the one-way street. It
// turns away before the training car enters, yielding to cross traffic.
function neighbours(q,dt,person){
 if(q.scout<599&&(q.s>0||q.auto)){
   const stopX=actorState(q).stopX
   const yielding=stopX>-107&&stopX<21
   const waiting=q.scoutWait<1.35||yielding&&q.scout<515
   const pace=q.scout<469?7.53:q.scout<535?5.72:9.36
   const demand=waiting?Math.min(pace,Math.sqrt(4*Math.max(0,511.35-q.scout))):pace
   const v=q.scoutV
   const clear=q.scout<516?pedestrianGap(person,q.scout):Infinity
   q.scoutV=Math.min(clear/dt,clamp(Math.min(demand,Math.sqrt(4*clear)),v-dt*3.15,v+dt*1.82))
   q.scoutBrake=q.scoutV<.1||q.scoutV<v-dt*.66
   if(q.scoutV<.1&&q.scout>=511.25)q.scoutWait+=dt
   q.scout+=dt*q.scoutV
 }
 // A following car in the mirrors anticipates deceleration rather than
 // copying the player's pedals. It holds short of the meeting places.
 let limit=q.s-9
 if(q.resident.aheadOfTail)limit=Math.min(limit,q.resident.s-8.6)
 for(const [from,to,stop] of [[506,537,510],[797,823,801],[1320,1359,1329],[4450,4505,4474],[4700,4855,4688],[4920,5031,4932],[5320,5428,5330]]){
   if(q.s>=from&&q.s<to)limit=Math.min(limit,stop)
 }
 if(q.overtaking&&q.passS<1400)limit=Math.min(limit,q.passS-11)
 if(!q.merged&&q.s>1630&&q.s<1885&&q.sideOffset<0&&q.sideOffset>-34)limit=Math.min(limit,q.s+q.sideOffset-8)
 if(q.s>5410&&!q.entered&&moment(q,'secondExit')<19)limit=Math.min(limit,5326)
 if(q.s>1650&&q.s<1889)limit=Math.min(limit,q.platoon[4].s-7.89)
 if(q.s>1889&&q.tail<4490){
   for(const c of q.platoon)if(c.s<q.s&&c.s>q.tail-1&&Math.abs(c.offset-q.tailX)<2.4&&
     c.branch!=='right'&&(c.lane||!q.leftOnly&&c.s<3930))limit=Math.min(limit,c.s-8)
 }
 const gap=Math.min(limit-q.tail,pedestrianGap(person,q.tail,q.tailX))
 const target=Math.min(limits(q.s)/3.6,Math.sqrt(5*Math.max(0,gap)),Math.max(0,(q.s-q.tail-7)*.62+(q.v-q.tailV)*.46))
 const prev=q.tailV
 q.tailV=clamp(target,q.tailV-4.6*dt,q.tailV+2.12*dt)
 q.tailBrake=q.tailV<.15||q.tailV<prev-dt*.62
 q.tail+=Math.min(q.tailV*dt,Math.max(0,gap))
 const aim=q.expressArrivals?1:0
 q.tailX=3.6*aim*lanes(q.tail)
}
// The first car in the mirror follows the queue through the yellow
// box, then signals and moves right after the far pedestrian crossing.
function passingCar(q,dt,person){
 if(q.s<1060||q.merged)return
 if(q.passS===undefined){
   q.passS=Math.min(q.tail-26,q.s-122)
   q.passSpeed=q.tailV
 }
 // Keep both positions when the leading car leaves the through lane.
 if(!q.overtaking&&q.tail>=1368){
   q.overtaking=true
   const {tail,tailV,tailBrake}=q
   q.tail=q.passS;q.tailV=q.passSpeed;q.tailBrake=q.passBrake
   q.passS=tail;q.passSpeed=tailV;q.passBrake=tailBrake
 }
 const u=q.passS,before=q.passSpeed
 let limit=passingLimit(q),lead=q.platoon.findLast(c=>c.lane===1).v
 if(!q.overtaking){
   lead=q.tailV
   limit=Math.min(limit,q.tail-9.5)
   if(q.tail<1368||!opens(q,'queue')){lead=0;limit=Math.min(limit,1329)}
 }
 if((u<1398||q.to===1||q.off>1)&&u<q.s&&q.s-11<limit){limit=q.s-11;lead=q.v}
 const clear=pedestrianGap(person,u,3.6*rise(1368,1412,u))
 if(clear<limit-u){limit=u+clear;lead=0}
 const gap=Math.max(0,limit-u)
 const pace=u<1368?13.7:q.slot?16:17.7
 const goal=Math.min(pace,Math.sqrt(lead*lead+5*gap),Math.max(0,lead+(gap-before*.82)*.76))
 q.passSpeed=Math.min(gap/dt,clamp(goal,before-dt*4.6,before+dt*2.72))
 q.passBrake=q.passSpeed<.1||q.passSpeed<before-.65*dt
 q.passS+=q.passSpeed*dt
 q.sideOffset=(q.overtaking?q.passS:q.tail)-q.s
}
// Bus 12 brakes to reveal the crossing, then follows into the lay-by
// behind bus 37. It never pulls through a car that has stopped alongside.
function transit(q,dt,person){
 if(!past(q,'coach'))return
 const cleared=q.s>=813&&(!q.crossing||schoolClear(q))
 const stop=cleared?Math.min(978.5,q.s-14):797.6
 const distance=Math.min(stop-q.busS,pedestrianGap(person,q.busS,busLane(person?.s??q.busS),0,true))
 const demand=Math.min(9.7,Math.sqrt(3.8*Math.max(0,distance)))
 const before=q.busV
 q.busV+=clamp(demand-before,-dt*2.6,dt*1.52)
 q.busS+=Math.min(Math.max(distance,0),dt*q.busV)
 if(distance<.01)q.busV=0
 q.busBrake=q.busV<.06||q.busV<before-dt*.38
 if(q.busS>978.42&&q.busV<.12)q.starts.arrived??=q.t
}
// Route 37 closes its doors, signals, checks the running lane and only
// then pulls away. It gives the blind crossing behind route 12 time to clear.
function depart(q,dt,person){
 if(!past(q,'station')||q.coachS>1437)return
 const merging=q.coachS<1028
 const adjacent=q.off>1||q.to===1
 const blocked=adjacent&&q.s>975&&q.s<1030&&q.coachS===994.6
 if(moment(q,'station')<2.65||blocked)return
 let limit=opens(q,'queue')?Infinity:1326.72
 if(adjacent&&q.s>q.coachS)limit=Math.min(limit,q.s-12)
 const clear=person&&q.coachS<1328?pedestrianGap(person,q.coachS,departing(person.s),0,true):Infinity
 const d=Math.min(clear,Math.max(0,limit-q.coachS)),prior=q.coachV
 const goal=Math.min(merging?8.7:q.coachS>=1310?6.34:10.97,Math.sqrt(d*3.42))
 q.coachV=Math.min(d/dt,clamp(goal,prior-2.75*dt,prior+dt*1.78))
 q.coachBrake=q.coachV<.065||q.coachV<prior-dt*.46
 q.coachS+=q.coachV*dt
}
export const departing=s=>3.6+3.43*(1-rise(997,1026,s))
export function busLane(s){return 3.6+3.4*rise(945,977,s)}
// The thresholds are training tolerances. A single continuous episode
// produces one observation. Never ask the driver to speed up into a queue.
function checkPace(q,dt,s,kmh,line){
 const cap=limits(s)
 if(q.speedCap!==cap){
   q.speedCap=cap;q.speedZone++;q.maxSpeed=0;q.speeding=false
 }
 if(kmh>cap+2.5){
   q.maxSpeed+=dt;q.recovered=0
   if(q.maxSpeed>2.2&&!q.speeding){
     q.speeding=true
     note(q,'speed',false,'超速','当时车速 '+Math.round(kmh)+' km/h，本段限速 '+cap+' km/h。进入限速更低的路段前请提前减速。')
   }
 }else{
   q.maxSpeed=0
   if(kmh<=cap)q.recovered+=dt
   if(q.recovered>2)q.speeding=false
 }
 const following=line&&line[0]-s<65&&(line[5]||0)<60/3.6
 if(s>2630&&s<3510&&kmh<58&&!following)q.minSpeed+=dt
 else q.minSpeed=0
 if(q.minSpeed>5.5)note(q,'minimum',false,'低于最低限速','本次通畅路段持续低于 60 km/h。遇到拥堵和紧急情况应优先保证安全。')
}
export function step(q,dt=SZ,onFoot=false,person,profile){
 if(q.finish)return
 q.t+=dt
 if(!onFoot)guideDriver(q)
 for(const [k,s] of Object.entries(thresholds))if(q.s>=s&&q.starts[k]===undefined)q.starts[k]=q.t
 observeSchool(q)
 cycleSignals(q)
 joinFlow(q);updatePlatoon(q,dt,person);updateHome(q,dt,person);depart(q,dt,person)
 neighbours(q,dt,person)
 updateResident(q,dt,person)
 const s=q.s,kmh=q.v*3.6,a=actorState(q)
 q.elapsed+=dt*clamp(q.v/6);q.blink=Math.max(q.elapsed<2.6?.6:0,q.blink-dt)
 if(q.elapsed>=2.6)q.lane=q.to
 if(s>630&&s<1210){
  transit(q,dt,person)
 }
 passingCar(q,dt,person)
 // The viewer is outside a parked car. Let public transport, lights and
 // the other road users run without scoring a manoeuvre or moving the ego.
 if(onFoot)return
 if(!q.manual){
 if(s>=881&&s<1080&&q.peak&&q.to===1&&q.elapsed>=2.6)move(q,0)
 if(s>=1615&&s<1695&&q.leftOnly&&q.to===0&&q.elapsed>=2.6){
   if(q.auto&&q.sideOffset>12){move(q,1)}
   if(s>=1650&&q.to===0&&q.sideOffset>12){
    if(!q.auto)note(q,'lateLane',false,'可变车道选道偏晚','左车道当前只允许左转。请读上方指示，找到安全空隙后提前并入直行车道。循迹已在实线前帮你选道。')
    move(q,1)
   }
 }
 if(s>=1886&&s<2130&&q.to>1&&q.elapsed>=2.6&&!checkLane(q,q.to-1)){
   if(!q.auto&&s>=1960)note(q,'tunnel',false,'快速路选道','外侧两车道通向长青隧道，循迹辅助已帮你提前向左并线。')
   move(q,q.to-1)
 }
 if(s>=2890&&s<3130&&q.to===1&&q.elapsed>=2.6&&q.auto&&!checkLane(q,0))move(q,0)
 if(s>=3310&&s<3780&&q.to===0&&q.elapsed>=2.6&&(q.auto||s>=3700)){
   if(!q.auto)note(q,'exit',false,'出口准备','本次由循迹辅助提前进入出口车道。实际错过出口应继续顺路行驶，不能穿越导流线。')
   move(q,1)
 }
 if(s>=4733&&s<4780&&q.passConflict&&!q.passBay){
  if(!q.auto)note(q,'pullout',false,'错车道','前方有对向车。发现加宽处时可按右变道提前进入，给对方留出位置。循迹辅助已帮你靠右。')
  q.passBay=true;q.dir=1;q.blink=3.6
 }
 }
 // Match the lead car's observation pause in the demonstration. A manual
 // driver can still decide when to move after stopping and yielding.
 const after=q.stopped&&!a.stopWait&&(!q.auto||q.stopLook>=1.35)
 const stops=[
 [511.6,!after,'stopSign','停车让行','八角停字与双白实线前要完全停车观察，确认横向车辆通过后再走。'],
 [801.5,q.crossing&&!schoolClear(q),'person','遮挡处的横道','公交车刹车灯、人行横道预告和遮挡同时出现，提前降低车速并停车让行。'],
 [1330,!cleared(q),'green','出口尚未腾空','绿灯还要看网格后的剩余空间，不能在路口内排队。'],
 [1685,q.leftOnly&&q.to===0&&!q.manual&&q.sideOffset<=12,'merge','并线时机','相邻车尚未离开，保持间距，不要强行挤入。'],
 [centreLine,!opens(q,'centre'),'centreLight','长青大道红灯','在停止线前等候，信号放行后还要确认转向车流与前车动向。'],
 // Reserve a separate gap for each of the two local lanes. A lane
 // change advances with distance, so the first one must be allowed to
 // finish before holding the car for the next merge.
 [1984,q.to>2,'localMerge','隧道前并线','提前离开外侧车道，确认相邻车道有安全间距。'],
 [2048,q.to>1,'localMerge','隧道前并线','等待左侧间距足够再并入快速路方向。'],
 [4476,a.sideWait,'yield','减速让行','双白虚线前观察主路，必要时停车让行。'],
 [4775,!passClear(q),'passHold','错车道等候','让对向车完全驶离窄路，再从加宽处安全驶回。'],
 [4933,!bridgeFree(q),'meet','会车让行','红圈内上行的红箭头指本方向，应该在进入窄桥前让对方先过。'],
 [5333,!secondClear(q),'prior','会车先行','即使享有优先通行权，也应先避开已进入桥面的车辆。'],
 [cornerLine,!opens(q,'home'),'homeLight','滨河街信号','注意前方等灯车队的制动灯，给队尾留出停车距离。'],
 [6400,true,'end','到站制动','临停点已到，请预留制动距离。']
 ]
 const stop=stops.find(([p,test])=>test&&p>=s-.005)
 let line=stop
 if(s<511.6&&q.scout<524){
   const limit=q.scout-7.75
   if(!line||limit<line[0])line=[limit,true,'following','跟车间距','注意前车的刹车灯，在停车线前给前车留出起步空间。',q.scoutV]
 }
 if((q.to===1||q.off>1)&&s>900&&s<1347&&!(q.coachS===994.6&&s>975)&&q.coachS>=s&&q.coachS<1339&&(!line||line[0]>q.coachS-11.34)){
    line=[q.coachS-11.34,true,'coachLane','公交车出站','看公交车的左转灯，与出站的车辆保持间距。',q.coachV]
 }
 const lead=s>5710&&s<6490?homeLead(q):aheadOfEgo(q)
 const followSpace=lead?.oversize?11.29:7.85
 if(lead&&lead.s>s-.1&&(!line||lead.s-followSpace<line[0])){
    line=[lead.s-followSpace,true,'follow'+sector(s).i,'跟车间距','观察队尾制动灯和相对速度，及时松油，避免过晚刹车。',lead.v||0]
 }
 // A car about to clear a junction must not hide a more restrictive
 // stop line. Compare stopping positions, retaining the bumper guard too.
 const bumper=line?Math.max(0,line[0]-s-.025):Infinity
 const guard=7
 if(stop&&line!==stop&&line[0]+(line[5]||0)**2/(2*guard)>=stop[0])line=stop
 if(s>506&&s<=511.61&&q.v===0){q.stopped=true;q.stopLook+=dt}
 let desired=target(s,q)/3.6
 for(let look=5;look<95;look+=5)desired=Math.min(desired,Math.sqrt((target(s+look,q)/3.6)**2+2*1.6*look))
 if(line){
   const speed=line[5]||0
   // Increase time headway as the speed builds up. This is a soft target,
   // separate from the hard bumper clearance used by the collision guard.
   const distance=line[0]-s-.45
   const reserve=.7*speed+2.1*Math.max(0,speed-11)
   desired=Math.min(desired,Math.sqrt(Math.max(0,speed*speed+(distance-reserve)*3.75)))
 }
 let acc=q.auto?clamp((desired-q.v)*3.65,-3.2,2.8):roadAcceleration(q,dt,q.slope||0,q.gas,q.brake,profile)
 if(line&&q.auto&&line[0]-s<1.05&&!(line[5]>.15))acc=-3
 if(q.auto)q.thrust=undefined
 if(!q.auto&&s>6387&&s<=6400&&q.v<.06)q.parked+=dt
 else if(!q.auto)q.parked=0
 if(q.auto&&s>6398&&q.v<.06)q.parked+=dt
 const prev=q.v
 // Ease out the training speed ceiling before the expressway ends. A
 // discontinuous 25.5 -> 14.3 m/s cap took 40 km/h away in a single tick.
 const cap=s<2330?15:25.5-11.2*rise(4140,4350,s)
 q.v=clamp(q.v+dt*acc,0,Math.max(cap,prev-dt*2.85))
 if(q.v>=cap)q.thrust=undefined
 if(line){
  const [p,,key,title,why,speed=0]=line
  // Traffic has already advanced one step. Only the closing velocity
  // consumes the remaining gap. Matching a moving car must not set our
  // speed to zero or cause a spurious minimum-speed penalty.
  const gap=p-s,spare=gap-speed*dt
  if(!q.auto&&q.v>Math.max(.35,speed+.05)&&(q.v*q.v-speed*speed)/(2*guard)+.15>=spare&&p!==1685)protect(q,key,title,why)
  const room=Math.max(0,gap-.025),dv=guard*dt
  if(speed<=.01&&room<=.5*dv*dt){
    if(p===511.6)q.stopped=true
    q.v=0;q.thrust=undefined
  }else{
    // Include this tick's advance at vNext in the stopping distance:
    // vNext*dt + (vNext² - lead²)/(2*guard) <= available space.
    const safe=Math.sqrt(speed*speed+dv*dv+2*guard*room)-dv
    q.v=Math.min(q.v,safe,bumper/dt)
  }
 }
 q.braking=q.v<prev-dt*.96||q.v<.05||q.brake
 if(q.auto)q.autoM+=dt*q.v
 q.s+=dt*q.v
 if(q.passS!==undefined&&!q.merged)q.sideOffset=(q.overtaking?q.passS:q.tail)-q.s
 if(!q.manual)q.off=lateral(q)
 if(q.s>=4020){q.to=q.from=q.lane=0}
 checkPace(q,dt,s,kmh,line)
 if(s>=524)note(q,'stopSign',true,'支路停车','停车观察后通过，区分后面的减速让行路口。')
 if(s>=769)note(q,'anticipate',kmh<=27,'公交车遮挡','到达遮挡前的接近速度为 '+Math.round(kmh)+' km/h。'+(kmh<=27?'给自己留出了观察的时间。':'可以在看到行人前先松油减速。这里是训练观察值，不是法定限速。'))
 if(s>=817)note(q,'person',true,'人行横道',q.crossing?'行人离开后通过。':'本次无人走出，提前减速仍然有意义。')
 if(s>=1260&&!q.done['专用时段'])note(q,'busLane',true,'公交专用时段',q.peak?'经过公交车道时处于限定时段。':'本次到达时在公示时段之外。')
 if(!q.auto&&s>=1340&&s<1360&&q.v<.1&&(!line||line[0]-s>10)){
   q.gridWait+=dt
   if(q.gridWait>1.25&&!q.done.green)note(q,'gridStop',false,'黄网格内停车','遇到拥堵时在网格外等候，预留足够的驶出空间。')
 }else q.gridWait=0
 if(s>=1365&&!q.done.gridStop)note(q,'green',true,'黄网格与绿灯','出口腾空再驶入，避免了在网格中停车。')
 if(s>=1857)note(q,'centreLight',true,'长青大道路口','确认信号放行，随前车依次通过。')
 if(s>=1850)note(q,'lateLane',true,'可变车道',q.leftOnly?'选到了直行车道。':'本次可变车道允许直行。')
 if(s>=4025&&!q.done['导流线'])note(q,'exit',true,'分流出口','沿右侧支路驶出，未跨越导流区。')
 if(s>=4472&&s<4477)note(q,'yieldPace',kmh<30,'进入让行路口','距双白虚线约 8 米时车速为 '+Math.round(kmh)+' km/h。'+(kmh<30?'留出了观察主路的时间。':'请更早减速。这里的速度用于训练复盘。'))
 if(s>=4497)note(q,'yield',true,'减速让行','经过让行标志后进入主路。')
 if(s>=4806&&!q.done.passHold)note(q,'pullout',true,'错车道',q.passConflict?'进入加宽处，让对向车先过。':'这次没有来车，经过加宽段。')
 if(s>=5010)note(q,'meet',true,'一号桥','让对向车先过桥。')
 if(s>=5410)note(q,'prior',true,'二号桥',q.entered?'优先通行方向已被占用，等待后通过。':'确认对方让行后通过。')
 if(s>=5790&&s<5960&&q.v<.1&&(!line||line[0]-s>13))q.eased+=dt
 else q.eased=0
 if(q.eased>1.25)note(q,'kerb',false,'禁停路缘','这段路有红叉和路缘黄实线。请继续到东门允许临停的区域。')
 if(!q.auto&&s>=6340&&s<6387&&q.off>=1.7&&q.v<.1&&(!line||line[0]-s>10)){
   q.bayWait+=dt
   if(q.bayWait>=20)note(q,'longPark',false,'临停等候过久','还没到接人点就等了 20 秒。请在东门接到乘客后及时离开。20 秒是本次练习的观察值。')
 }else q.bayWait=0
 if(s>=6048)note(q,'homeLight',true,'滨河街队尾','与前车保持停车间隔，顺序通过路口。')
 if(s>=6000)note(q,'kerb',true,'路缘辨认','经过禁停段，继续去东门。')
 while(q.visited<list.length&&q.s>=list[q.visited].s)q.visited++
 if(q.parked>.8&&q.manual&&q.off<1.7){
   q.parked=0
   say(q,'向右靠入临停区')
 }
 advanceMeeting(q)
 if(q.parked>0&&q.parked>pickupDuration(q)){
  q.finish=true;q.v=0
  note(q,'end',true,'东门接人','单斜杠和黄虚线禁止长时停放。本次其他条件允许，乘客已经就位，接到即走。')
 }
}
