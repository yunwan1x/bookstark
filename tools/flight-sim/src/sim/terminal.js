import {airsideBlocks} from '../render/terminal-airside.js'
import {arrivalsBlocks} from '../render/terminal-arrivals.js'
import {departuresBlocks,counters} from '../render/terminal-departures.js'
import {transportBlocks} from '../render/terminal-transport.js'
import {hallRoute} from './boarding.js'

export const levels=[-4.8,0,5.6]
export const deckNames=['B1','L1','L2']
// Each pair spans a 12 m horizontal run. The western pair is stacked.
export const stairs=[[26,19,2],[-42,64,2],[-42,64,1]]
export const lifts=[[31.7,24,1],[-36,72,0]]
const blocks=[transportBlocks,arrivalsBlocks,[...departuresBlocks,...airsideBlocks]]
const west=[-36,72,1.53,1.47],east=[31.7,24,1.53,1.47]
export const fixtures=blocks.map((list,i)=>[...list,west,...(i?[east]:[]),
  ...stairs.filter(([,,top])=>top===i||top===i+1).map(([u,d])=>[u+1,d+6,2,6]),
  ...(i===2?[-1,1].flatMap(s=>[11.07,12.93].map(d=>[s*20.5,d,15.5,.082])):[])])
const hit=(u,d,r,s=.29)=>Math.abs(u-r[0])<r[2]+s&&Math.abs(d-r[1])<r[3]+s
export const onBelt=(u,d)=>Math.abs(u)>5&&Math.abs(u)<36&&Math.abs(d-12)<.62
const entry=u=>Math.min(Math.abs(u),Math.abs(Math.abs(u)-32))<2.65
export function terminalOpen(level,u,d){
  if(d<0||d>(level?102.72:95.55)||Math.abs(u)>53.5)return false
  if(d<.45&&(level!==2||Math.abs(u)>3.31))return false
  if(Math.abs(d-96)<.45&&!entry(u))return false
  return !fixtures[level].some(r=>hit(u,d,r))
}
const local=w=>[w.x+12,-w.z-92]
const aircraft=([u,d])=>[u-12,-92-d]
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))

// Half-metre grid for free exploration and links between floors. A straight
// path is tried first and every shortcut is checked against exact footprints.
function clear(level,a,b){
  const [u,d]=a,v=b[0]-u,r=b[1]-d
  const n=Math.max(1,Math.ceil(Math.hypot(v,r)/.16))
  for(let i=1;i<=n;i++)if(!terminalOpen(level,u+v*i/n,d+r*i/n))return false
  return true
}
export function pathOnFloor(level,from,to){
  if(clear(level,from,to))return [to]
  if(!terminalOpen(level,...to))return null
  const size=221,coord=i=>[(i%size-110)*.5,Math.floor(i/size)*.5]
  const cell=([u,d])=>Math.round(d*2)*size+110+Math.round(u*2)
  const prev=new Int32Array(size*210),queue=new Int32Array(prev.length)
  const start=cell(from),end=cell(to)
  let count=0
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const k=start+i+j*size
    if(k<0||!clear(level,from,coord(k)))continue
    prev[k]=-1;queue[count++]=k
  }
  for(let p=0;p<count;p++){
    const k=queue[p],pos=coord(k)
    if((Math.abs(k-end)<=size+2)&&Math.hypot(pos[0]-to[0],pos[1]-to[1])<1&&clear(level,pos,to)){
      const route=[to]
      for(let j=k;j!==-1;j=prev[j])route.push(coord(j))
      const points=[]
      let x=from
      for(let i=route.length-1;i>=0;){
        let j=i
        while(j>0&&clear(level,x,route[j-1]))j--
        x=route[j]
        points.push(x)
        i=j-1
      }
      return points
    }
    for(const delta of [-size,1,size,-1]){
      const n=k+delta
      if(n<0||prev[n])continue
      if(!terminalOpen(level,...coord(n))){prev[n]=-2;continue}
      prev[n]=k;queue[count++]=n
    }
  }
  return null
}

