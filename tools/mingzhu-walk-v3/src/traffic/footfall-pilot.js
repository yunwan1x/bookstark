import {localStreetBeats} from './city-footfall.js';
// Simulated footfall (never a measured pedestrian count). These are short
// pavement-only beats along the already walk-tested D1–Oufeng–Zhengda route.
// The crossing controller alone owns the zebra stripes and their signal clock.
const width=.58;
const mod=(n,d)=>(n%d+d)%d;
const point=(p,u,v)=>[p.x+p.dx*u+p.dz*v,p.z+p.dz*u-p.dx*v];
const cell=n=>Math.floor(n/72);
const cellKey=(x,z)=>x*65536+z;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const portion=(a,b,k)=>[a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1])];

// Take the actual entrance/apron coordinates from the established city, not
// projected motor-lane centres. Keep arrivals and door triggers clear.
function corridors(p){
 const specs=[];
 const add=(id,a,b,count,group='步行街')=>{if(a&&b)specs.push({id,a,b,count,group});};
 add('d1-transfer',[306.1,245.6],[286,245.3],5,'地铁口');
 add('fanhua-west',[280,245.05],[241.5,243.1],7,'繁华大道');
 add('east-walk-south',[221.85,221.3],[222.45,180],6);
 add('east-walk-north',[222.7,173],[223.1,143],4);
 add('east-stores',[234.35,106.8],[239.34,73.8],5);
 add('tower-approach',[241.95,62.2],[244.29,35.5],4);
 add('north-shops',[234.5,9.2],[235,-12.4],4);
 // The public commercial street bends southwest after 北海路. Use the local
 // road survey's individual edges and only their outer frontages (not the
 // painted carriageway); the last gate apron is registered separately.
 const frontage=(id,a,b,side)=>{
   const span=distance(a,b),offset=side*8.1,dz=(b[1]-a[1])/span,dx=(b[0]-a[0])/span;
   const at=k=>[a[0]+k*dx+dz*offset,a[1]+k*dz-dx*offset];
   for(let from=4.1,i=0;from<span-6;from+=34,i++)
     add(id+'-'+i,at(from),at(Math.min(from+28,span-4.1)),4,'欧风街');
 };
 frontage('oufeng-north',[266.1,-21.9],[296.8,-97.7],-1);
 frontage('oufeng-retail-east',[296.8,-97.7],[262.4,-96.7],1);
 frontage('oufeng-retail',[262.4,-96.7],[223.2,-101.3],1);
 frontage('oufeng-west-bend',[223.2,-101.3],[187.5,-123.2],1);
 frontage('oufeng-west',[187.5,-123.2],[50.4,-236.0],1);
 frontage('oufeng-forecourt',[50.4,-236.0],[8.9,-268.6],1);
 // A pair of lightly staggered exit approaches, parallel to their frontages
 // and outside their thresholds; do not invent passengers inside a closed door.
 for(const key of ['metro','metroA','metroB','metroC']){
   const q=p[key];if(!q)continue;
   const s=Math.sin(q[2]),c=Math.cos(q[2]),at=(u,v)=>[q[0]+c*u+s*v,q[1]-s*u+c*v];
   add(key+'-side',at(3.0,-2.5),at(24.6,-2.5),5,'地铁口');
   if(key==='metroA'||key==='metroB')add(key+'-other',at(-4.5,-2.5),at(-20.6,-2.5),3,'地铁口');
 }
 const junction=p.lotusWalkCrossing;
 if(junction){
   // Along the pavement leading *away* from the wait pad. A blocked side
   // will simply have no loop; nothing crosses on a pedestrian red.
   const s=Math.sin(junction[2]),c=Math.cos(junction[2]);
   const at=(u,v)=>[junction[0]+c*u+s*v,junction[1]-s*u+c*v];
   for(const sign of [-1,1])add('fanhua-junction-'+sign,at(sign*4,-1.55),at(sign*29,-1.55),5,'繁华大道');
 }
 for(const [key,label] of [['oufengShopWalk','欧风街'],['mallShopWalk','正大广场'],['mallSouthShops','正大广场']]){
   const q=p[key];if(!q)continue;
   const s=Math.sin(q[2]),c=Math.cos(q[2]),at=u=>[q[0]+c*u-s*1.6,q[1]-s*u-c*1.6];
   add(key,at(-14),at(14),5,label);
 }
 const a=p.zhengdaSouthPaving,b=p.zhengdaGateOneApron;
 if(a&&b){
   add('mall-apron-west',portion(a,b,.07),portion(a,b,.46),6,'正大广场');
   add('mall-apron-gate',portion(a,b,.52),portion(a,b,.93),6,'正大广场');
 }
 return specs;
}

