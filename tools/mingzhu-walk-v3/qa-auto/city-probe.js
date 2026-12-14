window.cityCheck={
 state(){return {tiles:__mzCity.cells.size,profiles:[...__mzCity.cells.values()].filter(c=>c.context).length,passable:__mzNavigation.segments.filter(s=>s.passable).length,...__mzCity.totals,zones:Object.fromEntries(__mzCity.zoneTotals),
  hubs:__mzCity.hubs,detail:__mzDetails.stats,pool:__mzDetails.poolSize,buses:__mzBus.lines.length,fleet:__mzTraffic.cars.length,levels:__mzTraffic.levels,
  parking:__mzFill.districts.bays.length,garage:__mzGarage?.pose(),car:__mzDimensions(),pos:[o9,s9]}},
 scan(){
  const counts={},areas={},examples={},total=new Set();let actors=0,overlap=0,guarded=0;
  const now=performance.now();
  for(const p of __mzDetails.plan.district()){
   counts[p.kind]=(counts[p.kind]??0)+1;
   const cell=__mzCity.at(p.x,p.z);
   if(cell)total.add(cell.id);
   if(__mzCity.protectedAt(p.x,p.z))guarded++;
   if(!p.width)continue;
   areas[p.zone]=(areas[p.zone]??0)+1;
   if(p.behavior){actors++;examples[p.kind]??=p;}
   if(__mzGardens.plan.shifted(p.x,p.z,{dx:Math.sin(p.yaw),dz:Math.cos(p.yaw)},p.width,p.length))overlap++;
  }
  return {counts,areas,actors,overlap,guarded,examples,tiles:total.size,ms:performance.now()-now};
 },
 view(p){
   o9=p.x+Math.sin(p.yaw)*6;s9=p.z+Math.cos(p.yaw)*6;a9=u9=0;d9=false;
   __mzResetView(p.yaw+Math.PI,-.05);
   window.qa.tick(25);
   const eye=K(o9,s9)+1.6;
   _7.position.set(o9,eye,s9);_7.lookAt(p.x,eye-.46,p.z);v7.render(U,_7);
   return this.state().detail;
 }
};
window.cityCheck.progress=()=>({
 stage:__mzLeg?.stage,active:__mzAuto.active,x:o9,z:s9,heading:c9,mode:__mzDriveMode(),location:S9?.location,
 car:[F9.position.x,F9.position.z],garage:__mzGarage?.pose(),mall:v9?.active,
 status:H('travel-progress').textContent,notice:H('game-toast').textContent,ride:H('ride').textContent
});
window.cityCheck.follow=(n=2000)=>{
 const history=[];
 for(let i=0;i<n&&(__mzLeg||__mzAuto.active);i++){
  window.qa.tick(1);
  if(i%60===0){
   const p=cityCheck.progress();
   history.push([p.stage,p.status,+p.x.toFixed(1),+p.z.toFixed(1),p.garage?.z]);
  }
 }
 return {end:cityCheck.progress(),history:history.slice(-8)};
};
window.cityCheck.inspect=function(){
 const status=this.progress(),count={};
 for(let i=-15;i<=15;i++){
  let line='';
  for(let j=-15;j<=15;j++){
   const x=o9+j*.75,z=s9+i*.75,h=c9,y=K(x,z),body={x,z,y,heading:h,...Cy};
   const ok=__mzCanMove(x,z,h,null)!==null;
   const ch=ok?'.':__mzDetails.blocks(body,0,null)?'d':__mzGardens.blocks(body,0,null)?'g':
    __mzTraffic.blocks(x,z,y,h,d9,V9.radius,null)?'t':z9.blocksVehicle(body,null)?'v':
    __mzBus.blocks(x,z,1.2,y)?'B':__mzSiteBlocked(x,z,0,d9)?'x':__mzLandmarks.blocks(x,z,h,d9)?'l':B9.intersectionWithShape({x,y:1,z},{x:0,y:0,z:0,w:1},V9)?'#':'?';
   line+=i===0&&j===0?'@':ch;count[ch]=(count[ch]??0)+1;
  }
  status.map=(status.map??'')+line+String.fromCharCode(10);
 }
 const route=__mzAuto.course;
 if(route)status.next=route.points.slice(route.at,route.at+6).map(q=>[q.x,q.z,q.way]);
 return status;
}
window.__testParking=()=>{
 const item={key:'greenParty',text:'绿光派对',coords:e9.mallGateOne};
 __mzLeg={item,stage:'approach',transfer:__mzTripChoice(item,{mode:'car'})};
 return true;
};
window.cityCheck.cab=()=>{
 const t=__mzTaxi.trip;
 return {stage:t?.stage,paused:t?.paused,pose:t?.pose,stalled:t?.stalled,avoiding:t?.avoid?.length,delay:t?.waitSince,run:t?.run,goal:t?.goal,from:t?.from.walk,to:t?.to.walk,item:t?.item?.key,notice:H('game-toast').textContent,
 x:o9,z:s9,auto:__mzAuto.active,prompt:H('ride').textContent};
};
window.cityCheck.lights=()=>({high:__mzRadio.high,rear:__mzCabin?.rear});
window.cityCheck.sky=s=>__mzGame.setDaySky(s);
window.cityCheck.detailUse=(p)=>{
 if(p){
  day.select(1);__mzGame.setDaySky('sunny');
  o9=p.x+Math.sin(p.yaw)*1.42;s9=p.z+Math.cos(p.yaw)*1.42;
  a9=u9=0;d9=false;__mzResetView(p.yaw+Math.PI,-.04);
  window.qa.tick(30);
 }
 return {cash:__mzDispatch.state.cash,text:H('ride').textContent,sitting:!!__mzBench,toast:H('game-toast').textContent};
};
window.cityCheck.revisit=function(){
 const sites={},report={};
 const {plan,stats}=__mzDetails;
 for(const p of plan.district()){
  if(p.width&&p.behavior&&!sites[p.zone]&&__mzCity.at(p.x,p.z)){
   sites[p.zone]=p;
   if(Object.keys(sites).length===10)break;
  }
 }
 for(const [zone,p] of Object.entries(sites)){
  function load(t=23){
   for(let i=0;i<110;i++){
    __mzDetails.update(p.x,p.z,t,0,false,true);
    if(!stats.pending)break;
   }
   const q=__mzDetails.people.find(q=>q.x===p.x&&q.z===p.z&&q.seed===p.seed);
   return {seed:q?.seed,kind:q?.kind,meshCount:stats.props,tiles:stats.tiles,pending:stats.pending};
  }
  const before=load();
  const body={x:p.x,z:p.z,heading:p.yaw,halfLength:.26,halfWidth:.26};
  const blocked=!!__mzDetails.blocks(body,0,null);
  __mzDetails.update(p.x,p.z,24,0,true,true);
  const hidden=!!__mzDetails.blocks(body,0,null);
  load(26);
  const resumed=!!__mzDetails.blocks(body,0,null);
  __mzDetails.update(614,-72,27,0,false,true);
  const after=load(30);
  report[zone]={before,blocked,hidden,resumed,after};
 }
 return report;
};

