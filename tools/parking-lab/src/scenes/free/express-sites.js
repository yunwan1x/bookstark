import {trafficModel,freightSize} from '../highway/highway-sim.js'
import {apron,booths,channels,fan,tollTraffic,tollEdge} from '../highway/toll-layout.js'
import {entryPlane,entryHalf,entrance,serviceFleet,chargers,pumps,checkBay} from '../highway/service-plan.js'
import {spurPath,stopObstacles,outerEdge,barrier,parkingPlace} from '../highway/highway-stops.js'

const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v))
const xyz=p=>[p.x,p.z,p.y]
const blend=t=>clamp(t)**2*(3-2*clamp(t))
// The rightmost lane has its own detector and an eight-metre island pitch.
// It remains a live AI freight queue until a player truck takes the route.
const wideLane=booths.length-1,truckChannels=[...channels,booths[wideLane]]

// Adapt the existing station/lateral coordinates to a level, fixed site.
// Cross sections, contact footprints and the detailed highway models all
// read the same frame. Positive d is forward, l is right.
function station(data,key,kind,name,base,entry=false){
  const {yaw}=base,c=Math.cos(yaw),sn=Math.sin(yaw)
  const world=(l=0,d=0)=>({x:base.x+c*l+sn*d,z:base.z+sn*l-c*d,y:base.y,yaw,
    gradeAngle:0,bankAngle:0,crossSlope:0})
  const local=p=>({l:(p.x-base.x)*c+(p.z-base.z)*sn,s:(p.x-base.x)*sn-(p.z-base.z)*c,y:base.y})
  const box=({x,d,w,l,h,angle=0,...opts})=>({...world(x,d),w,l,h,yaw:yaw+angle,...opts})
  const toll=kind==='toll',refuge=kind==='emergency'
  const sim={door:0,people:[],time:0,gates:channels.map(()=>0)}
  const site={s:0,key,kind,name,entry,toll,refuge,base,world,local,box,sim,
    network:{pose:(s,l)=>world(l,s),stops:sim},bounds:[]}
  data.sites.push(site)
  return site
}
function toll(net,data,entry){
  const x=entry?1200:2630,sign=entry?1:-1
  const base={x:x-sign*7.5,z:-2030,y:0,yaw:entry?0:Math.PI}
  const site=station(data,entry?'qing':'bin','toll',entry?'青岚收费站':'滨河收费站',base,entry)
  const {world,sim}=site
  sim.plaza=tollTraffic(trafficModel,freightSize,true)
  sim.arms=booths.map((x,i)=>site.box({x,d:i<4?-2.92:2.92,w:4.21,l:.2,h:1.33,name:'收费栏杆'}))
  const points=[],lo=entry?-410:-304,hi=entry?304:410
  let last
  for(let d=lo;d<=hi;d+=2){
    const q=apron(d),a=4+4*q,b=11+71*q
    const l=world(a,d),r=world(b,d)
    const row={l,r,d,left:l,right:r}
    // Leave the whole city intersection open at the near end.
    const inCity=(entry?-d:d)>395
    if(last&&!inCity){
      data.rail(last.l,l);data.rail(last.r,r)
    }
    last=inCity?null:row
    site.bounds.push(row)
    points.push(xyz(world(fan(d,channels[1]),d)))
  }
  const id=entry?'qingToll':'binToll'
  const road=net.add(id,entry?'split':'binIn',entry?'qingOut':'hubEast',points,
    {name:site.name+(entry?' · 入口':' · 出口'),kind:'toll',width:7,searchWidth:95,limit:20,
      lanes:1,oneWay:true,custom:true})
  site.road=road
  net.place(site.key,site.name,road.id,road.points[-lo/2-3].s)
  for(const o of stopObstacles(site))net.solid(site.box({...o,name:'收费岛'}))
  // Keep protected lanes continuous from the last room to change lanes,
  // so the wrong-way queue and freight traffic cannot be shortcut.
  for(const dir of [-1,1])for(let i=0;i<=6;i++){
    const d=dir*(174+i*3.2)
    for(const x0 of [37.5,57]){
      const x=tollEdge(d,x0),post=site.box({x,d,w:.36,l:.36,h:.9,name:'导流柱'})
      net.solid(post)
      ;(site.posts??=[]).push(post)
    }
  }
}
function stop(net,data,road,emergency){
  const mid=road.length/2,shift=2.4
  const site=station(data,emergency?'emergency':'service',emergency?'emergency':'service',
    emergency?'应急停车带':'云栖服务区',road.pose(mid,shift))
  const {world,bounds}=site
  const points=[]
  let prev
  for(let d=-mid;d<=mid;d+=5){
    const clearance=emergency?.28*blend((d-6)/11)*blend((49-d)/17):0
    const path=(spurPath(site,d)+shift+clearance)*blend((mid-Math.abs(d))/61)
    points.push(xyz(road.pose(mid+d,path)))
  }
  // Remove just the verge on the side of the stop. Offset 9.49 hides
  // the sub-centimetre gap between adjacent asphalt triangles.
  road.openings.push({side:1,start:mid-344,end:mid+344})
  for(let d=-344;d<=344;d+=2){
    const a=9.49-shift,k=blend((344-Math.abs(d))/40)
    const r=world(a+(outerEdge(site,d)-a)*k,d)
    bounds.push({l:world(a,d),r,right:r,d})
    if(prev)data.rail(prev,r)
    prev=r
  }
  const first=emergency?-188:-144,last=emergency?88:144
  for(let d=first;d<last;d+=4)data.rail(world(8.9,d),world(8.9,d+4))
  if(emergency)data.rail(world(barrier,-148),world(barrier,-21),false)
  net.solid(site.box({x:8.96,d:first-.62,w:.47,l:1.54,h:1.94,name:'分流防撞桶'}))
  const spur=net.add(site.key+'Lane',road.from,road.to,points,{name:site.name,kind:'service',
    width:7,searchWidth:115,oneWay:true,limit:emergency?30:20,custom:true})
  site.road=spur
  const at=d=>spur.points[(mid+d)/5].s
  net.place(site.key,site.name,spur.id,at(0))
  for(const o of stopObstacles(site)){
    const carOnly=!emergency&&(o.w>10&&o.d===0)
    net.solid(site.box({...o,name:site.name+'设施',carOnly}))
  }
  if(!emergency){
    net.place('fuel','云栖加油站',spur.id,at(90),56.89-spurPath(site,90))
    net.place('charge','云栖充电区',spur.id,at(-40)-1.56,42.44-checkBay).yaw=site.base.yaw-Math.PI/2
    // The angled stops share one narrow, fenced access lane. A static
    // coach in the first stall blocks the 12 m player's swept path even
    // when the next stall is empty. Lay over behind the hall instead.
    let stage=0
    site.sim.parked=serviceFleet(0,trafficModel,freightSize).map(o=>{
      if(o.type==='truck'){
        o.s=-87;o.offset=61.3+4*stage++;o.angle=Math.PI
      }
      const pose=world(o.offset,o.s)
      Object.assign(o,pose,{yaw:pose.yaw+o.angle,name:'停放车辆',detailRange:8,truckRange:18})
      net.solid(o)
      return o
    })
    // Only the frontage beside the glazed automatic doors opens into
    // the walkable hall. Low kerbs are passable on foot.
    function fit(x,d,w,l,h=2.2){net.solid(site.box({x,d,w,l,h,name:'服务大厅'}))}
    for(let j=-16;j<=16;j++)if(Math.abs(j*3-entrance)>2.31&&Math.abs(j*3+14)>2.41)
      fit(46.56,j*3,.17,.17,.89)
    for(const z of [-41,-28,-21,-7,2,19,31,40])fit(51.524,z,1.34,3.54,1.24)
    for(const z of [-17,-3,16,26,36])fit(51.543,z,.65,2.25,.91)
    for(let i=-3;i<=3;i++)fit(50.978,entrance+i*.78,4.16*Math.sqrt(1-(i*.78/2.77)**2),.79,.56)
    fit(64.7,-4,16,.17);fit(64.7,24,16,.17);fit(72.65,10,.2,28)
    fit(66.9,-29.3,20.6,50.4);fit(66.9,39,20.6,29.9)
    fit(entryPlane,(-4+entrance-entryHalf)/2,.16,entrance-entryHalf+4)
    fit(entryPlane,(24+entrance+entryHalf)/2,.16,24-entrance-entryHalf)
    for(const x of [58.726,65.757])for(const d of [2,18])fit(x,d,.51,.58)
    for(const [x,d,w,l] of [[69.5,10.1,2.1,5.6],[69,1.1,2.6,7.4],[68.7,17.4,3,5.7],
      [62.5,16.9,1,3.8],[64.5,22.2,5,.7],[59.9,-.35,1.04,5.7],[62.6,-.35,1.04,5.7],[65.1,-1.9,1.04,2.7]])
      fit(x,d,w,l,1.21)
  }
}
export function expressSites(net,data,{rest,bay}){
  toll(net,data,true);toll(net,data,false)
  stop(net,data,rest,false);stop(net,data,bay,true)
  const road=net.get('forecourt')
  if(road){
    const mid=road.length/2
    const court=station({sites:[]},'forecourt','service',road.name,road.pose(mid-92,-56.9))
    court.fuelOnly=true
    court.road=road
    net.pumps=court
    for(const x of pumps)net.solid(court.box({x,d:92,w:1.19,l:22.1,h:2.5,name:'西郊加油岛'}))
    net.solid(court.box({x:74.79,d:90,w:9.1,l:24.02,h:4.9,name:'便利店'}))
    net.solid(court.box({x:44.31,d:69.38,w:2.94,l:.8,h:10.8,name:'油价牌'}))
    Object.assign(net.places.find(p=>p.key==='forecourt'),road.pose(mid),{s:mid,offset:0})
  }
  const g3=net.get('G3')
  net.place('highway','G3 北岭高速','G3',Math.round(g3.length*.3),6.15)
}