// Transit between overlapping decks is only possible through an end landing.
export function terminalStep(w,x,z){
  const u=x+12,d=-92-z
  if(w.zone==='gate'){
    if(d<0)return undefined
    if(!terminalOpen(2,u,d))return null
    w.level=2
    return 'terminal'
  }
  if(w.zone!=='terminal')return undefined
  if(w.level===2&&d<0&&Math.abs(u)<3.31)return 'gate'
  const prev=-w.z-92
  const ramp=w.ramp||stairs.find(([a,b,l])=>Math.abs(u-a-1)<2&&d>b-.31&&d<b+12.31&&
    (w.level===l&&prev<=b||w.level===l-1&&prev>=b+12))
  if(ramp){
    const [a,b,l]=ramp
    const track=w.track??(u<a+1?a:a+2)
    if(Math.abs(u-track)>.594)return null
    const k=clamp((d-b)/12)
    w.level=k<.5?l:l-1
    w.height=levels[l]+(levels[l-1]-levels[l])*k
    w.ramp=ramp;w.track=track
    if(d<=b-.31||d>=b+12.31){w.ramp=null;w.track=null}
    return 'terminal'
  }
  return terminalOpen(w.level,u,d)?'terminal':null
}
export function terminalPush(w){
  if(w.ramp)return [0,w.track===w.ramp[0]?-.58:.58]
  const [u,d]=local(w)
  return w.level===2&&onBelt(u,d)?[Math.sign(u)*.85,0]:[0,0]
}
// [storey, horizontal coordinate, depth, looking angle, name, local interaction]
export const stops={
  curb:[2,0,100.5,Math.PI,'出发落客平台'],
  board:[2,0,90,Math.PI,'航班信息屏','查看航班'],
  kiosk:[2,2.1,77.14,Math.PI,'自助值机','领取登机牌'],
  bag:[2,1.42,63.32,2.45,'行李托运','托运行李'],
  security:[2,0,49.6,Math.PI,'安检通道','通过安检'],
  border:[2,0,37.6,Math.PI,'出境查验','查验登机证件'],
  street:[2,0,16.8,Math.PI,'空侧商业街'],
  duty:[2,-16,24.5,-1.1,'免税店','选购旅行用品'],
  food:[2,12.5,27.7,0,'餐厅','点一份简餐'],
  lounge:[2,-41,22.5,-1.34,'贵宾休息室','登记休息室'],
  g03:[2,-45,5.3,Math.PI,'G03 候机区','查看 G03 航班'],
  g04:[2,45,5.3,Math.PI,'G04 候机区','查看 G04 航班'],
  belt:[2,4.1,12,Math.PI/2,'自动步道'],
  gate:[2,0,0,Math.PI,'本次航班登机口'],
  transit:[2,26,17,0,'到达通道'],
  immigration:[1,0,36.6,0,'入境大厅','办理入境'],
  reclaim:[1,6.5,48.15,.25,'行李提取 01','领取行李'],
  customs:[1,0,64.5,0,'海关通道','通过海关'],
  arrival:[1,0,74,0,'到达大厅'],
  info:[1,5,81.6,0,'交通换乘中心','查询换乘'],
  cab:[1,22.7,89.2,0,'出租车问讯','领取候车号'],
  rank:[1,12.829,102.32,Math.atan2(-2.829,2.765),'出租车候车区'],
  exit:[1,0,99.3,Math.PI,'接机平台'],
  bus:[1,-32,99.3,0,'机场巴士站'],
  lift2:[2,-36,74.89,Math.PI,'出发层电梯'],
  lift1:[1,-36,74.89,Math.PI,'到达层电梯'],
  lift0:[0,-36,74.89,Math.PI,'停车层电梯'],
  rail:[0,0,78,Math.PI,'机场快线','领取车票'],
  platform:[0,0,60,Math.PI,'轨道站厅'],
  carpark:[0,0,38,Math.PI,'地下停车场','记录停车位置']
}
export function resetTerminal(w){
  w.ramp=null;w.track=null;w.ride=null;w.level=2
  w.notice=null;w.lastStop=null
}
export function locate(w,id){
  const [level,u,d,yaw]=stops[id]
  resetTerminal(w)
  const [x,z]=aircraft([u,d])
  Object.assign(w,{x,z,yaw,level,facing:yaw,height:levels[level],pitch:-.047,zone:'terminal',
    first:true,jetway:true,follow:false,auto:null,leaving:false,toExit:false})
  if(id==='curb'||id==='transit')w.stamps={}
  arriveAtStop(w,id)
}

