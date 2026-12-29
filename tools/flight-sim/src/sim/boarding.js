import {obstacles} from './gate-layout.js'
import {clamp} from './aero.js'

// Metres relative to the parked aircraft, shared with the bridge and gate.
// The sloping part ends before the corner. The final approach to L1 is level.
const bridge={axis:-12,width:.95,lo:-54,hi:-30.2,rise:.64}
const entrance={axis:12.5,width:1.13,lo:-52.5,hi:-42.9,rise:5.6}
export const ramps=[bridge,entrance]
const elevation=(z,{lo,hi,rise})=>rise*clamp((hi-z)/(hi-lo),0,1)
export const bridgeY=z=>4.96+elevation(z,bridge)
export const entranceY=z=>elevation(z,entrance)
export const boardingPlaces={
  gate:[-9.8,-77.6,Math.PI+.143,.012],
  bridge:[-12,-49,Math.PI,-.086],
  entrance:[12.5,-43.05,0,.265]
}
const wall=bridge.lo,foot=entrance.hi,turn=-27.7,door=-3.06,exit=entrance.axis,post=bridge.axis
const margin=.31
const inside=(x,z,[cx,cz,rx,rz])=>Math.abs(x-cx)<rx+margin&&Math.abs(z-cz)<rz+margin

export function gateOpen(x,z){
  if(x< -43.57||x>23.57||z< -92||z>wall||z< -91.57&&Math.abs(x+12)>3.31)return false
  if(z>wall-.44&&Math.abs(x-post)>.95&&Math.abs(x-exit)>1.13)return false
  return !obstacles.some(rect=>inside(x,z,rect))
}

export function bridgeOpen(x,z){
  if(z<wall||x>door)return false
  if(Math.abs(x-post)<=.95&&z<=turn+.95)return true
  if(x<post)return false
  const half=x< -5.4?.95:x< -4.1?.415+.535*(-4.1-x)/1.3:.415
  const console=x> -5.37&&x< -4.44&&z>turn+.52
  return !console&&Math.abs(z-turn)<half
}

export const entranceOpen=(x,z)=>Math.abs(x-exit)<=1.13&&z>=wall&&z<=foot
export function boardingHeight(zone,z){
  return zone==='gate'?5.6:zone==='entrance'?entranceY(z):bridgeY(z)
}

// Never promote an apron walker to the bridge just because both levels
// overlap on the map. The stair foot and the L1 threshold are the only
// connections between the new corridor and the existing walking surfaces.
export function boardingSurface(w,x,z){
  if(w.zone==='gate'||w.zone==='bridge'||w.zone==='entrance'){
    if(z<=wall)return gateOpen(x,z)?'gate':null
    if(w.zone==='entrance'&&z>=foot)return Math.abs(x-exit)<=1.13?'apron':null
    if(w.zone==='bridge'&&x>=door&&Math.abs(z-turn)<.415)return 'cabin'
    if(bridgeOpen(x,z))return 'bridge'
    if(entranceOpen(x,z))return 'entrance'
    return null
  }
  if(w.zone==='cabin'&&x<door)return bridgeOpen(x,z)?'bridge':null
  if(w.zone==='apron'){
    if(w.z>=foot&&entranceOpen(x,z)&&z<foot)return 'entrance'
    if(x> -44.31&&x<24.31&&z> -92.31&&z<wall+.31)return null
    if(Math.abs(x-exit)<1.9&&z<foot&&z>wall)return null
    if(Math.hypot(x-post,z+52.16)<1.51||
      Math.abs(x-post)<2.11&&Math.abs(z+30.9)<1.13)return null
  }
  return undefined
}

