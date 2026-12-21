import {roadLanes,laneSplit} from '../roads/street-navigation.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {bridgeMaterial} from '../roads/bridge-details.js';
import {rollingStock,railClass,runConsist,trainKinds} from '../transit/rolling-stock.js';
import {hefeiNorthHsrPair} from '../transit/hefei-north-hsr-pair.js';
import {hefeiXinLixinService,prepareLixinStock} from '../transit/hefei-xin-lixin-service.js';
import {hefeiTaodongWestService,prepareTaodongWestStock} from '../transit/hefei-taodong-west-service.js';
import {feidongYunhewanFreight,prepareFeidongYunhewanStock,feidongFirstView} from '../transit/hefei-feidong-yunhewan-freight.js';
import {taohuadianFreight,prepareTaohuadianStock} from '../transit/hefei-taohuadian-freight.js';
import {hefeiChanganjiPassenger,prepareChanganjiPassengerStock} from '../transit/hefei-changanji-passenger.js';
import {linePose,paiheRailKey,paiheRailProfile,paiheRailWay} from '../landmarks/hub-kit.js';
import {vessel} from '../vehicles/ship-model.js';
import {airliner} from '../airport/airport-aircraft.js';
import {laneLoop} from '../landmarks/swan/swan-mobility.js';

export function infillFleet(routes,nav,details,bridges){
 return routes.flatMap(({name,anchors})=>{
  const course=laneLoop(nav,anchors,details,false,bridges);
  return course?[{course,name,spacing:155,pace:8.7}]:[];
 });
}
function course(points){
 const distances=[0];
 for(let i=1;i<points.length;i++)distances.push(distances.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
 function at(d){
  let i=1,r=points.length-1;
  while(i<r){const m=(i+r)>>1;if(distances[m]<d)i=m+1;else r=m;}
  const [x,z,y=0]=points[i-1],[X,Z,Y=0]=points[i],len=distances[i]-distances[i-1]||1;
  const t=Math.max(0,Math.min(1,(d-distances[i-1])/len));
  return [x+(X-x)*t,z+(Z-z)*t,y+(Y-y)*t,Math.atan2(X-x,Z-z),-Math.atan2(Y-y,len)];
 }
 return {length:distances.at(-1),at};
}
export function installTransit({T,materials,changanjiStreetView},world,data,ground,clearPier,regional){
 const root=new T.Group();root.name='合肥 · 高架、铁路与航运';root.userData.infillTransit=true;world.add(root);
 const concrete=bridgeMaterial(T,'concrete'),asphalt=bridgeMaterial(T,'asphalt');
 const stats=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,Object.keys(v).length]));
 const yards=(regional?.stations??[]).filter(s=>s.major).map(s=>{
  const [X,Z,yaw]=s.center,c=Math.cos(yaw),b=Math.sin(yaw);
  const low=s.portals?.[3]?.[0]??-300,high=s.portals?.at(-1)?.[0]??300;
  return (x,z)=>{
   const u=(x-X)*c-(z-Z)*b,v=(x-X)*b+(z-Z)*c;
   return Math.abs(u)<144&&v>low-12&&v<high+12;
  };
 });
 const tiles=new Map(),roads=new Map(),bucket=(x,z)=>x*4096+z,cell=x=>Math.floor(x/48);
 function tile(x,z){
  const i=Math.floor(x/800),j=Math.floor(z/800),id=bucket(i,j);
  if(!tiles.has(id))tiles.set(id,{x:i*800+400,z:j*800+400,lines:[],piers:[],pads:[]});
  return tiles.get(id);
 }
 stats.ramps=0;stats.rampSigns=0;stats.omittedPiers=0;
 function line(pts,width,type,drive=false,road){
  for(let i=1;i<pts.length;i++){
   const [x,z,y=0]=pts[i-1],[X,Z,Y=0]=pts[i],dx=X-x,dz=Z-z,d2=dx*dx+dz*dz;
   if(d2<.01)continue;
   const item={x,z,y,dx,dz,dy:Y-y,d2,width,type,road};
   tile(x+dx/2,z+dz/2).lines.push(item);
   if(!drive)continue;
   for(let a=cell(Math.min(x,X)-width);a<=cell(Math.max(x,X)+width);a++)
    for(let b=cell(Math.min(z,Z)-width);b<=cell(Math.max(z,Z)+width);b++){
     const id=bucket(a,b);
     if(!roads.has(id))roads.set(id,[]);
     roads.get(id).push(item);
    }
  }
 }
 for(const [key,name,kind,w,,pts] of data.decks){
  const tags=data.access[key],ramp=kind.endsWith('_link');
  if(ramp&&tags)stats.ramps++;
  const lanes=roadLanes(tags,w);
  const dir=tags?.oneway==='-1'?-1:['yes','1','true'].includes(tags?.oneway)?1:0;
  line(pts,w,'road',!!tags,{ramp,lanes,split:laneSplit(tags,lanes),dir,tunnel:tags?.tunnel==='yes'});
 }
 const paihe=paiheRailProfile(regional?.stations?.find(s=>s.key===paiheRailKey),data.rail,ground,linePose);
 for(const [j,[id,,,pts]] of data.rail.entries()){
  const type=regional?.trackTypes[j]??'p';
  line(paihe&&String(id)===paiheRailWay?paihe.points:pts,3.65,'rail',false,{type});
 }
 for(const [j,[,w,pts]] of data.rivers.entries()){
  const mask=regional?.riverMask?.[j];
  for(let i=1;i<pts.length;i++){
   if(mask?.[i-1]==='1')continue;
   const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/36));
   line(Array.from({length:n+1},(_,m)=>a.map((c,h)=>c+(b[h]-c)*m/n)),w,'river');
  }
 }
 for(const p of data.piers){
  if(clearPier&&!clearPier(p[0],p[1])){stats.omittedPiers++;continue;}
  tile(...p).piers.push(p);
 }
 for(const p of data.pads)tile(...p).pads.push(p);
 function deckLevel(a,b,level,reach){
  const list=roads.get(bucket(cell(a),cell(b)));
  if(!list)return;
  let best=Infinity,value;
  for(const {x,z,y,dx,dz,dy,d2,width} of list){
   const t=Math.min(1,Math.max(0,((a-x)*dx+(b-z)*dz)/d2));
   const gap=(a-x-t*dx)**2+(b-z-t*dz)**2,h=y+t*dy;
   if(gap>(width*.5)**2||Math.abs(h-level)>reach||gap>=best)continue;
   value=h;best=gap;
  }
  return value;
 }
 // Compare the camera with the same deck thickness and tunnel cross section
 // used by build(). A street below a flyover remains clear of the slab.
 function cameraBlocked(a,b,height,radius){
  const list=roads.get(bucket(cell(a),cell(b)));
  if(!list)return false;
  for(const {x,z,y,dx,dz,dy,d2,width,road} of list){
   const length=Math.sqrt(d2),t=((a-x)*dx+(b-z)*dz)/d2;
   if(t*length< -radius-.21||(t-1)*length>radius+.21)continue;
   const side=Math.abs((a-x)*dz-(b-z)*dx)/length-width/2;
   if(side>radius+.3)continue;
   const above=height-y-t*dy;
   if(above>=-1.03-radius&&above<=radius&&side<=radius)return true;
   const level=y+dy*.5;
   if(road.tunnel){
    if(level< -5.1&&Math.abs(above-5.28)<=.18+radius)return true;
    if(above>=-radius&&above<=Math.min(5.3,Math.max(0,-level)+.64)+radius&&side>=-.04-radius)return true;
   }else if(level>1&&side>=-.18-radius&&above>=-radius&&above<=.75+radius)return true;
  }
  return false;
 }
 function build(t){
  const group=new T.Group(),k=landmarkKit(T,materials,group,()=>0);
  for(const {x,z,y,dx,dz,dy,d2,width:w,type,road} of t.lines){
   const a=x+dx/2,b=z+dz/2,base=ground(x,z),rise=dy+ground(x+dx,z+dz)-base;
   const l=Math.sqrt(d2),angle=Math.atan2(dx,dz),slope=-Math.atan2(rise,l);
   const h=base+y+rise/2,len=Math.hypot(l,rise);
   const strip=(offset,up,width,height,color,finish,depth=len+.18)=>{
    const args=[a+offset*dz/l,h+up,b-offset*dx/l,width,height,depth,color,angle,slope];
    if(finish)k.finishBox(finish,...args);else k.box(...args);
   };
   if(type==='river'){strip(0,-.22,w,.22,'#547e8a',null,len+w*.27);continue;}
   const track=type==='rail';
   strip(0,-.59,w,.88,'#b3afa4',concrete);
   strip(0,-.09,w,.18,track?'#928a7b':'#575953',asphalt);
   for(const side of [-1,1]){
    if(track){
     strip(side*.72,.115,.105,.19,'#57575a');
     strip(side*1.68,.055,.16,.16,'#bfbbac');
    }else{
     strip(side*(w/2-.33),.012,.13,.022,'#ede8d9');
     if(y+dy/2>1)strip(side*(w/2-.09),.37,.18,.76,'#c3c0b5',concrete);
    }
   }
   if(track){
    const high=road.type==='e',metro=road.type==='m',ballast=high?'#c1c2bf':'#675951';
    const yard=yards.some(inside=>inside(a,b));
    const count=Math.ceil(len/(yard?.66:high?1.28:1.5));
    for(let j=0;j<count;j++){
     const f=(j+.5)/count;k.box(x+dx*f,base+y+rise*f+.048,z+dz*f,2.61,.118,.29,ballast,angle,slope);
    }
    if(high&&y>2.5)for(const s of [-1,1])strip(1.79*s,.53,.065,1,'#9baebb');
    if(!metro){
     strip(0,5.86,.052,.061,'#4e5049');
     if(yard){
      strip(0,6.36,.031,.033,'#49473e');
      for(const s of [-1,1])strip(s*.72,.218,.094,.024,'#b7bcb7');
      const n=Math.ceil(len/9.2);
      for(let j=0;j<n;j++){
       const f=(j+.5)/n;
       k.box(x+dx*f,base+y+rise*f+6.1,z+dz*f,.021,.51,.022,'#554d40');
      }
     }
     const step=high?49:58,coord=(Math.abs(dx)>Math.abs(dz)?x:z),delta=Math.abs(dx)>Math.abs(dz)?dx:dz;
     const start=delta>0?Math.ceil(coord/step):Math.floor(coord/step);
     for(let j=start;;j+=Math.sign(delta)){
      const f=(j*step-coord)/delta;if(f>=1)break;
      const u=x+dx*f,v=z+dz*f,Y=base+y+rise*f;
      if(yards.some(inside=>inside(u,v)))continue;
      k.box(u+dz/l*2.21,Y+3.43,v-dx/l*2.21,.21,6.86,.22,'#809096',angle);
      k.box(u+dz/l*.84,Y+6.21,v-dx/l*.84,3.15,.123,.127,'#9eaaa6',angle);
      k.box(u,Y+6,v,.072,.35,.084,'#333d45');
     }
    }
    continue;
   }
   if(road.tunnel){
    const depth=Math.max(0,-y-dy*.5),wall=Math.min(5.3,depth+.64);
    for(const side of [-1,1]){
     strip(side*(w/2+.12),wall/2,.32,wall,'#a6aba6',concrete,len+.42);
     strip(side*(w/2-.06),.27,.16,.16,'#d8c793');
     if(depth>2)strip(side*(w/2-.08),1.67,.12,.22,'#3c8e8b');
     if(depth>4.8)strip(side*(w/2-.43),4.88,.22,.12,'#ffffea',null,len*.67);
    }
    if(depth>5.1)strip(0,5.28,w+.58,.36,'#979e9b',concrete,len+.4);
   }
   for(let j=1;j<road.lanes;j++){
    const centre=j===road.split;
    const count=centre?1:Math.ceil(len/12);
    for(let i=0;i<count;i++){
     const offset=w*(j/road.lanes-.5),f=(i+.5)/count;
     k.box(x+dx*f+offset*dz/l,base+y+rise*f+.019,z+dz*f-offset*dx/l,.136,.025,
      centre?len:Math.min(4.2,len/count*.52),centre?'#ebc758':'#f3efd9',angle,slope);
    }
   }
   if(road.ramp&&y+dy*.5>1){
    for(const side of [-1,1])strip(side*(w*.5-.09),.82,.16,.095,'#e9e2ba',null);

   }
  }
  for(const [a,b,h] of t.piers)k.finishBox(concrete,a,ground(a,b)+h/2-.75,b,1.72,h-.4,1.72,'#b3afa4');
  for(const [a,b,d] of t.pads){
   const y=ground(a,b)+.1;
   k.cyl(a,y,b,d,.2,d,'#587369');
   for(const s of [-1,1])k.box(a+s*d*.15,y+.11,b,d*.07,.04,d*.55,'#efeacf');
   k.box(a,y+.11,b,d*.34,.04,d*.08,'#efeacf');
  }
  k.finish();root.add(group);return group;
 }
 const actors=[...data.train.map(([name,p])=>({name,path:linePose(p),train:true,kind:railClass(name)})),...data.ships.map(p=>({path:course(p)}))];
 // Keep the original seven slots and all ship phases exact.
 const northHsr=hefeiNorthHsrPair(data,linePose);
 if(northHsr){actors.push(northHsr);stats.train++;}
 const lixin=hefeiXinLixinService(data,linePose);
 stats.railShuttles=lixin?1:0;
 let lixinStock,lixinLamps,lixinUnavailable=false;
 const taodong=hefeiTaodongWestService(data,regional,linePose,ground);
 stats.taodongWest=taodong?1:0;
 let westStock,westLamps,lastWestDistance,westUnavailable=false;
 const tileIDs=taodong?.trackTiles.map(([x,z])=>bucket(Math.floor(x/800),Math.floor(z/800)));
 const feidong=feidongYunhewanFreight(data,regional,linePose,ground);
 stats.feidongFreight=feidong?1:0;
 let containerStock,containerLamps,lastContainerDistance,containerUnavailable=false;
 const containerTile=feidong?.railTile.map(x=>Math.floor(x/800));
 const containerTileID=containerTile&&bucket(...containerTile);
 const firstFeidongView=feidong&&feidongFirstView(T,world,root,feidong.outside,phase=>{
  showContainers(phase);
  // Three's scene has already updated matrices but has not projected its
  // objects or rendered shadows yet. First visible frame uses the real pose.
  containerStock?.root.updateMatrixWorld(true);
 });
 function showContainers({d,reverse}){
  if(!containerStock){
   containerStock=rollingStock({T,materials},root,'freight',feidong.stockId,feidong.cars);
   containerLamps=prepareFeidongYunhewanStock({T,materials},containerStock);
   if(!containerLamps){
    root.remove(containerStock.root);containerStock.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
    containerStock.dispose();containerStock=null;containerUnavailable=true;stats.feidongFreight=0;
   }
  }
  if(containerStock){
   containerStock.root.visible=true;containerLamps(reverse);
   if(d!==lastContainerDistance){lastContainerDistance=d;runConsist(containerStock,feidong.path,d,ground);}
  }
 }

 const taohua=taohuadianFreight(data,regional,linePose,ground);
 stats.taohuadianFreight=taohua?1:0;
 let tankStock,tankLamps,lastTankDistance,tankUnavailable=false;
 const tankTile=taohua&&bucket(...taohua.railTile.map(x=>Math.floor(x/800)));
 const firstTankView=taohua&&feidongFirstView(T,world,root,taohua.outside,phase=>{
  showTanks(phase);tankStock?.root.updateMatrixWorld(true);
 });
 function showTanks({d,reverse}){
  if(!tankStock){
   tankStock=rollingStock({T,materials},root,'freight',taohua.stockId,taohua.cars);
   tankLamps=prepareTaohuadianStock({T,materials},tankStock);
   if(!tankLamps){
    root.remove(tankStock.root);tankStock.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
    tankStock.dispose();tankStock=null;tankUnavailable=true;stats.taohuadianFreight=0;
   }
  }
  if(tankStock){
   tankStock.root.visible=true;tankLamps(reverse);
   if(d!==lastTankDistance){lastTankDistance=d;runConsist(tankStock,taohua.path,d,ground);}
  }
 }
 const changanji=hefeiChanganjiPassenger(data,regional,linePose,ground);
 stats.changanjiPassenger=changanji?1:0;
 let ningxiStock,ningxiLamps,lastNingxiDistance,ningxiPhase,ningxiUnavailable=false;
 const ningxiTile=changanji&&bucket(...changanji.railTile.map(x=>Math.floor(x/800)));
 const firstNingxiView=changanji&&feidongFirstView(T,world,root,camera=>
  changanjiStreetView?.(camera)===true&&changanji.outside(camera,ningxiPhase),phase=>{
   showNingxi(phase);ningxiStock?.root.updateMatrixWorld(true);
 });
 function showNingxi({d,reverse}){
  if(!ningxiStock){
   ningxiStock=rollingStock({T,materials},root,'express',changanji.stockId,changanji.cars);
   ningxiLamps=prepareChanganjiPassengerStock({T,materials},ningxiStock);
   if(!ningxiLamps){
    root.remove(ningxiStock.root);ningxiStock.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
    ningxiStock.dispose();ningxiStock=null;ningxiUnavailable=true;stats.changanjiPassenger=0;
   }
  }
  if(ningxiStock){
   ningxiStock.root.visible=true;ningxiLamps(reverse);
   if(d!==lastNingxiDistance){lastNingxiDistance=d;runConsist(ningxiStock,changanji.path,d,ground);}
  }
 }

 let plane,lastX=Infinity,lastZ=Infinity,lastRange=0,queue=[],live=new Set();
 function update(x,z,alt,time,flight){
  const range=flight?Math.min(5700,3000+500*Math.floor(alt/500)):1380;
  root.visible=true;
  if((x-lastX)**2+(z-lastZ)**2>140**2||range!==lastRange){
   lastX=x;lastZ=z;lastRange=range;queue=[];
   for(const t of tiles.values()){
    t.distance=Math.hypot(x-t.x,z-t.z);
    if(t.group)t.group.visible=t.distance<range;
    else if(t.distance<range)queue.push(t);
   }
   queue.sort((a,b)=>b.distance-a.distance);
   for(const t of live)if(t.distance>range+1800){
    root.remove(t.group);for(const child of t.group.children){
     if(child.isInstancedMesh)child.dispose();
     else {child.material.map?.dispose();child.material.dispose();}
    }
    t.group=null;live.delete(t);
   }
  }
  for(let i=0;i<(flight?4:1)&&queue.length;i++){
   const t=queue.pop();t.group=build(t);live.add(t);
  }
  stats.tiles=live.size;
  actors.forEach((actor,i)=>{
   const {path,train,kind}=actor;
   if(train){
    const d=actor.headAt?.(time)??(time*trainKinds[kind][2]+path.length*(.25+i*.137))%(path.length+145);
    const [a,b]=path.point(d);
    if(Math.hypot(a-x,b-z)>range){if(actor.stock)actor.stock.root.visible=false;return;}
    actor.stock??=rollingStock({T,materials},root,kind,actor.stockId??actor.name);
    actor.stock.root.visible=true;actor.stock.door(0);runConsist(actor.stock,path,d,ground);return;
   }
   const d=(time*4.3+path.length*(.25+i*.137))%path.length;
   const [a,b]=path.at(d),show=d>18&&d<path.length-18&&Math.hypot(a-x,b-z)<range;
   if(!show){if(actor.model)actor.model.visible=false;return;}
   if(!actor.model){
    actor.model=vessel({T,materials},root,['tug','barge','ferry','bulk'][i%4],i);
   }
   actor.model.visible=true;
   const parts=[actor.model];
   parts.forEach((obj,j)=>{
    const [a,b,h,yaw,pitch]=path.at(d);
    obj.position.set(a,ground(a,b)+h,b);obj.rotation.set(pitch,yaw,0,'YXZ');
   });
  });
  // This service has its own world phase; never insert it among legacy slots.
  if(lixin&&!lixinUnavailable){
   if(lixin.nearby(x,z,flight?range:720)){
    if(!lixinStock){
     lixinStock=rollingStock({T,materials},root,'emu',lixin.stockId,lixin.cars);
     lixinLamps=prepareLixinStock({T,materials},lixinStock);
     if(!lixinLamps){
      root.remove(lixinStock.root);lixinStock.dispose();
      lixinUnavailable=true;stats.railShuttles=0;lixinStock=null;
     }
    }
    if(lixinStock){
     const {d,reverse}=lixin.stateAt(time);
     lixinStock.root.visible=true;lixinStock.door(0);lixinLamps(reverse);runConsist(lixinStock,lixin.path,d,ground);
    }
   }else if(lixinStock)lixinStock.root.visible=false;
  }
  // Own clock and actor slot: never shift any original train or ship.
  if(taodong&&!westUnavailable){
   if(taodong.nearby(x,z,flight?range:640)&&tileIDs.every(id=>tiles.get(id)?.group?.visible)){
    if(!westStock){
     westStock=rollingStock({T,materials},root,'express',taodong.stockId,taodong.cars);
     westStock.door(0);westLamps=prepareTaodongWestStock({T,materials},westStock);
     if(!westLamps){
      root.remove(westStock.root);westStock.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
      westStock.dispose();westStock=null;westUnavailable=true;stats.taodongWest=0;
     }
    }
    if(westStock){
     const {d,reverse}=taodong.stateAt(time);
     westStock.root.visible=true;westLamps(reverse);
     if(d!==lastWestDistance){
      lastWestDistance=d;runConsist(westStock,taodong.path,d,ground);
     }
    }
   }else if(westStock)westStock.root.visible=false;
  }
  // No legacy slot or phase changes: only stream one freight train where
  // its original track tile is loaded and the camera can reach this block.
  if(feidong&&!containerUnavailable){
   const active=feidong.nearby(x,z,flight?range:640)&&tiles.get(containerTileID)?.group?.visible;
   if(active){
    const phase=feidong.stateAt(time);
    if(containerStock||flight||!firstFeidongView.defer(phase)){
     firstFeidongView.stop();showContainers(phase);
    }
   }else{
    firstFeidongView.stop();if(containerStock)containerStock.root.visible=false;
   }
  }
  // One ground freight chord only; the station is still its original ride.
  if(taohua&&!tankUnavailable){
   if(taohua.nearby(x,z,flight?range:640)&&tiles.get(tankTile)?.group?.visible){
    const phase=taohua.stateAt(time);
    if(tankStock||flight||!firstTankView.defer(phase)){firstTankView.stop();showTanks(phase);}
   }else{
    firstTankView.stop();if(tankStock)tankStock.root.visible=false;
   }
  }
  // An independent actor and continuous phase, on the original near chord only.
  if(changanji&&!ningxiUnavailable){
   if(changanji.nearby(x,z,flight?range:640)&&tiles.get(ningxiTile)?.group?.visible){
    const phase=changanji.stateAt(time);
    if(!ningxiStock)ningxiPhase=phase;
    if(ningxiStock||flight||!firstNingxiView.defer(phase)){firstNingxiView.stop();showNingxi(phase);}
   }else{
    ningxiPhase=null;firstNingxiView.stop();if(ningxiStock)ningxiStock.root.visible=false;
   }
  }
  if(flight){
   if(!plane){plane=airliner(T,materials,new T.Group(),undefined,false);root.add(plane);plane.userData.gear.visible=false;}
   const f=time*.012;
   plane.visible=true;plane.position.set(3600+6900*Math.sin(f),1020,-4740+6900*Math.cos(f));
   plane.rotation.set(0,Math.PI/2+f,-.1,'YXZ');
  }else if(plane)plane.visible=false;
 }
 return {stats,deckLevel,cameraBlocked,update};
}
