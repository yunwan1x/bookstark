import {venueScene,venueWalker,venueMap} from '../landmarks/venues/venue-walk.js';
import {createTerminalShuttle} from './terminal-shuttle.js';
import {createTerminalTransfer} from './terminal-transfer.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {airportCabin} from './airport-cabin.js';
import {airliner} from './airport-aircraft.js';
import {hallPeople} from '../landmarks/hub-interior.js';
import {hubFinish,pivot,hubVehicle,cloud,panel} from '../landmarks/hub-kit.js';
import {pierBridge,core,front,levels,insideHall,doors,checkHall,onCheckHall,insideDoorAt,xy,rim,walkwayAt,carryOnWalkway} from './terminal-plan.js';
import {terminalShell,voidRadius,upperEdge} from './terminal-shell.js';
import {floors,lifts,liftsAt,claims,claimPose,fittings} from './terminal-fitout.js';

const pi=Math.PI,Y=levels[1],Z=levels[2],F=checkHall.y;
function gateList(g,s){return [s.gate,s.flight,s.airline.short,s.model,s.destination,g.stage];}
export function terminalTwo(T,materials,entry,makePerson,audio,map,leave){
 const site=map.city.airfield,{plan}=site;
 const v=venueScene(T,materials,entry,0xbad6de);
 v.camera.far=875;v.camera.updateProjectionMatrix();v.scene.fog=new T.Fog(0xdbe9ef,203,581);
 v.sky.intensity=2.17;v.key.intensity=1.06;
 terminalShell({T,materials},v.root,v);
 const ride=createTerminalShuttle(!!entry.shuttle,()=>leave?.(map.stationLift));
 const transfer=createTerminalTransfer(v,lifts,{interiorFinish,interiorLight,panel,venueMap,ride});
 const gates=plan.slots.filter(s=>!s.cargo).map(s=>({...s,gatePoint:s.gatePoint??[16*s.id-8,43],level:s.remote?0:Y}));
 const {seats,lanes,blocks,belts,panels,counters,shops,security}=fittings(v,plan,gates);
 const crowd=hallPeople(v,makePerson,Y,lanes,seats,35);
 const k=v.kit(),deck=hubFinish(T,'deck'),apron=[];
 for(let i=-12;i<=12;i++)for(let j=-6;j<=14;j++){
  k.finishBox(deck,i*29,-.18,j*29,29,.34,29,'#dae0df');
 }
 for(let i=-22;i< -12;i++)for(let j=6;j<=13;j++)k.finishBox(deck,i*29,-.18,j*29,29,.34,29,cloud);
 k.box(-521,.03,241,168,.13,11.7,'#596871');
 for(let i=0;i<17;i++)k.box(-441-10*i,.11,241,5.1,.018,.26,cloud);
 for(const s of plan.slots.filter(s=>s.remote))apron.push({s});
 for(const s of gates.filter(s=>!s.remote)){
  const [x,z]=s.face,a=s.angle;
  const mount=pivot(T,v.root,'登机廊桥 '+s.gate,x,0,z,a);
  const b=v.kit(mount);
  const {reach,h,offset,mid,arm,deck,slope,tube,yaw}=pierBridge(s);
  b.box(offset,deck-.16,reach*.5,3.45,.39,tube,cloud,0,slope);
  b.finishBox(hubFinish(T,'glass'),offset,deck+1.26,reach*.5,3.09,2.65,tube,cloud,0,slope);
  b.cyl(offset,h*.5,reach,1.84,h,1.76,'#999fa1');
  const bridge=pivot(T,mount,'伸缩段',offset,h,reach,yaw);
  const c=v.kit(bridge);c.box(0,1.16,mid,2.58,2.48,arm,'#aac2ca');
  apron.push({s,bridge});
 }
 const shuttle=hubVehicle({T,materials},v.root,'shuttle',25);
 // Only retain ticket data, never the discarded scene, passengers or mesh references.
 const saved=site.t2Trip;
 let pass=saved&&gates.find(s=>s.gate===saved.gate&&s.flight===saved.flight);
 let bag=pass&&saved.bag,scanned=pass&&saved.scanned;
 let cabin,elapsed=0,selected,request,waitingBus=0,people=0,onSeat,dialog;
 const floor=entry.y??((entry.upper??(entry.index===2))?Z:0);
 function free(x,z,y){
  if(y<0)return transfer.free(x,z,y);
  if(!insideHall(x,z,1.07)||Math.hypot(x,z)<voidRadius(y)+(y?.45:0))return null;
  if(y===F&&!onCheckHall(x,z))return null;
  if(y===Z&&Math.hypot(x,z)>upperEdge(Math.atan2(x,z))-.52)return null;
  if(walkwayAt(x,z,y)===null)return null;
  if(blocks.some(b=>b.y===y&&Math.abs(x-b.x)<b.w&&Math.abs(z-b.z)<b.d))return null;
  if(Math.abs(Math.hypot(x,z)-51.5)<5.62)for(let i=0;i<8;i++){
   const [u,d]=xy((i+.5)*pi/4,51.5);if(Math.hypot(x-u,z-d)<3.81)return null;
  }
  return y;
 }
 const walker=venueWalker(v,ride.arrival??[doors[entry.index??2],front+4,0,floor,.067],free),p=walker.p;
 const near=(x,z,r=2.34)=>Math.hypot(x-p.x,z-p.z)<r;
 const docked=s=>plan.state(s,elapsed).docked;
 const nearest=()=>gates.filter(s=>docked(s)&&!s.remote).sort((a,b)=>
  Math.hypot(a.gatePoint[0]-p.x,a.gatePoint[1]-p.z)-Math.hypot(b.gatePoint[0]-p.x,b.gatePoint[1]-p.z))[0];
 const here=()=>{
  if(p.y<0)return transfer.here(p);
  if(p.seated)return ['起身','stand'];
  const door=insideDoorAt(site.entry,p);
  if(door)return ['离开 T2 · '+(door.index+1)+' 号门','exit',door];
  const lift=liftsAt(p.y).find(([x,z])=>near(x,z-3.35,2.75));
  if(lift)return ['乘电梯 · 选择楼层','lift',lift];
  for(const sign of [-1,1])for(let i=0;i<2;i++){
   const x=sign*(i?43:36);
   if(p.y===levels[i]&&near(x,-10,3.16))return ['上扶梯 · '+floors[i+1],'stairs',[x,11.76,0,0,levels[i+1]]];
   if(p.y===levels[i+1]&&near(x,10,3.16))return ['下扶梯 · '+floors[i],'stairs',[x,-11.76,pi,0,levels[i]]];
  }
  const s=gates.find(s=>s.level===p.y&&near(...s.gatePoint,3.49));
  if(s)return [(s.remote?'乘摆渡车 ':'登机 ')+s.gate+' · '+s.destination,'gate',s];
  if(!p.y&&claims.some(x=>Math.abs(x-p.x)<11.73&&near(p.x,-98,2.36)))return ['提取托运行李','bag'];
  const counter=counters.find(s=>s.y===p.y&&near(s.x,s.z,2.6))?.s;
  if(counter)return [pass===counter&&!bag?'托运行李':'值机 '+counter.flight+' · '+counter.destination,'check',counter];
  if((p.y===Y||p.y===Z)&&[-70,0,70].some(x=>near(x,-106.7,4.14)))return ['自助值机 · 选择航班','list'];
  if(p.y===Z&&security.some(([x,z])=>near(x,z,3.82)))return ['安检 · 前往登机口','security'];
  const store=p.y===Z&&shops.find(({x,z})=>near(x,z,5));
  if(store)return [store.name+' · 休息','shop',store];
  const seat=p.y===Y&&seats.find(s=>near(s.x,s.z,1.48));
  if(seat)return ['坐下候机','sit',seat];
 };
 function leaveCabin(){cabin?.dispose();cabin=null;selected=null;waitingBus=0;request=null;}
 function toGate(s){
  const [x,z]=s.gatePoint;
  walker.place(x,z,s.angle??0,-.02,s.level);
 }
 function check(s,toast,hold=false){
  if(hold&&pass===s&&!bag){bag={tag:s.flight+'-01',arrived:false};toast('已托运 '+bag.tag,'乘机返回后请到一楼提取。');return;}
  if(pass!==s){bag=null;scanned=false;}
  pass=s;toast('电子登机牌   '+s.flight,s.airline.name+' · '+s.model+' · '+s.gate+' → '+s.destination);
 }
 function enter(s,toast){
  if(pass!==s)bag=null;
  pass=selected=s;request=null;
  cabin=airportCabin(T,materials,entry,map,s.airline,makePerson,audio,flown=>{
   leaveCabin();
   if(bag&&flown)bag.arrived=true;
   toGate(s);
   toast('已返回候机大厅',bag?.arrived?'乘电梯去一楼提取行李。':'沿出口指示返回。');
  });audio.playDoorChime();toast(s.flight+' · '+s.destination,s.remote?'客梯已对接，请进入客舱。':'沿廊桥进入客舱。');
 }
 function board(toast,lift){
  if(!dialog){
   dialog=document.createElement('dialog');dialog.className='t2-board';dialog.setAttribute('aria-label','骆岗 T2 楼层和航班');
   dialog.addEventListener('keydown',e=>e.stopPropagation());document.body.append(dialog);
  }
  dialog.replaceChildren();
  function row(parent,tag,text,fn){
   const el=document.createElement(tag);el.textContent=text;parent.append(el);
   if(fn)el.onclick=()=>{dialog.close();fn();};return el;
  }
  const head=row(dialog,'header','');
  row(head,'b','合肥骆岗   T2   /   '+(lift?'楼层选择':'航班与楼层'));row(head,'button','关闭',()=>{});
  const links=row(dialog,'nav','');
  for(const [i,y]of levels.entries()){
   if(lift&&!liftsAt(y).includes(lift))continue;
   const button=row(links,'button',(i+1)+'F  '+floors[i],()=>{
    leaveCabin();const [x,z]=lift??lifts[2];
    walker.place(x,z-4.21,y===F?pi/2:0,0,y);audio.playDoorChime();toast((i+1)+'F   '+floors[i],['行李提取 · 远机位摆渡车','五条指廊 · B01 至 B15','自助值机 · 托运行李 · 安检','在柜台值机托运，乘电梯至 3F 继续'][i]);
   });
   button.dataset.floor=i+1;button.setAttribute('aria-pressed',String(y===p.y));
  }
  // The flight list never offers a route below ground. Walk to a lift first.
  if(lift&&p.y>=0){
   const {key,label,detail}=transfer.b1;
   const button=row(links,'button',key+'  '+label,()=>{
    walker.place(...transfer.landing(lift));audio.playDoorChime();toast(key+'  '+label,detail);
   });
   button.dataset.floor=key;
  }
  if(lift&&!liftsAt(F).includes(lift))row(dialog,'p','4F 值机厅请乘前厅电梯。');
  if(!lift){
   row(dialog,'p',pass?'已值机  '+pass.flight+'  ·  '+pass.destination+'  ·  '+pass.gate+(bag?'  ·  托运 '+bag.tag:''):'选择已靠泊的模拟航班，可快捷值机并前往登机口。');
   const list=row(dialog,'section','');
   for(const s of gates){
    const q=plan.state(s,elapsed);
    const btn=row(list,'button','',()=>{
     if(!docked(s)){toast('飞机已离港','请重新选择航班。');return;}
     leaveCabin();check(s,toast);toGate(s);
    });
    btn.dataset.gate=s.gate;btn.disabled=!q.docked;
    const [gate,flight,airline,model,dest,stage]=gateList(q,s);
    row(btn,'b',gate);row(btn,'strong',dest);row(btn,'span',airline+'  '+flight);row(btn,'small',model);row(btn,'em',q.docked?'去登机口':stage);
   }
  }
  dialog.showModal();
 }
 function use(toast){
  if(cabin)return cabin.use(toast);
  // Unhandled interactions normally go back outdoors; only the remote platform has a street lift.
  if(p.y<0)return transfer.use(walker,lift=>board(toast,lift),toast,()=>audio.playDoorChime());
  if(waitingBus){waitingBus=0;request=null;return true;}
  const [label,kind,s]=here()??[];
  if(!kind&&p.y===F&&p.z<front+4)toast('4F 没有室外平台。','请乘前厅电梯到 1F 地面或 3F 高架。');
  if(kind==='exit')return leave?.(s)??false;
  if(kind==='lift'||kind==='list')board(toast,s);
  if(kind==='stairs')walker.place(...s);
  if(kind==='check')check(s,toast,true);
  if(kind==='security'){
   if(!pass)board(toast);
   else{scanned=true;audio.playGateScan();toGate(pass);toast('安检完成',pass.gate+'   '+pass.flight+'    '+pass.destination);}
  }
  if(kind==='gate'){
   if(!docked(s)){toast('当前机位未靠机','可前往 '+nearest().gate+' 或等候下一班。');return true;}
   if(s.remote){request=s;waitingBus=6.8;toast('摆渡车发车',s.gate+' · 驶向远机位');}
   else enter(s,toast);
  }
  if(kind==='bag'){
   toast(bag?.arrived?'已提取 '+bag.tag:'等待行李','完成托运并乘机后，可在这里提取。');if(bag?.arrived)bag=null;
  }
  if(kind==='stand')walker.place(...onSeat);
  if(kind==='sit'||kind==='shop'){
   onSeat=walker.position;onSeat.splice(3,0,0);
   walker.place(s.x,s.z,s.angle??Math.atan2(-s.x,-s.z),.04,p.y,true);
  }
  return true;
 }
 function quick(where,toast){
  if(p.y<0||cabin?.flying||dialog?.open)return;
  if(where==='board'){board(toast);return;}
  const s=selected??(pass&&docked(pass)?pass:nearest());
  waitingBus=0;request=null;
  if(where==='atrium'){leaveCabin();walker.place(0,-68,0,.265,Z);return;}
  if(where==='lounge'){
   leaveCabin();toGate(s);toast(s.gate+'  ·  '+s.flight,s.destination+'    F 登机');return;
  }
  if(!cabin)enter(s,toast);
  if(where==='passenger'){cabin.positionAt(0,6.01,pi);cabin.use(toast);cabin.use(toast);}
  if(where==='pilot'){cabin.positionAt(0,12.04,0);cabin.use(toast);}
 }
 v.finish();
 return {visit:entry,use,get quick(){return p.y<0?undefined:quick;},terminal:true,orbit(...args){(cabin??walker).orbit(...args);},
  get airport(){
   const deck=transfer.level(p.y);
   return {shuttle:deck===transfer.b2?ride.status:null,stage:ride.aboard?'shuttle':deck?.stage??(waitingBus?'bus':['arrivals','gates','departures','checkin'][levels.indexOf(p.y)]),
    floor:deck?.floor??(levels.indexOf(p.y)+1),pass:pass?.gate,gate:selected?.gate,model:selected?.model,tag:bag?.tag,scanned,people,slots:gates.length,...cabin?.status};},
  get prompt(){return cabin?.prompt??(waitingBus?'取消摆渡':here()?.[0]??'');},
  get detail(){return p.y===transfer.b2.y?ride.detail():transfer.level(p.y)?.detail??cabin?.detail??(waitingBus?'前往 '+request.gate+' 远机位 · '+Math.ceil(waitingBus)+' 秒':
   p.y===F?(pass?pass.flight+(bag?' · 已托运':' · 已值机')+'    乘前厅电梯至 3F':'4F 值机与托运    |    出口请乘前厅电梯至 1F 或 3F'):
   pass?pass.flight+'   '+pass.gate+'   '+pass.destination+(bag?'  ·  '+bag.tag:''):['C 区摆渡车   |   行李提取   |   电梯至 2F 和 3F','五条指廊   |   3F 值机   |   电梯至 1F 地面交通','直行值机与安检   |   2F 登机   |   1F 行李'][levels.indexOf(p.y)]);},
  get mode(){
   const deck=transfer.level(p.y);
   if(deck===transfer.b2)return ride.mode();
   if(deck)return 'T2   '+deck.key+'  ·  '+deck.label;
   return cabin?.mode??(waitingBus?'机坪摆渡车':'T2   '+(levels.indexOf(p.y)+1)+'F  ·  '+floors[levels.indexOf(p.y)]);},
  get flightCamera(){return cabin?.flightCamera;},get flying(){return !!cabin?.flying;},get flightSound(){return cabin?.flightSound;},
  get soundRoom(){return cabin?'cabin':'airport';},flightKey:(...a)=>cabin?.flightKey(...a),
  get position(){return cabin?.position??walker.position;},
  positionAt(...a){if(cabin)cabin.positionAt(...a);else walker.place(...a);},
  frame(renderer,aspect,keys,dt,time,toast){
   elapsed=time;
   if(cabin){cabin.frame(renderer,aspect,keys,dt,time);return;}
   if(transfer.show(p.y)){
    if(p.y===transfer.b2.y)ride.update(walker,keys,dt,toast,()=>audio.playDoorChime());
    else if(!dialog?.open)walker.step(keys,dt);
    people=0;walker.look(renderer,aspect,dt);return;
   }
   if(waitingBus){
    waitingBus=Math.max(0,waitingBus-dt);
    if(!waitingBus){enter(request,toast);return;}
   }else if(!dialog?.open){
    walker.step(keys,dt);
    carryOnWalkway(p,dt,free);
   }
   for(const repaint of panels)repaint(time);
   people=crowd(p,time);
   if(!p.y){
    const poses=[]; // Reuse each phase on all four claim belts.
    for(const {b,x,j} of belts){
     const [u,w,yaw]=poses[j]??=claimPose(time*.143+j*2*pi/9);
     b.position.set(x+u,.93,-94+w);b.rotation.y=yaw;
    }
   }
   for(const row of apron){
    const a=plan.state(row.s,time);
    if(row.bridge)row.bridge.scale.z=.47+.53*a.bridge;
    const visible=(waitingBus?row.s.remote:Math.hypot(p.x-plan.center+a.z,p.z+core-a.x)<136)&&a.alt<80;
    if(visible&&!row.jet){
     row.jet=pivot(T,v.root,'窗外 · '+row.s.gate);airliner(T,materials,row.jet,row.s.airline,false);
     row.jet.scale.set(row.s.span/34.1,row.s.high/12,row.s.length/37.57);
     // Fixed B07 only: the hall's apron is at -.18 + .34/2, not the outdoor datum.
     const {offset,gate,model,airline}=row.s;
     row.base=offset<0&&gate==='B07'&&airline.code==='JD'&&model==='A320neo'?-.01:.15;
    }
    if(row.jet){
     row.jet.visible=visible;row.jet.position.set(plan.center-a.z,a.alt+row.base,a.x-core);
     row.jet.rotation.set(a.pitch,a.yaw-pi/2,0,'YXZ');row.jet.userData.gear.visible=a.gear;
    }
   }
   shuttle.visible=waitingBus>0;
   if(waitingBus){
    const x=plan.center-request.z+waitingBus*10;
    shuttle.position.set(x,.15,244);shuttle.rotation.y=-pi/2;
    v.camera.aspect=aspect;v.camera.updateProjectionMatrix();v.camera.position.set(x+13,5.6,227);
    v.camera.lookAt(x-5,2.33,250);renderer.render(v.scene,v.camera);
   }else walker.look(renderer,aspect,dt);
  },
  drawMap(g){
   if(cabin){cabin.drawMap(g);return;}
   if(p.y<0){transfer.drawMap(g,p);return;}
   const upper=p.y===F,{half,start,end}=checkHall;
   const pt=upper?(x,z)=>[98+x*.94,100+(z-(start+end)/2)*.94]:(x,z)=>[98+x*.355,100+z*.355];
   g.fillStyle='#102832';g.fillRect(0,0,196,196);g.beginPath();
   if(upper){
    g.fillStyle='#347488';g.fillRect(...pt(-half,start),2*half*.94,(end-start)*.94);
    for(const c of counters)if(c.y===F){
     g.fillStyle=pass===c.s?'#ffc354':'#fffde6';g.fillRect(...pt(c.x-3,c.z),6,3);
    }
    g.fillStyle='#dfefe8';g.font='12px sans-serif';g.fillText('值机柜台 · 绿色为前厅电梯',12,168);
   }else{
    for(let i=0;i<=300;i++){
     const a=i*2*pi/300;g.lineTo(...pt(...xy(a,p.y===Z?upperEdge(a):rim(a))));
    }
    g.fillStyle='#347488';g.fill();g.fillStyle='#102832';g.beginPath();g.arc(98,100,voidRadius(p.y)*.355,0,2*pi);g.fill();
    for(const s of gates)if(s.level===p.y){
     const [x,z]=pt(...s.gatePoint);g.fillStyle=pass===s?'#ffc354':'#fffde6';g.fillRect(x-2,z-2,4,4);
    }
   }
   g.fillStyle='#93e2cd';for(const [x,z]of liftsAt(p.y))g.fillRect(...pt(x,z),upper?5:3,upper?5:3);
   g.save();g.translate(...pt(p.x,p.z));g.rotate(-p.yaw);g.fillStyle='#ffcb6d';g.beginPath();g.moveTo(0,6);g.lineTo(-4,-4);g.lineTo(4,-4);g.fill();g.restore();
   g.fillStyle='#fff9ec';g.font='bold 12px sans-serif';g.fillText(this.mode,9,16);
  },
  dispose(){
   // hubVehicle's labels are per-vehicle. Its instanced materials are shared.
   shuttle.traverse(o=>{if(o.material?.map?.isCanvasTexture&&!o.isInstancedMesh&&o.material.toneMapped===false){o.material.map.dispose();o.material.dispose();}});
   site.t2Trip=pass?{gate:pass.gate,flight:pass.flight,bag:bag&&{...bag},scanned:!!scanned}:null;
   dialog?.remove();leaveCabin();v.dispose();
  }};
}