// Clip a candidate walking segment against the same padded rectangles as
// free movement. A path can then use long, straight lines along the aisles.
function clear(a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1]
  for(const [x,z,w,d] of obstacles){
    const l=x-w-margin,r=x+w+margin,f=z-d-margin,t=z+d+margin
    if(Math.max(a[0],b[0])<=l||Math.min(a[0],b[0])>=r||
       Math.max(a[1],b[1])<=f||Math.min(a[1],b[1])>=t)continue
    if(!dx||!dz)return false
    const near=Math.max(0,((dx>0?l:r)-a[0])/dx,((dz>0?f:t)-a[1])/dz)
    const far=Math.min(1,((dx>0?r:l)-a[0])/dx,((dz>0?t:f)-a[1])/dz)
    if(near<far)return false
  }
  return true
}
const corners=obstacles.flatMap(([x,z,w,d])=>[-1,1].flatMap(i=>[-1,1].map(j=>
  [x+i*(w+.38),z+j*(d+.38)]))).filter(([x,z])=>gateOpen(x,z))
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])

// A small visibility graph, searched only when E is pressed away from
// the main concourse. Keep bends comfortably outside the collision margin.
export function hallRoute(start,goal){
  const points=[]
  if(start[1]>wall-.54){
    start=[start[0],wall-.54]
    points.push(start)
  }
  if(clear(start,goal))return [...points,goal]
  const nodes=[start,goal,...corners],open=new Set([0])
  const cost=nodes.map(()=>Infinity),prev=[]
  cost[0]=0
  while(open.size){
    let best=Infinity,i
    for(const k of open){
      const estimate=cost[k]+distance(nodes[k],goal)
      if(estimate<best){i=k;best=estimate}
    }
    if(i===1){
      const tail=[]
      for(let k=1;k!==0;k=prev[k])tail.push(nodes[k])
      return points.concat(tail.reverse())
    }
    open.delete(i)
    for(let k=1;k<nodes.length;k++){
      const next=cost[i]+distance(nodes[i],nodes[k])
      if(next>=cost[k]||!clear(nodes[i],nodes[k]))continue
      prev[k]=i;cost[k]=next;open.add(k)
    }
  }
  return []
}

export function boardingAction(w){
  if(w.zone==='bridge'){
    const back=w.x>post+.95?Math.sin(w.facing)<-.5:Math.cos(w.facing)>.5
    return w.leaving||back?'返回候机厅':'经廊桥登机'
  }
  if(w.zone==='gate')return w.toExit||w.x>9&&w.z> -61&&Math.cos(w.facing)<-.5?'前往出口梯':'经廊桥登机'
  if(w.zone==='entrance')return Math.cos(w.facing)<0?'走下出口梯':'进入候机厅'
  if(w.zone==='apron')return '进入候机厅'
  if(w.zone==='cabin'&&!w.leaving&&w.x<0&&Math.abs(w.z-turn)<.51&&Math.sin(w.facing)<-.6)return '经廊桥下机'
}

export function bridgeExit(){
  return [[post,turn],[post,-55],[post,-72]]
}

export function boardingRoute(w,action){
  const start=[w.x,w.z]
  if(action==='经廊桥登机'){
    if(w.zone==='bridge'&&w.x>post+.95)return [[w.x,turn],[-1.245,turn]]
    const hall=w.zone==='gate'?hallRoute(start,[post,-55]):[]
    if(w.zone==='gate'&&!hall.length)return []
    return [...hall,[post,w.zone==='gate'?wall:w.z],[post,turn],[-1.245,turn]]
  }
  if(action==='返回候机厅')return w.x>post+.95?[[w.x,turn],...bridgeExit()]:
    [[post,w.z],...bridgeExit().slice(1)]
  if(action==='前往出口梯'){
    const route=hallRoute(start,[exit,-55])
    return route.length?[...route,[exit,foot+1.3]]:[]
  }
  if(action==='走下出口梯')return [[exit,w.z],[exit,foot+1.3]]
  if(action==='进入候机厅'){
    const route=w.zone==='apron'?[[w.x,Math.max(w.z,foot+1.3)],[exit,foot+1.3]]:[[exit,w.z]]
    return [...route,[exit,-56.3],[0,-56.3]]
  }
}
