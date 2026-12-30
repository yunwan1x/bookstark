// Eastbound traffic leaves B2. Both the model and the pedestrian solver
// use these dimensions, in world metres. The cabin stands on the exit side.
export const gateX=102,hinge=3.29,boomLength=2.984,travel=1.49
// The hanging lane signs are lower than the soffit. The upright booms
// bound the space where a camera can follow a passing car.
export const portico={x:gateX,z:0,yaw:Math.PI/2,length:7.55,halfWidth:hinge,
  signY:3.57,signHeight:.64}
export const booth={x:102,z:5.67,w:4.36,l:2.64,h:3.08}
export const lockers={x:96.6,z:-7.35,w:4.28,l:.61,h:2.25}
export function accessControl(net){
  const fixed=(name,x,z,w,l,h)=>net.solid({name,x,z,w,l,h,yaw:0})
  fixed('物业值班室',booth.x,booth.z,booth.w,booth.l,booth.h)
  fixed('快递柜',lockers.x,lockers.z,lockers.w,lockers.l,lockers.h)
  fixed('安全岛',gateX,0,7.42,.43,.31)
  fixed('岗亭空调外机',102.94,7.22,.92,.42,.99)
  fixed('围栏',gateX,-7.46,.31,2.94,2)
  fixed('人行门禁',gateX,-4.49,.43,.77,1.55)
  fixed('人行门禁',gateX,-6.13,.43,.43,1.55)
  for(const side of [-1,1]){
    fixed('门禁机箱',gateX,side*3.53,.57,.43,1.16)
    fixed('车牌识别',gateX-side*2.32,0,.46,.51,1.79)
    for(const x of [99.12,104.88]){
      fixed('门廊立柱',x,side*4.43,.51,.55,4.2)
      fixed('防撞柱',x+.62*Math.sign(x-gateX),side*4.16,.17,.17,.92)
    }
    for(const x of [92,108])fixed('行道树',x,side*7.76,.36,.36,4)
  }
  return [1,-1].map(side=>({side,angle:0,wait:0,recognition:0,
    box:{x:gateX,z:side*(hinge-boomLength/2),w:.09,l:boomLength,h:1.13,yaw:0,name:'小区道闸'}}))
}
export function advanceGate(g,p,walker,dt,height,permitted=true){
  const dir=g.side,along=dir*(gateX-p.x)
  const arriving=permitted&&along>0&&along<8.45&&Math.abs(p.z-dir*1.8)<1.53&&dir*Math.sin(p.yaw)>.52
  // Only the approaching vehicle requests access. The beam sensor can
  // keep the boom raised or reverse a descent, never issue a new permit.
  const under=(q,r)=>q&&Math.abs(q.x-gateX)<r&&dir*q.z>.04&&dir*q.z<3.6
  const occupied=g.angle>0&&(under(p,3.65)||under(walker,.64))
  g.recognition=arriving?Math.min(.2,g.recognition+dt):0
  if(g.recognition>=.2||occupied)g.wait=1.65
  else g.wait=Math.max(0,g.wait-dt)
  g.angle=Math.max(0,Math.min(1,g.angle+dt*(g.wait?1.04:-.65)))
  // Only the section still below roof level can hit the car. Keep the
  // pedestrian head clearance too. The hinge lies over the fixed cabinet.
  const a=g.angle*travel
  const arm=g.arm??={...g.box}
  arm.l=Math.cos(a)*Math.min(boomLength,(Math.max(height,1.87)-.96)/Math.max(.001,Math.sin(a)))
  arm.z=dir*(hinge-arm.l/2)
  arm.h=1.12+Math.min(1.03,boomLength*Math.sin(a))
}

// A named ramp or service road alone is not a safe place to get out.
export function exitRestriction(road,site){
  if(site)return ''
  if(road?.id==='emergencyLane')return '请顺向停在应急停车带的黄色停车框内'
  if(['highway','toll','service'].includes(road?.kind))return '请先驶入服务区或应急停车带'
  return ''
}
export function driveHint(layout){
  const {vehicle:s,info,bus}=layout.session
  if(bus&&!bus.heavy)return 'G 精简界面 · 停稳挂 P 后按 J 交车'
  const stopped=s.v===0&&(!s.rigid||s.rigid.still)
  const site=stopped&&layout.atSite(s.pose)
  if(bus?.heavy)return stopped&&s.gear==='P'&&!exitRestriction(info?.road,site)?
    'Y 下车检查 · U 车辆调度':'M 地图 · U 车辆调度'
  if(exitRestriction(info?.road,site))return 'M 地图 · 选择目的地'
  return stopped?'M 地图 / 公交 · Y 下车':'M 地图 · 停稳后可下车'
}
