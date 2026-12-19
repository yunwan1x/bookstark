window.roads=()=>{
 const count={},sample={},groups={},ball=new H9.Ball(1.18),nav=__mzNavigation,quaternion={x:0,y:0,z:0,w:1};
 function record(tag,x,z,name,detail){
  count[tag]=(count[tag]||0)+1;
  if(tag==='free')return;
  const s=sample[tag]??=[];
  if(s.length<5)s.push([Math.round(x),Math.round(z),name,detail]);
  const g=groups[tag]??={};g[name]=(g[name]||0)+1;
 }
 for(const seg of nav.segments){
  const a=nav.nodes[seg.a],b=nav.nodes[seg.b];
  const h=Math.atan2(b.x-a.x,b.z-a.z);
  const n=Math.ceil(seg.len/5);
  for(let i=0;i<n;i++){
   const f=(i+.5)/n,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f,y=Il(x,z,0);
   let reason='',detail;
   if(!(typeof __mzStreetBounds==='function'?__mzStreetBounds:cityBounds)(x,z,ball.radius))reason='edge';
   else if(!Number.isFinite(y))reason='level';
   else if(__mzSiteBlocked(x,z,y,true))reason='site';
   else if(__mzGateBlocks(x,z,true))reason='gate';
   else if(__mzLandmarks?.blocks(x,z,h,true))reason='landmark';
   else {
    const hit=B9.intersectionWithShape({x,y:y+1,z},quaternion,ball);
    if(hit){
      const bounds=B9.cells.get(Math.floor(x/24)+','+Math.floor(z/24))?.find(v=>v.collider===hit)?.bounds;
      detail=bounds?.map(v=>+v.toFixed(2));
      reason=detail?.[4]<=y+.18?'floor':detail?.[1]>y+1.8?'overhead':'collider';
    }
   }
   record(reason||'free',x,z,seg.name,detail);
  }
 }
 for(const group in groups)groups[group]=Object.entries(groups[group]).sort((a,b)=>b[1]-a[1]).slice(0,6);
 const points=[];
 for(const j of z9.junctions){
  const R=j.radius+Cy.halfLength;
  const old=z9.wasNear;
  const body=(x,z)=>({x:j.x+x,z:j.z+z,y:K(j.x,j.z),heading:0,...Cy});
  const road=body(0,R-.12),other=body(0,-R+.2),previous=body(0,R+.1);
  z9.wasNear=[{position:other}];
  const deny=z9.blocksVehicle(road,previous);
  z9.wasNear=old;
  if(deny&&!Dy(road,other))points.push([j.x,j.z,Math.round(2*R)]);
 }
 const places=[...__mzAtlas.all.values()].filter(e=>e.coords).map(p=>[p.key,p.text,Math.round(Math.hypot(p.coords[0]-o9,p.coords[1]-s9)),...p.coords.slice(0,2)]).sort((a,b)=>a[2]-b[2]).slice(0,32);
 return {count,sample,groups,junctions:z9.junctions.length,falseWalls:points.length,examples:points.slice(0,4),places};
};
window.drive={
 status(){return {x:o9,z:s9,key:w9,h:c9,speed:u9,mode:__mzDriveMode(),electric:__mzBike.electric,active:__mzAuto?.active,info:H('travel-progress')?.textContent}},
 nearby(){return [...__mzAtlas.all.values()].filter(e=>e.coords&& !e.key.startsWith('visit-')).map(p=>[p.key,p.text,Math.round(Math.hypot(p.coords[0]-o9,p.coords[1]-s9)),+p.coords[0].toFixed(1),+p.coords[1].toFixed(1)]).sort((a,b)=>a[2]-b[2]).slice(0,15)},
 goto(key){H('place').value=key;H('go').click();window.qa.tick(2);return this.status()},
 start(key){const item=__mzAtlas.all.get(key);__mzStartAuto(item);return this.status()},
 run(frames=1000){
   const status=this.status(),history=[];
   for(let i=0;i<frames&&__mzAuto.active;i++){
     const x=o9,z=s9;window.qa.tick(1);
     if(Math.hypot(o9-x,s9-z)>1)throw Error('jump');
     if(i%40===0)history.push([Math.round(o9),Math.round(s9),H('travel-progress').textContent]);
   }
   return {status:this.status(),history,dist:Math.hypot(status.x-o9,status.z-s9)}
 },
 mount(electric){
   window.qa.cluster(electric);
   const bikes=__mzStreetChoices();
   const choice=bikes.find(c=>c.bike?.source&&!!c.bike.source.electric===electric);
   if(!choice)throw Error('No available '+(electric?'electric':'pedal')+' bike at the test racks');
   __mzBikeUse(choice.bike);window.qa.tick(2);return this.status();
 }
};
window.checkHits=()=>{
  const old=z9.wasNear;
  const body=(z)=>({x:266.1,z,y:1,heading:0,...Cy});
  z9.wasNear=[{position:body(-20)}];
  const collision=z9.blocksVehicle(body(-22),body(-27));
  const car={x:0,z:0,y:1,heading:0,halfLength:2.2,halfWidth:1};
  const invisible=z9.blocksVehicle(body(-28),body(-29));
  z9.wasNear=old;
  const exposed=__mzTraffic.visible;
  return {collision,invisible,visible:exposed.length};
 };
window.drive.routes=function(){
 const p={x:o9,z:s9},out=[];
 for(const e of __mzAtlas.all.values()){
  if(!e.coords||e.key.startsWith('visit-'))continue;
  const [x,z]=e.coords,d=Math.hypot(x-p.x,z-p.z);
  if(d<70||d>340)continue;
  const points=__mzNavigation.route(p,{x,z});
  if(!points)continue;
  const end=points.at(-1).way==null?points.at(-2):points.at(-1);
  const stop=Math.hypot(x-end.x,z-end.z);
  const len=points.reduce((a,b,i)=>i?a+Math.hypot(b.x-points[i-1].x,b.z-points[i-1].z):0,0);
  out.push([e.key,e.text,Math.round(d),Math.round(len),Math.round(stop)]);
 }
 return out.sort((a,b)=>a[4]-b[4]||a[3]-b[3]).slice(0,9);
};
window.drive.inspect=function(){
 const arr=[],prev={x:o9,z:s9,y:K(o9,s9)+a9,heading:c9,...Cy};
 for(let i=0;i<12;i++){
   const h=i*Math.PI/6;
   arr.push([.25,1,2,4,8].map(d=>__mzCanMove(o9+d*Math.sin(h),s9+d*Math.cos(h),h,prev)===null?'X':'.').join(''));
 }
 return {pos:[o9,s9,a9],arr,near:z9.wasNear.filter(a=>a.position&&Math.hypot(a.position.x-o9,a.position.z-s9)<9).map(a=>[a.position.x,a.position.z]),water:__mzAtlas.waterAt(o9,s9)};
};
window.cabinState=()=>({mode:H('mode').textContent,active:__mzCabinOn,label:H('camMode').textContent,reading:__mzCabin?.reading,angle:__mzCabin?.rotor.rotation.z,id:__mzGame.preset.id,speed:u9,visible:F9.visible});
window.toyCheck={
 state(){return {money:__mzDispatch.state.cash,toys:__mzDispatch.state.toys,mode:H('mode').textContent,prompt:H('ride').textContent,home:S9?.location?.inHome,pos:S9?.position,count:S9?.scene?.getObjectByName('201 · 沙发玩具')?.children.length}},
 walk(tx,tz,yaw,pitch){
  if(!S9?.location?.inHome)throw Error('outside');
  for(let i=0;i<85;i++){
    const [x,z,a]=S9.position;
    if(Math.hypot(tx-x,tz-z)<.10)break;
    S9.orbit((a-Math.atan2(tx-x,tz-z))/.005,0);m9.add('KeyW');window.qa.tick(1);m9.delete('KeyW');
  }
  S9.orbit((S9.position[2]-yaw)/.005,pitch);window.qa.tick(2);return this.state();
 }
};
window.passTest={
  setup(source='main'){
    const actors=source==='main'?z9.wasNear.filter(a=>a.streetVehicle?.userData.trafficLook).map(actor=>actor.position):source==='bus'?__mzBus.lines.map(l=>l.bus):source==='region'?__mzTraffic.visible.map(c=>c.pose):__mzNeighborhoods.crossingCars.map(s=>({...s.car.pose,speed:s.car.speed,y:K(s.car.pose.x,s.car.pose.z)}));
    for(const p of actors.filter(Boolean).sort((a,b)=>b.speed-a.speed)){
      if(!(p.speed>1)||Math.abs(p.y-K(p.x,p.z))>.5)continue;
      for(const d of [-3.7,3.7]){
        const x=p.x+d*Math.cos(p.heading),z=p.z-d*Math.sin(p.heading);
        if(!__mzSafeStreetPose([x,z,0,0]))continue;
        __mzBusExit(x,z,p.heading);window.qa.tick(1);
        if(__mzRideOptions(7)[0]?.key.startsWith(source+'-'))return this.get();
      }
    }
    return {error:'no nearby '+source,cars:actors.length,sample:actors.filter(Boolean).slice(0,2)};
  },
  get(){
    const p=__mzHitch?.read();
    return {x:o9,z:s9,id:__mzHitch?.key,driver:d9,first:__mzFirstPerson,visible:P9.visible,waiting:__mzHailing,
      safe:!p&&__mzCanMove(o9,s9,c9,null)!=null,speed:p?.speed,offset:p&&Math.hypot(p.x-o9,p.z-s9),
      mode:H('mode').textContent,prompt:H('ride').textContent,cars:__mzRideOptions(7).map(c=>c.key)};
  }
};

window.prepFleet=source=>{
 if(source==='main')window.drive.goto('mall');
 for(let i=0;i<12;i++){
   if(source==='region'){const cars=__mzTraffic.cars;const p=cars.filter(c=>c.speed>1&&c.shiftRank<.45)[i]?.pose;if(p)__mzBusExit(p.x+4,p.z,0);}
   if(source==='lane'){
     const s=__mzNeighborhoods.sites.filter(e=>e.car)[i];
     if(!s)break;
     __mzBusExit(s.car.pose.x+3,s.car.pose.z,0);
   }
   window.qa.tick(3);
   const data=passTest.setup(source);
   if(!data.error)return data;
   window.qa.tick(31);
 }
 return passTest.setup(source);
};

