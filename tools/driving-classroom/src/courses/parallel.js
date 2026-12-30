import {street,streetSolids} from '../scene/street.js'
import {arc,motion,solve,finish} from '../model/drive.js'
import {wheelName} from '../model/measures.js'
import {cars,ease} from '../model/vehicle.js'

const c=cars.b17,h=cars.golf
const front={id:'ahead',label:'前车',car:'golf',x:1.31,z:-4.005-(h.wb+h.front+h.rear)/2,yaw:0,color:0xede8dd,closeRear:true}
const back={id:'behind',label:'后车',car:'b17',x:1.29,z:3.47+(c.wb+c.front+c.rear)/2,yaw:0,color:0x613b35}
const curb={id:'edge',label:'路沿石',kind:'stop',profile:'curb',x:2.485,z:0,w:.17,l:48,h:.145}
const objects=[front,back,curb,
  {id:'mirror.ahead',kind:'mirror',ghost:true,label:'前车左镜',neighbour:'golf',x:front.x,z:front.z,yaw:0}]
const width=2.4
export const drain={x:2.036,z:-.53,w:.349,l:.552}
const goal={id:'drain',label:'路沿旁的排水箅子',short:'排水口',point:[drain.x,.016,drain.z]}
const marks=[{x:-3.51,z:0,w:.145,l:114,color:0xe6c775}]
for(let j=-8;j<=8;j++){
  const z=j*6.66
  marks.push({x:.004,z,w:.1,l:6.62},{x:2.283,z,w:.1,l:6.6},
    {x:1.145,z:z+3.33,w:2.382,l:.11})
}
for(let j=-5;j<=5;j++)marks.push({x:-6.712,z:j*9.1,w:.104,l:8.96})
const vehicles=[[-2,'b17',0x405055],[2,'golf',0xb8afa0],[3,'b17',0x414044],
  [-4,'golf',0x753c31],[-3,'b17',0x8c8c90],[5,'b17',0xe8e3de]].map(([j,car,color],i)=>({
    id:'elm'+j,car,x:1.173+.032*(i%3),z:j*6.66+.282*Math.sin(i*2),yaw:.018*Math.cos(i),color
  }))
