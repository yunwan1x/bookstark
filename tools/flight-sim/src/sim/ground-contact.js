// Aircraft coordinates: +x starboard, +z aft. Separate vertical ranges
// let a low cart pass below the wing but not through a nacelle or bogie.
import {jet} from './aero.js'
import {a380} from './models.js'
import {sideOf,noseArmFor} from './taxiways.js'
const names={terminal:'航站楼',jetway:'廊桥',hangar:'机库',tower:'塔台',traffic:'滑行客机',aircraft:'停放飞机',
  vehicle:'地勤车辆',building:'建筑',mast:'灯杆',edge:'机场边界'}
function section(part,bottom,top,points){
  const axes=[]
  for(let i=0;i<points.length;i++){
    const [x,z]=points[i],[u,v]=points[(i+1)%points.length]
    const length=Math.hypot(u-x,v-z)
    const nx=(v-z)/length,nz=(x-u)/length
    if(axes.some(([a,b])=>Math.abs(a*nx+b*nz)>.999999))continue
    const values=points.map(([a,b])=>a*nx+b*nz)
    const low=Math.min(...values),high=Math.max(...values)
    axes.push([nx,nz,(low+high)/2,(high-low)/2])
  }
  return {part,bottom,top,points,axes}
}
function hull(wide){
  const sections=[],model=wide?a380:jet,length=model.length/2,width=wide?3.57:3.25
  const box=(part,b,t,x,z,w,d)=>sections.push(section(part,b,t,[[x-w,z-d],[x+w,z-d],[x+w,z+d],[x-w,z+d]]))
  const bow=wide?27:31
  sections.push(section('机头',2.4,10.6,[[-width,-bow],[-2,-length+1.7],[0,-length],[2,-length+1.7],[width,-bow]]))
  box('机身',2.25,wide?10.7:9.6,0,(20-bow)/2,width,(20+bow)/2)
  sections.push(section('机尾',3.3,9,[[-width,20],[width,20],[.44,length],[-.44,length]]))
  box('垂尾',8,wide?24.1:19.4,0,30,.68,7)
  box('前轮',0,3,0,-(wide?a380.noseArm:27),.83,.72)
  const wing=wide?[[2,-12,8,4.1],[9.4,-7.5,8.2,4.4],[17.5,-1.42,9.35,5],[25.7,4.75,11.86,6],[33.4,10.55,15.21,7.1],[39.875,15.44,17.91,8.34]]:
    [[1.9,-8.6,8.52,4.19],[7,-5.08,8.55,4.46],[13,-.76,8.66,4.97],[24,7.16,12.67,6.11],[31.8,12.98,15.97,7.2],[34.2,16.04,16.55,8.04]]
  for(const side of [-1,1]){
    const label=side<0?'左':'右'
    for(let i=1;i<wing.length;i++){
      const [x,z,q,h]=wing[i-1],[u,v,r,k]=wing[i]
      const tip=i===wing.length-1
      sections.push(section(label+(tip?'翼尖':'翼'),h-(i<3?1:.53),k+(tip&&wide?1.6:.85),
        [[x*side,z],[u*side,v],[u*side,r],[x*side,q]]))
    }
    const tail=wide?15.2:14
    sections.push(section(label+'平尾',7,10,[[side*.5,23.8],[side*tail,32],[side*tail,35.8],[side*.5,35.5]]))
    for(const [x,z,b] of wide?[[14.8,-6.45,.55],[25.7,2.64,1.83]]:[[11.4,-5.1,.9],[21.8,2.78,1.94]])
      box(label+'发动机',b,b+(wide?4.1:3.5),x*side,z,wide?2:1.74,wide?4.15:3.68)
    box(label+'主轮',0,3.7,(wide?6.23:5.5)*side,wide?2.18:1.12,1.09,1.51)
    box(label+'机身轮',0,3.4,(wide?2.63:1.92)*side,wide?5.46:4.19,1.11,wide?2.46:1.48)
  }
  return sections
}
const planes={b748:hull(false),a380:hull(true)}

// Test the axes of both the convex section and the oriented obstacle.
function clearance(shape,x,z,ux,uz,w,d,limit){
  let gap=-Infinity
  for(const [nx,nz,m,r] of shape.axes){
    const projection=w*Math.abs(ux*nx+uz*nz)+d*Math.abs(uz*nx-ux*nz)
    gap=Math.max(gap,Math.abs(nx*x+nz*z-m)-r-projection)
    if(gap>=limit)return gap
  }
  for(let i=0;i<2;i++){
    const nx=i?-uz:ux,nz=i?ux:uz
    let low=Infinity,high=-Infinity
    for(const [px,pz] of shape.points){
      const v=(px-x)*nx+(pz-z)*nz
      low=Math.min(low,v);high=Math.max(high,v)
    }
    gap=Math.max(gap,Math.max(low,-high)-(i?d:w))
    if(gap>=limit)return gap
  }
  return gap
}