window.auditStations=()=>{
 const list=[],seen=new Set(),all={};
 for(const [line,route] of Object.entries(Pge))for(const [index,stop] of route.stops.entries()){
  for(const key of new Set([stop.surface,...stop.keys,...(stop.exits??[]).map(e=>e.key)])){
    const pose=e9[key];seen.add(key);
    const data={line,index,key,name:stop.name,pose,listed:stop.keys.includes(key),label:__mzAtlas.all.get(key)?.text};
    if(pose){
      const [x,z,yaw,y=0]=pose;
      __mzBusExit(x,z,yaw);a9=y;
      Object.assign(data,{match:Xbt()?.key,clear:__mzSafeStreetPose([x,z,yaw,y]),level:Il(x,z,0)});
    }
    list.push(data);
  }
 }
 const rest=Array.from(__mzAtlas.all.values()).filter(e=>!seen.has(e.key)&&/地铁|轨道交通|号线|站.*口|[a-z]Metro|[a-z]Station/.test(e.text+e.key)).map(e=>[e.key,e.text,e.coords]);
 const airport=__mzDoors.gates.find(e=>e.kind==='airport');
 for(let i=-35;i<=10;i++){
   const x=7617.4+Math.sin(.087)*i,z=-33+Math.cos(.087)*i;
   all[i]=[__mzDoorClear(x,z,0),__mzDoors.local(x,z,0)?.name];
 }
 return {list,rest,airport:airport&&[airport.x,airport.z,airport.yaw,e9[airport.key]],all};
};
window.transport={
  get(){
    const a=S9?.airport;
    return {id:__mzMetroDoor()?.key,lift:!!__mzLiftRide,exit:E9?.atLift,inside:E9?.active,at:[o9,s9],terminal:__mzAtTerminal(),
      stage:a?.stage,flight:a?.flight,alt:a?.flight?.altitude,speed:a?.flight?.speed,brake:a?.flight?.brake,
      mode:H('mode').textContent,action:H('ride').textContent};
  },
  audit(){
    const failed=[],passed=[],walked=[];
    for(const entry of __mzPortals){
      const {x,z,yaw,key}=entry;
      __mzBusExit(x,z,yaw);w9=key;H('place').value=key;
      if(__mzMetroDoor()?.key!==key||!__mzSafeStreetPose([x,z,yaw,0])){failed.push([key,'missed approach']);continue;}
      const door=__mzMetroDoor();
      let limit=0;
      for(let d=.1;d<=door.depth+.25;d+=.1){
        const nx=x+door.sin*d,nz=z+door.cos*d;
        if(!__mzSafeStreetPose([nx,nz,yaw,0]))break;
        limit=d;
      }
      if(limit<door.depth)walked.push([key,limit.toFixed(2),door.depth]);
      gxt();
      if(!E9?.active||E9.atLift!==key||!__mzLiftRide){failed.push([key,'did not enter',E9?.atLift]);}
      passed.push(key);
      __mzStopLift();E9.close();D9(false);N9.disabled=false;
    }
    return {total:__mzPortals.length,passed:passed.length,failed,walked};
  }
};
window.gardenCheck={
 sample(key,kind){
   window.drive.goto(key);
   const before=performance.now(),list=[];
   for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)list.push(...__mzGardens.plan.cell(Math.floor(o9/48)+i,Math.floor(s9/48)+j));
   const counts=Object.fromEntries(['median','verge','rail'].map(k=>[k,list.filter(p=>p.kind===k).length]));
   let nearest;
   for(const p of list.filter(s=>s.kind===kind).sort((a,b)=>b.length-a.length)){
      const road=__mzNavigation.nearby(p)[0];if(!road||road.gap>14)continue;
      const {x,z}=road.point;
      if(!__mzSafeStreetPose([x,z,p.heading,0]))continue;
      nearest={x,z,name:p.street,dist:road.gap};
      __mzBusExit(x,z,p.heading);__mzFirstPerson=true;Q=-.075;window.qa.tick(7);
      break;
   }
   return {key,kind,nearest,counts,stats:__mzGardens.stats,ms:Math.round(performance.now()-before)};
 },
 perf(){
   const times=[];
   for(let j=0;j<55;j++){
    const start=performance.now();__mzGardens.update(240+j*21.25,250,false,x7);
    times.push(performance.now()-start);
   }
   times.sort((a,b)=>a-b);return [times[0],times[27],times[52],times.at(-1)];
 }
};
window.roadSurvey=()=>{
 const {nodes,segments}=__mzNavigation;
 return {nodes:nodes.map(n=>[n.x,n.z,cityBounds(n.x,n.z,1)]),segments:segments.map(s=>({...s,width:Sl(s.type,__mzTaxiMap.roadDetails[s.way]??{}),bridge:__mzTaxiMap.bridges.has(s.way)})),
 main:dxt.filter(o=>!R9.includes(o.vehicle)).map(({actor:a})=>[a.routeId,a.sample(0),a.sample(3),a.sample(58),a.streetVehicle.userData.trafficLook?.model]),
 region:__mzTraffic.cars.map(c=>c.pose),lane:__mzNeighborhoods.sites.filter(s=>s.car).map(s=>s.car.pose)};
};
window.longRide={
 setup(){
   const p=prepFleet('main');
   const list=z9.wasNear.filter(a=>a.position&&a.roam&&!R9.includes(a.streetVehicle));
   for(const a of list.sort((a,b)=>(+uxt.includes(b.streetVehicle)- +uxt.includes(a.streetVehicle))*20+b.position.speed-a.position.speed)){
     const p=a.position;
     if(p.speed<2)continue;
     for(const d of [-3.5,3.5]){
       const x=p.x+d*Math.cos(p.heading),z=p.z-d*Math.sin(p.heading);
       if(!__mzSafeStreetPose([x,z,0,0]))continue;
       __mzBusExit(x,z,p.heading);window.qa.tick(1);
       if(__mzRideOptions(7)[0]?.actor===a)return {id:a.routeId,furong:uxt.includes(a.streetVehicle),road:p.name};
     }
   }
   return p;
 },
 run(n){
   const origin=__mzHitch.actor,route=origin.roam??origin.course??origin.route;
   let max=0,dist=0,still=0,maxStill=0,turn=0;
   const first=__mzHitch.read(),roads=new Set();let previous=first;
   for(let i=0;i<n;i++){
     window.qa.tick(1);
     if(!__mzHitch||__mzHitch.actor!==origin||!__mzFirstPerson)throw Error('lost at '+i);
     const p=__mzHitch.read(),step=Math.hypot(p.x-previous.x,p.z-previous.z);
     if(step>.94||Math.hypot(o9-p.x,s9-p.z)>.01)throw Error('jump at '+i+' '+step);
     dist+=step;max=Math.max(max,Math.hypot(p.x-first.x,p.z-first.z));
     still=step<.005?still+1:0;maxStill=Math.max(maxStill,still);turn=Math.max(turn,Math.abs(__mzWrap(p.heading-previous.heading)));
     if(p.name)roads.add(p.name);previous=p;
   }
   const p=__mzHitch.read();
   return {id:__mzHitch.key,route:!!route,dist,max,maxStill:maxStill*.05,turn,x:p.x,z:p.z,speed:p.speed,roads:[...roads],
     near:z9.wasNear.filter(a=>a!==origin&&a.position&&Math.hypot(a.position.x-p.x,a.position.z-p.z)<10).map(a=>[a.routeId,a.position.speed])};
 }
}
window.hedgeClose=()=>{
 window.drive.goto('mall');
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
   const sections=__mzGardens.plan.cell(Math.floor(o9/48)+i,Math.floor(s9/48)+j);
   for(const b of sections){
     if(b.kind!=='verge'||b.length<4.7||!b.street)continue;
     const q=__mzNavigation.nearby(b)[0];
     if(!q)continue;
     const x=b.x+(q.point.x-b.x)*2.36/q.gap,z=b.z+(q.point.z-b.z)*2.36/q.gap;
     if(!__mzSafeStreetPose([x,z,0,0]))continue;
     __mzBusExit(x,z,Math.atan2(b.x-x,b.z-z)+.68);__mzFirstPerson=true;Q=-.30;window.qa.tick(6);
     return b;
   }
 }
}
window.printCheck={
  paintAudit(){
    let doors=0,drift=0,wrong=0,ads=0,ready;
    const byService={},approaches={};
    for(const hub of __mzCity.hubs){
      byService[hub.kind]=(byService[hub.kind]??0)+1;
      if(hub.approach)approaches[hub.kind]=(approaches[hub.kind]??0)+1;
    }
    for(const {vehicle} of dxt){
      const data=vehicle.userData;
      if(data.trafficBody==='bus'){
        const leaves=vehicle.children.filter(m=>m.name==='公交车门');
        const prior=leaves.map(m=>m.rotation.y);
        data.openDoors(0);
        for(const door of leaves){
          const {position,coat}=door.geometry.attributes;
          for(let i=0;i<coat.count;i++){
            if(coat.getW(i)>.5)drift=Math.max(drift,
              Math.abs(coat.getX(i)-position.getX(i)-door.position.x),
              Math.abs(coat.getY(i)-position.getY(i)-door.position.y),
              Math.abs(coat.getZ(i)-position.getZ(i)-door.position.z));
          }
          const s={uniforms:{},vertexShader:'',fragmentShader:''};
          door.material.onBeforeCompile(s,v7);
          ready=s.uniforms.mzPrintReady?.value;
          if(s.uniforms.mzPrintParams?.value[0]!==data.campaign)wrong++;
        }
        data.openDoors(1);
        for(const [i,door] of leaves.entries()){
          if(Math.abs(door.rotation.y)>1.4)doors++;
          door.rotation.y=prior[i];
        }
      }
      if(data.profile?.style[0]===0)ads++;
    }
    const duties={},variants={};
    for(const car of __mzTraffic.cars){
      const s=car.profile;
      if(!s||s.plate!==car.style.plate||s.service!==car.style.service)wrong++;
      duties[car.duty.trip]=(duties[car.duty.trip]??0)+1;
      variants[s.scheme]=(variants[s.scheme]??0)+1;
    }
    return {doors,drift,wrong,ready,ads,byService,approaches,duties,variants,
      gl:v7.getContext().getError(),lost:v7.getContext().isContextLost()};
  },
  async garage(){
    const T=__mzTHREE, stage=new T.Scene();
    stage.environment=U.environment;
    stage.background=new T.Color(0xc1cdd2);
    stage.add(new T.HemisphereLight(0xfff9f4,0xb7c9d9,1.6));
    const sun=new T.DirectionalLight(0xffedd5,2.3);
    sun.position.set(15,26,18);stage.add(sun);
    const floor=new T.Mesh(new T.PlaneGeometry(114,114),new T.MeshStandardMaterial({color:0x7c888f}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-.002;stage.add(floor);
    const pool=carPool(T,stage,__mzLoadAsset,__mzGlow,makePlateTexture,'涂装检查');
    await Promise.all(['sedan','suv'].map(id=>__mzLoadAsset('car-'+id)));
    const p={x:0,z:0,heading:0};
    const queue=[];
    pool.begin();
    for(let i=0;i<90;i++){
      const model=i===1?'suv':'sedan',service=i===0?'出租':i===1?'巡检':i===2?'医疗转运':'';
      const style={id:i,service,taxi:!i,electric:i%3===0};
      const add=()=>pool.add(p,0,model,i%2?'#d1ddd7':'#385669',0,false,false,.016,0,style);
      const v=add();queue.push({v,add});
    }
    pool.end();await new Promise(r=>setTimeout(r,50));
    pool.begin();
    const schemes=new Map();
    for(const {add} of queue){
      const slot=add();slot.root.visible=false;
      const profile=slot.root.userData.profile;
      schemes.set(profile.style[0],slot);
    }
    pool.end();
    this.garageData={stage,schemes};
    return [...schemes].map(([i,s])=>[i,s.root.userData.profile.scheme,s.bodyPaint?.paintPattern?.value,s.root.userData.profile.plate]);
  },
  truckCampaigns(){return [...new Set(dxt.filter(v=>v.vehicle.userData.trafficBody==='truck'&&v.actor.profile.style[0]===0).map(v=>v.vehicle.userData.campaign))].sort()},
  photo(mode,side=1,brand,back=false){
    const {stage,schemes}=this.garageData;
    for(const s of schemes.values())s.root.visible=false;
    const large=typeof mode==='string';
    let root;
    if(large){
      const bus=mode==='bus',code=brand??(bus?1:0);
      const list=dxt.filter(v=>v.vehicle.userData.trafficBody===mode&&v.actor.profile.style[0]===0);
      root=(list.find(v=>v.vehicle.userData.campaign===code)||list[0]).vehicle.clone(true);
      root.position.set(0,0,0);root.rotation.set(0,0,0);root.scale.setScalar(1);
      for(const obj of root.children)obj.visible=obj.name!=='远景车体';
      stage.add(root);
    }else root=schemes.get(mode).root;
    root.visible=true;
    const rig=root.userData.profile?.trailer;
    if(rig)root.position.z=4.94;
    const cam=_7.clone(),far=rig?20.67:mode==='bus'?15.4:large?9.4:6.1;
    cam.fov=26;cam.aspect=2;cam.updateProjectionMatrix();
    cam.position.set(side*far,large?3.03:1.61,(back?-.76:side===1?.49:.25)*far);cam.lookAt(0,large?1.56:.76,.06);
    const canvas=v7.domElement,scale=v7.getPixelRatio();
    const w=canvas.width/scale,h=canvas.height/scale;
    try{
      v7.setSize(1440/scale,720/scale,false);
      v7.render(stage,cam);
      return canvas.toDataURL('image/jpeg',.95).split(',')[1];
    }finally{v7.setSize(w,h,false);root.visible=false;if(large)stage.remove(root);}
  },
  studio(kind,side,id,angle){
    const list=dxt.filter(v=>v.vehicle.userData.trafficBody===kind);
    const a=list.find(v=>v.vehicle.userData.campaign===id&&v.vehicle.userData.wrapped!==false)||
      list.find(v=>v.vehicle.userData.wrapped)||list[0];
    const group=kind==='shuttle'?U.children.find(c=>/巴士$/.test(c.name)&&c.userData.campaign!==undefined):a.vehicle;
    if(!group)throw new Error('no subject '+kind);
    const stage=U.clone(false);
    for(const light of U.children)if(light.isLight)stage.add(light.clone());
    stage.fog=null;stage.background=U.background;stage.environment=U.environment;
    const vehicle=group.clone(true);
    vehicle.position.set(0,0,0);vehicle.rotation.set(0,0,0);vehicle.scale.setScalar(1);vehicle.visible=true;
    if(a){
      for(const obj of vehicle.children)obj.visible=true;
      const lod=vehicle.children[a.vehicle.children.findIndex(o=>o.name.startsWith('车牌 '))-1];
      if(lod)lod.visible=false;
    }
    let planes=0,panels=0,leaves=0;
    const meshes=[];
    vehicle.traverse(o=>{
      if(!o.isMesh)return;
      if(o.name.includes('车贴'))planes++;
      if(o.geometry.attributes.coat){
        panels++;
        if(o.name.includes('门'))leaves++;
      }
      if(meshes.length<7)meshes.push([o.name,o.material.name,o.material.color?.getHex(),Object.keys(o.geometry.attributes).join('/')]);
    });
    const len=kind==='bus'?12:kind==='shuttle'?8.7:kind==='truck'?6.48:4.5,h=len>6?1.48:.82;
    const cam=_7.clone();cam.fov=31;cam.updateProjectionMatrix();
    const far=len/(2*Math.tan(cam.fov*Math.PI/360)*cam.aspect)*1.26;
    cam.position.set(far*side,h+far*.092,far*angle);cam.lookAt(0,h,0);
    stage.add(vehicle);
    v7.render(stage,cam);
    return {id:group.userData.campaign,planes,panels,leaves,meshes};
  },
  audit(){
    const counts={},brands=new Set();let mismatched=0,boards=0,coats=0,profiles=0;
    const schemes={};
    for(const {actor,vehicle} of dxt){
      const id=vehicle.userData.campaign,kind=vehicle.userData.trafficBody;
      counts[kind]=(counts[kind]||0)+1;
      brands.add(id);
      const spec=vehicle.userData.profile;
      if(spec){profiles++;schemes[spec.scheme]=(schemes[spec.scheme]??0)+1;}
      vehicle.traverse(o=>{if(o.name.startsWith('车贴 ·'))boards++;if(o.material?.defines?.MZ_COATING)coats++;});
      if(actor.shell?.visible&&actor.shell.userData.campaign!==id)mismatched++;
    }
    return {counts,brands:[...brands],mismatched,boards,coats,schemes,profiles};
  },
  async show(kind,side,angle=.26){
    const a=dxt.find(o=>o.vehicle.userData.trafficBody===kind&&(kind!=='truck'||o.vehicle.userData.campaign===6))??dxt.find(o=>o.vehicle.userData.trafficBody===kind);
    const bus=kind==='shuttle';
    const subject=bus?__mzBus.lines[0].bus:kind==='sedan'?null:a.vehicle;
    const chosen=kind==='sedan'?F9:subject;
    if(!chosen)throw Error('missing '+kind);
    const p=bus?chosen:kind==='sedan'?chosen.position:a.actor.position??a.actor.sample(vxt/1000);
    __mzBusExit(p.x+6,p.z+6,0);
    window.qa.tick(3);
    await new Promise(resolve=>setTimeout(resolve,280));
    window.qa.tick(2);
    const vehicle=bus?chosen:kind==='sedan'?F9:a.actor.shell??chosen;
    const {x,z,y}=bus?vehicle:vehicle.position,yaw=bus?vehicle.heading:vehicle.rotation.y;
    const large=['bus','shuttle','truck'].includes(kind),far=kind==='bus'?10:kind==='shuttle'?7.1:kind==='truck'?5.6:3.65;
    const target=large?1.48:.82;
    const old=P9.visible;P9.visible=false;
    const offset=angle>.8&&kind!=='truck'?.49:1;
    _7.position.set(x+side*Math.cos(yaw)*far*offset+Math.sin(yaw)*far*angle,y+target+.62,z-side*Math.sin(yaw)*far*offset+Math.cos(yaw)*far*angle);
    _7.lookAt(x,y+target,z);
    v7.render(U,_7);P9.visible=old;
    const materials=[];if(!bus)vehicle.traverse(m=>{if(m.material?.defines?.MZ_ROAD_DUST)materials.push(m.material.fleetPrint?.value);});
    return {x,z,id:vehicle.userData?.campaign,materials,kind,visible:vehicle.visible};
  }
};
// Only in the test page: simulate a completely closed construction zone for
// several seconds. Keep normal scene collision checks active throughout.
window.drive.closure=function(key){
 const original=__mzCanMove,start={x:o9,z:s9},seen=new Set();
 let locked=false,max=0,waited=false;
 __mzCanMove=(x,z,...args)=>locked&&Math.hypot(x-start.x,z-start.z)>8?null:original(x,z,...args);
 try{
  const initial=this.start(key);if(!initial.active)throw Error('failed to start '+key);
  let ticks=0;
  for(let i=0;i<1400&&__mzAuto.active;i++){
   ticks=i+1;
   locked=i<180;
   const x=o9,z=s9;window.qa.tick(1);
   if(Math.hypot(o9-x,s9-z)>1)throw Error('jump');
   if(locked)max=Math.max(max,Math.hypot(o9-start.x,s9-start.z));
   const state=H('travel-progress').textContent.split(' · ')[0];seen.add(state);
   if(i===179)waited=__mzAuto.active;
  }
  return {waited,max,ticks,seen:[...seen],end:this.status()};
 }finally{__mzCanMove=original;}
};

window.seatProbe={
 approach(kind){
  const valid=a=>__mzRideModel(a)===kind&&(kind!=='scooter'||a.cycleType<4);
  const actors=[...__mzCyclists.actors,...dxt].map(row=>row.actor).filter(valid);
  for(const a of actors.slice(0,120)){
   const p=a.position??a.sample(a.clock);
   if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z)||!cityBounds(p.x,p.z,1))continue;
   __mzBusExit(p.x+1.9,p.z,p.heading);window.qa.tick(1);
   for(const nearby of z9.wasNear.filter(valid)){
    const q=nearby.position;
    if(!q||q.speed<.2||!Number.isFinite(q.heading)||Math.abs(q.y-K(q.x,q.z))>.6)continue;
    for(const offset of [1.6,-1.6,2.9,-2.9]){
     const x=q.x+offset*Math.cos(q.heading),z=q.z-offset*Math.sin(q.heading);
     if(!__mzSafeStreetPose([x,z,q.heading,0]))continue;
     __mzBusExit(x,z,q.heading);window.qa.tick(1);
     const car=__mzRideOptions(7)[0];
     if(car?.actor===nearby)return {kind:car.model,key:car.key};
    }
   }
  }
  return {count:actors.length,near:z9.wasNear.map(a=>__mzRideModel(a)).slice(0,8),kind,sample:actors[0]?.clock};
 },
 status(){
  const p=__mzHitch?.read(),h=__mzHitch;
  return {model:h?.model,key:h?.key,first:__mzFirstPerson,open:h?.openSeat,
   back:p&&(p.x-_7.position.x)*Math.sin(c9)+(p.z-_7.position.z)*Math.cos(c9),y:p&&_7.position.y-p.y,rider:h?.actor?.cycleType,
   x:o9,z:s9,cluster:__mzCabin?.reading,offset:p&&Math.hypot(o9-p.x,s9-p.z)};
 }
};
window.altitudeTest=(h,x,z,stationaryFrames=0)=>{
 const p=S9.flightSound;
 if(h!==null)Object.assign(p,{ground:false,pitch:0,bank:0,altitude:h,speed:75,climb:0,heading:Math.PI,x,z,brake:false});
 // A stationary sample holds the aircraft at the same mapped location while the streamed tiles settle.
 for(let i=0;i<stationaryFrames;i++){
   window.qa.tick(1,false);Object.assign(p,{x,z,altitude:h,heading:Math.PI,speed:75,pitch:0,bank:0,climb:0});
 }
 const old=v7.render,vis=U.children.map(c=>c.visible);
 let result;
 try{
  v7.render=function(scene,camera){
   const lens=camera.projectionMatrix.elements;
   const y=camera.position.y;
   const width=(y-K(p.x,p.z))*2/lens[0];
   const street=scene.children.filter(o=>o.parent===U);
   const value=old.call(v7,scene,camera);
   result={tiles:p.airTiles,extra:p.airHouses,outer:p.airRoads,h:p.altitude,y,width,pitch:camera.getWorldDirection(new N()).y,fov:camera.fov,far:camera.far,
    cover:street.includes(__mzCover?.root),shared:street.length,roads:street.filter(i=>i.userData.streetSurface).length,
    terrain:scene.children.filter(i=>i.renderOrder===-30&&U.children.some(o=>o.geometry===i.geometry)).length,calls:v7.info.render.calls,triangles:v7.info.render.triangles};
   return value;
  };
  window.qa.tick(1,true);
 }finally{v7.render=old;}
 const changed=vis.flatMap((flag,i)=>U.children[i]?.visible===flag?[]:[U.children[i]?.name]);
 return {...result,changed:changed.length,changedObjects:changed};
};
window.mzCitySnapshot=()=>({solids:Z.filter(r=>r.length>3&&(J7.get(r)??0)>1.8),boxes:G.filter(row=>row[4]>2&&row[2]>2&&row[3]>2),sites:__mzRoadSigns.sites,points:Object.entries(e9).filter(([k,v])=>Array.isArray(v)).map(([k,v])=>[k,...v.slice(0,2)])});
window.mzInfillCheck=()=>{
 const fill=__mzFill,nav=__mzNavigation,segments=nav.segments.filter(s=>s.way.startsWith('fill-'));
 const points=[],failures={},seen=new Set(),obstacles={},ball=new H9.Ball(1.18);
 const quaternion={x:0,y:0,z:0,w:1};
 for(const seg of segments){
  const a=nav.nodes[seg.a],b=nav.nodes[seg.b],n=Math.ceil(seg.len/5);
  for(let i=0;i<=n;i++){
   const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n;
   const level=Il(x,z,0);
   const reason=__mzSiteBlocked(x,z,level,true)?'site':B9.intersectionWithShape({x,y:level+1,z},quaternion,ball)?'collider':null;
   if(reason)obstacles[seg.way]=[x,z,reason,seg.name];
   if(fill.blocked(x,z,0,true)||!cityBounds(x,z,1)||!Number.isFinite(Il(x,z,0))){
    failures[seg.way]=[x,z];break;
   }
  }
  if(!seen.has(seg.name)&&seg.name!=='支路'&&zOk(a)){
   seen.add(seg.name);points.push([seg.name,a.x,a.z,seg.way]);
  }
 }
 function zOk(a){return a.z< -3500&&a.x> -1350&&a.x<5200}
 return {roads:segments.length,houses:fill.houses.length,signs:fill.signs.length,water:fill.water.length,points,failures,obstacles,sites:fill.sites.map(([x,z,yaw,name])=>[name,__mzSiteBlocked(x,z,0),!!B9.intersectionWithShape({x,y:1,z},quaternion,ball)]),
  decks:fill.transport.decks.filter(([k])=>fill.transport.access[k]).map(([k,n,,,,p])=>[k,n,p.filter(([x,z,y])=>Math.abs(Il(x,z,y)-y)>.45).length]),
  extras:fill.transit?.stats};
};
window.infillPose=(x,z,h)=>{
 o9=x;s9=z;c9=h;__mzWalkYaw=h;__mzCamYaw=h;__mzSurvey.arrive(x,z);window.qa.tick(35);return window.qa.state();
};
window.transitAudit=()=>{
 const m=__mzFill.transit,root=U.children.find(o=>o.userData.infillTransit);
 const {train,ships,decks,access}=__mzFill.transport;
 const out={};
 for(const [tag,name,p] of [['train',train[0][0],train[0][1]],['ship','南淝河 · 货船',ships[0]]]){
  const [x,z]=p[Math.floor(p.length/2)];
  const pos=t=>{
   m.update(x,z,2500,t,true);
   const obj=root.children.find(o=>o.visible&&o.name===name);
   const v=(tag==='train'?obj?.children[0]:obj)?.position;
   return v?.toArray();
  };
  const a=pos(1),b=pos(2);out[tag]=a&&b&&Math.hypot(...a.map((v,i)=>b[i]-v));
 }
 let under=0,ok=0;
 for(const [k,,,,,p] of decks)if(access[k]){
  for(const [x,z,h] of p)if(h>3){
   under++;
   if(m.deckLevel(x,z,0,.65)==null||m.deckLevel(x,z,0,.65)<1)ok++;
  }
 }
 out.grade=[ok,under];
 out.links=__mzFill.sites.map(([x,z])=>!!__mzNavigation.route({x,z},{x:0,z:100}));
 m.update(o9,s9,0,vxt/1000,false);
 return out;
};
window.reachSnapshot=()=>{
 const {nodes,segments}=__mzNavigation;
 return {origin:[o9,s9,w9,__mzDriveMode(),e9.mall],destinations:[...__mzAtlas.all.values()].filter(x=>x.coords).map(p=>[p.key,p.text,...p.coords.slice(0,2)]),
 nodes:nodes.map(n=>[n.x,n.z]),edges:segments.map(s=>{
  const a=nodes[s.a],b=nodes[s.b],n=Math.ceil(s.len/8);
  let safe=true;
  for(let j=0;j<=n;j++){
   const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n;
   if(!__mzStreetBounds(x,z,V9.radius)){safe=false;break;}
  }
  return [s.a,s.b,s.name,s.way,s.type,s.forward,s.backward,safe];
 })};
};
window.houses={
 count:()=>__mzBuildings?.count,
 state(){return {pos:[o9,s9],room:S9?.visit?.name,in:S9?.mode,walk:S9?.position,choice:__mzStreetChoices()[0]?.prompt,action:S9?.prompt,cash:__mzDispatch.state.cash};},
 common(){const targets=__mzBuildings.search('住宅',{x:o9,z:s9});return targets.find(d=>d.levels>1&&d.width>4);},
 check(){
 const out=[];
 for(let i=0;i<7;i++){
 const door=__mzBuildings.search(['住宅','商店','办公楼','教学楼','仓库','酒店','门诊'][i],{x:o9,z:s9}).find(d=>d.kind===i);
 if(!door)continue;
 const room=buildingRoom(__mzTHREE,__mzNeighborhoods.materials,door,__mzPerson,__mzDispatch);
 out.push([room.mode,room.prompt]);room.dispose();
 }
 return out;
 }
};
window.viewCheck=()=>({label:H('camMode').textContent,street:__mzStreetFirst(),indoor:!!__mzInsideView(),first:__mzIndoorFirst,visible:P9.visible,metro:!!E9?.active,place:w9,seat:!!__mzBench});
window.viewBench=()=>__mzSit(o9,s9,__mzWalkYaw);
window.streetCamera=()=>({bus:__mzBus.aboard,first:__mzStreetFirst(),bike:__mzBike.riding,dist:Math.hypot(o9-_7.position.x,s9-_7.position.z),label:H('camMode').textContent});
window.roomTV=()=>{
 const panel=S9?.scene?.getObjectByName('201 · 直播电视屏幕');
 return {visible:panel?.visible,version:panel?.material.map.version,sitting:S9?.location?.onSofa,pos:S9?.position,open:!!document.querySelector('#home-tv[open]')};
};
window.flats={
 async layout(unit,floor,index){
  const {suiteInfo,suitePlan}=await import('./building-plan.js');
  const entry=S9.visit;
  return suitePlan(entry,suiteInfo(entry,unit,floor,index));
 },
 go(kind=0){
  qbt();const key=['住宅','商店','办公楼','教学楼','仓库','酒店','门诊'][kind];
  const list=__mzBuildings.search(key,{x:0,z:-360}).filter(e=>e.kind===kind);
  const door=list.find(e=>e.size===3&&e.levels>1)??list.find(e=>e.levels>1)??list[0];
  __mzUseStreet({door,ready:true});window.qa.tick(2);
  return [door.name,door.levels,door.size,door.spec?S9.detail:null];
 },
 walk(tx,tz,yaw){
  for(let i=0;i<116;i++){
   const [x,z,a]=S9.position;
   if(Math.hypot(tx-x,tz-z)<.105)break;
   S9.orbit((a-Math.atan2(tx-x,tz-z))/.005,0);m9.add('KeyW');window.qa.tick(1);m9.delete('KeyW');
   if(Math.hypot(x-S9.position[0],z-S9.position[1])<.001)break;
  }
  S9.orbit((S9.position[2]-yaw)/.005,0);
  window.qa.tick(2);return window.houses.state();
 },
 roundedEntrance(){
  return __mzBuildings.nearby(-766.6,-2768.28).some(d=>d.seed===2653397274);
 }
};
window.roadAudit=async()=>{
 const {gardenBarriers}=await import('./road-clearance.js');
 const encroach=[];
 const grid=gardenBarriers(),visited=new Set(),count={},hits={},cases=[],examples={},plan=__mzGardens.plan;
 function track(p,type,w,l){
  if(p.bridge)return;
  if(__mzFill.shopWall(p.x,p.z,w))encroach.push([p.x,p.z,w,type]);
  const X=Math.floor(p.x/48),Z=Math.floor(p.z/48);
  for(let i=X-1;i<=X+1;i++)for(let j=Z-1;j<=Z+1;j++){
   const key=i+','+j;
   if(visited.has(key))continue;visited.add(key);
   for(const bed of plan.cell(i,j)){grid.add(bed);examples[bed.kind]??=bed;}
  }
  count[type]=(count[type]??0)+1;
  if(grid.blocks({...p,halfWidth:w,halfLength:l},0)){
   hits[type]=(hits[type]??0)+1;
   if(cases.length<8)cases.push([type,+p.x.toFixed(1),+p.z.toFixed(1),p.name]);
  }
 }
 const {crossingPose}=await import('./intersection-life.js');
 for(const site of __mzRoadSigns.junctions.sites)for(const arm of site.arms){
   if(!(arm.paint&1))continue;
   for(let k=0;k<4;k++)for(let t=0;t<136;t+=.8)
     track(crossingPose(site,arm,t,k),'crossing',.30,.34);
 }
 for(const run of __mzStreetLife.paths)for(let t=-run.half;t<=run.half;t+=1.3)
  track({x:run.x+t*run.sin,z:run.z+t*run.cos,heading:run.yaw},'family',.62,.42);
 for(const {path} of __mzSwanStreets.runs)for(const [x,z] of path)track({x,z,heading:0},'foot',.3,.3);
 for(const {actor} of __mzCyclists.actors)for(let t=0;t<92;t+=1.45)track(actor.sample(t),'bike',.31,.89);
 for(const {course,bus} of __mzBus.lines)if(course.at)
  for(let d=0;d<course.total;d+=2)track(course.at(d),'bus',bus.halfWidth,bus.halfLength);
 const rnd=Math.random;
 let seed=399;
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 try{
  const nav=__mzNavigation;
  for(let k=0;k<nav.segments.length;k+=Math.ceil(nav.segments.length/115)){
   const s=nav.segments[k],a=nav.nodes[s.forward?s.a:s.b],b=nav.nodes[s.forward?s.b:s.a];
   const route=__mzRoaming.create({x:(a.x+b.x)/2,z:(a.z+b.z)/2,heading:Math.atan2(b.x-a.x,b.z-a.z)});
   if(route)for(let d=5;d<620;d+=1.6)track(route.at(d),'car',1.02,2.24);
  }
 }finally{Math.random=rnd;}
 const blocked={};
 for(const [kind,p] of Object.entries(examples)){
  __mzGardens.update(p.x,p.z,false,true);
  const car={...p,halfWidth:1.02,halfLength:2.15};
  blocked[kind]=[__mzGardens.blocks(car,0),__mzGardens.blocks(car,5),__mzGardens.blocks(car,-4)];
 }
 return {cells:visited.size,count,hits,cases,blocked,encroach};
};
window.speedCheck={
 read(){return {pos:[o9,s9],actual:__mzActualSpeed,velocity:u9,hud:H('mode').textContent,digital:+H('speed-val').textContent,cluster:__mzCabin?.reading,guide:__mzDispatch.course?.title,auto:__mzAuto?.course?.title}},
 road(){
  const {segments,nodes}=__mzNavigation;
  const list=segments.filter(s=>s.len>330&&['primary','trunk','secondary','tertiary','motorway','unclassified','residential'].includes(s.type)).sort((a,b)=>b.len-a.len);
  for(const s of list){
   const A=nodes[s.forward?s.a:s.b],B=nodes[s.forward?s.b:s.a],h=Math.atan2(B.x-A.x,B.z-A.z);
   const x=A.x+Math.sin(h)*15,z=A.z+Math.cos(h)*15;
   if(!cityBounds(x,z,5)||!cityBounds(B.x,B.z,5)||Math.abs(Il(x,z,0))>.5)continue;
   __mzGardens.update(x,z,false,true);
   let clear=true;
   for(let d=0;d<=312;d+=1.5)if(__mzCanMove(x+Math.sin(h)*d,z+Math.cos(h)*d,h,null)===null){clear=false;break;}
   if(!clear)continue;
   o9=x;s9=z;a9=0;c9=h;u9=0;__mzResetView(h,.01);window.qa.tick(3);
   return [s.name,s.len,x,z,h];
  }
  return ['none',list.length];
 },
 guide(){__mzDispatch.navigate(__mzAtlas.all.get('southNorthSquare'));window.qa.tick(12,true);return this.read()},
 run(){
  const errors=[];let max=0;
  for(let i=0;i<155;i++){
   const x=o9,z=s9;window.qa.tick(1);
   const km=Math.round(Math.hypot(o9-x,s9-z)*72);
   if(+H('speed-val').textContent!==km||!H('mode').textContent.includes(' '+km+' km/h'))errors.push([i,km,+H('speed-val').textContent]);
   max=Math.max(max,km);
   if(km>=200)break;
  }
  window.qa.tick(1,true);return {max,errors:errors.slice(0,3),end:this.read()};
 }
};
window.approachTarget=key=>__mzAtlas.all.get(key).coords;
window.driveImpactCheck=()=>{
 const road=speedCheck.road(),old=z9.wasNear,list=impacts.walkers;
 if(road[0]==='none')throw Error('no test road');
 const viewer={x:o9,z:s9,heading:c9,y:K(o9,s9)+a9,driving:true,...Cy};
 const point=d=>({x:o9+Math.sin(c9)*d,z:s9+Math.cos(c9)*d,heading:c9,y:viewer.y});
 const sample=(type,v)=>{
   const a=type==='person',bike=type==='bike',len=bike?.85:2.15;
   const p={...point(Cy.halfLength+(a?.36:len)+.38),halfWidth:bike?.36:.95,halfLength:len,radius:.36,speed:0};
   const key={position:p,streetVehicle:{userData:{trafficBody:type}}};
   if(bike)key.cycleType=0;
   z9.wasNear=a?[]:[key];list.length=0;
   if(a)list.push({key,p});
   const probe=point(2.74);
   u9=v;
   const blocked=__mzCheckDriveStep(probe.x,probe.z,c9,viewer,true)===null;
   const speed=u9;
   const pos=()=>{
     impacts.frame(.05,viewer,__mzShiftValid);
     impacts.vehicle(key,'position');const delta=taxiDistance(p,key.position);
     impacts.reset('position');
     return delta;
   };
   let dist=0;
   for(let j=0;j<10;j++)dist=pos();
   viewer.driving=false;
   let end=0;
   for(let j=0;j<48;j++)end=pos();
   viewer.driving=true;
   return {type,v,blocked,dist,end,speed};
 };
 const results=[sample('sedan',4),sample('sedan',22),sample('truck',22),sample('bike',22),sample('person',22)];
 z9.wasNear=old;list.length=0;u9=0;
 return results;
};
window.realImpact=()=>{
 const captures=[],orig=impacts.hit,apply=impacts.vehicle;
 let struck,delta=0;
 impacts.hit=(id,p,model,...args)=>{
   const yes=orig(id,p,model,...args);
   if(yes){struck=id;captures.push([model,Math.round(args[1])]);}
   return yes;
 };
 impacts.vehicle=(id,k,batch)=>{
   const old=id[k];apply(id,k,batch);
   if(struck===id&&old&&id[k])delta=Math.max(delta,taxiDistance(old,id[k]));
 };
 try{
  for(const actor of z9.wasNear.slice()){
   const p=actor.position;
   if(!p||!__mzRideModel(actor)||actor.taken||Math.abs(p.y-K(p.x,p.z))>1)continue;
   const dist=p.halfLength+Cy.halfLength+.28,x=p.x-dist*Math.sin(p.heading),z=p.z-dist*Math.cos(p.heading);
   if(__mzCanMove(x,z,p.heading,null)===null)continue;
   o9=x;s9=z;a9=0;c9=p.heading;u9=20;
   window.qa.tick(1);
   if(captures.length){
    const slowed=u9;window.qa.tick(8,true);
    return {captures,delta,slowed};
   }
  }
  return {captures,delta};
 }finally{impacts.hit=orig;impacts.vehicle=apply;}
};
window.venueQA={
 list:()=>[...new Set(__mzBuildings.venues.map(d=>d.spec))],
 enter(type){
  qbt();
  const door=__mzBuildings.venues.find(d=>d.spec===type);
  __mzBusExit(...door.coords);
  __mzUseStreet({door,ready:true});window.qa.tick(2);
  return {type,x:6.32+door.size*.36,d:9+door.size*.36,detail:S9.detail};
 },
 test(type){
  const {x,d,detail}=this.enter(type),z=d-3.63,s=detail.startsWith('右')?1:-1;
  const move=(x,z,a=Math.PI)=>flats.walk(x,z,a);
  const msg=()=>S9?.prompt;
  const use=()=>{gxt();window.qa.tick(2)};
  const marks=[];
  move(0,z+1);move(s*3.7,z+1);marks.push(msg());use();
  move(0,z+1);move(0,z);move(-s*(x-1.31),z,-s*Math.PI/2);marks.push(msg());use();marks.push(S9.mode);
  move(0,20,0);marks.push(msg());use();
  move(0,z);move(0,-1.8);marks.push(msg());use();window.qa.tick(9);
  marks.push(msg()??w9);
  if(!S9)return marks;
  if(['stadium','pool','arcade'].includes(type))window.qa.tick(320);
  if(S9.detail?.startsWith('体验中'))use();
  move(0,d-.58,0);marks.push(msg());use();
  if(C9)marks.push('STUCK');
  return marks;
 }
};
window.campusQA=async()=>{
 const {streets}=__mzCampusRoads,network=__mzNavigation;
 const ids=new Set(),edges=new Set(),links=new Map();
 const isYard=id=>String(id).startsWith('yard-');
 for(const s of network.segments){
   if(isYard(s.way)){
    edges.add(s.way);
    for(const [a,b] of [[s.a,s.b],[s.b,s.a]]){
     if(!links.has(a))links.set(a,[]);
     links.get(a).push(b);
    }
   }else{ids.add(s.a);ids.add(s.b);}
 }
 const queue=[...ids].filter(i=>links.has(i));
 const count=queue.length;
 for(const i of queue)for(const j of links.get(i)??[])if(!ids.has(j)){ids.add(j);queue.push(j);}
 const orphan=[...links.keys()].filter(i=>!ids.has(i));
 // The north and south gates retract as the vehicle approaches. Test the
 // actual opening sequence separately from the permanent obstacle scan.
 const gardens=__mzGardens.plan,{gardenBarriers}=await import('./road-clearance.js');
 const grid=gardenBarriers(),checked=new Set(),bad=new Set(),trees=new Set(),samples=[];
 let km=0,points=0,green=0;
 for(const [,id,name,,,a] of streets){
  for(let i=1;i<a.length;i++){
   const [x,z]=a[i-1],dx=a[i][0]-x,dz=a[i][1]-z,len=Math.hypot(dx,dz),n=Math.ceil(len/1.08),h=Math.atan2(dx,dz);
   km+=len/1000;
   for(let j=0;j<=n;j++){
    const X=x+dx*j/n,Z=z+dz*j/n;
    const A=Math.floor(X/48),B=Math.floor(Z/48);
    for(let b=A-1;b<=A+1;b++)for(let c=B-1;c<=B+1;c++){
     const k=b*8192+c;if(checked.has(k))continue;checked.add(k);
     for(const bed of gardens.cell(b,c))grid.add(bed);
    }
    if(grid.blocks({x:X,z:Z,heading:h,halfLength:2.22,halfWidth:1.02},0))green++;
    if(__mzTrees().nearPlant(X,Z,1.37)&&!trees.has(id)){trees.add(id);samples.push(['tree',id,X,Z]);}
    if(name==='华地润园内部路'&&Z<-299&&X>639&&X<648)__mzLandmarks.update(X,Z,1,1,true,false,'sunny');
    if(__mzCanMove(X,Z,h,null)===null){if(!bad.has(id)&&bad.size<128){
      const nd=Il(X,Z,a9),y=K(X,Z)+nd,body=__mzPlayerBody(),q={x:X,z:Z,y,heading:h,...Cy};
      const hits={body:__mzBodyHit(X,Z,nd,h,body,null),
       traffic:__mzTraffic?.blocks(X,Z,y,h,d9,V9.radius,null,Cy),car:z9.blocksVehicle(q,null),edge:__mzOffRoadSolid(X,Z,h,nd),
       shop:__mzNeighborhoods?.blocks(X,Z,y,h,d9,V9.radius,Cy),parked:__mzParkedCarBlocks(q,null,d9),
       gate:__mzGateBlocks(X,Z,d9,h,body),site:__mzSiteBlocked(X,Z,nd,d9,body,h,null),
       taxi:__mzTaxiBlocksPlayer(X,Z,y,h,d9),roadside:__mzRoadsideBlocksPlayer(X,Z,y,h,d9)};
      samples.push([id,X,Z,Object.keys(hits).filter(k=>hits[k])]);}bad.add(id);}
    points++;
   }
  }
 }
 return {count,streets:streets.length,edges:edges.size,orphan:orphan.length,km,points,green,treeConflicts:trees.size,blocked:bad.size,samples};
};
window.testYard=(name)=>{
 const row=__mzCampusRoads.streets.find(([,,n,,,p])=>n===name&&p.length===2&&Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1])>42);
 const [[X,Z],[x,z]]=row[5],h=Math.atan2(X-x,Z-z);
 o9=x;s9=z;a9=0;c9=h;u9=0;__mzResetView(h,.01);window.qa.tick(5);
 m9.add('KeyW');
 const dist=()=>Math.hypot(o9-x,s9-z);
 try{for(let i=0;i<80&&dist()<26;i++)window.qa.tick(1);}finally{m9.delete('KeyW');}
 window.qa.tick(1,true);
 return [name,row[1],dist(),drive.status().mode];
};

