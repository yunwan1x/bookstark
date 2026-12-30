import {carsInLot} from './bay.js'
import {movingViewport} from '../model/measures.js'
import {arc,motion,solve,finish} from '../model/drive.js'
import {cars,local,ease} from '../model/vehicle.js'

// Move both cars closer to the inside lines of their stalls, with the
// same offset applied to the corresponding physical mirror envelopes.
const row=carsInLot.map(o=>['east','mirror.east'].includes(o.id)?{...o,x:2.36}:
  ['west','mirror.west'].includes(o.id)?{...o,x:-2.39}:o)
const right=row.find(o=>o.id==='east')
const c=cars.b17,h=cars[right.car]
// Point on Golf_Lens, found by ray-casting the delivered neighbour model.
// The wheel centre is occluded by the front fascia at this camera angle.
const goal={id:'exit.lamp',object:right.id,label:'白车靠近我们的前灯',short:'白车前灯',planLabel:'白车前灯投影',
  point:local(right,-.62,-1.936,.650),normal:[-.55,0,-.835]}
const objects=[...row,{id:'inside',kind:'stop',profile:'wheel-projection',wheel:3,ghost:true,
  x:right.x,z:right.z,yaw:right.yaw,w:h.width,l:h.wb+h.front+h.rear,h:c.radius,label:'右邻车外接框'}]
