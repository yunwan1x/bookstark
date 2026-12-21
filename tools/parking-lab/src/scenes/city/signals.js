import {edge,far,crossStop} from './route.js'
import {phaseTime,lightTime,protectedLeft,walkDelay,stagingTime} from './platoon.js'
import {offset} from './geom.js'
import {trackCentre,track} from './cycleway.js'
import {cycleAspect} from './cycle-flow.js'
import {arm,base,frame,part,pole,panel,steel} from './roadside.js'

const {PI,sin,cos}=Math
const RED=0,AMBER=1,GREEN=2,WAIT=3,WALK=4,OFF=5
// The same transition that releases the traffic queues also drives the
// lamps. During clearance the last crossing vehicles are still in motion.
export function aspects(q,key){
  const t=phaseTime(q,key),left=lightTime(q,key)-t
  const main=t< -4.25?AMBER:left>0?RED:GREEN
  const side=t<0||left<=3.3?RED:left<=5.46?AMBER:GREEN
  const crossing=t<0||left<=3.3?WAIT:left<=6.3&&q.t%1>.52?OFF:WALK
  const along=side=>left<=-walkDelay(key,side)?WALK:WAIT
  const opposing=key==='centre'&&left+protectedLeft(q)>0?RED:main
  return [main,side,crossing,along(-1),opposing,along(1)]
}

// All lamps at an intersection share one atlas, one geometry and one draw.
// Change only eight UVs per affected face on a phase change.
const tiles=Array.from({length:15},(_,i)=>{
  const u=i%3/3,v=(4-Math.floor(i/3))/5
  return [u,v,u+1/3,v,u+1/3,v+.2,u,v+.2]
})
function head(b,p,group,stage,pedestrian=false,bike=false){
  const w=pedestrian?.36:bike?.401:.617,h=pedestrian?.69:bike?.94:1.472
  const face=pedestrian?-.205:-.258,back=pedestrian?-.074:-.043
  const n=pedestrian?2:3,r=pedestrian?.144:bike?.137:.214
  const at=(x,y,d=face)=>offset(p,x,y,d)
  // A powder-coated door covers the slightly narrower rear casting. Its
  // leading face sits behind the lens atlas so the two cannot z-fight.
  part(b,p,0,0,face+.023,w,h,.038,0x313a41)
  part(b,p,0,0,(face+back+.042)*.5,w-.024,h-.032,back-face-.042,0x222a2f)
  for(let i=0;i<n;i++){
    const y=(.5*(n-1)-i)*h/n
    part(b,p,0,y,back,w*.77,r*1.79,.087,0x2d373d)
    // A tapered half visor shields the lens from sunlight. Fold the
    // leading edge outward so it catches a thin highlight in profile.
    const half=pedestrian?4:bike?6:7
    let end,lip,fold
    for(let j=-half;j<=half;j++){
      const a=PI*j/(2*half),x=sin(a),v=cos(a),depth=face-r*(.34+.75*v)
      const P=at(x*r,y+r*v),Q=at(x*r,y+r*v,depth)
      const R=at(x*(r+.005),y+(r+.005)*v,depth+.005)
      if(j>-half){
        b.quad('post',end,P,Q,lip,0x151b1e)
        b.quad('post',lip,Q,R,fold,0x434b4e)
      }
      end=P;lip=Q;fold=R
    }
  }
  if(!pedestrian&&!bike){
    part(b,p,0,0,.057,.123,1.31,.125,frame)
    part(b,p,0,0,.138,.239,.353,.126,steel)
    for(const d of [-1,1]){
      part(b,p,0,d*.615,.027,.209,.099,.24,frame)
      part(b,p,d*(w*.5-.006),0,face+.075,.036,.246,.062,0x404749)
    }
  }
  b.quad('lamps',at(-w/2,-h/2),at(w/2,-h/2),at(w/2,h/2),at(-w/2,h/2),0xffffff,tiles[stage])
  group.push(b.parts.get('lamps').uv.length-8)
}


// A green arrow has its own clearance period. Crossings parallel to the
// main road remain red until the last turning vehicle clears their path.
export function turnLights(q){
  const elapsed=phaseTime(q,'centre')-lightTime(q,'centre')
  const permit=duration=>elapsed<0||elapsed>=duration?RED:elapsed>=duration-3?AMBER:GREEN
  return [elapsed<stagingTime?RED:permit(protectedLeft(q)-.4),permit(walkDelay('centre',1)-.43)]
}

export function redSeconds(q,key){
  if(q.starts[key]===undefined)return null
  const time=phaseTime(q,key),left=Math.ceil(lightTime(q,key)-time)
  return time>=0&&left>0&&left<=30?left:null
}