window.baseCampusReady=()=>!__mzNavigation.segments.some(s=>String(s.way).startsWith('yard-'));
window.routeYard=async()=>{
 const {graph}=await fetch('./assets/campus.json').then(r=>r.json());
 const out=[];
 for(const type of ['hospital','school','home']){
  const [,seed,[p,[x,z]]]=graph.find(([t,,path])=>t===type&&path.length===2&&Math.hypot(path[0][0]-path[1][0],path[0][1]-path[1][1])>42);
  const door=__mzBuildings.search('',{x:p[0],z:p[1]}).find(d=>d.seed===seed);
  const h=Math.atan2(p[0]-x,p[1]-z);
  o9=x;s9=z;a9=0;c9=h;u9=0;__mzResetView(h,.01);window.qa.tick(5);
  __mzStartAuto(door);
  const active=__mzAuto.active,goal=__mzAuto.course?.points.at(-1),result=drive.run(1800);
  out.push({type,active,completed:!__mzAuto.active,stop:Math.hypot(o9-goal.x,s9-goal.z),bay:Math.hypot(o9-p[0],s9-p[1]),gap:Math.hypot(o9-door.x,s9-door.z),mode:result.status.mode,seed,p,door:door.coords,aim:[goal.x,goal.z,goal.way]});
  __mzStopAuto();
 }
 return out;
};
window.estateTest={
 network(){
  const {segments,nodes}=__mzNavigation,streets=__mzCampusRoads.streets.filter(r=>r[2]==='华地润园内部路');
  const estate=new Set(streets.map(r=>r[1])),links=new Map();
  for(const s of segments)if(estate.has(s.way)||String(s.way).startsWith('huadi-')){
   for(const [a,b] of [[s.a,s.b],[s.b,s.a]]){
    if(!links.has(a))links.set(a,[]);
    links.get(a).push(b);
   }
  }
  const q=new Set([links.keys().next().value]);
  for(const v of q)for(const n of links.get(v))q.add(n);
  const isolated=[...links.keys()].filter(v=>!q.has(v)).map(v=>[nodes[v].x,nodes[v].z]);
  const near=[];
  for(const r of __mzRunyuanEntries){
   const p=__mzAtlas.all.get(r.key);
   if(!p)throw Error(r.key);
   const a=__mzNavigation.nearby({x:p.coords[0],z:p.coords[1]},s=>estate.has(s.way)||String(s.way).startsWith('huadi-'))[0];
   near.push([r.number,+a.gap.toFixed(1)]);
  }
  return {streets:streets.length,nodes:links.size,isolated,near,door:e9.runyuanBlock3};
 },
 run(gate){
  __mzStopAuto();
  const [x,z,h]=[[634.6,-23.93,Math.PI],[643.15,-317.18,0],[437.8,-159.8,Math.PI*.5]][gate];
  o9=x;s9=z;a9=0;c9=h;u9=0;__mzResetView(h,.01);window.qa.tick(6);
  const start=drive.start('runyuanBlock3'),end=__mzAuto.course?.points.at(-1),route=__mzAuto.course?.points.map(p=>[Math.round(p.x),Math.round(p.z)]);
  const trip=drive.run(2600);
  const [X,Z]=e9.runyuanBlock3;
  return {gate,active:start.active,end,route,done:!trip.status.active,dist:Math.hypot(o9-X,s9-Z),pos:[o9,s9],last:trip.history.slice(-3)};
 },
 look(x,z,h){o9=x;s9=z;a9=0;c9=h;u9=0;__mzResetView(h,.01);window.qa.tick(6,true);},
 walk(){
   const start=drive.start('runyuanBlock3'),r=drive.run(600);
   const [X,Z]=e9.runyuanBlock3;
   return [start.mode,r.status.active,Math.hypot(o9-X,s9-Z),H('ride').textContent,__mzStreetChoices()[0]?.prompt];
 }
};
window.estateTest.hall=()=>S9?.location??null;
window.sectionProbe=(key,kind)=>{
 const {nearest}=gardenCheck.sample(key,kind);
 window.qa.tick(18);
 const tiles=__mzSections.root.children;
 let closest,dist=Infinity;
 for(const mesh of tiles){
  const a=mesh.geometry.attributes.position,idx=mesh.geometry.index;
  const group=mesh.geometry.groups.find(g=>g.materialIndex===0);
  if(!group)continue;
  for(let i=0;i<group.count;i+=6){
    const u=idx.getX(group.start+i);
    const x=(a.getX(u)+a.getX(u+2))/2,z=(a.getZ(u)+a.getZ(u+2))/2;
    const d=Math.hypot(x-o9,z-s9);
    if(d<dist){dist=d;closest=[x,z,Math.atan2(a.getX(u+3)-a.getX(u),a.getZ(u+3)-a.getZ(u))];}
  }
 }
 if(closest){__mzBusExit(...closest);__mzFirstPerson=true;Q=-.22;window.qa.tick(18);}
 return {nearest,tiles:tiles.length,closest};
};
window.rampView=(key,wide)=>{
 const row=__mzFill.transport.decks.find(r=>r[0]===key),p=row[5];
 const i=p.findIndex(([x,z,y],j)=>j&&y+p[j-1][2]>5&&Math.hypot(x-p[j-1][0],z-p[j-1][1])>10);
 const [x,z,y]=p[i-1],[X,Z,Y]=p[i],l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
 const a=(x+X)/2,b=(z+Z)/2,h=(y+Y)/2,g=K(a,b)+h;
 const near=level=>__mzNavigation.nearby({x:a,z:b,level,way:key})[0]?.gap??null;
 __mzBusExit(a,b,Math.atan2(dx,dz));a9=h;__mzFirstPerson=true;__mzSurvey.arrive(a,b);window.qa.tick(35,true);
 _7.position.set(a-dx*(wide?43:14)+(wide?dz*46:0),g+(wide?36:1.2),b-dz*(wide?43:14)-(wide?dx*46:0));
 _7.lookAt(a,g+(wide?0:3.4),b);v7.render(U,_7);
 return {h,deck:near(h),ground:near(0),stats:__mzFill.transit.stats};
};
window.junctionTest=async(style)=>{
 const junctions=__mzRoadSigns.junctions;
 const {crossingOccupied}=await import('./intersection-life.js');
 const counts={},lamps={},list=[];
 let signs=0,bikes=0,invalid=0;
 for(const site of junctions.sites){
  counts[site.style]=(counts[site.style]||0)+1;
  for(const arm of site.arms){
   const dirs=[...arm.exits].filter(([d,e])=>e.roadName);
   if(!arm.roadName||!site.arms.some(e=>e.axis!==arm.axis))invalid++;
   if(site.guide&&dirs.length)signs++;
   if(site.bike&&arm.paint&1)bikes++;
   if(site.style===style&&site.guide&&dirs.length>=2&&arm.paint&1)list.push({arm,site,score:dirs.length*3+Number(site.bike)*6+Number(Math.hypot(arm.x,arm.z)<1400)*2});
  }
 }
 for(const l of __mzStreetLighting.sites)if(l.form)lamps[l.form]=(lamps[l.form]||0)+1;
 const {site,arm}=list.sort((a,b)=>b.score-a.score)[0];
 const [x,z]=arm.at(0,13);
 __mzBusExit(x,z,arm.yaw+Math.PI);__mzFirstPerson=true;__mzSurvey.arrive(x,z);window.qa.tick(29,true);
 const [tx,tz]=arm.at(0,-5.5),y=K(x,z);
 const pose=d=>{const [x,z]=arm.at(0,2+d);return {x,z,y,heading:arm.yaw+Math.PI,halfLength:2}};
 const states=[];
 const frame=site.clock.frame(0),origin=-frame.elapsed;
 const lane=arm.lanes[Math.floor(arm.lanes.length/2)],dir=arm.exits.size===1?[...arm.exits.keys()][0]:
   lane==='reverse'?'left':lane==='left'||lane==='right'?lane:'straight';
 for(let t=0;t<frame.current.total;t++){
   const time=t+origin,read=site.clock.read(time,arm.axis,dir);
   if(read.state===2&&crossingOccupied(site,arm,time))throw Error('green with occupied crossing');
   states.push([read.state,junctions.stopsTraffic(time,pose(-.2),pose(.2)),junctions.stopsTraffic(time,{...pose(-.2),y:y+9},pose(.2))]);
 }
 junctions.update(x,z,false,origin+frame.current.bands[arm.axis][dir][0]+1);
 _7.position.set(x,y+1.7,z);_7.lookAt(tx,y+5.15,tz);v7.render(U,_7);
 return {counts,lamps,invalid,signs,bikes,states,id:site.id,road:arm.roadName,dirs:[...arm.exits].map(([d,o])=>[d,o.roadName])};
};
window.waitSignal=()=>{
 const sites=__mzRoadSigns.junctions.sites;
 for(const site of sites.filter(s=>s.bike)){
  const arm=site.arms.find(a=>a.cycleTrack&&a.paint&1&&a.exits.has('straight'));
  if(!arm)continue;
  const begin=arm.at(0,Cy.halfLength+.62),end=arm.at(0,-14);
  const p={x:begin[0],z:begin[1],bodyYaw:arm.yaw+Math.PI,speed:0,level:0,cycling:false};
  const dest={coords:end,text:'信号测试'};
  const net={route:(a,b)=>[a,b]};
  __mzAuto.start(p,dest,'car',net);
  const frame=site.clock.frame(0),origin=-frame.elapsed;
  const red=origin,green=origin+frame.current.bands[arm.axis].straight[0]+2;
  if(green-red<15){__mzAuto.stop();continue;}
  const waited=Array.from({length:250},(_,i)=>__mzAuto.tick({...p,t:red+i*.05},.05)?.speed);
  const status=drive.status(),move=__mzAuto.tick({...p,t:green},.05);
  __mzAuto.stop();
  if(!move?.speed)continue;
  const [x,z]=arm.at(arm.inbound/2+2.7,1.39),pose={x,z,y:K(x,z),cycling:true,halfLength:.84,heading:p.bodyYaw};
  const limit=(t,h)=>__mzRoadSigns.junctions.speedLimit(t,{...pose,y:pose.y+h});
  return [site.id,status.info,waited.every(s=>s===0),move.speed,limit(red,0)<.16,limit(green,0)>.16,limit(red,9)===Infinity];
 }
};

