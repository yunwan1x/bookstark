import {atStand} from './runway.js'
import {clamp} from './aero.js'

export const firstHall=region=>region.id==='hk'?659:526
export const doorZ=-27.7,floorHeight=4.96,footX=-13.72,headX=-4.76,steps=28
export const aisle=1.245,clearance=.415,hallFloor=.09
export const upperRise=2.65,stairTop=-11.88,stairFoot=-7.34,landing=-6.48
export const upperRows=[-27.49,-25.83,-24.17,-21.38,-19.58,-17.78,-15.98,-14.18]
export const upperDoor=-22.93
export const firstRows=[-33.77,-31.59,-29.41]
export const businessRows=[-25.11,-23.38,-21.65,-19.92,-18.19,-16.46,-5.33,-3.79]
export const premiumRows=[-2.41,-1.42,-.50,1.99]
export const economyRows=[...Array.from({length:12},(_,i)=>2.925+i*.808),
  ...Array.from({length:13},(_,i)=>14.65+i*.758)]
export const seatColumns=z=>premiumRows.includes(z)?[.235,.694,1.949,2.521]:
  z>21.94?[.235,.694,1.796,2.256]:[.235,.694,1.796,2.256,2.716]
export const stairBay=z=>z>stairTop-.53&&z<landing+.61
export const exits=[-13.94,.82,13.54]
export const cabinRows=[...premiumRows,...economyRows]
export const hallEntrance=a=>({side:a.region.id==='hk'?-1:1,z:-firstHall(a.region)-148})

export function canLeave(a){
  return !!a&&(!a.journey||atStand(a)&&!a.system.idle.some(Boolean)&&a.system.parking)&&a.grounded&&a.gear>.998&&Math.hypot(a.vs,a.vx)<.21&&a.throttle<.015&&
    !a.ground.tug&&!a.system.reversePower&&!a.ground.guide&&!a.ground.sequence&&!a.system.start.some(Boolean)&&
    (!a.ended||a.ended==='着陆完成'||a.ended==='中断起飞已停稳')
}
export function worldPoint(a,x,z){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  return {x:a.x+c*x-s*z,z:-a.s+s*x+c*z}
}
function relative(a,x,z){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  return {x:c*(x-a.x)+s*(z+a.s),z:-s*(x-a.x)+c*(z+a.s)}
}
export function walkState(a,place='apron'){
  const w={time:0,phase:0,blend:0,running:false,first:false,distance:4.35,travel:0}
  placeAt(a,w,place)
  return w
}
export function placeAt(a,w,place){
  const hall=hallEntrance(a)
  const entry=relative(a,hall.side*334,hall.z)
  const positions={
    captain:[-23.66,-41.7,2.206,.061],
    apron:[-22.5,-40,2.2,.085],stairs:[footX-1.04,doorZ,Math.PI/2,.21],
    cabin:[-aisle,-27.14,Math.PI,-.075],hall:[entry.x,entry.z,hall.side*Math.PI/2-a.yaw,-.032],
    first:[-1.21,-28.65,0,-.179],upper:[0,-28.64,Math.PI,-.147],flightdeck:[0,-29.45,Math.PI,-.136],
    internal:[0,stairFoot,0,.26],landing:[0,landing,0,.24],
    door:[-1.16,doorZ,-Math.PI/2,-.29]
  }
  const [x,z,yaw,pitch]=positions[place]
  const high=place==='upper'||place==='flightdeck'
  Object.assign(w,{x,z,yaw,pitch,facing:yaw,leaving:a.journey?.phase==='off',long:!!a.journey,zone:high?'upper':['landing','first','door'].includes(place)?'cabin':['stairs','captain'].includes(place)?'apron':place,
    height:high?floorHeight+upperRise:['cabin','door','landing','internal','first'].includes(place)?floorHeight:place==='hall'?hallFloor:0,blend:0,running:false,auto:null})
  if(place==='captain')Object.assign(w,{first:false,facing:yaw+Math.PI+.14,distance:1.78})
  else w.distance=4.35
}

