import {platformScene,canopy,headspan} from './rail-yard.js';
import {vehicleCamera} from './ride-window.js';
import {westHall,westShell,westPlaza} from './rail-landmarks.js';
import {interiorFinish} from '../buildings/interior-finishes.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {rollingStock,trainKinds,runConsist,container,paiheLoadingYard,northRailKey,northLoadingYard,northShuntPlan,northShuntTrain} from './rolling-stock.js';
import {railShift,railRidePhase} from '../landmarks/south/south-rail.js';
import {railCabin} from './rail-cabin.js';
import {venueScene,venueWalker,venueMap} from '../landmarks/venues/venue-walk.js';
import {concourse,timetable,hallPeople} from '../landmarks/hub-interior.js';
import {hubFinish,linePose,pivot,panel,cloud,steel,charcoal,hubVehicle,paiheRailKey,paiheRailProfile} from '../landmarks/hub-kit.js';
import {seedOf} from '../core/city-simulation.js';

const pi=Math.PI,cream='#f2e0b3',ochre='#dfae45',blue='#195986';
const stationLabel={emu:'高铁',express:'普铁',freight:'货运'};
export function corridor(s,rail){
 const points=[];
 for(const ref of s.path){
  const pts=rail[Math.abs(ref)-1][3];
  points.push(...(ref>0?pts:pts.slice().reverse()));
 }
 const path=linePose(points);
 const start=Math.max(159,s.d+46);
 return {path,start,limit:Math.min(path.length-start-14,trainKinds[s.kind][2]*20)};
}
function service(s,rail,ground){
 const course=corridor(s,rail),{start,limit}=course;
 const path=paiheRailProfile(s,rail,ground,linePose)?.path??course.path;
 const seed=seedOf(s.key),label=trainKinds[s.kind][0],platform=s.kind==='freight'?'装卸线':'1A';
 const number=({emu:'G',express:'K',freight:'货'})[s.kind]+(1100+seed%7640);
 const offset=seed%108;
 let bias=0;
 const track={path,start,limit,eyeFloor:s.kind==="freight"?1.78:undefined,platform,number,origin:s.name,label,
  shift(t){
   const q=railShift(t+offset+bias);
   // The Paihe spur ends behind the loading bridge. Back in from the same
   // positive section used for the departure; never drive through its buffer.
   if(s.key===paiheRailKey&&path.carAt&&q.offset<0)q.offset=-q.offset;
   return q;
  },call(t){bias=21-t-offset;},
  phase(time){
   const q=railRidePhase(time,limit);
   if(time>=51&&time<82)q.phase=s.line+' · 区间运行';
   if(time>=86)q.phase=(q.arrived?'已返回':'驶回')+s.name;
   return q;
  },
  at(run){
   const aligned=path.carAt?.(start+run),q=aligned??path.at(start+run,8);
   return {x:q.x,z:q.z,y:aligned?q.y:ground(q.x,q.z)+q.y+.22,yaw:q.heading};
  }};
 return track;
}
export function railwaySites(data,rail,ground){
 return data.stations.map(s=>{
  const [x,z,yaw]=s.center,c=Math.cos(yaw),b=Math.sin(yaw),[u,d]=s.door;
  const at=(l,v)=>[x+c*l+b*v,z-b*l+c*v];
  const sign=Math.sign(u),color=s.kind==='emu'?blue:s.kind==='express'?'#235548':'#855224';
  const door=at(u,d),track=service(s,rail,ground);
  const northShunt=northShuntPlan(s,rail,ground);
  // Two independent siding centrelines west of the terminal. Only place
  // waiting trains if these ways are present in the same survey.
  const sidings=s.key==='railWest'?rail.filter(([id])=>['1186643436','1452637779'].includes(String(id)))
   .map(([id,,,pts])=>({id,path:linePose(pts)})).filter(q=>q.path.length>530):[];
  return {...s,x,z,yaw,at,sign,color,track,sidings,northShunt,stockId:s.name.includes('港')?'port/'+s.id:s.id,group:'rail',range:s.major?425:231,
   title:s.name+' · '+stationLabel[s.kind]+' · '+s.line+(northShunt?' · 集装箱调车（模拟）':'')+(s.kind==='freight'?' · 机车体验':s.key==='railWest'?' · 东广场 · 东进站口':' · 进站乘车'),
   sourceDoor:s.door,door:[...door,yaw-sign*pi/2],build:stationExterior,enter:stationHall};
 });
}
function platformKit(T,k,x,y,z,w,l,name,number,color,covered=true){
 k.box(x,y-.61,z,w,1.19,l,'#a5a59e');
 k.finishBox(interiorFinish(T,"platformGranite"),x,y-.022,z,w,.046,l,'#d2d0bd');
 for(const side of [-1,1]){
  k.finishBox(interiorFinish(T,"tactile"),x+side*(w/2-.55),y+.026,z,.31,.048,l-.96,ochre);
  k.box(x+side*(w/2-.17),y+.026,z,.09,.052,l-.72,cloud);
 }
 if(!covered)return;
 const bridge=name==='合肥西站'?83:name==='合肥站'?54:0;
 canopy(T,k,x,y,z,Math.min(21.2,w+8.36),l,name,{bridge});
 const art={title:name,sub:number+'   站台    PLATFORM',bg:name==='合肥西站'?'#126554':color};
 for(const a of [-1,1]){
  const Z=z+a*l*.307;
  for(const d of [-1,1])k.box(x+d*1.55,y+5.36,Z,.063,3.85,.061,steel);
  k.box(x,y+3.42,Z,4.63,1,.146,charcoal);
  for(const d of [-1,1])k.staticTransitPanel(x,y+3.42,Z+d*.081,4.56,.95,art,d<0?pi:0,true,448);
 }
}
function overhead(k,y,z,lines){
 if(!lines.length)return;
 let start=lines[0]-3.82;
 for(let i=0;i<lines.length;i++){
  const x=lines[i];
  const last=i===lines.length-1;
  if(last||lines[i+1]-x>7.2&&x-start>37){
   const end=last?x+3.82:(x+lines[i+1])*.5;
   headspan(k,(start+end)/2,y,z,end-start);
   start=end;
  }
  if(i&&x-lines[i-1]<1.6)continue;
  k.box(x,y+7.22,z,.077,1.71,.074,'#465253');
  k.cyl(x,y+7.41,z,.192,.381,.192,'#62544c');
  k.box(x,y+6.12,z,.034,.52,.037,'#435659');
  k.rod(x-1.17,y+6.35,z,x+.55,y+6.39,z,.047,steel);
 }
}
function stationExterior(ctx,parent,s,ground){
 const {T,materials}=ctx,[left,right]=s.edges,mid=(left+right)*.5,width=right-left;
 const y=ground(s.x,s.z),base=s.track.path.at(s.d).y;
 const root=pivot(T,parent,s.name+' · 站场',s.x,y,s.z,s.yaw);
 const k=landmarkKit(T,materials,root,()=>0),sign=s.sign;
 for(const [i,[u,d,w,l]]of s.platforms.entries()){
  platformKit(T,k,u,base+1.58,d,Math.min(13,w),l,s.name,Math.abs(u+w/2+1.87)<.5?'1A':String(i+1),s.color,s.kind!=='freight');
 }
 for(const [v,lines] of s.portals??[])overhead(k,base,v,lines);
 const [u,d]=s.sourceDoor,face=u-sign*5;
 const V=s.major?(s.key==='railWest'?164:108):s.kind==='freight'?33:58;
 const h=s.major?24:10.2;
 const glass=hubFinish(T,'glass'),metal=hubFinish(T,'alloy');
 const bridgeBottom=base+8.36;
 const wing=s.major?width:18.5,cp=face-sign*wing/2;
 const panels=Math.ceil(V/7.6),high=s.key==='railWest',roof=s.major?bridgeBottom+h:h;
 k.box(cp,s.major?bridgeBottom+h/2:h/2,d,wing,h,V,'#455c69');
 for(let j=0;j<panels;j++){
  const v=d-V/2+V*(j+.5)/panels,r=V/panels;
  const wave=1.2*Math.sin(pi*j/panels);
  for(const a of [-1,1]){
   const x=cp+a*wing/2;
   k.finishBox(glass,x,roof/2,v,.45,roof,r-.13,cloud);
   k.box(x+.19*a,roof/2,v+r/2,.56,roof,.17,steel);
   if(s.major)k.rod(x+5*a,.23,v,x+6.5*a,roof,v+Math.sign(d-v)*5,.64,steel);
  }
  if(!high)k.finishBox(metal,cp,roof+1.6+wave,v,wing+19,1.2,r+.23,cloud);
  if(!high)k.box(face+sign*9.21,roof+wave+.98,v,.56,.75,r+.23,s.color);
 }
 for(const a of [-1,1]){
  // Track-facing curtain wall. Set the mullions proud of the glass,
  // so they do not flicker in the low-angle view through the station.
  const frontZ=d+(V*.5+.55)*a;
  if(s.major){
   const n=Math.round(wing/4.4);
   for(let j=0;j<=n;j++){
    const u=cp+(j/n-.5)*wing;
    k.box(u,roof-h*.5,frontZ,j%4?.195:.46,h,.41,j%4?'#70858c':steel);
    if(!(j%4))k.rod(u,roof-4,frontZ,u,roof+.64,frontZ+5.25*a,.424,steel);
   }
   for(const dy of [1.36,4.74,8.1,14,19.36,23.31]){
    k.box(cp,roof-dy,frontZ,wing,.35,.49,'#687f8a');
   }
   k.box(cp,roof-.34,frontZ+2.7*a,wing+7.1,1.09,6.18,'#d6dcdc');
   k.box(cp,roof-1.168,frontZ+2.7*a,wing+6.7,.266,6.19,'#7d9094');
   k.box(cp,bridgeBottom+.19,frontZ,wing,.82,1.9,'#afb8b8');
  }
  k.finishBox(glass,cp,roof-h/2,d+V/2*a,wing,h,.44,steel);
  if(!s.major)for(let i=0;i<5;i++)k.box(cp,roof-h*.22*i,d+(V/2+.38)*a,wing,.23,.33,steel);
 }
 const lighting=high?westPlaza(T,k,face,d):null;
 if(high)westShell(T,root,k,cp,d,wing,V,roof,lighting.edge);
 const front=face+.41*sign;
 k.box(front,2.67,d,.56,5.36,19,charcoal);
 for(let i=-3;i<=3;i++){
  k.finishBox(glass,front+.31*sign,2.04,d+2.44*i,.095,3.96,2.32,cloud);
  k.box(front+.4*sign,1.26,d+2.44*i,.042,.13,2.3,ochre);
 }
 if(high){
  // The sloping mullions hide a wall-mounted sign from the zebra crossing.
  // Hang it on the outer edge of the existing east canopy instead.
  k.box(face+7.89,4.8,d,.24,1.64,11,s.color);
  k.face(face+8.035,4.8,d,10.8,1.58,panel('东进站口','EAST ENTRANCE',s.color),pi/2,true,768);
 }else k.face(front+.38*sign,4.64,d,17,1.09,panel(s.kind==='freight'?'货运调度中心    ·    机车体验':'进站口   |   候车大厅   ENTRANCE','',s.color),sign*pi/2,true,640);
 if(!high)k.face(front+sign*.42,roof*.714,d,s.major?49:22,s.major?6.25:2.73,panel(s.name,s.line+'    |    '+s.track.label,s.color),sign*pi/2,true,864);
 k.box(face+sign*4,5.66,d,8,.27,23,steel);
 k.finishBox(interiorFinish(T,'outdoorPavers'),u+sign*9,.052,d,28,.123,V+12,cloud);
 for(let i=-4;i<=4;i++){
  // Align the walk-through gap with the east plaza's existing crossing.
  if(!high||i!==0)k.cyl(face+sign*9,.45,d+2.16*i,.25,.88,.25,steel);
  if(i%2)k.box(u+sign*14,.133,d+2.16*i,10,.029,1.08,cloud);
 }
 for(const a of [-1,1])for(let i=0;i<3;i++)k.bench(u+sign*4,d+a*(12+i*3),2.38,sign*pi/2);
 const norther=s.key===northRailKey&&s.northShunt?northLoadingYard(ctx,root,s,ground):null;
 if(s.kind==='freight'&&!norther){
  for(let i=0;i<7;i++)for(let j=0;j<2+(i%2);j++)container(k,i+3*j,u+sign*13,.15+2.56*j,31+6.39*i);
  const fork=hubVehicle(ctx,root,'fork',s.id);fork.position.set(u+sign*7,.15,31);
 }
 k.finish();
 for(const [i,{id,path}] of s.sidings.entries()){
  const other=rollingStock(ctx,parent,'emu',id,6);
  runConsist(other,path,path.length*.5+68+i*38,ground);
 }
 const paihe=s.key===paiheRailKey;
 const yard=paihe?paiheLoadingYard(ctx,root,s,ground):null;
 const shunt=northShuntTrain(ctx,parent,s);
 const stock=rollingStock(ctx,parent,s.kind,s.stockId,undefined,{paihe,loading:!!yard});
 s.track.showRide=(run,door)=>{
  stock.root.visible=true;
  runConsist(stock,s.track.path,s.track.start+run,ground);
  stock.door(door);
  return stock.root;
 };
 return {update(t,viewer){
  if(lighting)lighting.update(t,ctx.dark.value);
  const q=s.track.shift(t),shown=q.visible&&!s.track.hidden;
  if(yard)stock.loadingGate?.(yard.update(q,viewer,shown));
  norther?.update(t,viewer);shunt?.update(t,viewer);
  if(shown)s.track.showRide(q.offset,q.door);
  else stock.root.visible=false;
 },blocked(x,z,vehicle){
  const c=Math.cos(s.yaw),b=Math.sin(s.yaw),a=(x-s.x)*c-(z-s.z)*b,v=(x-s.x)*b+(z-s.z)*c;
  if(yard?.blocked(a,v,vehicle)||norther?.blocked(a,v,vehicle))return true;
  const margin=vehicle?1.18:.36;
  if(high&&Math.abs(a-face-41.6)<10.2+margin&&Math.abs(Math.abs(v-d)-40.8)<24.6+margin)return true;
  if(high&&Math.abs(a-face-61)<3.11+margin&&Math.abs(Math.abs(v-d)-40.8)<10+margin)return true;
  if(s.major)return Math.abs(v-d)<V*.5+margin&&Math.abs(Math.abs(a-cp)-wing*.5)<margin+.65;
  return Math.abs(v-d)<V*.5+margin&&Math.abs(a-cp)<wing*.5+margin;
 },dispose(){lighting?.dispose();yard?.dispose();delete s.track.showRide;},stock};
}
// The same surveyed route feeds both the cab instruments and the windscreen.
function locomotive(ctx,entry,audio,view){
 const {T,materials}=ctx,v=venueScene(T,materials,entry),k=v.kit();
 v.scene.background=null;v.camera.fov=73;v.camera.updateProjectionMatrix();
 const panelCoat=interiorFinish(T,'powderCoat'),rubber=interiorFinish(T,'rubberDeck');
 const walked=venueWalker(v,[.53,0,0,0,-.22],()=>null);
 const p=walked.p;
 let elapsed=0,q=view.phase(0),previous=-1;
 k.finishBox(rubber,0,-.055,0,3.1,.11,3.25,charcoal);
 k.finishBox(panelCoat,0,2.56,0,3.3,.21,3.3,cloud);
 k.finishBox(panelCoat,0,1.23,-1.44,3.15,2.46,.2,'#93a4a9');
 k.finishBox(panelCoat,0,.53,1.24,3.05,1.06,.77,'#324f60');
 k.finishBox(panelCoat,0,1.021,1.12,3.12,.16,.85,'#56717c',0,-.16);
 k.box(0,1.84,1.51,.095,1.24,.137,charcoal,0,-.19);
 k.box(0,2.34,1.36,3.16,.32,.29,'#374959');
 k.box(0,1.227,1.38,3.07,.21,.28,charcoal);
 for(const a of [-1,1]){
  k.finishBox(panelCoat,a*1.52,1.25,-.83,.14,2.5,1.53,steel);
  k.finishBox(panelCoat,a*1.52,.53,.66,.14,1.11,1.53,steel);
  k.box(a*1.5,1.74,1.41,.18,1.44,.18,charcoal,0,-.19);
  k.rod(a*.33,1.28,1.565,a*.88,1.66,1.49,.022,charcoal);
  k.rod(a*.88,1.36,1.56,a*.88,1.98,1.41,.033,charcoal);
  k.finishBox(interiorFinish(T,'seatWeave'),a*.61,.63,-.49,.53,1.26,.17,blue,0,-.11);
  for(let j=0;j<6;j++){
   k.cyl((j*.086+.09)*a,1.071,.895,.062,.057,.062,[cream,'#d6523a','#38a88c'][j%3]);
  }
  k.cyl(a*1.08,1.116,.91,.14,.14,.14,'#39454b');
  k.rod(a*1.08,1.15,.91,a*1.08,1.32,1.016,.05,steel);
  k.box(a*1.08,1.32,1.016,.097,.091,.176,charcoal);
 }
 function draw(g,w,h){
  g.fillStyle='#0c2332';g.fillRect(0,0,w,h);
  g.fillStyle='#a6dfdb';g.font='bold 24px sans-serif';g.fillText('HXD  |  '+view.origin,21,35,w*.51);
  g.fillStyle=cream;g.fillText(q.phase,w*.58,35,w*.39);
  g.fillStyle='#edf7db';g.font='bold 66px monospace';g.fillText(Math.round(q.speed*3.6)+'',22,h-23);
  g.font='23px sans-serif';g.fillText('km/h',125,h-24);
  g.fillText('区间  '+Math.round(q.run)+' m',w*.58,h-52);
  g.fillStyle='#315866';g.fillRect(w*.58,h-34,w*.37,13);
  g.fillStyle='#50d7ae';g.fillRect(w*.58,h-34,w*.37*q.run/view.limit,13);
 }
 const repaint=k.face(.54,1.213,1.17,.897,.26,draw,pi,true,536);
 k.box(.54,1.209,1.211,.934,.301,.075,charcoal);
 k.face(-.56,1.2,1.17,.87,.23,panel(view.label,'线路监控    TRACK',charcoal),pi,true,384);
 v.finish();
 const available=()=>q.door>.84&&(q.arrived||elapsed<46.8);
 const transportView=vehicleCamera(ctx.T,'机车',21,.65);
 return {dispose:v.dispose,transportView,orbit(...args){(transportView.external?transportView:walked).orbit(...args);},
  board(car,t){transportView.external=false;transportView.forward=false;elapsed=t;q=view.phase(t);walked.place(.53,0,0,-.22);},
  get position(){return walked.position;},get status(){return {...q,time:elapsed,cab:true,car:0};},
  get prompt(){return available()?'返回装卸线':'查看到站信息';},
  get mode(){return '电力机车 · 司机室   '+Math.round(q.speed*3.6)+' km/h';},
  get sound(){return {kind:'rail',speed:q.speed};},
  get detail(){return q.phase+' · 自动运行，拖动视角观察站场';},
  use(toast){if(available())return 0;toast(q.phase,'返回 '+view.origin+' 后可以下车。');},
  drawMap(g){venueMap(g,p,[],[-2,-2,2,2],view.origin+' · 司机室');},
  frame(renderer,aspect,keys,dt,t){
   elapsed+=dt;q=view.phase(elapsed);
   if(transportView.external)return transportView.render(view,renderer,aspect,q.run,t,q.door);
   if(Math.floor(elapsed*4)!==previous){previous=Math.floor(elapsed*4);repaint(draw);}
   walked.step(keys,dt);
   walked.look(renderer,aspect,dt,(gpu,camera)=>{
    const auto=gpu.autoClear;
    try{gpu.autoClear=false;gpu.clear();view.render(gpu,camera,q.run,t);gpu.clearDepth();gpu.render(v.scene,camera);}
    finally{gpu.autoClear=auto;}
   });
  }};
}
function stationHall(ctx,entry,s,audio,windowFor){
 const {T,materials,seated}=ctx,v=venueScene(T,materials,entry,0xc5dae6);
 const {track,color}=s,freight=s.kind==='freight',Y=8.4,W=s.major?77:41;
 const west=s.key==='railWest';
 const h=concourse(v,{width:2*W,depth:44,rise:s.major?16:11,y:Y,title:s.name,color,custom:west,
  exitBoard:west?panel('↓  东广场','地铁 3 / S1',color):undefined});
 if(west){
  westHall(v,h,Y,2*W,44,16);v.sky.intensity=2.36;v.key.intensity=1.24;v.camera.far=240;v.camera.updateProjectionMatrix();
 }
 const {k}=h;
 let yard;
 for(const x of [-9.7,9.7]){
  h.counter(x,-9,0,freight?'货运调度':'售票处',s.name+'   '+track.number,color);
  for(let j=0;j<5;j++)h.bench(x*1.97,3.27*j-8,0,color);
 }
 h.board(0,11.8,(freight?'机车体验':'1A   检票口')+'   ↓   '+track.number,track.label+' · '+s.line,pi,12.6);
 for(let x=-5;x<=5;x+=2.5){
  k.box(x,Y+.57,16,.42,1.15,2.31,'#617789');k.box(x,Y+1.19,16.8,.33,.18,.57,'#a8d58e');h.block(x,16,.5,2.32);
 }
 const board=timetable(k,0,Y+5.26,1,14.4,4.3,s.name+'    站台信息',t=>[
  [track.number,s.line,track.platform,track.shift(t).phase],
  [track.label,'本站往返','',Math.ceil(track.shift(t).next)+' 秒'],
  west?['出站','东广场','↓','原路返回']:['出站','原路返回','↓','大厅南侧']]);
 const people=hallPeople(v,seated,Y,[-1,1].flatMap(a=>[
  {x:6*a,count:4,pose:(t,i)=>({x:6*a,z:(i*6.42+t*.84)%30-16,h:0,s:.84})},
  {x:-5,level:1.58,count:6,pose:(t,i)=>({x:-4.8+a*.68,z:((i*9.26+t*.73)%48-24)*a,h:a>0?0:pi,s:.73})}
 ]),h.seats,freight?6:18);
 const train=rollingStock(ctx,v.root,s.kind,s.stockId,undefined,{paihe:s.key===paiheRailKey}),window=windowFor(track);
 const walker=venueWalker(v,[0,-18.35,0,Y,west?.206:.054],(x,z,y)=>y>2?h.free(x,z,y)?Y:null:x> -13.72&&x<-2.12&&Math.abs(z)<192&&yard?.free(x,z)?1.58:null);
 const p=walker.p;
 let phase='hall',ticket=false,t=0,cabin,shift=track.shift(t),count=0,returned=false;
 const prompt=()=>phase==='cabin'?cabin.prompt:phase==='hall'?
  p.z<-17&&Math.abs(p.x)<6?'出站':Math.abs(p.x)<6&&p.z>12?'检票 · 进入'+track.platform+' 站台':
   Math.abs(Math.abs(p.x)-9.7)<3&&Math.abs(p.z+10)<2.5?'领取车票':'':
  p.z<-6&&p.z>-12?'返回站厅':(Math.abs(p.z)<4||(!freight&&Math.abs(p.z+23.5)<2.1))&&p.x> -6?
   (returned||shift.door>.84?'上车 · '+track.number:shift.visible&&shift.t<26?'等待开门':'呼叫下一班列车'):'';
 function use(toast){
  if(phase==='cabin'){
   if(cabin.use(toast)!=null){phase='platform';track.hidden=false;window.reset();returned=true;walker.place(-3.55,cabin.status.car?-23.5:0,.104,0,1.58);}
   return true;
  }
  const action=prompt();
  if(action==='出站')return false;
  if(action==='领取车票'){ticket=true;audio.playGateScan();toast(track.number,track.platform+' 站台 · '+s.line);}
  if(action.startsWith('检票')){
   ticket=true;phase='platform';audio.playGateScan();
   yard??=platformScene(v,{name:s.name,service:track.number,number:track.platform,level:1.58,doors:freight?[]:[0,-23.5],passenger:!freight});
   walker.place(-4.7,0,.151,.064,1.58);
   if(shift.door<.85||shift.t>42)track.call(t);
   toast(track.platform+' · '+track.number,'开门后按 F 上车，沿站台后退至出口标牌可回站厅。');
  }
  if(action==='返回站厅'){phase='hall';walker.place(1.25,13.67,pi,0,Y);}
  if(action.startsWith('呼叫'))track.call(t);
  if(action.startsWith('上车')){
   cabin??=freight?locomotive(ctx,entry,audio,window):railCabin(T,materials,entry,seated,audio,window);
   cabin.board(!freight&&p.z<-20?1:0,returned?41:Math.min(shift.t,44));track.hidden=true;phase='cabin';audio.playDoorChime();
  }
  return true;
 }
 v.finish();
 return {visit:entry,use,get prompt(){return prompt();},
  get transportView(){return phase==='cabin'?cabin.transportView:null;},
  get railway(){return {...(phase==='cabin'?cabin.status:{}),phase,ticket,number:track.number,shift,count};},
  get mode(){return phase==='cabin'?cabin.mode:s.name+' · '+(phase==='hall'?(freight?'货运调度中心':'候车大厅'):track.platform+(freight?'':' 站台'));},
  get detail(){return phase==='cabin'?cabin.detail:phase==='hall'?
   (west&&p.z<-17&&Math.abs(p.x)<6?'出站至东广场 · 地铁 3 / S1 换乘通道尚未还原。':track.number+'   '+s.line+'  ·  直行检票进站'):(returned?'本站停车':shift.phase)+'    |    出口在站台导向牌下方';},
  get soundRoom(){return phase==='cabin'?'rail':'station';},get sound(){return phase==='cabin'?cabin.sound:null;},
  get position(){return phase==='cabin'?cabin.position:walker.position;},
  positionAt(...a){walker.place(...a);},orbit(...a){(phase==='cabin'?cabin:walker).orbit(...a);},
  drawMap(g){if(phase==='cabin')cabin.drawMap(g);else venueMap(g,p,[],phase==='hall'?[-W,-22,W,22]:[-14,-195,1,195],s.name,phase==='hall'?[[0,14,cream]]:[[-3,0,cream],[-5,-9,cream]]);},
  frame(renderer,aspect,keys,dt,time){
   t=time;if(phase==='cabin'){cabin.frame(renderer,aspect,keys,dt,t);return;}
   walker.step(keys,dt);board(time);shift=track.shift(t);count=people(p,t);
   yard?.update(phase==='platform',t);
   train.root.visible=phase==='platform'&&(shift.visible||returned);
   train.root.position.set(0,.08,(returned?0:shift.offset)+16.85+(s.kind==='express'?train.spacing:freight?-17:0));
   train.door(returned?1:shift.door);walker.look(renderer,aspect,dt);
  },
  dispose(){track.hidden=false;cabin?.dispose();window.reset();train.dispose();v.dispose();}};
}