window.storeQA={
 list(){
  day.select(1);
  const all=__mzBuildings.stores('',{x:o9,z:s9}),shop=all.find(d=>!d.spec&&d.size>=1);
  return {count:all.length,street:__mzDoors.shops.length,shop,plans:__mzFill.districts.signals.length};
 },
 bag(){return __mzDispatch.state.cityLife.bag;},
 hour(n){day.select(n);}
};
window.fleetQA=()=>{
 const actors=__mzTraffic.cars,variants={},roles={};
 for(const c of actors){
  variants[c.model]=(variants[c.model]??0)+1;
  roles[c.role??'original']=(roles[c.role??'original']??0)+1;
 }
 // A distant vehicle advances its suspended clock on the first observation.
 // Follow the same vehicle after that tick, without changing its route or speed.
 const van=actors.find(c=>c.truck&&c.active&&!c.taken)??actors.find(c=>c.truck&&!c.taken);
 if(van){
   __mzBusExit(van.pose.x+5,van.pose.z,0);
   window.qa.tick(1);
   __mzBusExit(van.pose.x+5,van.pose.z,0);
 }
 return {variants,roles,bounds:[van?.pose.halfWidth,van?.pose.halfLength]};
};
window.truckQA=()=>__mzTraffic.visible.filter(c=>c.truck&&c.shell?.visible).map(c=>[c.shell.name,c.shell.userData.campaign,c.pose.speed]);

