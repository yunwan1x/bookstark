window.riderProbe={
 async catalog(){
  const {cycleStyles,cycleModel}=await import('./shared-cycles.js');
  const styles=cycleStyles.filter(s=>s.civil),errors=[],parts=new Map();
  let count=0,largest=0;
  for(const s of styles)for(const [coarse,moving] of [[false,true],[false,false],[true,false]]){
   const built=cycleModel(__mzTHREE,s.electric,s.paint,coarse,moving,s);
   const key=s.shape+'-'+coarse+'-'+moving,geo=moving?built.frame.geometry:built;
   largest=Math.max(largest,geo.attributes.position.count);
   if(!Number.isFinite(geo.boundingSphere.radius))errors.push([s.id,'radius']);
   if(moving){
    const {front,rear,crank}=built;
    if(front.center[2]!==s.base||rear.center[2]!==-s.base||front.center[1]!==s.radius||!!crank===s.electric)errors.push([s.id,'wheel']);
   }
   if(!parts.has(key))parts.set(key,geo);
   const base=parts.get(key),i=base.userData.panels?.[0];
   if(i==null||base.attributes.position!==geo.attributes.position||geo.index!==base.index)errors.push([s.id,'shape']);
   const c=new __mzTHREE.Color(s.paint),color=geo.attributes.color;
   if(Math.max(Math.abs(color.getX(i)-c.r),Math.abs(color.getY(i)-c.g),Math.abs(color.getZ(i)-c.b))>.00001)errors.push([s.id,'coat']);
   count++;
  }
  return {models:styles.length,parts:parts.size,count,largest,errors:errors.slice(0,6)};
 },
 census(){
  const active=__mzCyclists.actors.filter(row=>!row.lap);
  const civilian=active.filter(r=>r.actor.riderStyle?.civil);
  const issues=[],work=new Set(),shapes={},looks=new Set(),labels=new Set(),rides=new Set();
  for(const row of active){
   const {actor,type,style,outfit}=row,s=actor.riderStyle,p=actor.sample(16.2);
   if(actor.cycleType!==type||!Number.isFinite(p.x+p.z+p.speed+p.heading)||rides.has(actor.routeId))issues.push(actor.routeId);
   rides.add(actor.routeId);
   if(type<4&&(s?.id!==style||s?.electric!==(type>=2)||p.order||p.loaded))issues.push(actor.routeId+' job');
   if(type===4||type===5){
    if(!p.order||s)issues.push(actor.routeId+' delivery');
    work.add(row.street);
   }
   if(s?.civil){
    shapes[s.frame]=(shapes[s.frame]||0)+1;looks.add(style);labels.add(s.brand);
   }
  }
  const parked=__mzCycles.sites.flatMap(site=>site.cycles).filter(c=>c.style.civil);
  const paired=__mzCyclists.couriers.filter(c=>c.pinned);
  for(const row of paired){
   const flags=new Set();
   for(let t=0;t<row.period+10.4;t+=.42){
    const p=row.actor.sample(t);if(!p.speed)flags.add(p.order+'/'+p.loaded);
   }
   if(flags.size!==4)issues.push('pinned '+row.street);
  }
  const count=rows=>[rows.filter(c=>c.actor.riderStyle.electric).length,rows.filter(c=>!c.actor.riderStyle.electric).length];
  return {minute:Math.round(day.minute),fixed:active.length,personal:count(civilian),shared:active.filter(r=>r.type<4&&!r.actor.riderStyle?.civil).length,
    couriers:work.size,pinned:paired.length,parcels:__mzCyclists.parcels.length,shapes,looks:looks.size,brands:labels.size,
    outfits:new Set(civilian.map(r=>r.outfit)).size,parked:parked.length,parkedLooks:new Set(parked.map(c=>c.type)).size,
    trims:new Set(civilian.map(r=>r.actor.riderStyle.shape)).size,parkedTrims:new Set(parked.map(c=>c.style.shape)).size,issues:issues.slice(0,5)};
 },
 time(slot){
  day.select(1);day.offset+=slot;window.qa.tick(3);return this.census();
 },
 approach(frame,preview){
  const inFrame=a=>a.riderStyle?.civil&&a.riderStyle.frame===frame;
  for(const {actor} of __mzCyclists.actors.filter(r=>!r.lap&&inFrame(r.actor))){
   const p=actor.position??actor.sample(vxt/1000);
   __mzBusExit(p.x+2,p.z,p.heading);window.qa.tick(3);
   const q=actor.position;
   if(!q||q.speed<.19||!inFrame(actor)||Math.abs(q.y-K(q.x,q.z))>.6)continue;
   for(const side of [1,-1]){
    const off=side*(preview?2.65:1.54),along=preview?1.44:0;
    const x=q.x+off*Math.cos(q.heading)+along*Math.sin(q.heading),z=q.z-off*Math.sin(q.heading)+along*Math.cos(q.heading);
    if(!__mzSafeStreetPose([x,z,q.heading,0]))continue;
    __mzBusExit(x,z,q.heading);window.qa.tick(2);
    const a=actor.position;if(!a)continue;
    if(preview){
     g9=true;__mzFirstPerson=true;Q=-.16;__mzResetView(Math.atan2(a.x-x,a.z-z),Q);
     H('arrival-hint').hidden=true;H('game-toast').hidden=true;
    }
    const offer=__mzRideOptions(7)[0];
    if(!preview&&offer?.actor!==actor)continue;
    const slot=__mzCyclists.pool.flat().find(m=>m.root.visible&&m.actor===actor);
    if(!slot||slot.spec!==actor.riderStyle||slot.orderKit||slot.electric===!!slot.parts.crank)throw Error('slot mismatched '+frame);
    for(const mesh of Object.values(slot.parts)){
     if(!Number.isFinite(mesh.geometry.boundingSphere.radius+mesh.rotation.x))throw Error('invalid moving mesh');
    }
    return {frame,name:actor.riderStyle.title,tag:offer?.name,key:offer?.key,electric:slot.electric,fit:slot.spec.fit};
   }
  }
 },
 state(){
  const m=__mzCyclists.pool.flat().find(r=>r.root.visible&&r.actor===__mzHitch?.actor);
  return {...window.seatProbe.status(),title:m?.spec?.title,roll:m?.parts.front.rotation.x};
 },
 outer(){
  const sites=__mzCycles.sites.filter(s=>s.kind==='street'&&Math.hypot(s.x,s.z)>6000);
  let tested=0,withRoad=0,withRide=0,moving=0,off=0,maxSlots=0,examples=[];
  const brands=new Set(),frames=new Set();
  for(let i=0;i<sites.length&&tested<24;i++){
   const s=sites[i*37%sites.length];
   __mzBusExit(s.x,s.z,s.yaw);window.qa.tick(17);
   tested++;const list=[...__mzCyclists.local.values()];
   if(__mzSections.cycleRoutes().length)withRoad++;
   const visible=list.filter(({actor:a})=>a.position&&Math.hypot(a.position.x-o9,a.position.z-s9)<82);
   if(visible.length)withRide++;
   maxSlots=Math.max(maxSlots,list.length);
   for(const {actor:a,kind} of visible){
    if(a.position.speed>.15)moving++;
    if(a.riderStyle?.civil){brands.add(a.riderStyle.brand);frames.add(a.riderStyle.frame);}
    if(examples.length<4)examples.push([Math.round(s.x),Math.round(s.z),a.riderStyle?.title??a.riderStyle.brand]);
    for(let t=0;t<95;t+=.35){
     const p=a.sample(t);
     if(kind==='cycle'?__mzSections.surface(p.x,p.z)!=='cycle':__mzTerrain(p.x,p.z)!==surfaces[kind]){off++;break;}
    }
   }
  }
  return {tested,withRoad,withRide,moving,off,maxSlots,brands:brands.size,frames:frames.size,examples};
 }
};
