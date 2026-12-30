import {cars,local,ease,rad,outline} from '../model/vehicle.js'
import {solve,finish,arc,motion} from '../model/drive.js'
import {turnSignal} from '../model/signals.js'
import {movingViewport} from '../model/measures.js'
import {avenue,avenueSolids} from '../scene/avenue.js'

const car=cars.b17,hatch=cars.golf,half=2.758
const block={id:'parked',car:'b17',x:1.635,z:-1.476,yaw:0,label:'停放车辆',color:0x793e35}
const moving={id:'incoming',car:'golf',x:-1.31,z:-12.56,yaw:Math.PI,label:'白色来车',color:0xe7e7e4,moving:true,closeRear:true}
const kerb={id:'edge',kind:'stop',profile:'curb',color:0xbebbb2,w:.176,h:.139,l:103,x:half+.088,z:0,label:'右侧路沿'}
const left={...kerb,id:'farEdge',x:-kerb.x,label:'对侧路沿'}
const still=[block,kerb,left]
const objects=[...still,moving]
const start={x:1.24,z:15.18,yaw:0}
const v=1.56
export function traffic(t){
  const travel=v*t
  return [{...moving,travel,z:moving.z+travel}]
}
const obstacles=f=>[...still,...f.traffic]
const shiftA=arc(car,-31*rad,5.2,.87),shiftB=arc(car,31*rad,5.2,.87)
const length=shiftA.length
const home=arc(car,28.7*rad,5.2,.87),align=arc(car,-28.7*rad,5.2,.87)
const advance=motion(4.73,2.54,8.93,1.363)
const hold=[23.16,9.88,12.72]
const free=9.89
function plan(variant){
  const depart=hold[variant],total=2*length+2*home.length+free+2.027
  const cross=motion(total,depart,depart+25.68,1.935)
  function drive(t){
    const d=cross.at(t)
    const wheel=shiftA.rack(d)+shiftB.rack(d-length)+
      home.rack(d-2*length-free)+align.rack(d-2*length-home.length-free)
    return {at:advance.at(t)+d,gear:t<2.06?'P':'D',wheel}
  }
  return {drive,depart,time:cross.time,length,total}
}
const flank=(hatch.wb+hatch.front-hatch.rear)*.5
const lamp={x:-.644,y:.85,z:flank+.6101}
const goal={id:'hatch.light',object:moving.id,label:'左镜里白车靠近我们的尾灯',planLabel:'白车尾灯投影',short:'白车尾灯',
  point:f=>local(f.traffic[0],lamp.x,lamp.z,lamp.y),normal:[.46,0,-.88],
  intersect(f,p,ray){
    const [x,y,z]=local(f,p.x,p.z,p.y),[a,b,c]=goal.point(f)
    const cs=Math.cos(f.yaw),sn=Math.sin(f.yaw)
    const d=(c-z)/(sn*ray.x+cs*ray.z)
    if(Math.abs(y+ray.y*d-b)<.068&&Math.abs(x+(cs*ray.x-sn*ray.z)*d-a)<.148)return d
  }}
export const encounter=opts=>finish(prepareEncounter(opts))

