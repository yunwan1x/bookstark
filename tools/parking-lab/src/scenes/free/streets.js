import {trafficFleet} from '../../vehicles/fleet.js'
import {busStation,schoolGate} from './traffic-path.js'

// Junction aprons continue across the entire gap between the arms. Only the
// closed sides get a kerb. This includes the back of each T-junction.
export const junctionSize={gate:7,jade:11,ave:11,split:11,hubEast:11,stop:8,corner:8,curb:6,endYard:5}
const shoulders={
  school:[[491,533,1,1.65,9]],
  shops:[[160,310,1,2.65],[386,430,-1,2.6]],
  river:[[69,153,1,2.7]],
  village:[[126,187,1,2.65]],
  home:[[370,455,1,2.65],[1300,1380,-1,2.65]],
  hutong:[[134,157,1,2.2],[448,465,-1,2.25],[806,832,1,2.25]],
  old:[[48,72,-1,2.2],[726,751,1,2.3]]
}
export const gapAt=(r,s,side)=>r.openings.some(o=>o.side===side&&s>=o.start&&s<=o.end)
export const cityRoad=r=>r.kind==='city'||r.kind==='alley'||r.id==='ramp'
export const armEnd=(r,node)=>cityRoad(r)?junctionSize[node]||0:0
export function bridgeAt(r,s){return r.id==='bridge'&&(Math.abs(s-334)<129||Math.abs(s-788)<129)}
function sideWidth(r,s,side){
  let w=r.width/2+(r.cycle||0)
  for(const [a,b,d,u,taper=4] of r.bays){
    if(side===d&&s>=a&&s<=b)w+=u*Math.min(1,(s-a)/taper,(b-s)/taper)
  }
  return w
}
export function between(a,b,w,h,kind){
  return {x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:(a.y+b.y)/2,w,l:Math.hypot(a.x-b.x,a.z-b.z)+.012,h,
    yaw:Math.atan2(b.x-a.x,a.z-b.z),kind}
}
const colours=[0xe1e3e4,0x263138,0x346490,0x9e3e3a,0xb9b9b2,0x314657,0xf0f4f3]
const hash=v=>{const f=Math.sin(v*123.572)*43533;return f-Math.floor(f)}
export function configureStreets(net,seed){
  const bays=[],ends=[]
  for(const r of net.roads){
    r.bays=shoulders[r.id]||[]
    r.edge=(s,side)=>sideWidth(r,s,side)
    r.startTrim=armEnd(r,r.from)
    r.endTrim=armEnd(r,r.to)
    if(r.custom)continue
    r.furniture=[]
    if(cityRoad(r)&&r.id!=='ramp'){
      const fixture=(s,side,lamp,variant=0)=>{
        const p=r.pose(s,side*(r.edge(s,side)+(lamp?.37:.71)))
        if(!lamp&&side<0)p.yaw+=Math.PI
        r.furniture.push({s,p,lamp,variant,side})
        net.solid({...p,w:lamp?.23:.34,l:lamp?.23:.34,h:3,name:lamp?'路灯':'行道树',walkOnly:true})
      }
      for(const side of [-1,1]){
        if(r.id==='yard'){
          for(let i=0;i<4;i++)net.solid({...r.pose(21+i*16,side*4.85),w:.34,l:.34,h:3,walkOnly:true,name:'行道树'})
          continue
        }
        for(let s=30;s<r.length-24;s+=40){
          if(r.id==='school'&&(Math.abs(s-busStation)<25||Math.abs(s-schoolGate)<15)||r.id==='village'&&s<45)continue
          if(!gapAt(r,s,side))fixture(s,side,true)
        }
        const seed=r.length*.371+r.width+side*15.63
        const roll=i=>{const f=Math.sin(seed*873.13+i*675.263)*13354.1231;return f-Math.floor(f)}
        for(let j=2;8+j*13<r.length-30;j++){
          const s=8+j*13
          if((s+10)%40<1.56||(s+10)%40>38.44||r.id==='bridge'&&(Math.abs(s-334)<140||Math.abs(s-788)<140))continue
          if(r.id==='school'&&side>0&&(Math.abs(s-schoolGate)<42||Math.abs(s-busStation)<11))continue
          if(r.bays.some(([a,b,d])=>side===d&&s>=a-2&&s<=b+2))continue
          if(r.kind==='alley'&&roll(j)<.46)continue
          fixture(s,side,false,Math.floor(roll(j+31)*8))
        }
      }
    }
    const a=r.startTrim,b=r.length-r.endTrim
    const marks=new Set([a,b])
    if(r.id==='ramp')for(const d of [75,83])marks.add(d)
    for(const p of r.points)if(p.s>a&&p.s<b)marks.add(p.s)
    for(const o of r.openings)for(const d of [o.start,o.end])if(d>a&&d<b)marks.add(d)
    for(const [start,end,side,width,taper=4] of r.bays){
      for(const s of [start,start+taper,end-taper,end])marks.add(s)
      if(width<2.5)continue
      let j=0
      for(let s=start+7.3;s<end-7.2;s+=6.6){
        const p=r.pose(s,side*(r.width/2+width/2))
        if(side<0)p.yaw+=Math.PI
        const slot={...p,s,side,road:r,w:width,l:6.6,key:r.id+'-'+side+'-'+j}
        // Change occupancy only while the kerb is out of view. Keep a
        // marked arrival space and a training gap between two parked cars.
        slot.reserved=(r.id==='shops'&&side===1&&j===9)||(r.id==='river'&&j===5)
        slot.fixed=r.id==='shops'&&side===1&&(j===8||j===10)
        const roll=hash(s+seed+bays.length)
        slot.car={...trafficFleet[Math.floor(roll*trafficFleet.length)],...p,color:colours[Math.floor(hash(s+seed*.7)*colours.length)],kind:'parked'}
        slot.busy=slot.fixed||!slot.reserved&&roll<.59
        bays.push(slot)
        j++
      }
    }
    const samples=[...marks].sort((x,y)=>x-y)
    r.stretches=[]
    for(let k=1;k<samples.length;k++){
      const s=samples[k-1],t=samples[k]
      if(t-s<.0001)continue
      const m=(s+t)/2,high=r.kind==='highway',ramp=r.id==='ramp',bridge=bridgeAt(r,m)
      const seg={s,t,m,high,ramp,bridge,borders:[]}
      r.stretches.push(seg)
      for(const side of high?[-1,0,1]:[-1,1]){
        if(gapAt(r,m,side))continue
        const l=side*r.edge(s,side),u=side*r.edge(t,side)
        const hard=high||bridge||ramp
        const o=between(r.pose(s,l),r.pose(t,u),side===0?.68:hard?.23:.16,hard?.88:.12,hard?'rail':'kerb')
        if(ramp&&s>=67)o.carOnly=true
        net.solid(o);seg.borders.push({side,l,u,o})
      }
    }
  }
  for(const [id,half] of Object.entries(junctionSize)){
    const p=net.nodes.get(id)
    if(!p)continue
    const arms=new Map()
    for(const r of net.roads){
      if(r.from!==id&&r.to!==id)continue
      const from=r.from===id,pos=r.pose(from?0:r.length)
      const dir=Math.round((pos.yaw+(from?0:Math.PI))*2/Math.PI+4)%4
      arms.set(dir,r.width/2+(r.cycle||0))
    }
    for(let side=0;side<4;side++){
      const width=arms.get(side)||0,yaw=side*Math.PI/2,c=Math.cos(yaw),s=Math.sin(yaw)
      for(const sign of [-1,1]){
        if(width>=half)continue
        const off=sign*(width+half)/2
        const o={x:p.x+c*off+s*half,z:p.z+s*off-c*half,y:0,yaw,w:half-width,l:.18,h:id==='endYard'&&side!==0?2.45:.12,kind:id==='endYard'&&side!==0?'wall':'kerb'}
        net.solid(o);ends.push(o)
      }
    }
    p.half=half
    p.arms=arms
  }
  net.ends=ends
  net.bays=bays
  return net
}
export function updateBays(net,vehicle,time,seed){
  const p=vehicle.pose,epoch=Math.floor(time/67)
  for(const b of net.bays){
    if(b.epoch===epoch||b.reserved||b.fixed)continue
    const d=(p.x-b.x)**2+(p.z-b.z)**2
    if(b.epoch!=null&&d>340**2)b.busy=hash(seed+epoch*41+b.s*1.97)<.57
    if(b.epoch==null||d>340**2)b.epoch=epoch
  }
}