export function navigateTerminal(w,id){
  if(!stops[id]||w.ride||w.ramp||!w.jetway||!['gate','terminal'].includes(w.zone))return false
  const [target,u,d]=stops[id]
  let level=w.zone==='gate'?2:w.level
  let start=local(w),points=[]
  const link=dest=>{
    const leg=pathOnFloor(level,start,dest)
    if(!leg)return false
    points.push(...leg.map(aircraft))
    start=dest
    return true
  }
  if(w.zone==='gate'){
    const segment=hallRoute([w.x,w.z],[-12,-91.34])
    if(!segment.length)return false
    points.push(...segment,[-12,-92.66])
    start=[0,.66]
  }
  while(level!==target){
    const up=level<target,top=up?level+1:level
    const [i,b]=top===2&&(start[1]<42||(!up&&d<47)||up&&d<34)?stairs[0]:stairs[top===1?2:1]
    const x=i+(up?2:0)
    if(!link([x,up?b+13:b-1]))return false
    start=[x,up?b-1:b+13]
    points.push(aircraft(start))
    level+=up?1:-1
  }
  if(id==='gate'){
    if(!link([0,.6]))return false
    points.push([-12,-91.24],[-12,-80])
  }else if(!link([u,d]))return false
  w.auto={points,up:target>=w.level,terminal:id}
  w.follow=false
  return true
}
export function arriveAtStop(w,id){
  const yaw=stops[id][3]
  w.facing=w.yaw=yaw
  w.pitch=id==='rank'?-.204:id==='board'?.476:id==='curb'?.079:id==='kiosk'?-.268:id==='gate'?.055:id==='reclaim'?-.19:-.06
  w.lastStop=id
}
const departure=['kiosk','bag','security','border']
const arrival=['immigration','reclaim','customs']
const next=(w,stages)=>stages.find(k=>!w.stamps?.[k])
function nearStop(w){
  const [u,d]=local(w)
  if(w.level===2){
    for(const [key,points] of Object.entries(counters)){
      if(Math.abs(d-points[0][1])<1.53&&points.some(([x])=>Math.abs(x-u)<1.25))return key
    }
    if(d>86&&d<91.75&&Math.abs(u-32*Math.round(u/32))<3.6)return 'board'
  }else if(w.level===1){
    if(d>35.7&&d<38.67&&Math.abs(u)<17.35)return 'immigration'
    if(d>63.5&&d<66.4&&Math.abs(u)<10.3)return 'customs'
  }
  return Object.keys(stops).find(key=>{
    const [l,x,z,,,action]=stops[key]
    return action&&w.level===l&&Math.hypot(u-x,d-z)<(key==='board'?2:1.35)
  })
}
function atLift(w){
  const [u,d]=local(w)
  return lifts.find(([x,z,low])=>w.level>=low&&Math.abs(u-x)<1.36&&d>z+1.51&&d<z+4.25)
}

