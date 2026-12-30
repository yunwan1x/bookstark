import {cars,ease,local,clamp} from '../model/vehicle.js'
import {solve,finish} from '../model/drive.js'
import {fieldCheck} from '../model/field.js'
import {boulevard,vergeSolids} from '../scene/boulevard.js'
import {movingViewport} from '../model/measures.js'
import {turnSignal} from '../model/signals.js'
import {headlamp,laneShift} from '../model/lane.js'

const width=3.48,start={x:width/2,z:54.2,yaw:0},speed=3.42
const turnFrames=[752,438,543],braking=32.2,stop=36.58
const flank={id:'along',car:'golf',moving:true,x:-width/2,z:start.z+14.72,yaw:0,label:'红车',color:0x9b3227}
const edge={id:'edge',kind:'stop',profile:'curb',w:.174,h:.153,l:208,x:width+.64+.087,z:0,label:'右侧路沿',color:0xc6c4c1}
const divider={...edge,id:'divider',x:-edge.x,label:'左侧路沿'}
const obstacles=f=>[edge,divider,...f.traffic]
const objects=[edge,divider,flank]
const glass={mirrorPitch:3.5}
const goal=headlamp(flank)
const lane=laneShift(cars.b17,-width)
export function traffic(t){
  const travel=(speed+1.095)*t
  return [{...flank,travel,z:flank.z-travel}]
}
function plan(variant){
  const begin=turnFrames[variant]/30
  const counter=begin+lane.half/speed,done=begin+lane.length/speed
  const signals=variant===0?[[9.41,15.97,-1],[19.15,done,-1]]:[[9.41,done,-1]]
  function drive(t){
    const k=clamp((t-braking)/(stop-braking)),u=Math.min(t,stop)
    const at=speed*(u-.5*(stop-braking)*k*k)
    return {at,wheel:lane.wheel(at-speed*begin),gear:'D',brake:t<braking?0:Math.min(1,.226+k)}
  }
  return {drive,signals,begin,counter,done}
}
export const blind=opts=>finish(prepareBlind(opts))

const limit=width+.64
const outdoor={build:boulevard(limit),maps:['metal','glass','shop','apt'],longRoad:true,origin:[0,0,0],
  sun:[-.338,.937,.142],road:[limit,-limit,width/2],limits:{west:-8,east:8}}
const diagram={
  ground(ctx){
    ctx.fillStyle='#434f46';ctx.fillRect(-137,-147,274,294)
    ctx.fillStyle='#4c565c';ctx.fillRect(-limit,-145,2*limit,290)
    ctx.fillStyle='#e4e6e5'
    for(const k of [-1,1])ctx.fillRect(k*(limit-.568)-.063,-145,.125,290)
    for(let n=-20;n<=20;n++)ctx.fillRect(-.072,n*6.17-1.205,.144,2.41)
  },
  line(x,z){
    const u=Math.abs(x)
    if(u>limit)return 0x65765d
    return Math.abs(u-(limit-.568))<.063||u<.072&&Math.abs(z-Math.round(z/6.17)*6.17)<1.205?0xf4f4ee:0x65676a
  }}
