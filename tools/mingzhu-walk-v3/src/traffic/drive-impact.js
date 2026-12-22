// Transient offsets belong to the route actor, never to a pooled vehicle mesh.
// The route simulation gets its original pose back before the next update.
export function contactSystem(){
  const states=new Map(),walkers=[],restore=[];
  let listenerNeighbor;
  let clock=0,viewer,allowed,dt=0,last=-1,kick=0,side=1;
  function frame(seconds,player,valid){
    listenerNeighbor=null;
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
  // Keep the route clock running while the visible body and its collision
  // footprint move aside. Hold the chosen side until the player has passed.
  const canShift=(p,base,key,localFootfall)=>(!localFootfall||localFootfall(p))&&allowed(p,base,key);
  function giveWay(key,p,localFootfall){
    const prior=states.get(key);
    if(!viewer?.driving||!viewer.halfWidth||p.trailer||Math.abs(p.y-viewer.y)>1.6||
       prior&&!prior.yielding||Math.abs(p.x-viewer.x)>38||Math.abs(p.z-viewer.z)>38)return;
    const sin=Math.sin(viewer.heading),cos=Math.cos(viewer.heading);
    const x=p.x-viewer.x,z=p.z-viewer.z,side=x*cos-z*sin;
    const along=(x*sin+z*cos)*(viewer.reversing?-1:1);
    const angle=p.heading-viewer.heading,a=Math.abs(Math.cos(angle)),b=Math.abs(Math.sin(angle));
    const width=p.radius??(p.halfWidth*a+p.halfLength*b);
    const nose=viewer.halfLength+(p.radius??(p.halfLength*a+p.halfWidth*b));
    const gap=viewer.halfWidth+width+.48;
    const reach=Math.min(32,6+Math.abs(viewer.speed??0)*1.4+(p.speed??0)*.65);
    if(along< -nose-(prior?1.5:0)||along>nose+reach||Math.abs(side)>gap+(prior ? .55 : 0))return;
    // Leave crossing traffic room to complete a turn instead of pushing it backwards.
    if(!p.radius&&b>.72&&p.speed>1)return;
    if(!prior&&!p.radius&&along>nose+1.5&&Math.cos(angle)*(viewer.reversing?-1:1)>.8&&
       p.speed>Math.abs(viewer.speed??0)+.5)return;
    const preferred=prior?.side||Math.sign(side)||1;
    const dx=prior?.dx??0,dz=prior?.dz??0;
    for(const sign of prior?[preferred]:[preferred,-preferred]){
      const shift=sign*gap-side;
      if(Math.abs(shift)>4.4||shift*sign<=0)continue;
      const tx=cos*shift,tz=-sin*shift;
      if(!prior){
        const count=Math.ceil(Math.abs(shift)/.5);
        let free=true;
        for(let i=1;i<=count;i++){
          if(!canShift(displaced(p,tx*i/count,tz*i/count,p.heading),p,key,localFootfall)){free=false;break;}
        }
        if(!free)continue;
      }
      states.set(key,{x:p.x,z:p.z,dx,dz,tx,tz,time:clock,seen:clock,spin:0,yielding:true,side:sign});
      return;
    }
  }
  function offset(key,p,localFootfall){
    if(states.has(key)&&Math.hypot(states.get(key).x-p.x,states.get(key).z-p.z)>4)states.delete(key);
    giveWay(key,p,localFootfall);
    const s=states.get(key);
    if(!s)return p;
    s.x=p.x;s.z=p.z;s.seen=clock;
    const age=clock-s.time;
    // Don't spring back through a stopped car. Ease into traffic once clear.
    const returning=s.yielding?age>.36:age>.68&&(!viewer.driving||Math.hypot(viewer.x-p.x,viewer.z-p.z)>4.8);
    const remaining=Math.hypot((returning?0:s.tx)-s.dx,(returning?0:s.tz)-s.dz);
    const f=s.yielding?Math.min(1,dt*(returning?1.4:p.radius?2.6:2.15)/Math.max(.001,remaining)):1-Math.exp(-(returning?2.6:9)*dt);
    const dx=s.dx+((returning?0:s.tx)-s.dx)*f,dz=s.dz+((returning?0:s.tz)-s.dz)*f;
    if(returning&&Math.hypot(dx,dz)<.018){states.delete(key);return p;}
    const q=displaced(p,dx,dz,p.heading+s.spin*Math.sin(Math.min(1,age/.8)*Math.PI));
    if(!canShift(q,p,key,localFootfall)){
      if(!canShift(displaced(p,s.dx,s.dz,p.heading),p,key,localFootfall)){states.delete(key);return p;}
      s.tx=s.dx;s.tz=s.dz;return displaced(p,s.dx,s.dz,p.heading);
    }
    s.dx=dx;s.dz=dz;
    return q;
  }
  function vehicle(actor,field,group=field){
    if(!actor[field]||(!viewer?.driving&&!states.has(actor)))return;
    const p=actor[field],q=offset(actor,p);
    if(q!==p){restore.push([actor,field,p,group]);actor[field]=q;}
  }
  function pedestrian(key,x,y,z,heading=0,person=key){
    if(!viewer||Math.abs(x-viewer.x)>14||Math.abs(z-viewer.z)>14)return;
    // The authored campus walkers are quiet; they do not replace an
    // existing street speaker. They still take part in ordinary contact.
    const localFootfall=person?.userData?.localFootfall;
    const d2=(x-viewer.x)**2+(z-viewer.z)**2;
    if(!localFootfall&&d2<(listenerNeighbor?.d2??12.25)&&Math.abs(y-viewer.y)<1.8){
      const look=person?.userData?.mzPortrait;
      if(!look?.child)listenerNeighbor={key,d2,p:{x,z},female:look?.gender==='female'};
    }
    if(!viewer.driving&&!states.has(key))return;
    const p=offset(key,{x,y,z,heading,radius:.36},localFootfall);
    walkers.push({key,p});
    return p;
  }
  function hit(key,p,type,car,speed){
    const previous=states.get(key);
    if(previous&&!previous.yielding&&clock-previous.time<.48)return false;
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
  return {get listenerNeighbor(){return listenerNeighbor;},frame,reset,vehicle,walkers,pedestrian,hit,feedback,shake};
}
export const impacts=contactSystem();
