import {edge,far,crossStop} from './route.js'
import {phaseTime,lightTime,protectedLeft,walkDelay} from './platoon.js'
import {offset} from './geom.js'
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
  const opposing=key==='centre'&&!q.rounds[key]&&left+protectedLeft(q)>0?RED:main
  return [main,side,crossing,along(-1),opposing,along(1)]
}

// All lamps at an intersection share one atlas, one geometry and one draw.
// Change only eight UVs per affected face on a phase change.
const tiles=Array.from({length:6},(_,i)=>{
  const u=i%3/3,v=i<3?.5:0
  return [u,v,u+1/3,v,u+1/3,v+.5,u,v+.5]
})
function head(b,p,group,stage,pedestrian=false){
  const w=pedestrian?.35:.555,h=pedestrian?.69:1.377
  const face=pedestrian?-.205:-.258,back=pedestrian?-.074:-.043
  const n=pedestrian?2:3,r=pedestrian?.144:.215
  const at=(x,y,d=face)=>offset(p,x,y,d)
  // Hood edges curl down on both sides, leaving the lower viewing cone open.
  part(b,p,0,0,(face+back)/2+.008,w,h,back-face-.014,0x202727)
  for(let i=0;i<n;i++){
    const y=(.5*(n-1)-i)*h/n
    part(b,p,0,y,back,w*.77,r*1.76,.087,frame)
    let end,lip
    for(let j=-4;j<=4;j++){
      const a=PI*j/8,x=r*sin(a),v=y+r*cos(a)
      const P=at(x,v),Q=at(x,v,face-r*(.28+.72*cos(a)))
      if(j>-4)b.quad('post',end,P,Q,lip,0x14191b)
      end=P;lip=Q
    }
  }
  if(!pedestrian){
    // Rigid hanger on the rear casting ties the signal to the round arm.
    part(b,p,0,.346,.044,.127,1.04,.118,steel)
    part(b,p,0,.666,.02,.205,.131,.264,frame)
  }
  b.quad('lamps',at(-w/2,-h/2),at(w/2,-h/2),at(w/2,h/2),at(-w/2,h/2),0xffffff,tiles[stage])
  group.push(b.parts.get('lamps').uv.length-8)
}

export function junctionLights(b,j){
  const {s,half,key,walk}=j,home=key==='home',centre=key==='centre'
  const holders=[[],[],[],[],[],[]]
  const u=s+walk+4.75,y=5.86
  const xs=home?[0]:centre?[0,3.6,7.2]:[0,3.6]
  const right=Math.max(edge(u)+1.21,xs.at(-1)+1.37)
  arm(b,u,right,-right-1.17,y+.667)
  for(const x of xs){
    head(b,base(u,x-(centre?.417:0),y),holders[0],RED)
    if(centre){
      const id=x===0?'turnleft':x>4?'turnright':'turnup'
      part(b,base(u,x+.423),0,y+.34,0,.109,.878,.173,steel)
      panel(b,id,u-.17,x+.423,y,.847,1.039,x===0?q=>q.leftOnly?'turnleft':'turnup':null)
    }
  }
  const name=home?'binhe':key==='queue'?'north':'roadTitle'
  const nx=right-2.026
  for(const d of [-1,1])part(b,base(u,nx),d*.97,6.989,0,.079,1.23,.097,steel)
  panel(b,name,u-.222,nx,7.187,3.588,1.127)
  // Far-side signal for the opposite traffic. In each local frame the
  // cantilever projects to the left from a post on its own right pavement.
  const v=s-walk-5,other=far(v)-1.029
  arm(b,v,other,other+(home?2.23:3.695),y+.667,PI)
  for(const x of home?[-3.6]:[-4.81,-8.41])head(b,base(v,x,y,PI),holders[4],RED)
  for(const side of [-1,1]){
    const x=side*(crossStop(j,side)-1.04),angle=side*PI/2
    const span=half+1.053
    arm(b,s-side*span,x,-span+.79,6.29,angle)
    for(let row=0;row<j.rows;row++)head(b,base(s-side*(1.8+row*3.6),x,5.62,angle),holders[1],GREEN)
    // A pair of right-angle pedestrian heads on each corner. The poles
    // stand behind the rolled kerb, outside both crossing envelopes.
    for(const dir of [-1,1]){
      const station=s+dir*(walk+1.28),px=side*(crossStop(j,side)-5.69)
      pole(b,station,px,2.978)
      head(b,base(station,px,2.42,angle),holders[2],WALK,true)
      head(b,base(station,px,2.42,dir<0?PI:0),holders[side>0?5:3],WAIT,true)
    }
  }
  const previous=[RED,GREEN,WALK,WAIT,RED,WAIT]
  let uv
  b.live.push(q=>{
    const state=aspects(q,key)
    for(let i=0;i<holders.length;i++){
      if(previous[i]===state[i])continue
      uv??=b.root.getObjectByName('lamps').geometry.attributes.uv
      for(const start of holders[i])uv.array.set(tiles[state[i]],start)
      uv.needsUpdate=true
      previous[i]=state[i]
    }
  })
}
