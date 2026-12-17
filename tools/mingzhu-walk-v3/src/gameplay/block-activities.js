import {actor,streetBike,day,location,model,shoppingCart,walk} from './daily-life.js';
import {printBoard} from '../landmarks/landmark-kit.js';
import {streetAnimal} from '../environment/street-animals.js';

const clamp=x=>Math.min(1,Math.max(0,x));
const board=(title,sub,color)=>printBoard({title,sub,color,tag:'明珠街区'});
function along(points,frac){
 const lens=points.slice(1).map(([x,z],i)=>Math.hypot(x-points[i][0],z-points[i][1]));
 let d=clamp(frac)*lens.reduce((a,b)=>a+b,0);
 for(let i=0;i<lens.length;i++){const [x,z]=points[i],[X,Z]=points[i+1],f=clamp(d/lens[i]);
  if(d<=lens[i]||i===lens.length-1)return [x+(X-x)*f,z+(Z-z)*f,Math.atan2(X-x,Z-z)];d-=lens[i];}
}
function animatePath(person,ctx,t,points,frac,back=false,motion=.8){
 const [x,z,yaw]=along(points,frac);walk(person,t,x,ctx.floor(x,z),z,yaw+(back?Math.PI:0),motion);
}
function gardenLife(actual){
 return (k,ctx)=>{
  const {T,root,materials,floor}=ctx,owner=actor(ctx,root,1),dog=streetAnimal(T,materials,'dog',1);root.add(dog.root);
  const guests=[0,2,3].map(i=>actor(ctx,root,i));
  const points=actual?[[17.4,48.15],[17.4,51],[28.5,51],[28.5,23],[17,13],[5,12]]:[[0,9],[1.4,7],[3,4],[4,1],[3,0]];
  const [tx,tz]=points.at(-1);
  k.tree(tx+.60,tz,3.86,actual?'osmanthus':'camphor',tx*91+tz*29,.045,.87,'pit');
  if(!actual){for(const x of [-1.75,1.75])for(const z of [-1.27,1.27])k.cyl(x,1.24,z,.16,2.48,.16,'#76624f');
   k.box(0,2.54,0,4.3,.22,3.38,'#656857');k.bench(0,-.72,2.3);}
  const lead=new T.Mesh(materials.round,new T.MeshStandardMaterial({color:'#776955'}));root.add(lead);
  const A=new T.Vector3(),B=new T.Vector3(),D=new T.Vector3(),up=new T.Vector3(0,1,0);let shelter=0;
  return {update(t,dt,near,weather){const wet=weather==='rain';shelter=Math.min(1,Math.max(0,shelter+dt*(wet?.10:-.075)));
   const n=t%70,f=n<29?clamp(n/29):n<38?1:n<67?1-(n-38)/29:0,back=n>=38&&n<67,moving=n<29||back;
   const [x,z,a]=along(points,f),yaw=a+(back?Math.PI:0),sn=Math.sin(yaw),cs=Math.cos(yaw);
   const X=x+.88*sn+.35*cs,Z=z+.88*cs-.35*sn;
   walk(owner,t,x,floor(x,z),z,yaw,moving?.75:0);dog.root.position.set(X,floor(X,Z),Z);dog.root.rotation.y=yaw;dog.animate(t,moving,1);if(!moving&&f===1)dog.head.rotation.x=.87+.12*Math.sin(t*3);
   A.set(x+cs*.2,floor(x,z)+.89,z-sn*.2);B.set(X,floor(X,Z)+.41,Z);D.copy(B).sub(A);
   lead.position.copy(A).addScaledVector(D,.5);lead.scale.set(.018,D.length(),.018);lead.quaternion.setFromUnitVectors(up,D.normalize());
   guests.forEach((g,i)=>{const q=clamp(shelter*1.6-i*.21),x=-1+i*.87,z=actual?1.2:-.34;
    animatePath(g,ctx,t+i,[[x-2,7+i*1.18],[x,3.25],[x,z]],q,!wet,.01<q&&q<.99?.85:0);if(actual)g.group.position.y+=q*.34;});
  }};
 };
}
function school(k,ctx){
 const {root,floor}=ctx,children=[],adults=[];
 for(let i=0;i<6;i++){const x=(i-2.5)*1.62,z=6.9+(i%2)*.49;
  const bike=streetBike(ctx,root,'接孩子的电瓶车',true,[0xc78470,0x86a1a5,0xb6ad8f,0x717b78,0x9a899c,0x788c9d][i],'school',i);bike.position.set(x,floor(x,z),z);bike.rotation.y=-1.28;
  adults.push({p:actor(ctx,root,i%4),bike,x,z});
  const child=actor(ctx,root,(i+2)%4,true);child.group.scale.setScalar(.70+i%3*.039);children.push(child);}
 k.face(-2.4,1.84,4.3,1.38,.56,board('接送等候区','依次接送　留出校门','#586d57'),0,false,256);
 let rung=-1;
 return {update(t,dt,near){const active=day.stage===2,batch=Math.floor(day.within/48),s=day.within%48;
  if(active&&s>=2&&near<42&&rung!==batch+day.days*5){ctx.audio.streetEvent('bell',1-near/70);rung=batch+day.days*5;}
  adults.forEach(({p,bike,x,z},i)=>{const f=clamp((s-3-Math.floor(i/2)*6-(i%2)*1.35)/8),out=clamp((s-24-i*2)/8);
   bike.visible=p.group.visible=active;children[i].group.visible=active&&f>0&&out<1;bike.visible=p.group.visible=active&&out<1;
   const X=x+out*5,Z=z+out*1.3;bike.position.set(X,floor(X,Z),Z);
   walk(p,t,X+.32,floor(X,Z),Z-.25,-1.31,0);
   if(f<1)animatePath(children[i],ctx,t+i,[[i%2*.48,-1],[i%2*.65,1.8],[x+.45,z-.91]],f,false,.89);
   else walk(children[i],t,X+.41,floor(X,Z)+(out>0?.48:0),Z-.92,-1.3,0);
  });
 }};
}
function shoppingCarts(k,ctx){
 const {root,floor}=ctx;
 const carts=Array.from({length:6},(_,i)=>model(ctx,root,'会员店购物车 '+(i+1),shoppingCart)),staff=actor(ctx,root,1);
 for(const x of [-1.2,1.2]){k.rod(x,1.03,-1,x,1.03,2.9,.067,'#879d98');for(const z of [-1,2.9])k.cyl(x,.53,z,.077,1.02,.077,'#829b95');}
 k.face(0,1.52,-1.04,2.45,.48,board('购物车归还处','用后请推回此处','#426780'),0,false,256);
 return {update(t){const n=t%42,spread=1-clamp((n-6)/7),push=clamp((n-14)/14),x=8*(1-push),z=3*(1-push);
  carts.forEach((c,i)=>{const X=i<3?0:x+.34*(5-i)*spread,Z=i<3?.90-i*.34:z+1.27+(i-3)*(.33+spread*.79);
   c.position.set(X,floor(X,Z),Z);c.rotation.y=i>=3&&push>0&&push<1?-1.96:Math.PI;});
  walk(staff,t,x+.7,floor(x+.7,z+2.72),z+2.72,-1.96,n>6&&n<28?.82:0);staff.rig.armL.rotation.x=staff.rig.armR.rotation.x=-.87;
 }};
}
function running(k,ctx){
 const route=[[0,0],[6,4],[12,1],[12,-6],[5,-9],[-2,-5],[0,0]],runners=[0,1,3].map(i=>actor(ctx,ctx.root,i)),lights=[];
 route.slice(0,-1).forEach(([x,z],i)=>{k.cyl(x,.35,z,.13,.68,.13,'#5e6d66');
  const m=new ctx.T.Mesh(ctx.materials.ball,new ctx.T.MeshBasicMaterial({color:'#e1cf9e'}));m.position.set(x,ctx.floor(x,z)+.69,z);m.scale.set(.15,.12,.15);ctx.root.add(m);lights.push(m);});
 k.face(-.4,1.28,0,1.3,.47,board('夜跑集合','沿灯柱绕行一圈','#49645c'),0,false,256);
 let target=0,clock=0,start=0,toast;
 return {near:(x,z)=>!target&&Math.hypot(x,z)<2.9,label:()=> '加入夜跑',use(note){target=1;start=clock;toast=note;note('夜跑开始','依次经过绿色灯柱，回到起点完赛。');},leave(){target=0;},
  update(t,dt,near,w,x,z,car){clock=t;if(car)target=0;
   runners.forEach((r,i)=>{r.group.visible=day.stage>=2||!!target;if(r.group.visible)animatePath(r,ctx,t*1.8+i,route,(t*.071+i*.075)%1,false,1.45);});
   lights.forEach((l,i)=>{l.material.color.setHex(target&&i===target%6?0x61ffc3:day.stage>=2||target?0xffd68c:0xb8bb9f);});
   if(target){const [X,Z]=route[target];if(Math.hypot(x-X,z-Z)<2){
     if(++target===route.length){target=0;toast('夜跑完赛','用时 '+Math.round(t-start)+' 秒');}
     else toast('已过灯柱 '+(target-1)+' / 6','沿下一盏绿灯继续');}}
  }};
}
function streetCar(k,work){
 const color=work?'#779b86':'#53a995';k.box(0,.62,0,1.72,.57,work?2.84:3.85,color);k.box(0,1.08,work?.66:0,1.45,.68,1.83,'#627b80');
 k.box(0,1.46,work?.66:0,1.51,.085,1.84,color);
 if(work)k.box(0,1.14,-.71,1.52,.71,1.07,'#a9bcab');else k.box(0,1.58,.05,.49,.18,.24,'#e9e3ba');
 for(const s of [-1,1])for(const z of [-1.02,1.05])k.cyl(s*.79,.34,z,.57,.19,.57,'#3c4548',Math.PI/2,Math.PI/2);
}
export function closingShift(k,ctx){
 const {root,floor}=ctx,worker=actor(ctx,root,3),shop=model(ctx,root,'食档卷帘',p=>{for(let i=0;i<15;i++)p.box(0,-i*.13,0,2.75,.123,.072,i%2?'#8a9692':'#a4aea6');}),
 awning=model(ctx,root,'折臂遮阳棚',p=>{for(let i=0;i<7;i++)p.box((i-3)*.41,0,.59,.41,.058,1.18,i%2?'#c5b794':'#668373');});
 const y=floor(-.12,-1.28);shop.position.set(-.12,y+2.26,-1.29);awning.position.set(-.12,y+2.39,-1.31);
 const sweeper=model(ctx,root,'收市后的环卫车',p=>streetCar(p,true)),brushes=[-1,1].map(s=>{const b=model(ctx,sweeper,'旋转扫刷',p=>{for(let i=0;i<6;i++)p.box(0,0,0,.65,.062,.061,'#696657',i*Math.PI/6);});b.position.set(s*.85,.09,1.26);return b;});
 return (t)=>{const closing=day.stage===3,f=closing?clamp(day.within/9):0;
  shop.scale.y=.07+.93*f;awning.scale.z=1-.94*f;awning.rotation.x=-.31*(1-f);
  worker.group.visible=day.stage===2||closing&&day.within<13;
  animatePath(worker,ctx,t,[[-4.6,1.6],[-2,1],[-1.32,-.43]],day.stage===2?clamp(day.within/8):1-clamp(day.within/12),closing,.58);
  sweeper.visible=closing&&day.within>12&&day.within<45;const x=-14+(day.within-12)*.87;
  sweeper.position.set(x,floor(x,4.2),4.2);sweeper.rotation.y=Math.PI/2;brushes.forEach((b,i)=>b.rotation.y=t*(i?7:-7));};
}
function pickup(k,ctx){
 const taxi=model(ctx,ctx.root,'赛后接客出租车',p=>streetCar(p,false)),riders=[1,3,2].map(i=>actor(ctx,ctx.root,i));
 k.face(0,2,0,1.9,.52,board('赛后接驳','出租车　／　巴士候车','#526c71'),0,false,256);
 const bus=model(ctx,ctx.root,'赛后接驳短巴',p=>{p.box(0,1.36,0,2.1,1.93,5.9,'#73a094');p.box(0,1.93,0,2.14,.88,5.46,'#58787a');p.box(0,2.46,0,2.14,.14,5.95,'#c8cec0');
 for(const s of [-1,1])for(const z of [-1.75,1.77])p.cyl(s*.98,.48,z,.75,.2,.75,'#40494a',Math.PI/2,Math.PI/2);});
 return {update(t){const n=day.time%88-60,on=day.match&&n>=0;[taxi,bus].forEach((v,i)=>{v.visible=on;const x=(i?6:-4)+(-11+11*clamp(n/6))+12*clamp((n-19)/7),z=3.1+i*2.6;
  v.position.set(x,ctx.floor(x,z),z);v.rotation.y=Math.PI/2;});
  riders.forEach((p,i)=>{const f=clamp((n-5-i*1.55)/6);p.group.visible=on&&f<1;
   if(p.group.visible)animatePath(p,ctx,t+i,[[i*1.6,-5],[i*.7,-1],[i===0?-4:6,i===0?2.3:4.6]],f,false,f>0?.8:0);});
 }};
}
function waterside(k,ctx){
 const {root,floor}=ctx,seat=[2.1,1.85],float=model(ctx,root,'水面钓漂',p=>{p.cyl(0,.1,0,.044,.21,.044,'#ce6950');p.cyl(0,.23,0,.022,.11,.022,'#e7cf79');});
 const bench=model(ctx,root,'朝向湖面的木椅',p=>p.bench(0,0,2.2));bench.position.set(seat[0],floor(...seat),seat[1]);bench.rotation.y=Math.PI;
 for(let i=0;i<14;i++)k.box(1.95,.048,2.65-i*.28,3.1,.085,.266,i%2?'#aa9377':'#af997a');
 const ring=new ctx.T.Mesh(new ctx.T.TorusGeometry(.30,.009,4,28),new ctx.T.MeshBasicMaterial({color:'#c0cdc0',transparent:true,opacity:.5}));
 ring.rotation.x=Math.PI/2;root.add(ring);
 const rodX=3.15;k.rod(rodX,.62,1.65,rodX,1.46,-1.51,.032,'#775d42');k.rod(rodX,1.46,-1.51,2.72,.10,-4.1,.008,'#879a8f');
 const bike=streetBike(ctx,root,'滨水骑行',false,0x77a3a1,'lake'),cyclist=actor(ctx,root,2);let lap=-1;
 return {near:(x,z)=>Math.hypot(x-seat[0],z-seat[1])<2.65,label:()=> '坐下看鱼漂',use(){ctx.sit(...seat,Math.PI);},
  update(t,dt,near){const cycle=Math.floor(t/18),f=t%18/18,x=-13+26*f,z=3.5;
   float.position.set(2.72,floor(2.72,-4.1)+.18+.044*Math.sin(t*2.7)-.085*Math.max(0,Math.sin(t*.67))**8,-4.1);float.rotation.z=.09*Math.sin(t*2);
   const fRing=(t*.61)%1;ring.position.set(2.72,floor(2.72,-4.1)+.151,-4.1);ring.scale.setScalar(.33+fRing*1.65);ring.material.opacity=.48*(1-fRing);
   bike.position.set(x,floor(x,z),z);bike.rotation.y=Math.PI/2;
   walk(cyclist,t,x,floor(x,z)+.79-cyclist.rig.thighL.position.y,z,Math.PI/2,0);for(const s of ['L','R']){cyclist.rig['thigh'+s].rotation.x=-1.22;cyclist.rig['shin'+s].rotation.x=1.16;cyclist.rig['arm'+s].rotation.x=-.78;}
   if(f>.44&&f<.61&&cycle!==lap&&near<17){lap=cycle;ctx.audio.streetEvent('cycle',1-near/22,.48);}
 }};
}
export const activitySites=[
 location('lifeDogHuadi','华地润园 · 楼下遛狗与雨亭',606,-152,0,gardenLife(true),8),
 location('lifeDogRunan','润安花园 · 遛狗小径',-1891,-559,2.44,gardenLife(false)),
 location('lifeDogHanlin','翰林小区 · 邻里雨亭',-2678.9,468.8,.58,gardenLife(false)),
 location('lifeSchoolEast','明珠小学 · 分批放学',818.1,-693.2,1.62,school,9.4),
 location('lifeSchoolWest','芙蓉小学 · 放学接送',-2356.3,-894.1,-1.22,school,9.4),
 location('lifeSamCarts','山姆南门 · 购物车归还',1203.8,226.2,0,shoppingCarts,7.3),
 location('lifeRunArena','奥体中心 · 灯下夜跑',431,-1943,0,running,1.8),
 location('lifeLakesideSeat','奥体人工湖 · 垂钓长椅',703.87,-1963.0,1.1247,waterside,3.1),
 location('lifeRunPark','明珠街区 · 公园夜跑',593.2,876.5,-2.16,running,1.8),
 location('lifeArenaPickup','奥体中心 · 赛后乘车点',456.9,-1960.3,.06,pickup)
];
