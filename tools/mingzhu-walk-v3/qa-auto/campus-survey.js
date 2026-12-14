// Build-time only, with the loaded collision world and the current entrance survey.
window.campusSurvey=(rows,estate)=>{
 const nav=__mzNavigation,round=v=>Math.round(v*100)/100,cell=x=>Math.floor(x/36);
 const excluded=new Map(),installed=new Map(),graph=[],cuts={},stats={};
 const key=(i,j)=>i*8192+j;
 function add(map,x,z,r,item){
  for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
   const k=key(i,j);if(!map.has(k))map.set(k,[]);map.get(k).push(item);
  }
 }
 const get=(map,x,z)=>map.get(key(cell(x),cell(z)))??[];
 function protect(ring){
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...zs),b=Math.max(...zs);
  if(r-l>10000||b-t>10000)return;
  for(let i=cell(l-2.5);i<=cell(r+2.5);i++)for(let j=cell(t-2.5);j<=cell(b+2.5);j++){
   const k=key(i,j);if(!excluded.has(k))excluded.set(k,[]);excluded.get(k).push({l,r,t,b,ring});
  }
 }
 for(const [k,,,t,,ring] of __mzFlyover.zones){
  if(['building','water','park','median'].includes(k)||k==='land'&&/grass|meadow|forest|railway|recreation|farmland/.test(t))protect(ring);
 }
 for(const [,,ring] of __mzFill.houses)protect(ring);
 function outside(x,z){
  for(const a of get(excluded,x,z)){
   if(x<a.l-2.48||x>a.r+2.48||z<a.t-2.48||z>a.b+2.48)continue;
   let inside=false;
   for(let i=0,j=a.ring.length-1;i<a.ring.length;j=i++){
    const [u,v]=a.ring[j],[X,Z]=a.ring[i],dx=X-u,dz=Z-v;
    const f=Math.min(1,Math.max(0,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)));
    if((x-u-f*dx)**2+(z-v-f*dz)**2<6.15)return false;
    if((z>v)!==(z>Z)&&x<u+dx*(z-v)/dz)inside=!inside;
   }
   if(inside)return false;
  }
  return true;
 }
 const ball=new H9.Ball(1.45),rotation={x:0,y:0,z:0,w:1};
 const safe=(x,z,h)=>!__mzTrees().nearPlant(x,z,1.87)&&outside(x,z)&&cityBounds(x,z,1.45)&&Math.abs(Il(x,z,0))<.25&&!__mzSiteBlocked(x,z,0,true)&&
  !__mzGateBlocks(x,z,true)&&!__mzLandmarks?.blocks(x,z,h,true)&&!__mzAtlas.waterAt(x,z)&&!ec(x,z)&&!cse(x,z)&&
  !B9.intersectionWithShape({x,y:1,z},rotation,ball);
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const closest=(x,z,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],f=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*f,z-a[1]-dz*f);
 };
 const allowed=s=>s.forward&&s.backward&&['service','residential','living_street','unclassified','tertiary','secondary'].includes(s.type);
 function free(a,b){
  const len=dist(a,b),n=Math.ceil(len/1.14),h=Math.atan2(b[0]-a[0],b[1]-a[1]);
  for(let i=0;i<=n;i++){
   const x=a[0]+(b[0]-a[0])*i/n,z=a[1]+(b[1]-a[1])*i/n;
   if(!safe(x,z,h))return false;
   if(i>5&&i<n-5&&get(installed,x,z).some(([c,d])=>closest(x,z,c,d)<5.5))return false;
   if(i>5&&i<n-6&&nav.onRoad(x,z,4.8))return false;
  }
  return true;
 }
 const [west,north,east,south]=estate.zone;
 const inside=(x,z)=>x>west&&x<east&&z>north&&z<south;
 const stops=new Map(),workers=[],points=[];
 for(const [seed,x,z,yaw,kind,,size,,,road,spec] of rows){
  if(inside(x,z))continue;
  if(![0,3,6].includes(kind)&&!spec)continue;
  const r=nav.nearby({x,z})[0];
  if(!r||r.gap<(kind===6?8:12)||r.gap>162)continue;
  const type=kind===6?'hospital':kind===3?'school':spec?'public':'home';
  workers.push({seed,x,z,yaw,type,rank:({hospital:0,school:1,public:2,home:3}[type])*200+r.gap});
 }
 workers.sort((a,b)=>a.rank-b.rank||a.seed-b.seed);
 function store(type,path,seed){
  if(!Array.isArray(path)||path.length<2||!Number.isFinite(seed))throw Error('Invalid road path');
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],n=Math.ceil(dist(a,b)/24);
   for(let j=0;j<=n;j++)add(installed,a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n,14,[a,b]);
  }
  graph.push([type,seed,path]);stats[type]=(stats[type]||0)+1;
 }
 // Prefer short drives perpendicular to the street. A second option follows
 // the door alignment, leaving a clear straight approach to the main road.
 for(const {seed,x,z,yaw,type} of workers){
  const rand=i=>(Math.imul(seed^Math.imul(i,7919),2654435761)>>>0)/4294967296;
  if(get(installed,x,z).some(([a,b])=>closest(x,z,a,b)<13))continue;
  const forward=[Math.sin(yaw),Math.cos(yaw)],pt=(d,u)=>[round(x+forward[0]*d+forward[1]*u),round(z+forward[1]*d-forward[0]*u)];
  let p;
  for(const off of [0,3,-3,6,-6]){
   const a=pt(4.6+rand(1)*1.9,off);if(safe(...a,yaw)){p=a;break;}
  }
  if(!p)continue;
  const [X,Z]=p;
  const options=get(stops,X,Z).filter(o=>dist(o.end,p)<63).map(o=>({end:o.end,cost:dist(o.end,p)+4}));
  const segs=nav.nearby({x:X,z:Z},allowed,null,9);
  for(const {s,point,gap} of segs){
   if(gap>140||gap<8)continue;
   let end=[point.x,point.z];
   const a=nav.nodes[s.a],b=nav.nodes[s.b];
   for(const q of [a,b])if(Math.hypot(q.x-point.x,q.z-point.z)<4)end=[q.x,q.z];
   const angle=Math.abs((b.x-a.x)*(X-end[0])+(b.z-a.z)*(Z-end[1]))/(s.len*gap);
   if(angle>.87)continue;
   options.push({end,way:s.way,cost:gap+angle*16+rand(s.a)*5});
  }
  let linked=false;
  for(const {end,way} of options.sort((a,b)=>a.cost-b.cost).slice(0,6)){
   if(dist(p,end)<8||!safe(...end,yaw))continue;
   const dx=end[0]-X,dz=end[1]-Z,len=dist(p,end);
   const along=dx*forward[0]+dz*forward[1],cross=dx*forward[1]-dz*forward[0];
   const corners=[null];
   if(along>7&&Math.abs(cross)>7)corners.push([round(X+along*forward[0]),round(Z+along*forward[1])],[round(X+cross*forward[1]),round(Z-cross*forward[0])]);
   if(len>20)for(const sign of [1,-1]){
    const offset=sign*Math.min(22,len*.38);
    corners.push([round(X+dx*.5-dz/len*offset),round(Z+dz*.5+dx/len*offset)]);
   }
   for(const c of corners){
    if(c?!free(p,c)||!free(c,end):!free(p,end))continue;
    if(way)(cuts[way]??=[]).push(end);
    store(type,c?[p,c,end]:[p,end],seed);
    const row={end:p,type,seed};add(stops,X,Z,65,row);points.push(row);linked=true;break;
   }
   if(linked)break;
  }
 }
 // Complete loops only between verified access points, never isolated roads.
 for(const {end:p,type,seed} of points){
  const near=get(stops,...p).filter(o=>o.type===type&&o.seed>seed&&dist(o.end,p)<62&&dist(o.end,p)>15).sort((a,b)=>dist(p,a.end)-dist(p,b.end));
  for(const {end} of near.slice(0,2)){
   if(!free(p,end))continue;
   store('loop',[p,end],seed);break;
  }
 }
 // A surveyed compound has explicit junctions, not isolated front drives.
 // The planner still reserves its corridors and samples all open ground.
 for(const [way,points] of Object.entries(estate.cuts))(cuts[way]??=[]).push(...points);
 estate.lanes.forEach(([surface,path],i)=>{
  store('runyuan',path,846186629+i);
  graph.at(-1).push(surface);
 });
 // Protect existing footways and street furniture when sampling landscaped
 // pockets. Bake anchors only: species, dimensions and planting detail vary
 // by district and plot seed at runtime.
 const keep=new Map(),trees=__mzTrees(),reserved=__mzReserveLanes(),garden=[];
 for(const [k,,,t,l,path] of __mzFlyover.zones){
  if(k!=='road'||l!==0)continue;
  const r=/motorway|trunk|primary/.test(t)?11:/secondary|tertiary/.test(t)?8:/path|footway|steps|cycleway/.test(t)?2.6:5;
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],n=Math.ceil(dist(a,b)/10);
   for(let j=0;j<=n;j++)add(keep,a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n,r+6,[a,b,r]);
  }
 }
 for(const [,x,z,yaw] of estate.doors){
  const end=[x+Math.sin(yaw)*7,z+Math.cos(yaw)*7];
  add(keep,x,z,12,[[x,z],end,3.45]);
 }
 for(const [,x,z] of rows)add(keep,x,z,4,[[x,z],[x,z],3.8]);
 for(const {x,z} of [...__mzDoors.gates,...__mzDoors.shops,...__mzPortals])add(keep,x,z,6,[[x,z],[x,z],5.5]);
 function plant(x,z,style){
  if(get(keep,x,z).some(([a,b,r])=>closest(x,z,a,b)<r)||
   get(installed,x,z).some(([a,b])=>closest(x,z,a,b)<4.05)||
   reserved.occupied(x,z,0,1,2.7,2.7)||trees.nearPlant(x,z,3.8)||!safe(x,z,0))return;
  garden.push([round(x),round(z),style]);
  add(keep,x,z,5.6,[[x,z],[x,z],5.4]);
 }
 for(const [type,seed,path] of graph){
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],len=dist(a,b),s=(b[0]-a[0])/len,c=(b[1]-a[1])/len;
   if(type==='runyuan'){
    for(const side of [-1,1])for(let d=5;d<len-4;d+=8){
     const X=a[0]+d*s+side*5.15*c,Z=a[1]+d*c-side*5.15*s;
     if(inside(X,Z))plant(X,Z,0);
    }
    continue;
   }
   const side=seed%2?1:-1;
   for(let d=8;d<len-7;d+=type==='school'?9:8+(seed%3)){
    const offset=(4.75+.21*(seed%4))*side;
    plant(a[0]+d*s+offset*c,a[1]+d*c-offset*s,type==='school'?1:type==='hospital'?2:0);
   }
  }
 }
 for(const [seed,x,z,yaw,kind] of rows){
  if(kind!==0&&kind!==3&&kind!==6)continue;
  const u=Math.cos(yaw),v=Math.sin(yaw);
  for(const f of [-1,1]){
   const d=f*(7+(seed%4)),r=3.8+seed%3;
   plant(x+u*d+v*r,z-v*d+u*r,kind===6?2:kind===3?1:3);
  }
 }
 // Pair shade trees with lower plantings in courtyard pockets. The central
 // play lawn, rotunda, parking bays and gate approaches retain their own art.
 for(let z=-286;z<-45;z+=9)for(let x=472;x<804;x+=9){
  if(x>590&&x<630&&z>-195&&z<-125||x>736&&x<795&&z<-219&&z>-254||
     x>632&&x<662&&z<-278||x>608&&x<651&&z>-78||x<483&&z>-173&&z<-145)continue;
  if((x*13+z*7)%5===0||get(installed,x,z).every(([a,b])=>closest(x,z,a,b)>23))continue;
  if(B9.intersectionWithShape({x,y:1,z},rotation,new H9.Ball(2.85)))continue;
  plant(x,z,3);
 }
 return {graph,cuts,garden,stats:{plantings:garden.length,...stats,total:graph.length,candidates:workers.length}};
}
