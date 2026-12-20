const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export const turnAngle=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

// A driver needs room for the reaction time as well as the braking distance.
export function approachSpeed(clearance,leadSpeed=0,decel=3.2,headway=1.05){
  if(clearance<=0)return 0;
  const reaction=decel*headway;
  return Math.sqrt(reaction*reaction+leadSpeed*leadSpeed+2*decel*clearance)-reaction;
}

// After entering a crossing, a bus needs clearance at the side of its
// body, not another full queuing gap in front of a perpendicular car.
export function crossingMargin(p,other,normal){
  if(Math.abs(Math.cos(p.heading-other.heading))>.55||(other.speed??0)>.65)return normal;
  const forward=(other.x-p.x)*Math.sin(p.heading)+(other.z-p.z)*Math.cos(p.heading);
  return forward<p.halfLength?.045:normal;
}
// Project the two rectangles on all four separating axes. A returned
// scalar is the far edge of the interval in the requested travel direction;
// undefined means no overlap. This clearance probe does not allocate.
function crossingExit(box,pose,s,c,pad=0){
  if(Number.isFinite(box.floor)&&Number.isFinite(pose.y)&&Math.abs(pose.y-box.floor)>1.55)return;
  const dx=pose.x-(box.west+box.east)*.5,dz=pose.z-(box.north+box.south)*.5;
  const X=(box.east-box.west)*.5+pad,Z=(box.south-box.north)*.5+pad;
  const a=Math.sin(pose.heading),b=Math.cos(pose.heading),w=pose.halfWidth??.94,l=pose.halfLength??2.18;
  let min=-Infinity,max=Infinity;
  for(let i=0;i<4;i++){
    const x=i===0?1:i===1?0:i===2?a:b,z=i===0?0:i===1?1:i===2?b:-a;
    const at=dx*x+dz*z,rate=s*x+c*z;
    const range=X*Math.abs(x)+Z*Math.abs(z)+w*Math.abs(x*b-z*a)+l*Math.abs(x*a+z*b);
    if(Math.abs(rate)<1e-8){if(Math.abs(at)>=range)return;continue;}
    const t1=(-range-at)/rate,t2=(range-at)/rate;
    min=Math.max(min,Math.min(t1,t2));max=Math.min(max,Math.max(t1,t2));
    if(min>=max)return;
  }
  return max;
}

export function crossingEnvelope(box,pose,pad=0){
  if(!pose)return false;
  return crossingExit(box,pose,0,0,pad)!==undefined||
    !!(pose.trailer&&crossingExit(box,pose.trailer,0,0,pad)!==undefined);
}

function blocksExit(p,next,s,c,width,length,exit,v=p?.speed){
  if(!p||p===next||Number.isFinite(p.y)&&Number.isFinite(next.y)&&Math.abs(p.y-next.y)>1.55)return false;
  const dx=p.x-next.x,dz=p.z-next.z,forward=dx*s+dz*c;
  if(forward<=.03)return false;
  const side=Math.abs(dx*c-dz*s),a=p.heading-next.heading,C=Math.cos(a),S=Math.abs(Math.sin(a));
  const l=p.halfLength??2.18,w=p.halfWidth??.94;
  const same=C>.64;
  // Don't hold for moving cross traffic in the other direction. It obeys
  // the existing arm signal and physical sweep; a stopped body is different.
  if(!same&&(v??0)>.65)return false;
  if(side>=width+w*Math.abs(C)+l*S+(same?.13:.05))return false;
  const clearance=forward-length-l*Math.abs(C)-w*S;
  return clearance+1e-5<exit+(same?1.37:.26);
}

// Keep a closely following queue off the zebra until it can fit completely
// on the far side. A driver already over the paint must be able to leave;
// ordinary collision checks, pedestrian yield and signals still apply.
export function crossingClearance(box,old,next,traffic){
  if(!traffic?.length||!old||!next||!crossingEnvelope(box,next)||crossingEnvelope(box,old))return false;
  const s=Math.sin(next.heading),c=Math.cos(next.heading);
  const rear=crossingExit(box,next,s,c);
  const tail=next.trailer?crossingExit(box,next.trailer,s,c):undefined;
  const exit=Math.max(rear??-Infinity,tail??-Infinity);
  if(!(exit>=0))return false;
  const width=next.halfWidth??.94,length=next.halfLength??2.18;
  for(let i=0;i<traffic.length;i++){
    const actor=traffic[i];
    if(!actor||actor.taken||actor.active===false)continue;
    // Accept both live fleets' arrays directly (no mapped reconstruction).
    const p=actor.position??actor.pose??actor;
    if(p===old)continue;
    if(blocksExit(p,next,s,c,width,length,exit)||
       p?.trailer&&blocksExit(p.trailer,next,s,c,width,length,exit,p.speed))return true;
  }
  return false;
}

