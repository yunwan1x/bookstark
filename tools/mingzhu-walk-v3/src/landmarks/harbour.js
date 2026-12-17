import {landmarkKit} from './landmark-kit.js';
import {container} from '../transit/rolling-stock.js';
import {pivot,panel,hubVehicle,hubFinish,linePose,cloud,steel,rubber,charcoal,ocean} from './hub-kit.js';
import {vessel} from '../vehicles/ship-model.js';
import {waterService} from '../world/transport-profiles.js';
import {interiorFinish} from '../buildings/interior-finishes.js';
import {randomStream} from '../core/city-simulation.js';
import {ringMesh} from './swan/swan-lake.js';
import {openWater} from '../environment/water-surface.js';
import {chooseTree} from '../environment/trees.js';
import {rideWindow} from '../transit/ride-window.js';
const pi=Math.PI,red='#c84a30',gold='#efbb43';
function gantry(ctx,parent,z,i,paihe){
 const {T,materials}=ctx,g=pivot(T,parent,'岸桥 '+(i+1),0,0,z),k=landmarkKit(T,materials,g,()=>0);
 const tint=paihe?'#c32b29':i%3===1?'#da5522':'#e57023';
 for(const a of [-1,1])for(const x of [4,24]){
  k.box(x,1.14,a*6,2.44,1.36,5.27,rubber);
  k.rod(x,1.36,a*6,x,19.8,a*2.44,1.47,tint);
  k.rod(x,4.44,a*5.5,28-x,19.2,a*2.55,.68,tint);
 }
 for(const a of [-1,1]){
  k.box(1,20,a*2.1,71,2.11,1.51,tint);
  k.box(1,21.13,a*2.1,71,.21,1.73,cloud);
  k.rod(5,19,a*2.2,6,35,a*2.2,1.34,tint);
  for(const x of [-34,-17,27])k.rod(6,34.6,a*2.2,x,21,a*2.2,.18,steel);
 }
 k.box(6,34.92,0,2.41,.75,6,tint);
 k.box(28,23,0,8,4,6,cloud);
 k.box(1.43,16,3.32,3,3.44,3.18,gold);
 k.finishBox(hubFinish(T,'glass'),1.43,16.51,3.32,3.12,1.69,3.25,cloud);
 k.face(-19,19.95,-2.89,9.46,1.53,panel('港务   '+(i+1).toString().padStart(2,'0'),'',tint),pi,true,320);
 for(const a of [-1,1]){
  for(let j=0;j<12;j++){
   const q=-31+j*5.13;
   k.rod(q,18.88,a*2.7,q+4.98,20.88,a*2.7,.126,cloud);
   k.box(q,21.64,a*2.786,.117,.935,.117,steel);
  }
  k.box(-1.07,22.11,a*2.786,66.31,.086,.071,steel);
  k.cyl(6,35.49,a*2.107,.32,.273,.32,'#ffb33d');
 }
 for(let j=0;j<26;j++)k.box(24.93-j*.17,2.11+j*.661,5.874-j*.128,.726,.114,.658,steel);
 k.finish();
 const trolley=pivot(T,g,'吊具小车'),body=landmarkKit(T,materials,trolley,()=>0);
 body.box(0,0,0,3.75,1.15,5.64,charcoal);body.finish();
 const spread=pivot(T,trolley,'吊具'),load=landmarkKit(T,materials,spread,()=>0);
 load.box(0,0,0,2.64,.45,6.2,gold);
 if(i%2===0)container(load,i,0,-2.77,0);
 load.finish();
 const ropes=pivot(T,trolley,'钢索'),lines=landmarkKit(T,materials,ropes,()=>0);
 for(const x of [-1,1])for(const d of [-2.38,2.38])lines.box(x,-.5,d,.061,1,.061,rubber);
 lines.finish();
 return time=>{
  const a=time*.19+i*2.76;
  trolley.position.set(3+17*Math.sin(a),18.66,0);
  const drop=4.8+7.88*Math.sin(a)**6;ropes.scale.y=drop;spread.position.y=-drop;
 };
}
export function waterSites(ctx,data,ground){
 const sites=[];
 function footprint(label,ring,group,build,opts={}){
  const X=ring.map(p=>p[0]),Z=ring.map(p=>p[1]),x=(Math.max(...X)+Math.min(...X))*.5,z=(Math.max(...Z)+Math.min(...Z))*.5;
  const range=Math.hypot(Math.max(...X)-x,Math.max(...Z)-z);
  sites.push({key:group+sites.length,group,name:label,ring,x,z,range,build,...opts});
 }
 for(const [name,type,ring,holes]of data.water){
  footprint(name||'水面',ring,'water',waterBody,{holes,type,airRange:name?1950:610,streetRange:name?780:330});
 }
 for(const [id,line]of data.piers)footprint('栈桥',line,'pier',pier);
 for(const ring of data.islands){
  footprint('湖心岛',ring,'island',islet);
  const s=sites.at(-1),r=randomStream(s.key);
  for(let j=0;j<Math.min(116,s.range*.42);j++){
   const [a,b]=ring[Math.floor(r()*(ring.length-1))],x=a*.62+s.x*.38,z=b*.62+s.z*.38;
   if(inside(ring,x,z)&&!ctx.materials.treeCover.nearPlant(x,z,3))ctx.materials.treeCover.add(x,ground(x,z)+.096,z,4+r()*7,chooseTree('shore',r()),r()*927);
  }
 }
 for(const row of data.docks){
  const [x,z,yaw]=row.center,si=Math.sin(yaw),co=Math.cos(yaw);
  const at=(u,v)=>[x+co*u+si*v,z-si*u+co*v];
  const ship=!!row.freight,door=[...at(ship?10:6.6,0),yaw-pi/2];
  sites.push({...row,x,z,yaw,at,ship,door,group:'port',range:ship?488:110,airRange:ship?2360:722,
   title:row.name+(ship?' · '+row.river+' · 港区巡游':' · 环湖航线'),build:port,enter:rideWindow});
 }
 return sites;
}
function inside(ring,x,z){
 let on=false;
 for(let i=1;i<ring.length;i++){
  const [a,b]=ring[i-1],[u,v]=ring[i];
  if((b>z)!==(v>z)&&x<a+(u-a)*(z-b)/(v-b))on=!on;
 }
 return on;
}
// The base elevation raster uses 75 m cells and clamps at the edge of
// the original 6 km square. A single triangle spanning several rows can
// otherwise put one end of a barge under water. Clip to the same grid.
// Splitting triangles preserves shoreline holes and keeps shared edges aligned.
function waterMesh(T,outer,holes,ground){
 const g=ringMesh(T,outer,holes,()=>0),p=g.attributes.position;
 const coords=g.index.array,vertices=[],index=[],seen=new Map();
 function emit(loop){
  const ids=loop.map(([a,b])=>{
   const x=Math.fround(a),z=Math.fround(b),key=x+','+z;
   if(!seen.has(key)){
    seen.set(key,vertices.length/3);vertices.push(x,ground(x,z)+.082,z);
   }
   return seen.get(key);
  });
  for(let j=2;j<ids.length;j++)index.push(ids[0],ids[j-1],ids[j]);
 }
 function split(loop,axis){
  if(axis>1){emit(loop);return;}
  let min=Infinity,max=-Infinity;
  for(const q of loop){min=Math.min(min,q[axis]);max=Math.max(max,q[axis]);}
  const last=Math.min(3000,max-.0001);
  for(let v=Math.max(-3000,75*(Math.floor(min/75)+1));v<last;v+=75){
   const a=[],b=[];let prev=loop.at(-1);
   for(const cur of loop){
    const i=prev[axis]-v,j=cur[axis]-v;
    if(i*j<0){
     const t=i/(i-j),hit=prev.map((x,m)=>m===axis?v:x+t*(cur[m]-x));
     a.push(hit);b.push(hit);
    }
    if(j<=0)a.push(cur);
    if(j>=0)b.push(cur);
    prev=cur;
   }
   if(a.length>2)split(a,axis+1);
   loop=b;
  }
  if(loop.length>2)split(loop,axis+1);
 }
 const at=i=>[p.getX(i),p.getZ(i)];
 for(let i=0;i<coords.length;i+=3)split([at(coords[i]),at(coords[i+1]),at(coords[i+2])],0);
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(index);g.computeVertexNormals();return g;
}
function waterBody({T},root,s,ground){
 const level=ground(s.x,s.z)-.12;
 let animate,mesh;
 if(s.range>116){
  animate=openWater(T,root,{outer:s.ring,islands:s.holes},(t,r,h)=>waterMesh(t,r,h,ground),{level,name:s.name,palette:'park'});
  mesh=animate.surfaces[0].water;
 }else{
  mesh=new T.Mesh(ringMesh(T,s.ring,s.holes,(x,z)=>ground(x,z)+.081),new T.MeshStandardMaterial({color:s.type==='pond'?0x497769:0x3d6979,roughness:.37,side:T.DoubleSide}));
  root.add(mesh);
 }
 mesh.userData.surveyOwned=true;
 return {update(t){animate?.(t,0,0);},dispose(){mesh.material.uniforms?.shoreField.value.dispose();},
  blocked(x,z){return s.range>18&&inside(s.ring,x,z)&&!s.holes.some(h=>inside(h,x,z));}};
}
function pier({T,materials},root,s,ground){
 const k=landmarkKit(T,materials,root,ground),r=s.ring;
 if(r.length>3&&r[0][0]===r.at(-1)[0]&&r[0][1]===r.at(-1)[1]){
  const mesh=new T.Mesh(ringMesh(T,r,[],(x,z)=>ground(x,z)+.24),new T.MeshStandardMaterial({color:0x90684e,side:T.DoubleSide}));
  mesh.userData.surveyOwned=true;root.add(mesh);
 }
 for(let i=1;i<r.length;i++){
  const [x,z]=r[i-1],[u,v]=r[i],l=Math.hypot(x-u,z-v);
  k.box((x+u)/2,.12,(z+v)/2,r.length===2?2.41:.19,.28,l,'#906746',Math.atan2(u-x,v-z));
  k.cyl(x,.04,z,.38,1.21,.38,rubber);
 }
 k.finish();return {};
}
function islet({T,materials},root,s,ground){
 const mesh=new T.Mesh(ringMesh(T,s.ring,[],(x,z)=>ground(x,z)+.17),new T.MeshStandardMaterial({color:0x708d53,side:T.DoubleSide}));mesh.userData.surveyOwned=true;root.add(mesh);
 const k=landmarkKit(T,materials,root,ground);
 for(const [i,[x,z]] of s.ring.entries())if(i%2===0)k.leaves(x,.41,z,2.74,1.26,i*.23);
 k.finish();return {};
}
function port(ctx,parent,s,ground){
 const {T,materials}=ctx,{ship,off}=s,y=ground(s.x,s.z);
 const root=pivot(T,parent,s.name,s.x,y,s.z,s.yaw),k=landmarkKit(T,materials,root,()=>0);
 const route=linePose(s.cruise),glass=hubFinish(T,'glass'),rng=randomStream(s.key);
 const cranes=[],vehicles=[];
 let channel,barge,tug,travel=false;
 if(ship){
  const length=Math.min(s.width,587);
  k.finishBox(hubFinish(T,'deck'),63,-.42,0,126,1.03,length,cloud);
  k.box(.14,.17,0,.8,.67,length,'#8f9186');
  for(const x of [4,24])k.box(x,.155,0,.13,.095,length,rubber);
  for(let i=-26;i<=26;i++){
   k.box(.16,.54,i*10.75,.92,.076,5.38,gold);
   k.cyl(-.41,.15,i*10.75,1.73,1,1.73,rubber,0,pi/2);
   k.box(34,.14,i*10.75,.18,.044,4.86,cloud);
  }
  for(const z of [-204,-105,96,209]){
   cranes.push(gantry(ctx,root,z,cranes.length,s.key==='portPaihe'));
   const moored=vessel(ctx,root,'barge',s.key+z);moored.position.set(-off-13,-.12,z);
  }
  for(let i=0;i<12;i++)for(let j=-18;j<=18;j++){
   if(Math.abs(j)%7<2||i%4===3)continue;
   const levels=Math.floor(4*rng());
   for(let h=0;h<levels;h++)container(k,Math.floor(18*rng()),45+i*5.18,h*2.56+.13,j*13.35);
  }
  for(const sign of [-1,1]){
   const z=sign*112;
   k.box(139,7,z,47,14,161,'#afa9a1');
   for(let j=-3;j<=3;j++){
    k.finishBox(glass,115,10,z+j*20,1.23,2.6,18.66,steel);
    k.box(115,3,z+j*20,1.14,6,11.65,red);
   }
   k.finishBox(hubFinish(T,'alloy'),139,14.2,z,51,.76,163,steel);
  }
  yardEquipment(T,k,s);
  channel=linePose(s.freight);
  barge=vessel(ctx,parent,'barge',s.key);tug=vessel(ctx,parent,'tug',s.key);
  const paths=linePose([[29,-254],[29,254],[35,265],[106,265],[112,254],[112,-254],[106,-265],[35,-265]],true);
  for(let i=0;i<9;i++)vehicles.push({body:hubVehicle(ctx,root,i%4===0?'fork':i%3?'freight':'van',s.id+i),i,paths});
 }else{
  boardingPier(T,k,s);
  k.finishBox(interiorFinish(T,'wood'),0,-.02,0,21,.27,16,'#ba9567');
  k.finishBox(interiorFinish(T,'wood'),-(off-4)*.5,.16,0,off-4,.27,3.55,'#947350');
  for(let i=0;i<off-4;i++){
   k.box(-i,.302,0,.044,.034,3.53,'#5b4f3c');
   if(i%3===0)for(const a of [-1,1])k.cyl(-i,.32,1.69*a,.095,1.91,.095,steel);
  }
  for(const a of [-1,1])k.box(-(off-4)*.5,1.21,1.69*a,off-4,.098,.09,cloud);
  k.box(-off+4.16,.13,0,2.22,.31,14.3,'#916a4b');
  for(const a of [-1,1])k.bench(4,a*5.6,3.42,-pi/2);
 }
 for(const a of [-1,1])k.cyl(2,2.24,a*3.58,.19,4.53,.19,steel);
 k.box(2,4.52,0,4.35,.28,8.16,ship?ocean:'#3d7198');
 k.face(4.11,3.79,0,7.9,1.14,panel(s.name,ship?'港务交通艇  ·  '+s.river:'水上游览   ·   游船登船处',ship?ocean:'#215450'),pi/2,true,512);
 k.finish();
 const launch=vessel(ctx,parent,waterService(s),s.key);
 const position=(obj,path,d,reverse,t)=>{
  const a=path.at(d,2.5),yaw=a.heading+(reverse?pi:0);
  const half=obj.userData.length*.414,dx=half*Math.sin(yaw),dz=half*Math.cos(yaw);
  const bow=ground(a.x+dx,a.z+dz),stern=ground(a.x-dx,a.z-dz);
  const h=ground(a.x,a.z)+.082+.037*Math.sin(t*1.93);
  const trim=-Math.atan2(bow-stern,2*half);
  obj.position.set(a.x,h,a.z);obj.rotation.set(trim+.264/half*Math.sin(t*1.12),yaw,.019*Math.cos(t*1.1),'YXZ');
  return {x:a.x,y:h,z:a.z,yaw};
 };
 function sail(t){
  const end=route.length*(ship?2:1),speed=ship?9.4:6.13;
  const d=Math.min(end,Math.max(0,t-1.7)*speed),reverse=d>route.length;
  const pose=position(launch,route,reverse?end-d:d,reverse,t);
  return {...pose,eye:launch.userData.eye,complete:d>=end};
 }
 return {update(t){
   for(const move of cranes)move(t);
   for(const {body,i,paths}of vehicles){
    const q=paths.at(t*5.1+i*136);
    body.position.set(q.x,.15,q.z);body.rotation.y=q.heading;
   }
   if(barge){
    const d=t*3.84%channel.length;
    position(barge,channel,d,false,t);position(tug,channel,d-47,false,t);
    barge.visible=d>26&&d<channel.length-26;tug.visible=d>56;
   }
   if(!travel)sail(0);
  },trip(){travel=true;return {name:(ship?s.river:s.name.split(' · ')[0])+' · '+launch.userData.variant,exit:'返回码头',
   at:sail,end(){travel=false;sail(0);}};},cranes,vehicles,route,launch,barge,tug};
}
function yardEquipment(T,k,s){
 const pai=s.key==='portPaihe',color=pai?'#c6312a':'#ed8024',roof=pai?'#b6c9de':'#4579ac';
 // Runways straddle the container rows with room under the crossbeam for three boxes.
 for(const x of [41,61.7,82.4,103.1])k.box(x,.171,0,.193,.092,505,'#49545a');
 for(const [i,z] of (pai?[-137,-47,58,148]:[-115,94,177]).entries()){
  const x=[51.35,72.05,92.75][i%3],h=pai?13.8:11.47;
  for(const a of [-1,1]){
   const u=x+a*10.35;
   k.box(u,1.28,z,1,.893,11.31,color);
   for(const b of [-1,1]){
    k.box(u,.716,z+b*4.4,1.289,.93,2.22,rubber);
    k.rod(u,1.71,z+b*4.39,u,h,z+b*1.88,1.15,color);
    k.rod(u,h*.612,z+b*2.86,x+a*6.3,h,z+b*1.881,.492,color);
   }
   k.box(x,h,z+a*1.86,29.31,1.66,1.13,color);
   k.box(x,h+.924,z+a*1.86,29.42,.244,1.35,steel);
  }
  k.box(x-3,h+1.46,z,5.88,1.24,5.43,cloud);
  k.finishBox(hubFinish(T,'window'),x-8,h-1.521,z,1.86,1.58,2.139,'#365267');
  k.face(x,h,z+2.452,12.8,1.13,panel((pai?'派河港':'合肥港')+'     '+(i+1).toString().padStart(2,'0'),'',color),0,true,384);
 }
 for(const a of [-1,1]){
  for(const b of [-1,1])k.box(139+11.93*b,15.34,a*112,24.44,.43,161.24,roof,0,0,-.087*b);
  for(let j=-2;j<=2;j++){
   const x=38,z=(j+2.49)*51*a;
   k.cyl(x,12.24,z,.285,24.47,.596,steel);
   k.box(x,24.44,z,4.35,.29,1.32,steel);
   for(let i=-1;i<=1;i++)k.box(x+i*1.51,24.14,z,1.19,.33,1.04,'#fff0ca');
  }
 }
}
function boardingPier(T,k,s){
 const x=-s.off+7.9;
 for(const a of [-1,1]){
  k.cyl(x,2.231,a*1.57,.112,4.32,.112,ocean);
  k.box(-s.off+3.92,.296,a*5.12,1.43,.11,4.07,steel);
  for(let j=-1;j<=1;j++)k.cyl(-s.off+3.83,.674,a*4.86+j*1.81,.139,.796,.139,ironPier);
  for(let i=0;i<3;i++)k.box(-4+i*2.26,.645,a*1.194,1.626,.057,.418,'#754732');
 }
 k.box(x,4.33,0,.161,.153,3.431,ocean);
 k.face(x+.039,3.61,0,3.04,.69,panel('游船登船口','BOARDING   ·   '+s.key.slice(8),'#416989'),pi/2,true,320);
 for(let i=-2;i<=2;i++){
  const h=5.7-.243*Math.abs(i);
  k.cyl(x,h*.5,i*.717,.041,h,.041,steel);
  k.box(x,h-.351,i*.717+.192,.035,.523,.385,[red,gold,red,'#2589b7','#c9476e'][i+2],.29);
 }
}
const ironPier='#535961';