// Select a real, visible verge within streamed distance. Move only to the
// starting pose, then let keyboard / touch and the normal frame loop drive.
window.vergeTest={
 passing(){
  const rider={position:{x:214.4,z:-355.8,heading:-2.26,speed:0,y:K(214.4,-355.8)+.095,halfLength:.91,halfWidth:.33}};
  const car={position:{x:210.1,z:-358,heading:.79,speed:0,y:K(210.1,-358)+.095,halfLength:2.4624,halfWidth:1.0302}};
  const peek={...car.position,x:211.5,z:-356.6,heading:.93};
  const blocked=()=>Dy(peek,rider.position,.25);
  const before=blocked(),start=rider.position,clear=q=>!Dy(q,car.position,.25)&&__mzPassingSpace(q);
  for(let i=0;i<44;i++)yieldCycle(rider,[rider,car],.05,clear);
  const shift=Math.hypot(start.x-rider.position.x,start.z-rider.position.z),after=blocked();
  for(let i=0;i<48;i++)yieldCycle(rider,[rider],.05,clear);
  return {before,after,shift,returned:Math.hypot(start.x-rider.position.x,start.z-rider.position.z)<.01};
 },
 prepare(){
  const rows=[];
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
   for(const p of __mzGardens.plan.cell(Math.floor(o9/48)+i,Math.floor(s9/48)+j)){
    if(p.kind==='verge'&&p.length>=3.7&&Math.hypot(p.x-o9,p.z-s9)<118)rows.push(p);
   }
  }
  for(const p of rows.sort((a,b)=>b.width-a.width)){
   for(const sign of [1,-1]){
    const h=p.heading+sign*Math.PI/2,s=Math.sin(h),c=Math.cos(h);
    const at=d=>({x:p.x+d*s,z:p.z+d*c,heading:h,...Cy});
    if(!__mzGardens.planted(at(0),0)||__mzGroundUnderCar(at(-5).x,at(-5).z,h,0).cost>2)continue;
    let clear=true;
    for(let d=-5;d<=5;d+=.25){
     const q=at(d);
     if(__mzCanMove(q.x,q.z,h,null,true)===null||Math.abs(Il(q.x,q.z,0))>.2){clear=false;break;}
    }
    if(!clear||__mzCanMove(p.x,p.z,h,null,false)!==null)continue;
    const q=at(-5);
    o9=q.x;s9=q.z;a9=u9=0;c9=h;__mzResetView(h,.01);window.qa.tick(4);
    this.bed={x:p.x,z:p.z,s,c};
    return {kind:p.kind,street:p.street,heading:h,width:p.width,x:p.x,z:p.z};
   }
  }
  throw Error('No unoccupied verge near the car');
 },
 advance(){
  const {x,z,s,c}=this.bed;
  const surfaces=new Set();
  let peak=0,bob=0,progress=-5,sample,after=0;
  for(let i=0;i<165;i++){
   window.qa.tick(1);
   progress=(o9-x)*s+(s9-z)*c;
   const material=__mzChassis.surface;
   surfaces.add(material.cost);
   if(material.cost===40){
    sample=H('mode').textContent;
    bob=Math.max(bob,Math.abs(__mzChassis.bob));
    after=Math.abs(__mzActualSpeed);
   }else if(!sample)peak=Math.max(peak,Math.abs(__mzActualSpeed));
   if(progress>3.75)break;
  }
  return {progress,peak,bob,after,sample,types:[...surfaces],auto:__mzAuto.active};
 }
};