function levelAt(site,p){
  const {l,s}=site.local(p)
  if(site.refuge)return l>=14.36&&l<16.6&&s>=-200&&s<24?.014:undefined
  if(l<45.27||l>72.66||Math.abs(s)>54.5)return
  if(l>=entryPlane)return s>-4&&s<24?.145:undefined
  const ramp=s>8&&s<12||s> -16&&s< -12
  if(!ramp&&l<46.16)return
  return .127*(ramp?clamp((l-45.27)/.96):1)
}
function outlet(a,diesel){
  if(Math.abs(a.s-92)<10.6&&pumps.some(x=>Math.abs(x-a.l)<3.05)){
    if(diesel&&Math.abs(a.l-pumps[0])>=3.05)return 'petrol'
    return 'fuel'
  }
  for(const mid of chargers){
    const along=(a.s-mid)/3.28,index=Math.round(along)
    if(index>=-2&&index<=1&&index!==0&&Math.abs(along-index)<.45&&a.l>39.15&&a.l<43.89)return 'charge'
  }
}

// Gate authority belongs to a channel, not to the car. Record a passage
// only after the axle crosses the raised arm. Payments are local simulation.
export function expressState(net,data){
  const fleet=net.expressTraffic=[]
  let duty=null,personal
  let op,receipt=null,paid=0,odometer=0,refuel=56,charge=61,request=null,flash='',until=0,clock=0
  function tell(text,seconds=4){
    flash=text;until=clock+seconds
    data.message=text
    return text
  }
  function action(){
    const fn=op
    op=null;data.actionLabel=''
    return fn?.()||''
  }
  function prompt(label,fn){
    data.actionLabel=label
    op=fn
  }
  // Game tariffs only. Lock the weight class at entry, even if the game
  // is reloaded or the truck is unloaded before reaching the exit.
  function tariff(){
    if(duty?.heavy==='stake')return 52+Math.round(2.6*tonnes())
    return duty?.heavy==='coach'?80:48
  }
  function tonnes(){
    return clamp(duty?.massKg/1000||12.6+(duty?.load||0),12.6,28.6)
  }
  function exitPrice(){
    return Math.max(1,Math.round(((receipt?odometer-receipt.start:0)/1000)*(receipt?.cents??tariff())/100))
  }
  function gate(site,local,state,dt){
    const {vehicle,car}=state,{l,s}=local,{sim,entry}=site
    const truck=duty?.heavy==='stake',lanes=truck?truckChannels:channels
    const idx=lanes.findIndex(x=>Math.abs(l-x)<2.04)
    if(truck)sim.gates[3]??=0
    const ticket=idx>0,price=exitPrice()
    const goal=entry?(truck?'称重取卡':'取卡'):'缴费 '+price+' 元'
    const at=s<.8&&s> -12,correct=Math.cos(vehicle.pose.yaw-site.base.yaw)>.85
    const open=()=>{
      sim.active=idx
      // The axle clears the barrier several metres after authorization.
      // Crossing a distance bracket in that interval must not change the fare.
      sim.fare=entry?undefined:price
      sim.passed=false
      return tell((entry?'入口已记录':'出口已确认')+' · 等待抬杆',1)
    }
    if(s<=-21||s>12){sim.active=-1;sim.fare=undefined}
    if(s> -124&&s<=-24)data.message=site.name+' · 左侧 ETC 20 km/h，中间两条人工通道'
    if(truck&&s> -288&&s<=-21){
      const error=fan(s,booths[wideLane])-l
      data.message=site.name+' · 最右侧超宽车道 · '+(Math.abs(error)<1.25?'保持居中':error>0?'靠右驶入':'靠左调整')
    }else if(duty?.heavy==='coach'&&s> -230&&s<=-21)data.message=site.name+' · 客车走人工通道或左侧 ETC'
    if(truck&&s>=12&&s<248&&l>tollEdge(s,57))data.message='沿超宽车道驶出 · 注意左侧车流'
    if(idx>=0&&s> -21&&s<3&&correct){
      if(sim.active===idx)data.message=sim.gates[idx]<.93?'请等栏杆抬起':'绿灯放行 · 缓慢通过'
      else if(ticket){
        const lane=truck?(idx===3?'超宽车道':'人工通道')+' · '+tonnes().toFixed(1)+' 吨':'人工通道'
        data.message=lane+' · 停稳后'+goal
        if(at&&Math.abs(vehicle.v)<.034&&!state.walker)prompt(goal,open)
      }else{
        if(Math.abs(vehicle.v)>20/3.6)data.message='ETC 请降到 20 km/h 以内'
        else open()
      }
    }
    if(idx>=0&&sim.active===idx&&s>3.1&&!sim.passed&&sim.gates[idx]>=.9){
      sim.passed=true
      const type=ticket?'人工':'ETC'
      if(entry){
        receipt={start:odometer,type}
        if(duty?.heavy)receipt.cents=tariff()
        tell('青岚入口 · '+type+' 已通行，请沿加速车道汇入',6)
      }else{
        const fare=sim.fare??price
        paid+=fare
        receipt=null
        tell('滨河出口 · '+type+' 已扣费 '+fare+' 元 · 前往双桥路',6)
      }
    }
    for(let i=0;i<lanes.length;i++){
      const near=i===idx&&Math.abs(s-2.92)<(car?.l??5)*.5+.58
      if(i===sim.active)sim.gates[i]=clamp(sim.gates[i]+dt*1.27)
      else if(!near)sim.gates[i]=clamp(sim.gates[i]-dt*.85)
      if(i===3)sim.plaza.arms[wideLane]=sim.gates[i]
      else if(sim.gates[i]<.91)data.obstacles.push(sim.arms[4+i])
    }
    for(let i=0;i<booths.length;i++){
      if(i<4||i>=7)if(!(sim.plaza.arms[i]>=.91))data.obstacles.push(sim.arms[i])
    }
  }
  function replenish(site,local,state,dt){
    const {vehicle,walker,car}=state,{sim}=site
    sim.walker=walker?site.local(walker):null
    sim.visitor=sim.walker||local
    sim.actorRange=sim.walker?39:23
    const a=sim.walker
    const near=a&&Math.abs(a.s-entrance)<2.04&&Math.abs(a.l-entryPlane)<2.75
    sim.door=clamp(sim.door+dt*(near?1.64:-.85))
    if(sim.door<.994){
      for(const sign of [-1,1]){
        const w=entryHalf*(1-sim.door)
        data.obstacles.push(site.box({x:entryPlane,d:entrance+sign*(entryHalf-w/2),l:w,w:.114,h:3.08,name:'感应门'}))
      }
    }
    if(a&&a.l>entryPlane&&a.s>-4&&a.s<24)data.message='云栖服务大厅 · 前方服务台，左右为茶饮区、司机之家和特产店'
    if(duty?.heavy&&!walker){
      const {s,l}=local
      if(s> -246&&s< -65&&l>8.6&&l<19.5)data.message='云栖服务区 · 分隔岛左侧为大车休息区'
      if(Math.abs(s)<65&&l>9.2&&l<19.5)
        data.message='大车休息区 · 对齐斜列标线，挂 P 熄火后按 U 休息'
      if(Math.abs(s)<29&&Math.abs(l-checkBay)<5.8)
        data.message=Math.abs(s)<1.22&&Math.abs(l-checkBay)<.85?
          '大车检查位 · 停稳挂 P 可下车检查':'大车检查位 · 对齐白色四角停稳'
    }
    equipment(outlet(local,duty?.heavy),vehicle,car,dt)
  }
  function equipment(port,vehicle,car,dt){
    const parked=vehicle.gear==='P'&&Math.abs(vehicle.v)<.02
    const diesel=!!duty?.heavy
    if(request&&(!parked||port!==request||diesel&&duty.engine)){
      request=null
      tell('已断开设备',1.8)
    }
    if(!port)return
    if(port==='petrol'){data.message='请前往蓝色 0 号柴油岛';return}
    const fuel=port==='fuel',name=fuel?(diesel?'加柴油':'加油'):'充电'
    if(fuel?car?.ev:!(car?.ev||car?.phev)){
      data.message=fuel?'纯电车型请前往充电区':'燃油车型请前往加油站'
      return
    }
    if(!parked){data.message='停稳挂 P 后可'+name;return}
    if(diesel&&duty.engine){data.message='停稳挂 P 后熄火，再加柴油';return}
    if(request){
      if(fuel){
        refuel=clamp(refuel+dt*(diesel?100*8/car.tank:2),0,100)
        if(diesel)duty.fuel=refuel/100
      }
      else{
        charge=clamp(charge+dt*.8,0,100)
        if(duty)duty.charge=charge/100
      }
      if((fuel?refuel:charge)>=100){
        request=null
        return tell(name+'完成 · 已断开设备')
      }
    }
    const level=fuel?refuel:charge
    // The bus battery also supplies auxiliaries while parked. Match the
    // rounded dashboard reading after the charging contactor opens.
    const percent=duty&&!diesel?Math.round(level):Math.floor(level)
    data.message=(fuel?'油量 ':'电量 ')+percent+'%'+(request?' · '+name+'中':'')
    if(request||percent<100)prompt((request?'停止':'开始')+name,()=>{
      request=request?null:port
      return tell(request?name+'已开始':'已断开设备',1)
    })
  }
  // A handover changes vehicles while the road keeps running. Park the
  // original ticket and barrier state with its vehicle, disconnect hoses
  // and never write a duty vehicle's account into a personal save.
  function switchVehicle(next){
    if(duty)duty.tolls=current()
    else personal=current()
    duty=next
    request=null;until=0
    restore(duty?duty.tolls||{}:personal)
    if(!duty)personal=null
  }
  function update(dt,state){
    const {vehicle}=state,p=vehicle?.pose
    data.obstacles.length=fleet.length=0
    data.message=data.actionLabel=''
    op=null
    if(!p)return
    if((state.bus??null)!==duty)switchVehicle(state.bus??null)
    clock+=dt
    const ds=Math.abs(vehicle.v||0)*dt
    odometer+=ds
    if(duty?.heavy)refuel=clamp(duty.fuel)*100
    else if(duty)charge=duty.charge*100
    else{
      if(state.car?.ev||state.car?.phev)charge=Math.max(0,charge-ds/4900)
      if(!state.car?.ev)refuel=Math.max(0,refuel-ds/6800)
    }
    if(net.pumps&&Math.abs(p.x-net.pumps.base.x)<160&&Math.abs(p.z-net.pumps.base.z)<95){
      net.pumps.sim.time=clock
      const port=outlet(net.pumps.local(p),duty?.heavy)
      equipment(port==='charge'?null:port,vehicle,state.car,dt)
    }
    for(const site of data.sites){
      const {sim,base}=site
      if(Math.abs(base.z-p.z)>600||Math.abs(base.x-p.x)>600){
        sim.active=-1;sim.fare=undefined
        if(site.toll)sim.gates.fill(0)
        continue
      }
      const local=site.local(p)
      sim.time=clock
      if(site.toll){
        sim.plaza.update(site.network,0,0,clock)
        gate(site,local,state,dt)
        for(const o of sim.plaza.vehicles){
          if(o.visibility<.22||o.plazaLane===wideLane&&duty?.heavy==='stake')continue
          o.detailRange=Math.min(o.detailRange,8)
          o.truckRange=22
          fleet.push(o)
          if(Math.abs(o.x-p.x)<26&&Math.abs(o.z-p.z)<26)data.obstacles.push(o)
        }
      }else if(site.refuge){
        if(local.l>8.98&&Math.abs(local.s)<160&&!state.walker&&(!state.bus||duty?.heavy)){
          const stopped=vehicle.v===0&&(!vehicle.rigid||vehicle.rigid.still)
          const parked=stopped&&parkingPlace(site,{s:local.s,offset:local.l,yaw:p.yaw,v:0},base.yaw)
          data.message=parked?'应急停车带 · 已停稳 · Y 下车检查':'应急停车带 · 仅限紧急情况，请顺向停入黄框'
        }
      }else{
        fleet.push(...sim.parked)
        replenish(site,local,state,dt)
      }
      for(const o of sim.people){
        if(Math.abs(o.x-p.x)<15&&Math.abs(o.z-p.z)<15){
          data.obstacles.push({x:o.x,z:o.z,y:0,w:2*o.radius,l:2*o.radius,h:1.72,yaw:0,name:'行人'})
        }
      }
    }
    if(!data.message&&duty?.heavy&&!state.walker){
      const grade=vehicle.pose.gradeAngle||0,road=state.info?.road
      if(road?.kind==='highway'&&Math.abs(grade)>.011){
        const per=Math.abs(100*Math.tan(grade)).toFixed(1)+'%'
        data.message=grade>0?'上坡 '+per+' · 留意挡位及转速':'连续下坡 '+per+' · 留意缓速器和制动温度'
      }else if(road?.kind==='alley'||road?.lot||road?.kind==='city'&&road.width<7.4)
        data.message='前方狭窄 · 大车请绕行主路'
    }
    if(clock<until&&!data.actionLabel)data.message=flash
  }
  function snapshot(){return personal||current()}
  function dutySnapshot(){return duty?current():null}
  function current(){
    const active=data.sites.find(p=>p.toll&&p.sim.active>=0)
    const gate=active&&{key:active.key,index:active.sim.active,lift:active.sim.gates[active.sim.active],
      passed:!!active.sim.passed,fare:active.sim.fare}
    return {receipt,paid,odometer,refuel,charge,gate}
  }
  function restore(obj){
    if(!obj)return
    const valid=(v,def,max=1e10)=>Number.isFinite(v)?clamp(v,0,max):def
    odometer=valid(obj.odometer,0)
    receipt=obj.receipt?{start:valid(obj.receipt.start,0,odometer),type:obj.receipt.type==='ETC'?'ETC':'人工'}:null
    for(const site of data.sites)if(site.toll){
      site.sim.active=-1
      site.sim.gates.length=duty?.heavy==='stake'?truckChannels.length:channels.length
      site.sim.gates.fill(0)
      site.sim.passed=false;site.sim.fare=undefined
    }
    if(duty?.heavy&&receipt&&Number.isInteger(obj.receipt.cents))receipt.cents=clamp(obj.receipt.cents,48,127)
    const gate=obj.gate,site=data.sites.find(p=>p.toll&&p.key===gate?.key)
    if(site&&Number.isInteger(gate.index)&&gate.index>=0&&gate.index<(duty?.heavy==='stake'?truckChannels:channels).length){
      site.sim.active=gate.index
      site.sim.gates[gate.index]=valid(gate.lift,0,1)
      site.sim.passed=gate.passed===true
      if(!site.entry)site.sim.fare=Number.isSafeInteger(gate.fare)&&gate.fare>0?gate.fare:exitPrice()
    }
    paid=valid(obj.paid,0)
    refuel=valid(obj.refuel,56,100);charge=valid(obj.charge,61,100)
  }
  function walkHeight(p){
    for(const site of data.sites){
      if(site.toll||Math.abs(p.z-site.base.z)>220||Math.abs(p.x-site.base.x)>220)continue
      const y=levelAt(site,p)
      if(y!==undefined)return y
    }
  }
  return Object.assign(data,{update,action,snapshot,dutySnapshot,restore,walkHeight,message:'',actionLabel:''})
}
