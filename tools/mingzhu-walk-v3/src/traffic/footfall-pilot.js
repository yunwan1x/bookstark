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

// Classification is local to one walk-only viewpoint family. All candidates
// and legacy occupants are classified at their route positions, not by the
// reused object's transform (which can still belong to last frame's role).
function campusView(camera,ground,x,z){
 if(camera?.isPerspectiveCamera!==true||camera.isArrayCamera||camera.reversedDepth)return null;
 camera.updateMatrixWorld();
 const m=camera.matrixWorldInverse?.elements,p=camera.projectionMatrix?.elements,w=camera.matrixWorld?.elements;
 if(!m||!p||!w||p[3]!==0||p[7]!==0||p[11]!==-1||p[15]!==0||!Number.isFinite(w[12])||!Number.isFinite(w[14]))return null;
 const height=pos=>ground(pos.x,pos.z)+.14+.85;
 const depth=(pos,y)=>-(m[2]*pos.x+m[6]*y+m[10]*pos.z+m[14]);
 return {
   front(pos){
     const y=height(pos),d=depth(pos,y);
     if(!(d>camera.near&&d<camera.far))return false;
     const vx=m[0]*pos.x+m[4]*y+m[8]*pos.z+m[12],vy=m[1]*pos.x+m[5]*y+m[9]*pos.z+m[13];
     return Math.abs(p[0]*vx+p[4]*vy-p[8]*d+p[12])<=d&&Math.abs(p[1]*vx+p[5]*vy-p[9]*d+p[13])<=d;
   },
   donor({r,pos},held){
     // Footfall contact/speech uses a 14m square. At >20m and beyond both
     // character-detail thresholds this original actor has no near effects.
     // Keep the complete figure behind the camera even at the release margin.
     return r.city&&r.source==='curb'&&(pos.x-x)**2+(pos.z-z)**2>20**2&&
       (pos.x-w[12])**2+(pos.z-w[14])**2>=18.5**2&&depth(pos,height(pos))<(held?-4:-6);
   }
 };
}