window.cityCheck.trafficJam=function(){
 const compact=p=>p&&[+(p.x).toFixed(1),+(p.z).toFixed(1),+(p.heading??0).toFixed(2),+(p.speed??0).toFixed(1),p.halfLength,p.halfWidth];
 const bodies=[...__mzTraffic.cars.filter(c=>c.active&&!c.taken).map(c=>({type:'new',p:c.pose})),...z9.wasNear.map(a=>({type:a.key||'old',p:a.position})),...__mzRoadside.bodies.map(p=>({type:'site',p}))];
 const near=p=>p&&Math.hypot(p.x-o9,p.z-s9)<230;
 const group=z9.wasNear.filter(a=>near(a.position)).map(a=>{
  const p=a.position,q={...a.sample(a.clock+.28),...a.size,y:p.y};
  const j=z9.junctionAt(q);
  const block=z9.wasNear.filter(other=>a!==other&&other.position&&(Dy(q,other.position,.32)||followSpeed(p,other.position)<.01)).map(b=>compact(b.position).slice(0,2));
  return [compact(p),...compact(q).slice(0,3),j?1:0,a.roam?1:0,__mzBus.blocks(q.x,q.z,p.halfWidth),block];
 });
 return {group,bus:__mzBus.lines.filter(l=>near(l.bus)).map(l=>({name:l.name,pose:compact(l.bus),stop:l.status?.stop})),other:bodies.filter(v=>v.type!=='old'&&near(v.p)).map(v=>[v.type,...compact(v.p)])};
};

// Exercise the packed planner, clock and F target. Test placement is outside
// game.js. Do not bypass the shop, arrival, interact or payment handlers.
window.cityCheck.newLife={
 clock(){return [__mzClimate.index,__mzClimate.override,day.days,day.minute];},
 site(){
  const targets=[];
  day.select(1);__mzGame.setDaySky('sunny');
  for(const p of __mzDetails.plan.district()){
   if(p.kind!=='square'||!p.behavior)continue;
   const e=__mzOccasion(p.x,p.z,p.zone,day.days,day.minute,false);
   if(e.kind!=='fair')continue;
   const x=p.x+Math.sin(p.yaw)*1.42,z=p.z+Math.cos(p.yaw)*1.42;
   if(!__mzSafeStreetPose([x,z,p.yaw,0]))continue;
   targets.push(p);
   if(targets.length>=8)break;
  }
  return targets;
 },
 status(){return {event:__mzDetails.nearby(o9,s9),count:__mzDetails.badges().count,props:__mzDetails.stats.props,
  pool:__mzDetails.poolSize,actors:__mzDetails.stats.actions.slice(),time:day.minute,toast:H('game-toast').textContent};},
 verify(){
  return {millis:Math.round(performance.now()),...finishProbe.read(),actors:__mzDetails.stats.near,loaded:__mzDetails.stats.tiles};
 }
};
