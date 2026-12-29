import {blocks,rightBayCorner} from '../model/bay-layout.js'
import {arc,motion,finish,solve} from '../model/drive.js'
import {cars,ease} from '../model/vehicle.js'
const goal={
  id:'bay.right.inside',point:rightBayCorner,label:'右侧库口白线的内角',
  // Two witnesses on each arm of the painted L. These are offsets from
  // the exact corner into the white paint, never shifted picking targets.
  branches:[[[-.066,-.032],[-.18,-.032]],[[.012,.045],[.012,.095]]]
}
export const carsInLot=[
  {id:'east',label:'右邻车',car:'golf',x:2.57,z:2.71,yaw:-.024,color:0xd7d8d6},
  {id:'west',label:'左邻车',car:'b17',x:-2.68,z:2.76,yaw:.012,color:0x49454a},
  {id:'opposite',label:'对面车头',car:'b17',x:4.34,z:-7.79,yaw:Math.PI-.012,color:0x875649},
  {id:'opposite2',label:'对面两厢车',car:'golf',x:7.15,z:-7.83,yaw:Math.PI+.022,color:0x425258},
  {id:'pillar',label:'右侧柱脚',x:3.96,z:-.265,w:.49,l:.62},
  {id:'pillarW',label:'左侧柱脚',x:-3.96,z:.36,w:.49,l:.62},
  {id:'wall',label:'后墙',x:0,z:5.76,w:18,l:.25},
  {id:'cabinet',label:'消防柜',x:2.58,z:5.462,w:.83,l:.266,h:1.72},
  ...blocks(-1),...blocks(0),...blocks(1)
]
for(const [id,label] of [['east','右邻车左外镜'],['west','左邻车右外镜']]){
  const {x,z,yaw,car}=carsInLot.find(o=>o.id===id)
  carsInLot.push({id:'mirror.'+id,label,x,z,yaw,neighbour:car,kind:'mirror',ghost:true})
}
export const bay=values=>finish(prepareBay(values))
export function* prepareBay({shift=0,startX=0,startZ=0}={}){
  const car=cars.b17,turn=arc(car,Math.PI/2,4.02,1.12)
  const before=1.92,z=-2.62
  const after=4.1-z-turn.displacement.x
  const length=before+turn.length+after
  const path=motion(length,4,32)
  const begin=before+shift
  const tm=d=>path.time(begin+d)
  const events=[
    {id:'intro',t:0,name:'准备',look:'先看两车之间的空位',see:'两辆车之间是目标车位。',effect:'倒车前环顾四周，确认车后没有行人和障碍。'},
    {id:'look',t:5.6,name:'观察',look:'找黑黄护角旁的短白线',see:'留意较近的柱脚。等贴着空位的内角从柱后露出，记住它的位置。',effect:'这只是本次观察点，换车或换坐姿会变。'},
    {id:'turn',t:tm(0),name:'起打',look:'记住白线位置，再看方向盘',see:'留意向右转了几圈。右前轮比左前轮偏得更多。',effect:'车尾开始向右走，留意车头方向。'},
    {id:'swing',t:tm(2.4),name:'外摆',look:'车尾向右走，车头呢？',see:'留意蓝车与对面棕色车之间的空隙。',effect:'它是一直变小，还是先小后大？'},
    {id:'check',t:tm(turn.length-2.1),name:'修正',look:'比较两边车身与白线',see:'方向盘先保持不动，车身与白线的夹角还在变。',effect:'看两侧余量。若一侧持续靠近，先停车确认，再调整。'},
    {id:'straight',t:tm(turn.length-turn.ramp),name:'回正',look:'看车身逐渐平行',see:'车身即将对齐，两前轮随方向盘一起回正。',effect:'回正也需要距离。继续保持转向会让车尾向一侧偏。'},
    {id:'stop',t:32,name:'停稳',look:'检查车尾和左右余量',see:'车轮停转，从上面检查车尾和两侧的空隙。',effect:'留意墙面和低矮障碍。示例位置会随车型与坐姿改变。'}
  ]
  const lesson=yield* solve({
    staticObstacles:true,
    id:'bay',title:'地下车库右侧倒车入库',name:'右侧倒车入库',place:'地下车库',goal,car:'b17',
    start:{x:before-turn.displacement.z+startX,z:z+startZ,yaw:Math.PI/2},
    duration:38,shift,stopAtContact:true,events,objects:carsInLot,obstacles:()=>carsInLot,
    drive(t){
      const at=path.at(t)
      return {at:-at,wheel:turn.rack(at-begin),gear:t<2.6||t>=34?'P':'R'}
    },
    animate(t){
      return {head:ease((t-3.6)/1.7)-ease((t-9)/1.2)}
    }
  })
  // Give the learner the whole question before revealing the corner.
  // The minimum is recalculated when the start or steering input changes.
  const near=lesson.min.opposite
  // In the baseline director's shot, replay from before the joint
  // emerges. Use the same geometric test as the free-pick exercise to
  // decide where to hold. The frame number is never a steering rule.
  lesson.arrival={start:194,preferred:264,rate:.5}
  lesson.sweepPass={start:386,hold:434,marker:414,rate:.5}
  lesson.subjects=[
    {start:16.66,end:19.97,subject:'左前角与棕车'}
  ]
  lesson.guides=[
    {start:12.85,end:14.5,sweep:true,look:'车尾与车头的方向',text:'刚才的线角位置变了吗？看看车身在车位外是怎么走的。'},
    {start:14.5,end:15.28,look:'还要留意哪一侧？',text:'车尾在往右侧空位里走。想一想，车头哪一角会扫向对面的车？'},
    {start:15.28,end:15.66,look:'车头离对面的车有多远？',text:'看看两车之间的空隙。',measure:'opposite',near},
    {start:15.66,end:20.32,look:'看蓝车的左前角',text:'右镜里看不到这一角。注意它和对面棕色车之间的空隙。',measure:'opposite',near},
    {start:20.32,end:events[4].t,look:'再看车身两边',text:'比较两边余量。车头还在转动，右后轮已经接近库口。'},
    {start:26.98,end:28.4,tread:true,look:'前轮已经回正',text:'右后轮还在滚动。点俯视核对前轮朝向和后轮的实际路径。'},
    {start:28.4,end:32,look:'前轮已经回正，看看车尾',text:'车还在慢慢后退。注意左右间距和后方的低矮障碍，看不清就停车确认。'}
  ]
  return lesson
}
