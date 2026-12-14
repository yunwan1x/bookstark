// Measure the UI transition itself, excluding the test driver's settling delay.
{
 const ready=new MutationObserver(()=>{
   if(document.querySelector('#loading-screen.done')){
     window.controlReady=performance.now();ready.disconnect();
   }
 });
 ready.observe(document.querySelector('#loading-screen'),{attributes:true,attributeFilter:['class']});
}
window.controlAudit=async()=>{
 const {crossingOccupied}=await import('./intersection-life.js');
 const {laneSplit,roadLanes}=await import('./street-navigation.js');
 const roundToCM=n=>Math.round(n*100)/100;
 // Log the nearest same-name segment so future corrections can be checked
 // without snapping a legacy stop line onto another carriageway.
 function reason({x,z,sn,cs,roadName:name}){
   const candidates=__mzStreetGrid.around(x,z).filter(s=>s.road?.name===name).map(s=>{
     const {id,tags:t,width:w}=s.road;
     const dot=-(sn*s.dx+cs*s.dz),n=roadLanes(t,w),split=laneSplit(t,n);
     const along=(x-s.x)*s.dx+(z-s.z)*s.dz,dist=__mzStreetGrid.distance(s,x,z);
     const inbound=w*(n===1?1:dot>0?split:n-split)/n;
     const shift=(w-inbound)*.5+((s.x-x)*s.dz-(s.z-z)*s.dx)*(dot>0?-1:1);
     const reason=t.bridge==='yes'||t.tunnel==='yes'||t.motor_vehicle==='no'?'桥隧或禁行':
       Math.abs(dot)<.91?'道路方向不符':
       (dot>0?!split:split===n&&(n>1||['yes','1','true'].includes(t.oneway)||t.junction==='roundabout'))?'无此进向':
       along< -4||along>s.len+4?'停止线超出路段':
       dist>w*.5+.5?'停止线超出路幅':'进向中心偏移过大';
     return {id,distance:roundToCM(dist),shift:roundToCM(shift),alignment:roundToCM(dot),reason};
   });
   candidates.sort((a,b)=>a.distance-b.distance);
   return candidates[0]??{reason:'附近无同名地面道路'};
 }
 const {junctions,labels,sites:plates,stats}=__mzRoadSigns;
 const summary={...stats,active:junctions.sites.length,imported:{},arms:0,combo:0,linked:0,divided:0,
  turning:0,right:0,coordinated:0,plates:{},lampModes:{},dual:0,unmatched:[],bad:[],cycles:{},old:[]};
 const add=(o,k)=>o[k]=(o[k]||0)+1;
 for(const [,,,kind] of plates)add(summary.plates,labels[kind]);
 for(const lamp of __mzStreetLighting.sites){
   if(lamp.obscuresSign)continue;
   add(summary.lampModes,lamp.mode??lamp.kind);
   if(lamp.dual)summary.dual++;
 }
 for(const site of junctions.sites){
   add(summary.imported,site.source);
   if(site.parts>1)summary.divided++;
   if(site.spec.split.some(Boolean))summary.turning++;
   if(site.spec.right.some(Boolean))summary.right++;
   if(site.spec.coordinated)summary.coordinated++;
   const {current,elapsed}=site.clock.frame(0);
   add(summary.cycles,current.total);
   const start=-elapsed;
   for(const arm of site.arms){
     summary.arms++;
     if(arm.incoming)summary.linked++;
     if(arm.combined)summary.combo++;
     if(!arm.way)summary.unmatched.push([site.id,arm.roadName,arm.x,arm.z,reason(arm)]);
     for(const [d,exit] of arm.exits){
       if(!exit?.roadName||!['straight','right','left'].includes(d))summary.bad.push([site.id,d,'exit']);
     }
     if((!arm.paint&&site.source!=='existing')||arm.inbound>arm.width+.02)summary.bad.push([site.id,'lane']);
     if(crossingOccupied(site,arm,start+current.walk+3))summary.bad.push([site.id,'walk']);
   }
 }
 summary.yieldChecks=0;
 const visible=new Set(plates.filter(p=>p[3]===8).map(([x,z])=>x+','+z));
 for(const [px,pz,yaw,kind,,info] of __mzFill.controls.signs){
   if(kind!==8||!visible.has(px+','+pz))continue;
   const [x,z]=info,pose={x:x+Math.sin(yaw)*2.2,z:z+Math.cos(yaw)*2.2,y:K(x,z),heading:yaw+Math.PI,halfLength:2};
   const cap=junctions.giveWay(0,pose,0);
   if(!(cap>=0&&cap<=4.11)||junctions.giveWay(0,{...pose,y:pose.y+12},0)!==Infinity)
     summary.bad.push([px,pz,cap,'yield']);
   summary.yieldChecks++;
 }
 summary.bikeChecks=0;
 summary.pilot={};
 for(const site of junctions.sites){
   const {current,elapsed}=site.clock.frame(0);
   for(const a of site.arms){
     if(a.roadName.includes('潜山路')){
       summary.pilot.approaches=(summary.pilot.approaches??0)+1;
       if(a.combined)summary.pilot.combined=(summary.pilot.combined??0)+1;
     }
     if(!a.cycleTrack||!(a.paint&1))continue;
     const ride=d=>{
       const [x,z]=a.at(a.inbound/2+2.2,.9+d);
       return {x,z,y:a.floor,cycling:true,heading:a.yaw+Math.PI,halfLength:.9};
     };
     const prev=ride(.12),next=ride(-.12);
     if(!junctions.stopsTraffic(-elapsed+1,next,prev)||
        junctions.stopsTraffic(-elapsed+1,{...next,y:a.floor+12},prev))
       summary.bad.push([site.id,a.index,'bike']);
     summary.bikeChecks++;
   }
 }
 for(const s of fx)summary.old.push({key:s.key,arms:s.arms});
 for(const {key,arms} of summary.old){
   const center=arms.reduce((p,a)=>[p[0]+a.head[0]/arms.length,p[1]+a.head[1]/arms.length],[0,0]);
   const closest=junctions.sites.map(s=>[s.id,Math.round(Math.hypot(s.x-center[0],s.z-center[1]))]).sort((a,b)=>a[1]-b[1])[0];
   const controller=junctions.survey.get(key);
   if(!controller||closest[1]<42&&junctions.sites[closest[0]]!==controller)summary.bad.push([key,closest]);
   if(controller)for(const a of controller.arms){
     const at=v=>{const [x,z]=a.at(0,2+v);return {x,z,y:K(x,z),heading:a.yaw+Math.PI,halfLength:2}};
     for(let t=0;t<105;t+=3)if(junctions.stopsTraffic(t,at(-.15),at(.15))!==(controller.clock.read(t,a.axis).state!==2)){
       summary.bad.push([key,a.roadName,t]);break;
     }
   }
 }
 return summary;
};
window.controlScene=(name,mode)=>{
 const j=__mzRoadSigns.junctions,all=[];
 for(const site of j.sites)for(const arm of site.arms){
   if(!arm.roadName.includes(name)||arm.laneCount<3||!arm.combined||arm.exits.size<2)continue;
   const score=arm.exits.size*10+arm.laneCount+Number(site.spec.split[arm.axis])*20+Number(site.spec.right[arm.axis])*6;
   all.push({site,arm,score});
 }
 const selected=all.sort((a,b)=>b.score-a.score)[0];
 if(!selected)return null;
 const {site,arm}=selected,d=mode==='wide'?39:19;
 const [x,z]=arm.at(0,d);
 __mzBusExit(x,z,arm.yaw+Math.PI);__mzFirstPerson=true;__mzSurvey.arrive(x,z);window.qa.tick(18,true);
 const [tx,tz]=arm.at(0,-5.5),y=K(x,z),{current,elapsed}=site.clock.frame(0);
 const bands=current.bands[arm.axis],t=bands[mode==='left'?'left':'straight'][0]-elapsed+1;
 j.update(x,z,false,t);__mzCross(x,z,t,false,{rain:false,smooth:x7,y,yaw:arm.yaw+Math.PI,listen:false});
 _7.position.set(x,y+(mode==='wide'?6.4:1.65),z);_7.lookAt(tx,y+(mode==='wide'?3.9:4.7),tz);v7.render(U,_7);
 const states={};
 for(const dir of arm.exits.keys()){
   const pose=v=>{const [x,z]=arm.at(0,2+v);return {x,z,y,heading:arm.yaw+Math.PI,halfLength:2,movement:dir}};
   const read=site.clock.read(t,arm.axis,dir);
   states[dir]=[read.state,read.seconds,j.stopsTraffic(t,pose(-.12),pose(.12)),j.speedLimit(t,pose(.12))<.01];
 }
 const mark=j.checkpoint(x,z),before=site.clock.snapshot(t);
 j.update(x,z,true,t+20);
 j.resume(x,z,JSON.parse(JSON.stringify(mark)));
 const after=site.clock.snapshot(t+20);
 j.update(x,z,false,t+20);
 return {id:site.id,name:arm.roadName,cross:site.arms.find(a=>a.axis!==arm.axis).roadName,states,
   resumed:JSON.stringify(before)===JSON.stringify(after)};
};


window.controlMaps=()=>{
 const materials=new Set();
 U.traverse(o=>{
   const m=o.material;
   if(m?.defines?.MZ_TRAFFIC_SIGN&&m.map?.image)materials.add(m.map.image);
 });
 const maps=[...materials].map(({width,height})=>({width,height,rgba:width*height*4}));
 return maps;
};
