import {depot} from '../scene/logistics.js'
import {movingViewport} from '../model/measures.js'
import {cars,ease,local,rad} from '../model/vehicle.js'
import {motion,solve,finish,arc} from '../model/drive.js'
const c=cars.b17,R=3.91,r=.89,firstAngle=74*rad
const start={x:2.80,z:4.43,yaw:0}
const first=arc(c,-firstAngle,R,r),approach=motion(1.43+first.length,4.4,18.1,1.86)
function plan(variant){
  // Adjust the end of the reverse arc by one metre of rear-axle
  // distance. Change the last arc to recover the SAME final heading.
  const extra=[0,-1,1][variant]/R
  const back=arc(c,Math.PI-2*firstAngle+extra,R,r)
  const out=arc(c,-firstAngle+extra,R,r)
  const reverse=motion(back.length,22.42,31.64,1.53)
  const depart=motion(out.length+1.24,35.52,49.94,1.68)
  function drive(t){
    const x=approach.at(t),y=reverse.at(t),z=depart.at(t)
    const wheel=first.rack(x-1.43)+back.rack(y)+out.rack(z)
    return {at:x-y+z,wheel,gear:t<3.54?'P':t<21.61?'D':t<34.89?'R':'D'}
  }
  return {drive,back,out,reverse,depart}
}

const land=-4.52,rail=4.17
const mark={z:.65,h:.452}
const left={id:'land',label:'装卸台矮墙',h:.79,w:.34,l:100,x:land-.17,z:0,color:0x9d917e}
const right={id:'rail',label:'金属护栏',h:.97,w:.262,l:100,x:rail+.131,z:0,color:0x9ea4a6,red:mark}
const objects=[left,right]
const goal={id:'dock.reflector',object:right.id,label:'左镜里护栏上的红色反光片',short:'红色反光片',planLabel:'反光片投影',
  point:[rail,mark.h,mark.z],normal:[-1,0,0],
  intersect(f,p,ray){
    const [x,y,z]=local(f,p.x,p.z,p.y)
    const c=Math.cos(f.yaw),s=Math.sin(f.yaw)
    const d=(rail-x)/(ray.x*c-ray.z*s)
    return Math.abs(z+d*(ray.x*s+ray.z*c)-mark.z)<.126&&Math.abs(y+d*ray.y-mark.h)<.067?d:null
  }
}
const outdoor={build:depot({land,rail,mark}),sun:[-.286,.904,-.433],origin:[.08,0,-.83],
  maps:['metal','glass','patch'],road:[rail,land,2.31],yard:true,limits:{west:land+.066,east:rail-.069}}
