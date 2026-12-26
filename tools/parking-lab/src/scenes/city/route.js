// Mileages are metres along the same continuous arc. x points to the driver's right.
export const LEN=6400, clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v))
export function rise(a,b,t){const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
export const stages=[
 [0,'巷口出发','榆林巷','选对入口，过支路前看主路来车。'],
 [620,'公交走廊','明珠路','看清横道、公交车道和路口出口。'],
 [1420,'高峰换道','长青大道','核对车道上方的箭头和信号。'],
 [2340,'跨区快速路','南环快速路','跟车、控速，从滨河出口离开。'],
 [4420,'水乡会车','双桥路','两座窄桥的优先方向相反。'],
 [5630,'回城接人','滨河街','越过不能停的路段，寻找接人点。']
].map(([start,name,road,hint],i)=>({start,name,road,hint,i}))
export const sector=s=>stages.findLast(r=>s>=r.start)||stages[0]
export const speedPlates=[[616,40],[1430,50],[2340,60],[3875,60],[4196,40],[4627,30],[5605,40]]
export const list=[
 ['S42',18,'区域限制速度','进入榆林巷的限速区域。这一段按 30 km/h 控制车速。'],
 ['M16',32,'车行道边缘线','沿路边的白线勾出行驶范围，右侧还有路缘和人行道。'],
 ['S62',44,'单行路','矩形箭头说明沿指定方向单向行驶。'],
 ['M17',54,'停车位标线','右侧店铺前有平行停车位。停车时要把整个车身放在框内。'],
 ['S100',81,'丁字交叉路口','右侧有支路汇入。注意被店面和街树挡住的车头。'],
 ['S23',111,'禁止向右转弯','前方右侧是单行路出口，从这里直行。'],
 ['M18',123,'禁止右转弯标记','黄色叉号配右转箭头，和单行路出口前的禁右牌一起看。'],
 ['S4',141,'禁止驶入','支路是对外出口，车辆不能从这端进入。'],
 ['S189',174,'室内停车场','带屋顶的 P 指向右侧车库，和露天停车场对照看。'],
 ['S35',180,'限制高度','车库入口标示净高限制 3.5 米，留意车顶行李。'],
 ['S22',227,'禁止向左转弯','前方左侧支路施工，不要向左转入。'],
 ['S145',247,'施工','观察围挡开口、作业人员和临时标志，放慢车速通过。'],
 ['S3',265,'禁止通行','封闭支路限制车辆和行人通行。沿主路绕过。'],
 ['S5',324,'禁止机动车驶入','右侧是林荫步道入口，牌上的小汽车图形代表机动车。'],
 ['S48',362,'直行','圆形箭头限制这里的行驶方向，不能凭它推断前面没有对向车。'],
 ['S89',432,'停车位','蓝底 P 标出了路外车位。停放范围以实际划线为准。'],
 ['S91',465,'十字交叉路口','即将与横向道路相交，留意两侧来车和路口让行要求。'],
 ['M19',504,'路面文字标记','地面“停”字提醒前方有让行要求，结合标牌和双白实线判断停车位置。'],
 ['S0',512,'停车让行','即使主路暂时没车，也要先停稳再观察。'],
 ['M0',515,'停车让行线','双白实线前完全停车，留意道路两侧。'],
 ['S43',543,'区域限制速度解除','驶出榆林巷限速区域，继续留意明珠路的限速牌。'],
 ['S55',601,'分隔带右侧行驶','车道开始分隔，沿斜箭头从分隔带右边通过。'],
 ['M21',640,'同向车道白虚线','分开同方向车流。确认相邻车道安全并符合其他通行要求后才并线。'],
 ['S117',650,'注意儿童','前方有小学。留意校门、停靠车辆之间和路边的小朋友。'],
 ['S116',691,'注意行人','提前搜索可能横穿的人，尤其留意遮挡。'],
 ['S33',722,'禁止鸣喇叭','经过学校安静区，提前减速观察。'],
 ['M9',733,'横向减速标线','白色横排标线提醒降低车速，不能用它判断是否可以换道。'],
 ['M32',751,'减速丘标线','成排的白色三角标出校门前的隆起。提前松油，平稳驶过。'],
 ['M22',765,'人行横道预告标识','车道中间的大菱形提醒前面有人行横道，和两侧成排的减速标线区别看。'],
 ['M20',804,'停止线','横道前的单条白实线标明需要停车时的等候位置。不要把车头伸进横道。'],
 ['S64',806,'人行横道','确认横道两侧视野，遇人正在通过要停车让行。'],
 ['M15',808,'人行横道线','公交车前方的空白可能是视线盲区。'],
 ['S187',856,'地铁站','右侧是明珠路站入口，注意进出站的人流。'],
 ['S194',869,'无障碍设施','站口设有无障碍电梯。保持出入口和通道畅通。'],
 ['M12',951,'港湾式停靠站','供公交等指定车辆停靠，不能把站台当作接人点。'],
 ['S76',1061,'公交专用车道','车道上方的向下箭头指向右侧车道，结合下方时段和地面文字判断。'],
 ['M13',1080,'专用车道线','读车道文字、时段和车型限制。本段右侧有公交专用时段。'],
 ['S160',1145,'注意前方车辆排队','注意前方公交和社会车辆的刹车灯，预留制动距离。'],
 ['S123',1244,'注意信号灯','信号灯可能被大车遮挡，别跟着前车盲目进路口。'],
 ['S119',1284,'注意非机动车','路口两侧有骑行车流，过弯时多看一眼车身侧面。'],
 ['M24',1301,'禁止掉头标记','黄色叉号配回转箭头。即使路口很宽，也要看地面和立杆上的禁止掉头提示。'],
 ['S28',1311,'禁止掉头','当前路口不能掉头。注意它和禁止左转的箭头区别。'],
 ['M5',1340,'黄色网状线','先看下游能否容纳整辆车，堵塞时在路口外等候。'],
 ['M23',1341,'非机动车横道线','斑马线旁两条白虚线之间有骑行者通过，注意车身右侧。'],
 ['M10',1490,'白色虚实线','同向车道先看本侧是实是虚，再判断后方车速和间距。'],
 ['S186',1566,'电动汽车充电站','闪电与充电插头标示路侧充电设施。进出车位注意行人。'],
 ['M26',1630,'换道线','密集的短白虚线提示前方车道功能变化。看清箭头和灯牌再决定是否换道。'],
 ['S259',1632,'交通监控设备','前方门架设有违法抓拍设备，注意车道箭头和分界线。'],
 ['S67',1680,'直行车道','箭头两边有虚线，对应下方车道。先确认自己所在的车道。'],
 ['M27',1712,'导向车道线','临近长青大道路口，实线把不同去向的车道分开，进线前就要完成选道。'],
 ['M28',1715,'导向箭头','右侧专用箭头指向右转。去南环快速路应按上方车道牌选直行车道。'],
 ['M6',1740,'可变导向车道线','看当前车道指示，进实线段之前完成选择。'],
 ['S65',1810,'右转车道','最右车道只供右转。去南环快速路要留在直行车道。'],
 ['M39',1835,'非机动车路面图形','自行车图案标明骑行空间。长青大道两侧的红色车道都能双向骑行，转弯前留意两个方向的骑行者和行人。'],
 ['M29',1836,'左弯待转区线','左转车只有在信号和现场提示允许时才前移到待转线。这里直行不跟左转车。'],
 ['M30',1844,'路口导向线','路口中的引导虚线连接进出口。沿本车道延长方向通过，别在路口斜切。'],
 ['S148',1929,'注意潮汐车道','前方车道方向可变，要看车道上方当下的信号。'],
 ['M7',1970,'潮汐车道线','双黄虚线内的通行方向可能改变。观察车道灯，红叉下不得进入。'],
 ['M33',2098,'接近障碍物标线','斜纹把车流引向隧道分隔端头两侧。前往快速路的车辆从左侧通过。'],
 ['S41',2232,'禁止危险物品运输车辆驶入','快速路入口限制装载危险物品的车辆，留意图中的爆炸符号。'],
 ['S13',2318,'禁止非机动车进入','快速路入口的红圈内是自行车图形。留意非机动车可能的转向。'],
 ['S20',2318,'禁止行人进入','这里行人不能继续沿快速路通行，区别于提醒驾驶人的注意行人。'],
 ['S84',2394,'机动车行驶','蓝底汽车表示供机动车行驶。继续确认前方车道和速度限制。'],
 ['S263',2446,'系安全带','高架入口的安全提示。出发前就要确认全车人员已系好安全带。'],
 ['S38',2510,'最高限速','本段上限 80 km/h。留意限速变化，提前平顺减速。'],
 ['S60',2510,'最低限速','本段下限 60 km/h。拥堵、避险等情况下先确保安全。'],
 ['S149',2655,'注意保持车距','结合前方车距确认标线检查跟车间隔。车速升高时要留更多余量。'],
 ['M14',2700,'车距确认标线','结合 0 m、50 m、100 m 标牌看前车间隔。本段画的是折线式。'],
 ['S126',2960,'注意横风','高架开阔段留意风向袋，特别注意从大型车辆旁驶出时的侧风。'],
 ['S191',3090,'紧急停车带','前方加宽位置用于紧急停车，不是接人点或超车道。'],
 ['M8',3560,'纵向减速标线','纵向菱形块提醒减速，旁边的分界线才是跨线判断依据之一。'],
 ['M34',3760,'出入口标线','较宽的白色虚线提示前方出口分流。核对滨河街出口，提前进入右车道。'],
 ['S103',3803,'向右急弯路','出口后是右弯，提前选好车道，在入弯前降速。'],
 ['M31',3842,'同向车道白实线','出口前白虚线变成实线。要提前选道，进入实线段就不要跨线。'],
 ['M4',3930,'导流线','在分流前选好出口，不能跨越导流区抄近路。'],
 ['S161',3988,'线形诱导标','沿匝道外侧连续箭头判断弯道走势，视线看向弯道出口。'],
 ['S115',4285,'双向交通','分隔道路即将结束。回到双向道路后要留意对向车辆。'],
 ['S1',4477,'减速让行','进入前减速观察，优先车辆接近时停车等待。'],
 ['M1',4480,'减速让行线','双白虚线配倒三角。先判断冲突，不能直接冲出。'],
 ['S132',4536,'村庄','注意宅院出口、沿路行人和从小路驶出的车辆。'],
 ['S102',4572,'向左急弯路','前方左弯，先慢下来，避免为了走直线侵入对向车道。'],
 ['M11',4575,'黄色虚实线','黄线分隔对向交通。虚线侧仍要看视距、来车和其他限制。'],
 ['S113',4657,'左侧变窄','前方道路左边收窄。先看对向车，再决定何处会车。'],
 ['M35',4696,'路面宽度渐变段标线','车道边线向内收拢，观察窄路还有多少通行空间。'],
 ['S29',4703,'禁止超车','进入窄路和桥区，留在前车后面，给会车车辆留空间。'],
 ['S190',4750,'错车道','单车道上供会车的加宽处。前方有来车，可提前靠右进入避让。'],
 ['S114',4830,'窄桥','桥面比引道窄。提前找好等待位置，看清哪一方要让行。'],
 ['S34',4865,'限制宽度','一桥入口限宽 3 米。看清尺寸箭头方向，别当成限高。'],
 ['S2',4920,'会车让行','本方向红色上箭头，先让对向车通过。'],
 ['M37',4946,'立面标记','桥头黄黑斜纹标明障碍物边缘，经过时别贴着桥墩开。'],
 ['S127',5116,'易滑','滨水弯道雨后容易打滑，平顺减速，避免急转和急刹。'],
 ['S36',5235,'限制质量','二桥的 10 t 指车辆总质量限制，注意与限制轴重区别。'],
 ['S61',5320,'会车先行','白色上箭头。本方优先，仍要等已上桥的车离开。'],
 ['S30',5455,'解除禁止超车','驶出桥区。还要结合中心线、对向车和视距判断。'],
 ['M36',5500,'对向车道黄虚线','黄虚线另一侧有对向车流。先看视距、来车和其他限制。'],
 ['M38',5650,'中心圈','小路口中心的圆圈帮助判断转弯轨迹。直行时从本方向右侧通过。'],
 ['M25',5720,'双黄实线','两条连续黄线分开对向车流，保持在本侧行驶。'],
 ['S31',5790,'禁止车辆停放','即使有人在招手也不能在禁停段临时接客。'],
 ['M2',5790,'禁止车辆停放线','沿路缘的黄实线，继续寻找合适地点。'],
 ['S8',5850,'禁止载货汽车驶入','右侧小区入口限制载货汽车通行，注意货厢图形。'],
 ['S188',5940,'露天停车场','右侧是露天停车区。主路黄实线旁不能停车等人。'],
 ['S120',5982,'注意电动自行车','路口有电动自行车通过。留意从车后或侧方快速接近的骑行者。'],
 ['S32',6340,'禁止长时停放','本次乘客已到，其他条件允许时靠边接到即走。'],
 ['M3',6340,'禁止长时停放线','路缘黄虚线处核对其他限制。这里不能长时间等人。']
].map(([key,s,name,note],i)=>({key,s,name,note,i,stage:sector(s).i,sign:key[0]==='S',id:Number(key.slice(1))}))
export const byKey=Object.fromEntries(list.map(o=>[o.key,o]))
export const pairs=[
 ['S3','S4'],['S31','S32'],['S0','S1'],['S62','S48'],['S38','S60'],['S116','S64'],['S191','S190'],['S2','S61'],
 ['M0','M1'],['M2','M3'],['M4','M5'],['M6','M7'],['M8','M9'],['M10','M11'],['M12','M13'],['M14','M15']
]
// A single plan, sampled both by the map and by the swept road mesh.
const curves=[[0,0],[100,0],[240,16],[540,16],[682,61],[860,61],[1100,81],[1390,81],[1650,61],[1900,61],[2230,83],[2530,96],[3050,127],[3650,155],[3930,155],[4190,224],[4600,224],[4840,200],[5060,200],[5230,255],[5480,255],[5720,225],[5880,225],[5990,244],[6068,244],[6174,266],[6610,266]]
const plan=[]
let x=0,z=0,yaw=0,k=1
for(let s=-350;s<=6820;s++){
 while(s>curves[k][0]&&k<curves.length-1)k++
 const [a,aa]=curves[k-1],[b,bb]=curves[k]
 const n=(aa+(bb-aa)*rise(a,b,s))*Math.PI/180
 let h=7*rise(2200,2590,s)-7*rise(3910,4360,s)+2.5*Math.sin(s/310)+1.1*Math.sin(s/83)
 // A raised, rounded school crossing profile is shared by the wheel
 // contacts, chase camera, road mesh and the traffic on both approaches.
 if(s>=748&&s<=754)h+=.072*rise(748,751,s)*(1-rise(751,754,s))
 if(s>-350){x+=Math.sin(.5*(yaw+n));z-=Math.cos(.5*(yaw+n))}
 plan.push({x,z,yaw:n,y:h});yaw=n
}
export function pose(s,l=0,h=0){
 const f=clamp(s+350,0,plan.length-1.001),i=Math.floor(f),q=f-i,a=plan[i],b=plan[i+1],yaw=a.yaw+(b.yaw-a.yaw)*q
 // A linear chord changes its heading at each sample. Integrate the local
 // curvature within that metre to keep the tyre path smooth at low speed.
 const bend=.5*(b.yaw-a.yaw)*q*(q-1)
 const offset=l+bend
 return {x:a.x+(b.x-a.x)*q+offset*Math.cos(yaw),z:a.z+(b.z-a.z)*q+offset*Math.sin(yaw),y:a.y+(b.y-a.y)*q+h,yaw,pitch:Math.atan(b.y-a.y)}
}
export const limits=s=>s<543?30:s<1420?40:s<2340?50:s<2510?60:s<3880?80:s<4200?60:s<4630?40:s<5600?30:40
export const lanes=s=>rise(540,615,s)*(1-rise(3930,4020,s))
export const tidal=s=>rise(1860,1968,s)*(1-rise(2180,2290,s))
export const pinch=s=>Math.max(rise(4696,4733,s)*(1-rise(4820,4853,s)),...[4955,5355].map(a=>rise(a-19,a,s)*(1-rise(a+47,a+66,s))))
// Separate the short drop-off bays from the player's through lane.
export const pickupBay=s=>3*rise(706,714,s)*(1-rise(734,742,s))+3*rise(6214,6226,s)*(1-rise(6258,6270,s))
export const bay=s=>pickupBay(s)+rise(950,971,s)*(1-rise(1010,1030,s))*3.2+rise(3080,3115,s)*(1-rise(3175,3210,s))*3.45+rise(4740,4757,s)*(1-rise(4782,4800,s))*2.6+rise(6300,6330,s)*(1-rise(6450,6475,s))*2.5
export const express=s=>rise(2335,2470,s)*(1-rise(4170,4350,s))
// Shared geometry and release timings for signals, queues and pedestrians.
// half is the carriageway half-width, stop the distance from the centre to
// the leading car on each side street, and walk the transverse crossing.
export const junctions=[
 {s:145,half:4,r:3,side:1},{s:269,half:4,r:3,side:-1},
 {s:386,half:5,r:4},{s:526,half:5,r:4},
 {s:1350,half:10,r:6,key:'queue',stop:[18.8,14.4],walk:13.8,base:310,rows:2,releases:6},
 // Both side-street queues wait beyond the two-way cycle tracks and zebra.
 {s:1844,half:10,r:6,key:'centre',stop:[37.63,31.76],walk:12.3,base:360,rows:2,releases:6},
 {s:4490,half:4,r:4,rural:true},{s:5650,half:6,r:4},
 {s:6030,half:6,r:6,key:'home',stop:[13.6,10.4],walk:9.8,base:410,rows:1,releases:4}
]
export const crossStreets=junctions.map(j=>j.s)
// At the next block an urban side road meets another cross street. Keep
// this visual extent separate from the playable route and traffic timing.
export const armLength=j=>j.rural?136:j.key?204:178
export const signals=junctions.filter(j=>j.key)
export const crossStop=(j,side)=>j.stop[side>0?1:0]
// Changqing Avenue has five approach lanes each way. The outside two
// through lanes serve the local underpass. The fifth turns at the lights.
export const avenue={begin:1392,full:1548,turn:14.4,out:2142,west:1484,covered:32}
export const localLanes=s=>rise(avenue.begin,avenue.full,s)*(1-rise(avenue.out+avenue.covered,avenue.out+112,s))
export const inboundLanes=s=>rise(avenue.west-94,avenue.west-avenue.covered,s)*(1-rise(2000,2210,s))
export const pocket=s=>rise(1464,1590,s)*(1-rise(1835,1854,s))
export const outbound=s=>2*localLanes(s)+pocket(s)
export const throughLane=s=>s>=1550&&s<2030?3:1
export const edge=s=>1.86+3.6*outbound(s)+lanes(s)*3.6+express(s)*1.35+bay(s)
export const refugeWidth=s=>1.05*rise(1650,1780,s)*(1-rise(1880,1964,s))
export const median=s=>(1.15+refugeWidth(s))*rise(566,633,s)*(1-rise(4230,4360,s))
export const center=s=>-1.86-3.60*tidal(s)
export const opposite=s=>center(s)-median(s)-1.8
// A larger corner radius and shoulder allow an approaching truck's
// rear overhang to stay out of the outbound lane at the one-way exit.
export const truckApron=s=>.94*(1-rise(543,566,s))
export const far=s=>s<521?-1.9:center(s)-truckApron(s)-(3.67+3.6*lanes(s)+median(s)+1.35*express(s)+10.8*inboundLanes(s))*(1-pinch(s))

// Both opposing lanes, the kerb ramps and the walking animation use the
// same crossing. The pedestrian pauses for a look at the second carriageway.
export const refuge={s:808.2,x:-2.38,start:2.75,resume:9.62,clear:16.24}
export const kerbHeight=x=>.029+.125*clamp((x-.17)/1.24)