const start={x:0,z:4.1,yaw:0}
const turn=arc(c,Math.PI/2,4.02,1.12)
const forward=start.z+2.62-turn.displacement.x
const length=forward+turn.length+2
const path=motion(length,5.30,30.80,1.31)
export const exitBay=opts=>finish(prepareExit(opts))
export function* prepareExit({variant=0}={}){
  const begin=forward+[0,-.95,.95][variant]
  const time=d=>path.time(begin+d)
  const events=[
    {id:'intro',t:0,name:'准备',look:'看车位两边和对面',see:'右边停着白车，前方通道对面也有车。',effect:'起步前检查四周，尤其注意邻车挡住的行人和来车。'},
    {id:'check',t:3.03,name:'观察',look:'两侧车头挡住了什么？',see:'转头观察，缓慢向前探出。',effect:'看不清就停，确认安全再继续。'},
    {id:'approach',t:7.04,name:'探出',look:'车头出来，车尾也出来了吗？',see:'本车的后轮还在车位内。',effect:'过早右转，右侧车身容易靠近白车的前角。'},
    {id:'turn',t:(Math.round(30*time(0))+1)/30,name:'起打',look:'右转时注意内侧',see:'车头已进入通道，但后轮还在车位内。',effect:'先确认右侧和对面都留有空间，再缓慢向右转。'},
    {id:'look',t:12.93,name:'右镜',look:'在右镜里找到白车前灯',see:'留意靠近蓝车这一侧的灯罩。',effect:'切到俯视，看看蓝车的右后轮到哪里了。'},
    {id:'inside',t:15.86,name:'内侧',look:'右后轮怎样绕开白车？',see:'这时右后轮比车头更靠近白车。',effect:'在上方对比四轮轨迹，留意转弯时后轮走的短弧。'},
    {id:'outside',t:19.30,name:'外侧',look:'左前角离对面还剩多少？',see:'车头向右转，左前角扫过更大的范围。',effect:'也要留意通道中的来车和行人。'},
    {id:'straight',t:Math.ceil(30*time(turn.length-turn.ramp)+.6)/30,name:'回正',look:'看车身朝向和前轮方向',see:'车身接近平行时，逐渐向左回正方向盘。',effect:'检查车后部和两侧的空间。'},
    {id:'clear',t:(778+Math.round(30*(time(0)-path.time(forward))))/30,name:'摆正',look:'方向盘已经回正',see:'前轮顺着通道，车尾已通过邻车。',effect:'慢行并持续观察两侧，看不清就停。'},
    {id:'stop',t:30.80,name:'结束',look:'车身已进入通道',see:'右后轮已通过白车前角。',effect:'真实出库时，持续观察前方与两侧，注意让行。'}
  ]
  const b=yield* solve({
    id:'exit',title:'地下车库狭窄车位向右驶出',name:'狭窄车位驶出',place:'地下车库',indoor:true,angleNames:{end:'驶出检查',front:'左前角'},
    car:'b17',variant,events,objects,start,goal,obstacles:()=>objects,duration:34,staticObstacles:true,
    stopAtContact:true,branchLabels:['基准','早转','晚转'],
    drive(t){
      const at=path.at(t)
      return {at,wheel:turn.rack(at-begin),gear:t<2.73?'P':'D'}
    },
    animate(t,p){
      const a=ease(t/3.12),v=ease((t-27)/7)
      const cross=ease((t-11.9)/10.5),last=ease((t-22.4)/8.4)
      const cx=.33+2.18*cross+3.9*last,cz=1.12-3.85*ease((t-9.7)/13)
      const gapX=local(p,0,-1.15)[0]
      // Use the physical left corner for the complete manual close-up,
      // preserving the tangent between the car and the opposing row.
      const [left,,nose]=local(p,-c.width/2,-c.wb-c.front)
      const arrive=ease((t-9)/7.43),leave=ease((t-20.47)/5.42)
      const across=ease((t-16.07)/3.04)*(1-leave)
      const lensX=left-.85-2.69*arrive+5.86*leave
      const aimX=left+.49-.72*arrive-.12*leave
      const director=t<3.03?'intro':t<6.92?'driver':t<9.67?'top':t<12.93?'wheel':
        t<15.86?'right':t<19.3?'top':t<22.42?'front':t<23.48?'driver':
        t<26.42?'wheel':t<30.18?'top':'end'
      return {head:-.89+.92*ease((t-3.24)/.86)+.97*ease((t-4.04)/1.01)-ease((t-5.37)/1.24),
        director,lenses:{
          intro:{pos:[1.29-.69*a,1.91+.26*a,-4.80+.725*a],at:[-.13,.586,1.71],fov:44},
          front:{pos:[lensX,1.86+.29*arrive+.138*Math.sin(leave*Math.PI),-4.73-.46*arrive],
            at:[aimX,.59,nose+.42-.62*across],fov:47+4*arrive+11*Math.sin(leave*Math.PI)},
          top:{pos:[cx,17,cz],at:[cx,0,cz],up:[0,0,-1],cut:true,preserveZ:true,
            orthographic:9.46-1.37*ease((t-12.6)/3)+1.8*ease((t-17)/3),fitWidth:8.6},
          end:{pos:[gapX+5.21-.56*v,1.81-.24*v,-.972+.22*v],at:[gapX,.71,p.z],fov:49}
        }}
    }
  })
  b.study={
    view:'right',preferred:420,lookRange:[390,454],find:'在右镜找白车前灯',
    tip:'点右镜里白车前灯的中间，两枚灯芯之间。',confirm:'切换到俯视，再看蓝车的右后轮与白车前角。',
    heading:'出库起打位置',compare:'比较右转时机',hypothesis:'直行段少走或多走 95 厘米，再用相同转角右转。车身按外接框保守估算，实际车角仍可能有空隙。',
    targets:[['east','右邻车'],['inside','右后轮'],['mirrors','外镜'],['opposite','对面车头']],
    loop:[286,523],question:'向右驶出时，车头已过白车，哪一侧的后轮转弯半径更小？',
    answers:['右后轮','左后轮'],answer:0,why:'右后轮位于弯道内侧。车头出去了，后轮还可能贴近右邻车。过晚右转又会挤占左前角的余量。',
    sections:{inside:{wheels:true},outside:{focus:'opposite',inspect:'看左前角离对面最近时刻',mark:false},straight:{focus:'opposite',inspect:'回看左前角离对面最近时刻',mark:false}},
    focus:'east',inspect:'看右邻车最近时刻',detailEvent:'look',result:'两侧及对面均有余量，车辆已驶出',
    viewport:entries=>movingViewport(entries,7.75),
    reading(run,i,fmt,focus){
      const gap=id=>fmt(run.frames[i].gaps.find(o=>o.id===id).d)
      if(focus==='opposite')return '<div class="eyebrow">外接框至对面车头 · 估算</div><strong>当前 '+gap('opposite')+'</strong><p>全程最小 '+fmt(run.min.opposite.d)+'　右邻车 '+gap('east')+'</p>'
      return '<div class="eyebrow">外接框净距 · 估算</div><p>车身至白车　'+gap('east')+'<br>右后轮至白车　'+gap('inside')+'<br>车身至对面　'+gap('opposite')+'</p>'
    }
  }
  return b
}
