import {walk,seatActor} from '../gameplay/daily-life.js';

// Block camera travel against the room's solid wall panels. Keep a spatial
// index in mesh-local space so lifts, coaches and moving floors can translate.
function wallIndex(T){
 const cache=new WeakMap(),pose=new T.Matrix4(),inv=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3();
 const cell=x=>Math.floor(x/4),key=(i,j)=>i*65536+j;
 function panels(mesh){
  let index=cache.get(mesh);
  if(index&&index.count===mesh.count&&index.version===mesh.instanceMatrix.version)return index.cells;
  const cells=new Map();
  for(let n=0;n<mesh.count;n++){
   mesh.getMatrixAt(n,pose);
   const e=pose.elements;
   const width=Math.hypot(e[0],e[2]),depth=Math.hypot(e[8],e[10]);
   if(Math.max(width,depth)<.46||Math.abs(e[5])<.66&&Math.min(width,depth)<1.1)continue;
   const x=e[12],z=e[14],w=(Math.abs(e[0])+Math.abs(e[8]))*.5,d=(Math.abs(e[2])+Math.abs(e[10]))*.5;
   if(w+d>280||!Number.isFinite(x+z+w+d)||!pose.determinant())continue;
   const m=pose.clone().invert();
   for(let i=cell(x-w-.1);i<=cell(x+w+.1);i++)for(let j=cell(z-d-.1);j<=cell(z+d+.1);j++){
    const id=key(i,j);if(!cells.has(id))cells.set(id,[]);cells.get(id).push(m);
   }
  }
  cache.set(mesh,{cells,count:mesh.count,version:mesh.instanceMatrix.version});return cells;
 }
 function intersect(m,start,end,box){
  a.copy(start).applyMatrix4(m);b.copy(end).applyMatrix4(m).sub(a);
  let enter=0,leave=1;
  for(const k of ['x','y','z']){
   const low=box?.min[k]??-.5,high=box?.max[k]??.5;
   if(Math.abs(b[k])<1e-6){if(a[k]<low||a[k]>high)return 1;continue;}
   const u=(low-a[k])/b[k],v=(high-a[k])/b[k];
   enter=Math.max(enter,Math.min(u,v));leave=Math.min(leave,Math.max(u,v));
   if(enter>leave)return 1;
  }
  return enter>0?enter:1;
 }
 const start=new T.Vector3(),end=new T.Vector3();
 return (scene,eye,back)=>{
  let ratio=1;
  scene.updateMatrixWorld();
  scene.traverseVisible(mesh=>{
   if(!mesh.isMesh||mesh.geometry.type!=='BoxGeometry'||mesh.material.transparent&&mesh.material.opacity<.65)return;
   inv.copy(mesh.matrixWorld).invert();
   if(!mesh.isInstancedMesh){
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    ratio=Math.min(ratio,intersect(inv,eye,back,mesh.geometry.boundingBox));return;
   }
   const cells=panels(mesh);
   if(!cells.size)return;
   start.copy(eye).applyMatrix4(inv);end.copy(back).applyMatrix4(inv);
   const i0=cell(Math.min(start.x,end.x)),j0=cell(Math.min(start.z,end.z));
   const i1=cell(Math.max(start.x,end.x)),j1=cell(Math.max(start.z,end.z));
   if(i1-i0>20||j1-j0>20)return;
   for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
    const walls=cells.get(key(i,j));if(!walls)continue;
    for(const wall of walls)ratio=Math.min(ratio,intersect(wall,start,end));
   }
  });
  return ratio;
 };
}

// Apply after the ordinary walking/seating pose. The animated legs keep their
// heading; only the neck and shoulders share the turn. Fade the twist when
// the camera goes behind the back instead of snapping across the ±PI seam.
export function aimPlayer(rig,angle,pitch,hideHead=false){
 const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
 const neck=Math.PI/3,limit=Math.PI/2,clamp=(v,r)=>Math.max(-r,Math.min(r,v));
 const twist=clamp(turn,limit)*Math.min(1,Math.max(0,(Math.PI-Math.abs(turn))/.8));
 const head=clamp(twist,neck);
 rig.torso.rotation.y+=twist-head;
 // The eye is already at the face. Avoid bending the shoulders into it.
 if(hideHead)rig.torso.rotation.x=-.095;
 else rig.torso.rotation.x-=clamp(pitch*.23,.22);
 rig.head.rotation.y=head+rig.head.rotation.y*.24;
 rig.head.rotation.x-=clamp(pitch*.73,.76);
 // Collapse the player's own head around its neck for downward first person.
 // The geometry and materials remain shared with the other residents.
 rig.head.scale.setScalar(hideHead?.0001:1);
}