function countdown(b,key,s,x,y){
  const p=base(s,x,y)
  part(b,p,0,0,-.04,.91,.664,.211,frame)
  part(b,p,0,0,-.147,.875,.641,.022,0x161c20)
  part(b,p,0,.328,-.16,.918,.024,.133,0x262e34)
  for(const d of [-1,1])part(b,p,.394*d,0,-.16,.021,.615,.011,0x47525b)
  const starts=[]
  for(const sign of [-1,1]){
    b.face('seconds',s-.169,x+.184*sign,y,.367,.61)
    starts.push(b.parts.get('seconds').uv.length-8)
  }
  let uv,last=-1
  b.live.push(q=>{
    const n=redSeconds(q,key)
    if(n===last)return
    last=n
    uv??=b.root.getObjectByName('seconds').geometry.attributes.uv
    for(const [i,u] of starts.entries()){
      const code=n===null||!i&&n<10?10:i?n%10:Math.floor(n/10)
      const a=(code+.013)/11,z=(code+.987)/11
      uv.array.set([a,0,z,0,z,1,a,1],u)
    }
    uv.needsUpdate=true
  })
}

export function junctionLights(b,j){
  const {s,half,key,walk}=j,home=key==='home',centre=key==='centre'
  const holders=Array.from({length:centre?11:9},()=>[])
  const u=s+walk+4.75,y=5.96
  const right=edge(u)+1.21,x=home?0:centre?6.17:1.8
  arm(b,u,right,centre?-right+.76:-right-1.17,y)
  head(b,base(u,x,y),holders[0],RED)
  if(centre){
    head(b,base(u,1.25,y),holders[6],6)
    head(b,base(u,11.31,y),holders[7],9)
    panel(b,'courtesy',u-.21,8.707,y,2.491,.652,q=>{
      const t=phaseTime(q,key)-lightTime(q,key)
      return q.leftOnly&&t>=0&&t<stagingTime?'enterLeft':'courtesy'
    })
  }
  if(!home)countdown(b,key,u,centre?3.68:x-1.44,y)
  const name=home?'binhe':key==='queue'?'north':'roadTitle'
  const nx=right-2.026
  for(const d of [-1,1])part(b,base(u,nx),d*.97,6.683,0,.091,1.54,.116,steel)
  panel(b,name,u-.222,nx,7.303,3.588,1.127)
  // The opposing and transverse approaches have their own far-side arms.
  const v=s-walk-5,other=far(v)-1.029
  arm(b,v,other,other+(home?2.23:3.695),y,PI)
  for(const x of home?[-3.6]:centre?[-7.32,-16.81]:[-6.51])head(b,base(v,x,y,PI),holders[4],RED)
  for(const side of [-1,1]){
    const x=side*(crossStop(j,side)-1.04),angle=side*PI/2
    const span=half+1.053
    arm(b,s-side*span,x,-span+.79,5.82,angle)
    head(b,base(s-side*j.rows*1.8,x,5.82,angle),holders[1],GREEN)
    for(const dir of [-1,1]){
      const station=s+dir*(walk+1.28),px=side*(crossStop(j,side)-5.69)
      const bike=dir===-side&&j.rows>1
      pole(b,station,px,bike?3.92:2.978)
      head(b,base(station,px,2.42,angle),holders[2],WALK,true)
      head(b,base(station,px,2.42,dir<0?PI:0),holders[side>0?5:3],WAIT,true)
      if(bike)head(b,base(station,px,3.44,angle),holders[8],14,false,true)
      if(centre){
        const at=s+dir*(half+j.r-.49)
        const island=trackCentre(at,side)-side*(track.width/2+.71)
        pole(b,at,island,3.224)
        head(b,base(at,island,2.823,dir<0?PI:0),holders[side>0?10:9],12,false,true)
      }
    }
  }
  const previous=[RED,GREEN,WALK,WAIT,RED,WAIT,6,9,14,12,12]
  let uv
  b.live.push(q=>{
    const state=aspects(q,key)
    if(centre){
      const [left,right]=turnLights(q)
      state[6]=6+left;state[7]=9+right
      state[9]=12+cycleAspect(q,-1);state[10]=12+cycleAspect(q,1)
    }
    state[8]=12+state[1]
    for(let i=0;i<holders.length;i++){
      if(!holders[i].length||previous[i]===state[i])continue
      uv??=b.root.getObjectByName('lamps').geometry.attributes.uv
      for(const start of holders[i])uv.array.set(tiles[state[i]],start)
      uv.needsUpdate=true
      previous[i]=state[i]
    }
  })
}
