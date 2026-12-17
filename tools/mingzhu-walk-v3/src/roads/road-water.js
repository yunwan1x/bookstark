import {deckAt} from '../environment/bridge-weather.js';
const clamp=x=>Math.max(0,Math.min(1,x));
export const waterState={open:{value:0},shade:{value:0},rain:false,last:null,
 update(t,raining){const dt=this.last===null?0:Math.max(0,t-this.last);this.last=t;this.rain=raining;
  for(const [key,seconds] of [['open',46],['shade',159]]){const u=this[key];u.value=clamp(u.value+(raining?dt*.36:-dt/seconds));}}
};
export function roadWeather(ctx,scene,ground,audio,occluded){
 const {T,materials}=ctx,mesh=new T.InstancedMesh(materials.ball,new T.MeshBasicMaterial({color:'#adbfc0',transparent:true,opacity:.48,depthWrite:false}),60);
 mesh.frustumCulled=false;scene.add(mesh);const pose=new T.Object3D(),drops=[];let lastSpray=-1,nextProbe=0,blocked=false;
 function sound(x,z,y,yaw,traffic,t){
  let near=62,car=null;for(const {actor} of traffic){const p=actor.position;if(!p||!(p.speed>=1.5))continue;
   const distance=Math.hypot(p.x-x,p.z-z,(p.y-y)*1.5);if(distance<near){near=distance;car=p;}}
  if(!car){audio.streetSound(null);return;}
  if(t>=nextProbe){nextProbe=t+.27;
   blocked=occluded(x,y+1.45,z,car.x,car.y+.88,car.z);}
  const lateral=(-(car.x-x)*Math.cos(yaw)+(car.z-z)*Math.sin(yaw))/Math.max(1,near);
  audio.streetSound({pan:Math.max(-1,Math.min(1,lateral)),gain:(1-near/64)**1.5*Math.min(.21,.045+car.speed*.007)*(blocked?.28:1),
   hz:(blocked?350:940)+Math.min(440,car.speed*19)});
 }
 function splash(p,t){if(!p||!(p.speed>=2.4))return;
  const deck=deckAt(p.x,p.z,p.y,true),shade=deck&&deck.dist<deck.a.w+2.2&&p.y<deck.height-1.6;
  const wet=shade?waterState.shade.value*.61:waterState.open.value;
  const lay=Math.sin(p.x*1.092+Math.sin(p.z*.6888))*Math.sin(p.z*1.4952)*.32+Math.sin(p.x*.3192+p.z*.3948)*.37;
  if(wet<.13||lay<.05)return;
  const sn=Math.sin(p.heading),cs=Math.cos(p.heading);
  for(const side of [-1,1])for(let i=0;i<3;i++)drops.push({x:p.x+cs*side*1.05+sn*(i*.32-.5),z:p.z-sn*side*1.05+cs*(i*.32-.5),
   y:p.y+.085,t,dx:cs*side*(1.1+i*.61),dz:-sn*side*(1.1+i*.61),vy:1.5+i*.44});
 }
 return (x,z,y,yaw,t,traffic,bus,player,overview)=>{
  if(!overview)sound(x,z,y,yaw,traffic,t);else audio.streetSound(null);
  if(!overview&&waterState.shade.value>.08&&t-lastSpray>.16){
   lastSpray=t;if(player)splash(player,t);if(Math.hypot(bus.x-x,bus.z-z)<44)splash({...bus,y:bus.y??ground(bus.x,bus.z)},t);
   for(const {actor} of traffic){const p=actor.position;if(p&&Math.hypot(p.x-x,p.z-z)<29)splash(p,t);}
  }
  while(drops.length&&(t-drops[0].t>.58||drops.length>60))drops.shift();
  let count=0;for(const p of drops){const dt=t-p.t,h=p.vy*dt-5*dt*dt;if(h<0)continue;pose.position.set(p.x+p.dx*dt,p.y+h,p.z+p.dz*dt);pose.scale.set(.057,.035+.10*dt,.069);pose.updateMatrix();mesh.setMatrixAt(count++,pose.matrix);}
  mesh.count=count;mesh.visible=!overview&&count>0;mesh.instanceMatrix.needsUpdate=true;
 };
}
