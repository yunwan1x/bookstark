import {actor,seatActor,walk} from '../../gameplay/daily-life.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {clamp01,venueWalker} from './venue-walk.js';

// Register against the existing stadium footprint, with its axis and asymmetric canopies.
const ox=66,oz=-1879,sections=80,rows=30,tau=2*Math.PI;
const aisleSections=[3,14,24,36,43,56,66,76];
const northwest=56,southeast=14,apron=-.079;
const concrete='#b6b5a9',deepBlue='#366879',rail='#aab6b2',paint='#e9e8ce';
const colors=['#376d83','#4f8599','#5390a8','#3f7897','#7ca2ae'];
const positive=angle=>(angle%tau+tau)%tau;
const angleFor=section=>section*tau/sections;
const center=section=>angleFor(section+.5);
const bowlX=f=>58+40*f,bowlZ=f=>95+30*f;
const world=(x,z)=>[x+ox,z+oz];
const onBowl=(angle,f)=>[bowlX(f)*Math.cos(angle),bowlZ(f)*Math.sin(angle)];
const mix=(a,b,t)=>a+(b-a)*t;

function level(angle,f){
 if(f<=0)return mix(.168,1,clamp01((f-apron)/-apron));
 const wing=Math.cos(angle)**2,split=clamp01((f-.36)/.28);
 return 1+(14+6*wing)*f+2.6*wing*split*split*(3-2*split);
}
function ellipse(x,z,f){return (x/bowlX(f))**2+(z/bowlZ(f))**2;}
function locate(x,z){
 if(ellipse(x,z,apron)<1)return {f:apron,angle:positive(Math.atan2(z/95,x/58)),lawn:true};
 if(ellipse(x,z,1.008)>1)return null;
 let lo=apron,hi=1.008;
 for(let j=0;j<15;j++){
  const mid=(lo+hi)/2;
  if(ellipse(x,z,mid)>1)lo=mid;else hi=mid;
 }
 const f=(lo+hi)/2,angle=positive(Math.atan2(z/bowlZ(f),x/bowlX(f)));
 return {f,angle,section:Math.floor(angle*sections/tau)};
}

// The outside view and the spectator walkthrough share these treads and elevations.
export function stadiumTerraces(quad,point){
 function strip(a,A,start,end,shade){
  const at=(t,f,h)=>point(bowlX(f),bowlZ(f),t,h),base=level(a,start),far=level(A,start);
  quad(at(a,start,base),at(A,start,far),at(A,end,far),at(a,end,base),shade);
  quad(at(a,end,base),at(A,end,far),at(A,end,level(A,end)),at(a,end,level(a,end)),0xa09f94);
 }
 for(let i=0;i<sections;i++){
  const a=angleFor(i),A=angleFor(i+1),stairs=aisleSections.includes(i);
  if(stairs)for(let n=0;n<4;n++)strip(a,A,mix(apron,0,n/4),mix(apron,0,(n+1)/4),0xc3bfb0);
  for(let row=0;row<rows;row++){
   const count=stairs?4:1;
   const shade=stairs?0xb7b5a9:row===15?0xbcbaae:row%3===0?0x658593:0x587889;
   for(let n=0;n<count;n++)strip(a,A,(row+n/count)/rows,(row+(n+1)/count)/rows,shade);
  }
 }
}

const gateFor=entry=>entry.key==='visit-stadiumGateNW'?northwest:southeast;
const boardColor='#335f67';
const quadrant=angle=>['东南','西南','西北','东北'][Math.floor(angle/(Math.PI/2))];

