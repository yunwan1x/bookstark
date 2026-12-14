// Offline only, run on the compact game world after initialization. Keep
// the same public footway, planted strips and collision geometry as gameplay.
window.makeConnections=()=>{
 console.log('PLAN starting');
 const {footEdges:roads}=__mzWalkLayout, lanes=laneReservations(), plan=__mzGardens.plan;
 const arrivals=__mzPortals.map(p=>({...p,kind:'metro'}));
 const sources=[...arrivals]; console.log('PLAN stops',sources.length);
 function add(key,x,z,yaw,kind,gap){
  if(!Number.isFinite(x+z)||sources.some(p=>(p.x-x)**2+(p.z-z)**2<gap*gap)||
     __mzCycles.sites.some(p=>(p.x-x)**2+(p.z-z)**2<40*40))return;
  sources.push({key,kind,x,z,yaw:yaw||0});
 }
 for(const {key,spawn:[x,z,yaw]} of __mzBus.tour)add(key,x,z,yaw,'bus',64);
 for(const {key,site:p} of __mzMarkets.views)add(key,p.x,p.z,p.yaw,'plaza',60);
 for(const s of __mzRegional.sites)if(s.door&&['park','rail','port'].includes(s.group))
  add(s.key??s.name,s.door[0],s.door[1],s.door[2],s.group==='park'?'park':'plaza',96);
 for(const [key,[x,z,yaw]] of Object.entries(e9))if(/square|plaza|parkGate|parkDoor|mallGate|schoolGate|collegeGate/i.test(key))add(key,x,z,yaw,'plaza',76);
 for(const [i,[x,z,yaw]] of __mzFill.sites.entries())add('infillStreet'+i,x,z,yaw,'street',530);
 // Sample public frontages across the whole map, with a single candidate per
 // neighbourhood, never the interior of a photo-modelled block.
 for(const r of roads.ways){
  if(!r.name||!['residential','tertiary','secondary','unclassified'].includes(r.type)||r.tags.access==='private')continue;
  for(const s of r.segments){
   if(s.len<38)continue;
   const off=r.width/2+8.4,x=s.x+s.dx*s.len/2+s.dz*off,z=s.z+s.dz*s.len/2-s.dx*off;
   const zone=__mzCity.at(x,z)?.zone;
   if(!zone||/industry|works/.test(zone)||__mzCity.protectedAt(x,z)||!roads.free(x,z,1.6))continue;
   add('block-'+r.id+'-'+Math.round(s.x)+'-'+Math.round(s.z),x,z,s.yaw,'street',zone==='business'||zone==='home'?780:1250);
  }
 }
 for(const [x,z,yaw,n] of __mzFill.districts.bays.concat(__mzFill.outer?.bays??[])){
  const a=1.3*n*Math.cos(yaw),b=1.3*n*Math.sin(yaw);
  lanes.line(x-a,z+b,x+a,z-b,2.79);
 }
 // Metro work is limited to the station forecourt. Never relax the
 // physical road, structure, pedestrian or vegetation exclusions.
 const held=(p,x,z)=>__mzCity.protectedAt(x,z)&&(p.kind!=='metro'||Math.hypot(x-p.x,z-p.z)>64);
 for(const p of __mzStations.byKey.values()){
  const end=p.depth+p.access.length+.5;
  lanes.line(p.x-p.sin*2,p.z-p.cos*2,p.x+p.sin*end,p.z+p.cos*end,3.55);
 }
 const chosen=[],skips=[],surveys={};let tested=0;
 console.log('PLAN candidates',sources.length);
 const clear=(x,z)=>!__mzAtlas.waterAt(x,z)&&__mzDoorClear(x,z,0)&&!__mzGardenHit(x,z,0,0,null);
 function eligible(x,z){
  if(!roads.free(x,z,2.05)||plan.reserved(x,z)||__mzTrees().nearPlant(x,z,.61))return false;
  const s=__mzTerrain(x,z,0);
  if(s===surfaces.cycle||s===surfaces.road||s===surfaces.yard||s===surfaces.soil)return false;
  return !__mzRoadSigns.obscures(x,z,1);
 }
 function trial(p,x,z,yaw,count){
  const a=Math.cos(yaw),b=Math.sin(yaw),half=count*.445+.26;
  if(lanes.occupied(x,z,b,a,half*2+.6,3.25)||plan.shifted(x,z,{dx:b,dz:a},half*2+.6,3.25))return;
  if(held(p,x,z))return;
  const h=K(x,z);
  for(let j=0;j<=count;j++)for(const v of [0,1.19,-1.19]){
   const u=half*(2*j/count-1),X=x+u*a+v*b,Z=z-u*b+v*a;
   if(held(p,X,Z)||!eligible(X,Z)||Math.abs(K(X,Z)-h)>.22||!clear(X,Z))return;
  }
  // Require a clear apron ahead of the vehicles. Reserve a walkable
  // approach from the selected portal, without crossing a carriageway.
  for(let j=0;j<count;j++){
   const t=(j-(count-1)/2)*.89;
   if(!clear(x+t*a+b*1.58,z-t*b+a*1.58))return;
  }
  const endX=x+b*1.58,endZ=z+a*1.58;
  const open=(x,z,u,v)=>{
   const n=Math.ceil(Math.hypot(u-x,v-z)/.73);
   for(let j=1;j<=n;j++){
    const X=x+(u-x)*j/n,Z=z+(v-z)*j/n;
    if(!roads.free(X,Z,-.3)||!clear(X,Z))return false;
   }
   return true;
  };
  if(open(p.x,p.z,endX,endZ))return true;
  if(count>5||p.kind!=='metro')return false;
  const angle=Math.atan2(endX-p.x,endZ-p.z);
  for(const turn of [1,-1,1.57,-1.57,.6,-.6])for(const d of [4,12,27]){
   const X=p.x+Math.sin(angle+turn)*d,Z=p.z+Math.cos(angle+turn)*d;
   if(open(p.x,p.z,X,Z)&&open(X,Z,endX,endZ))return [X,Z];
  }
 }
 const snap=x=>Math.round(x*100)/100;
 for(const p of sources){
  tested++;
  __mzSections.update(p.x,p.z,false);
  const metro=p.kind==='metro',busy=/大学|校区|广场|医院|图书馆|南站/.test(p.name);
  const initial=metro?(busy?14:11):p.kind==='park'?6+(tested%4):p.kind==='street'?5+tested%5:8;
  let found;
  for(const [n,limit] of [[initial,26],[Math.min(8,initial),39],[5,metro?80:36],...(metro?[[3,82],[5,132]]:[])]){
   if(found)break;
   const step=n===3?1.94:metro?3.2:4.7;
   for(let r=n===3?6.9:limit===132?80:9+n*.38;r<limit&&!found;r+=r>62?5:step){
    const m=Math.round(r*2*Math.PI/(step*1.45));
    for(let j=0;j<m;j++){
     const angle=p.yaw+Math.PI/2+2*Math.PI*j/m;
     const x=snap(p.x+Math.sin(angle)*r),z=snap(p.z+Math.cos(angle)*r);
     if(held(p,x,z)||!eligible(x,z))continue;
     let seg,best=Infinity;
     for(const s of roads.around(x,z))if(s.road){
      const gap=roads.distance(s,x,z)-s.road.width*.5;
      if(gap<best){best=gap;seg=s;}
     }
     const main=seg?seg.yaw-Math.PI/2:p.yaw;
     for(let yaw of [main,angle+Math.PI,p.yaw+Math.PI/2]){
      if(Math.cos(yaw-angle)>0)yaw+=Math.PI;
      yaw=Math.round(yaw*10000)/10000;
      const link=trial(p,x,z,yaw,n);if(!link)continue;
      const a=Math.cos(yaw),b=Math.sin(yaw),half=n*.445+.3;
      lanes.line(x-half*a,z+half*b,x+half*a,z-half*b,1.5);
      if(link===true)lanes.line(p.x,p.z,x+b*1.58,z+a*1.58,.66);
      else lanes.path([[p.x,p.z],link,[x+b*1.58,z+a*1.58]],.66);
      const zone=/大学|校区|中学/.test(p.name)?'school':/广场|图书馆|南站/.test(p.name)?'business':
       /医院|附院/.test(p.name)?'hospital':p.kind==='park'?'park':__mzCity.at(x,z)?.zone??'mixed';
      found=[x,z,yaw,n,p.key,p.kind,zone];chosen.push(found);break;
     }
     if(found)break;
    }
   }
  }
  if(!found)skips.push([p.kind,p.key,__mzCity.protectedAt(p.x,p.z)]);
  const a=surveys[p.kind]??={tested:0,added:0};a.tested++;if(found)a.added++;
 }
 return {chosen,skips,surveys};
};
