// Simulated street life, not observed foot traffic. Index only public ground
// paths, paved plazas and modelled access strips. Motor-road shoulders are NOT
// inferred sidewalks. Street-section strips can be offered only once drawn.
const bin=48,cell=n=>Math.floor(n/bin),key=(i,j)=>i*65536+j;
const zoneGroups={
 business:['商圈','商业街',4,1.07],dense:['市中心','商业街',4,1.12],
 old:['老街','老街',4,.96],home:['住宅','住宅街坊',2,.9],village:['村镇','村镇街坊',2,.87],
 hospital:['医院','公共设施',3,1],school:['校园','校园步道',3,1.12],
 lake:['滨水','滨水步道',2,.86],park:['公园','公园步道',2,.83],
 industry:['产业园','产业园区',2,1.03],works:['产业园','产业园区',2,1.03],
 mixed:['街坊','城市街坊',3,1.02]
};
const siteGroups={transit:['枢纽','公共交通',4,1.2],shop:['商圈','商业街',4,1.04],home:zoneGroups.home,
 park:zoneGroups.park,civic:['公共设施','公共设施',3,1],works:zoneGroups.works};
const hasFoot=new Set(['footway','pedestrian','path']);
const deny=new Set(['no','private','customers']);
const mid=(v,i)=>(v.a[i]+v.b[i])*.5;
const span=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function inRing(x,z,ring){
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
}
function routesOnLine(k,a,b,name,source,emit,extra={}){
 const length=span(a,b);if(!(length>=7))return;
 const count=Math.ceil(length/30),dx=(b[0]-a[0])/count,dz=(b[1]-a[1])/count;
 for(let n=0;n<count;n++)emit({id:k+'/'+n,a:[a[0]+dx*n,a[1]+dz*n],b:[a[0]+dx*(n+1),a[1]+dz*(n+1)],
   source,name,...extra});
}
export function cityWalkIndex(features=[],details={},links=[],pavedSites=[]){
 const bins=new Map(),bySource={path:0,plaza:0,landing:0};
 const add=s=>{
  const k=key(cell(mid(s,0)),cell(mid(s,1)));if(!bins.has(k))bins.set(k,[]);
  bins.get(k).push(s);bySource[s.source]++;
 };
 for(const [kind,id,name,type,level,points] of features){
  if(level!==0||!points?.length)continue;
  const t=details[id]??{};
  if(deny.has(t.access)||deny.has(t.foot)||t.indoor==='yes'||t.tunnel==='yes'||t.bridge==='yes'||
    t.footway==='crossing'||t.area==='yes'&&kind==='road'||t.footway==='traffic_island')continue;
  if(kind==='road'&&hasFoot.has(type)){
   // The drive-surface classifier defaults are slightly wider than the mesh
   // drawn by Sl(). Animals share this metadata, so use the real mesh too.
   const wide=type==='pedestrian',tag=Number(t.width),lanes=Number(t.lanes);
   const width=Math.min(wide?5.4:2.6,tag>0?tag:lanes>0?lanes*3.25:wide?4.5:2);
   if(width<1.7||t.bicycle==='designated'&&!['designated','yes','permissive'].includes(t.foot))continue;
   for(let i=1;i<points.length;i++)routesOnLine('walk/'+id+'/'+i,points[i-1],points[i],name,'path',add,{width});
  }else if(kind==='paved-area'&&points.length>=3)plaza(id,name,points);
 }
 // Only explicitly registered, already rendered stone forecourts bypass the
 // coarse driveTerrain classification. Park lawns and parking courts do not.
 for(const {id,name,ring,category} of pavedSites)
  if(ring?.length>=3)plaza(id,name,ring,{verifiedPaving:true,category});
 function plaza(id,name,points,extra={}){
   let x=Infinity,z=Infinity,X=-Infinity,Z=-Infinity;
   for(const p of points){x=Math.min(x,p[0]);X=Math.max(X,p[0]);z=Math.min(z,p[1]);Z=Math.max(Z,p[1]);}
   const axis=X-x>Z-z,L=axis?X-x:Z-z,W=axis?Z-z:X-x;
   if(W<2.2||L<7)return;
   // Walk straight across a local portion of stone, never across the road to
   // another entrance. The later full-width sweep rejects holes / obstacles.
   const strips=Math.min(5,Math.max(1,Math.floor(W/22)));
   for(let j=0;j<strips;j++){
    const w=W*(j+.5)/strips,a=axis?[x,z+w]:[x+w,z],b=axis?[X,z+w]:[x+w,Z];
    routesOnLine('plaza/'+id+'/'+j,a,b,name,'plaza',add,{ring:points,...extra});
   }
 }
 for(const link of links){
  const paths=[[link.points,link.half],[link.landing&&[link.landing.at(0),link.landing.at(link.landing.length)],.81]];
  for(let j=0;j<paths.length;j++){
   const [p,w]=paths[j];if(!p||w<.78)continue;
   for(let i=1;i<p.length;i++)routesOnLine('entry/'+link.key+'/'+j+'/'+i,p[i-1],p[i],link.name,'landing',add,
     {category:link.kind});
  }
 }
 function near(x,z,reach){
  const list=[];
  for(let i=cell(x-reach-16);i<=cell(x+reach+16);i++)for(let j=cell(z-reach-16);j<=cell(z+reach+16);j++){
   for(const s of bins.get(key(i,j))??[])if((mid(s,0)-x)**2+(mid(s,1)-z)**2<=(reach+16)**2)list.push(s);
  }
  return list;
 }
 return {near,bySource,cells:bins.size};
}
// Group adjoining slabs by immutable road/side/index. Never cross a tile gap,
// curve step, narrowed strip, or driveway. A chunk only has one stable ID.
export function cityCurbRuns(rows){
 const chunks=new Map();
 for(const p of rows)if(p.walk&&p.radius>=.77&&Math.abs(p.slope)<.025){
  const id=p.walk.key+'/'+Math.floor(p.walk.index/4);
  if(!chunks.has(id))chunks.set(id,[]);chunks.get(id).push(p);
 }
 const specs=[];
 for(const [id,slabs] of chunks){
  slabs.sort((a,b)=>a.walk.index-b.walk.index);
  for(let i=0,j;i<slabs.length;i=j){
   const first=slabs[i];j=i+1;
   while(j<slabs.length){
    const pre=slabs[j-1],n=slabs[j],d=pre.half+n.half;
    if(n.walk.index!==pre.walk.index+1||n.a*pre.a+n.b*pre.b<.999||
      Math.hypot(n.x-pre.x-d*pre.a,n.z-pre.z-d*pre.b)>.13)break;
    j++;
   }
   const last=slabs[j-1],a=[first.x-first.half*first.a,first.z-first.half*first.b],
    b=[last.x+last.half*last.a,last.z+last.half*last.b];
   if(span(a,b)>=7)specs.push({id:'curb/'+id+'/'+first.walk.index+'-'+last.walk.index,a,b,source:'curb',name:first.walk.name});
  }
 }
 return specs;
}
const radius=.42,shoulder=.73;
function separation(x,z,r,limit){
 if(Math.abs(x-(r.x+r.X)*.5)>r.length*.5+limit||Math.abs(z-(r.z+r.Z)*.5)>r.length*.5+limit)return false;
 const u=Math.max(0,Math.min(r.length,(x-r.x)*r.dx+(z-r.z)*r.dz));
 return (x-r.x-u*r.dx)**2+(z-r.z-u*r.dz)**2<limit*limit;
}
// One source segment is cut into the longest safe arc. Shoulder checks also
// cover hair/body during the turn, not just a sampled centre on the strip.
export function streetBeat(spec,canStand,ground,walkingSurface,zone,clearArrival,neighbours){
 const L=span(spec.a,spec.b);if(!(L>6))return null;
 const dx=(spec.b[0]-spec.a[0])/L,dz=(spec.b[1]-spec.a[1])/L,n=Math.ceil(L/(spec.campus?.36:.72)),step=L/n;
 const shoulders=spec.campus?[-.80,-radius,0,radius,.80]:[-shoulder,0,shoulder];
 const group=siteGroups[spec.category]??zoneGroups[zone]??zoneGroups.mixed;
 let since,lo=0,hi=-1,prev;
 for(let j=0;j<=n;j++){
  const X=spec.a[0]+j*step*dx,Z=spec.a[1]+j*step*dz,h=ground(X,Z);
  const ok=Number.isFinite(h)&&(prev===undefined||Math.abs(h-prev)<step*.23+.016)&&
   clearArrival(X,Z)&&!neighbours.some(r=>separation(X,Z,r,1.76))&&
   shoulders.every(side=>{
    const x=X+dz*side,z=Z-dx*side;
    return (!spec.ring||inRing(x,z,spec.ring))&&
       (!spec.campus||clearArrival(x,z)&&!spec.excluded.some(r=>inRing(x,z,r)))&&
       (spec.source==='landing'||spec.verifiedPaving||walkingSurface(x,z))&&canStand(x,z);
   });
  prev=h;
  if(!ok){if(spec.campus)return null;since=undefined;continue;}
  if(since===undefined)since=j;
  if(j-since>hi-lo){lo=since;hi=j;}
 }
 const start=lo*step+shoulder,end=hi*step-shoulder,length=end-start;if(length<5.25)return null;
 const x=spec.a[0]+dx*start,z=spec.a[1]+dz*start,perimeter=2*length+2*Math.PI*radius;
 return {x,z,X:spec.a[0]+dx*end,Z:spec.a[1]+dz*end,dx,dz,radius,length,perimeter,
  id:'city:'+spec.id,group:group[1],zone:group[0],street:spec.name,source:spec.source,yaw:Math.atan2(dx,dz),
  count:Math.min(group[2],Math.max(1,Math.floor(perimeter/6.1))),speed:group[3],city:true};
}
export function localStreetBeats(config,open,ground,pilot){
 const {features,roadDetails,links,sections,sites=[],places={}}=config,index=cityWalkIndex(features,roadDetails,links,config.pavedSites);
 const gates=new Map();
 function protect(x,z,r){
  if(!Number.isFinite(x)||!Number.isFinite(z))return;
  const k=key(cell(x),cell(z));if(!gates.has(k))gates.set(k,[]);gates.get(k).push([x,z,r]);
 }
 for(const s of sites)if(!s.pose[3]||Math.abs(s.pose[3])<.65)protect(s.pose[0],s.pose[1],3.2);
 for(const [k,p] of Object.entries(places))if(/gate|apron|metro|exit|entrance|entry|station|crossing/i.test(k)&&
   Array.isArray(p)&&(!p[3]||Math.abs(p[3])<.65))protect(p[0],p[1],3.2);
 const clearArrival=(x,z)=>{
  for(let i=cell(x-3.2);i<=cell(x+3.2);i++)for(let j=cell(z-3.2);j<=cell(z+3.2);j++)
   if(gates.get(key(i,j))?.some(([X,Z,r])=>(x-X)**2+(z-Z)**2<r*r))return false;
  return true;
 };
 // The city atlas does not include every regional river / reservoir. Honor
 // the same island-aware water mask as the sidewalk fauna even on a landing
 // whose paving rule otherwise bypasses the generic walk-surface classifier.
 const canStand=config.waterAt?(x,z)=>!config.waterAt(x,z)&&open(x,z):open;
 // A landmark forecourt can overlay both traffic reservations and paving.
 // Do not apply the scenery placement reservations to mapped/entry routes:
 // those include the verified walking strip itself and would veto every gate.
 const canStandOnPlaza=config.clearStreet?(x,z)=>config.clearStreet(x,z)&&canStand(x,z):canStand;
 // Campus lanes do not enter the shared mapped/animal index. Check at most
 // one nearby band per update, on the original ground/physics/reservations.
 const campus=(config.campusBeats??[]).map(spec=>({spec,route:undefined}));
 const fit=(a,b,margin)=>Math.max(a.a[0],a.b[0])+margin>=Math.min(b.x,b.X)&&
    Math.min(a.a[0],a.b[0])-margin<=Math.max(b.x,b.X)&&
    Math.max(a.a[1],a.b[1])+margin>=Math.min(b.z,b.Z)&&
    Math.min(a.a[1],a.b[1])-margin<=Math.max(b.z,b.Z);
 function campusNear(x,z,reach,street,priorityOnly=false){
  const out=[];let tested=false;
  for(const row of campus){
   const s=row.spec;
   if(priorityOnly&&!s.priority||!fit(s,{x,z,X:x,Z:z},reach)||row.route===null)continue;
   if(row.route===undefined){
    if(tested||sections&&!sections.ready)continue;
    tested=true;
    const r=streetBeat(s,canStandOnPlaza,ground,config.walkSurface,'school',
      (x,z)=>clearArrival(x,z)&&config.campusClear(x,z),pilot);
    row.route=r&&{...r,id:'campus:'+s.id,slot:s.slot,campus:true,priority:s.priority,lift:s.lift};
   }
   // New optional footfall always yields to overlapping original beats.
   if(row.route&&!street.some(r=>fit(s,r,1.76)))out.push(row.route);
  }
  return out;
 }
 // Local supplements never enter the mapped/animal index, the street cache
 // or the legacy slot selection. An overlapping legal old route wins.
 const extras={
  garden:(config.garden?.bands??[]).map(spec=>({spec,route:undefined})),
  school:(config.school?.bands??[]).map(spec=>({spec,route:undefined})),
  greenway:(config.greenway?.bands??[]).map(spec=>({spec,route:undefined})),
  publishing:(config.publishing?.bands??[]).map(spec=>({spec,route:undefined})),
  yinhe:(config.yinhe?.bands??[]).map(spec=>({spec,route:undefined})),
 };
 function localCrowdNear(site,street){
  const out=[];let tested=false;
  const school=site==='school'||site==='publishing';
  const zone=school?'school':'park',clear=config[site].clear;
  const contained=school||site==='greenway'||site==='yinhe';
  for(const row of extras[site]){
   const s=row.spec;
   if(row.route===null||street.some(r=>fit(s,r,1.76)))continue;
   if(row.route===undefined){
    if(tested||sections&&!sections.ready)continue;
    tested=true;
    const r=streetBeat(s,canStandOnPlaza,ground,config.walkSurface,zone,
      (x,z)=>clearArrival(x,z)&&clear(x,z),pilot);
    // Preserve the original three-slot phases unless an individual
    // short site explicitly owns fewer members.
    const count=s.members??3;
    row.route=r&&r.perimeter>=count*6.1?{...r,id:zone+':'+s.id,count,lift:s.lift,floorY:s.floorY,
      staff:s.staff,profiles:s.profiles,firstPose:s.firstPose,
      stayOnLane:contained?p=>separation(p.x,p.z,r,r.radius+.001):undefined}:null;
   }
   if(row.route)out.push(row.route);
  }
  return out;
 }
 const empty=[],cache=new Map();
 let last='',rows=empty,pending=[],todo=0;
 const stats={...index.bySource,mappedCells:index.cells,tested:0,active:0};
 function update(x,z,needed=true){
  if(!needed)return empty;
  const X=Math.floor(x/24),Z=Math.floor(z/24),snapX=X*24+12,snapZ=Z*24+12,rev=sections?.revision??0;
  const stamp=X+'/'+Z+'/'+rev;
  if(stamp!==last){
   last=stamp;
   const local=index.near(snapX,snapZ,88);
   if(sections?.ready)local.push(...cityCurbRuns(sections.walkBandsNear(snapX,snapZ,100)));
   local.sort((a,b)=>(mid(a,0)-x)**2+(mid(a,1)-z)**2-(mid(b,0)-x)**2-(mid(b,1)-z)**2||a.id.localeCompare(b.id));
   // Reuse validated lines across nearby cells. Farther new rows never
   // consume time simulating pedestrians at the other end of the map.
   const ids=new Set();pending=[];
   rows=[];todo=0;
   for(const s of local){
    if(ids.has(s.id))continue;ids.add(s.id);
    if(cache.has(s.id)){const r=cache.get(s.id);if(r)rows.push(r);}
    else pending.push(s);
   }
   if(cache.size>512)for(const k of cache.keys())if(!ids.has(k))cache.delete(k);
  }
  // Expensive mesh/physics footprint queries are budgeted: only one new
  // prospective beat this update, and stop once the local pool can fill.
  if(todo<pending.length&&rows.length<12&&(!sections||sections.ready)){
   const s=pending[todo++];stats.tested++;
   const r=streetBeat(s,s.verifiedPaving?canStandOnPlaza:canStand,ground,config.walkSurface,config.zoneAt?.(mid(s,0),mid(s,1)),clearArrival,[...pilot,...rows]);
   cache.set(s.id,r);if(r)rows.push(r);
  }
  stats.active=rows.length;return rows;
 }
 return {update,stats,index,campusNear,localCrowdNear};
}