export function stadiumGround(ctx,scene,ground){
 const {T,materials}=ctx,root=new T.Group();
 root.name='主体育场 · 座椅与场地设施';scene.add(root);root.visible=false;
 const kit=landmarkKit(T,materials,root,ground),frame=landmarkKit(T,materials,root,()=>0),rod=frame.rod;
 const at=(angle,f)=>world(...onBowl(angle,f));
 const seat=(a,row)=>{
  const f0=row/rows,f=(row+.57)/rows,point=onBowl(a,f),[x,z]=world(...point),y=level(a,f0);
  const yaw=Math.atan2(-point[0],-point[1]),tone=colors[(row+Math.floor(a*9.5))%colors.length];
  kit.box(x,y+.155,z,.454,.118,.39,tone,yaw);
  kit.box(x-.188*Math.sin(yaw),y+.306,z-.188*Math.cos(yaw),.435,.398,.071,tone,yaw);
 };
 for(let i=0;i<sections;i++){
  const a=angleFor(i),A=angleFor(i+1);
  if(aisleSections.includes(i))continue;
  for(let row=1;row<rows;row++){
   if(row===15)continue;
   for(let j=0;j<7;j++)seat(mix(a,A,(j+.48)/7),row);
  }
  // Low rail separates the lower promenade from the seats, with gaps at the eight stairs.
  const [x,z]=at(a,-.012),[X,Z]=at(A,-.012),h=.871;
  rod(x,ground(x,z)+h,z,X,ground(X,Z)+h,Z,.071,rail);
  kit.box(x,h*.50,z,.071,h,.071,rail);
 }
 // Narrow turf mowing bands follow the goal orientation of the original field.
 for(let i=0;i<16;i++){
  const z=oz-56.95+(i+.5)*6.609;
  kit.box(ox+.94,.142,z,69.67,.005,6.613,i%2?'#608656':'#6b915b');
 }
 for(const [x,z,side] of [[ox,oz-58.75,-1],[ox+2,oz+47.25,1]]){
  for(const s of [-1,1]){
   const X=x+s*3.66,y=ground(X,z),back=z+1.67*side;
   rod(X,y+.15,z,X,y+2.59,z,.114,paint);
   rod(X,y+2.59,z,X,ground(X,back)+1.61,back,.063,paint);
   for(let j=1;j<=7;j++){
    const p=j/7,Y=ground(X,mix(z,back,p)),Z=mix(z,back,p);
    rod(X,Y+.16,Z,X,Y+mix(2.59,1.61,p),Z,.014,'#d2d6c5');
   }
   for(let j=1;j<=8;j++){
    const h=j*.289;
    rod(X,y+h+.18,z,X,ground(X,back)+.16+h*.59,back,.014,'#d2d6c5');
   }
  }
  rod(x-3.66,ground(x,z)+2.59,z,x+3.66,ground(x,z)+2.59,z,.114,paint);
  const back=z+1.67*side;
  for(let i=0;i<=29;i++){
   const X=x-3.66+i*7.32/29,y=ground(X,back);
   rod(X,y+.16,back,X,y+1.64,back,.012,'#d2d6c5');
  }
  for(let j=0;j<=7;j++){const h=ground(x,back)+.16+j*.21;rod(x-3.66,h,back,x+3.66,h,back,.012,'#d2d6c5');}
 }
 for(const [x,z,yaw] of [[ox-51,oz-7,Math.PI/2],[ox-51,oz+9,Math.PI/2]]){
  kit.finishBox(interiorFinish(T,'concrete'),x,.26,z,1.96,.25,8.45,concrete);
  kit.box(x-1.04,1.35,z,.121,2.34,8.43,'#81999b');
  kit.box(x,2.52,z,2.30,.10,8.54,deepBlue);
  kit.box(x,.66,z,.61,.10,8.03,'#557a89');
  const postYaw=yaw+Math.PI/2;
  for(const d of [-4.10,4.1])kit.box(x+1.04,1.45,z+d,.097,2.14,.097,'#9eaba3',postYaw);
 }
 const south=oz+113;
 for(const x of [ox-5.45,ox+5.45])kit.box(x,12.06,south,.89,7.42,1.32,'#8a9592');
 kit.box(ox,15.15,south,13.8,5.2,.89,'#282f31');
 kit.face(ox,15.15,south-.472,13.65,5.03,printBoard({tag:'合肥体育中心 · 主体育场',title:'场地开放',sub:'足球热身　·　沿看台楼梯上行',color:'#202e36'}),Math.PI,true,512);
 for(const e of aisleSections){
  const a=center(e),[x,z]=at(a+.048,-.147),yaw=Math.atan2(ox-x,oz-z)+Math.PI;
  kit.box(x,.72,z,.068,1.43,.079,deepBlue);
  kit.face(x,1.56,z,1.16,.52,printBoard({tag:'看台楼梯',title:quadrant(a),sub:'上层座席',color:boardColor}),yaw,true,256);
 }
 kit.finish();frame.finish();
 // The roofs, terraces and pitch remain in the world scene. Seats share a local detail batch.
 root.traverse(o=>{if(o.isInstancedMesh)o.castShadow=false;});
 return {root,update(x,z,overview){root.visible=!overview&&Math.hypot(x-ox,z-oz)<230;}};
}

