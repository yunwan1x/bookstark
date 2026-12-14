window.cycleCoverage={
 async buildings(){
  const b=__mzBuildings;
  const {buildingCapacity}=await import('./building-plan.js');
  const inner=await fetch(new URL('./assets/blocks.json',import.meta.url)).then(r=>r.json());
  const outer=__mzFill.stream,rows=inner.concat(outer?.doors??[]);
  const kinds=[0,0,0,0,0,0,0];let rooms=0;
  for(const row of rows){
   const kind=row[4],size=row[6],levels=row[5];
   kinds[kind]++;rooms+=buildingCapacity({kind,size,levels}).total;
  }
  const sample=rows.find(row=>row[14]?.length)[14][0];
  return {blocks:b.count,core:inner.length,outer:outer.doors.length,shells:outer.houses.length-outer.doors.length,rooms,kinds,
   bays:b.bayCount,nearShops:b.shopCount(sample[0],sample[1]),special:b.venues.length,types:new Set(b.venues.map(v=>v.spec)).size};
 },
 parking(){
  const sites=__mzCycles.sites,old=sites.filter(s=>!s.anchor),stats={sites:sites.length,legacy:old.length,
   personal:0,legacyPersonal:0,legacyShared:0,children:0,rent:0,privateOffers:0,empty:0,failures:[]};
  for(const s of sites){
   if(!s.cycles.some(c=>c.style.civil)||s.pitch<.74||s.cycles.length*s.pitch>s.span+.0001)stats.failures.push(s.id);
   for(const c of s.cycles){
    if(!c.style.private){
     if(!s.anchor)stats.legacyShared++;
     if(c.away)stats.empty++;else stats.rent++;
     continue;
    }
    if(c.style.child)stats.children++;
    else {stats.personal++;if(!s.anchor)stats.legacyPersonal++;}
    __mzBike.nearby(c.x,c.z,c.level,o=>{if(o.source===c)stats.privateOffers++;});
   }
  }
  return stats;
 },
 communities(){
  const stats={loop:0,access:0,visible:0,electric:0,bike:0,missing:[],off:[],blocked:[],stalled:[]};
  for(const site of __mzNeighborhoods.sites){
   const row=__mzCyclists.communities.get(site.index),actor=row?.actor;
   if(!actor?.riderStyle?.civil){stats.missing.push(site.name);continue;}
   stats[row.circuit?'loop':'access']++;stats[actor.riderStyle.electric?'electric':'bike']++;
   const start=actor.sample(vxt/1000);
   __mzBusExit(start.x+2,start.z,start.heading);window.qa.tick(3);
   for(let t=0;t<row.period;t+=.21){
    const p=actor.sample(t);
    if(!Number.isFinite(p.x+p.z+p.speed+p.heading)||p.speed<.2){stats.stalled.push(site.name);break;}
    if(![surfaces.road,surfaces.yard].includes(__mzTerrain(p.x,p.z))){stats.off.push([site.name,p.x,p.z]);break;}
    if(!__mzDoorClear(p.x,p.z,0)||__mzGardens.blocks({...p,...cycleBody},0)||__mzAtlas.waterAt(p.x,p.z)){
     stats.blocked.push([site.name,p.x,p.z]);break;
    }
   }
   if(actor.position&&__mzCyclists.pool.flat().some(m=>m.root.visible&&m.actor===actor))stats.visible++;
  }
  return stats;
 },
 // One street nearest the centre of each 5 km grid square. Do not
 // preselect for vehicle presence, scan results or proximity to a bay.
 grid(){
  const cells=new Map(),west=-14002.63,north=-18837.09;
  for(const r of __mzStreetGrid.ways){
   if(!['service','residential','living_street','tertiary','secondary','primary'].includes(r.type))continue;
   if(r.tags.bicycle==='no'||r.tags.access==='private'||r.tags.bridge==='yes'||r.tags.tunnel==='yes')continue;
   for(const s of r.segments){
    if(s.len<42)continue;
    const x=s.x+s.dx*s.len/2,z=s.z+s.dz*s.len/2,i=Math.floor((x-west)/5000),j=Math.floor((z-north)/5000);
    if(i<0||i>5||j<0||j>5||__mzCity.protectedAt(x,z)||__mzAtlas.waterAt(x,z))continue;
    const k=j*6+i,d=Math.hypot((i+.5)*5000+west-x,(j+.5)*5000+north-z);
    if(!cells.has(k)||cells.get(k).d>d)cells.set(k,{x,z,d,yaw:s.yaw});
   }
  }
  return [...cells.values()];
 },
 local(area,minute){
  // One stage lasts 150 game seconds, with unequal wall-clock spans.
  const marks=[360,630,1050,1350,1800],stage=marks.findIndex(n=>n>minute)-1;
  day.select(stage);day.offset+=150*(minute-marks[stage])/(marks[stage+1]-marks[stage]);window.qa.tick(3);
  const yards=area==='yard';
  const sites=area==='grid'?this.grid():yards?__mzCampusRoads.streets.filter(r=>r[2]==='小区支路'&&Math.hypot(r[5][0][0]-r[5][1][0],r[5][0][1]-r[5][1][1])>=28)
   .map(r=>({x:(r[5][0][0]+r[5][1][0])/2,z:(r[5][0][1]+r[5][1][1])/2,yaw:0}))
   :__mzCycles.sites.filter(s=>s.kind==='street'&&Math.hypot(s.x,s.z)>6000);
  const stats={minute:Math.round(day.minute),samples:0,withRide:0,withYard:0,visible:0,ready:0,slots:0,max:0,
   cycle:0,road:0,yard:0,private:0,extra:0,off:[],green:[],miss:[],moving:0,duplicate:0};
  for(let i=0;i<sites.length&&stats.samples<(area==='grid'?36:24);i++){
   const s=sites[area==='grid'?i:i*37%sites.length];stats.samples++;
   __mzBusExit(s.x,s.z,s.yaw);window.qa.tick(22);
   const riders=[...__mzCyclists.local.values()];
   if(__mzSections.ready)stats.ready++;
   const visible=riders.filter(({actor})=>actor.position&&Math.hypot(actor.position.x-o9,actor.position.z-s9)<83);
   stats.max=Math.max(stats.max,riders.length);
   stats.slots+=riders.length;stats.visible+=visible.length;
   if(visible.length)stats.withRide++;
   else stats.miss.push([Math.round(s.x),Math.round(s.z),riders.length,__mzSections.cycleRoutes().length,__mzCity.protectedAt(s.x,s.z)]);
   if(visible.some(r=>r.kind==='yard'))stats.withYard++;
   stats.duplicate+=riders.length-new Set(riders.map(r=>r.actor.routeId)).size;
   for(const {kind,actor:a,slot} of riders){
    stats[kind]++;if(slot)stats.extra++;
    if(a.riderStyle?.civil)stats.private++;
    if(a.position?.speed>.15)stats.moving++;
    if(minute!==630||slot)continue;
    for(let t=0;t<90;t+=.35){
     const p=a.sample(t);
     if(kind==='cycle'?__mzSections.surface(p.x,p.z)!=='cycle':__mzTerrain(p.x,p.z)!==surfaces[kind]){
      stats.off.push([kind,p.x,p.z]);break;
     }
     if(__mzGardens.blocks({...p,...cycleBody},0)||__mzAtlas.waterAt(p.x,p.z)||__mzCity.protectedAt(p.x,p.z)){
      stats.green.push([kind,p.x,p.z,p.curvature]);break;
     }
    }
   }
  }
  return stats;
 }
};