// Capture the camera passes in the disposable test page. Keep real draw calls.
window.rasterProbe={
  status(){
    const gl=v7.getContext(),c=v7.domElement;
    return {near:_7.near,pixels:[c.width,c.height],status:H('render-status').textContent,
     samples:gl.getParameter(gl.SAMPLES),display:gl.getContextAttributes().antialias};
  },
  cockpit(){
    const p=S9.flightSound,old=v7.render,layers=[];
    const pose={ground:false,pitch:0,bank:0,altitude:1800,speed:75,climb:0,heading:Math.PI,x:200,z:-270,brake:false};
    for(let i=0;i<22;i++){Object.assign(p,pose);window.qa.tick(1,false);}
    Object.assign(p,pose);
    try{
      v7.render=function(scene,camera){
       const out=old.call(v7,scene,camera);
       if(!v7.getRenderTarget())layers.push({near:camera.near,far:camera.far,clear:v7.autoClear,triangles:v7.info.render.triangles});
       return out;
      };
      window.qa.tick(1,true);
    }finally{v7.render=old;}
    return {error:v7.getContext().getError(),layers,auto:v7.autoClear};
  }
};

// Use real streamed dividers. Place the character once, then integrate every
// step through the regular keyboard, touch or automatic movement loop.
window.walkBedTest={
 prepare(kind){
  const rows=[];
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
   for(const p of __mzGardens.plan.cell(Math.floor(o9/48)+i,Math.floor(s9/48)+j)){
    if(p.kind===kind&&p.length>=2.5&&Math.hypot(p.x-o9,p.z-s9)<124)rows.push(p);
   }
  }
  for(const p of rows.sort((a,b)=>b.width-a.width||b.length-a.length)){
   const h=p.heading+Math.PI/2,s=Math.sin(h),c=Math.cos(h);
   const at=d=>({x:p.x+d*s,z:p.z+d*c,heading:h,walkRadius:.26,halfWidth:.26,halfLength:.26});
   const reach=p.width/2+2.55;
   if(!__mzGardenHit(p.x,p.z,h,0,null)||__mzGardenHit(p.x,p.z,h,0,null,true))continue;
   let ok=true;
   for(let d=-reach;d<=reach+.01;d+=.125){
    const q=at(d);
    if(__mzCanMove(q.x,q.z,h,null,true)===null||Math.abs(Il(q.x,q.z,0))>.2||__mzAtlas.waterAt(q.x,q.z)||
       Math.hypot(q.x-F9.position.x,q.z-F9.position.z)<3){ok=false;break;}
   }
   if(!ok||__mzGardenHit(at(-reach).x,at(-reach).z,h,0,null)||__mzGardenHit(at(reach).x,at(reach).z,h,0,null))continue;
   this.part={p,at,s,c,reach,h};
   this.start(-reach);
   return {street:p.street,kind,width:p.width,x:p.x,z:p.z,reach};
  }
  throw Error('No free '+kind+' among '+rows.length+' nearby sections');
 },
 start(d=-this.part.reach,reverse=false){
  const {at,h}=this.part,q=at(d);
  __mzBusExit(q.x,q.z,h+(reverse?Math.PI:0));window.qa.tick(3);
 },
 cross(reverse=false,auto=false){
  const {p,s,c,at,reach}=this.part;
  let before=0,inside=Infinity,after=0,progress=-reach,steps=0,wasInside=false,through=false,side=0;
  if(auto){
   const dest=at(reach);
   __mzStartAuto({text:'绿篱对面',coords:[dest.x,dest.z],exact:true,task:true});
   if(!__mzAuto.active)throw Error('Auto walk did not start');
  }
  for(;steps<(auto?420:120);steps++){
   window.qa.tick(1);
   progress=((o9-p.x)*s+(s9-p.z)*c)*(reverse?-1:1);
   side=Math.max(side,Math.abs((o9-p.x)*c-(s9-p.z)*s));
   if(progress<-p.width/2-.3)before=Math.max(before,u9);
   if(Math.abs(progress)<p.width/2&&__mzGardenHit(o9,s9,c9,a9,null)&&!__mzGardenHit(o9,s9,c9,a9,null,true)){
    wasInside=true;inside=Math.min(inside,u9);through||=__mzAuto.crossingBeds;
   }
   if(progress>p.width/2+.4)after=Math.max(after,u9);
   if(auto?!__mzAuto.active:progress>reach-.25)break;
  }
  return {progress,before,inside,after,side,steps,wasInside,through,active:__mzAuto.active,first:__mzFirstPerson};
 }
};