const surroundings=()=>vehicles
const outdoor={build:street({marks,drain}),origin:[-.2,0,-.5],limits:{west:-12.73,east:8}}
const cameraSolids=streetSolids()
const diagram={
  ground(ctx){
    ctx.fillStyle='#53634c';ctx.fillRect(2.4,-53,10,106);ctx.fillRect(-17.06,-53,10,106)
    for(const o of marks){ctx.fillStyle=o.color?'#ebbd50':'#dbdad8';ctx.fillRect(o.x-o.w/2,o.z-o.l/2,o.w,o.l)}
    ctx.fillStyle='#121c21';ctx.fillRect(drain.x-drain.w/2,drain.z-drain.l/2,drain.w,drain.l)
    ctx.fillStyle='#8c958b'
    for(let j=-4;j<=4;j++)ctx.fillRect(drain.x+.038*j,drain.z-drain.l/2,.012,drain.l)
  },
  line(x,z){
    if(x>2.4||x< -7.06)return 0x819572
    if(Math.abs(x-drain.x)<drain.w/2&&Math.abs(z-drain.z)<drain.l/2)
      return Math.abs(x-drain.x-Math.round((x-drain.x)/.046)*.046)<.009?0x575c57:0x1a1c1e
    if(Math.abs(x+3.51)<.075)return 0xe6c775
    if(Math.abs(x)<.05||Math.abs(x-2.283)<.05||x>0&&x<2.35&&Math.abs(Math.abs(z-Math.round(z/6.66)*6.66)-3.33)<.055)return 0xf4f0df
    return 0x656968
  }
}
const a=.58,turn=arc(c,a,4.02,.86),L=turn.length,startX=-1.19
// Start from the intended stopping pose and invert two symmetric arcs.
// Vary only the intervening straight. The final forward trim is identical.
const gap=(1.26-startX-2*turn.displacement.x)/Math.sin(a)
const turnEnd=1.85
const start={x:startX,z:turnEnd+2*turn.displacement.z-gap*Math.cos(a),yaw:0}
export const parallel=options=>finish(prepareParallel(options))
export function* prepareParallel({variant=0}={}){
  const between=gap+[0,-.6,.6][variant]
  const counter=L+between,length=counter+L
  const backUp=motion(length,5.28,5.28+length/.43+1.54,1.54)
  const stop=backUp.time(length)
  const trim=motion(turnEnd-1.29,26.99,30.63,.8)
  const time=backUp.time
  const events=[
    {id:'intro',t:0,name:'准备',look:'先看空位前后和路边',see:'白车在前，棕车在后。起点两车并排，蓝车尾比白车尾靠前约 17 厘米。先看空位和车外的通行空间。',effect:'确认允许停车，留意行人和来车。'},
    {id:'enter',t:5.28,name:'转入',look:'车尾开始往右走',see:'这个起点需要让车尾朝空位转入。向右转着倒，车头向左摆。',effect:'观察两侧和后方，注意外摆不能影响其他人。'},
    {id:'unwind',t:time(L-.86),name:'先回正',look:'向左回到正中',see:'车尾已斜向车位。方向盘先向左回正，车身保持斜向。',effect:'留意右后轮、后方和左侧来车。'},
    {id:'look',t:Math.ceil(time(L)*30)/30,name:'直倒',look:'方向盘已正，沿斜线短倒',see:'在右镜里看路边的长方形排水口，也要观察车头。',effect:'排水口只是本课的观察目标，换地点和坐姿会改变视野。'},
    {id:'turn',t:time(counter),name:'反打',look:'方向盘往左，哪一端靠近白车？',see:'从正中继续向左转，车头逐渐向右收。',effect:'过早会挤占车头和前车之间的空间。'},
    {id:'straight',t:time(length-.86),name:'回正',look:'看右前角和前车尾部',see:'车身快要平行，逐渐回正。',effect:'再看后车和右侧两轮。回正途中，右前轮也会靠近路沿。'},
    {id:'hold',t:stop,name:'停住',look:'车后还剩多少？',see:'轮子停稳，检查前后余量。',effect:'本次演示中，车后空间较小。'},
    {id:'trim',t:26.99,name:'调整',look:'换前进挡，往前挪',see:'先确认前方有空间，再低速前进。',effect:'前方的余量缩小，后方的余量增大。'},
    {id:'stop',t:30.63,name:'停稳',look:'核对车位线和前后空隙',see:'车身已停在车位内，右轮离路沿还有间隙。',effect:'下车前再次检查周围情况。'}
  ]
  const b=yield* solve({
    id:'parallel',title:'路侧平行车位侧方停车',place:'林荫街道',name:'侧方停车',
    car:'b17',goal,start,events,outdoor,diagram,cameraSolids,surroundings,duration:34,variant,objects,obstacles:()=>objects,
    staticObstacles:true,stopAtContact:true,branchLabels:['基准','早反打','晚反打'],
    drive(t){
      const d=backUp.at(t)
      return {at:-d+trim.at(t),wheel:turn.rack(d)-turn.rack(d-counter),
        gear:t<2.95||t>=31.6?'P':t>=26.24?'D':'R'}
    },
    animate(t,p){
      const d=backUp.at(t)
      const director=t<3.46?'intro':t<5.37?'driver':t<8.77?'wheel':t<347/30?'top':t<13.86?'wheel':
        t<16.27?'right':t<17.97?'wheel':t<21.69?'front':t<24.25?'wheel':
        t<26.77?'backup':t<30.86?'top':'end'
      const u=ease(t/3.52),v=ease((t-17.86)/3.81),w=ease((t-30.8)/3.5)
      const centre=-3.41+3.03*ease((t-12.1)/7)
      return {head:ease((t-3.25)/2)-ease((t-6)/1.72),d,director,lenses:{
        intro:{pos:[-4.97+.52*u,3.764-u*.48,6.56-u*1.03],at:[.163,.688,-1.77],fov:54},
        top:{pos:[-.12,22,centre],at:[-.12,0,centre],up:[0,0,-1],orthographic:16.07,
          fitWidth:7.73,preserveZ:true,cut:true},
        front:{pos:[-2.26+v*.84,2.715-v*.24,-5.14-v*.37],at:[.545,.611,-3.73],fov:38},
        end:{pos:[-4.94+w*.61,2.14,-5.638+w*.87],at:[1.065,.671,-.19],fov:47}
      }}
    }
  })
  const due=variant?'此路线停稳后，仍须停车确认余量。':'已停入车位，前后都有间隙'
  b.study={
    preferred:425,view:'right',find:'在右镜找排水口',tip:'看路沿边，点长方形排水口的中心。',confirm:'看看排水口、路沿和右后轮的相对位置。',
    pause:{label:'反打前停一下',frame:488},heading:'反打时机',compare:'比较反打时机',hypothesis:'沿斜线少倒或多倒 60 厘米再向左打。前后车按外接框预警，实际车角可能仍有空隙。路沿按轮胎判断。',
    targets:[['ahead','前车'],['behind','后车'],['edge','路沿石']],loop:[344,578],
    question:'车尾已往右入位，向左反打时车头哪里会靠近白车？',
    answers:['左前角','右前角'],answer:1,why:'倒车反打后，车头向右收。过早会压缩右前角的空间，过晚则要留意右后轮和路沿。',
    detailEvent:'turn',inspect:'看右前角最近时刻',focus:'ahead',viewport:{centerX:.23,width:6.55},
    result:due,reading(run,i,fmt){
      const gap=id=>fmt(run.frames[i].gaps.find(o=>o.id===id).d)
      const prompt=i===488?'<p>方向盘仍在正中。先看右前角与白车，再看右后轮与路沿。下一步才向左反打。</p>':''
      return prompt+'<div class="eyebrow">车身外接框与轮胎 · 估算</div><p>前车 '+gap('ahead')+'　后车 '+gap('behind')+'<br>'+wheelName(run.frames[i].gaps.find(o=>o.id==='edge').wheel)+'至路沿 '+gap('edge')+'</p>'
    }
  }
  return b
}