function cabinFree(x,z){
  if(z< -34.96||z>23.96||x>2.68)return false
  if(z< -28.44)return Math.abs(Math.abs(x)-1.21)<.19||z< -31&&Math.abs(x)<1.26
  if(x< -2.68)return Math.abs(z-doorZ)<clearance
  if(z< -26.14)return true
  if(Math.abs(x)>1.347&&exits.some(exit=>Math.abs(z-exit+.931)<.268))return false
  if(Math.abs(x)<1.4&&Math.abs(z-landing)<.45)return true
  if(Math.abs(Math.abs(x)-aisle)<.155)return true
  if(Math.abs(x)<1.1&&stairBay(z))return Math.abs(x)<.364&&z>=stairFoot&&z<=landing
  if(z< -2.95&&Math.abs(x)>1.38&&stairBay(z))return false
  return businessRows.every(row=>Math.abs(z-row)>.885)&&cabinRows.every(row=>Math.abs(z-row)>.586)
}

function surface(w,a,x,z,barriers){
  // The stairwell overlaps the lower aisles in plan. Change level only at a landing.
  if(w.zone==='upper'||w.zone==='internal'){
    if(Math.abs(x)>.31||z< -29.84)return null
    return z<=stairTop?'upper':z<stairFoot?'internal':'cabin'
  }
  if(w.zone==='cabin'&&w.z>=stairFoot&&z<stairFoot&&Math.abs(x)<.31)return 'internal'
  // Resolve the doorway and the handrails on both sides of the staircase.
  if(w.zone==='cabin'||w.zone==='stairs'){
    if(x>=-3.06)return cabinFree(x,z)?'cabin':null
    if(x>footX)return Math.abs(z-doorZ)<clearance?'stairs':null
  }else if(x>footX&&x< -3.06&&Math.abs(z-doorZ)<.99){
    if(w.x<=footX&&Math.abs(z-doorZ)<clearance)return 'stairs'
    return null
  }
  const p=worldPoint(a,x,z)
  const {side,z:entrance}=hallEntrance(a)
  const u=p.x*side-331,v=p.z-entrance
  if(p.z> -3||p.z< -a.region.length+3||u< -503||u>574)return null
  if(u>-.77&&u<27&&Math.abs(v)<22){
    if(u<.51&&Math.abs(v)>1.5)return null
    if(u>25.9||Math.abs(v)>21.28)return null
    if(u>21.12&&u<23.86&&Math.abs(v)<14.42)return null
    if(Math.abs(v)>4.6&&Math.abs(v)<17.3&&[6,10,14].some(d=>Math.abs(u-d)<.95))return null
    return u>.08?'hall':'apron'
  }
  for(const [cx,cz,hx,hz] of barriers)if(Math.abs(p.x-cx)<hx+.31&&Math.abs(p.z-cz)<hz+.31)return null
  const near=(cx,cz,dx,dz)=>Math.abs(Math.abs(x)-cx)<dx&&Math.abs(z-cz)<dz
  if(near(0,-27,1.19,1.39)||near(5.5,1.12,1.41,2.07)||near(1.92,4.19,1.4,2.21)||
     near(11.4,-5.1,2.24,3.82)||near(21.8,2.78,2.24,3.82))return null
  return 'apron'
}

