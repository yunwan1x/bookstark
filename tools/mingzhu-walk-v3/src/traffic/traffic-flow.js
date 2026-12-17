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