export function pilotFootfall(ctx,parent,places,open,ground,cityConfig){
 const routes=footfallRoutes(places,open,ground);
 const city=cityConfig?.walkSurface?localStreetBeats({...cityConfig,places},open,ground,routes):null;
 const grid=new Map(),assigned=new Map(),pool=[],root=new ctx.T.Group();
 // Slots are the old sequential staff seeds, not a second pedestrian pool.
 // Borrowed idle actors remain in the original LIFO; the old pass always wins.
 const slots=[],slotOf=new WeakMap(),campusActive=new Map();
 let previouslyLent=new Set();
 function releaseCampus(slot){
   const entry=campusActive.get(slot);if(!entry)return;
   campusActive.delete(slot);entry.actor.visible=false;entry.restore();
   if(entry.temporary){root.remove(entry.actor);entry.actor.userData.releaseBones();}
 }
 function releaseCampusAll(){for(const slot of campusActive.keys())releaseCampus(slot);}
 function pose(actor,id,r,pos,t){
   actor.name=r.group+' · 步行客流';actor.visible=true;actor.userData.footfallId=id;
   actor.position.set(pos.x,r.floorY??(ground(pos.x,pos.z)+(r.lift??.14)),pos.z);
   actor.userData.face(ctx.camera,pos.yaw,t,true);
 }
 function show(actor,id,r,pos,t){
   pose(actor,id,r,pos,t);
   stats.byArea[r.group]=(stats.byArea[r.group]??0)+1;
 }
 // At most one original site can own this optional local supplement.
 // Ground strips and world phases are stable; they do not own legacy slots.
 const localSites=city?['garden','school','greenway','publishing','yinhe'].filter(key=>cityConfig[key]&&
   (key==='school'?ctx.schoolActor:ctx.streetActor)):[];
 const localActors=new Map();
 let localRoot,activeSite;
 function releaseLocalActor(id,entry){
   localActors.delete(id);localRoot.remove(entry.actor);
   entry.actor.visible=false;entry.restore();entry.actor.userData.releaseBones();
 }
 function clearLocalGarden(){
   if(localRoot){
     for(const [id,entry] of localActors)releaseLocalActor(id,entry);
     parent.remove(localRoot);localRoot=undefined;
   }
   activeSite=undefined;
   stats.gardenVisible=stats.gardenCap=stats.schoolVisible=stats.schoolCap=
     stats.greenwayVisible=stats.greenwayCap=stats.publishingVisible=stats.publishingCap=stats.yinheVisible=stats.yinheCap=0;
 }
 function insideLocalSite(key,x,z,held){
   const site=cityConfig[key],[loX,loZ,hiX,hiZ]=site.bounds,reach=held?site.exit:site.enter;
   return Math.max(0,loX-x,x-hiX)**2+Math.max(0,loZ-z,z-hiZ)**2<=reach**2&&site.level?.()!==false;
 }
 function drawLocalCrowd(x,z,t,hidden,street){
   if(!localSites.length||!ctx.camera)return;
   if(hidden){clearLocalGarden();return;}
   let key=activeSite;
   if(!key||!insideLocalSite(key,x,z,!!localRoot)){
     clearLocalGarden();
     key=undefined;
     for(const name of localSites)if(insideLocalSite(name,x,z,false)){key=name;break;}
     if(!key)return;
   }
   const site=cityConfig[key],school=key==='school';
   const minute=ctx.minute?.()??cityConfig.minute?.()??720,night=minute<330||minute>=1370;
   const n=night&&!school?1:site.perBand,nightCap=night?site.nightCap:undefined;
   const routes=city.localCrowdNear(key,street),keep=new Set();
   stats[key+'Cap']=nightCap??(night&&school?1:n*site.bands.length);
   let made=false;
   for(const r of routes)for(let i=0;i<n;i++){
     if(nightCap!=null&&keep.size>=nightCap)break;
     const profile=school?r.profiles?.[i]:null;
     if(school&&(!profile||night&&profile.age!=='adult'))continue;
     const id=r.id+':'+i;
     let entry=localActors.get(id);
     if(!entry){
       // Only one new model per frame, without warming any other site.
       if(made)continue;
       const phase=r.firstPose+i,actor=school?ctx.schoolActor(profile,phase):ctx.streetActor((r.staff[i]+1)*719,phase);
       if(!actor)continue;
       if(!localRoot){
         activeSite=key;localRoot=new ctx.T.Group();localRoot.name=site.bands[0].name+' · 场内客流（模拟）';
         parent.add(localRoot);
       }
       if(r.stayOnLane)actor.userData.localFootfall=r.stayOnLane;
       entry={actor,restore:actor.userData.beginCampus(id,phase)};
       localActors.set(id,entry);localRoot.add(actor);made=true;
     }
     keep.add(id);pose(entry.actor,id,r,footfallPose(r,i,t),t);
   }
   for(const [id,entry] of localActors)if(!keep.has(id))releaseLocalActor(id,entry);
   if(localRoot&&!localActors.size){parent.remove(localRoot);localRoot=activeSite=undefined;}
   stats[key+'Visible']=localActors.size;
 }
 function campusChoices(routes,x,z,t,near,ordinary,view){
   if(!routes.length)return [];
   const choices=[],minute=ctx.minute?.()??cityConfig?.minute?.()??720;
   for(const r of routes){
    const count=minute<330||minute>=1370?1:r.count;
    for(let i=0;i<count;i++){
     const slot=r.slot+i,active=campusActive.has(slot);
     if(!ordinary&&slots[slot]?.visible&&!active)continue;
     const pos=footfallPose(r,i,t),d2=(pos.x-x)**2+(pos.z-z)**2;
     if(d2<=(near+(active?8:0))**2)choices.push({slot,id:r.id+':'+i,r,pos,score:d2*(active?.64:1),
       inView:!!(r.priority&&view?.front(pos))});
    }
   }
   return choices.sort((a,b)=>a.score-b.score||a.slot-b.slot);
 }
 function drawCampus(selected,t){
   if(!selected.length){releaseCampusAll();return 0;}
   const keep=new Set(selected.map(e=>e.slot));
   for(const slot of campusActive.keys())if(!keep?.has(slot))releaseCampus(slot);
   for(const {slot,id,r,pos} of selected){
     let entry=campusActive.get(slot);
     if(!entry){
       const previous=slots[slot],pose=20000+slot;
       const actor=previous??ctx.streetActor((slot+1)*719,pose);
       if(!previous)root.add(actor);
       entry={actor,temporary:!previous,restore:actor.userData.beginCampus(id,pose)};
       campusActive.set(slot,entry);
     }
     show(entry.actor,id,r,pos,t);
   }
   return selected.length;
 }
 function shareSlots(choices,ordinary,view,room){
   const reserved=[],shown=new Set(),lent=new Set();
   const choose=c=>{reserved.push(c);shown.add(c.slot);};
   // Spend natural spare room first; an occupied slot cannot lend its look if
   // its original actor is protected. A new physical body never creates a loan.
   for(const c of choices)if(room>0&&!ordinary.has(c.slot)){choose(c);room--;}
   if(!choices.some(c=>c.inView&&!shown.has(c.slot)))return {reserved,shown,lent};
   const eligible=new Set();
   for(const [slot,e] of ordinary)if(view.donor(e,previouslyLent.has(e.id)))eligible.add(slot);
   for(const c of choices)if(lent.size<3&&c.inView&&!shown.has(c.slot)&&eligible.has(c.slot)){
     lent.add(c.slot);choose(c);
   }
   // A preferred existing slot can be idle in a warm pool. If necessary, take
   // one drawable seat from a different eligible legacy occupant, not its ID.
   for(const c of choices)if(lent.size<3&&c.inView&&!shown.has(c.slot)&&!ordinary.has(c.slot)&&slots[c.slot]){
     for(const donor of eligible)if(!lent.has(donor)){
       lent.add(donor);choose(c);break;
     }
   }
   return {reserved,shown,lent};
 }
 root.name='明珠街区 · 人行道客流（模拟）';parent.add(root);
 for(const r of routes)for(let i=cell(Math.min(r.x,r.X)-81);i<=cell(Math.max(r.x,r.X)+81);i++)
   for(let j=cell(Math.min(r.z,r.Z)-81);j<=cell(Math.max(r.z,r.Z)+81);j++){
     const key=cellKey(i,j),bin=grid.get(key)??[];bin.push(r);grid.set(key,bin);
   }
 const stats={routes:routes.length,visible:0,available:0,cap:0,byArea:{},city:city?.stats,cityVisible:0,campusVisible:0,campusBorrowed:0,gardenVisible:0,gardenCap:0,schoolVisible:0,schoolCap:0,greenwayVisible:0,greenwayCap:0,publishingVisible:0,publishingCap:0,yinheVisible:0,yinheCap:0};
 function update(x,z,t,hidden,smooth){
   const rows=hidden?null:grid.get(cellKey(cell(x),cell(z)));
   const cap=smooth?10:16,near=smooth?55:70;
   if(!rows&&!assigned.size&&(hidden||!city)){releaseCampusAll();clearLocalGarden();root.visible=false;
     previouslyLent.clear();stats.visible=stats.available=stats.cityVisible=stats.campusVisible=stats.campusBorrowed=0;
     stats.byArea={};stats.cap=cap;return;}
   const choices=[];let street=[];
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
    if(city&&choices.length<cap){street=city.update(x,z);for(const r of street)add(r);}
   }
   choices.sort((a,b)=>Number(!!a.r.city)-Number(!!b.r.city)||a.score-b.score||a.id.localeCompare(b.id));
   stats.cap=cap;stats.available=choices.length;
   const selected=choices.slice(0,cap),keys=new Set(selected.map(e=>e.id));
   for(const [id,a] of assigned)if(!keys.has(id)){
     if(campusActive.size)releaseCampus(slotOf.get(a));
     a.visible=false;assigned.delete(id);pool.push(a);
   }
   const view=!hidden&&city&&ctx.streetActor&&cityConfig?.campusPriorityAt?.(x,z)?campusView(ctx.camera,ground,x,z):null;
   const ordinary=view?new Map():null;
   root.visible=!!selected.length;stats.visible=selected.length;stats.byArea={};stats.cityVisible=stats.campusBorrowed=0;
   for(const e of selected){
     const {id,r,pos}=e;
     let a=assigned.get(id);
     if(!a){
       a=pool.pop();
       const slot=a?slotOf.get(a):assigned.size;
       releaseCampus(slot);
       if(!a){a=ctx.streetActor((slot+1)*719);slots[slot]=a;slotOf.set(a,slot);root.add(a);}
       assigned.set(id,a);
     }
     const slot=slotOf.get(a);
     if(ordinary){e.actor=a;ordinary.set(slot,e);}
     else{
       if(campusActive.size)releaseCampus(slot);
       if(r.city)stats.cityVisible++;
       show(a,id,r,pos,t);
     }
   }
   const room=cap-selected.length;
   const nearby=!hidden&&city&&(room>0||view)&&ctx.streetActor&&ctx.camera&&cityConfig?.campusBeats?.length?
     city.campusNear(x,z,near+8,street,room===0):[];
   const campus=campusChoices(nearby,x,z,t,near,ordinary,view);
   let draws;
   if(view){
     const {reserved,shown,lent}=shareSlots(campus,ordinary,view,room),next=new Set();
     for(const [slot,e] of ordinary){
       const {actor,id,r,pos}=e;
       if(!lent.has(slot)){
         // Restore the cached original state before this frame's normal pose.
         releaseCampus(slot);if(r.city)stats.cityVisible++;show(actor,id,r,pos,t);
       }else{
         if(!shown.has(slot))releaseCampus(slot);
         // At first loan, synchronize the original far LOD state once. Beyond
         // the guard the ordinary rig would not advance gait until returned.
         if(!previouslyLent.has(id))pose(actor,id,r,pos,t);
         if(!shown.has(slot))actor.visible=false;
         next.add(id);
       }
     }
     previouslyLent=next;stats.campusBorrowed=lent.size;draws=reserved;
   }else{previouslyLent.clear();draws=campus.slice(0,room);}
   stats.campusVisible=drawCampus(draws,t);
   stats.visible+=stats.campusVisible-stats.campusBorrowed;stats.available+=stats.campusVisible;
   root.visible=stats.visible>0;
   drawLocalCrowd(x,z,t,hidden,street);
 }
 return {routes,stats,root,update,clearLocalGarden,get walkIndex(){return city?.index;}};
}
