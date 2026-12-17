import {walk as animateWalker} from '../gameplay/daily-life.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {interiorLight,interiorFinish} from '../buildings/interior-finishes.js';

// The underground approach uses a separate local scene, like the platforms.
// Both directions share the same centreline, stair well and signs.
export function metroPassage(T,m,p,up,passengers){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(69,1,.035,94);
 scene.background=new T.Color('#b7d7e2');scene.fog=new T.Fog('#c1d1d4',14,77);
 const sky=new T.HemisphereLight(0xf6fbff,0xffeddb,2.18),sun=new T.DirectionalLight(0xfff8ed,1.37);
 sun.position.set(-5,10,3);scene.add(sky,sun);
 const shell=new T.Group();scene.add(shell);
 const k=landmarkKit(T,m,shell,()=>0),b=k.finishBox;
 const lamp=interiorLight(T),metal=interiorFinish(T,'steel'),floor=interiorFinish(T,'metroHall');
 const tile=interiorFinish(T,'enamel'),lid=interiorFinish(T,'acoustic'),tactile=interiorFinish(T,'tactile');
 const ribs=interiorFinish(T,'ribbedMetal'),glass=new T.MeshStandardMaterial({transparent:true,opacity:.39,depthWrite:false,side:T.DoubleSide});
 const {runs,turns,drop,walk,width}=p.access,{base,accent,color,slats}=p.profile;
 const h=-drop,ramp=drop*1.88,pitch=Math.atan(drop/ramp),span=Math.hypot(drop,ramp);
 const segments=[],edge=2.18,broad=width>5&&!p.access.lift,shift=p.access.shift;
 const amber='#ffd371',pale='#e4e8e7',charcoal='#21303a',strip='#fff6e2';
 const box=(x,y,z,w,d,t,c)=>k.box(x,y,z,w,d,t,c);
 const exit=/^[A-Z]\d*$|^\d+$/.test(p.label)?p.label+' 口':p.label;
 function board(x,y,z,yaw,first,sub,arrow,tint='#fff'){
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  b(metal,x,y,z,2.94,.593,.095,charcoal,yaw);
  k.face(x+.051*dx,y,z+.051*dz,2.89,.56,(g,w,h)=>{
   g.scale(w/768,h/148);g.fillStyle='#10232d';g.fillRect(0,0,768,148);
   g.fillStyle=color;g.fillRect(0,0,768,7);g.fillRect(137,25,3,99);
   g.textBaseline='middle';g.textAlign='center';g.fillStyle=tint;
   g.font='bold 95px sans-serif';g.fillText(arrow,68,78);
   g.textAlign='left';g.font='bold 59px sans-serif';g.fillText(first,165,59,580);
   g.fillStyle='#d2e6e5';g.font='29px sans-serif';g.fillText(sub,168,113,572);
  },yaw,true,640);
 }
 // Comb plates are level with the upper and lower floors. Two independent
 // belts, with opposite tread motion, feed the same landing.
 b(floor,0,-.085,2.25,8,.17,4.5,'#a5b3b9');
 for(const s of [-1,1]){
  const x=s*width/2;
  b(tile,x,h/2+1.6,-ramp/2,.13,4.68,span+.1,pale,0,-pitch);
  b(metal,x*.98,h/2+1.26,-ramp/2,.082,.13,span,base,0,-pitch);
  b(lamp,x*.976,h/2+1.37,-ramp/2,.04,.044,span,strip,0,-pitch);
  b(metal,shift+s*.8,.01,.48,1.41,.025,.95,'#879295');
  b(metal,shift+s*.8,h+.01,-ramp-.48,1.41,.025,.95,'#879295');
  for(const x of [shift+s*.68,shift+s*.92])b(lamp,x,.028,.39,.17,.012,.056,s===1?'#67ffae':'#ff8957');
 }
 b(lid,0,h/2+3.52,-ramp/2,width,.18,span+.35,'#a7b1b1',0,-pitch);
 b(lid,0,3.5,1.7,width,.18,3.4,pale);
 for(let j=0;j<slats+2;j++){
  const x=(j/(slats+1)-.5)*width*.89;
  b(j===1||j===slats?lamp:metal,x,h/2+3.32,-ramp/2,.095,.108,span, j===1||j===slats?strip:base,0,-pitch);
 }
 for(const x of [shift-1.58,shift,shift+1.58]){
  for(const [y,w,t,material,paint] of [[.12,.22,.385,metal,'#66767d'],[.55,.09,.68,glass,'#92ccda'],[.93,.149,.085,metal,'#141f27'],[.272,.233,.02,lamp,'#cfefe8']]){
   b(material,x,h/2+y,-ramp/2,w,t,span,paint,0,-pitch);
   for(const v of [0,1])b(material,x,h*v+y,-v*ramp+(v?-.49:.49),w,t,1.01,paint);
  }
  for(const v of [0,1]){
   const z=-v*ramp+(v?-1:1);
   b(metal,x,h*v+.618,z,.144,.68,.1,'#1c272c',0,v?.23:-.23);
   b(lamp,x,h*v+.405,z+(v?-.15:.15),.095,.051,.044,'#71ecb6');
  }
 }
 if(p.access.lift){
  b(metal,.748,h/2+1.5,-ramp/2,.177,4.5,span,'#597079',0,-pitch);
  b(lamp,.638,h/2+1.3,-ramp/2,.07,.038,span,strip,0,-pitch);
 }
 const count=Math.round(ramp/.344),gap=ramp/count;
 if(broad)for(let i=0;i<count;i++)b(floor,1.84,-drop*(i+.53)/count,-(i+.5)*gap,1.59,.204,gap+.008,'#b9beba');
 const steps=new T.InstancedMesh(m.unit,ribs,count*2),edges=new T.InstancedMesh(m.unit,lamp,count*2),dummy=new T.Object3D();
 for(let i=0;i<count*2;i++){steps.setColorAt(i,new T.Color('#6c7b82'));edges.setColorAt(i,new T.Color('#efbd57'));}
 steps.frustumCulled=edges.frustumCulled=false;scene.add(steps,edges);
 function roll(d){
  for(const s of [-1,1])for(let j=0;j<count;j++){
   const n=j+(s>0?0:count),u=(j+.5+s*d/gap+count*2)%count;
   const y=h*u/count,z=-u*gap;
   dummy.position.set(shift+s*.795,y-.119,z);dummy.scale.set(1.382,.232,gap+.008);dummy.updateMatrix();steps.setMatrixAt(n,dummy.matrix);
   dummy.position.set(shift+s*.795,y,z-gap*.45);dummy.scale.set(1.376,.012,.029);dummy.updateMatrix();edges.setMatrixAt(n,dummy.matrix);
  }
  steps.instanceMatrix.needsUpdate=edges.instanceMatrix.needsUpdate=true;
 }
 board(0,2.57,.77,Math.PI,exit+'  出站',p.station.title+'    EXIT','↑',amber);
 // Short lengths of facade seen through the upper daylight opening.
 for(let i=-4;i<=4;i++){
  const height=6+Math.abs(i*3+p.profile.seed%5)%4*4;
  box(i*5,height/2,24,4.98,height,3,i%2?'#c7c3b9':'#9cb7c0');
  for(let j=0;j<height/3;j++)box(i*5,j*3+1.84,22.45,4.5,1.37,.15,'#66808d');
 }
 b(floor,0,-.12,12,50,.2,16,'#b5b8b7');
 // Adjacent runs meet on a full square landing. Walls on the inside of
 // a turn stop at the opening, those on the outside wrap around the corner.
 let x=0,z=-ramp,a=0,at=ramp;
 for(const [i,len] of runs.entries()){
  const next=turns[i],prev=turns[i-1],sn=Math.sin(a),cs=Math.cos(a);
  const pos=(u,v)=>[x+cs*u-sn*v,z-sn*u-cs*v];
  const piece=(mat,u,y,v,w,t,d,paint)=>{
   const [X,Z]=pos(u,v);b(mat,X,h+y,Z,w,t,d,paint,a);
  };
  segments.push({x,z,a,at,len});
  const half=next?edge:3,skip=prev?edge:0;
  piece(floor,0,-.082,(len+half+skip)/2,edge*2+.14,.163,len+half-skip,'#b6bcbe');
  piece(lid,0,3.388,(len+half+skip)/2,edge*2+.14,.16,len+half-skip,'#d5dbdd');
  for(const s of [-1,1]){
   const start=prev?(s===prev?edge:-edge):0,end=len+(next===s?-edge:half);
   const middle=(start+end)/2;
   piece(tile,edge*s,1.66,middle,.12,3.34,end-start,'#e6e8de');
   piece(metal,(edge-.068)*s,.17,middle,.04,.34,end-start,'#4e606a');
   piece(metal,(edge-.073)*s,1.13,middle,.042,.134,end-start,base);
   piece(metal,(edge-.075)*s,1.24,middle,.04,.042,end-start,accent);
   piece(metal,(edge-.123)*s,.91,middle,.087,.07,end-start,'#9ba9ac');
   piece(lamp,s*1.44,3.22,middle,.135,.055,end-start,strip);
   piece(metal,s*1.24,3.224,middle,.107,.105,end-start,base);
   for(let j=start+.22;j<end;j+=1.53)piece(metal,s*(edge-.062),1.68,j,.024,3.25,.028,'#879ba1');
   if(len>=12){
    const [sx,sz]=pos((edge-.144)*s,len*.5);
    const title=s===1?p.station.title:exit+'   出站';
    const dir=s===1?'乘车    TO TRAINS':'出口    EXIT';
    const sub=s===1?p.station.description:'地面'+(p.access.lift?'    ·    无障碍直梯':'    ·    自动扶梯');
    piece(metal,(edge-.089)*s,1.88,len*.5,.072,1.01,3.24,base);
    k.face(sx,h+1.88,sz,3.18,.94,(g,W,H)=>{
     g.scale(W/720,H/212);g.fillStyle=base;g.fillRect(0,0,720,212);
     g.fillStyle=accent;g.fillRect(0,0,11,212);
     g.font='bold 32px sans-serif';g.fillText(dir,34,51);
     g.fillStyle=pale;g.font='bold 63px sans-serif';g.fillText(title,32,132,550);
     g.font='30px sans-serif';g.fillText(sub,36,181,565);
     g.font='bold 95px sans-serif';g.fillStyle=s===1?strip:amber;g.fillText('→',598,136,95);
    },a-s*Math.PI/2,true,512);
   }
  }
  for(let j=0;j<len;j+=1.25)piece(metal,0,3.264,j,4.3,.077,.11,'#adb7b8');
  piece(tactile,0,.009,len*.5,.336,.013,len,'#c9a35e');
  const [X,Z]=pos(0,len-2.12),[X2,Z2]=pos(0,2.13);
  board(X,h+2.56,Z,a,next?'进站  '+p.name:p.level+'   站厅   ·   乘车',p.station.description+'     TO TRAINS',next===1?'→':next?'←':'↑');
  board(X2,h+2.56,Z2,a+Math.PI,exit+'  出站',p.station.title+'     EXIT',prev===1?'←':prev?'→':'↑',amber);
  if(next){
   // The outside of the bend is a full-height accent wall.
   piece(metal,0,1.52,len+edge-.097,4.26,2.46,.09,base);
   for(let j=0;j<17;j++)piece(lamp,-1.88+j*.234,1.5,len+edge-.16,.059,.49+.34*Math.sin(i+j*.64),.025,accent);
  }else{
   piece(tile,0,1.59,len+3,4.36,3.45,.11,'#c0d0ce');
   for(let j=-2;j<=2;j++){
    piece(metal,j*.856,.47,len+1.77,.257,.94,1.22,'#708689');
    piece(lamp,j*.856,.957,len+1.23,.16,.04,.16,'#57d998');
   }
  }
  [x,z]=pos(0,len);at+=len;if(next)a-=next*Math.PI/2;
 }
 k.finish();
 const total=ramp+walk;
 function point(d){
  if(d<ramp)return [shift+(up?-.793:.793),h*Math.max(0,d)/ramp,-d];
  let seg=segments[0];
  for(const s of segments)if(s.at<=d)seg=s;
  const u=seg===segments[0]?(shift+(up?-.793:.793))*Math.max(0,1-(d-ramp)/3.5):0;
  return [seg.x+Math.cos(seg.a)*u-Math.sin(seg.a)*(d-seg.at),h,seg.z-Math.sin(seg.a)*u-Math.cos(seg.a)*(d-seg.at)];
 }
 const smooth=d=>{
  const before=point(d-.83),centre=point(d),after=point(d+.83);
  return centre.map((n,i)=>(2*n+before[i]+after[i])*.25);
 };
 // The two people and their skeletons are reused on the next visit.
 // The other escalator carries a standing passenger. A second traveller
 // walks along the opposite side of a long corridor.
 const crowd=passengers.slice(0,walk>14?2:1);
 for(const rider of crowd)scene.add(rider.group);
 let d=up?total:-.96,drive=0,clock=0,other=up?2:ramp*.66;
 function travellers(dt,pace){
  clock+=dt;
  other+=(up?1:-1)*dt*1.75*pace;
  const person=crowd[0];
  person.group.visible=other>-.8&&other<ramp+1.26;
  if(person.group.visible){
   const y=h*Math.max(0,Math.min(1,other/ramp));
   animateWalker(person,clock,shift+(up?.795:-.795),y+.053,-other,up?Math.PI:0,0);
  }
  if(crowd.length<2)return;
  const walkSeg=segments.reduce((a,b)=>a.len>b.len?a:b);
  const a=walkSeg.a,s=up?1:-1;
  const pos=(up?2.5:walkSeg.len-2.5)+clock*s*1.14;
  const traveller=crowd[1];
  traveller.group.visible=pos>1&&pos<walkSeg.len-1;
  if(traveller.group.visible){
   animateWalker(traveller,clock,walkSeg.x+Math.cos(a)*s*1.13-Math.sin(a)*pos,h+.022,
    walkSeg.z-Math.sin(a)*s*1.13-Math.cos(a)*pos,a+(up?Math.PI:0),.77);
  }
 }
 function frame(renderer,aspect,dt,pace){
  const slope=d<ramp;
  const speed=pace*(slope?1.75:3.7);
  d+=(up?-1:1)*dt*speed;
  drive=(drive+dt*1.75*(slope?pace:1))%gap;
  roll(drive);
  travellers(dt,slope?pace:1);
  const [x,y,z]=smooth(d),[X,Y,Z]=smooth(d+(up?-1:1)*2.18);
  camera.position.set(x,y+1.54,z);
  camera.lookAt(X,Y+1.29,Z);
  if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
  renderer.render(scene,camera);
  return {done:up?d<=-.96:d>=total,slope,remaining:Math.ceil(Math.max(0,up?d:total-d))};
 }
 return {frame,dispose(){
  shell.traverse(o=>{if(o.isInstancedMesh)o.dispose();else if(o.isMesh){o.material.map?.dispose();o.material.dispose();}});
  for(const person of crowd)scene.remove(person.group);
  glass.dispose();steps.dispose();edges.dispose();
 }};
}
