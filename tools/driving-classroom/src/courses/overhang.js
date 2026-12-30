import {finish,solve} from '../model/drive.js'
import {reversePlan,axleMark,wall} from '../model/tail.js'
import {wheelDelta} from '../model/cadence.js'
import {FPS,cars,ease,local} from '../model/vehicle.js'
import {roof,otherCars,cores,deckPlan} from '../scene/rooftop.js'

function read(run,i,fmt){
  const f=run.frames[i],c=run.car,g=f.gaps.find(o=>o.id==='backWall')
  const delta=run.depth-f.z
  return '<div class="eyebrow">车身外框 · 本车</div><p>后悬 '+fmt(c.rear,'backWall')+
    '<br>车尾距墙 '+fmt(g.d,'backWall')+
    (Math.abs(f.yaw)<.0001?'<br>后轴距墙 '+fmt(delta,'backWall'):'<br>车身还在转动')+'</p>'
}
const ruler={focus:'backWall',variant:2,event:'measure',align:'event',inspect:'对齐后轴看两种车'}
const copy={focus:'backWall',variant:1,align:'time',inspect:'看照搬停车点的后果'}
const explain={mark:false,proof:ruler,inspect:ruler.inspect}
const closing={mark:false,proof:copy,inspect:copy.inspect}
export const overhang=opts=>finish(prepareOverhang(opts))
export function* prepareOverhang({variant=0}={}){
  const plan=reversePlan(variant)
  const longer=cars.b17,shorter=cars.golf
  const extra=((longer.rear-shorter.rear)*100).toFixed(1)
  const equal=((plan.depth-axleMark)*100).toFixed(0)
  const events=[
    {id:'intro',name:'看车',t:0,look:'两辆车，车尾一样长吗？',see:'蓝色三厢车要倒进白色两厢车左边的车位。',effect:'看看后轮中心到车尾的距离。'},
    {id:'check',name:'观察',t:3.27,look:'先检查车后和两侧',see:'车位后方有矮墙，右侧有黑色防撞柱。',effect:'倒车前确认安全，看不清就先停车确认。'},
    {id:'turn',name:'起打',t:plan.turn,look:'慢慢后退，向右修一点',see:'蓝车略偏左。倒车时，向右转动方向盘，车尾向右移。',effect:'还要留意车头向左摆的空间。'},
    {id:'unwind',name:'回轮',t:plan.unwind,look:'向左回转，先回到正中',see:'方向盘仍然右偏，轮缘标记已经开始逆时针转。',effect:'车尾还在往右，留意车头外摆。'},
    {id:'counter',name:'反打',t:plan.counter,look:'往左反打，调整朝向',see:'后轮已经朝车位中间移动。',effect:'让车身逐渐与两条黄线平行。'},
    {id:'recentre',name:'回正',t:plan.recentre,look:'慢慢向右回正',see:'顺时针回轮，看轮缘标记回到正上方。',effect:'观察车身是否与车位线平行。'},
    {id:'straight',name:'摆直',t:plan.straight,look:'车身摆直，方向盘回正',see:'车尾继续向后靠近矮墙。',effect:'还要留意行人和低矮障碍。'},
    {id:'look',name:'右镜',t:18.12,look:'右镜里，黄条在往哪儿移？',see:'黑色防撞柱在车位右后侧。',effect:'黄条向右下方移动。它只能帮助判断位置，不能直接用作停车点。'},
    {id:'behind',name:'车后',t:21.53,look:'再看车后，墙离车尾还有多远？',see:'倒车影像来自车尾，左右按驾驶视角显示。',effect:'影像有盲区，应同时留意周围。'},
    {id:'measure',name:'对齐',t:plan.mark,look:'在 '+plan.mark+' 秒，后轴距墙 '+equal+' 厘米',see:'白车停得更深。点下方按钮，把蓝车和红车的后轴对齐。',effect:'再比谁的车尾更靠墙。'},
    {id:'stop',name:'停稳',t:plan.stop,look:'后轮停了，车尾在哪里？',see:'观察车身外框到墙的距离。',effect:'保留余量，别把车轮位置当作车尾位置。'},
    {id:'profile',name:'后悬',t:26.85,look:'从后轮中心量到车尾',see:'沿车长方向，这段距离叫后悬。',effect:'后轴对齐时，示例三厢车比两厢车少了 '+extra+' 厘米的余量。'},
    {id:'again',name:'换车',t:34.29,look:'照搬两厢车的停车点会怎样？',see:'白色两厢车的后轮停得更靠墙。',effect:'换车型、坐姿或镜面角度，都要重新判断。'}
  ]
  const b=yield* solve({...plan,id:'overhang',name:'不同车型',title:'不同车型的车尾余量',place:'楼顶车场',
    events,outdoor:roof,diagram:deckPlan,surroundings:otherCars,cameraSolids:cores,glass:{mirrorPitch:1.5},
    externalCar:{id:'short',car:'golf',color:0xa42d28},branchLabels:['三厢','照搬','两厢'],
    angleNames:{side:'后悬侧视',end:'停车检查',front:'车头跟拍'},
    animate(t,p){
      const a=ease(t/3.3),b=ease((t-34)/4),rear=p.z
      const director=t<3.28?'intro':t<5.67?'driver':t<6.72?'backup':t<16.28?'wheel':
        t<21.53?'right':t<24.78?'backup':t<26.85?'end':t<34.29?'side':'end'
      return {director,model:plan.car,head:t<3.28||t>5.67?0:.38*Math.sin((t-3.28)*2.63),
        lenses:{
          intro:{pos:[-4.66+.48*a,3.38-.41*a,4.96],at:[.48,.57,-1.02+.24*a],fov:57},
          top:{pos:[.64,17,-.62],at:[.64,0,-.62],up:[0,0,-1],cut:true,preserveZ:true,orthographic:13.84,fitWidth:8.48},
          front:{pos:[p.x-2.17,1.27,rear-5.875],at:[p.x,.744,rear-2.68],fov:47},
          side:{pos:local(p,-3.674,.417,.989),at:local(p,0,.417,.693),orthographic:2.16,fitWidth:3.683,axleSide:true,preserveZ:true},
          end:{pos:[-3.826+.42*b,2.685-.431*b,5.337],at:[.739,.588,3.387-.42*b],fov:49}
        }}
    }})
  // A peak may fall between samples. At a paused chapter boundary show
  // the first frame actually moving in the indicated direction.
  for(const [id,side,turn] of [['unwind',1,-1],['counter',-1,-1],['recentre',-1,1]]){
    const start=b.eventIndex[id]
    const i=b.frames.findIndex((p,j)=>j>=start&&p.wheel*side>=.5&&
      (p.wheel-b.frames[j-1].wheel)*turn>=wheelDelta)
    if(i<0)throw Error('Missing steering transition '+id)
    b.eventIndex[id]=i
    events.find(e=>e.id===id).t=i/FPS
  }
  if(b.contact){
    events.find(e=>e.id==='stop').t=b.contact.i/30
    b.eventIndex.stop=b.contact.i
  }
  const rest=b.frames.at(-1).gaps.find(g=>g.id===wall.id)
  b.study={
    category:'车型与车尾',view:'right',preferred:603,lookRange:[545,646],strip:true,simultaneous:true,comparisonStart:603,
    find:'找右镜里的黄条',tip:'点黑色防撞柱上那条黄色反光带。',confirm:'点「从上面看」找同一根柱子，看看后轮后面还有多长的车身。',
    heading:'停车点与后悬',compare:'换车看余量',hypothesis:'三厢车照搬两厢车的停车点，要多倒 45 厘米。点「对齐后轴」，先只看后悬的影响。',
    targets:[['backWall','后方矮墙'],['guard','防撞柱']],focus:'backWall',paired:{id:'measure',label:'对齐后轴'},ruler:true,
    measureNote:'三厢为轩逸 B17，红色两厢为 Golf 8。保持后轴路线一致，根据各自轴距重算转角。以车身外框测量，不含外镜。停止推算不代表车辆自动刹停。',
    contactResult:'三厢车照搬两厢车的停止位置，车尾外框先触及矮墙。',
    result:(variant===2?'两厢':'三厢')+'车尾距墙约 '+(rest.d*100).toFixed(1)+' 厘米。',
    reading:read,viewport:{centerX:.44,centerZ:-.68,width:6.21,extentZ:13.64},
    quizVariant:3,question:'两车后轴对齐，哪辆车的车尾更靠近墙？',
    answers:['红色两厢车','蓝色三厢车'],answer:1,why:'本例三厢车后悬 101.5 厘米，两厢车 78.1 厘米。后轴对齐，三厢车尾就更靠墙。不要用车身类别代替实车尺寸。',
    quizProof:ruler,proof:ruler,inspect:ruler.inspect,loop:[728,813],detailEvent:'measure',
    detailEvents:['look','behind','stop','profile','again'],pause:{label:'停看后悬',view:'side',frame:744},
    sections:{behind:explain,measure:explain,stop:closing,profile:explain,again:closing}
  }
  return b
}