const diagram={
  ground(ctx){
    ctx.fillStyle='#8d8171';ctx.fillRect(-33,-60,33+land,120)
    ctx.fillStyle='#46634f';ctx.fillRect(rail,-60,24,120)
    ctx.fillStyle='#dad5cf';ctx.fillRect(land+.396,-60,.088,120)
    ctx.fillStyle='#dfb664';ctx.fillRect(rail-.302,-60,.088,120)
    for(let j=-6;j<=6;j++)if(Math.abs(j)>1)ctx.fillRect(-.011,j*4.94-1.08,.102,2.16)
  },
  line(x,z){
    if(x>rail)return 0x46634f
    if(x<land)return 0x8d8171
    if(Math.abs(x-rail+.258)<.044)return 0xeed67a
    if(Math.abs(x-land-.44)<.044)return 0xe1ded7
    return 0x70777a
  }
}
export const uturn=opts=>finish(prepareUturn(opts))
export function* prepareUturn({variant=0}={}){
  const {drive,back,out,reverse,depart}=plan(variant)
  const events=[
    {id:'intro',name:'环境',t:0,look:'封闭场地，向左掉头',see:'从驾驶位看，左边是装卸台矮墙，右边有护栏。',effect:'实路先确认允许掉头、周围安全，不妨碍人车通行。'},
    {id:'scan',name:'观察',t:3.95,look:'看前后、两侧和盲区',see:'装卸台旁也可能有人走出。',effect:'看不清就停车确认，不照搬这辆车的路线。'},
    {id:'turn',name:'左转',t:7.65,look:'前进，方向盘向左',see:'车头转向装卸台，车尾向右外摆。',effect:'观察车头两角，也留意后方和右侧。'},
    {id:'front',name:'车头',t:10.43,look:'哪一角先靠近矮墙？',see:'左前角越来越靠近装卸台。',effect:'车头还没转过来，前面的空间快用完了。'},
    {id:'unwind',name:'回正',t:approach.time(1.43+first.length-r),look:'接近矮墙，先减速',see:'方向盘向右回正。',effect:'留出余量，准备停车观察。'},
    {id:'firstStop',name:'停稳',t:18.10,look:'停稳，先看车后和两侧',see:'对面已经没有足够空间直接向前转。',effect:'确认后方和盲区都安全，再换倒挡。'},
    {id:'reverse',name:'倒车',t:22.43,look:'倒车，方向盘向右',see:'车尾向右后方走，车头继续向左转。方向盘边缘的标记再次朝上时，方向盘可能还偏了整整一圈。',effect:'留意两端，倒车影像看不全两侧。'},
    {id:'look',name:'左镜',t:25.84,look:'在左镜找红色反光片',see:'刚才在道路右边的护栏，现在在车后。',effect:'回看俯视，观察车尾和护栏之间的距离。'},
    {id:'rear',name:'车尾',t:reverse.time(back.length-r),look:'慢下来，向左回正',see:'左后角在靠近护栏。',effect:'车尾不能贴着护栏，即使影像里看起来还有距离。'},
    {id:'secondStop',name:'再停',t:31.65,look:'完全停稳后再换挡',see:'车头刚转过横向，车尾还靠近护栏。',effect:'重新确认前方和两侧，换回前进挡。'},
    {id:'return',name:'再左转',t:35.53,look:'重新起步，向左转',see:'这次换成右前角靠近装卸台。',effect:'倒得太少，下一次前进时可能没有足够空间。'},
    {id:'clear',name:'通过',t:39.41,look:'对比少倒一米的结果',see:'同一转弯半径，剩余角度不同，右前角扫过的位置也不同。',effect:'转不过去要先停下，重新确认再调整。'},
    {id:'straight',name:'回正',t:depart.time(out.length-r),look:'留意左右间隙，逐渐回正',see:'车头朝向来时的方向。',effect:'留意经过的车辆和行人。'},
    {id:'stop',name:'结束',t:49.95,look:'为什么需要两次停稳？',see:'每次换向前，都要重新检查周围。',effect:'本课距离基于这辆车和这块场地，并非通用的倒车距离。'}
  ]
  const b=yield* solve({id:'uturn',name:'窄路掉头',place:'封闭园区',title:'封闭园区窄路掉头',car:'b17',
    outdoor,start,objects,obstacles:()=>objects,staticObstacles:true,stopAtContact:true,events,goal,diagram,
    surroundings:()=>[],duration:52,branchLabels:['基准','少退','多退'],variant,drive,
    angleNames:{front:'车头与矮墙',end:'驶离检查',rear:'车尾与护栏'},
    animate(t,p){
      const a=ease(t/4.1)
      const near=ease((t-6)/7),far=ease((t-37)/9)
      const [x,,z]=local(p,-.88,-c.wb-c.front)
      const topZ=2.71-4.6*near+5.51*far
      // Aim between the nearest front corner and the dock, including
      // both limits at the beginning, changing sides while the car pauses.
      const [rightX,,rightZ]=local(p,.88,-c.wb-c.front)
      const side=ease((t-22.4)/10.6),high=Math.sin(side*Math.PI)
      const nose=z*(1-side)+rightZ*side,frontX=x*(1-side)+rightX*side
      const targetX=land+.57*(frontX-land),radius=3.13+.481*(frontX-land)
      const director=t<3.92?'intro':t<7.35?'driver':t<10.42?'wheel':
        t<13.98?'front':t<15.42?'top':t<18.1?'wheel':t<19.47?'center':t<21.62?'driver':t<23.41?'backup':
        t<25.76?'wheel':t<28.69?'left':t<29.45?'rear':t<31.64?'wheel':t<33.11?'top':
        t<35.55?'driver':t<39.31?'wheel':t<42.98?'top':t<45.1?'front':t<47.59?'wheel':'end'
      return {director,head:1.091*ease((t-3.87)/1.08)-1.99*ease((t-5.05)/1.225)+.899*ease((t-6.34)/.978)
          -.85*ease((t-19.294)/.55)+1.76*ease((t-19.919)/.986)-.91*ease((t-21.088)/.784)
          -.513*ease((t-32.965)/.81)+1.136*ease((t-33.77)/.79)-.622*ease((t-34.66)/.838),
        lenses:{
          intro:{pos:[-2.086+.647*a,2.68+.342*a,-6.09+.699*a],at:[.285,.544,2.27],fov:45},
          front:{pos:[targetX+(side-.5)*.38-.73*high,2.19+3.38*high,nose+radius*(side*2-1)],
            at:[targetX,.538,nose+.186*(1-2*side)],fov:49},
          rear:{pos:[rail-.32,1.483,2.61],at:[p.x+.832,.572,p.z+.353],fov:48},
          top:{pos:[0,18,topZ],at:[0,0,topZ],up:[0,0,-1],orthographic:8.72,preserveZ:true,cut:true,fitWidth:10.17},
          end:{pos:[2.63,1.505,p.z+8.449-.5*far],at:[p.x,.653,p.z+1.86],fov:39}
        }}
    }
  })
  const frontStudy={focus:'land',inspect:'看车头离矮墙最近时刻',mark:false}
  const proof={focus:'land',variant:1,inspect:'看少退时车头的余量'}
  const secondPass={focus:'land',inspect:proof.inspect,proof,mark:false}
  b.study={
    category:'低速换向',view:'left',preferred:811,lookRange:[777,860],anchorWheel:2,corners:[0,1,3],cornerLabel:'两个前角和左后角',strip:true,
    find:'找左镜里的反光片',tip:'点左镜金属护栏上的红色反光片。',confirm:'点「从上面看」，核对左后轮、车尾和同一处护栏。',
    heading:'倒车段长短',compare:'比较倒车距离',hypothesis:'第一次停稳前完全相同。倒车弧线缩短或加长 1 米，最后一次左转按相同半径补足朝向。触及按车身外接框估算。',
    targets:[['rail','金属护栏'],['land','装卸台矮墙']],
    quizProof:proof,loop:[662,959],question:'如果少退一米就停稳，再前进左转，哪一处空间会先不够？',
    answers:['车头与装卸台之间','车尾与护栏之间'],answer:0,why:'少倒一米，车尾离护栏更远，车头转过的角度也更小。下一次前进左转，预测车身外框的右前角会先触及矮墙。',
    focus:'rail',inspect:'看车尾离护栏最近时刻',detailEvent:'look',result:'两次换向均先停稳，已完成掉头',
    sections:{turn:frontStudy,front:frontStudy,unwind:frontStudy,firstStop:frontStudy,
      rear:{mark:false},secondStop:{mark:false},return:secondPass,clear:secondPass,straight:secondPass,stop:secondPass},
    viewport:entries=>movingViewport(entries,9.95),
    reading(run,i,fmt){
      const gap=id=>fmt(run.frames[i].gaps.find(o=>o.id===id).d)
      return '<div class="eyebrow">车身外接框 · 估算</div><p>至装卸台　'+gap('land')+'<br>至护栏　'+gap('rail')+'</p>'
    }
  }
  return b
}
