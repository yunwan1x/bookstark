// Aircraft-local ramp coordinates. The loader is on the right, L1 on the left.
// Travel durations and hatch clearances are estimates for these two meshes.
import {atStand} from './runway.js'
import {noseArmFor} from './taxiways.js'
import {doorZ,floorHeight,headX,footX,steps,worldPoint} from './entry-frame.js'
import {stair,shuttle,transferCommand,transferStep,transferStatus} from './stand-transfer.js'

export const playerStair={...stair,sill:floorHeight,count:steps,run:(headX-footX)/steps}
export const inset=-headX-stair.start
export const holdZ=-20
export const nose=a=>-noseArmFor(a)
export function secured(a){
  return (a.full||a.ground.afterLanding)&&atStand(a)&&a.system.parking&&!a.system.beacon&&!a.ground.tug&&!a.ground.guide&&
    a.gear>=.999&&Math.hypot(a.vs,a.vx)<.05&&a.throttle<.015&&!a.spool.some(n=>n>.001)&&!a.system.start.some(Boolean)
}
export function startTurn(a){
  if(!secured(a))return
  return {phase:'parked',speed:0,spool:0,transferBodies:[],seconds:0,
    service:{chocked:false,stage:'working'},paused:false,angle:0}
}
const unit=v=>Math.min(1,Math.max(0,v))
function ease(t){const f=unit(t);return f*f*(3-2*f)}
export function loaderPose(t){
  const u=t.seconds
  const travel=ease((u-9)/10)-ease((u-57)/5)
  return {offset:(1-travel)*6,door:ease((u-11)/6)-ease((u-53)/6),
    height:ease((u-20)/7)-ease((u-36)/7),cargo:ease((u-28)/7),handoff:ease((u-44)/8),
    pads:ease(u-19)-ease(u-52),train:ease((u-52)/10)}
}
export function trainOffset(t){
  return -18*(1-ease((t.seconds-20)/19)+loaderPose(t).train)
}
export function stepTurn(a,t,dt){
  if(!t||t.paused||t.transfer?.stage==='done'||!secured(a))return
  t.seconds+=dt
  if(t.seconds>=9)t.service.chocked=true
  if(t.seconds<62)return
  if(!t.transfer){
    t.service.stage='done'
    transferCommand(t)
    Object.assign(t.transfer,{profile:playerStair,bus:178,exit:202})
  }
  transferStep(t,1,Math.min(dt,t.seconds-62))
  if(t.transfer.stage==='ready')transferCommand(t)
}
export function turnStatus(t){
  if(t.transfer)return transferStatus(t.transfer)
  const u=t.seconds
  return u<9?'放置轮挡':u<19?'货舱对接':u<28?'平台升起':u<36?'移出集装箱':u<44?'平台下降':u<53?'交接拖斗':'收车关舱'
}
export const turnViews=['自动跟拍','本机全景','货舱近景','客梯近景','摆渡车门','前轮近景','牵引车近景']
export function turnCamera(a,t,aspect){
  const p=t.transfer
  const mode=t.angle||(t.seconds<9?5:!p?2:p.stage==='walk'&&p.time>23?4:p.stage==='walk'||p.stage==='open'?3:1)
  // eye and target stay in the live aircraft frame, even off the stand centreline.
  const bus=doorZ+stair.x-(p?.bus??shuttle.stop)
  const dolly=holdZ+trainOffset(t)
  const views=[null,[-48,14,-42,-7,4,-15],[15,5.6,-29,6.9,2.15,holdZ],
    [-12.9-(p?.offset??9),3.1,-39,-8.7-(p?.offset??9),2.77,doorZ],
    [-16,2.2,bus-11,-25,1.5,bus-1.8],[8,1.85,nose(a)-6,0,1.45,nose(a)],
    [15.7,1.67,dolly-10.24,9.42,1.09,dolly-3.31]]
  const [x,y,z,u,v,w]=views[mode]
  const scale=1+Math.max(0,1/aspect-.88)*.92
  const eye=worldPoint(a,u+(x-u)*scale,w+(z-w)*scale),aim=worldPoint(a,u,w)
  const dx=aim.x-eye.x,dz=aim.z-eye.z,h=(y-v)*scale,range=Math.hypot(dx,dz,h)
  return {x:eye.x,s:-eye.z,y:v+h,range,dip:Math.asin(h/range),yaw:Math.atan2(dx,-dz),mix:0}
}