export function contactAt(a,obstacles,limit=9){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw),side=sideOf(a.region)
  let result=null
  if(obstacles)for(const o of obstacles){
    if(o.active===false||o.top<=0)continue
    const dx=o.x-a.x,dz=o.z+a.s
    if(Math.abs(dx)>56+o.hx+o.hz||Math.abs(dz)>56+o.hx+o.hz)continue
    const x=c*dx+s*dz,z=c*dz-s*dx,angle=(o.angle||0)+a.yaw
    const ux=Math.cos(angle),uz=-Math.sin(angle)
    for(const shape of planes[a.model]){
      if(o.top<shape.bottom||o.bottom>shape.top)continue
      const gap=clearance(shape,x,z,ux,uz,o.hx,o.hz,limit)
      if(gap>=limit)continue
      limit=gap
      result={kind:o.kind,part:shape.part,object:names[o.kind]||'障碍物',gap}
    }
  }
  // Match the turf mesh including the verges. Wings can overhang the edge.
  const lateral=side*a.x,r=a.region
  if(lateral< -124||lateral>854||a.s< -34||a.s>r.length+34){
    for(const [x,z,half] of [[0,-noseArmFor(a),.83],[-6,3,1.2],[6,3,1.2]]){
      const u=side*(a.x+c*x-s*z),v=a.s-s*x-c*z
      const gap=Math.min(u+180,910-u,v+90,r.length+90-v)-half
      if(gap<limit){limit=gap;result={kind:'edge',part:x?'主轮':'前轮',object:names.edge,gap}}
    }
  }
  return result
}

export function rememberGround(a,x,s,yaw){
  const history=a.ground.trackBack??=[]
  const prev=history.at(-1)
  if(prev&&Math.hypot(x-prev.x,s-prev.s)<.45)return
  history.push({x,s,yaw})
  if(history.length>201)history.shift()
}

export function resetMotion(a){
  const g=a.ground,s=a.system
  a.throttle=a.vs=a.vx=a.yawRate=0
  s.levers.fill(0)
  s.parking=true
  s.manualBrake=s.reverse=s.braking=false
  g.steer=g.bodySteer=g.tiller=g.peak=0
  g.guide=g.rejected=g.exitArmed=false
  g.route=null
  g.spin.fill(0)
  g.taxi=true
}

// An explicit simulator recovery, never an engine reverse command.
// Retrace the actual curved path. Fuel and the simulation clock stay live.
export function startRecovery(a){
  const g=a.ground,s=a.system
  if(g.rewind){g.rewind=null;resetMotion(a);return '已停止回退 · 驻车已设置'}
  if(!a.grounded||a.touch||g.tug||g.guide||a.journey?.auto||g.sequence||s.reversePower||s.reverse||s.start.some(Boolean)||
     !s.parking||Math.hypot(a.vs,a.vx)>.05||s.levers.some(v=>v>.01))return '先收油、停稳并设置驻车'
  if(!g.trackBack?.length)return '没有可回退的滑行轨迹'
  resetMotion(a)
  g.strike=null
  g.rewind={meters:0}
  return ''
}
export function recoveryStep(a,dt,obstacles){
  const g=a.ground,r=g.rewind
  let travel=Math.min(6*dt,30-r.meters)
  while(travel>1e-7&&g.trackBack.length){
    const point=g.trackBack.at(-1)
    const dx=point.x-a.x,ds=point.s-a.s,dist=Math.hypot(dx,ds)
    const amount=Math.min(travel,dist),t=dist?amount/dist:1
    const delta=point.yaw-a.yaw
    const pose={x:a.x+t*dx,s:a.s+t*ds,yaw:a.yaw+t*Math.atan2(Math.sin(delta),Math.cos(delta))}
    const near=contactAt({...pose,region:a.region,model:a.model},obstacles)
    if(near&&near.gap<=0){
      g.strike=near
      g.rewind=null
      return
    }
    Object.assign(a,pose)
    g.proximity=near
    if(t===1)g.trackBack.pop()
    r.meters+=amount
    travel-=amount
  }
  if(!g.trackBack.length||r.meters>=30-1e-7)g.rewind=null
}
