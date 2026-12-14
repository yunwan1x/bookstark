// Generate routes only inside the local traffic window. All coordinates are
// metres on existing ground-level pavement. No change to the navigation graph.
const sideStreets=new Set(['service','residential','living_street','unclassified']);
export function lowSpeed({type,width,tags}){
 if(!sideStreets.has(type)||width<3.5||width>9)return false;
 if(['private','no'].includes(tags.access)||['no','dismount','use_sidepath'].includes(tags.bicycle))return false;
 if([tags.oneway,tags.bridge,tags.tunnel].some(v=>v&&!['no','0','false'].includes(String(v))))return false;
 if(tags.junction==='roundabout'||tags.motorroad==='yes'||tags.frontage)return false;
 const limit=parseFloat(tags.maxspeed);
 return Number.isFinite(limit)?limit<=30:type!=='unclassified'||width<=6;
}

export function nearbyRides(layout,campus,sections,x,z){
 const list=[];
 const add=(id,kind,lap,road)=>{
  const dist=Math.hypot(x-lap[0],z-lap[1]);
  if(dist<=116)list.push({id,kind,lap,road,dist});
 };
 for(const route of sections.cycleRoutes())add(route.key,'cycle',route.lap);
 function divide(kind,x0,z0,dx,dz,len,road){
  // Keep the same end points as the observer moves. Cap the length of
  // each independent stretch and leave the junctions clear at both ends.
  const radius=road?Math.min(2.95,road.width/2-.72):1.21;
  const margin=radius+(road?3.1:1.4),n=Math.ceil(len/88),step=len/n,half=step/2-margin;
  if(half<6)return;
  const at=(x-x0)*dx+(z-z0)*dz;
  for(let i=Math.max(0,Math.floor((at-116)/step));i<Math.min(n,Math.ceil((at+116)/step));i++){
   const mid=(i+.5)*step;
   add([kind,road?.id,x0,z0,dx,dz,i].join('/'),kind,[x0+mid*dx,z0+mid*dz,Math.atan2(dx,dz),half,radius],road);
  }
 }
 const seen=new Set();
 if(layout)for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  for(const s of layout.around(x+i*48,z+j*48)){
   if(!s.road||s.len<20||seen.has(s))continue;
   seen.add(s);
   if(lowSpeed(s.road)&&layout.distance(s,x,z)<=116)divide('road',s.x,s.z,s.dx,s.dz,s.len,s.road);
  }
 }
 if(campus)for(const path of campus.rideStreets(x,z)){
  for(let i=1;i<path.length;i++){
   const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b);
   if(len>17)divide('yard',a,b,(u-a)/len,(v-b)/len,len);
  }
 }
 // Prefer nearby, segregated lanes. Low-speed streets are never an excuse
 // for extending a broken bike lane through a median.
 return list.sort((a,b)=>a.dist-b.dist+((b.kind==='cycle')-(a.kind==='cycle'))*12);
}

// Find the longest unobstructed run, leaving space for both curved ends.
// A blocked junction or bike rack cuts a route instead of cancelling it.
export function fitRide({kind,lap,road},layout,clear){
 const [x,z,yaw,half,r]=lap,a=Math.sin(yaw),b=Math.cos(yaw);
 const edge=half+r+.68,n=Math.ceil(2*edge),step=2*edge/n;
 function open(d,u,heading=yaw){
  const X=x+d*a+u*b,Z=z+d*b-u*a;
  if(kind!=='cycle')for(const s of layout.around(X,Z)){
   if(s.road&&s.road!==road&&layout.distance(s,X,Z)<s.road.width/2+1.2)return false;
  }
  return clear(X,Z,heading,kind,heading!==yaw);
 }
 let first=0,lo=0,hi=0;
 for(let i=0;i<=n;i++){
  const d=i*step-edge;
  if(!open(d,r)||!open(d,-r)){first=i+1;continue;}
  if(i-first>hi-lo){lo=first;hi=i;}
 }
 const length=(hi-lo)*step/2-r-.68;
 if(length<5.8)return;
 const mid=(hi+lo)*step/2-edge;
 function turn(sign,reach){
  for(let i=1;i<36;i++){
   const angle=Math.PI*i/36;
   if(!open(mid+sign*(reach+r*Math.sin(angle)),-sign*r*Math.cos(angle),yaw+angle))return false;
  }
  return true;
 }
 let left=length,right=length;
 for(const sign of [-1,1]){
  let reach=length;
  while(reach>=5.8&&!turn(sign,reach))reach-=1.5;
  if(reach<5.8)return;
  if(sign<0)left=reach;else right=reach;
 }
 const center=mid+(right-left)/2;
 return [x+center*a,z+center*b,yaw,(right+left)/2,r];
}

// Count shop entrances in a 240 m neighbourhood. The index is built once
// after venue doors load. People is the city's simulated pedestrian demand.
export function shopCounts(shops){
 const bins=new Map(),key=(x,z)=>Math.floor(x/80)*10000+Math.floor(z/80);
 for(const p of shops){
  const k=key(p.x,p.z);bins.set(k,(bins.get(k)??0)+1);
 }
 return (x,z)=>{
  const k=key(x,z);let count=0;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)count+=bins.get(k+i*10000+j)??0;
  return count;
 };
}
export function rideDemand(cell,shops,shift,rank,half){
 const residents=Math.min(1,(cell?.people??0)/36);
 const shopsWeight=Math.min(1,shops/10+(cell?.zone==='business'?.32:0));
 const built=cell?.context?.built??.28;
 const density=.44*residents+.31*shopsWeight+.25*built;
 if(shift==='night')return rank<.18+.38*density?1:0;
 if(shift==='evening'&&rank>.60+.4*density)return 0;
 const peak=shift==='morning'||shift==='dinner'||shift==='school'&&cell?.zone==='school';
 const extra=peak?.33+density*.78:shift==='lunch'?.08+.5*density+.15*shopsWeight:.04+.42*density;
 return half>=12&&rank<extra?2:1;
}