function move(w,a,x,z,barriers){
  const zone=surface(w,a,x,z,barriers)
  if(!zone)return false
  w.zone=zone
  w.x=x;w.z=z
  w.height=zone==='upper'?floorHeight+upperRise:zone==='internal'?
    floorHeight+upperRise*(stairFoot-z)/(stairFoot-stairTop):zone==='cabin'?floorHeight:zone==='hall'?hallFloor:zone==='stairs'?floorHeight*clamp((x-footX)/(headX-footX),0,1):0
  return true
}
export function walkAction(w){
  if(w.auto)return '停止步行'
  if(w.leaving&&['upper','internal','cabin','stairs'].includes(w.zone))return '继续下机'
  if(w.zone==='stairs')return Math.sin(w.facing)>0?'登机':'下机'
  if(w.zone==='upper')return w.z< -29?'进入驾驶舱':'走到驾驶舱'
  if(w.zone==='internal')return Math.cos(w.facing)>=0?'上楼':'下楼'
  if(w.zone==='cabin'&&(w.long||Math.abs(w.z-landing)<1.2))return '沿内梯上楼'
  if(w.zone==='cabin')return w.z< -26?'进入驾驶舱':'回到前舱'
  if(Math.hypot(w.x-footX,w.z-doorZ)<2.2)return '沿客梯登机'
  return '回到客梯'
}
export function interiorRoute(w,up){
  const side=w.x>0?aisle:-aisle
  const points=[]
  const main=w.zone==='cabin',high=w.zone==='upper',shaft=w.zone==='internal'
  const center=Math.abs(w.x)<.35&&w.z>=stairFoot&&w.z<landing
  if(up){
    if(main){
      if(!center)points.push([side,w.z],[side,landing],[0,landing])
      points.push([0,stairFoot])
    }
    if(!high)points.push([0,stairTop])
    points.push([0,-29.44])
  }else{
    if(high)points.push([0,stairTop])
    if(high||shaft)points.push([0,stairFoot])
    if(high||shaft||center)points.push([0,landing],[-aisle,landing])
    if(main&&!center&&w.z> -26.14)points.push([side,w.z],[side,doorZ])
    else if(high||shaft||center)points.push([-aisle,doorZ])
    else if(main)points.push([w.x,doorZ])
    points.push([footX-.92,doorZ])
  }
  w.auto={points,up}
}
export function interact(w,a){
  const action=walkAction(w)
  if(w.auto){w.auto=null;return}
  if(action==='继续下机'){interiorRoute(w,false);return}
  if(action==='进入驾驶舱')return true
  if(['走到驾驶舱','上楼','沿内梯上楼','下楼'].includes(action)){interiorRoute(w,action!=='下楼');return}
  if(action==='回到客梯'){placeAt(a,w,'stairs');return}
  if(action==='回到前舱'){placeAt(a,w,'cabin');return}
  const up=action!=='下机'
  w.auto={target:up?-aisle:footX-.9,up}
  w.yaw=up?Math.PI/2:-Math.PI/2
  w.pitch=up?.19:-.31
  if(w.zone==='apron'&&w.x>footX)w.auto.approach=true
}
export function walkStep(w,a,axes,dt,barriers=[]){
  w.time+=dt
  const {ahead=0,across=0,look=0,run=false}=axes
  w.yaw+=look*dt*1.64
  if(ahead||across||look)w.auto=null
  const speed=['stairs','internal'].includes(w.zone)?.75:['cabin','upper'].includes(w.zone)?1.33:run?4.28:1.62
  const length=Math.max(1,Math.hypot(ahead,across))
  const d=speed*dt/length
  let dx=(Math.sin(w.yaw)*ahead+Math.cos(w.yaw)*across)*d
  let dz=(-Math.cos(w.yaw)*ahead+Math.sin(w.yaw)*across)*d
  if(w.auto?.points){
    const [u,v]=w.auto.points[0],l=Math.hypot(u-w.x,v-w.z)
    const f=1-Math.exp(-dt*7)
    if(l>.001){
      const angle=Math.atan2(u-w.x,w.z-v)-w.yaw
      w.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*f
      const tilt=w.zone==='internal'?(w.auto.up?.32:-.48):w.zone==='stairs'?-.31:-.12
      w.pitch+=(tilt-w.pitch)*f
      const k=Math.min(d/l,1)
      dx=(u-w.x)*k;dz=(v-w.z)*k
    }else{
      w.auto.points.shift()
      if(!w.auto.points.length)w.auto=null
    }
  }else if(w.auto?.approach){
    dz=0
    dx=-d
    if(w.x<=footX-.28)w.auto.approach=false
  }else if(w.auto){
    dz=clamp(doorZ-w.z,-d,d)
    dx=Math.abs(w.z-doorZ)>.01?0:clamp(w.auto.target-w.x,-d,d)
    if(Math.abs(w.auto.target-w.x)<.01){
      const up=w.auto.up
      w.auto=null
      if(up){w.yaw=w.facing=Math.PI;w.pitch=-.08}
    }
  }
  const x=w.x,z=w.z
  if(dx)move(w,a,x+dx,z,barriers)
  if(dz)move(w,a,w.x,z+dz,barriers)
  const distance=Math.hypot(w.x-x,w.z-z)
  if(w.zone==='apron'&&a.journey?.phase==='off'&&a.landing&&w.x<=footX){a.journey.phase='done';w.leaving=false}
  w.running=!!(run&&distance>0&&speed>3)
  w.blend+=((distance>0?1:0)-w.blend)*(1-Math.exp(-dt*16))
  if(distance>.000001){
    const delta=Math.atan2(w.x-x,z-w.z)-w.facing
    w.facing+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*14))
    w.travel+=distance
    w.phase+=distance*Math.PI*2/(w.zone==='stairs'?.64:w.running?2.31:1.43)
  }
}