export function stadiumRoom(ctx,scene,ground,entry,render,stadium){
 const {T,materials}=ctx,camera=new T.PerspectiveCamera(64,1,.09,435),originY=ground(ox,oz);
 const section=gateFor(entry),a=center(section),exit=onBowl(a,-.202);
 const position=(x,z,lift=0)=>ground(...world(x,z))-originY+lift;
 const keepVisible=stadium.root.visible;stadium.root.visible=true;
 const room=new T.Group();room.name='主体育场 · 场内热身与观众';scene.add(room);
 function floorAt(x,z){
  const sample=locate(x,z);if(!sample)return null;
  const {f,angle,section,lawn}=sample;
  if(Math.abs(x+51)<1.23&&(Math.abs(z+7)<4.32||Math.abs(z-9)<4.32))return null;
  if(f>=-.026&&f<0&&!aisleSections.includes(section))return null;
  if(lawn||f<0&&!aisleSections.includes(section))return position(x,z,.17);
  const tread=aisleSections.includes(section)?f:Math.min(rows-1,Math.floor(f*rows))/rows;
  return position(x,z,level(angle,tread)+.012);
 }
 const walker=venueWalker({camera},[...exit,Math.atan2(-exit[0],-exit[1]),position(...exit,.17),.02],floorAt),p=walker.p;
 const audience=Array.from({length:8},(_,i)=>{
  const who=actor(ctx,room,i%4,i%5===0),seatAngle=angleFor(section+1.5+i*.27),row=3+((i*5)%23);
  const loc=onBowl(seatAngle,(row+.53)/rows);who.group.name='体育场 · 看台观众';
  return {who,loc,base:position(...loc,level(seatAngle,row/rows))};
 });
 const warming=Array.from({length:6},(_,i)=>{
  const who=actor(ctx,room,i%4,false,'athlete');who.group.name='体育场 · 热身球员';return who;
 });
 const ushers=Array.from({length:3},(_,i)=>{
  const who=actor(ctx,room,i%4,false,i===0?'adult':'pedestrian');who.group.name=i===0?'体育场 · 上看台的观众':'体育场 · 沿场走动的观众';return who;
 });
 const ball=new T.Mesh(materials.ball,new T.MeshStandardMaterial({color:'#e9e8d7',roughness:.53}));ball.scale.setScalar(.23);room.add(ball);
 let time=0,chosen=null,standing=null;
 const action=()=>{
  if(p.seated)return '离开看台座位';
  if(Math.hypot(p.x-exit[0],p.z-exit[1])<2.25&&p.y<position(...exit,1.4))return '返回体育场入口';
  const spot=locate(p.x,p.z);
  if(spot&&spot.f>.085&&spot.f<.965){
   const next=aisleSections.find(i=>Math.abs(spot.section-i)<=1);
   if(next!==undefined){const row=Math.min(rows-2,Math.floor(spot.f*rows));
    const seat=center(next)+.079,coords=onBowl(seat,(row+.57)/rows);
    const y=position(...coords,level(seat,row/rows));
    if(Math.abs(y-p.y)<.89&&Math.hypot(coords[0]-p.x,coords[1]-p.z)<9.8){chosen={coords,y,row,seat};return '在看台就座';}
   }
  }
  return '';
 };
 function use(toast){
  const label=action();
  if(label==='返回体育场入口')return false;
  if(label==='离开看台座位'){walker.place(...standing);standing=null;}
  else if(label==='在看台就座'){
   const {coords,y,row,seat}=chosen,[x,z]=coords;
   standing=[p.x,p.z,p.yaw,p.pitch,p.y];walker.place(x,z,Math.atan2(-x,-z),-.095,y,true);
   toast?.(quadrant(seat)+'区看台','第 '+(row+1)+' 排　·　面向球场');
  }
  return true;
 }
 function frame(renderer,aspect,keys,dt){
  walker.step(keys,dt);time+=dt;
  const players=warming.map((who,i)=>{
   const t=time*.47+i*1.7,x=(i%3-1)*14+Math.sin(t)*3.8,z=-14+Math.floor(i/3)*26+Math.cos(t)*6.5;
   const [X,Z]=world(x,z);walk(who,time,X,ground(X,Z)+.17,Z,Math.atan2(3.8*Math.cos(t),-6.5*Math.sin(t)),.85);return [X,Z];
  });
  const pass=time*.56,index=Math.floor(pass)%players.length,f=pass%1;
  const [x,z]=players[index],[X,Z]=players[(index+1)%players.length];
  const bx=mix(x,X,f),bz=mix(z,Z,f);ball.position.set(bx,ground(bx,bz)+.28+.33*Math.sin(f*Math.PI),bz);ball.rotation.x=time*4;
  audience.forEach(({who,loc,base})=>{
   const [X,Z]=world(...loc);seatActor(who,time,X,Z,Math.atan2(-loc[0],-loc[1]),base+originY+.37-who.stride*.878);
  });
  ushers.forEach((who,i)=>{
   const angle=i?a+(.12+.31*i)*Math.sin(time*.22+i):a,
     f=i?-.159:mix(-.091,.27,(Math.sin(time*.24)+1)*.5),loc=onBowl(angle,f),[X,Z]=world(...loc);
   walk(who,time,X,originY+(floorAt(...loc)??position(...loc,.17)),Z,i?angle+.5:angle+Math.PI,.8);
  });
  walker.look(renderer,aspect,dt,(r,c)=>{
   c.position.x+=ox;c.position.z+=oz;c.position.y+=originY;render(r,c);
  });
 }
 function drawMap(g){
  const scale=.552,dx=98,dz=110;
  g.fillStyle='#27393e';g.fillRect(0,0,196,196);
  function ring(f,color){g.fillStyle=color;g.beginPath();g.ellipse(dx,dz,bowlX(f)*scale,bowlZ(f)*scale,0,0,tau);g.fill();}
  ring(1,'#658d99');ring(0,'#a56956');ring(-.34,'#628958');
  g.fillStyle='#fff0c5';g.font='bold 12px sans-serif';g.fillText('合肥体育中心 · 主体育场',12,20);
  for(const s of aisleSections){const [x,z]=onBowl(center(s),.42);g.fillRect(dx+x*scale-2,dz+z*scale-2,4,4);}
  g.save();g.translate(dx+p.x*scale,dz+p.z*scale);g.rotate(-p.yaw);g.fillStyle='#ffce68';
  g.beginPath();g.moveTo(0,6);g.lineTo(4,-3);g.lineTo(-4,-3);g.fill();g.restore();
 }
 return {visit:entry,frame,use,drawMap,orbit:walker.orbit,soundRoom:'arena',get prompt(){return action();},
  get position(){return walker.position;},get location(){return {height:p.y,x:p.x,z:p.z,seated:p.seated,row:p.seated?chosen.row+1:null,entrance:section};},
  dispose(){room.traverse(o=>o.userData.releaseBones?.());room.removeFromParent();ball.material.dispose();stadium.root.visible=keepVisible;}};
}

export const stadiumReference={center,point:onBowl,level,northwest,southeast};
