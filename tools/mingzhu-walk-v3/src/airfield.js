import {core,front,worldDoor,doors,insideHall,height} from './terminal-plan.js';
import {terminalShell} from './terminal-shell.js';
import {thresholdExtension,runwayHalfWidth} from './airport-flight.js';
import {landmarkKit} from './landmark-kit.js';
import {airliner} from './airport-aircraft.js';
import {airportPlan} from './airport-plan.js';
import {hubFinish,panel,pivot,hubVehicle,linePose,steel,cloud,charcoal,ocean} from './hub-kit.js';
import {interiorContact} from './interior-finishes.js';
import {actor,walk} from './daily-life.js';

const pi=Math.PI,clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const gold='#e8b64e',white='#f6f4e7';
function arcRoof(k,T,x,z,width,depth,base,yaw=0,panels=24){
 const size=width/panels,c=Math.cos(yaw),s=Math.sin(yaw);
 const wave=t=>base+2.33*Math.cos(2*pi*t)+.88*Math.cos(6*pi*t);
 for(let i=0;i<panels;i++){
  const q=(i+.5)/panels-.5,u=q*width,a=wave(q-.5/panels),b=wave(q+.5/panels);
  const slope=Math.atan2(b-a,size),w=Math.hypot(size,b-a)+.055,y=(a+b)*.5;
  k.finishBox(hubFinish(T,'alloy'),x+c*u,y,z-s*u,w,.66,depth,cloud,yaw,0,slope);
  for(const t of [-1,1]){
   k.box(x+c*u+s*depth*.496*t,y-.42,z-s*u+c*depth*.496*t,w,.31,.32,white,yaw,0,slope);
   k.box(x+c*u+s*depth*.494*t,y-.78,z-s*u+c*depth*.494*t,w,.33,.44,ocean,yaw,0,slope);
  }
  if(i%3===1)k.finishBox(hubFinish(T,'glass'),x+c*u,y+.41,z-s*u,w*.46,.17,depth*.72,steel,yaw,0,slope);
 }
}
// Original public entrance, now the museum and east concourse of T1.
export function eastHall(T,k){
 const glass=hubFinish(T,'glass');
 for(let i=-14;i<=14;i++){
  const x=i*6.25;
  k.finishBox(glass,x,14.75,-29.1,6.21,8.6,.4,cloud);
  k.box(x-3.09,14.5,-28.8,.19,9.43,.48,steel);
  if(Math.abs(i)>2)k.finishBox(glass,x,5.47,-29.38,6.16,10.7,.27,cloud);
  if(i%4===0)for(const side of [-1,1])k.rod(x,5,-24,x+side*5,17.7,-24,.27,cloud);
 }
 k.box(0,18.98,-29,187,.42,1.25,cloud);
 arcRoof(k,T,0,-51,201,70,20.4,0,32);
 k.face(0,15.05,-27.35,53,4.87,panel('合肥骆岗    T1','HEFEI LUOGANG    •    东航站楼    A01 — A03','#164562'),0,true,1024);
}
function hall(ctx,root,k,plan,H,solid){
 const {T}=ctx,{center:d,spans,at,yaw}=plan,land=core+front;
 const glass=hubFinish(T,'glass'),base=H(core,d);
 const shell=pivot(T,root,'凤凰翼 · 三层航站楼',core,base,d,pi/2);
 terminalShell(ctx,shell);
 // Each pier has its own collision envelope via insideHall. Only the
 // deep centre and front block need static physics bodies.
 solid(...at(core,d),58,58,39,0,yaw);
 solid(...at(core-117,d),44,107,29,0,yaw);
 // Elevated drop-off above arrivals, with a protected through route below.
 k.box(land-11,13.66,d,16,.83,spans+24,steel);
 k.box(land-11,14.09,d,15.7,.12,spans+24,'#545e62');
 k.box(land-18.67,14.62,d,.19,.84,spans+23,white);
 k.box(land-3,14.11,d,5.93,.18,spans+23,cloud);
 for(let i=-13;i<=13;i++){
  if(doors.every(x=>Math.abs(x-i*9)>8))k.box(land-5.85,14.62,d+9*i,.19,.84,8.96,white);
 }
 for(let i=-10;i<=10;i++){
  k.box(land-10.1,14.19,d+12*i,.17,.035,5.8,cloud);
  if(i%2===0&&doors.every(x=>Math.abs(x-i*12-5)>4))for(const offset of [-15,-7])k.cyl(land+offset,6.93,d+12*i+5,.98,13.82,1.25,steel);
 }
 for(const sign of [-1,1]){
  const z=d+sign*(spans/2+93.5);
  k.box(land-11,6.83,z,16,.49,163.9,'#666c71',0,sign*.0865);
  for(const u of [-18.84,-3.16])k.box(land+u,7.56,z,.22,1,163.9,steel,0,sign*.0865);
 }
 for(const [j,offset] of doors.map(x=>-x).entries()){
  const z=d+offset;
  for(const y of [0,14.2]){
   k.box(land-1,y+2.5,z,2,5,14,'#182f3f');
   for(let a=-2;a<=2;a++){
    k.finishBox(glass,land-2.03,y+1.98,z+a*2.54,.10,3.86,2.49,white);
    k.box(land-2.12,y+1.21,z+a*2.54,.05,.104,2.46,'#b4e3e1');
   }
   k.face(land-2.14,y+4.39,z,12,1.14,panel((j+1)+' 号门    '+(y?'国内出发    DEPARTURES':'到达大厅    ARRIVALS'),'',y?'#145176':'#146559'),-pi/2,true,512);
  }
 }
 k.box(land-3.1,23.8,d,2.81,6,88,charcoal);
 k.face(land-4.56,23.8,d,87.9,5.92,panel('合肥骆岗国际机场    T2','HEFEI  LUOGANG   |   TERMINAL 2','#103556'),-pi/2,true,1536);

 for(let i=-13;i<=13;i++)if(i%3){
  const z=d+14*i;k.cyl(land-24,5.49,z,.109,10.98,.21,charcoal);
  k.box(land-24,11,z,3.45,.16,.55,white);k.box(land-24,10.86,z,3.14,.14,.43,'#fff1b6');
 }
 // Ramp control, ground equipment depot, cargo and support sheds.
 const tx=-170,tz=914;
 k.cyl(tx,17,tz,4.25,34,6,steel);k.cyl(tx,36,tz,9,5,4.5,cloud);
 k.cyl(tx,41,tz,10.14,5.46,8.9,'#244656');k.cyl(tx,44.33,tz,10.6,.83,10.4,steel);
 k.cyl(tx,48.7,tz,.16,9,.25,white);k.ball(tx,53.4,tz,.67,.67,.67,'#e33b21');
 for(let i=0;i<12;i++){
  const a=i*pi/6;k.rod(tx+8.81*Math.cos(a),38.6,tz+8.81*Math.sin(a),tx+10*Math.cos(a),43.7,tz+10*Math.sin(a),.134,steel);
 }
 solid(...at(tx,tz),4.34,4.34,36,0,yaw);
 for(const [z,title] of [[852,'消防救援'],[1636,'机务维修'],[1790,'航空货运'],[1912,'地面保障']]){
  k.box(-193,6.25,z,36,12.5,78,'#bdc9cc');
  k.finishBox(hubFinish(T,'alloy'),-193,12.57,z,38,.51,80,white);
  for(const u of [-24,0,24]){
   k.box(-174.8,5.2,z+u,.36,9.95,21,ocean);
   for(let y=2;y<10;y+=1.3)k.box(-174.54,y,z+u,.09,.11,21,steel);
  }
  k.face(-174.2,11.4,z,21,1.86,panel(title,'','#1d546b'),pi/2,true,384);
  solid(...at(-193,z),18,39,12,0,yaw);
 }
}
function buildStand(ctx,parent,s,plan,H,solid){
 const {T,materials}=ctx,{x,z,gate}=s;
 const root=pivot(T,parent,'机位 '+gate,x,H(x,z),z,s.angle??0);
 const k=landmarkKit(T,materials,root,()=>0);
 const side=s.span/2+2.3;
 k.box(.62,.181,0,s.length+14,.036,.18,gold);
 for(const t of [-1,1]){
  k.box(0,.186,side*t,s.length+11,.028,.13,'#bb4d3e');k.box(-13,.198,t*2,.25,.034,4.1,gold);
  for(let j=0;j<4;j++){
   k.cyl(j*6-10,.33,(side-1)*t,.08,.37,.196,'#ee7440');
   k.cyl(j*6-10,.38,(side-1)*t,.14,.072,.15,white);
  }
 }
 let bridge,stairs;
 if(!s.remote){
  const length=s.port?36:54,anchor=s.length*.35+11.7,h=s.wide?4.48:3.24;
  const rise=6.8-h,reach=length-anchor;
  k.finishBox(hubFinish(T,'glass'),-(length+anchor)/2,1.26+(6.8+h)/2,-5,Math.hypot(reach,rise)+1.83,2.65,3.09,cloud,0,0,-Math.atan2(rise,reach));
  k.cyl(-anchor,h*.5,-5,1.84,h,1.76,cloud);
  k.face(1.91-anchor,h+1.38,-5,3,2.45,panel(gate,'GATE',s.accent),pi/2,true,256);
  solid(...plan.at(x-anchor*Math.cos(s.angle)-5*Math.sin(s.angle),z+anchor*Math.sin(s.angle)-5*Math.cos(s.angle)),1.6,1.6,h,0,plan.yaw+s.angle);
  bridge=pivot(T,root,gate+' 伸缩登机桥',-anchor,h,-5,-Math.atan2(s.wide?1.25:2.79,11.58));
  const b=landmarkKit(T,materials,bridge,()=>0);
  b.box(6,.03,0,12.2,.34,2.83,steel);b.box(6,2.46,0,12.24,.25,2.84,cloud);
  for(let i=0;i<10;i++){
   b.box(.6+1.2*i,1.16,0,1.15,2.3,2.58,i%2?'#416c7c':'#517f8b');
   b.box(i*1.2,1.23,0,.105,2.4,2.72,cloud);
  }
  for(let i=0;i<7;i++)b.box(11+i*.179,1.17,0,.119,2.71,2.96,'#3c4650');
  b.box(8.42,-1.31,0,.41,2.44,1.12,charcoal);
  b.rod(8.42,-2.84,-.69,8.42,-2.84,.69,.379,'#2b333d');b.finish();
 }else if(!s.cargo){
  stairs=hubVehicle(ctx,root,'stairs',s.i);
  stairs.position.set(-13.51,.16,-5.85);stairs.rotation.y=pi;
 }
 k.finish();return {root,bridge,stairs};
}
function farJet(ctx,root,s){
 const k=landmarkKit(ctx.T,ctx.materials,root,()=>0);
 k.ball(0,4,0,4.15,4.24,38,white);k.box(0,4.02,1.3,3.93,1.1,29,s.airline.stripe);
 for(const side of [-1,1]){
  k.box(side*8.75,3.37,-1,17.28,.62,4.81,white,side*.36);
  k.box(side*6,2.5,2.83,2.25,2.26,4.04,steel);
  k.box(side*3.82,5,-15,7.52,.44,2.7,s.airline.fin,side*.39);
 }
 k.box(0,8.16,-14.83,.44,7.92,4.86,s.airline.fin,0,-.36);k.finish();
}
export function airportWorld(ctx,world,ground,map,solid){
 const {T,materials}=ctx,plan=airportPlan(map.originalRunway),{at,axis,center,slots,wall,depth}=plan;
 const [ox,oz]=at(0,0),H=(x,z)=>ground(...at(x,z)),land=wall-depth;
 // Flight borrows the world layer and temporarily enables it. Distance
 // culling belongs to the child so the street layer's visibility is preserved.
 const layer=pivot(T,world,'骆岗 · T2 西航站区');
 layer.userData.infillTransit=true;
 const root=pivot(T,layer,'航站区与运行机队',ox,0,oz,axis.yaw);
 const fixed=pivot(T,root,'航站楼与机坪'),k=landmarkKit(T,materials,fixed,H);
 const tide=hubFinish(T,'deck');
 hall(ctx,fixed,k,plan,H,solid);
 // Large slabs follow the measured ground rather than one level sheet.
 for(let z=126-thresholdExtension;z<2440;z+=14){
  k.finishBox(tide,-62,.115,z,27,.124,14.13,'#92989c');
  k.box(-62,.197,z,.18,.021,14.04,gold);
  for(const side of [-1,1]){
   k.box(-62+side*12.84,.197,z,.158,.025,14.05,white);
   k.box(-62+side*12.12,.197,z,.122,.024,14.05,white);
   k.box(-62+side*13.1,.23,z,.35,.179,.36,'#499aca');
   k.box((runwayHalfWidth-1)*side,.24,z,.34,.22,.49,'#fbeac0');
  }
  if(z>=820&&z<=1954){
   for(let x=z>1540?-168:-140;x< -77;x+=14)k.finishBox(tide,x,.109,z,14.02,.125,14.02,'#d9dbdb');
   const lane=serviceLane(z),yaw=Math.atan2(serviceLane(z+7)-serviceLane(z-7),14);
   const section=Math.hypot(14,serviceLane(z+7)-serviceLane(z-7))+.22;
   k.box(lane,.241,z,8,.02,section,'#535e64',yaw);k.box(lane,.292,z,.15,.02,6.27,white,yaw);
   for(const x of [lane-3.9,lane+3.9])k.box(x,.292,z,.17,.019,section,white,yaw);
  }
  if(z>913&&z<1543){
   for(let x=-154;x>=land+3;x-=25){
    if(insideHall(center-z,x-core,28))continue;
    k.finishBox(tide,x,.082,z,25.02,.131,14.02,'#d8dcdb');
   }
  }
  if(z>940&&z<1510){
   k.finishBox(tide,land-18,.094,z,38,.134,14.17,steel);
   k.box(land-25,.179,z,14,.022,14.15,'#4d5c66');k.box(land-25,.22,z,.15,.011,5.94,white);
  }
 }
 for(const [d,side] of [[152-thresholdExtension,-1],[axis.length-452,1]])for(let j=0;j<24;j++){
  const a=(j+.5)*pi/24,x=-31+31*Math.cos(a),z=d+side*31*Math.sin(a);
  k.finishBox(tide,x,.117,z,25,.08,5.91,'#a6aaa6',-a*side);
  k.box(x,.213,z,.23,.02,4.22,gold,-a*side);
 }
 for(const s of slots)if(s.offset>=0||s.remote){
  k.box((s.x-62)/2,.205,s.z,-s.x-62,.022,.167,gold);
 }
 k.finish();
 const jets=slots.map(s=>{
  const a=pivot(T,root,s.gate+' · '+s.model+' '+s.flight);
  const far=pivot(T,a,'远景客机');farJet(ctx,far,s);far.scale.set(s.span/34.1,s.high/12,s.length/37.57);
  const stand=buildStand(ctx,fixed,s,plan,H,solid);
  return {s,a,far,stand};
 });
 const service=[];
 function fleet(kind,id,pts,speed,offset=0){
  service.push({id,route:linePose(pts,true),speed,offset,kind});
 }
 const circle=(x,X,z,Z)=>[[x,z+7],[x,Z-7],[x+3,Z],[X-3,Z],[X,Z-7],[X,z+7],[X-3,z],[x+3,z]];
 function serviceLane(z){return -110-48*clamp((z-1450)/121);}
 const lane=[[-112.42,902],[-112.42,1450],[-160.42,1571],[-160.42,1930],[-155.58,1930],[-155.58,1571],[-107.58,1450],[-107.58,902]];
 for(const [i,kind] of ['shuttle','catering','tractor','van','shuttle','tanker','freight','tractor','shuttle','rescue'].entries()){
  fleet(kind,i,lane,6.2,i*196);
  if(kind==='tractor')for(let j=1;j<=3;j++)fleet('baggage',i+j,lane,6.2,i*196-j*3.56);
 }
 for(let i=0;i<5;i++)fleet(i%2?'shuttle':'van',41+i,circle(land-28,land-22,977,1484),7.36,212*i);
 for(let i=0;i<3;i++){
  const v=hubVehicle(ctx,root,['fork','freight','catering'][i],55+i);
  v.position.set(-168,H(-168,1786+13*i)+.17,1786+13*i);v.rotation.y=pi/2;
 }
 for(let i=0;i<4;i++){
  fleet(i?'van':'shuttle',80+i,circle(land-15.6,land-9.1,1119,1341),5.22,114*i);
  service.at(-1).upper=true;
 }
 const entry=[];
 const views={};
 for(const [j,u] of doors.map(x=>-x).entries()){
  const z=center+u,[x,Z]=at(...worldDoor(j,center)),name='骆岗机场 T2 · '+(j+1)+' 号门',key=j===2?'airportT2':'airportT2Door'+j;
  entry.push({name,key,x,z:Z,kind:'hubAir',exitYaw:axis.yaw-pi/2,index:j});
  views[key]={label:name+(j===2?' · 3F 国内出发':' · 1F 到达大厅'),pose:[x,Z,axis.yaw+pi/2,j===2?14.18:0]};
 }
 for(const [key,name,x,z,turn] of [['airportT2Square','T2 交通中心 · 航站楼全景',land-48,center,pi/2],['airportTower','西区塔台',-145,906,-1.23],['airportTarmac','T2 机坪 · 登机廊桥',-119,1160,-1.28],['airportCargo','航空货站 · 远机位',-90,1890,-2.55],['airportTaxiway','滑行道观景点',-44,661,-1.63]]){
  views[key]={label:'骆岗机场 · '+name,pose:[...at(x,z),axis.yaw+turn]};
 }
 const people=[];
 const stat={planes:jets.length,bridges:plan.main.length,remote:slots.length-plan.main.length,service:service.length+3+plan.main.length,gates:entry.length};
 function update(p,t,night=0,flying=false,activeGate){
  const [d,u]=axis.locate(p.x,p.z),dist=Math.hypot(u+268,d-center);
  root.visible=dist<(flying?8700:p.overview?5000:3200);if(!root.visible)return;
  fixed.visible=dist<(flying||p.overview?5400:2240);
  let docked=0,airborne=0,boarding=0;
  for(const v of jets){
   const {s,a,stand,far}=v,h=plan.state(s,t),r=Math.hypot(d-h.z,u-h.x);
   v.pose=h;
   a.visible=s.gate!==activeGate&&r<(flying?5800:Math.max(1980,2*h.alt+1500))&&!(flying&&r<112&&Math.abs(p.altitude-h.alt)<65);
   if(h.docked)docked++;if(h.alt>1)airborne++;if(h.boarding)boarding++;
   stand.root.visible=Math.hypot(d-s.z,u-s.x)<(flying?1750:850);
   if(stand.bridge)stand.bridge.scale.x=.47+.53*(s.gate===activeGate?0:h.bridge);
   if(!s.remote&&stand.root.visible&&!stand.cart){
    stand.cart=hubVehicle(ctx,stand.root,['tractor','catering','van'][s.i%3],s.i);
    stand.cart.position.set(-s.length*.30,.18,11.25);stand.cart.rotation.y=pi;
   }
   if(stand.cart){
    const f=clamp(h.bridge*3-2)*clamp(.38+Math.sin(.045*t+s.id)*.84);
    stand.cart.visible=h.docked&&s.gate!==activeGate;
    stand.cart.position.z=15.2-f*8.7;
    if(stand.cart.userData.lift)stand.cart.userData.lift.position.y=s.wide?f*2.5:f*1.07;
   }
   if(stand.stairs)stand.stairs.visible=h.docked;
   if(a.visible&&h.alt<2&&r<720){
    if(!v.shadow){
     v.shadow=pivot(T,root,'机腹与翼下投影');
     const shape=landmarkKit(T,materials,v.shadow,()=>0);
     for(const [width,depth] of [[s.length*.26,s.length*1.22],[s.span*1.02,s.length*.33]]){
      shape.plant(interiorContact(T),0,0,0,width,depth,1,white,0,-pi/2);
     }
     shape.finish();
    }
    v.shadow.visible=true;v.shadow.position.set(h.x,H(h.x,h.z)+.24,h.z);v.shadow.rotation.y=h.yaw;
   }else if(v.shadow)v.shadow.visible=false;
   if(a.visible){
    const detailed=!p.overview&&r<(flying?380:288);
    if(detailed&&!v.near){
     v.near=pivot(T,a,'客机实体');airliner(T,materials,v.near,s.airline,false);
     v.near.scale.set(s.span/34.1,s.high/12,s.length/37.57);
    }
    if(v.near){v.near.visible=detailed;v.near.userData.gear.visible=h.gear;}
    far.visible=!detailed;
    a.position.set(h.x,H(h.x,h.z)+.183+h.alt,h.z);a.rotation.set(h.pitch,h.yaw,h.stage==='盘旋'?-.21:0,'YXZ');
   }
   if(s.gate!==activeGate&&s.offset>=0&&h.stage==='推出'&&!flying&&r<220){
    v.tug??=hubVehicle(ctx,root,'push',s.i);
    v.tug.visible=true;v.tug.position.set(h.x+Math.sin(h.yaw)*s.length*.46,H(h.x,h.z)+.19,h.z+Math.cos(h.yaw)*s.length*.46);v.tug.rotation.y=h.yaw;
   }else if(v.tug)v.tug.visible=false;
  }
  Object.assign(stat,{docked,airborne,boarding});
  for(const f of service){
   const q=f.route.at(t*f.speed+f.offset);
   if(Math.hypot(d-q.z,u-q.x)>(flying?750:367)){if(f.body)f.body.visible=false;continue;}
   f.body??=hubVehicle(ctx,root,f.kind,f.id);
   f.body.visible=true;
   f.body.position.set(q.x,H(q.x,q.z)+(f.upper?14.18:.274),q.z);f.body.rotation.y=q.heading;
   if(f.body.userData.lift)f.body.userData.lift.position.y=Math.max(0,1.1*Math.cos(t*.52));
  }
  for(const person of people)person.group.visible=false;
  if(flying||p.overview||dist>600)return;
  let n=0;
  for(const door of entry){
   if(Math.hypot(p.x-door.x,p.z-door.z)>78)continue;
   const [z]=axis.locate(door.x,door.z);
   for(let i=0;i<8&&n<13;i++){
    const h=(t*1.22+3.35*i)%26,f=h<13?h:26-h,x=land-3.12-f,Z=z+(i%4-1.5)*1.55;
    const person=people[n]??=actor(ctx,root,n%4);n++;person.group.visible=true;
    const upper=i%3===0;
    const X=upper?land-2.62-.182*f:x;
    walk(person,t,X,H(X,Z)+(upper?14.21:.17),Z,h<13?-pi/2:pi/2,.92);
   }
  }
  stat.people=n;
 }
 return {views,plan,jets,service,entry,root,stat,update,threshold:land-3.2,door(x,z,level=0){
   if(Math.abs(level)>.65&&Math.abs(level-14.18)>.7)return;
   const found=entry.find(e=>Math.hypot(x-e.x,z-e.z)<4.05);
   return found?{...found,upper:level>13}:undefined;
  },
  deck(x,z,y,reach=.65){
   const [along,u]=axis.locate(x,z),d=Math.abs(along-center);
   if(d>287||u<land-19||u>land-(d<=124?.3:3))return;
   const h=14.18*clamp((287-d)/163);
   if(Math.abs(h-y)<=reach)return h;
  },
  heightAt(x,z){
   const [along,u]=axis.locate(x,z),dx=center-along,dz=u-core;
   if(Math.abs(dx)>390||u> -130||u<land-28)return;
   if(Math.hypot(along-914,u+170)<10.6)return H(-170,914)+45;
   if(insideHall(dx,dz,-6))return H(core,center)+height(dx,dz)+1.7;
   if(u>=land-19&&u<=land)return H(u,along)+14.18*clamp((287-Math.abs(dx))/163);
  },
  blocked(x,z,vehicle){
   const [d,u]=axis.locate(x,z);
   if(u>25||u< -651||d<39||d>2450)return false;
   if(u< -181&&insideHall(center-d,u-core,vehicle?-1.13:-.36))return true;
   for(const v of jets){
    if(!v.pose||v.pose.alt>4)continue;
    const {x:X,z:Z,yaw:a}=v.pose,dx=u-X,dz=d-Z;
    if(Math.abs(dx*Math.cos(a)-dz*Math.sin(a))<(vehicle?3:2)&&Math.abs(dx*Math.sin(a)+dz*Math.cos(a))<v.s.length/2)return true;
   }
   return false;
  }};
}
