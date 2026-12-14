// Transient offsets belong to the route actor, never to a pooled vehicle mesh.
// The route simulation gets its original pose back before the next update.
export function contactSystem(){
  const states=new Map(),walkers=[],restore=[];
  let clock=0,viewer,allowed,dt=0,last=-1,kick=0,side=1;
  function frame(seconds,player,valid){
    dt=Math.min(.08,seconds);clock+=dt;viewer=player;allowed=valid;
    for(const [key,s] of states)if(clock-s.seen>.4)states.delete(key);
    kick*=Math.exp(-12*dt);
  }
  function reset(group){
    for(let i=restore.length-1;i>=0;i--){
      const [actor,field,original,batch]=restore[i];
      if(group!==batch)continue;
      actor[field]=original;
      restore.splice(i,1);
    }
  }
  function displaced(p,x,z,heading){
    const q={...p,x:p.x+x,z:p.z+z,heading};
    if(p.trailer){
      const a=heading-p.heading,s=Math.sin(a),c=Math.cos(a);
      const dx=p.trailer.x-p.x,dz=p.trailer.z-p.z;
      q.trailer={...p.trailer,x:q.x+c*dx+s*dz,z:q.z+c*dz-s*dx,heading:p.trailer.heading+a};
    }
    return q;
  }
  function offset(key,p){
    const s=states.get(key);
    if(!s)return p;
    if(Math.hypot(s.x-p.x,s.z-p.z)>4){states.delete(key);return p;}
    s.x=p.x;s.z=p.z;s.seen=clock;
    const age=clock-s.time;
    // Don't spring back through a stopped car. Ease into traffic once clear.
    const returning=age>.68&&(!viewer.driving||Math.hypot(viewer.x-p.x,viewer.z-p.z)>4.8);
    const f=1-Math.exp(-(returning?2.6:9)*dt);
    const dx=s.dx+((returning?0:s.tx)-s.dx)*f,dz=s.dz+((returning?0:s.tz)-s.dz)*f;
    if(returning&&Math.hypot(dx,dz)<.018){states.delete(key);return p;}
    const q=displaced(p,dx,dz,p.heading+s.spin*Math.sin(Math.min(1,age/.8)*Math.PI));
    if(!allowed(q,p)){
      if(!allowed(displaced(p,s.dx,s.dz,p.heading),p)){states.delete(key);return p;}
      s.tx=s.dx;s.tz=s.dz;return displaced(p,s.dx,s.dz,p.heading);
    }
    s.dx=dx;s.dz=dz;
    return q;
  }
  function vehicle(actor,field,group=field){
    if(!states.has(actor)||!actor[field])return;
    const p=actor[field],q=offset(actor,p);
    if(q!==p){restore.push([actor,field,p,group]);actor[field]=q;}
  }
  function pedestrian(key,x,y,z,heading=0){
    if(!viewer||(!viewer.driving&&!states.has(key))||Math.abs(x-viewer.x)>14||Math.abs(z-viewer.z)>14)return;
    const p=offset(key,{x,y,z,heading,radius:.36});
    walkers.push({key,p});
    return p;
  }
  function hit(key,p,type,car,speed){
    const previous=states.get(key);
    if(previous&&clock-previous.time<.48)return false;
    const h=car.heading,fx=Math.sin(h),fz=Math.cos(h);
    const lateral=(p.x-car.x)*fz-(p.z-car.z)*fx;
    const sign=Math.sign(lateral)||1;
    const relative=Math.abs(speed-(p.speed||0)*Math.cos((p.heading||0)-h));
    const light=type==='person'||type==='bike'||type==='scooter';
    const ratio=key?.profile?.mass/(car.mass??1490);
    const mass=light?.32:ratio?Math.max(.72,Math.min(4.3,ratio)):type==='bus'||type==='truck'||p.halfLength>3.2?3.6:type==='suv'?1.24:1;
    const shove=Math.min(light?2.65:3.9,(.54+.145*relative)/mass);
    const across=sign*shove*(light?.92:.64);
    const ahead=Math.sign(speed)*shove*(light?.29:.74);
    const dx=previous?.dx??0,dz=previous?.dz??0;
    const tx=dx+across*fz+ahead*fx,tz=dz-across*fx+ahead*fz;
    const cap=Math.min(1,(light?2.9:4.2)/Math.hypot(tx,tz));
    states.set(key,{x:p.x-dx,z:p.z-dz,dx,dz,tx:tx*cap,tz:tz*cap,
      time:clock,seen:clock,spin:sign*Math.min(.34,shove*.115)});
    side=sign;
    return true;
  }
  function feedback(speed,audio){
    if(speed<.85||clock-last<.24)return;
    last=clock;kick=Math.min(1,.11+speed*.045);
    audio.playImpact(kick);
  }
  function shake(camera){
    if(kick<.018||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    camera.translateY(.068*kick*Math.cos(68*(clock-last)));
    camera.rotateZ(.018*side*kick*Math.sin(47*(clock-last)+.7));
  }
  return {frame,reset,vehicle,walkers,pedestrian,hit,feedback,shake};
}
export const impacts=contactSystem();
