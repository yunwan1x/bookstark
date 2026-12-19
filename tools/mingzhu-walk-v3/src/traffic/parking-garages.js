import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {walkRoute,followLeg} from '../transit/trip-legs.js';
import {model} from '../gameplay/daily-life.js';
import {footprint,boxDepth,defaultCarBody} from '../roads/road-clearance.js';

export const garages=[
 {key:'parkingMallB',name:'正大广场',x:192,z:-361,yaw:-.69,color:'#4a7974'},
 {key:'parkingSamB',name:'山姆会员店',x:1224,z:231,yaw:Math.PI,color:'#426580'}
];
function sign(title,sub,color){return printBoard({tag:'P　地下停车场',title,sub,color});}
export function approaches(ctx,scene,ground){
 return garages.map(def=>{
  const c=Math.cos(def.yaw),s=Math.sin(def.yaw),group=new ctx.T.Group();
  const at=(x,z)=>[def.x+c*x+s*z,def.z-s*x+c*z];
  group.position.set(def.x,ground(def.x,def.z),def.z);group.rotation.y=def.yaw;scene.add(group);
  model(ctx,group,def.name+'地库入口',k=>{
   for(const side of [-1,1]){k.box(side*3.05,1.46,1.6,.26,2.92,3.45,'#97988b');
    for(let i=0;i<6;i++)k.box(side*2.90,.52,.24+i*.52,.035,.22,.31,i%2?'#b5a24e':'#4f554f');}
   k.box(0,3.06,1.6,6.39,.35,3.45,'#bec0ae');
   k.face(0,2.99,-.15,4.86,.48,sign(def.name,'入口　限高 2.2 m',def.color),Math.PI,true,512);
   k.box(-2.70,.66,-1.48,.33,1.28,.35,def.color);k.box(-2.70,1.21,-1.67,.25,.27,.03,'#182f32');
   k.box(-2.70,1.07,-1.69,.16,.029,.032,'#ede5ba');
  });
  const arm=model(ctx,group,'入口栏杆',k=>{k.box(2.4,0,0,4.8,.11,.09,'#e6d9b7');for(let i=0;i<7;i++)k.box(.31+i*.66,0,-.054,.29,.113,.012,'#b66349');});
  arm.position.set(-2.66,.89,.06);const local=(x,z)=>[(x-def.x)*c-(z-def.z)*s,(x-def.x)*s+(z-def.z)*c];
  return {...def,group,arm,local,at,spawn:[...at(0,-7),def.yaw]};
 });
}
const clamp=(x,l,r)=>Math.min(r,Math.max(l,x));
const floorAt=z=>-clamp((z-3)/16,0,1)*3.4-clamp((z-45)/16,0,1)*3.4;
const levels=[{name:'B1',z:19,color:'#507d76'},{name:'B2',z:61,color:'#576c96'}];
function createRoom(T,materials,site,car){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(66,1,.07,118);
 scene.background=new T.Color('#626c6b');const sky=new T.HemisphereLight(0xf4f4de,0xa0aba3,1.84),sun=new T.DirectionalLight(0xf3ecd9,1.2);sun.position.set(-8,13,2);scene.add(sky,sun);
 const k=landmarkKit(T,materials,scene,()=>0),slots=[],pillars=[],lamps=[],bays=[];
 function ramp(x,from,to,width){const a=floorAt(from),b=floorAt(to),pitch=Math.atan2(a-b,to-from);
   k.box(x,(a+b)/2-.13,(to+from)/2,width,.25,Math.hypot(a-b,to-from),'#707975',0,pitch);
   for(const s of [-1,1]){k.box(x+s*width/2,(a+b)/2+.54,(to+from)/2,.18,1.10,Math.hypot(a-b,to-from),'#9ea398',0,pitch);
     for(let z=from+1;z<to;z+=2)k.box(x+s*(width/2-.26),floorAt(z)+.018,z,.11,.015,.82,'#d8bd73',0,pitch);}
 }
 ramp(0,-4,3,6.3);ramp(0,3,19,6.3);ramp(7.45,45,61,6.4);
 levels.forEach((level,l)=>{
  const {z,color,name}=level,y=floorAt(z);
  k.box(0,y-.12,z+13,23,.24,26,'#747f7c');k.box(0,y+3.59,z+13,23,.24,26,'#a5aaa1');
  for(const x of [-11.45,11.45]){k.box(x,y+1.64,z+13,.16,3.28,26,'#b2b5a6');k.box(x-Math.sign(x)*.094,y+1.17,z+13,.041,.42,26,color);}
  // A central bay is straight ahead from the ramp. The right aisle continues down to B2.
  for(let i=0;i<4;i++){const x=-7.15+i*3.56,Z=z+18.4,id=name+'-'+String(i+1).padStart(2,'0');
    slots.push({x,z:Z,id,level:l,occupied:i===0});
    for(const s of [-1,1])k.box(x+s*1.50,y+.018,Z,.087,.021,5.68,'#e2dec5');
    k.box(x,y+.022,Z+2.8,2.99,.02,.086,'#e2dec5');k.box(x,y+.10,Z+2.33,1.36,.18,.25,'#544f44');
    k.rod(x,y+3.40,Z,x,y+3.04,Z,.032,'#535c5a');
    const lamp=new T.Mesh(materials.ball,new T.MeshBasicMaterial({color:i===0?0xc85642:0x74d295}));lamp.scale.set(.19,.10,.18);lamp.position.set(x,y+3.02,Z);scene.add(lamp);lamps.push(lamp);
    k.face(x,y+2.55,Z+2.63,1,.36,sign(id,'车位',color),Math.PI,true,192);
    if(i===0)bays.push({x,y:y+.024,z:Z,heading:Math.PI,site:site.key,suv:l===1,electric:l===0,color:l?'#546778':'#b6bcbf'});
  }
  for(const x of [-9.65,2.45])for(const Z of [z+5.8,z+22.1]){
    k.box(x,y+1.7,Z,.55,3.4,.55,'#bdc0b3');k.box(x,y+1.48,Z,.57,.79,.57,color);pillars.push([x,Z]);
    k.face(x,y+1.53,Z-.295,.52,.46,sign(name,'分区',color),Math.PI,true,128);}
  for(let Z=z+3;Z<z+26;Z+=6){k.box(0,y+3.33,Z,22.8,.26,.43,'#929a91');for(const x of [-5,5])k.box(x,y+3.16,Z,2.65,.065,.16,'#f2edc9');}
  k.box(-8.4,y+1.5,z+24,.27,3.0,3.12,color);
  k.box(-8.23,y+1.11,z+24,.076,2.22,1.83,'#9ca9a4');k.box(-8.17,y+1.13,z+24,.025,2.19,.026,'#536663');
  k.face(-8.18,y+2.55,z+24,2.0,.54,sign('客梯 ↑','1F 商场　·　'+name,color),Math.PI/2,true,256);
  // Close the floor on either side of its ramp openings.
  for(const [cx,width] of l===0?[[-7.3,8.4],[7.3,8.4]]:[[-3.55,16.0],[11.05,.80]])
    k.box(cx,y+1.71,z,width,3.4,.22,'#a6afa8');
  if(l===0){k.box(-3.58,y+1.71,z+26,15.84,3.4,.22,'#acb4ab');k.box(11.11,y+1.71,z+26,.73,3.4,.22,'#adb5ac');}
  else k.box(0,y+1.71,z+26,23,3.4,.22,'#abb2a9');
  k.box(-3.45,y+1.20,z+25.86,15.3,.45,.04,color);
  k.face(-5.4,y+1.95,z+25.83,4.42,.89,sign('← 客梯　 '+name,'停车分区　/　'+site.name,color),Math.PI,true,384);
  for(const x of [-6.35,-5.86])k.rod(x,y+3.08,z+.22,x,y+3.08,z+25.79,.084,'#9c635a');
  for(const Z of [z+2.4,z+11.8]){k.box(7.45,y+.027,Z,.11,.019,1.23,'#e2d8ad');
   for(const side of [-1,1])k.box(7.45+side*.18,y+.028,Z+.41,.091,.02,.56,'#e2d8ad',side*-.67);}
  k.face(7.45,y+2.66,z+24.71,2.66,.56,sign(l?'B2 停车区':'↓ B2','地库慢行',color),Math.PI,true,256);
 });
 k.finish();let x=0,z=0,heading=0,speed=0,pitch=0,look=0,driving=true,opening=0,ticket=null;
 let wheelTurn=0,assisted=null;
 function autoPark(){
  const best=slots.filter(s=>!s.occupied&&s.level===0).sort((a,b)=>Math.abs(a.x)-Math.abs(b.x))[0];
  if(!best)return false;
  assisted={best,path:[{x:0,z:20},{x:best.x,z:31},{x:best.x,z:best.z}]};
  return true;
 }
 function assist(dt){
  if(!assisted)return;
  const {path}=assisted;
  if(!path||!path.length){assisted=null;return 'blocked';}
  if(driving&&opening<.98)return;
  const [X,Z,H]=followLeg(path,x,z,dt*(driving?4.7:2.5));
  if(!clear(X,Z,H)){assisted=null;speed=0;return 'blocked';}
  x=X;z=Z;heading=H;
  if(driving){
   speed=path.length?4.7:0;car.position.set(x,floorAt(z)+.09,z);
   car.rotation.set(Math.atan2(floorAt(z-.5)-floorAt(z+.5),1),heading,0,'YXZ');
  }
  if(path.length)return;
  if(driving&&action()==='停入车位'){
   use();assisted.path=walkRoute(x,z,-7.5,43,clear,.25);return 'park';
  }
  assisted=null;return action()==='乘客梯进商场'?'lift':'blocked';
 }
 const pose=()=>({x,z,heading,speed,driving,ticket,opening,look,pitch,steer:wheelTurn});
 const slotHere=()=>slots.find(v=>!v.occupied&&Math.abs(v.x-x)<1.22&&Math.abs(v.z-z)<2.15);
 const lift=()=>levels.find(l=>Math.hypot(x+7.63,z-l.z-24)<2.0);
 function action(){
  if(driving){if(z<1.6&&heading!==0&&Math.cos(heading)<-.3)return '驶出车库';if(z<-.45)return '驶出车库';
    if(Math.abs(speed)<1.4&&slotHere())return '停入车位';return '';}
  if(ticket&&Math.hypot(ticket.x-x,ticket.z-z)<3)return '取车';
  return lift()?'乘客梯进商场':'';
 }
 // Check the whole rotated vehicle against both sides of the ramp,
 // the two end walls around its openings and every actual parking obstacle.
 const pedestrian={walkRadius:.31,halfWidth:.31,halfLength:.31};
 function clear(px,pz,yaw=heading,probe=false){
  const body=car.userData.collisionBody??defaultCarBody;
  const p=footprint(px,pz,yaw,driving&&!probe?body:pedestrian);
  const hit=(x,z,w,d)=>boxDepth(p,x,z,w,d)>0;
  if(pz< -2||pz+p.Z>86.85||Math.abs(px)+p.X>11.34)return false;
  if(driving&&opening<.91&&pz+p.Z>2.8&&pz>z)return false;
  for(const side of [-1,1]){
    if(hit(side*3.15,7.5,.09,11.5)||hit(7.45+side*3.2,53,.09,8))return false;
  }
  if(pz<19&&Math.abs(px)>3.15||pz>45&&pz<61&&Math.abs(px-7.45)>3.2)return false;
  if(hit(-7.3,19,4.2,.11)||hit(7.3,19,4.2,.11)||hit(-3.58,45,7.92,.11)||
     hit(11.11,45,.365,.11)||hit(-3.55,61,8,.11)||hit(11.05,61,.4,.11))return false;
  if(pillars.some(([a,b])=>hit(a,b,.285,.285)))return false;
  if(slots.some(v=>v.occupied&&hit(v.x,v.z,.91,2.12)))return false;
  if(!driving&&ticket&&hit(ticket.x,ticket.z,body.halfWidth,body.halfLength))return false;
  return !levels.some(l=>hit(-8.40,l.z+24,.21,1.56));
 }
 const boom=model({T,materials},scene,'取票抬杆',p=>{p.box(2.5,0,0,5,.12,.09,'#ded6af');for(let j=0;j<6;j++)p.box(.4+j*.78,0,-.052,.26,.12,.01,'#aa5d48');});boom.position.set(-2.63,.94,2.9);
 function move(keys,dt){
  opening=Math.min(1,opening+dt*.85);boom.rotation.z=opening*1.48;
  if(assisted)return assist(dt);
  const f=+(keys.has('KeyW')||keys.has('ArrowUp'))-+(keys.has('KeyS')||keys.has('ArrowDown'));
  const side=+keys.has('KeyD')-+keys.has('KeyA'),turn=+(!driving&&keys.has('KeyQ')||keys.has('ArrowLeft'))-+(!driving&&keys.has('KeyE')||keys.has('ArrowRight'));
  let dx,dz;
  const lastHeading=heading;
  if(driving){
    wheelTurn+=(turn-side-wheelTurn)*Math.min(1,dt*9);
    const target=keys.has('Space')?0:f*(f>0?6.6:3.0);speed+=clamp(target-speed,-dt*8,dt*5.2);
    heading+=(turn-side)*speed*dt*.27;dx=Math.sin(heading)*speed*dt;dz=Math.cos(heading)*speed*dt;
  }else{heading+=turn*dt*1.7;const stride=dt*(keys.has('ShiftLeft')?4.1:2.85)/Math.max(1,Math.hypot(f,side));
    dx=(Math.sin(heading)*f-Math.cos(heading)*side)*stride;dz=(Math.cos(heading)*f+Math.sin(heading)*side)*stride;}
  if(clear(x+dx,z+dz)){x+=dx;z+=dz;}else if(!driving){if(clear(x+dx,z))x+=dx;if(clear(x,z+dz))z+=dz;}else{heading=lastHeading;speed=0;}
  if(driving){car.position.set(x,floorAt(z)+.09,z);car.rotation.set(0,heading,0);car.rotation.x=Math.atan2(floorAt(z-.5)-floorAt(z+.5),1)*Math.cos(heading);}
 }
 function drawMap(canvas){
  const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height,level=z>52?1:0,l=levels[level];
  g.fillStyle='#253432';g.fillRect(0,0,w,h);const sx=n=>w*(.5+n/28),sz=n=>h*(.88-(n-l.z+4)/39);
  g.fillStyle=l.color;g.fillRect(sx(-11.4),sz(l.z+26),sx(11.4)-sx(-11.4),sz(l.z)-sz(l.z+26));
  for(const v of slots.filter(v=>v.level===level)){g.fillStyle=v.id===ticket?.id?'#f3c05d':v.occupied?'#ac7770':'#b2d1ac';g.fillRect(sx(v.x-1.4),sz(v.z+2.7),w*.10,h*.12);}
  g.fillStyle='#e5e9df';g.font='bold '+Math.round(w*.072)+'px sans-serif';g.fillText(l.name+'　'+site.name,8,19);
  g.font=Math.round(w*.061)+'px sans-serif';g.fillText('客梯',sx(-9.2),sz(l.z+23.2));
  if(ticket)g.fillText('车位 '+ticket.id,8,h-7);
  g.fillStyle='#fff4b9';g.beginPath();g.arc(sx(x),Math.max(25,Math.min(h-14,sz(z))),4.2,0,Math.PI*2);g.fill();
 }
 function use(){
  const a=action();if(a==='驶出车库')return 'street';
  if(a==='停入车位'){const v=slotHere();ticket={x:v.x,z:v.z,id:v.id,level:v.level};lamps[slots.indexOf(v)].material.color.set('#d15e51');
    x=v.x;z=v.z;heading=0;car.position.set(x,floorAt(z)+.09,z);car.rotation.set(0,0,0);x+=(car.userData.collisionBody??defaultCarBody).halfWidth+.42;driving=false;speed=0;return 'park';}
  if(a==='取车'){const i=slots.findIndex(s=>s.id===ticket.id);lamps[i].material.color.set('#74d295');x=ticket.x;z=ticket.z;heading=0;driving=true;ticket=null;return 'drive';}
  if(a==='乘客梯进商场')return 'store';
 }
 return {scene,pose,action,use,move,drawMap,autoPark,
  get assisting(){return !!assisted;},cancel(){assisted=null;speed=0;},
  start(){materials.parkCars(scene,bays);assisted=null;x=z=heading=pitch=look=speed=opening=0;driving=true;ticket=null;slots.forEach((s,i)=>lamps[i].material.color.set(s.occupied?'#c85642':'#74d295'));scene.add(car);car.visible=true;},
  returnLift(){const l=levels[ticket.level];x=-7.48;z=l.z+24;heading=Math.atan2(ticket.x-x,ticket.z-z);pitch=look=0;driving=false;},
  orbit(dx,dy,center,inside=true){
    if(center){this.center();return;}
    if(!driving)heading-=dx*.005;
    else look=inside?clamp(look-dx*.005,-1.92,1.92):Math.atan2(Math.sin(look-dx*.005),Math.cos(look-dx*.005));
    pitch=clamp(pitch-dy*.003,driving?-1.12:-1.48353,driving?.98:1.48353);
  },
  recover(dt){look*=Math.exp(-3.4*dt);pitch*=Math.exp(-2*dt);},
  center(){look=pitch=0;},
  render(renderer,aspect,inside=true,zoom=1){
    const follow=driving&&!inside;
    const a=heading+(driving?look:0),y=floorAt(z)+(follow?2.28:driving?1.31:1.55),off=driving?.12:0;
    camera.position.set(x+Math.sin(heading)*off,y,z+Math.cos(heading)*off);
    camera.lookAt(camera.position.x+Math.sin(a)*8,y+Math.tan(pitch)*8+(driving?(floorAt(z+4*Math.cos(a))-floorAt(z))*1.3:0),camera.position.z+Math.cos(a)*8);
    if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
    if(follow){
      const reach=Math.max(3.3,4.6*zoom),sn=Math.sin(a),cs=Math.cos(a);
      let dist=0;
      while(dist<reach){
        const step=Math.min(reach,dist+.21);
        if(!clear(x-sn*step,z-cs*step,a,true))break;
        dist=step;
      }
      const cx=x-sn*dist,cz=z-cs*dist;
      camera.position.set(cx,floorAt(cz)+clamp(2.28-pitch,1.08,2.78),cz);
      camera.lookAt(x+sn*3.2,floorAt(z)+.82+Math.tan(pitch*.8)*3.2,z+cs*3.2);
    }
    car.visible=!driving||follow;renderer.render(scene,camera);car.visible=true;
  }};
}
export function garageRoom(T,m,site,car){return createRoom(T,m,site,car);}
export function storeLiftMarker(T,m,parent,x,z){
 const k=landmarkKit(T,m,parent,()=>0);
 k.box(x,1.35,z,1.8,2.7,.26,'#697d77');for(const s of [-1,1])k.box(x+s*.40,1.08,z+.144,.78,2.14,.033,'#a1b1ac');
 k.face(x,2.36,z+.15,1.61,.42,sign('停车场 ↓','B1　/　B2　客梯','#45665e'),0,true,256);k.finish();
}
