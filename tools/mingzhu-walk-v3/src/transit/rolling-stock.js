import {formedBody,profileAt,vestibule,coachMark} from '../vehicles/vehicle-shell.js';
import {railProfile} from '../world/transport-profiles.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {coachSpacing,coachDoor,southTrain} from '../landmarks/south/south-rail.js';
import {pivot,hubFinish,cloud,steel,rubber,charcoal,panel} from '../landmarks/hub-kit.js';
import {seedOf} from '../core/city-simulation.js';
import {paiheCarrier,paiheCarrierBody} from './paihe-auto-loading.js';
export {paiheLoadingYard} from './paihe-auto-loading.js';
export {northRailKey,northLoadingYard} from './hefei-north-freight.js';
export {northShuntPlan,northShuntTrain} from './hefei-north-shunt.js';

export const trainKinds={emu:['高速动车组',6,66],express:['普速客车',5,31],freight:['货运机车',7,19],metro:['市域列车',4,23]};
export function railClass(name){
 return /轨道交通/.test(name)?'metro':/客专|沪蓉|高速|新客/.test(name)?'emu':/专用|联络|绕行|双雷|淮南/.test(name)?'freight':'express';
}
function locomotiveBody(T,k,car,L,p){
 const coat=interiorFinish(T,'rollingEnamel'),steelSkin=interiorFinish(T,'steel'),glass=hubFinish(T,'window');
 const box=(x,y,z,...a)=>k.box(x,y,z-8,...a),freight=p.kind==='freight';
 const ends=L/2;
 // Taper the cab shoulders into the raked windscreens at both ends.
 const section=[[0,1,3.94],[.56,1,3.94],[.87,.994,3.87],[.942,.97,3.79],[.993,.874,2.66],[1,.814,2.05]];
 formedBody(T,car,'双端司机室 · '+p.stock,patch=>{
  for(const a of [-1,1]){
   patch(14,28,(s,t)=>{
    const [w,h]=profileAt(section,t),r=Math.PI*2*s;
    const q=x=>Math.sign(x)*Math.abs(x)**.28;
    return [1.59*w*q(Math.sin(r)),1.31+(h-1.31)*(.5+.5*q(Math.cos(r))),-8+a*ends*t];
   },p.ink);
  }
 },'engine/'+L+'/'+p.ink);
 k.finishBox(coat,0,1.60,-8,3.14,.61,L,rubber);
 for(const a of [-1,1]){
  box(1.59*a,1.825,0,.041,.124,L*.946,p.accent);
  k.finishBox(coat,1.587*a,2.79,-8,.045,1.73,.623*L,freight?p.accent:p.ink);
  for(let j=0;j<9;j++)box(a*1.59,3.59,-L*.37+j*L*.0925,.024,.204,L*.081,'#36414a');
  for(const s of [-1,1]){
   box(a*1.59,2.81,s*L*.394,.037,2.06,1.25,rubber);
   box(a*1.61,2.8,s*L*.394,.031,1.99,1.17,p.ink);
   k.finishBox(glass,1.63*a,3.03,s*L*.394-8,.031,.754,.834,'#345365');
   box(a*1.625,2.49,s*L*.394+.38,.06,.073,.23,steel);
   for(let j=0;j<3;j++)box(a*1.54,1.02+.175*j,s*L*.394,.24,.057,.78,steel);
   k.finishBox(glass,1.482*a,3.07,s*L*.45-8,.088,.865,L*.048,'#243c4c',-.205*s*a);
  }
  const at=ends-.37;
  box(0,1.96,a*(ends-.04),2.73,1.24,.13,freight?p.accent:p.ink);
  box(0,3.06,a*(ends-.45),2.65,1.11,.172,'#1b272e',0,-a*.38);
  for(const b of [-1,1]){
   k.finishBox(glass,b*.618,3.078,a*(ends-.341)-8,1.134,.876,.072,'#46687d',0,-a*.38);
   k.rod(b*.926,2.68,a*(ends-.11)-8,b*.43,3.146,a*(ends-.306)-8,.026,rubber);
   box(b*1.11,2.1,a*(ends+.041),.361,.682,.117,'#425469');
   for(const y of [1.96,2.25])k.cyl(b*1.11,y,a*(ends+.106)-8,.212,.06,.212,y>2?'#fff5c2':'#e4503e',0,Math.PI/2);
   for(let j=0;j<4;j++)box(b*(.546+j*.218),.953,a*(ends+.017),.095,.43,.114,'#dfb14a',0,0,-.54);
  }
  box(0,.923,a*ends,2.77,.52,.116,'#232e36');
  box(0,1.051,a*(ends+.18),.474,.43,.308,'#4f5151');
  box(0,3.924,a*(at-1.46),1.3,.284,.46,p.ink);
  for(const b of [-.213,.213])k.cyl(b,3.962,a*(at-1.21)-8,.188,.12,.188,'#fff8df',0,Math.PI/2);
  const base=a*L*.286;
  for(const b of [-1,1]){
   k.cyl(b*.5,4.12,base-8,.17,.48,.17,'#82583c');
   k.rod(b*.54,4.36,base-8,b*.54,5.05,base-8-1.89*a,.08,rubber);
   k.rod(b*.54,5.05,base-8-1.89*a,b*.54,5.78,base-8,.063,rubber);
  }
  box(0,5.802,base,2.12,.079,.23,rubber);
  box(0,4.34,base,1.51,.11,.94,rubber);
 }
 for(let j=0;j<p.fan;j++){
  const z=2.14*(j-(p.fan-1)/2);
  k.cyl(0,4.031,z-8,1.62,.227,1.62,charcoal);
  for(let l=-p.ribs;l<=p.ribs;l++)box(l*.74/p.ribs,4.152,z,.037,.034,1.53*Math.sqrt(1-(l/(p.ribs+1))**2),steel);
 }
 for(const a of [-1,1]){
  const paint=freight?'#b5c8ca':p.ink;
  k.staticTransitPanel(a*1.62,2.808,-8,L*.39,1.178,{title:'和 谐    '+p.stock+' · '+p.serial,bg:paint,accent:paint},a*Math.PI/2,true,384);
 }
 k.face(0,2.019,ends-7.96,1.61,.47,panel(p.stock+'  '+p.serial,'',p.ink),0,true,192);
}
function coachBody(T,materials,car,k,L,p,i,doors){
 const coat=interiorFinish(T,'rollingEnamel'),metal=interiorFinish(T,'steel'),glass=hubFinish(T,'window');
 const left=-L/2-8,right=L/2-8,center=-8,span=L-5.2;
 const gate=coachDoor,other=2*center-gate;
 const stripe='#e4be6a',trim='#bebfaa';
 k.finishBox(coat,0,1.252,center,3.1,.46,L,p.coach);
 k.finishBox(coat,0,3.759,center,3.04,.346,L-.05,p.coach);
 k.finishBox(metal,0,4.001,center,2.68,.279,L-.04,'#a8afb5');
 for(const z of [left+2.4,right-2.4])k.finishBox(metal,0,4.223,z,1.82,.312,3,'#afb7b8');
 for(const [a,b] of [[left,gate-.703],[gate+.703,other-.703],[other+.703,right]]){
  k.finishBox(coat,0,2.53,(a+b)/2,3.14,2.12,b-a,p.coach);
  for(const s of [-1,1]){
   k.box(1.579*s,1.968,(a+b)/2,.03,.12,b-a,stripe);
   k.box(1.579*s,3.332,(a+b)/2,.03,.063,b-a,stripe);
  }
 }
 coachMark(T,k,materials,i-1,true);
 for(const s of [-1,1]){
  for(let j=-5;j<=5;j++){
   const z=center+j*(span-2.82)/10;
   k.box(1.583*s,2.66,z,.045,1.074,1.117,trim);
   k.box(1.609*s,2.66,z,.034,.997,1.04,rubber);
   k.finishBox(glass,1.63*s,2.66,z,.031,.923,.983,j%4?'#426175':'#748189');
   if(p.strap)k.box(1.65*s,2.61,z,.027,.045,1.02,trim);
  }
 }
 for(const [z,b] of [[gate,-1],[other,1]]){
  vestibule(k,z,1.567,1.486,coat,metal,interiorLight(T));
  for(const s of [-1,1]){
   const leaf=pivot(T,car,'客车门',s*1.62,0,z),d=landmarkKit(T,materials,leaf,()=>0);
   d.finishBox(coat,0,2.53,0,.082,2.08,1.388,p.coach);
   d.box(.053*s,2.82,0,.028,.885,.892,trim);d.finishBox(glass,.074*s,2.82,0,.022,.78,.8,'#38505c');
   d.box(.059*s,1.96,0,.045,.126,1.37,stripe);d.box(.073*s,2.237,-b*.516,.049,.059,.188,steel);
   d.finish();if(s<0)doors.push({leaf,z,b});
  }
 }
 k.finishBox(interiorFinish(T,'ribbedMetal'),0,2.458,right+.22,1.96,2.53,.622,rubber);
}
export function rollingStock(ctx,parent,kind,id,count,{paihe=false,loading=false}={}){
 const {T,materials}=ctx,seed=seedOf(id),p=railProfile(kind,id);
 const [name,n,speed]=trainKinds[kind];count??=n;
 if(kind==='emu'){
  const model=southTrain(T,materials,parent,count,1,p.nose);
  model.root.name=name+' · '+id;return {...model,spacing:coachSpacing,speed,kind};
 }
 const root=pivot(T,parent,name+' · '+id),freight=kind==='freight',metro=kind==='metro',doors=[];
 const spacing=freight?paiheCarrier.spacing:metro?20:coachSpacing;
 const auto=freight&&paihe&&count===paiheCarrier.count;
 root.userData.variant=freight?p.stock+' '+(auto?'商品车双层运输车':p.wagon):metro?'市域':p.stock+' 客车';
 if(metro)p.coach='#3d888e';
 let loadingGate;

 for(let i=0;i<count;i++){
  const engine=!i&&!metro,carrier=auto&&i>=count-paiheCarrier.slots;
  const car=pivot(T,root,engine?'电力机车':carrier?'封闭式双层商品车车厢':freight?'平车':'客车',0,0,-i*spacing);
  let finishCarrier;
  const k=landmarkKit(T,materials,car,()=>0),L=auto?paiheCarrier.length:spacing-.56;
  // Reference point matches the first passenger door offset in rail-cabin.
  const box=(x,y,z,...a)=>k.box(x,y,z+paiheCarrier.zero,...a);
  box(0,.92,0,2.88,.51,L,rubber);box(0,1.26,0,3.16,.14,L,steel);
  box(0,.77,L/2,.43,.34,1.13,charcoal);
  for(const side of [-1,1]){
   const u=(L/2-2.6)*side;
   box(0,.56,u,2.62,.56,3.75,rubber);
   for(const d of [-1.06,1.06])k.cyl(0,.43,u+d-8,.9,2.67,.9,'#4c5053',Math.PI/2,Math.PI/2);
  }
  if(engine||!freight){
   if(engine)locomotiveBody(T,k,car,L,p);
   else coachBody(T,materials,car,k,L,p,i,doors);
  }else if(carrier)finishCarrier=paiheCarrierBody(T,k,car,materials,loading&&i===count-1);
  else if(p.wagon==='罐车'){
   k.cyl(0,2.77,-8,2.76,L-1.65,2.76,p.tank,0,Math.PI/2);
   for(const a of [-1,1])k.ball(0,2.77,-8+a*(L/2-.88),2.76,2.76,1.21,steel);
   box(0,4.2,0,.91,.25,.97,charcoal);
   for(const d of [-6.7,-2.46,2.46,6.7])k.cyl(0,2.77,-8+d,2.82,.116,2.82,rubber,0,Math.PI/2);
   for(const a of [-1,1])box(1.39*a,2.83,0,.08,.116,L-1.71,'#e6b55e');
  }else if(p.wagon!=='箱车'){
   const van=p.wagon==='棚车',h=van?2.98:1.94,color=['#504542','#704639','#404446'][(i+seed)%3];
   if(van)box(0,1.34+h,0,2.87,.25,L,'#61605b');
   else for(let j=0;j<9;j++)k.ball(0,2.83,j*1.862-15.45,2.89,.96,3.18,'#2d2c2b');
   for(const a of [-1,1]){
    box(0,1.34+h*.5,a*(L*.5-.07),3.1,h,.14,color);
    box(1.48*a,1.34+h*.5,0,.115,h,L,color);
    for(let j=-7;j<=7;j++)box(a*1.56,1.34+h*.5,j*1.287,.08,h,.119,color);
    box(a*1.557,1.36+h,0,.13,.115,L,color);
    if(van)box(a*1.598,2.77,0,.071,2.67,3.21,rubber);
   }
  }else for(const j of [-1,0,1])container(k,(seed+i*3+j)>>>0,0,1.34,j*6.22-8);
  k.finish();if(finishCarrier)loadingGate=finishCarrier();
 }
 return {root,kind,spacing,speed,loadingGate,door(f){for(const d of doors)d.leaf.position.z=d.z+d.b*1.36*f;},dispose(){
  // Only the locomotive's painted serials belong to a single interior visit.
  root.traverse(o=>{
   if(o.isMesh&&!o.isInstancedMesh&&o.material.toneMapped===false&&o.material.map?.isCanvasTexture){
    o.material.map.dispose();o.material.dispose();
   }
  });
 }};
}
export function container(k,seed,x,y,z,angle=0){
 const tint=['#235566','#aa523d','#ac772d','#487269','#415983','#913e33'][seed%6],c=Math.cos(angle),s=Math.sin(angle);
 const box=(u,h,v,w,b,d,color)=>k.box(x+c*u+s*v,y+h,z-s*u+c*v,w,b,d,color,angle);
 box(0,1.27,0,2.43,2.54,6,tint);
 for(const a of [-1,1]){
  for(let r=-6;r<=6;r++)box(1.223*a,1.26,r*.451,.054,2.3,.079,tint);
  for(const b of [-1,1])box(1.194*b,1.28,a*2.98,.082,2.56,.094,steel);
  box(a*1.246,1.77,-1.43,.06,.35,1.93,cloud);
 }
}
export function runConsist(model,path,d,ground){
 for(const [i,car] of model.root.children.entries()){
  const a=d-i*model.spacing;
  car.visible=a>0&&a<path.length;
  if(!car.visible)continue;
  const aligned=path.carAt?.(a),p=aligned??path.at(a,8);
  car.position.set(p.x,aligned?p.y:ground(p.x,p.z)+p.y+.22,p.z);car.rotation.set(p.pitch,p.heading,0,'YXZ');
 }
}