// Place only the visible mesh behind the eye. Do not move the camera,
// contact capsule or gait sampler towards a wall to reveal the shoes.
export function eyeBody(group,heading,seated=false){
 const back=seated?.17:.245;
 group.position.x-=Math.sin(heading)*back;
 group.position.z-=Math.cos(heading)*back;
}

// The original eye is the interaction and movement reference. Offset only
// for the main draw, never for a reflection, a security camera or a minimap.
export function indoorView(T,makePerson){
 const limit=wallIndex(T),eye=new T.Vector3(),back=new T.Vector3(),dir=new T.Vector3(),rotation=new T.Object3D().quaternion;
 let person,style,lastRoom,prevX,prevZ,lastTime,dist=0,bodyYaw=0;
 return function draw(render,scene,camera,opts){
  const {time,seated,height,stadium,first,look}=opts;
  eye.copy(camera.position);rotation.copy(camera.quaternion);camera.getWorldDirection(dir);
  const base=Math.atan2(dir.x,dir.z),yaw=base+look.pan,x=eye.x,z=eye.z,floor=eye.y-height;
  const pitch=Math.max(-1.48353,Math.min(1.48353,Math.asin(Math.max(-1,Math.min(1,dir.y)))+look.nod));
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  const changed=lastRoom!==scene.id||time-lastTime>.36||Math.hypot(x-prevX,z-prevZ)>3;
  const moving=!changed&&Math.hypot(x-prevX,z-prevZ)>.001;
  const dt=changed?0:Math.max(0,time-lastTime);
  const delta=Math.atan2(Math.sin(base-bodyYaw),Math.cos(base-bodyYaw));
  if(changed||moving)bodyYaw=base;
  else if(!seated&&!look.free&&Math.abs(delta)>Math.PI/2)bodyYaw+=delta*(1-Math.exp(-9*dt));
  lastRoom=scene.id;prevX=x;prevZ=z;lastTime=time;
  const body=!first||pitch<-.50;
  // Lower only the rendered view. Keep the original eye for interactions and restore it after drawing.
  // A seated reader's compact book view uses the existing interaction eye
  // only for this first-person draw; the room scopes the opt-in to that frame.
  const playerEye=first&&seated&&camera.userData.portraitReadingEye===true?eye.y:floor+(seated?1.01:1.10);
  if(first&&!look.free&&!body){
    camera.position.y=playerEye;
    try{return render(scene,camera);}
    finally{camera.position.copy(eye);camera.updateMatrixWorld();}
  }
  if(body&&(!person||style!==opts.style)){
   person?.group.userData.releaseBones?.();style=opts.style;person=makePerson(style,false,'player');
   person.group.scale.setScalar(.70);
   person.group.name='室内玩家';
  }
  if(body){
   if(seated)seatActor(person,time,x,z,bodyYaw,floor+.47-.878*(person.stride??1)*person.group.scale.y);
   else{
    const tight=camera.userData.tightStride||camera.userData.legroom?.(x,z)===false;
    walk(person,time,x,floor,z,bodyYaw,moving?1:0,tight?.25:1);
   }
   if(first)eyeBody(person.group,bodyYaw,seated);
   aimPlayer(person.rig,yaw-bodyYaw,pitch,first);
  }
  if(first){
   camera.position.y=playerEye;
   camera.lookAt(x+dx,playerEye+Math.tan(pitch),z+dz);
  }else{
  const reach=(seated?1.84:2.54)*look.zoom*Math.cos(pitch*.76);
  const lift=Math.max(.40-height,.48-Math.sin(pitch)*1.23*look.zoom);
  back.set(x-dx*reach-dz*.24,eye.y+lift,z-dz*reach+dx*.24);
  const safe=stadium?1:limit(scene,eye,back);
  // A minimum follow distance can put the eye beyond a nearby wall.
  const target=Math.max(0,safe-(safe<1?.075:0));
  dist=changed?target:Math.min(target,dist+dt*2.2);
  camera.position.copy(eye).lerp(back,dist);
  // When backed against a doorway, look over the shoulder.
  const close=Math.max(0,1-dist/.48);
  if(close>0){
   camera.position.y+=close*.88;
   // The higher diagonal may now meet an overhead cabinet or lintel.
   const raised=limit(scene,eye,camera.position);
   if(raised<1)camera.position.lerp(eye,Math.min(1,1-raised+.085));
  }
  const lead=.32+dist*1.34+close*.92;
  camera.lookAt(x+dx*lead,playerEye-.19+Math.tan(pitch*.83)*lead,z+dz*lead);
  }
  if(body)scene.add(person.group);
  try{return render(scene,camera);}
  finally{
   if(body)scene.remove(person.group);camera.position.copy(eye);camera.quaternion.copy(rotation);camera.updateMatrixWorld();
  }
 };
}
