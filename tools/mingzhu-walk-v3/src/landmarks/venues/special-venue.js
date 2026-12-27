import {venueStyle} from './venue-style.js';
import {venueScene,venueWalker,venueMap} from './venue-walk.js';
import {buildingRoom} from '../../buildings/city-rooms.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {surface,prop} from '../../world/city-props.js';
import {activities} from '../../gameplay/venue-activities.js';
import {venueParts} from './venue-parts.js';
import {heldPlot} from '../../world/district-mods.js';

// Only the verified size of the anonymous generated gallery, never a named,
// protected or facility/shop-backed public building.
function generatedGalleryVisitor(entry){
 if(entry.building!==true||entry.spec!=='museum'||entry.generated!==true||
    entry.facility||entry.estate||entry.first||entry.commercial||entry.size!==3||
    !Number.isSafeInteger(entry.seed)||!Number.isFinite(entry.width)||entry.width<=0||
    !Number.isFinite(entry.x)||!Number.isFinite(entry.z))return false;
 const radius=Math.max(2,entry.width/2);
 return !heldPlot(entry.x-radius,entry.z-radius,entry.x+radius,entry.z+radius);
}


export function specialVenue(T,materials,entry,people,dispatch,audio,travel){
 const style=venueStyle(entry),{type:t,mirror:s,tone,wall,wood,metal,dark}=style;
 const W=6.32+entry.size*.36,D=9+entry.size*.36,H=entry.facility?.type==='mall'?8.95:5.18,pi=Math.PI;
 const v=venueScene(T,materials,entry,0xc8dcdf),k=v.kit(),{box:B}=k;
 const walls=[],zones=[],spots=[];
 const state={index:0,on:false,ticket:false,elapsed:0,depth:D};
 const block=(x,z,w,d)=>walls.push([x,z,w/2+.26,d/2+.26]);
 const zone=(x,z,w,d,label,c=tone)=>zones.push([x-w/2,z-d/2,x+w/2,z+d/2,c,label]);
 const spot=(x,z,label,run,r=1.63)=>spots.push({x,z,label,run,r});
 let upstairs=null;
 const walker=venueWalker(v,[0,D-1.86,pi,0,-.053],(x,z)=>Math.abs(x)<W-.4&&Math.abs(z)<D-.39&&
  !walls.some(([a,b,u,w])=>Math.abs(a-x)<u&&Math.abs(b-z)<w)?0:null);
 const action=activities({style,entry,dispatch,audio,travel,walker,state});
 const light=v.material({color:0xfff1ce},true);
 const glow=(...a)=>k.finishBox(light,...a);
 const finish=t.id!=='pool'&&['stage','study','court'].includes(t.layout)?'wood_floor_deck':t.layout==='hotel'||t.id==='pool'?'marble_01':'floor_tiles_06';
 k.finishBox(surface(T,finish,6),0,-.102,0,W*2,.2,D*2,dark?'#615b5b':'#f3eee3');
 B(0,H+.1,0,2*W,.2,2*D,dark?'#2a2934':'#ded8cb');
 for(const i of [-1,1]){
  B(i*W,H/2,0,.2,H,2*D,dark?'#363344':wall);
  B(0,H/2,i*D,W*2,H,.2,dark?'#312839':wall);
  B(i*1.34,.009,2.8,.041,.013,9,metal);
  B(i*(W-.115),.46,0,.1,.92,D*2,wood);
  for(let z=-D+1.05;z<D;z+=2.52){
   const x=i*(W-.19);
   B(x,2.76,z,.16,3.72,2.36,dark?tone:'#597382');
   B(x-i*.04,2.79,z,.2,.055,2.42,metal);
   for(const j of [-1,1])B(x-i*.08,2.7,z+j*1.18,.27,4.62,.11,metal);
   B(x-i*.23,1.2,z,.34,.31,2.26,wood);
   glow(x-i*.32,4.45,z,.09,.09,2.04,'#ffeece');
  }
  for(let z=-D+.7;z<D;z+=1.7)B(i*W*.53,H-.14,z,W*.89,.22,.102,wood);
  glow(i*2.26,H-.265,0,.11,.06,D*2-.46,ivory());
  for(const j of [-1,1])B(i*.67+j*.6,1.48,D-.19,.085,2.96,.12,metal);
  B(i*.67,1.48,D-.15,1.24,2.92,.063,'#50606a');
 }
 function ivory(){return dark?'#ffcf88':'#fff9ef';}
 v.board(k,0,3.44,D-.15,3.2,.78,'返回街道',entry.road,'出口',tone,pi);
 zone(0,D-.95,3.6,1.55,'出口','#5c7572');spot(0,D-.61,()=> '返回街道',null,1.08);
 const counterX=s*3.71,Z=D-3.63;
 B(counterX,.56,Z,3.18,1.12,.83,wood);block(counterX,Z,3.24,.85);
 B(counterX,.56,Z+.435,3.02,.83,.06,tone);B(counterX,1.16,Z,3.27,.09,.95,ivory());
 glow(counterX,1.081,Z+.477,3.07,.042,.034,ivory());
 B(counterX+s*.79,1.47,Z,.72,.49,.086,'#253139');B(counterX+s*.79,1.296,Z,.074,.33,.1,metal);
 v.board(k,counterX,2.85,Z,3.28,1.04,t.desk,t.fee?'¥'+t.fee+' · '+style.theme:style.theme,t.label,tone);
 for(const i of [-1,1])B(counterX+i*1.3,4.2,Z,.028,1.8,.028,metal);
 const staff=actor({seated:people},v.root,{staff:entry.seed},false,'staff');
 block(counterX,Z-.92,.5,.5);
 spot(counterX,Z+.94,action.book,action.desk,1.87);zone(counterX,Z,4,2.95,t.desk);
 const lift=-s*(W-.32);
 for(const j of [-1,1])B(lift,1.45,Z+j*.62,.13,2.9,1.21,'#697778');
 v.board(k,lift+s*.13,3.49,Z,2.67,.86,'楼层入口',entry.levels+' 层 · 房间与电梯','楼层',tone,s*pi/2);
 prop(k,'planter_box_01',lift+s*.63,0,Z-1.64,.73,.64,.84);
 k.leaves(lift+s*.63,1.09,Z-1.64,1.14,1.24,.43);block(lift+s*.63,Z-1.64,.73,.84);
 const enterLevel=n=>buildingRoom(T,materials,entry,people,dispatch,null,'返回'+t.label.replace(/大厅$/,'')+'大厅',n);
 if(entry.facility?.type==='mall'&&entry.levels>1){
  for(const i of [-1,1]){
   const X=i*(W-1.57),floor=i<0?2:entry.levels;
   const label='乘扶梯去 '+floor+'F'+(i<0?'':' 餐饮层');
   spot(X,1.65,()=>label,()=>{upstairs=enterLevel(floor);},1.63);
   zone(X,1.2,2.42,1.06,floor+'F');
  }
 }
 spot(lift+s*.61,Z,()=> '前往楼层与房间',toast=>{
  if(t.id==='hotel'&&!action.staying()){toast('请先在前台办理入住','¥68 / 天');return;}
  upstairs=enterLevel(1);
 },1.53);
 zone(lift+s*1.26,Z,3.04,2.36,'楼层','#476067');
 const animate=venueParts(v,k,style,{W,D,H,block},state);
 if(entry.facility&&H>6)for(const i of [-1,1]){
  B(i*1.45,(H+4.6)/2,-1.7,.023,H-4.6,.023,metal);
  B(counterX+i*1.3,(H+4.8)/2,Z,.028,H-4.8,.028,metal);
 }
 const end=['rail','coach','air','stage'].includes(t.layout)?-2.75:-2.95;
 block(0,(-D+end)/2,2*W,D+end);zone(0,(-D+end)/2,W*2,D+end,t.zone);
 B(0,.016,-1.8,2.76,.024,1.37,tone);
 for(const i of [-1,1])B(i*.64,.032,-1.8,.83,.012,.086,ivory(),-i*.36);
 spot(0,-1.82,action.prompt,action.use,2.03);
 v.board(k,0,4.14,-1.7,3.55,.92,t.zone,t.verb,t.label,tone);
 for(const i of [-1,1])B(i*1.45,4.86,-1.7,.023,.65,.023,metal);
 if(t.id==='bank'){
  spot(-s*(W-1.57),1.33,()=> '取出存款 ¥50',action.withdraw);
  v.board(k,-s*(W-1.57),2.39,.32,1.95,.72,'取款','每次 ¥50','银行',tone);
 }
 const guest=actor({seated:people},v.root,entry.seed%4);
 v.finish();
 // Create only after the complete old room and both original people. This
 // explicit resident identity leaves the ordinary face, bag and pose serials alone.
 const observer=generatedGalleryVisitor(entry)
  ?actor({seated:people},v.root,{staff:2,streetSlot:true,localPose:(entry.seed>>>0)+17700},false,'adult'):null;

 function near(){
  const p=walker.p;
  let best,min=Infinity;
  for(const a of spots){
   const d=Math.hypot(a.x-p.x,a.z-p.z);
   if(d<a.r&&d<min){min=d;best=a;}
  }
  return best;
 }
 return {visit:entry,
  get mode(){return upstairs?.mode??t.label+' · '+entry.text;},
  get detail(){return upstairs?'门牌旁互动 · 一楼出口返回场馆':state.on?'体验中 · '+action.prompt():(s>0?'右':'左')+'侧'+t.desk+' · 前方'+t.zone+' · 另一侧通往楼层';},
  get position(){return upstairs?.position??walker.position;},
  get prompt(){return upstairs?upstairs.prompt:state.on?action.prompt():near()?.label();},
  orbit(...args){if(upstairs)upstairs.orbit(...args);else walker.orbit(...args);},
  use(toast){
   if(upstairs){
    if(!upstairs.use(toast)){upstairs.dispose();upstairs=null;walker.place(lift+s*1.72,Z,s*pi/2);}
    return true;
   }
   if(state.on){action.use(toast);return true;}
   const a=near();if(!a){toast(t.label,'靠近服务台或地面标记互动，原门可返回街道');return true;}
   if(!a.run)return false;
   a.run(toast);return true;
  },
  frame(renderer,aspect,keys,dt,time,toast){
   if(upstairs){upstairs.frame(renderer,aspect,keys,dt,time,toast);return;}
   if(state.on&&t.action==='rhythm'&&(keys.has('KeyS')||keys.has('ArrowDown')))action.finish();
   if(!state.on)walker.step(keys,dt);
   action.frame(dt);animate(time);
   const p=walker.p,x=counterX,z=Z-.92;
   walk(staff,time,x,0,z,Math.hypot(p.x-x,p.z-z)<3?Math.atan2(p.x-x,p.z-z):0,0);
   const phase=time*.46+entry.seed%9;
   walk(guest,time,-s*2.19,0,3.44+1.65*Math.sin(phase),Math.cos(phase)>0?0:pi,.55);
   if(observer)walk(observer,time,s*1.57,0,-(D+2.75)/2,-s*pi/2,0);
   walker.look(renderer,aspect,dt);
  },
  drawMap(g){if(upstairs)upstairs.drawMap(g);else venueMap(g,walker.p,zones,[-W,-D,W,D],t.label,spots.map(a=>[a.x,a.z,'#ffcf7e']));},
  dispose(){upstairs?.dispose();v.dispose();}
 };
}
