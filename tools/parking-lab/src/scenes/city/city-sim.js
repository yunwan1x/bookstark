import {chassis} from '../highway/highway-chassis.js'
import {wheelAngle} from '../highway/highway-sim.js'
import {curvature} from '../../physics/physics.js'
import {LEN,clamp,pose,rise,edge,throughLane,lanes,limits} from './route.js'
import {start,step,SZ,requestLane,note,cue,passClear} from './drive.js'
import {turns} from './platoon.js'
import {vehicleStream} from './flow.js'

// Stations are in metres along the centre of the through lane. Unlike the
// rolling motorway, this bounded trip has a fixed, world-space centreline.
function road(s,x=0){
  const p=pose(s,x)
  return {...p,gradeAngle:p.pitch,bankAngle:0}
}
// Keep the cockpit and its millimetre-spaced instruments near the origin.
// Road vertices and actors remain in their streaming tile's world frame.
const network={locate:()=>null,current:null,pose(s,x=0,origin=0){
  const p=road(s,x),base=pose(origin)
  p.x-=base.x;p.y-=base.y;p.z-=base.z
  return p
}}

const laneAt=(s,x)=>lanes(s)<.5?0:clamp(Math.round(x/3.6),0,throughLane(s))
export function createCity(car,seed=0){
  let q=start(seed),ride,elapsed=0,frames=0,mode='assist',input={},history=[]
  const ego={id:0,l:car.l,w:car.w,h:car.h}
  const sim={network,ego,get city(){return q},get mode(){return mode},get throttle(){return q.gas},
    setMode,setInput,tick,retry,reset,rate:1,traffic:[],time:0}
  function setMode(value){
    if(!['assist','auto','manual'].includes(value)||value===mode)return
    if(mode==='manual'){
      // Take over gradually, even if control changed halfway through a turn.
      q.lane=q.to=q.from=laneAt(q.s,q.off)
      if(q.s>=3690&&q.s<4020)q.lane=q.to=q.from=1
      q.elapsed=3
    }
    mode=value;q.manual=mode==='manual';q.auto=mode==='auto'
    if(q.manual)q.blink=0
    if(!q.auto)sim.rate=1
    input={};q.gas=q.brake=false
    update()
  }
  function setInput({steer=0,angle=null,gas=false,brake=false}={}){
    if(angle!==null)setMode('manual')
    if(mode==='auto'&&(gas||brake||steer))setMode('assist')
    if(mode==='assist'&&steer&&input.steer!==steer)requestLane(q,steer>0?1:0)
    input={angle,steer:clamp(steer,-1,1)}
    q.gas=gas&&!brake;q.brake=brake
  }
  function copyTrip(q){
    return {...q,starts:{...q.starts},events:q.events.slice(),done:{...q.done},
      platoon:q.platoon.map(c=>({...c})),homeCars:q.homeCars.map(c=>({...c}))}
  }
  function remember(){
    // Decisions are append-only. Copy the small list, never the scene or
    // traffic meshes. Thin out long idle periods without losing a junction.
    const snap={q:copyTrip(q),
      heading:ego.yaw,path:ego.pathYaw,wheel:ego.wheel,frames}
    if(history.length>64&&history.at(-64).q.s===q.s)history.splice(-63,1)
    history.push(snap)
  }
  function restore(snapshot){
    const saved=snapshot?.q
    if(saved)q=copyTrip(saved)
    frames=snapshot?.frames||0;elapsed=0
    mode='assist';q.manual=q.auto=q.gas=q.brake=q.finish=false
    input={};q.parked=0;sim.rate=1
    const p=road(q.s,q.off)
    Object.assign(ego,p,{s:q.s,offset:q.off,v:q.v,a:0,wheel:snapshot?.wheel||0,yaw:snapshot?.heading??p.yaw})
    ride=chassis(car,ego,snapshot?.path??p.yaw)
    update()
  }
  function reset(next=q.seed){
    q=start(next&31);history=[];restore();remember()
  }
  function retry({s,t=q.t}={}){
    const i=Math.max(0,history.findLastIndex(h=>s===undefined?h.q.t<=t-8:h.q.s<=s-80))
    history.length=i+1
    restore(history[i])
  }
  function intervene(id,title,text){
    note(q,id,false,title,text)
    q.flashed='循迹辅助介入';q.flashUntil=q.t+2
    setMode('assist')
  }
  function sideConflict(s,off,half){
    // Avoid steering through a passing vehicle, especially a long one with
    // its cab ahead of the driver but its rear axle still alongside.
    const touches=(gap,x,v,long)=>{
      if(Math.abs(x-q.off)<1.5||Math.abs(x-off)>half+(long?1.72:1.34))return false
      const closing=gap>0?q.v-v:v-q.v
      return Math.abs(gap)<car.l*.5+(long?7.4:4.4)+Math.max(0,closing)*1.35
    }
    if(s>905&&s<1345&&q.coachS<1339&&touches(q.coachS-s,3.6,q.coachV,true))return true
    if(s<1398||s>=3930)return false
    if(!q.merged&&touches(q.sideOffset,3.6,q.passSpeed,false))return true
    for(const c of q.platoon){
      if(turns(q,c)&&c.s>=1830||c.s>=3930)continue
      if(touches(c.s-s,c.offset,c.v,c.freight||c.transit))return true
    }
    return false
  }
  function freeSteer(from,travel){
    const scale=Math.max(36,q.v*q.v),max=wheelAngle(car,6.5/scale)
    const turn=input.angle??wheelAngle(car,(input.steer||0)*3.7/scale)
    const rate=SZ*Math.max(38,320/(1+q.v*.21))
    ego.wheel+=clamp(clamp(turn,-max,max)-ego.wheel,-rate,rate)
    const previous=ego.pathYaw
    ride.drive(SZ,travel,clamp(curvature(car,ego.wheel),-6.5/scale,6.5/scale),from)
    const s=q.s,mid=pose(ego.s+travel*.5)
    const angle=(previous+ego.pathYaw)*.5-mid.yaw
    const off=q.off+travel*Math.cos(mid.pitch)*Math.sin(angle)
    const half=car.w*.5+Math.min(.64,Math.abs(Math.sin(angle))*car.l*.42)
    let left=-1.86+half,right=edge(s)-half
    if(s>=3928&&s<4020)left+=lanes(s)*3.6
    if((s>=623&&s<850)||(s>=930&&s<1395&&q.peak))right=Math.min(right,1.84-half)
    if(s>900&&s<1070||s>2940&&s<3270)right=Math.min(right,5.46-half)
    if(s>1392&&s<2270){
      if(s>=1940&&off>5.4-half)return intervene('tunnel','快速路选道','外侧两车道去长青隧道，回到快速路方向。')
      right=Math.min(right,1.86+3.6*throughLane(s)-half)
    }
    const conflict=sideConflict(s,off,half)
    if(s>=1692&&s<1850&&q.leftOnly)left=1.8+half
    if(s>=4750&&s<=4785&&off>1.9)q.passBay=true
    if(s>=4733&&s<4780&&!passClear(q)&&off<.22+2.12*rise(4740,4759,s)){
      q.passBay=true
      return intervene('pullout','错车道','前方窄路有来车，提前驶入右侧的加宽处等候。')
    }
    if(s>=3760&&s<3890&&off<2.45)return intervene('exit','提前准备出口','在导流线前预留距离，提前进入右侧出口车道。')
    if(s>=1645&&s<1692&&q.leftOnly&&off<2.2)return intervene('lateLane','可变车道','上方指示要求左转，前往滨河街需要提前进入直行车道。')
    if(s>=6340&&off<1.1)return intervene('pickup','靠边接人','减速后靠右驶入东门的临停区。')
    if(conflict||off<left||off>right||Math.abs(angle)>.36){
      return intervene('edge'+Math.floor(s/100),conflict?'侧后方来车':'行驶边界',
        conflict?'并线前留意相邻车道车辆的速度与间距。':'车身接近路缘、受限车道或偏离了行驶方向，已恢复循迹。')
    }
    if(s>=1460&&s<=1602&&off<=1.8&&q.off>1.8)note(q,'white',false,'白色虚实线','请观察本侧的实线，待允许并线时再向左。')
    if(s>1690&&s<1870&&laneAt(s,off)!==laneAt(s,q.off))note(q,'solid',false,'实线变道','路口导向线内要保持车道。')
    const bend=pose(s).yaw-from.yaw
    q.s=clamp(ego.s+travel*Math.cos(angle)*Math.cos(mid.pitch)+q.off*bend,ego.s,LEN)
    q.off=off
    q.to=q.lane=q.from=laneAt(s,off)
  }
  function physics(){
    const from=road(q.s,q.off),v=q.v
    q.slope=from.pitch
    step(q,SZ)
    ego.a=(q.v-v)/SZ;ego.v=q.v
    const travel=q.s-ego.s
    if(q.manual)freeSteer(from,travel)
    if(!q.manual){
      // A saturated correction during takeover cannot slide a stopped car.
      const delta=q.off-ego.offset
      q.off=ego.offset+clamp(delta,-travel*.235,travel*.235)
    }
    const end=road(q.s,q.off)
    if(!q.manual){
      const tangent=travel>1e-6?end.yaw+Math.atan2(q.off-ego.offset,
        travel-q.off*(end.yaw-from.yaw)):ego.pathYaw
      const error=Math.atan2(Math.sin(tangent-ego.pathYaw),Math.cos(tangent-ego.pathYaw))
      const path=ego.pathYaw+clamp(error,-SZ*4.2/Math.max(1,q.v),SZ*4.2/Math.max(1,q.v))
      const k=ride.steer(SZ,from,end,path)
      const rate=SZ*Math.max(55,440/(1+q.v*.21))
      ego.wheel+=clamp(wheelAngle(car,k)-ego.wheel,-rate,rate)
    }
    Object.assign(ego,{x:end.x,y:end.y,z:end.z,offset:q.off,s:q.s,gradeAngle:end.pitch})
    ride.spin(from,end)
    if(++frames%30===0)remember()
  }
  function update(){
    sim.time=q.t;sim.target=limits(q.s)
    const [,arrow,name,hint]=cue(q.s)
    sim.guidance=arrow+' '+name
    sim.status=q.finish?'到达东门':q.flashUntil>q.t?q.flashed:hint
    const base=sim.origin=pose(q.s)
    const local=network.pose(q.s,q.off,q.s)
    ego.x=local.x;ego.y=local.y;ego.z=local.z
    sim.traffic=vehicleStream(q)
    sim.gap=Infinity;sim.leadId=null
    for(const v of sim.traffic){
      v.x-=base.x;v.y-=base.y;v.z-=base.z
      if(v.parked||v.s<=q.s||Math.abs(v.offset-q.off)>2||Math.cos(ego.yaw-v.yaw)<.7)continue
      const gap=v.s-q.s-(car.l+v.l)*.5
      if(gap<sim.gap){sim.gap=gap;sim.leadId=v.id}
    }
    Object.assign(ego,{lane:q.lane,signal:q.blink>0?q.dir:0,brake:q.braking||q.brake})
    sim.lanes=lanes(q.s)
  }
  function tick(dt){
    elapsed+=dt*(q.auto?sim.rate:1)
    while(elapsed>=SZ&&!q.finish){elapsed-=SZ;physics()}
    update()
  }
  reset(seed)
  return sim
}
