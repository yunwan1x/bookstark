import {placeMarkers} from '../ui/place-markers.js';
import {orderStops} from '../gameplay/order-stops.js';
import {courierStreets} from '../gameplay/courier-streets.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {mealBag} from '../gameplay/courier.js';
import {familyAt} from '../gameplay/street-life.js';

const themes={
 hall:['文化场馆','#6e4037','场馆导览'],book:['校园与阅读','#3c6963','步行导览'],water:['游园地标','#416c73','园区导览'],
 market:['商业地标','#866543','商业街区'],service:['公共服务','#455e73','服务导览'],works:['产业园区','#546971','园区索引'],
 home:['住宅地标','#646d58','社区名牌'],sport:['运动场地','#456e6c','场地导览'],heritage:['历史与宗教建筑','#79654e','建筑铭牌']
};
// This is a gameplay sidewalk information area, not a surveyed door or a 3D prop.
const huilinMarketHint=Object.freeze({
 key:'huilinMarketArea',kind:'walkGuide',x:1264,z:-746,
 name:'汇林园农贸市场 · 位置示意',prompt:'查看汇林园农贸市场位置示意',
 detail:'公开资料记载：青翠路南、天都路西。此处为街区导览，市场门面、入口与摊位未核实。'
});
// Read from the existing paved forecourt, not the west-side museum entry.
// The reference documents the real memorial, not access to the real grounds.
// https://bio.hfnu.edu.cn/info/2842/28371.htm
const xiyouMemorialIntro=Object.freeze({
 key:'xiyouMemorialIntro',kind:'walkGuide',x:2787.809908,z:-81.600702,
 name:'盛习友纪念馆 · 馆前介绍（游戏）',prompt:'查看盛习友纪念馆介绍',
 detail:'真实纪念馆通过照片与文字纪念“爱民模范”盛习友。资料：合肥师范学院。'
});
export function xiyouMemorialGuideAt(x,z,level,yaw){
 const p=xiyouMemorialIntro;
 if(!Number.isFinite(level)||Math.abs(level)>.12||
   !((x-p.x)**2+(z-p.z)**2<=1.35**2)||!Number.isFinite(yaw))return;
 // The original sign over the east-facing columns, ahead of the viewer.
 const dx=2782.481884-x,dz=-84.225157-z;
 if(dx*Math.sin(yaw)+dz*Math.cos(yaw)>=.5*Math.hypot(dx,dz))return p;
}
function model(T,m,p){
 const root=new T.Group();root.name=p.name;
 const k=landmarkKit(T,m,root,()=>0),b=k.box,c=k.cyl,s=k.ball;
 const iron='#445052',stone='#9d9b8c',pale='#e1d8bd',bronze='#ac875b';
 if(p.kind==='order'){
  const take=p.side<0,color=take?'#b07b42':'#467773';b(0,.10,0,2.12,.16,.84,stone);
  for(const x of [-.91,.91])for(const z of [-.32,.32])b(x,.96,z,.058,1.68,.060,iron);
  for(const y of [.27,.85])b(0,y,-.008,1.87,.075,.70,'#957e64');
  b(0,1.78,0,2.13,.10,.96,color,0,-.067);b(0,1.47,-.34,1.86,.45,.055,'#5e665c');
  for(let j=0;j<6;j++){
   const x=-.63+(j%3)*.60,y=.315+Math.floor(j/3)*.58,z=(j%2?.015:-.035);
   b(x,y+.15,z,.29,.30,.22,j%2?'#ad936f':'#c2a57a');b(x,y+.30,z,.29,.022,.22,'#c5ad85');
   for(const dx of [-.070,.070])k.rod(x+dx,y+.296,z,x+dx*.76,y+.376,z,.012,'#725f4a');
   b(x,y+.377,z,.107,.011,.012,'#725f4a');b(x+.046,y+.16,z+.113,.101,.16,.011,'#e9e2cd');
   for(let q=0;q<3;q++)b(x+.045,y+.206-q*.028,z+.121,.072-q*.010,.006,.009,iron);
  }
  k.face(0,1.47,-.303,1.79,.384,printBoard({tag:'明珠街区 · 骑手服务',title:p.name,sub:take?'分格取餐　核对尾号':'餐袋暂存　凭号领取',color}),0,true);
  b(.62,1.0,.19,.30,.019,.18,'#56656a');
 }else{
  const [tag,color,sub]=themes[p.kind],y=1.05;
  b(0,.10,0,2.35,.18,.96,stone);b(0,y-.30,-.022,2.10,1.13,.67,color);b(0,1.35,0,2.24,.095,.79,'#beb7a1');
  k.face(0,.82,.321,1.98,.80,printBoard({tag,title:p.name,sub,color,accent:'#e2c999'}));
  for(const x of [-.88,.88])for(const h of [.48,1.14])s(x,h,.337,.033,.033,.018,bronze);
  if(p.name==='徽园'){
   for(let j=0;j<5;j++){const a=j*2*Math.PI/5,x=.64*Math.sin(a),z=.245*Math.cos(a);
    c(x,1.74,z,.087,.70,.087,pale);
    for(let t=0;t<5;t++){const u=t*2*Math.PI/5;k.rod(x,2.03,z,x+.128*Math.cos(u),2.28,z+.119*Math.sin(u),.051,bronze);}
   }
  }else if(p.name==='世博安徽馆'||p.name==='铜陵园'){
   for(let j=0;j<3;j++){const x=(j-1)*.52,h=.35+(j===1?.22:0);
    b(x,1.40+h*.5,0,.49,h,.44,'#e4decc');b(x,1.42+h,0,.53,.046,.49,iron);
    for(const side of [-1,1]){b(x+side*.18,1.48+h,0,.12,.17,.45,pale);b(x+side*.18,1.58+h,0,.147,.043,.49,iron);}
    for(const dx of [-.12,.12])b(x+dx,1.52,.229,.09,.16,.017,'#596562');}
  }else if(p.kind==='heritage'){
   for(const x of [-.57,.57]){c(x,1.65,-.02,.11,.52,.11,'#955e4c');b(x,1.43,-.02,.22,.066,.22,stone);}
   b(0,1.88,0,1.47,.083,.49,'#726651');
   for(const side of [-1,1]){b(0,1.98,side*.114,1.64,.070,.32,iron,0,side*.46);
    for(const x of [-.76,.76])k.rod(x,1.92,side*.22,x*1.11,2.05,side*.28,.05,iron);}
   b(0,2.075,0,1.66,.051,.065,'#a99474');
  }else if(p.kind==='sport'){
   c(-.28,1.67,-.01,.075,.54,.075,iron);b(-.28,1.93,0,.49,.30,.048,'#d8d0ad');
   for(let j=0;j<12;j++){const a=j*Math.PI/6,b=(j+1)*Math.PI/6;k.rod(-.28+.14*Math.cos(a),1.86,.17+.14*Math.sin(a),-.28+.14*Math.cos(b),1.86,.17+.14*Math.sin(b),.025,bronze);}
   s(.39,1.59,.02,.36,.36,.36,'#ac805a');b(.39,1.59,.20,.015,.24,.013,iron);
  }else if(/海洋/.test(p.name)){
   for(let j=0;j<3;j++){const x=-.54+j*.49,y=1.62+.20*Math.sin(j);
    s(x,y,0,.44,.18,.11,'#709ca0',0,0,.15);s(x-.22,y-.01,0,.13,.17,.044,bronze,0,0,-.33);
    s(x+.145,y+.027,.054,.025,.025,.023,iron);}
  }else if(p.name==='百乐门大剧院'||p.kind==='hall'){
   for(let j=0;j<10;j++){const t=j/9*Math.PI*1.55;c(Math.sin(t)*.59,1.59+j*.043,Math.cos(t)*.095,.082,.35+j*.05,.092,j%2?bronze:'#c4a477');}
   b(0,1.43,.19,1.63,.085,.17,bronze);
  }else if(p.kind==='book'){
   for(const side of [-1,1]){b(side*.34,1.65,0,.79,.085,.53,'#845d48',0,0,side*.27);
    for(let i=0;i<3;i++)b(side*.34,1.69+i*.023,0,.75,.017,.49,pale,0,0,side*.27);}
  }else if(p.kind==='water'){
   for(let j=0;j<3;j++){const x=-.57+j*.53,h=.15+j*.12;k.rod(x,1.44,0,x+.19,1.62+h,0,.049,bronze);
    s(x+.18,1.66+h,0,.39,.093,.14,'#b5ad81',0,0,.37);s(x+.33,1.71+h,.015,.26,.075,.105,bronze,0,0,-.26);}
  }else if(p.kind==='works'){
   for(let j=0;j<2;j++){const x=-.37+j*.69,r=j?.26:.33,y=1.68+j*.17;
    c(x,y,0,r*1.74,.11,r*1.74,iron,0,Math.PI/2);c(x,y,.075,r*.74,.043,r*.74,bronze,0,Math.PI/2);
    for(let i=0;i<10;i++){const a=i*Math.PI/5;b(x+r*Math.sin(a),y+r*Math.cos(a),0,.118,.119,.14,bronze,0,0,-a);}}
  }else if(p.kind==='market'){
   for(const x of [-.64,0,.64]){b(x,1.52,0,.065,.30,.051,iron);for(let i=0;i<3;i++)b(x-.20+i*.20,1.69,0,.21,.055,.42,i%2?pale:bronze,0,-.12);}
  }else if(p.kind==='service'){c(0,1.77,0,.57,.12,.57,'#bdac87',0,Math.PI/2);b(0,1.75,.07,.053,.28,.02,iron);s(0,1.95,.07,.068,.068,.024,iron);}
  else{for(let i=0;i<5;i++){const x=-.76+i*.37,h=.20+.13*(i%3);b(x,1.40+h/2,0,.28,h,.28,i%2?bronze:'#8f907f');
   for(let j=0;j<3;j++)b(x-.09+j*.089,1.50,.147,.037,.083,.012,pale);}}
 }
 k.finish();return root;
}
export function districtMarkers(T,scene,m,ground,register,life,cyclists,person){
 const markers=placeMarkers.map(([x,z,yaw,kind,name],i)=>({x,z,yaw,kind,name,key:'townMark'+i}));
 const stops=orderStops.map(([x,z,yaw,route,side],i)=>({x,z,yaw,route,side,kind:'order',name:side<0?'外卖取餐架':'外卖送达架',key:'foodRack'+i}));
 const all=[...markers,...stops],cache=new Map(),views=new Map();let active=[],lastX=Infinity,lastZ=Infinity,wasMap;
 for(const p of all){p.sin=Math.sin(p.yaw);p.cos=Math.cos(p.yaw);register(p.x,p.z,p.kind==='order'?1.04:1.13,.41,p.kind==='order'?1.82:1.44,0,p.yaw);}
 function refresh(x,z,map){
  if(map===wasMap&&(x-lastX)**2+(z-lastZ)**2<16)return;
  lastX=x;lastZ=z;wasMap=map;active=map?[]:all.filter(p=>(p.x-x)**2+(p.z-z)**2<105**2);
  const wanted=new Set(active);for(const [p,g] of cache)g.visible=wanted.has(p);
  for(const p of active){
   let group=cache.get(p);if(group){cache.delete(p);cache.set(p,group);}else{
    group=model(T,m,p);group.position.set(p.x,ground(p.x,p.z)+.078,p.z);group.rotation.y=p.yaw;scene.add(group);cache.set(p,group);
   }group.visible=true;
  }
  if(cache.size>32)for(const [p,g] of cache){if(g.visible)continue;scene.remove(g);
   g.traverse(obj=>{if(obj.isInstancedMesh)obj.dispose();else if(obj.isMesh&&obj.material.map){obj.material.map.dispose();obj.material.dispose();}});cache.delete(p);if(cache.size<=32)break;}
 }
 const attendants=[];
 function update(x,z,map,time){
  refresh(x,z,map);let count=0;
  for(const p of active){
   if(p.kind!=='order'||!p.waitAt||count>=3||(p.x-x)**2+(p.z-z)**2>38**2)continue;
   const r=cyclists.couriers[p.route].actor.position;
   if(!r?.order||Math.hypot(r.x-p.x,r.z-p.z)>24)continue;
   if(!attendants[count]){
    const a=person(count%2?1:3),bag=mealBag(T,m);bag.position.set(0,-.525,.028);a.rig.forearmR.add(bag);scene.add(a.group);attendants[count]={a,bag};
   }
   const {a,bag}=attendants[count++],pos=p.waitAt;
   a.group.visible=true;a.group.position.set(pos[0],ground(...pos)+.083,pos[1]);a.group.rotation.y=Math.atan2(r.x-pos[0],r.z-pos[1]);
   const transfer=r.speed<.28&&Math.hypot(r.x-p.x,r.z-p.z)<8;
   a.pose({time,walk:0,stride:0});a.rig.armR.rotation.x=transfer?-.88:-.18;a.rig.forearmR.rotation.x=transfer?-.47:-.20;
   bag.visible=p.side<0?!r.loaded:r.loaded===false&&r.order==='确认送达';
  }
  for(let i=count;i<attendants.length;i++)attendants[i].a.group.visible=false;
 }
 function nearest(x,z){return active.find(p=>{
  const dx=x-p.x,dz=z-p.z,front=dx*p.sin+dz*p.cos;
  return front>.15&&front<2.95&&Math.abs(dx*p.cos-dz*p.sin)<1.43;
 });}
 function walkGuide(x,z,sections){
  const p=huilinMarketHint;
  if(wasMap===false&&Math.abs(x-p.x)<=.82&&Math.abs(z-p.z)<=1.8&&sections?.surface(x,z)==='walk')return p;
 }
 function memorialGuide(x,z,level,yaw){
  if(wasMap===false)return xiyouMemorialGuideAt(x,z,level,yaw);
 }
 function use(p,toast){
  if(p.kind==='walkGuide'){toast(p.name,p.detail);return;}
  if(p.kind!=='order'){toast(p.name,themes[p.kind][0]+' · '+themes[p.kind][2]);return;}
  const r=cyclists.couriers[p.route].actor.position,here=r?.order&&Math.hypot(r.x-p.x,r.z-p.z)<9&&r.speed<.22;
  toast(p.name,here?(p.side<0?'骑手正在核对餐袋尾号。':'骑手正在确认送达。'):(p.side<0?'取餐按格位核对小票尾号。':'送达的餐袋按格位暂存。'));
 }
 let arrivalClear,walkClear;
 function destinations(clear,walk){
  arrivalClear=clear;walkClear=walk;
  function around(p,shape,distances,sides){
   for(const d of distances)for(const side of sides){
    const x=p.x+Math.sin(shape)*d+Math.cos(shape)*side,z=p.z+Math.cos(shape)*d-Math.sin(shape)*side;
    if(clear(x,z)&&clear(x+(p.x-x)*.06,z+(p.z-z)*.06))return [x,z,Math.atan2(p.x-x,p.z-z)];
   }
  }
  for(const p of stops){
   for(const side of [-1.35,1.35,-1.21,1.21]){
    const x=p.x+p.cos*side+p.sin*.71,z=p.z-p.sin*side+p.cos*.71;
    if(clear(x,z)){p.waitAt=[x,z];break;}
   }
  }
  for(const p of markers){
   let v=around(p,p.yaw,[2.55,2.05,2.77,3.35,4.15],[.34,-.46,.79,-.84,0]);
   if(!v)for(let i=1;i<=12&&!v;i++)v=around(p,p.yaw+(i%2?1:-1)*Math.ceil(i/2)*.49,[3.15,4.5,5.5],[0]);
   if(v)views.set(p.key,{label:p.name+' · 地标铭牌',arrival:v,p,group:'mark'});
  }
  for(const [i,label] of ['牵狗的住户','孩子与家长','散步的街猫','买菜人的小推车'].entries()){
   const paths=life.paths.filter(p=>p.kind===i).sort((a,b)=>Number(!!b.home)-Number(!!a.home)||(Math.hypot(a.x,a.z)+a.half*28)-(Math.hypot(b.x,b.z)+b.half*28));
   for(const p of paths){const v=around(p,p.yaw+Math.PI*.5,[3.7,4.3,5.0,-4.3],[.3,-1.2,1.4]);if(v){views.set('lifeTour'+i,{label:(p.home?p.home+' · ':'')+label,arrival:v,p,group:'life'});break;}}
  }
  for(const side of [-1,1]){
   const order=stops.filter(s=>s.side===side).sort((a,b)=>Math.hypot(a.x,a.z)*.24+courierStreets[a.route][3]*7-Math.hypot(b.x,b.z)*.24-courierStreets[b.route][3]*7);
   for(const p of order){const v=around(p,p.yaw,[2.5,2.15,2.8],[.48,-.64,0]);if(v){
    cyclists.pin(p.route);
    views.set(side<0?'foodRackPickup':'foodRackDrop',{label:side<0?'外卖骑手 · 街边取餐':'外卖骑手 · 餐袋送达',arrival:v,p,group:'life'});break;
   }}
  }
  return views;
 }
 function activityArrival(key,time,coords){
  const p=views.get(key)?.p;if(!p||typeof p.kind!=='number')return;
  const f=familyAt(p,life.slots.get(p.id)?.clock??time);
  const tx=p.x+p.sin*f.along,tz=p.z+p.cos*f.along;
  // Stay on the same walkable side of a courtyard fence as the resident.
  for(const radius of [3.35,4.2,2.8,4.9])for(const angle of [1.05,-1.05,1.55,-1.55,2.35,-2.35,0,Math.PI]){
   const a=f.yaw+angle,x=tx+Math.sin(a)*radius,z=tz+Math.cos(a)*radius;
   if(!arrivalClear(x,z))continue;
   let open=true;for(let j=1;j<=12;j++){
    const t=j/12;if(!walkClear(x+(tx-x)*t,z+(tz-z)*t)){open=false;break;}
   }
   if(open){coords[0]=x;coords[1]=z;coords[2]=Math.atan2(tx-x,tz-z);return;}
  }
 }
 function activityBearing(key,x,z,time){
  const p=views.get(key)?.p;if(!p||typeof p.kind!=='number')return null;
  const f=familyAt(p,life.slots.get(p.id)?.clock??time),dx=p.x+p.sin*f.along-x,dz=p.z+p.cos*f.along-z;
  return [Math.atan2(dx,dz),Math.atan2((p.kind===0||p.kind===2?.68:1.08)-1.52,Math.max(2,Math.hypot(dx,dz)))];
 }
 return {all,markers,stops,views,destinations,nearest,walkGuide,memorialGuide,use,update,activityArrival,activityBearing,get active(){return active;}};
}