export function followSpeed(pose,other,wet=0){
  if(other.trailer)return Math.min(approachBody(pose,other,wet),approachBody(pose,other.trailer,wet));
  return approachBody(pose,other,wet);
}
function approachBody(pose,other,wet){
  if(Math.abs(pose.y-other.y)>1.85)return Infinity;
  const dx=other.x-pose.x,dz=other.z-pose.z,s=Math.sin(pose.heading),c=Math.cos(pose.heading);
  const forward=dx*s+dz*c;
  if(forward<=.03||forward>49)return Infinity;
  const side=Math.abs(dx*c-dz*s),angle=other.heading-pose.heading;
  const alignment=Math.cos(angle),cross=Math.abs(Math.sin(angle));
  const width=other.halfWidth??.92,length=other.halfLength??2.2;
  const corridor=(pose.halfWidth??.92)+width*Math.abs(alignment)+length*cross;
  if(side>corridor+(alignment>.68?.28:crossingMargin(pose,other,.09)))return Infinity;
  const clearance=forward-(pose.halfLength??2.2)-length*Math.abs(alignment)-width*cross;
  const moving=alignment>.64?Math.max(0,other.speed??0)*alignment:0;
  if(alignment<-.60&&side>corridor-.19)return Infinity;
  return approachSpeed(clearance-(moving?1.08:1.35),moving,3.60-.77*wet,1.04+.33*wet);
}

export function easeSpeed(speed,goal,dt,acceleration,deceleration){
  return Math.max(0,speed+clamp(goal-speed,-dt*deceleration,dt*acceleration));
}

// A legacy cycle route may meet the nose of a roaming car on a narrow
// street. Move the rider sideways at walking speed, hold the gap as the
// queue passes and merge back onto the original track when it clears.
export function yieldCycle(actor,actors,dt,clear){
  const p=actor.position,active=actor.passing;
  if(!p||p.halfWidth>.56||!active&&p.speed>.8)return;
  const s=Math.sin(p.heading),c=Math.cos(p.heading);
  let closest=Infinity,offset=0;
  for(const {position:q} of actors){
    if(!q||!(q.halfWidth>.65)||Math.abs(q.y-p.y)>1.5)continue;
    const dx=q.x-p.x,dz=q.z-p.z,d=dx*s+dz*c,angle=p.heading-q.heading;
    if(d< -q.halfLength-2||d>10||d>=closest||Math.cos(angle)>-.72)continue;
    const side=dx*c-dz*s;
    const width=p.halfWidth+q.halfWidth*Math.abs(Math.cos(angle))+q.halfLength*Math.abs(Math.sin(angle));
    if(Math.abs(side)>width+(active?1.4:.36)||!active&&(d<0||q.speed>1.2))continue;
    closest=d;offset=-(Math.sign(side)||1)*Math.max(.25,width+.54-Math.abs(side));
  }
  let move=active;
  if(!move){
    if(!offset||Math.abs(offset)>2.9)return;
    const dx=c*Math.sign(offset),dz=-s*Math.sign(offset),length=Math.abs(offset);
    for(let i=1;i<=Math.ceil(length/.28);i++){
      const r=Math.min(length,i*.28);
      if(!clear({...p,x:p.x+dx*r,z:p.z+dz*r}))return;
    }
    move={dx,dz,length,distance:0};
  }
  const step=clamp((offset?move.length:0)-move.distance,-dt*.8,dt*1.25);
  if(step){
    const q={...p,x:p.x+move.dx*step,z:p.z+move.dz*step};
    if(clear(q)){move.distance+=step;actor.position=q;}
  }
  actor.passing=move.distance>1e-6?move:null;
  return actor.passing;
}

export function routeTurn(from,to){
  const turn=turnAngle(from,to);
  return Math.abs(turn)>.48?Math.sign(turn):0;
}

export function indicator(state,time,side){
  if(time<state.lastTime){state.side=0;state.until=0;}
  state.lastTime=time;
  if(side){
    if(side!==state.side)state.since=time;
    state.side=side;
    state.until=time+.58;
  }else if(time>=state.until)state.side=0;
  return state.side&&(time-state.since)%.78<.41?state.side:0;
}
