import {landmarkKit} from '../landmarks/landmark-kit.js';
import {gardenBarriers} from './road-clearance.js';
import {detailPlan,forecourtSolids,onForecourt} from './street-detail-plan.js';
import {fixture,signLibrary} from './street-detail-art.js';
import {climate,occasion} from '../world/district-mods.js';
import {neighborhoodBehavior} from '../characters/behavior-mods.js';
import {walk,day} from '../gameplay/daily-life.js';
import {streetGoods,trading,servicePhase} from '../commerce/city-commerce.js';
import {impacts} from '../traffic/drive-impact.js';

export function streetDetails({T,world,materials:m,ground,person,city,...options}){
 const plan=detailPlan({city,ground,...options}),root=new T.Group(),barriers=gardenBarriers();
 root.name='合肥 · 街边设施与邻里活动';world.add(root);
 const signs=signLibrary(T,m);
 const live=new Map(),attended=new Set(),pool=[],lamp=new T.MeshBasicMaterial({color:'#969696'}),queue=[];
 const stats={tiles:0,props:0,marks:0,near:0,simple:0,actions:[],pending:0};
 const proxy=new T.InstancedMesh(new T.BoxGeometry(1,1,1),m.shape,96);
 const pose=new T.Object3D(),color=new T.Color();
 proxy.frustumCulled=false;proxy.count=0;root.add(proxy);
 function make(style){
  const a=person({staff:(style%16)+256*(style%4)},false,style>=16?'staff':'adult'),group=a.group;
  const add=(name,design)=>{
   const piece=new T.Group();piece.name=name;group.add(piece);
   const kit=landmarkKit(T,m,piece,()=>0);design(kit);kit.finish();return piece;
  };
  const parcel=add('包裹',k=>{
   k.box(0,1.035,.34,.41,.31,.33,'#bf9268');k.box(0,1.035,.34,.071,.317,.333,'#dbc69e');
   k.box(.11,1.09,.511,.108,.09,.008,'#ece1d2');
  });
  const snack=add('摊位外带',k=>{
   k.box(0,1.065,.43,.29,.145,.20,'#f4ddba');k.box(0,1.15,.43,.301,.035,.215,'#f7f4e1');
   k.box(0,1.06,.53,.12,.062,.008,'#387163');
  });
  const phone=add('手机',k=>k.box(-.275,1.49,.123,.029,.151,.076,'#273439'));
  const umbrella=add('雨伞',k=>{
   const tint=['#54869c','#9e6761','#4b7370','#c0984e'][style%4];
   k.cyl(-.175,1.54,.16,.022,1.04,.022,'#a3afaf');
   k.ball(-.175,2.01,.16,1.33,.29,1.33,tint);
   for(let j=0;j<8;j++){
    const t=j*Math.PI/4;
    k.rod(-.175,2.16,.16,Math.sin(t)*.65-.175,1.97,.16+Math.cos(t)*.65,.014,'#b8c6c1');
   }
  });
  const pack=add('双肩背包',k=>{
   k.box(0,1.15,-.189,.34,.42,.19,['#374e63','#ae613e','#4e7361','#736077'][style%4]);
   k.box(0,1.075,-.29,.287,.16,.055,'#394854');
   for(const u of [-.13,.13])k.box(u,1.28,.10,.046,.288,.06,'#52484b');
  });
  const pass=add('胸牌',k=>{
   for(const u of [-.08,.08])k.rod(u,1.37,.118,0,1.16,.176,.016,'#36849a');
   k.box(0,1.105,.181,.12,.12,.013,'#e8ece1');k.box(0,1.08,.191,.107,.019,.008,'#2f8a98');
  });
  const scarf=add('冬季围巾',k=>{
   k.cyl(0,1.404,0,.354,.106,.334,style%2?'#90544a':'#657d91');
   k.box(-.084,1.277,.157,.12,.266,.044,style%2?'#90544a':'#657d91');
  });
  root.add(group);return {a,style,group,phone,parcel,umbrella,snack,pack,pass,scarf};
 }
 function actor(p,state,t,x,y,z,angle){
  const staff=state.key==='serve'||state.role==='medic';
  const style=staff?16+(p.seed>>>9)%4:(p.seed>>>9)%16;
  let unit=pool.find(v=>!v.group.visible&&v.style===style);
  if(!unit){unit=make(style);pool.push(unit);}
  const {a,group,phone,umbrella,parcel,snack}=unit;
  unit.pack.visible=state.role==='student'||state.role==='parent'||state.role==='worker'&&!state.parcel;
  unit.pass.visible=staff||state.role==='office';
  unit.scarf.visible=climate.index===3;
  group.visible=true;phone.visible=!!state.phone;umbrella.visible=!!state.umbrella;
  snack.visible=!!state.parcel&&p.kind==='kiosk';parcel.visible=!!state.parcel&&!snack.visible;
  const q=impacts.pedestrian(p,x,y,z,angle,a.group);
  const running=state.key==='run'||state.key==='jog';
  walk(a,t,q?.x??x,y,q?.z??z,angle,state.turn?(running?1:.71*(state.speed??1)):0);
  const r=a.rig;
  if(state.parcel||['open','collect','unload'].includes(state.key)){
   r.armL.rotation.x=r.armR.rotation.x=-.76;
   r.forearmL.rotation.x=r.forearmR.rotation.x=-.66;
  }else if(state.key==='wave'){
   r.armL.rotation.x=-2.45+.31*Math.cos(t*5.2);r.forearmL.rotation.x=-.46;
  }else if(state.key==='look'||state.key==='wait'){
   r.head.rotation.y+=.52*Math.sin(t*1.75);
  }else if(state.key==='read'||state.key==='shelter'){
   r.head.rotation.x+=state.key==='read'?.21:-.16;
   r.armL.rotation.x=-.53;r.forearmL.rotation.x=-.92;
  }else if(state.key==='serve'){
   r.armL.rotation.x=-.49-.25*Math.sin(t*2.3);r.forearmL.rotation.x=-.92;
   r.armR.rotation.x=-.65;r.forearmR.rotation.x=-.7;
  }else if(state.key==='stretch'){
   const v=Math.sin(state.f*Math.PI*2)**2;
   r.armL.rotation.x=r.armR.rotation.x=-2.8*v;
  }else if(state.phone){
   r.armL.rotation.x=-.85;r.forearmL.rotation.x=-1.73;
   if(state.key==='pay'||state.key==='scan'||state.key==='check'){phone.position.set(.11,-.23,.23);r.forearmL.rotation.x=-.59;}
   else phone.position.set(0,0,0);
  }
  if(state.umbrella){r.armR.rotation.x=-.57;r.forearmR.rotation.x=-1.13;}
 }
 function simple(x,y,z,yaw,tint){
  function piece(d,h,w,col){
   pose.position.set(x,y+d,z);pose.rotation.y=yaw;pose.scale.set(w,h,w*.72);pose.updateMatrix();
   proxy.setMatrixAt(proxy.count,pose.matrix);proxy.setColorAt(proxy.count++,color.set(col));
  }
  piece(.4,.8,.32,'#414b54');piece(1.09,.68,.44,tint);piece(1.56,.25,.22,'#b78c74');
 }
 let previous,people=[],interactions=[];
 function closest(x,z){
  if(!root.visible)return;
  let best,limit=2.18;
  for(const p of interactions){
   const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
   if(d>limit||dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)<.25)continue;
   limit=d;best=p;
  }
  if(!best)return;
  if(best.market)return {stall:best.market};
  if(best.kind==='square'&&best.program.title||['board','charge','water'].includes(best.kind))return {amenity:best};
  return {bench:{x:best.x,z:best.z,yaw:best.yaw,stand:[x,z]}};
 }
 function update(x,z,t,dark,hidden,low){
  root.visible=!hidden;
  if(hidden){previous=undefined;barriers.clear();return;}
  const h=day.minute/60,slot=h<7||h>=21?0:h<14?1:h<16?0:2;
  const period=day.days*8+slot*2+Number(!!city.wet);
  const i=Math.floor(x/48),j=Math.floor(z/48),stamp=[i,j,!!low,period,climate.index].join('/');
  lamp.color.set(climate.look.light).multiplyScalar(.52+dark*1.2);
  let dirty=previous!==stamp;
  if(dirty){
   previous=stamp;queue.length=0;
   const keep=new Set(),radius=low?4:5;
   for(let a=-radius;a<=radius;a++)for(let b=-radius;b<=radius;b++){
    const rank=a*a+b*b;if(rank>radius*radius+2)continue;
    const id=(i+a)*10000+j+b;keep.add(id);
    const near=rank<=12;
    const cell=live.get(id);
    if(cell?.near!==near||cell.events&&cell.period!==period||cell.beds&&cell.season!==climate.index)
     queue.push({rank,id,i:i+a,j:j+b,near});
   }
   queue.sort((a,b)=>b.rank-a.rank);
   for(const [id,cell] of live)if(!keep.has(id)){drop(cell);live.delete(id);}
  }
  const end=performance.now()+1.25;
  dirty||=queue.length>0;
  for(let n=0;n<6&&queue.length;n++){
   const job=queue.pop(),old=live.get(job.id),items=old?.items??plan.cell(job.i,job.j);
   if(old)drop(old);
   const group=new T.Group();
   if(items.length){
    const k=landmarkKit(T,m,group,()=>0);
    for(const p of items){
     if(p.kind==='square')p.program=occasion(p.x,p.z,p.zone,day.days,day.minute,city.wet);
     fixture(k,p,ground,lamp,job.near,signs);
    }
    k.finish();root.add(group);
   }
   live.set(job.id,{items,group,near:job.near,period,season:climate.index,
    events:items.some(p=>p.kind==='square'),beds:items.some(p=>p.kind==='bed'||p.kind==='square')});
   if(performance.now()>end)break;
  }
  function drop(cell){
   root.remove(cell.group);
   for(const mesh of cell.group.children)mesh.dispose();
  }
  if(dirty){
   people=[];interactions=[];barriers.clear();stats.props=stats.marks=0;
   for(const cell of live.values())for(const p of cell.items){
    if(!p.width){if(cell.near)stats.marks++;continue;}
    stats.props++;
    // Collision belongs to the visible mesh, with clear gaps between posts.
    if(p.kind==='bollards'){
     for(const a of [-1.13,0,1.13])barriers.add({x:p.x+Math.cos(p.yaw)*a,z:p.z-Math.sin(p.yaw)*a,heading:p.yaw,width:.14,length:.14});
    }else if(p.kind==='forecourt'){
     for(const [u,v,width,length] of forecourtSolids){
      const [x,z]=onForecourt(p,u,v);
      barriers.add({x,z,width,length,heading:p.yaw});
     }
    }else barriers.add({...p,heading:p.yaw});
    if(p.kind==='kiosk'){
     const kind=(p.seed>>6)&1?2:3;
     p.market??={kind,x:p.x,z:p.z,yaw:p.yaw,hours:streetGoods[kind].hours,id:'corner-'+p.seed};
    }
    if(p.market||p.kind==='bench'||p.kind==='square'||p.kind==='stop'||p.kind==='board'||p.kind==='charge'||p.kind==='water')interactions.push(p);
    if(p.behavior||p.market||p.host&&p.program?.title)people.push(p);
   }
   const range=p=>(p.x-x)**2+(p.z-z)**2;
   people.sort((a,b)=>range(a)-range(b));
   stats.tiles=live.size;stats.pending=queue.length;
  }
  for(const a of pool)a.group.visible=false;
  stats.near=stats.simple=proxy.count=0;stats.actions.length=0;
  const near=low?5:10;
  for(const p of people){
   const block=city.at(p.x,p.z);
   if(p.market||p.host&&p.program?.title){
    if(p.market&&!trading(servicePhase(p.market.hours,day.minute)))continue;
    const a=p.seller??p.host;
    if(stats.near<near&&(a.x-x)**2+(a.z-z)**2<10000){
     actor(a,{key:'serve',turn:0},t,a.x,ground(a.x,a.z)+.13,a.z,p.yaw);
     stats.actions.push('serve');stats.near++;
    }
   }
   if(!p.behavior)continue;
   const b=p.behavior,v=neighborhoodBehavior(p,t,city.wet);
   if(block&&block.people*p.event.weight<(p.seed>>>8)%19)continue;
   const X=b.u+v.along*b.dx,Z=b.v+v.along*b.dz,dist=(X-x)**2+(Z-z)**2;
   const heading=v.turn?Math.atan2(b.dx*v.turn,b.dz*v.turn):p.yaw+Math.PI;
   const y=ground(X,Z)+.13;
   if(dist<10000&&stats.near<near){
    actor(p,v,t,X,y,Z,heading);stats.near++;stats.actions.push(v.key);
   }else if(proxy.count<96){
    simple(X,y,Z,heading,['#688693','#aa8068','#c3b385','#657668'][p.seed%4]);stats.simple++;
   }
  }
  if(proxy.count){proxy.instanceMatrix.needsUpdate=true;proxy.instanceColor.needsUpdate=true;}
 }
 // Per in-game day, independent of tile streaming and day/night switches.
 let daySeen=-1;
 function badges(p){
  if(daySeen!==day.days){attended.clear();daySeen=day.days;}
  const key=p?.program?.title;
  const repeat=key&&attended.has(key);
  if(key)attended.add(key);
  return {repeat,count:attended.size};
 }
 function nearby(x,z){
  let best;
  for(const cell of live.values())for(const p of cell.items){
   if(!p.program?.title)continue;
   const d=Math.hypot(p.x-x,p.z-z);
   if(best&&d>=best.distance)continue;
   const a=Math.round(Math.atan2(p.x-x,z-p.z)*4/Math.PI);
   best={x:p.x,z:p.z,kind:p.program.kind,title:p.program.title,distance:Math.round(d),direction:['北','东北','东','东南','南','西南','西','西北'][(a+8)%8]};
  }
  return best;
 }
 return {plan,root,stats,update,closest,nearby,badges,blocks:barriers.blocks,get people(){return people;},get poolSize(){return pool.length;}};
}