window.streetSurvey=()=>({
 shops:__mzDoors.shops.map(b=>[b.shop.x,b.shop.z,b.shop.yaw,b.shop.width,b.shop.type,b.theme.name,b.shop.district??'',b.shop.surveyedTheme!=null]),
 signals:__mzRoadSigns.junctions.sites.flatMap(site=>site.arms.map(arm=>[arm.x,arm.z])),
 stands:__mzCycles.sites.map(p=>[p.x,p.z,p.count]),lines:__mzStreetLife.paths.map(r=>[r.x,r.z,r.yaw,r.half]),
 stops:__mzBus.tour.map(r=>r.spawn.slice(0,2))
});
window.streetRefresh={
 matches(d){
  const near={x:d.x,z:d.z};
  return [d.name,d.hint,d.tenant.items[0].name].map(term=>__mzBuildings.stores(term,near).find(b=>b.key===d.key)?.tenant.name);
 },
 shops(query=''){
  day.select(1);
  return __mzBuildings.stores(query,{x:o9,z:s9}).filter(d=>d.bay);
 },
 async audit(){
  const rows=await fetch(new URL('./assets/blocks.json',import.meta.url)).then(r=>r.json());
  const good=[],failed=[];this.runs=new Map();
  let count=0,found=0,lobbies=0;
  for(const r of rows)if(r[14]){
   if(!r[4])lobbies++;
   this.runs.set(r[0],r[14]);
   for(const q of r[14]){
    count++;
    const [x,z,h]=q;
    const wall=__mzLandmarks.blocks(x,z,h,false)||__mzGateBlocks(x,z,false);
    const safe=__mzSafeStreetPose([x,z,h,0]);
    const tree=__mzTrees().nearPlant(x,z,.54);
    const valid=__mzBuildings.nearby(x,z).some(b=>b.bay&&!b.arcade&&b.parent===r[0]&&b.x===x&&b.z===z);
    if(valid)found++;
    if(!safe||wall||tree||!valid)failed.push([r[0],...q,+safe,+wall,+tree,+valid]);
    else if(r[14].length>=4&&r[4]===0)good.push(q);
   }
  }
  const strips=__mzFill.districts.arcades;
  const bad=[],trees=__mzTrees(),traffic=await roadAudit(),crowd=new Map(),old=streetSurvey().shops;
  const key=(x,z)=>Math.floor(x/16)*10000+Math.floor(z/16);
  for(const p of traffic.encroach){
   const k=key(p[0],p[1]);
   if(!crowd.has(k))crowd.set(k,[]);
   crowd.get(k).push(p);
  }
  let units=0,indexed=0;
  const addresses=new Set(),signs=new Map();
  for(const [id,road,zone,depth,doors] of strips)for(const q of doors){
   units++;
   const [x,z,h,w]=q,s=Math.sin(h),c=Math.cos(h),trouble=[];
   const valid=__mzBuildings.nearby(x,z).find(b=>b.arcade&&b.parent===id&&b.x===x&&b.z===z);
   if(!signs.has(id))signs.set(id,new Set());
   const names=signs.get(id);
   if(valid&&names.has(valid.tenant.name))trouble.push('repeated sign');
   if(valid)names.add(valid.tenant.name);
   if(valid&&valid.zone===['mixed','home','business'][zone]&&valid.hint.endsWith(' '+valid.unit)&&!addresses.has(valid.hint)){
    addresses.add(valid.hint);indexed++;
   }
   if(!__mzSafeStreetPose([x,z,h,0])||!__mzSafeStreetPose([x+s*.95,z+c*.95,h,0])||__mzLandmarks.blocks(x,z,h,false)||__mzGateBlocks(x,z,false))trouble.push('door');
   if(trees.nearPlant(x,z,.65))trouble.push('tree');
   if(!__mzFill.shopWall(x-s*2.2,z-c*2.2)||__mzFill.shopWall(x,z,.49)||!__mzFill.blocked(x-s*2.2,z-c*2.2,0,true))trouble.push('shell');
   // Check the footprint against the actual base world, ignoring its own new shell.
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const u=i*w/3,v=-1.22-depth*(.5+j/3);
    const X=x+c*u+s*v,Z=z-s*u+c*v;
    if(trees.nearPlant(X,Z,Math.hypot(depth,w)/6+.16))trouble.push('canopy');
    if(!__mzStreetBounds(X,Z,1)||__mzAtlas.waterAt(X,Z)||Math.abs(Il(X,Z,0))>.52)trouble.push('site');
    if(B9.intersectionWithShape({x:X,y:1,z:Z},{x:0,y:0,z:0,w:1},__mzFootProbe))trouble.push('object');
   }
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const [X,Z,r,type] of crowd.get(key(x,z)+10000*a+b)??[]){
    if(Math.abs((X-x)*c-(Z-z)*s)<w/2+r+.1&&Math.abs((X-x)*s+(Z-z)*c+1.22+depth/2)<depth/2+r+.1)trouble.push(type);
   }
   if(trouble.length)bad.push([id,...q,...new Set(trouble)]);
  }
  this.stand=strips.filter(r=>r[4].length>=5&&r[1]!=='支路').sort((a,b)=>Math.hypot(...a[4][0].slice(0,2))-Math.hypot(...b[4][0].slice(0,2)));
  this.long=rows.filter(r=>r[14]?.length>9&&!r[4]).sort((a,b)=>Math.hypot(a[1],a[2])-Math.hypot(b[1],b[2]));
  this.shared=rows.filter(r=>r[13]<0&&!r[10]&&r[7]>=3.2);
  const stock={original:old.length,refit:__mzDoors.shops.filter(b=>b.shop.refit).length,ordinary:old.filter(q=>q[4]==='infill'&&!q[6]&&!q[7]).length,shared:this.shared.length,
    blocked:old.filter(([x,z])=>__mzFill.shopWall(x,z,.48)).length,
    lobby:rows.filter(r=>__mzFill.shopWall(r[1],r[2],.48)).length};
  const check=__mzSections.crossings,layout=roadLayout(__mzFlyover.zones,__mzTaxiMap.roadDetails,Sl);
  let wet=0,off=0,green=0;
  const cells=new Map(),hits=[];
  function overlaps(p,b){
   const s=Math.sin(b.heading),c=Math.cos(b.heading),dx=b.x-p.x,dz=b.z-p.z;
   const len=b.length/2,w=b.width/2;
   const aligned=Math.abs(s*p.s+c*p.c),cross=Math.abs(c*p.s-s*p.c);
   const x=p.w/2+1.42,z=p.w>=9?1.93:p.w>=6?1.67:1.48;
   return Math.abs(dx*p.s+dz*p.c)<z+len*aligned+w*cross&&Math.abs(dx*p.c-dz*p.s)<x+w*aligned+len*cross&&
     Math.abs(dx*s+dz*c)<len+z*aligned+x*cross&&Math.abs(dx*c-dz*s)<w+x*aligned+z*cross;
  }
  for(const p of check){
   for(let j=-2;j<=2;j++){
    const x=p.x+.22*j*p.w*p.c,z=p.z-.22*j*p.w*p.s;
    if(__mzAtlas.waterAt(x,z))wet++;
    if(!layout.roadway(x,z,p.yaw,0))off++;
   }
   // A bed in a neighbouring tile can extend over the seam into the approach.
   let blocked=false;
   for(let i=Math.floor((p.x-34)/48);i<=Math.floor((p.x+34)/48);i++)for(let j=Math.floor((p.z-34)/48);j<=Math.floor((p.z+34)/48);j++){
     const k=i*8192+j;if(!cells.has(k))cells.set(k,__mzGardens.plan.cell(i,j));
     if(cells.get(k).some(b=>overlaps(p,b)))blocked=true;
   }
   if(blocked){green++;if(hits.length<5)hits.push([p.x,p.z]);}
  }
  this.good=good.sort((p,q)=>Math.hypot(p[0],p[1])-Math.hypot(q[0],q[1]));
  return {count,found,lobbies,failed,units,indexed,bad,stock,addresses:addresses.size,traffic:traffic.count,contacts:traffic.encroach.length,bodies:__mzFill.arcadeBodies,wet,off,green,hits,walks:check.length,ready:__mzBuildings.windowsReady,first:this.good.slice(0,5)};
 },
 async show(type,i=0){
  day.select(1);let eye,h,pitch;
  if(type==='paired'){
   eye=i.slice(0,3);pitch=i[3];
  }else if(type==='arcade'||type==='long'){
   const a=type==='arcade'?this.stand[i][4]:this.long[i][14];
   const h=a[0][2],s=Math.sin(h),c=Math.cos(h);
   const [x,z]=[...a].sort((p,q)=>(q[0]-p[0])*c-(q[1]-p[1])*s)[0];
   eye=[x+s*7.7+c*2.05,z+c*7.7-s*2.05,h+Math.PI+.81];pitch=.045;
  }else if(type==='shared'){
   const [,x,z,h]=this.shared[i],s=Math.sin(h),c=Math.cos(h);
   eye=[x+s*6+c*2,z+c*6-s*2,h+Math.PI+.31];pitch=.055;
  }else if(type==='ordinary'){
   const {x,z,yaw:h}=__mzDoors.shops.filter(b=>b.shop.refit)[i].shop,s=Math.sin(h),c=Math.cos(h);
   eye=[x+s*5+c*2,z+c*5-s*2,h+Math.PI+.37];pitch=.055;
  }else if(type==='row'){
   const q=this.runs.get(i).at(-1),[x,z,h]=q,s=Math.sin(h),c=Math.cos(h);
   eye=[x+s*8+c*2,z+c*8-s*2,h+Math.PI+.77];pitch=.041;
  }else if(type==='roses'){
   const [x,z]=[-2738,-364];
   const beds=[];
   for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++)beds.push(...__mzGardens.plan.cell(Math.floor(x/48)+a,Math.floor(z/48)+b));
   const p=beds.filter(r=>r.street==='繁华大道'&&(r.kind==='verge'||r.kind==='median')).sort((a,b)=>b.width-a.width||b.length-a.length)[i];
   const s=Math.sin(p.heading),c=Math.cos(p.heading);
   eye=[p.x-s*2.6+c*2.1,p.z-c*2.6-s*2.1,p.heading-.53];pitch=-.26;
  }else if(type==='walks'){
   const c=__mzSections.crossings.slice().filter(r=>r.w>=6).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[i];
   const {x,z,s,c:a}=c;
   eye=[x-6.7*s+3.7*a,z-6.7*a-3.7*s,Math.atan2(6.7*s-3.7*a,6.7*a+3.7*s)];pitch=-.19;
  }else{
   const [x,z,h]=this.good[i],s=Math.sin(h),c=Math.cos(h);
   eye=[x+s*6+c*4.5,z+c*6-s*4.5,h+Math.PI+.46];pitch=.04;
  }
  __mzBusExit(...eye);__mzSurvey.arrive(o9,s9);__mzFirstPerson=true;Q=pitch;
  window.qa.tick(35);
  await new Promise(resolve=>setTimeout(resolve,220));
  window.qa.tick(3,true);return {eye,draw:v7.info.render.calls,tris:v7.info.render.triangles};
 }
};
// Exercise the real physics, navigation and streaming layers. Only the initial
// pose is seeded. No teleporting or suppressed obstacles while a test runs.
window.outerCheck={
 place(row,offset=14){
  const [name,x,z,X,Z,way]=row,h=Math.atan2(X-x,Z-z);
  __mzStopAuto();m9.clear();day.select(1);
  o9=x+Math.sin(h)*offset;s9=z+Math.cos(h)*offset;c9=h;a9=u9=0;
  __mzSurvey.arrive(o9,s9);__mzResetView(h,-.085);window.qa.tick(24,true);
  return this.read();
 },
 read(){
  return {...drive.status(),level:a9,stream:__mzFill.stream.stats,buildings:__mzBuildings?.count,
   inside:__mzStreetBounds(o9,s9,1.15),surface:__mzTerrain(o9,s9,a9).label,
   obstacle:__mzSiteBlocked(o9,s9,a9,true)};
 },
 go(row,distance=78){
  const [name,x,z,X,Z,way]=row,h=Math.atan2(X-x,Z-z);
  const to=[x+Math.sin(h)*distance,z+Math.cos(h)*distance,h,0];
  const item={key:'qa-'+way,text:name+' · 路边',roadPoint:{way},coords:to};
  __mzStartAuto(item);
  const s=this.read(),q=[];
  for(let i=0;i<450&&__mzAuto.active;i++){
   const a=o9,b=s9;window.qa.tick(1);
   if(Math.hypot(a-o9,b-s9)>1.6)throw Error('unexpected position jump');
   if(i%60===0)q.push([Math.round(o9),Math.round(s9),Math.round(u9*3.6),H('travel-progress').innerText]);
  }
  return [name,s.active,__mzAuto.active,Math.hypot(o9-to[0],s9-to[1]),q];
 }
};
window.outerApproach=(x,z)=>{
 const row=__mzFill.outer.roads.find(r=>r[1].startsWith('approach-')&&Math.hypot(r[5][0][0]-x,r[5][0][1]-z)<5);
 const [,way,name,,,points]=row,a=points[0],b=points[1],h=Math.atan2(b[0]-a[0],b[1]-a[1]);
 const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
 outerCheck.place([name,...a,...b,way],12);
 const [X,Z]=points.at(-1),u=points.at(-2);
 const yaw=Math.atan2(X-u[0],Z-u[1]);
 const target=[X-13*Math.sin(yaw),Z-13*Math.cos(yaw),yaw,0];
 const item={key:'qa-'+way,text:name,roadPoint:{way},coords:target};
 __mzStartAuto(item);
 const started=__mzAuto.active,log=[];
 for(let i=0;i<2200&&__mzAuto.active;i++){
  window.qa.tick(1);
  if(i%320===0)log.push([Math.round(o9),Math.round(s9),Math.round(u9*3.6),H('travel-progress').innerText]);
  if(i>=960&&log.at(-2)[0]===log.at(-1)[0]&&log.at(-2)[1]===log.at(-1)[1])break;
 }
 window.qa.tick(1,true);
 return {way,started,running:__mzAuto.active,gap:Math.hypot(o9-target[0],s9-target[1]),log};
};