export function* prepareBlind({variant=0}={}){
  const {drive,signals,begin,counter,done}=plan(variant)
  const events=[
    {id:'intro',name:'邻车',t:0,look:'慢车在右侧，红车从哪里来？',see:'红车在左边同向车道里，比我们稍快。',effect:'准备向左变道，先看前方和后方。'},
    {id:'look',name:'找灯',t:5.11,look:'红车正靠近',see:'在左镜找离我们近的前灯。',effect:'再留意这盏灯沿着镜片往哪边移动。'},
    {id:'signal',name:'示意',t:9.41,look:'先示意，方向盘保持不动',see:'打开转向灯，继续观察左镜和前方。',effect:'即使前灯出了镜框，镜里还可能看到一部分车身。'},
    {id:'vanish',name:'镜缘',t:12.04,look:'看看红车在镜中往哪边移动',see:'镜片能照到的范围有限。',effect:'用「停看盲区」把镜内、侧窗和俯视放在同一刻比较。'},
    {id:'verify',name:'补看',t:14.24,look:'镜中还能看见红车吗？再看左侧窗。',see:'保持本车道，迅速回头补看左侧，再看前方。',effect:'若会影响旁车，就放弃这次变道。'},
    {id:'hold',name:'直行',t:variant?14.24+(begin-14.24)*.194:15.97,look:'先让红车通过',see:'取消转向灯，保持直行。',effect:'注意前车和车道，不要盯着侧后方。'},
    {id:'reset',name:'再看',t:variant?14.24+(begin-14.24)*.49:19.15,look:'再次示意，观察前后',see:'确认前车空间，照顾左右及左后方。',effect:'打灯后也要再次核实盲区。'},
    {id:'turn',name:'变道',t:begin,look:'确认安全再向左',see:'不影响相邻车道正常行驶，才开始平稳转向。',effect:'前轮接近虚线，注意车身的朝向。'},
    {id:'counter',name:'修正',t:counter,look:'向右修正，摆正车身',see:'当车身逐渐平行于车道时回正。',effect:'控制好与前车的距离，取消转向灯。'},
    {id:'settle',name:'回正',t:done,look:'回想刚才看不见红车的那一刻',see:'镜片方向和坐姿会改变视野。',effect:'本例是封闭场地演示，时间和距离不能直接套用。'},
    {id:'stop',name:'停稳',t:stop,look:'结束练习',see:'确认环境安全，在封闭场地停车。',effect:'再看一遍，判断第一次示意时为何继续直行。'}
  ]
  const b=yield* solve({id:'blind',name:'左侧盲区',title:'从左镜外消失的红车',place:'园区双车道',
    start,variant,signals,car:'b17',glass,objects,events,drive,goal,traffic,obstacles,stopAtContact:true,diagram,duration:39,
    outdoor,cameraSolids:vergeSolids(limit),surroundings:()=>[],branchLabels:['让行后','14.6 秒转','18.1 秒转'],
    angleNames:{front:'前方交会',shoulder:'左侧窗',end:'变道后'},
    animate(t,p){
      const z=p.z-1.23,a=ease(t/3.5)
      const director=t<3.41?'intro':t<4.94?'driver':t<9.29?'left':t<11.93?'wheel':
        t<14.62?'left':t<15.84?'shoulder':t<17.31?'top':t<20.7?'driver':
        t<21.47?'center':t<22.35?'left':t<23.58?'shoulder':t<31.46?'driver':
        t<34.79?'top':'end'
      const other=traffic(t)[0].z
      const target=(z+other)*.5
      const span=Math.max(12.57,Math.abs(z-other)+8.38)
      return {director,...turnSignal(t,signals),shoulder:-1.759,head:0,steerView:t>=23.58&&t<31.46,
        lenses:{
          intro:{pos:[1.028-.63*a,7.409-a*.497,z+25.22-a*1.52],at:[-.33,.41,z+9.39-1.05*a],fov:41.5},
          front:{pos:[3.66,2.892,z-8.11],at:[0,.631,z-.467],fov:42},
          top:{pos:[0,31,target],at:[0,0,target],up:[0,0,-1],orthographic:span,preserveZ:true,cut:true,fitWidth:9.36},
          end:{pos:[2.41-.472*ease((t-35)/4),1.54,z-7.331],at:[p.x,.637,z-1.19],fov:34}
        }}
    }
  })

  const proof={focus:'along',variant:1,align:'time',inspect:'看示范第 14.6 秒就转的后果'}
  const later={mark:false,proof:null,focus:'divider',inspect:'看左侧路沿的余量'}
  b.study={
    category:'外镜与直视',view:'left',preferred:216,lookRange:[158,289],anchorWheel:2,corners:[0,3],
    strip:true,simultaneous:true,comparisonStart:438,shoulder:true,
    find:'找红车前灯',tip:'点左镜里红车靠近我们的那盏前灯。',confirm:'点「从上面看」，核对这盏灯相对左后轮的位置。',
    heading:'变道时机',compare:'比较左转时机',
    hypothesis:'各组保持原来的车速计划，只改向左变道的时机。第 14.6 秒示范左镜已空。到 18.1 秒，红车在左前方，车尾还没越过蓝车车头。调镜会改变消失时刻。',targets:[['along','红车'],['divider','左侧路沿']],
    measureNote:'各栏同一比例，跟随各自的蓝车。车距按外接框估算，未计外镜。路沿量到轮胎，接触后两车定格。',
    contactResult:b.contact?'本例在 '+begin.toFixed(2)+' 秒向左转，'+(b.contact.i/30).toFixed(2)+' 秒两车外框相触。应保持原车道，等待安全空隙。':null,
    focus:'along',result:variant===2?'虽然通过，贴近红车车尾':'等红车拉开后通过',
    question:'示范中，左镜里看不见红车了，能立即向左转吗？',answers:['能，左边已经空了','不能，红车可能还在侧面'],answer:1,
    why:'红车从镜框边缘移出时正好来到左侧。本例若在 14.60 秒向左变道，两车外框会接触。先检查盲区，让红车拉开距离，再示意并重新观察。',
    fixedQuiz:true,quizProof:proof,proof,loop:[360,439],inspect:proof.inspect,detailEvent:'verify',detailEvents:['signal','vanish','hold'],
    pause:{label:'停看盲区',view:'left',frame:438},sections:{turn:later,counter:later,settle:later,stop:later},
    viewport(entries){return {...movingViewport(entries,9.03),centerX:0,follow:true,extentZ:17.2}},
    reading(run,i,fmt,focus,config,g){
      const f=run.frames[i],hit=fieldCheck(run,f,g),d=f.gaps.find(a=>a.id===focus)
      const status=['未照到车身外框','可能还有部分车身','可以看到前灯'][hit]
      return '<div class="eyebrow">左镜 · 按当前眼点估算</div><p>'+status+'<br>'+
        (focus==='along'?'两车外框　':'轮胎至左路沿　')+fmt(d.d,focus)+'</p>'
    }
  }
  return b
}
