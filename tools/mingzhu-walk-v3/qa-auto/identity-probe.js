window.styleQA={
 current(){return {district:__mzPrecinct(o9,s9).name,toast:H('game-toast').textContent};},
 shops(names){
  const count=[];
  for(const [n,name] of names.entries()){
   const a=__mzBuildings.stores(name,{x:0,z:0}).filter(b=>b.bay&&b.districtId===n);
   count.push(a.length);
  }
  return count;
 },
 async levels(){
  const {gardenMix,gardenPad}=await import('./regional-park.js');
  return __mzFill.regional.parks.flatMap(({center:[x,z],r,kind,key})=>{
   const site={x,z,r,kind,key};
   if(!gardenMix(site))return [];
   const pad=gardenPad(site,K),u=x+pad.x,w=z+pad.z;
   const offsets=[0,1,-1,.5,-.5].flatMap(a=>[0,1,-1,.5,-.5].map(b=>K(u+a*2.08*pad.h,w+b*1.42*pad.h)-K(x,z)));
   return [{key,x,z,u,w,r,base:K(x,z),offset:offsets[0],max:Math.max(...offsets),min:Math.min(...offsets),rise:pad.rise,depth:pad.depth}];
  });
 },
 async pose(view,mode,index=0){
  let [x,z,h,w]=view;
  const S=Math.sin(h),C=Math.cos(h),street=mode==='arcade'||mode==='shop',home=mode==='home',park=mode==='park',lot=mode==='lot';
  const dist=street?6.2:home?7.8:park?4.35:lot?6.17:3.39;
  const dx=street?3.14:home?2.07:park?.866:lot?.25:.472;
  const X=x+dist*S+C*dx,Z=z+C*dist-S*dx,yaw=h+Math.PI+Math.atan2(dx,dist);
  day.select(1);__mzGame.setDaySky('sunny');__mzBusExit(X,Z,yaw);
  __mzSurvey.arrive(o9,s9);__mzFirstPerson=true;Q=street?.011:-.046;
  for(let j=0;j<4;j++){
   window.qa.tick(11);
   await new Promise(resolve=>setTimeout(resolve,98));
  }
  window.qa.tick(3);
  const y=K(x,z);
  _7.position.set(X,y+(lot?6.6:home?2.49:1.65),Z);
  _7.lookAt(x,y+(street?1.911:lot?.17:home?3.416:1.393),z);v7.render(U,_7);
  return {pos:view,mode,index,style:__mzPrecinct(x,z).name,gl:v7.getContext().getError(),lost:v7.getContext().isContextLost(),tri:v7.info.render.triangles};
 },
 async fixtures(){
  const {heldPlot}=await import('./district-mods.js');
  const examples={},count={};
  let held=0,total=0,guarded=0,overlap=0;
  for(const p of __mzDetails.plan.district()){
   if(!p.width)continue;
   total++;
   if(__mzCity.protectedAt(p.x,p.z))guarded++;
   if(__mzGardens.plan.shifted(p.x,p.z,{dx:Math.sin(p.yaw),dz:Math.cos(p.yaw)},p.width,p.length))overlap++;
   if(heldPlot(p.x-2,p.z-2,p.x+2,p.z+2)){held++;continue;}
   const style=__mzPrecinct(p.x,p.z),group=count[style.name]??={};
   group[p.kind]=(group[p.kind]||0)+1;
   if(!['board','advert','stop','guard','square','fitness','locker','kiosk','bed','rack'].includes(p.kind))continue;
   const list=examples[p.kind]??=[];
   if(list.length>=12||list.some(t=>t[4]===style.id))continue;
   const x=p.x+Math.sin(p.yaw)*3.39,z=p.z+Math.cos(p.yaw)*3.39;
   if(__mzSafeStreetPose([x,z,p.yaw,0]))list.push([p.x,p.z,p.yaw,p.width,style.id]);
  }
  return {examples,count,held,total,guarded,overlap};
 }
};