export function footfallRoutes(places,open,ground){
 const routes=[];
 const entrances=['metro','metroA','metroB','metroC','zhengdaGateOneApron'].map(k=>places[k]).filter(Boolean);
 function available(x,z){
   if(!open(x,z))return false;
   for(const q of entrances)if((x-q[0])**2+(z-q[1])**2<1.65**2)return false;
   for(const r of routes){
     const a=Math.max(0,Math.min(r.length,(x-r.x)*r.dx+(z-r.z)*r.dz));
     const X=x-r.x-a*r.dx,Z=z-r.z-a*r.dz;
     if(X*X+Z*Z<(2*width+.40)**2)return false;
   }
   return true;
 }
 for(const v of corridors(places)){
   const total=distance(v.a,v.b);if(!(total>6))continue;
   const p={x:v.a[0],z:v.a[1],dx:(v.b[0]-v.a[0])/total,dz:(v.b[1]-v.a[1])/total};
   const steps=Math.ceil(total/.56),stride=total/steps;
   let from=0,bestLo=0,bestHi=-1,since,previous;
   for(let j=0;j<=steps;j++){
     const along=j*stride,[x,z]=point(p,along,0),h=ground(x,z);
     // The centre and both outside shoulders must be clear of existing motor
     // lanes/water/solids on this actual build; never bridge incompatible spans.
     const ok=Number.isFinite(h)&&(previous===undefined||Math.abs(h-previous)<=.23*stride+.015)&&
       [-width,0,width].every(v=>available(...point(p,along,v)));
     previous=h;
     if(!ok){since=undefined;continue;}
     if(since===undefined)since=j;
     if(j-since>bestHi-bestLo){bestLo=since;bestHi=j;}
   }
   from=(bestLo*stride)+width+.18;
   const length=bestHi*stride-width-.18-from;
   if(length<5.1)continue;
   const [x,z]=point(p,from,0),[X,Z]=point(p,from+length,0);
   const perimeter=2*length+2*Math.PI*width;
   routes.push({...p,x,z,X,Z,length,perimeter,id:v.id,group:v.group,
     yaw:Math.atan2(p.dx,p.dz),count:Math.min(v.count,Math.max(2,Math.floor(perimeter/5.2))),
     speed:v.group==='正大广场'?.91:v.group==='地铁口'?1.24:1.07});
 }
 return routes;
}

// Rounded, two-sided loop: no vanishing at the station, no two pedestrians
// colliding head-on during the return. World time survives walking away.
export function footfallPose(r,index,t){
 const width=r.radius??.58,bend=Math.PI*width,L=r.length;
 const fraction=index/r.count+(index%2?.22/r.count:0);
 const distance=mod(t*r.speed+r.perimeter*fraction+(r.x*.083+r.z*.061),r.perimeter);
 let u,v,yaw;
 if(distance<L){u=distance;v=width;yaw=r.yaw;}
 else if(distance<L+bend){
   const a=(distance-L)/width;u=L+Math.sin(a)*width;v=Math.cos(a)*width;yaw=r.yaw-a;
 }else if(distance<2*L+bend){u=2*L+bend-distance;v=-width;yaw=r.yaw-Math.PI;}
 else{
   const a=(distance-2*L-bend)/width;u=-Math.sin(a)*width;v=-Math.cos(a)*width;yaw=r.yaw+Math.PI-a;
 }
 const [x,z]=point(r,u,v);return {x,z,yaw};
}