// Operate the production vehicle pool and controls. Only the showroom
// camera, neutral floor and inventory reads are supplied by this probe.
window.rosterQA={
 async borrow(measure){
  const style=dxt.find(r=>r.actor.profile.form==='pickup').vehicle.userData.trafficLook;
  const before=F9.userData.profile.form;
  __mzGame.selectStreetCar(style);const borrow=await measure();
  __mzGame.selectStreetCar(null);const after=await measure();
  return {before,borrow,expected:style.plate,after};
 },
 async scan(){
  const {campaign,printMap,campaigns}=await import('./fleet-art.js');
  const totals={},ads=new Set(),seen=[],shapes={},issues=[];
  const take=(s,group)=>{
    if(!s)return;
    const d=totals[group]??={};
    d[s.form]=(d[s.form]??0)+1;
    if(s.style[0]===0)ads.add(campaign(s.plate));
  };
  for(const {vehicle:v,actor} of dxt){
    const s=v.userData.profile;take(s,'main');
    if(s&&s.plate!==actor.profile?.plate)issues.push('plate');
    if(!['truck','bus'].includes(s.model))continue;
    const near=v.children[0],far=v.getObjectByName('远景车体');
    const sizes=[near,far].map(m=>{
      const g=m.geometry;g.computeBoundingBox();
      if(!g.attributes.coat||!m.material.defines?.MZ_COATING)issues.push('unpainted '+s.form);
      const shader={uniforms:{},vertexShader:'',fragmentShader:''};m.material.onBeforeCompile(shader,v7);
      if(shader.uniforms.mzPrintParams?.value[0]!==campaign(s.plate))issues.push('mismatch '+s.form);
      return [g.attributes.position.count,g.boundingBox.max.y];
    });
    if(Math.abs(sizes[0][1]-sizes[1][1])>.29)issues.push('height '+s.form);
    shapes[s.form]=sizes;
    seen.push([s.form,s.title,s.model,s.plate,s.style[0]===0?campaigns[campaign(s.plate)][0]:s.scheme]);
  }
  for(const car of __mzTraffic.cars)take(car.profile,'district');
  const im=printMap.value.image;
  return {totals,seen,shapes,issues,brands:[...ads].sort((a,b)=>a-b),atlas:[im.width,im.height],lost:v7.getContext().isContextLost()};
 },
 init(){
  const T=__mzTHREE,stage=this.stage=new T.Scene();
  stage.background=new T.Color(0xc1cdd2);stage.environment=U.environment;
  stage.add(new T.HemisphereLight(0xfff9f4,0xb7c9d9,1.6));
  const sun=new T.DirectionalLight(0xffedd5,2.3);sun.position.set(15,26,18);stage.add(sun);
  const floor=new T.Mesh(new T.PlaneGeometry(140,140),new T.MeshStandardMaterial({color:0x7c888f}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-.002;stage.add(floor);
  this.px=v7.getPixelRatio();this.w=v7.domElement.width/this.px;this.h=v7.domElement.height/this.px;
  v7.setSize(1080/this.px,540/this.px,false);
 },
 inspect(){
  const s=F9.userData.profile,box=F9.userData.collisionBody,body=F9.children.find(c=>c.visible&&c.name.startsWith('座驾 · '));
  const b=new __mzTHREE.Box3().setFromObject(body,true);
  const canopy=body.children.find(c=>c.visible&&c.name.endsWith(' · 乘员舱'));
  return {form:s.form,title:s.title,plate:s.plate,box,top:b.max.y*F9.scale.y,canopy:canopy?.geometry.attributes.position.count,base:body.getObjectByName('body_shell').geometry.attributes.position.count};
 },
 photo(form,side=1,far=false){
   const stage=this.stage,truck=form&&dxt.find(({actor})=>actor.profile.form===form)?.vehicle;
   if(form&&!truck)throw Error('no vehicle '+form);
   const src=truck||F9,rig=src.userData.profile?.trailer;
   const reset=rig&&src.children[0].visible;
   if(rig)src.userData.detail(far?90000:0,false);
   const root=src.clone(true);
   root.position.set(0,0,0);root.rotation.set(0,0,0);root.visible=true;
   if(rig){
     src.userData.detail(reset?0:90000,false);
     const pivot=root.getObjectByName('牵引销');
     pivot.rotation.y=0;
     root.position.z=4.94;
     if(side===3){
       // Photograph the solver midway round a 12 m test bend.
       let p;
       for(let i=0;i<=72;i++){
         const h=i/64;
         p=haulPose({x:12*(1-Math.cos(h)),z:12*Math.sin(h),heading:h,y:0,speed:7},p,rig);
       }
       pivot.rotation.y=p.trailer.heading-p.heading;
       root.rotation.y=-pivot.rotation.y;
     }
   }
   if(truck&&!rig){
     root.scale.setScalar(1);
     for(const m of root.children)m.visible=far?m.name==='远景车体':m.name!=='远景车体';
   }
   if(!truck){
     const shadow=__mzCarShadow.clone();
     shadow.position.set(0,.012,0);shadow.rotation.set(0,0,0);shadow.visible=true;
     root.add(shadow);
   }
   stage.add(root);
   const bus=src.userData.profile.model==='bus';
   const cam=_7.clone(),range=rig?20.67:bus?15.8:truck?9.55:6.23;
   cam.fov=26;cam.aspect=2;cam.updateProjectionMatrix();
   cam.position.set(side*range,rig?6.53:truck?(bus?4.4:3.48):2.124,(side===1?.486:-.513)*range);cam.lookAt(0,rig?1.97:bus?1.54:truck?1.49:.894,0);
   if(rig&&side===1&&form==='freightSemi'){
     cam.position.set(15.85,5.97,13.41);cam.lookAt(.88,2.17,.89);
   }
   if(rig&&side===3){
     cam.position.set(17.8,8.34,8.92);cam.lookAt(.09,1.928,.77);
   }
   if(rig&&side===2){
     cam.position.set(7.95,3.659,15.326);cam.lookAt(0,1.959,6.13);
   }
   try{v7.render(stage,cam);return v7.domElement.toDataURL('image/jpeg',.94).split(',')[1];}
   finally{stage.remove(root)}
 },
 finish(){
  v7.setSize(this.w,this.h,false);this.stage=null;
  return v7.getContext().getError();
 }
};

window.haulQA={
 verify(){
   const results=[];
   for(const {actor,vehicle} of dxt.filter(e=>e.actor.profile.trailer)){
     const d=vehicle.userData,len=actor.profile.trailer,pivot=vehicle.getObjectByName('牵引销');
     const wheels=part=>part.children.filter(m=>m.name==='钢圈与轮胎');
     const issues=[];
     if(wheels(vehicle).length!==3||wheels(pivot).length!==3)issues.push('axle count');
     if(actor.size.halfLength!==3.46)issues.push('tractor size');
     const near=vehicle.children[0].visible,prior=pivot.rotation.y;
     for(const far of [true,false]){
       if(!!d.detail(far?15000:0,false)===far)issues.push('detail');
       for(const name of ['半挂车厢','远景挂厢']){
         const body=pivot.getObjectByName(name),shader={uniforms:{},vertexShader:'',fragmentShader:''};
         if(body.visible!==(name==='远景挂厢'?far:!far))issues.push('disappeared');
         body.material.onBeforeCompile(shader,v7);
         if(shader.uniforms.mzPrintParams?.value[0]!==d.campaign||
           shader.uniforms.mzWrapShape?.value[0]!==len/2)issues.push('livery');
       }
     }
     d.detail(near?0:15000,false);
     let previous,max=0,pinError=0,steps=0;
     for(let i=-60;i<240;i++){
       const yaw=Math.min(Math.PI/2,Math.max(0,i/64));
       const extra=Math.max(0,i/64-Math.PI/2)*12;
       const pose={x:12*(1-Math.cos(yaw))+extra,z:12*Math.sin(yaw)+Math.min(i,0)*.1875,heading:yaw,y:0,speed:7,...actor.size};
       const p=haulPose(pose,previous,len),t=p.trailer;
       d.articulate(p);
       const angle=p.heading+pivot.rotation.y;
       const gap=len/2-1.28,off=1.91;
       const error=Math.hypot(p.x-off*Math.sin(p.heading)-gap*Math.sin(angle)-t.x,
         p.z-off*Math.cos(p.heading)-gap*Math.cos(angle)-t.z);
       pinError=Math.max(error,pinError);max=Math.max(max,Math.abs(pivot.rotation.y));
       const q={x:t.x-4*Math.sin(angle),z:t.z-4*Math.cos(angle),y:0,heading:angle,halfWidth:.3,halfLength:.41,radius:.28};
       const outside={...q,x:q.x+2.3*Math.cos(angle),z:q.z-2.3*Math.sin(angle)};
       if(!Dy(p,q)||!Dy(q,p)||!Oy(p,q)||!__mzVehicleHits(p,q,null)||Dy(p,outside)||Oy(p,outside)||Dy(p,{...q,y:8})){
         issues.push('contact '+i);break;
       }
       previous=p;steps++;
     }
     results.push({form:actor.profile.form,road:actor.originRoad,steps,pinError,max,end:Math.abs(pivot.rotation.y),issues});
     pivot.rotation.y=prior;
   }
   return results;
 },
 find(){
   const samples=[];
   for(const {actor} of dxt.filter(e=>e.actor.profile.trailer)){
     const q=actor.sample(z9.latestTime);
     __mzBusExit(q.x+8,q.z,q.heading);window.qa.tick(5);
     for(let i=0;i<14;i++){
       const p=actor.position;
       if(p?.trailer&&p.speed>.8&&Math.abs(p.y-K(p.x,p.z))<1){
         for(const dist of [-3.56,3.56]){
           const x=p.x+dist*Math.cos(p.heading),z=p.z-dist*Math.sin(p.heading);
           if(!__mzSafeStreetPose([x,z,0,0]))continue;
           __mzBusExit(x,z,p.heading);window.qa.tick(1);
           if(__mzRideOptions(7)[0]?.actor===actor)return {key:actor.routeId,form:actor.profile.form,road:p.name};
         }
       }
       if(i===0)samples.push([q.x,q.z,q.name,p?.speed,p?.y]);
       window.qa.tick(8);
     }
   }
   return {samples};
 },
 track(){
   const actor=__mzHitch?.actor;
   if(!actor?.profile.trailer)throw Error('failed to board rig');
   const vehicle=actor.streetVehicle,pivot=vehicle.getObjectByName('牵引销');
   let metres=0,drift=0,max=0;
   for(let i=0;i<300;i++){
     const p=actor.position;window.qa.tick(1);
     if(!actor.position?.trailer||__mzHitch?.actor!==actor)throw Error('lost rig');
     const t=actor.position.trailer;
     metres+=Math.hypot(actor.position.x-p.x,actor.position.z-p.z);
     drift=Math.max(drift,Math.abs(__mzWrap(t.heading-actor.position.heading-pivot.rotation.y)));
     max=Math.max(max,Math.abs(pivot.rotation.y));
   }
   return {metres,drift,max};
 }
};

// Exercise both directions of the parking LOD switch with real loaded assets.
window.checkParkingModels=async()=>{
 const saved=[o9,s9,f9],failures=[];
 await Promise.all(['sedan','suv'].map(model=>__mzLoadAsset('car-'+model)));
 const draw=()=>__mzDrawNearbyCars(.016,0,false);
 try{
  f9=false;
  for(const {proxy,pose,style} of __mzParkingBays){
   o9=pose.x;s9=pose.z;draw();
   await Promise.resolve();
   draw();
   const cars=U.children.filter(v=>v.visible&&v.name==='主城区 · 近景车辆'&&v.userData.plateLabel===style.plate);
   if(proxy.visible||cars.length!==1||!cars[0].getObjectByName('body_shell')||
      style.color==null||!style.plate||cars[0].position.distanceTo(proxy.position)>.01||
      cars[0].rotation.y!==pose.heading)failures.push([style.id,'near']);
   o9+=100;draw();
   if(!proxy.visible||cars.some(v=>v.visible))failures.push([style.id,'far']);
  }
 }finally{[o9,s9,f9]=saved;draw();}
 const T=__mzTHREE,m=__mzNeighborhoods.materials;
 const room=garageRoom(T,m,{key:'parkingMallB',name:'正大广场'},new T.Group());
 async function count(scene){
  await new Promise(resolve=>setTimeout(resolve,0));
  let cars=0;
  scene.traverseVisible(o=>{if(o.name==='地库停放车辆'&&o.getObjectByName('body_shell'))cars++;});
  return cars;
 }
 room.start();
 const indoor=[await count(room.scene)];
 const annex=new T.Scene();
 m.parkCars(annex,Array.from({length:4},(_,i)=>({x:i*4,y:0,z:0,heading:0,site:123,suv:i%2,color:0xcc4422})));
 indoor.push(await count(annex));
 room.start();indoor.push(await count(room.scene));
 return {total:__mzParkingBays.length,failures,indoor};
};
