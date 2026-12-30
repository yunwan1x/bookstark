import {carsInLot} from './bay.js'
import {cars,move,clamp,ease,FPS} from '../model/vehicle.js'
import {solve,motion,finish} from '../model/drive.js'

const postX=1.45,postZ=.27
const gates=[-1,1].map(side=>({
  kind:'pier',id:side>0?'gateR':'gateL',label:side>0?'右柱':'左柱',
  x:postX*side,z:postZ,w:.496,l:.644,h:3.45
}))
const objects=[...carsInLot,...gates,
  {id:'far4',label:'左前邻车',car:'b17',x:.46-2.64,z:-8.115+.12*Math.sin(4),yaw:Math.PI+.032*Math.cos(4),color:0x454449}]
const goal={id:'gate.stripe',object:'gateR',label:'右柱内侧最下方的黄条',short:'右柱黄条',
  point:[postX-.201,.159,postZ-.322],normal:[0,0,-1],planLabel:'右柱黄条投影'}
const correction=3.43,start={x:.18,z:-4.34,yaw:0}
const c=cars.b17
// Two opposite steering lobes cancel the heading. Integrate them to
// choose a lateral correction. All three takes then run through solve().
const steer=(d,angle)=>-angle*Math.sin(2*Math.PI*clamp((d-.085)/correction))
function trial(angle){
  const p={...start},n=440
  for(let j=0;j<n;j++)move(p,c,steer(.085+(j+.5)*correction/n,angle),-correction/n)
  return p
}
function plan(){
  let low=0,high=c.lock
  for(let i=0;i<22;i++){
    const mid=(low+high)/2
    if(trial(mid).x>0)low=mid
    else high=mid
  }
  if(high*2>c.lock)throw Error('转向修正超出本车行程')
  return {angle:high,total:4.1-trial(high).z+correction}
}
const setup=plan()
const path=motion(setup.total,8.72,25.4,1.35)
const cuts=[[0,'intro'],[3.53,'driver'],[5.15,'right'],[8.84,'wheel'],[16.08,'top'],[18.99,'front'],[22.56,'backup'],[25.74,'end']]
const tm=d=>path.time(.085+d)
const events=[
  {id:'intro',t:0,name:'准备',look:'先比较两侧的空隙',see:'车身对着车位，但起点向右偏。',effect:'倒车前确认车后和两侧无人，留意两根柱子的护角。'},
  {id:'look',t:5.15,name:'观察',look:'在右镜里找黑黄护角',see:'先找靠近空位的那一排黄条。',effect:'镜里看不全两侧，要结合另一面镜和转头观察。'},
  {id:'grip',t:266/FPS,name:'看盘',look:'看方向盘顶部的白条',see:'车在慢慢后退，方向盘还在正中。',effect:'观察白条先往哪边移动。'},
  {id:'turn',t:tm(0),name:'左调',look:'白条从盘顶向左转',see:'车尾往左移，车头向右摆。',effect:'看右镜里车身和柱脚之间的空隙。'},
  {id:'unwind',t:(Math.round(tm(correction/4)*FPS)+1)/FPS,name:'右收',look:'方向盘还偏左，正往右收',see:'白条沿原路回到盘顶，前轮仍朝左。',effect:'切到俯视，看看车身有没有摆直。'},
  {id:'counter',t:tm(correction/2),name:'反打',look:'经过正中，继续向右转',see:'盘面刚过正中时，车头仍斜向右。',effect:'继续倒车，车头才逐渐往左摆回来。'},
  {id:'recentre',t:(Math.round(tm(3*correction/4)*FPS)+1)/FPS,name:'左收',look:'车身快摆直，往左回正',see:'白条往左回到盘顶，右偏的前轮逐渐摆正。',effect:'对照俯视里的车身和车位线。'},
  {id:'straight',t:Math.ceil(tm(correction)*FPS)/FPS,name:'摆直',look:'这一次回正，车身也摆直了',see:'车身与车位线接近平行。',effect:'车尾先过柱，车门旁的外镜还在柱外。'},
  {id:'mirror',t:19.0,name:'过柱',look:'现在最靠近柱子的是什么？',see:'车门外的后视镜比车身更宽。',effect:'看两边镜壳和柱沿。看不清就先停稳确认。'},
  {id:'watch',t:677/FPS,name:'看后',look:'车后还能看见什么？',see:'挡轮器靠近画面下沿，随后移出视野。',effect:'画面里看不到它，无法据此判断车轮是否到位。'},
  {id:'stop',t:25.4,name:'停稳',look:'检查两侧、车后和车轮',see:'两面外镜都已通过。',effect:'本例的车宽、柱距和修正幅度不能照搬到其他车位。'}
]
export const posts=opt=>finish(preparePosts(opt))
export function* preparePosts({variant=0}={}){
  const gain=[1,0,2][variant]
  const record=yield* solve({
    id:'posts',title:'地下车库双柱窄位',name:'双柱窄位',place:'地下车库',indoor:true,
    goal,car:'b17',start,duration:30,events,objects,obstacles:()=>objects,omit:['far4','far5'],
    stopAtContact:true,staticObstacles:true,variant,branchLabels:['基准','不修正','修过头'],
    drive(t){
      const d=path.at(t)
      return {at:-d,wheel:steer(d,setup.angle*gain),gear:t<2.4||t>=27?'P':'R'}
    },
    animate(t,p){
      const k=ease(t/3.66),q=ease((t-18)/4.6)
      const height=9.66-2.17*ease((t-9)/6)+.58*ease((t-22)/3)
      const sweep=-3.57+2.19*ease((t-9)/6)+3.14*ease((t-18.2)/6.9)
      // During the first passage through centre the bonnet is still
      // angled. Leave the whole front corner in the overhead frame.
      const limit=p.z-(c.wb+c.front)*Math.cos(p.yaw)-Math.abs(Math.sin(p.yaw))*c.width/2+.404*height
      const center=Math.min(sweep,limit)
      return {head:ease((t-3.45)/1.9)-ease((t-8.8)/1.4),
        director:cuts.findLast(([at])=>t>=at)[1],lenses:{
          intro:{pos:[-.54+k*.28,2.196,4.62-.52*k],at:[0,.67,-.52],fov:43},
          front:{pos:[1.19-.14*q,1.54-.34*q,p.z-4.22],at:[1.057,1.013,p.z-1.84],fov:27},
          top:{pos:[0,17,center],at:[0,0,center],up:[0,0,-1],orthographic:height,fitWidth:7.13,preserveZ:true,cut:true},
          end:{pos:[-1.76+.69*ease((t-25.6)/4),1.56,-4.62],at:[0,.68,.87],fov:43}
        }}
    }
  })
  record.study={
    posture:{
      bayHeading:0,
      events:['grip','turn','unwind','counter','recentre','straight'],
      moments:[['counter','第一次过正'],['straight','车身摆直']],
      views:[['wheel','方向盘'],['right','右镜'],['top','俯视']]
    },
    viewport:{centerX:0,width:4.21},preferred:231,view:'right',find:'在右镜找护角',tip:'找靠空位的那排黄条。点最下方的黄色斜条。',confirm:'从上面看，右后轮与这根柱子相隔多远？',
    heading:'左右修正量',compare:'比较修正幅度',hypothesis:'同一起点，两次转向都不做，或把角度加倍。哪面外镜会先贴近柱子？',
    targets:[['gateR','右柱'],['gateL','左柱']],loop:[514,656],
    question:'车尾越过柱边，能判断整车都能通过吗？',answers:['还要核对两边外镜','车尾过了就可以'],answer:0,
    why:'镜壳伸到车门外。对照不修正的走法，车身没有碰到柱子，右侧镜壳却先到了。',focus:'gateR'
  }
  return record
}