export function pilotFootfall(ctx,parent,places,open,ground,cityConfig){
 const routes=footfallRoutes(places,open,ground);
 const city=cityConfig?.walkSurface?localStreetBeats({...cityConfig,places},open,ground,routes):null;
 const grid=new Map(),assigned=new Map(),pool=[],root=new ctx.T.Group();
 root.name='明珠街区 · 人行道客流（模拟）';parent.add(root);
 for(const r of routes)for(let i=cell(Math.min(r.x,r.X)-81);i<=cell(Math.max(r.x,r.X)+81);i++)
   for(let j=cell(Math.min(r.z,r.Z)-81);j<=cell(Math.max(r.z,r.Z)+81);j++){
     const key=cellKey(i,j),bin=grid.get(key)??[];bin.push(r);grid.set(key,bin);
   }
 const stats={routes:routes.length,visible:0,available:0,cap:0,byArea:{},city:city?.stats,cityVisible:0};
 function update(x,z,t,hidden,smooth){
   const rows=hidden?null:grid.get(cellKey(cell(x),cell(z)));
   const cap=smooth?10:16,near=smooth?55:70;
   if(!rows&&!assigned.size&&(hidden||!city)){root.visible=false;stats.visible=stats.available=stats.cityVisible=0;stats.byArea={};stats.cap=cap;return;}
   const choices=[];
   function add(r){
    const minute=ctx.minute?.()??cityConfig?.minute?.()??720;
    const count=r.city&&(minute<330||minute>=1370)?Math.min(1,r.count):r.count;
    for(let i=0;i<count;i++){
     const pos=footfallPose(r,i,t),d2=(pos.x-x)**2+(pos.z-z)**2;
     const id=r.id+':'+i,active=assigned.has(id);
     if(d2>(near+(active?8:0))**2)continue;
     // Hold an already visible actor near a budget boundary, with no swapping
     // based on gaze direction. Even skipped actors keep their route phase.
     choices.push({id,r,pos,score:d2*(active?.64:1)});
    }
   }
   if(!hidden&&ctx.streetActor&&ctx.camera){
    if(rows)for(const r of rows)add(r);
    // Previously verified D1 and Zhengda sequences keep their precise choice
    // of actors. The whole map shares that SAME pool, never a second budget.
    if(city&&choices.length<cap)for(const r of city.update(x,z))add(r);
   }
   choices.sort((a,b)=>Number(!!a.r.city)-Number(!!b.r.city)||a.score-b.score||a.id.localeCompare(b.id));
   stats.cap=cap;stats.available=choices.length;
   const selected=choices.slice(0,cap),keys=new Set(selected.map(e=>e.id));
   for(const [id,a] of assigned)if(!keys.has(id)){
     a.visible=false;assigned.delete(id);pool.push(a);
   }
   root.visible=!!selected.length;stats.visible=selected.length;stats.byArea={};stats.cityVisible=0;
   for(const {id,r,pos} of selected){
     let a=assigned.get(id);
     if(!a){
       a=pool.pop();
       if(!a){a=ctx.streetActor((assigned.size+1)*719);root.add(a);}
       assigned.set(id,a);
     }
     if(r.city)stats.cityVisible++;
     a.name=r.group+' · 步行客流';a.visible=true;
     a.userData.footfallId=id;
     a.position.set(pos.x,ground(pos.x,pos.z)+.14,pos.z);
     a.userData.face(ctx.camera,pos.yaw,t,true);
     stats.byArea[r.group]=(stats.byArea[r.group]??0)+1;
   }
 }
 return {routes,stats,root,update,get walkIndex(){return city?.index;}};
}
