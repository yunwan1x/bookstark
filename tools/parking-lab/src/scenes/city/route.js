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
export const list=[
 ['S62',44,'单行路','矩形箭头说明沿指定方向单向行驶。'],
 ['S4',141,'禁止驶入','支路是对外出口，车辆不能从这端进入。'],
 ['S3',265,'禁止通行','封闭支路限制车辆和行人通行。沿主路绕过。'],
 ['S48',362,'直行','圆形箭头限制这里的行驶方向，不能凭它推断前面没有对向车。'],
 ['S0',512,'停车让行','即使主路暂时没车，也要先停稳再观察。'],
 ['M0',515,'停车让行线','双白实线前完全停车，留意道路两侧。'],
 ['S116',691,'注意行人','提前搜索可能横穿的人，尤其留意遮挡。'],
 ['M9',733,'横向减速标线','白色横排标线提醒降低车速，不能用它判断是否可以换道。'],
 ['S64',806,'人行横道','确认横道两侧视野，遇人正在通过要停车让行。'],
 ['M15',808,'人行横道线','公交车前方的空白可能是视线盲区。'],
 ['M12',951,'港湾式停靠站','供公交等指定车辆停靠，不能把站台当作接人点。'],
 ['M13',1080,'专用车道线','读车道文字、时段和车型限制。本段右侧有公交专用时段。'],
 ['M5',1340,'黄色网状线','先看下游能否容纳整辆车，堵塞时在路口外等候。'],
 ['M10',1490,'白色虚实线','同向车道先看本侧是实是虚，再判断后方车速和间距。'],
 ['M6',1740,'可变导向车道线','看当前车道指示，进实线段之前完成选择。'],
 ['M7',1970,'潮汐车道线','双黄虚线内的通行方向可能改变。观察车道灯，红叉下不得进入。'],
 ['S38',2510,'最高限速','本段上限 80 km/h。留意限速变化，提前平顺减速。'],
 ['S60',2510,'最低限速','本段下限 60 km/h。拥堵、避险等情况下先确保安全。'],
 ['M14',2700,'车距确认标线','结合 0 m、50 m、100 m 标牌看前车间隔。本段画的是折线式。'],
 ['S191',3090,'紧急停车带','前方加宽位置用于紧急停车，不是接人点或超车道。'],
 ['M8',3560,'纵向减速标线','纵向菱形块提醒减速，旁边的分界线才是跨线判断依据之一。'],
 ['M4',3930,'导流线','在分流前选好出口，不能跨越导流区抄近路。'],
 ['S1',4477,'减速让行','进入前减速观察，优先车辆接近时停车等待。'],
 ['M1',4480,'减速让行线','双白虚线配倒三角。先判断冲突，不能直接冲出。'],
 ['M11',4575,'黄色虚实线','黄线分隔对向交通。虚线侧仍要看视距、来车和其他限制。'],
 ['S190',4750,'错车道','单车道上供会车的加宽处。前方有来车，可提前靠右进入避让。'],
 ['S2',4920,'会车让行','本方向红色上箭头，先让对向车通过。'],
 ['S61',5320,'会车先行','白色上箭头。本方优先，仍要等已上桥的车离开。'],
 ['S31',5790,'禁止车辆停放','即使有人在招手也不能在禁停段临时接客。'],
 ['M2',5790,'禁止车辆停放线','沿路缘的黄实线，继续寻找合适地点。'],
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
export const limits=s=>s<515?30:s<1420?40:s<2340?50:s<2510?60:s<3880?80:s<4200?60:s<4630?40:s<5600?30:40
export const lanes=s=>rise(540,615,s)*(1-rise(3930,4020,s))
export const tidal=s=>rise(1860,1968,s)*(1-rise(2180,2290,s))
export const pinch=s=>Math.max(rise(4696,4733,s)*(1-rise(4820,4853,s)),...[4955,5355].map(a=>rise(a-19,a,s)*(1-rise(a+47,a+66,s))))
export const bay=s=>rise(950,971,s)*(1-rise(1010,1030,s))*3.2+rise(3080,3115,s)*(1-rise(3175,3210,s))*3.45+rise(4740,4757,s)*(1-rise(4782,4800,s))*2.6+rise(6300,6330,s)*(1-rise(6450,6475,s))*2.5
export const express=s=>rise(2335,2470,s)*(1-rise(4170,4350,s))
// Shared geometry and release timings for signals, queues and pedestrians.
// half is the carriageway half-width, stop the distance from the centre to
// the leading car on each side street, and walk the transverse crossing.
export const junctions=[
 {s:145,half:4,r:3,side:1},{s:269,half:4,r:3,side:-1},
 {s:386,half:5,r:4},{s:526,half:5,r:4},
 {s:1350,half:10,r:6,key:'queue',stop:[18.8,14.4],walk:13.8,base:310,rows:2,releases:6},
 {s:1844,half:10,r:6,key:'centre',stop:[18.8,17.6],walk:12.3,base:360,rows:2,releases:6},
 {s:4490,half:4,r:4},{s:5650,half:6,r:4},
 {s:6030,half:6,r:6,key:'home',stop:[13.6,10.4],walk:9.8,base:410,rows:1,releases:4}
]
export const crossStreets=junctions.map(j=>j.s)
export const signals=junctions.filter(j=>j.key)
export const crossStop=(j,side)=>j.stop[side>0?1:0]
export const pocket=s=>rise(1635,1705,s)*(1-rise(1835,1854,s))
export const edge=s=>1.86+3.6*pocket(s)+lanes(s)*3.6+express(s)*1.35+bay(s)
export const median=s=>1.15*rise(566,633,s)*(1-rise(4230,4360,s))
export const center=s=>-1.86-3.60*tidal(s)
export const opposite=s=>center(s)-median(s)-1.8
// A larger corner radius and shoulder allow an approaching truck's
// rear overhang to stay out of the outbound lane at the one-way exit.
export const truckApron=s=>.94*(1-rise(543,566,s))
export const far=s=>s<521?-1.9:center(s)-truckApron(s)-(3.67+3.6*lanes(s)+median(s)+1.35*express(s))*(1-pinch(s))

// Both opposing lanes, the kerb ramps and the walking animation use the
// same crossing. The pedestrian pauses for a look at the second carriageway.
export const refuge={s:808.2,x:-2.38,start:2.75,resume:9.62,clear:16.24}
export const kerbHeight=x=>.029+.125*clamp((x-.17)/1.24)
