window.links={
 snapshot(){
  const {network,halls,byKey}=__mzStations;
  const list=[...byKey.values()],sites=__mzCycles.sites,all=sites.flatMap(s=>s.cycles),occupied=all.filter(c=>!c.away);
  const bucket=keys=>keys.reduce((a,k)=>(a[k]=(a[k]??0)+1,a),{});
  const modes=bucket(list.map(({access:a})=>a.turns.length+' bends'));
  const miss=list.filter(p=>!p.local).map(p=>[p.key,Math.round(Math.min(...sites.map(s=>Math.hypot(s.x-p.x,s.z-p.z))))]);
  const paths=list.map(p=>p.access.walk);
  const pairs={found:0,missing:0,changes:0};const controls=__mzStations.controls;
  if(controls)for(const [id,order] of network.lines)for(const [index,here] of order.entries())for(const to of network.stations.values()){
   const legs=controls.path({line:id,index},to.name);
   if(!legs){pairs.missing++;continue;}
   pairs.found++;
   let name=here.name;
   for(const leg of legs){
    const path=network.lines.get(leg.line).map(s=>s.name);
    if(name!==leg.from||path.indexOf(leg.to)!==path.indexOf(name)+leg.count*leg.direction)throw Error('invalid route');
    name=leg.to;
   }
   if(name!==to.name)throw Error('incorrect destination');
   if(legs.length>1)pairs.changes++;
  }
  const dual=list.filter(p=>p.access.lift).length;
  const summary={pairs,dual,stalls:bucket(__mzMarkets.rows.map(r=>r.form)),stations:halls.size,lines:network.lines.size,ports:list.length,modes,reach:[Math.min(...paths),Math.max(...paths)],miss,
   bays:bucket(sites.map(s=>s.kind??'original')),styles:bucket(occupied.map(c=>c.style.brand)),bikes:occupied.filter(c=>!c.style.private).length,
   private:occupied.filter(c=>c.style.private).length,vacant:all.filter(c=>c.empty).length,
   ids:new Set(occupied.map(c=>c.identity)).size,total:occupied.length,parcels:__mzCyclists.parcels.length,
   privateOffers:occupied.filter(c=>c.style.private&&__mzCycles.closest(c.x,c.z,c.level)?.style.private).length,
   tags:list.map(p=>[p.name,p.key,p.label,p.access.lift?'直':p.access.turns.length])};
  return summary;
 },
 position(key,offset=5){
  const p=__mzStations.byKey.get(key);
  __mzBusExit(p.x-p.sin*offset,p.z-p.cos*offset,p.yaw);
  __mzResetView(p.yaw,-.04);
 },
 cycle(electric,wide=false){
  const s=__mzCycles.sites.find(s=>s.anchor==='swanA');
  const c=s.cycles.find(c=>!c.away&&!c.style.private&&c.electric===electric);
  const d=wide?4.6:1.41;
  __mzBusExit((wide?s:c).x+s.sn*d,(wide?s:c).z+s.cs*d,s.yaw+Math.PI);
  __mzResetView(s.yaw+Math.PI,-.16);return c.key;
 },
 rideLift(key){
  const p=__mzStations.byKey.get(key);
  __mzBusExit(p.x-1.85*p.cos,p.z+1.85*p.sin,p.yaw);
  return __mzMetroDoor()?.viaLift;
 },
 allTrips(){
  let legs=0,lifts=0;
  const failures=[],approach=[];
  for(const p of __mzStations.byKey.values()){
   const {x,z,key,yaw}=p;
   for(const direct of (p.access.lift?[false,true]:[false])){
    __mzBusExit(x,z,yaw);w9=key;H('place').value=key;
    if(direct){
     this.rideLift(key);
     if(!__mzSafeStreetPose([o9,s9,yaw,0]))approach.push(key);
    }
    if(!!__mzMetroDoor()?.viaLift!==direct){failures.push([key,'side']);continue;}
    gxt();
    if(!E9?.active||E9.atLift!==key||!!__mzLiftRide?.passage===direct)failures.push([key,'in']);
    gxt();gxt();
    if(E9.active||!__mzLiftRide?.up||!!__mzLiftRide?.passage===direct)failures.push([key,'out']);
    gxt();
    if(__mzMetroDoor()?.key!==key)failures.push([key,'street',__mzMetroDoor()?.key]);
    if(direct)lifts++;else legs++;
   }
  }
  return {legs,lifts,failures,approach};
 },
 testTransfers(){
  const sites=__mzCycles.sites,all=sites.flatMap(s=>s.cycles);
  const from=all.find(c=>!c.style.private&&!c.away&&all.find(t=>t.empty&&t.type===c.type));
  const to=all.find(t=>t.empty&&t.type===from.type);
  const key=from.identity;
  const linked=from.returnAt(to)&&from.identity===null&&to.identity===key&&to.returnAt(from)&&from.identity===key;
  const moved=[12,446,725,1000,1340].map(n=>__mzCycles.rebalance(n,0,0));
  const keys=all.filter(c=>!c.empty).map(c=>c.identity);
  return {linked,moved,unique:new Set(keys).size,count:keys.length};
 },
 get(){return {...transport.get(),station:E9?.station,ride:__mzBike.riding,using:__mzBike.current?.source?.key,passage:!!__mzLiftRide?.passage};}
};
