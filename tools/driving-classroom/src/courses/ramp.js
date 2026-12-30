import {convexCrest} from '../model/grade.js'
import {riseScene} from '../scene/rise.js'
import {cars,clamp,ease,local,deg} from '../model/vehicle.js'
import {solve,finish} from '../model/drive.js'
import {eyeAt} from '../model/optics.js'
import {grazingSlope} from '../model/cowl.js'
import {movingViewport} from '../model/measures.js'

const c=cars.b17,crest=convexCrest(c,.135,29),initial=14.32
const line=-9.98,gate=-11.36,edge=2.096,mark={z:7.78,h:.455}
const indicator=[edge,crest.height(mark.z)+mark.h,mark.z]
const stopLine={id:'stopLine',label:'停车白线',kind:'limit',x:0,z:line-.18,h:.005,w:3.53,l:.36,color:0xf8f5e6}
const arm={id:'boom',kind:'limit',label:'道闸横杆',x:0,y:.862,z:gate-.033,h:.129,w:3.52,l:.066,color:0xd4493e}
const walls=[-1,1].map(sign=>({
  id:sign<0?'leftWall':'rightWall',label:sign<0?'左墙':'右墙',w:.23,l:36,h:1.22,
  x:sign*(edge+.115),z:12,solid:false,gradeWall:true,color:0x9b948b
}))
const objects=[stopLine,arm,...walls]
const goal={id:'ramp.reflector',object:'rightWall',label:'右镜中墙上的黄黑反光牌',short:'反光牌',
  planLabel:'黄黑反光牌投影',point:indicator,normal:[-1,0,0],
  intersect(f,p,ray){
    // Yaw is zero on this straight slope. Cast in the same pitched body
    // frame as the reflective glass, then test the vertical wall face.
    const d=(edge-f.x-p.x)/ray.x
    const [,y,z]=local(f,p.x+d*ray.x,p.z+d*ray.z,p.y+d*ray.y)
    return Math.abs(z-indicator[2])<.344&&Math.abs(y-indicator[1])<.162?d:null
  }
}
// Integrals of the three speed changes. Stopping later changes the
// terminal station. Deceleration, crawl speed and starting pose stay fixed.
const lift=(t,start,span)=>t<=start?0:t>=start+span?t-start-span/2:(t-start)**2/(2*span)
const before=t=>1.32*lift(t,1.29,1.78)-.68*lift(t,8.45,2.55)
function plan(variant){
  const atEnd=initial-line-.91-c.wb-c.front
  const period=2.2,brake=11+(atEnd-before(11))/.64-period/2+[0,-1.5,2.5][variant]
  const rest=brake+period
  const distance=t=>before(t)-.64*lift(t,brake,period)
  return {brake,rest,drive(t){
    const at=distance(Math.min(t,rest))
    return {at,wheel:0,gear:t<.75?'P':'D',brake:t<=1.29||t>=brake?1:t<8.45?0:t<11?.34:0,
      gas:t<1.29||t>=8.45?0:.24}
  }}
}
const diagram={
  crest,indicator,edge,
  ground(ctx){
    const gradient=ctx.createLinearGradient(0,10,0,-2)
    gradient.addColorStop(0,'#53595a');gradient.addColorStop(.69,'#7e8182');gradient.addColorStop(1,'#8f8c87')
    ctx.fillStyle=gradient;ctx.fillRect(-20,-35,40,72)
    for(const side of [-1,1]){
      ctx.fillStyle='#bfa265';ctx.fillRect(side*1.853-.043,-11,.086,46)
      ctx.fillStyle='#505d4a';ctx.fillRect(side>0?2.32:-20,-11.61,17.68,40)
    }
    ctx.fillStyle='#e6b537';ctx.fillRect(edge-.033,mark.z-.344,.117,.688)
    ctx.fillStyle='#363e44';ctx.fillRect(-2,-.87,4,.167)
  },
  line(x,z){return z<0?0x888b8e:0x74797c}
}
const outside={build:riseScene({edge,crest,indicator,line,gate}),maps:['apt','estate','metal','resin'],origin:[0,0,1.1],
  road:[edge,-edge,0],sun:[.39,.88,-.426],grade:crest,limits:{west:-4.8,east:4.8,front:-19}}
