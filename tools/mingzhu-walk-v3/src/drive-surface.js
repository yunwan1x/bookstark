// Game tuning in metres and seconds. Cost is per metre of a local detour.
// Signal phases, hard collision shapes and level changes are never priced away.
export const surfaces={
 road:    {cost:1, grip:1,    drag:0,   rough:0,   auto:Infinity,label:''},
 yard:    {cost:2, grip:.97,  drag:.06, rough:.05, auto:6,       label:''},
 shoulder:{cost:5, grip:.88,  drag:.19, rough:.21, auto:4.2,     label:'路肩'},
 cycle:   {cost:5, grip:.88,  drag:.18, rough:.14, auto:3.5,     label:'骑行道'},
 walk:    {cost:10,grip:.79,  drag:.29, rough:.34, auto:2.4,     label:'步道'},
 grass:   {cost:20,grip:.61,  drag:.47, rough:.58, auto:2.8,     label:'草地'},
 soil:    {cost:20,grip:.47,  drag:.64, rough:.79, auto:2.1,     label:'泥地'},
 verge:   {cost:40,grip:.42,  drag:1.55,rough:1,   auto:1.8,     label:'灌木'}
};

// These short paths (including the campus network) are not all in the driving graph.
export function driveTerrain(layout,sections,features,yards,cover){
 const bins=new Map(),key=(x,z)=>Math.floor(x/32)*8192+Math.floor(z/32);
 const stamp=(l,r,t,b,v)=>{
  for(let i=Math.floor(l/32);i<=Math.floor(r/32);i++)for(let j=Math.floor(t/32);j<=Math.floor(b/32);j++){
   const k=i*8192+j;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(v);
  }
 };
 function register([kind,,,type,level,path],yard){
  if(level!==0||!path?.length)return;
  if(kind==='paved-area'||kind==='parking'||kind==='land'&&['retail','commercial','parking'].includes(type)){
   const x=path.map(p=>p[0]),z=path.map(p=>p[1]);
   stamp(Math.min(...x),Math.max(...x),Math.min(...z),Math.max(...z),{ring:path,kind:kind==='paved-area'?'walk':'yard'});
   return;
  }
  if(kind!=='road'||!yard&&!['pedestrian','footway','cycleway','path','steps'].includes(type))return;
  const w=yard?2.3:type==='pedestrian'?2.7:1.3;
  for(let i=1;i<path.length;i++){
   const [x,z]=path[i-1],[X,Z]=path[i],len=Math.hypot(X-x,Z-z);
   if(len<.01)continue;
   stamp(Math.min(x,X)-w,Math.max(x,X)+w,Math.min(z,Z)-w,Math.max(z,Z)+w,
    {x,z,dx:(X-x)/len,dz:(Z-z)/len,len,w,kind:yard?'yard':type==='cycleway'?'cycle':'walk'});
  }
 }
 for(const row of features)register(row,false);
 for(const row of yards)register(row,true);
 function inside(r,x,z){
  let hit=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++){
   const [a,b]=r[i],[u,v]=r[j];
   if((b>z)!==(v>z)&&x<a+(z-b)*(u-a)/(v-b))hit=!hit;
  }
  return hit;
 }
 return (x,z,level=0)=>{
  if(Math.abs(level)>.65)return surfaces.road;
  let edge=Infinity;
  for(const s of layout.around(x,z)){
   if(!s.road)continue;
   const d=layout.distance(s,x,z)-s.road.width/2;
   if(d<=0)return surfaces.road;
   if(d<edge)edge=d;
  }
  let side=sections.surface(x,z);
  for(const s of bins.get(key(x,z))??[]){
   if(s.ring?!inside(s.ring,x,z):layout.distance(s,x,z)>s.w)continue;
   if(s.kind==='yard')return surfaces.yard;
   side??=s.kind;
  }
  if(side)return surfaces[side];
  if(edge<=1.55)return surfaces.shoulder;
  const c=cover.at(x,z);
  return c>=5&&c<=8?surfaces.soil:surfaces.grass;
 };
}

// Drive response is integrated once per step, never while the planner samples.
// Lateral velocity trails the body heading on loose surfaces. The suspension
// reacts to road transitions and fades to rest even with the throttle held.
export function chassis(){
 let phase=0,slip=0,heave=0,last=null,lastX,lastZ;
 const rig={pitch:0,roll:0,bob:0,slip:0,surface:surfaces.road,advance,reset};
 function reset(){phase=slip=heave=rig.pitch=rig.roll=rig.bob=rig.slip=0;last=null;rig.surface=surfaces.road;}
 function advance(surface,x,z,speed,turn,wet,dt,manual=true){
  if(last&&Math.hypot(x-lastX,z-lastZ)>4)reset();
  const v=Math.abs(speed),load=Math.min(1,v/7),grip=surface.grip*(1-wet*(1-surface.grip)*.48);
  const rise=last?Math.max(0,surface.rough-last.rough):0;
  if(last&&last!==surface)heave=Math.min(.09,heave+Math.abs(last.rough-surface.rough)*.13*load);
  last=rig.surface=surface;lastX=x;lastZ=z;
  const yaw=manual?turn*grip:turn;
  const target=manual?-yaw*(1-grip)*.58*load:0;
  slip+=(Math.max(-.32,Math.min(.32,target))-slip)*(1-Math.exp(-(5+grip*6)*dt));
  rig.slip=manual?slip:0;
  const resistance=surface.drag*(1+wet*(1-grip)*.74);
  // One loss of momentum on climbing a lip, independent of frame rate.
  const velocity=manual?speed*(1-rise*.25*load)*Math.exp(-resistance*dt):speed;
  return {velocity,yaw,grip};
 }
 rig.travel=(distance,dt)=>{
  phase+=distance*2.55;heave*=Math.exp(-9*dt);
  const amp=rig.surface.rough*Math.min(1,distance/Math.max(.0001,dt*5));
  rig.bob=heave+amp*(.028*Math.sin(phase)+.014*Math.sin(phase*2.37));
  rig.pitch=heave*.35+amp*.019*Math.sin(phase+.9);
  rig.roll=amp*.016*Math.sin(phase*.74);
 };
 return rig;
}