const route={
  build:avenue(half),maps:['apt','estate','metal','resin'],road:[half,-half,1.069],sun:[-.514,.942,-.466],
  origin:[.06,0,2.48],limits:{west:-5.2,east:5.2}
}
const diagram={
  ground(ctx){
    ctx.fillStyle='#394740';ctx.fillRect(-80,-110,160,210)
    ctx.fillStyle='#49555c';ctx.fillRect(-half,-110,2*half,210)
    ctx.fillStyle='#cfab5e';ctx.fillRect(-half+.11,-77,.07,154)
    ctx.fillStyle='#dddcd1'
    ctx.fillRect(half-.16,-77,.07,71.52);ctx.fillRect(half-.16,2.42,.07,75)
  },
  line(x){return Math.abs(x)>half?0x606b54:0x5a6061}
}
export function* prepareEncounter({variant=0}={}){
  const {drive,depart,time,total}=plan(variant)
  const again=time(2*length+free),back=time(2*length+free+home.length)
  const signals=[[depart-3.73,time(2*length),-1],[again-4.96,time(total-2.03),1]]
  const events=[
    {id:'intro',name:'窄路',t:0,look:'先看是谁这一边有障碍',see:'右侧的红车占了一段路，对向白车正在靠近。',effect:'两边都还没有进入窄处，先减速观察。'},
    {id:'brake',name:'减速',t:6.88,look:'右边停着红车，先让行',see:'前方路面变窄，绕过去会占用对向空间。',effect:'留出距离，在进入窄处前靠右停稳。'},
    {id:'wait',name:'停车',t:8.93,look:'停下等白车通过',see:'白车仍在前进，自己的车保持不动。',effect:'试着比较这时候抢先向左会怎样。'},
    {id:'pass',name:'交错',t:8.93+(depart-8.93)*.1525,look:'看左前角与来车的间隙',see:'两车前端开始交错，车身还没有通过。',effect:'先等白车整体通过，别往左带方向。'},
    {id:'look',name:'左镜',t:8.93+(depart-8.93)*.501,look:'白车尾灯进入左镜',see:'它正往身后远去。',effect:'只看尾灯还不够，还要确认左后方没有跟来的车。'},
    {id:'scan',name:'再看',t:8.93+(depart-8.93)*.723,look:'观察左后方，再看前方',see:'外镜有盲区，转头补看，再把视线移回前方。',effect:'观察对向来车及红车周围，提前打左转向灯。'},
    {id:'turn',name:'起步',t:depart,look:'确认安全，再慢慢向左绕',see:'看前方、红车左侧和自己的左前角。',effect:'留出车身宽度，随时准备停下。'},
    {id:'counter',name:'向右',t:time(length),look:'向右打方向，摆直车身',see:'左前角离对侧路沿越来越近。',effect:'车身与道路接近平行就回正。切到方向盘，用 0.25 倍速看反打。'},
    {id:'side',name:'并行',t:time(2*length),look:'注意停放的红车',see:'低速通过，留意车门或突然出现的人。',effect:'留好横向距离，没看清就停。'},
    {id:'clear',name:'右镜',t:time(2*length+free-4.24),look:'看见大灯，车尾就过去了吗？',see:'右镜里能看见红车前灯时，两车可能还没错开。',effect:'切到俯视核对。打右灯后也要检查右后方和前方。'},
    {id:'merge',name:'靠右',t:again,look:'车尾已过，再向右',see:'继续留出空间，观察右侧路沿。',effect:'靠得太快，右前轮容易蹭到路沿。'},
    {id:'straight',name:'摆直',t:back,look:'再向左转，逐渐回正',see:'留意右前轮和路沿的距离。',effect:'车身摆直时方向盘回到正中。'},
    {id:'stop',name:'停稳',t:time(total),look:'停车复核',see:'这里是封闭场景中的一次演示。',effect:'路宽、车速、车身和外镜宽度都可能改变结果。'}
  ]
  const b=yield* solve({id:'encounter',name:'窄路会车',place:'小区支路',title:'己方有障碍时的窄路会车',
    start,variant,signals,car:'b17',glass:{mirrorPitch:3},objects,events,drive,goal,traffic,obstacles,stopAtContact:true,diagram,duration:52,
    outdoor:route,cameraSolids:avenueSolids(half),surroundings:()=>[],
    branchLabels:['等通过','抢先','刚错身'],angleNames:{front:'车头与来车',along:'车侧间隙',end:'回到右侧'},
    animate(t,p){
      const a=ease(t/3.53),z=p.z-1.25
      const closing=ease((z+6.43)/5.4),ahead=ease((t-19)/6)*(1-ease((t-26.81)/4))
      const approach=1-ease((t-8.5)/3.23)
      const follow=z-.88+1.32*ease((t-11.54)/4.48)-3.542*ahead+2.56*(1-closing)*(1-ease((t-40.45)/4.34))
      const first=Math.min(-3.781,moving.z+v*t-2.148)
      const last=p.z+car.rear
      const topZ=(1-approach)*follow+approach*(first+last)/2
      const span=11.498+2.86*ahead+1.464*(1-closing)
      const director=t<3.27?'intro':t<7.91?'driver':t<11.8?'front':t<14.17?'top':
        t<16.05?'driver':t<19.3?'left':t<23.12?'driver':t<25.81?'wheel':
        t<26.48?'top':t<30.86?'wheel':t<33.56?'along':t<35.916?'driver':
        t<38.24?'right':t<40.42?'top':t<42.61?'driver':t<45.39?'wheel':t<47.25?'top':'end'
      return {director,...turnSignal(t,signals),
        head:-1.164*ease((t-11.43)/3.141)+.469*ease((t-15.38)/.803)-1.04*ease((t-19.21)/.803)+
          1.735*ease((t-20.71)/1.115)+.546*ease((t-34.761)/1.28)-.546*ease((t-38.8)/1.2),
        lenses:{
          intro:{pos:[-2.554+.513*a,4.875-.37*a,22.63-.51*a],at:[.12,.313,7.499],fov:42.5},
          front:{pos:[2.257,2.336+1.32*ease((t-23.16)/2.86)*(1-ease((t-30.5)/5.8)),z-7.084],at:[-.211,.624,z-.687],fov:44},
          top:{pos:[0,22,topZ],at:[0,0,topZ],up:[0,0,-1],orthographic:span+approach*Math.max(0,last-first+2.76-span),fitWidth:7.09,preserveZ:true,cut:true},
          along:{pos:[-.058,1.701,z+5.12],at:[.439,.447,z-.811],fov:47},
          end:{pos:[-2.285,1.32+.416*ease((t-47)/4),z-6.587],at:[p.x,.607,z-.739],fov:38}
        }}
    }
  })


  const proof={focus:'incoming',variant:1,align:'time',inspect:'看抢先绕行时的左前角'}
  const parked={focus:'parked',mark:false,inspect:'看离红车最近的位置'}
  const edge={focus:'edge',mark:false,inspect:'看右前轮最靠近路沿时'}
  b.study={
    category:'停车让行',view:'left',preferred:520,lookRange:[487,579],anchorWheel:2,corners:[0,3],cornerLabel:'左前角和右后角',
    simultaneous:true,comparisonStart:326,strip:true,
    find:'找左镜里的白车尾灯',tip:'白车正在远去。点左镜里靠近我们这一侧的红尾灯。',confirm:'点「从上面看」，确认尾灯和自己车尾的相对位置。',
    heading:'何时起步',compare:'比较让行时机',
    hypothesis:'白车匀速，蓝车在同一处停留不同时长。两车按车身外接框量距，不含外镜。',
    targets:[['incoming','白色来车'],['parked','停放车辆'],['edge','右侧路沿']],
    focus:'incoming',result:variant===2?'外框能过，错身时仍很近':'等白车离开后通过',
    measureNote:'两车以车身外接框估算，未计外镜。路沿量至最近轮胎。触及时两车均定格。',
    quizProof:proof,loop:[259,467],question:'在白车还没经过车头时就起步左转，先碰到哪一辆车的外框？',
    answers:['对向白车','右侧红车'],answer:0,
    why:'向左绕行会进入白车的路线。白车还在向前开，自己的左前角也在向外摆。所以要先停车让行，确认周围安全后再绕。',
    pause:{label:'停看两车交错',view:'top',frame:378},inspect:'看离白车最近的位置',detailEvent:'look',detailEvents:['pass','clear','straight'],
    sections:{counter:parked,side:parked,clear:parked,merge:edge,straight:edge,stop:edge},
    viewport(entries){
      return {...movingViewport(entries,7.36),centerX:0}
    },
    reading(run,i,fmt,focus){
      const f=run.frames[i]
      const gap=id=>fmt(f.gaps.find(g=>g.id===id).d)
      if(focus==='parked'&&i>=run.eventIndex.clear){
        const tail=Math.max(...outline(f,run.car).map(p=>p[2]))
        const separation=block.z-(car.front+car.wb+car.rear)/2-tail
        const status=separation<0?'前后还差　'+fmt(-separation):'前后错开　'+fmt(separation)
        return '<div class="eyebrow">车尾与红车车头 · 估算</div><p>'+status+'<br>外框最短净距　'+gap('parked')+'</p>'
      }
      const metric=focus==='edge'?'最近轮胎至路沿　'+gap('edge'):'车身至白车　'+gap('incoming')
      return '<div class="eyebrow">当前距离 · 外接框估算</div><p>'+metric+'<br>车身至红车　'+gap('parked')+'</p>'
    }
  }
  return b
}