function targetFor(w){
  const d=-w.z-92
  if(w.level===2){
    if(Math.abs(w.x+12-26)<2&&d>15&&d<19)return 'immigration'
    return (d>=33&&next(w,departure))||'gate'
  }
  if(w.level===1&&w.stamps?.cab&&nearStop(w)==='cab')return 'rank'
  if(w.level===1)return (d<71&&next(w,arrival))||(d>96?'info':w.stamps?.info?'rail':'exit')
  return d<50?'rail':'lift0'
}
export function terminalLabel(w){
  if(w.ride)return '电梯运行中'
  if(w.ramp)return '自动扶梯'
  const k=nearStop(w)
  if(k)return stops[k][4]
  const [u,d]=local(w)
  if(atLift(w))return '电梯厅'
  if(w.level===0)return d<52?'地下停车场':'机场快线'
  if(w.level===1&&d>96&&Math.abs(u)>5)return stops[u<0?'bus':'rank'][4]
  if(w.level===1)return d<41?'入境大厅':d<61?'行李提取':d<71?'海关':d>96?'接机平台':'到达大厅'
  if(d<34){
    if(onBelt(u,d))return '自动步道'
    if(d<11&&Math.abs(u)>36)return u<0?'G03 候机区':'G04 候机区'
    if(d>19&&u<-30)return '贵宾休息室'
    if(d>19&&u<-5)return '免税店'
    if(d>19&&u>4&&u<21)return '餐厅'
    return '空侧商业街'
  }
  return d<42?'出境查验':d<56?'安检通道':d>96?'落客平台':'出发大厅'
}
export function terminalAction(w){
  if(w.ride)return '乘梯中'
  if(w.ramp)return '随梯前行'
  const lift=atLift(w)
  if(lift)return '乘电梯到 '+deckNames[w.level===lift[2]?2:w.level-1]
  const k=nearStop(w)
  if(k&&!w.stamps?.[k])return stops[k][5]
  return '前往'+stops[targetFor(w)][4]
}
const receipts={board:'航班动态已更新',kiosk:'已领取登机牌',bag:'已托运行李 1 件',security:'安检完成',border:'出境查验完成',
  immigration:'入境查验完成',reclaim:'已领取行李 1 件',customs:'海关查验完成',duty:'已选购旅行用品',food:'简餐已下单 · 取餐号 18',
  lounge:'贵宾室已登记',g03:'G03  ·  CX 380  新加坡',g04:'G04  ·  NH 860',info:'左侧机场巴士 · 右侧出租车 · B1 机场快线',
  cab:'已取号 A028 · 右侧乘车',rail:'机场快线车票已领取',carpark:'停车位置已记录 · B1'}
export function useTerminal(w,a){
  if(w.ride||w.ramp)return
  const lift=atLift(w)
  if(lift){
    const to=w.level===lift[2]?2:w.level-1
    w.ride={lift,from:w.level,to,at:w.time,start:local(w),first:w.first}
    w.first=true;w.pitch=0;w.yaw=w.facing=0;return
  }
  const k=nearStop(w)
  if(k&&!w.stamps?.[k]){
    const seq=departure.includes(k)?departure:arrival.includes(k)?arrival:null
    if(seq&&next(w,seq)!==k){
      const dest=next(w,seq)
      w.notice='请先前往'+stops[dest][4]
      navigateTerminal(w,dest)
    }else{
      w.stamps??={}
      w.stamps[k]=true
      w.notice=receipts[k]+(k==='kiosk'||k==='board'?' · '+(a.fmc.flightNo||(w.wide?'CZ380':'CX748'))+' · G0'+(a.ground.stand+1):'')
    }
  }else if(!navigateTerminal(w,targetFor(w)))w.notice='请先离开设备边缘再导航'
  w.noticeUntil=w.time+3
}
export function rideStep(w){
  const {lift:[u,d],from,to,at,start,first}=w.ride
  const t=w.time-at,alpha=ease((t-1.55)/3.35)
  const into=ease(t/.92)-ease((t-5.55)/.95)
  const dest=[u,d+3]
  const outside=t<3?start:dest
  ;[w.x,w.z]=aircraft([outside[0]+(u-outside[0])*into,outside[1]+(d-outside[1])*into])
  w.height=levels[from]+(levels[to]-levels[from])*alpha
  w.level=alpha<.5?from:to
  w.yaw=w.facing=Math.PI*(1-ease((t-.64)/.84))
  w.blend=0
  if(t>=6.5){w.ride=null;w.first=first;w.height=levels[to]}
}