export const ramp=opts=>finish(prepareRamp(opts))
export function* prepareRamp({variant=0}={}){
  const {drive,brake,rest}=plan(variant)
  const events=[
    {id:'intro',name:'环境',t:0,look:'从地库往上开',see:'出口在坡顶，道闸横在前面。',effect:'先确认前方没人、路面可通行，低速靠近。'},
    {id:'scan',name:'视线',t:3.15,look:'能看见道闸，能看见地面吗？',see:'车身仰起，挡风玻璃下沿还有一块看不到的区域。',effect:'别凭能看见横杆就判断路面空着。'},
    {id:'question',name:'白线',t:6.08,look:'能找到闸前的白线吗？',see:'坡度、坐姿和车头高度都会影响视线。',effect:'继续观察前方，接近坡顶先慢下来。'},
    {id:'turn',name:'减速',t:8.45,look:'上坡临近坡顶，减速',see:'视线变化之前先放慢。',effect:'方向盘保持正中，不在坡口突然加速。'},
    {id:'look',name:'右镜',t:9.05,look:'看右边墙上的反光牌',see:'它在右镜里向远处移动，后轮仍在坡上。',effect:'切到俯视确认车尾位置。反光牌不能代替观察前方。'},
    {id:'crest',name:'前轮',t:12.34,look:'前轮先到平地',see:'看坡面的弧度，后轮还没有上来。',effect:'驾驶位的视线将随着车头落平而改变。'},
    {id:'reveal',name:'再看',t:15.86,look:'再看道闸前的白线',see:'车身逐渐变平，注意前窗下沿的变化。',effect:'太靠近时，车头会挡住白线。'},
    {id:'cover',name:'车头',t:18.27,look:'车头挡住了白线吗？',see:'看窗下沿和右侧读数。',effect:'白线中段被挡住时，车头可能离线还有好几米。'},
    {id:'side',name:'左右',t:18.9,look:'保持方向，观察两侧',see:'车身已经摆平，还有一段路才到道闸。',effect:'保持低速，留意路口横穿的人和车。'},
    {id:'brake',name:'制动',t:brake,look:'在白线前停稳',see:'留出车头到白线的余量。',effect:'脚下动作提前或推迟，停车的位置就会改变。'},
    {id:'stop',name:'停稳',t:rest,look:'从上面核对车头位置',see:'用车头外框到白线近沿的距离作对照。',effect:'别凭道闸横杆的高度判断还能开多远。'},
    {id:'close',name:'检查',t:31.4,look:'道闸未抬起，停车等待',see:'先观察，确认路口安全并允许通行后再走。',effect:'坡度、载重、坐姿、轮胎和制动都会改变结果。'}
  ]
  const b=yield* solve({id:'ramp',name:'地库坡道',place:'小区出口',title:'从地下车库上坡',car:'b17',
    start:{x:0,z:initial,yaw:0},objects,outdoor:outside,goal,diagram,events,variant,duration:36,
    branchLabels:['基准','早刹','晚刹'],obstacles:()=>objects,staticObstacles:true,surroundings:()=>[],
    cameraSolids:[{x:0,z:gate,w:3.92,l:.24,h:1.4}],
    drive,pose:crest.vehicle(initial),
    angleNames:{front:'坡顶侧剖面',end:'停车线检查',apron:'车头与白线'},
    animate(t,p){
      const z=p.z,a=ease(t/3.06),d=ease((t-10.5)/12.5),h=p.y
      const last=Math.max(z+2.15,indicator[2]-14*d)
      const overview=(last+gate)/2
      const director=t<3.08?'intro':t<9.04?'driver':t<12.18?'right':t<15.84?'front':
        t<19.26?'driver':t<20.98?'wheel':t<23.71?'driver':t<27.09?'apron':t<31.43?'top':'end'
      return {director,head:-.79*ease((t-20.88)/.74)+1.6*ease((t-21.74)/1.02)-.81*ease((t-22.8)/.72),
        lenses:{
          intro:{pos:[-1.639+.357*a,1.27+.55*a,z-8.93+.15*a],at:[0,h+.716,z-2.07],fov:44},
          front:{pos:[-6.5,h+1.2,z-1.71],at:[0,h+.577,z-1.39],fov:31,profile:true},
          top:{pos:[0,22,overview],at:[0,0,overview],up:[0,0,-1],orthographic:last-gate+3.62,cut:true,fitWidth:6.55,preserveZ:true},
          apron:{pos:[-1.646,1.38,-11.035],at:[-.1,.337,z-3.852],fov:56},
          end:{pos:[3.63+.49*ease((t-31.27)/5),1.838,-10.944],at:[.1,.573,z-2.988],fov:43}
        }}
    }})
  const proof={focus:'stopLine',variant:2,inspect:'看晚刹时车头停在哪里'}
  b.study={
    category:'坡顶视野',orbit:{elevation:1.054,azimuth:2.132,distance:6.07},preferred:312,lookRange:[273,365],strip:true,
    find:'找右镜中的反光牌',tip:'点右镜里墙面上的黄黑反光牌。',confirm:'从上面看，核对同一处反光牌、后轮和坡顶的位置。',
    heading:'停车位置',compare:'比较刹车时机',hypothesis:'保持同一坡道、低速和减速度。最后的制动比基准提前 1.5 秒或推迟 2.5 秒。越线以车头外框为准。仅供本场景比较。',
    targets:[['stopLine','停车白线'],['boom','道闸横杆']],focus:'stopLine',result:variant===2?'车头已越过白线，应更早减速':'已停在白线前，继续等待',
    question:'按刚才的速度，最后一次刹车再晚两秒半，车头会停在哪？',
    answers:['白线前，仍有余量','越过白线，横杆前'],answer:1,
    why:'这段低速每秒走 64 厘米。晚刹 2.5 秒就多走 1.6 米，比原先留出的 91 厘米更长。请看俯视对照。',
    inspect:'看车头停稳的位置',quizProof:proof,loop:[688,828],detailEvent:'reveal',detailEvents:['question','cover'],
    pause:{label:'停看前后轮',view:'front',frame:405},viewport:entries=>{
      const box=movingViewport(entries,6.76)
      const z=box.centerZ
      return {...box,centerZ:z-1.16,width:Math.max(box.width,(z-gate+.67)*.94)}
    },
    reading(run,i,fmt,focus,config){
      const f=run.frames[i],toLine=f.gaps.find(g=>g.id==='stopLine').d
      const eye=eyeAt(config).toArray()
      const clear=crest.ahead(f,eye,grazingSlope(eye))(stopLine.z,.004)
      return '<div class="eyebrow">当前眼点 · 正前方视线估算</div><p>车身仰角　'+(f.pitch*deg).toFixed(1)+'°<br>白线中段　'+(clear?'可见':'被遮挡')+'<br>车头到白线　'+fmt(toLine,'stopLine')+'</p>'
    }
  }
  return b
}
