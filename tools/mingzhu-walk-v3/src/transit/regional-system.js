import {parkSites} from '../world/regional-park.js';
import {waterSites} from '../landmarks/harbour.js';
import {railwaySites} from './regional-rail.js';
import {pivot} from '../landmarks/hub-kit.js';
import {textureImage} from '../rendering/texture-image.js';

const dist=(s,x,z)=>Math.hypot(s.x-x,s.z-z);
function underlay(T,world,ground,transport){
 // Outer stations and ports can lie outside the original walking terrain.
 // Project the same 30 km image and metre coordinates as the aircraft.
 const layer=pivot(T,world,'外围站区 · 地表');
 const image=textureImage(),map=new T.CanvasTexture(image);
 map.colorSpace=T.SRGBColorSpace;
 const mat=new T.MeshStandardMaterial({color:0x859472,roughness:1});
 image.onload=()=>{map.needsUpdate=true;mat.color.set(0xbfbfbf);mat.map=map;mat.needsUpdate=true;};
 image.src=new URL('./assets/hefei-sentinel.webp',import.meta.url).href;
 // Clip only the sloping portals. A full-depth tunnel has its own ceiling
 // below intact surface streets. The mask follows the same projected vertices.
 const portals=[];
 for(const [id,,,w,,line] of transport.decks)if(transport.access[id]?.tunnel==='yes'){
  for(let i=1;i<line.length;i++){
   const [x,z,y]=line[i-1],[X,Z,Y]=line[i];
   if((y+Y)/2> -5.2)portals.push([x,z,X,Z,w]);
  }
 }
 const mask=document.createElement('canvas');mask.width=mask.height=1024;
 const g=mask.getContext('2d'),clip=new T.CanvasTexture(mask),centre=new T.Vector2();
 clip.generateMipmaps=false;clip.minFilter=T.LinearFilter;
 mat.customProgramCacheKey=()=>'hefei-ground-portals';
 mat.onBeforeCompile=shader=>{
  shader.uniforms.portalClip={value:clip};shader.uniforms.portalOrigin={value:centre};
  shader.vertexShader='varying vec2 portalPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nportalPosition=(modelMatrix*vec4(position,1.)).xz;');
  shader.fragmentShader='varying vec2 portalPosition; uniform sampler2D portalClip; uniform vec2 portalOrigin;\n'+
   shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec2 pixel=.5+(portalPosition-portalOrigin)*vec2(1.,-1.)/1024.; if(texture2D(portalClip,pixel).r>.5)discard;');
 };
 function openings(x,z){
  centre.set(x,z);g.fillStyle='#000';g.fillRect(0,0,1024,1024);
  g.strokeStyle='#fff';g.lineCap='round';
  for(const [a,b,c,d,w] of portals){
   if(Math.abs(a-x)>506||Math.abs(b-z)>506)continue;
   g.beginPath();g.moveTo(a-x+512,b-z+512);g.lineTo(c-x+512,d-z+512);
   g.lineWidth=w+.15;g.stroke();
  }
  g.fillRect(0,0,1,1024);g.fillRect(1023,0,1,1024);g.fillRect(0,0,1024,1);g.fillRect(0,1023,1024,1);
  clip.needsUpdate=true;
 }
 const geo=new T.PlaneGeometry(4800,4800,160,160).rotateX(-Math.PI/2);
 const mesh=new T.Mesh(geo,mat);mesh.renderOrder=-40;layer.add(mesh);
 let X=Infinity,Z=Infinity;
 return {layer,update(x,z){
  if(Math.hypot(x-X,z-Z)<220)return;
  X=Math.round(x/30)*30;Z=Math.round(z/30)*30;openings(X,Z);
  const p=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<p.count;i++){
   const u=X+p.getX(i),v=Z+p.getZ(i);
   p.setY(i,ground(u,v)-.28);
   uv.setXY(i,(u+14002.63)/30000,1-(v+18837.09)/30000);
  }
  p.needsUpdate=uv.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere();
  mesh.position.set(X,0,Z);
 }};
}
function release(root){
 root.traverse(m=>{
  if(m.isInstancedMesh)m.dispose();
  if(m.userData.surveyOwned){m.geometry.dispose();m.material.dispose();}
  if(m.isMesh&&!m.isInstancedMesh&&m.material?.map?.isCanvasTexture&&m.material.toneMapped===false){
   m.material.map.dispose();m.material.dispose();
  }
 });
 root.removeFromParent();
}
export function regionalSystem(ctx,world,ground,data,transport,inCity){
 const root=pivot(ctx.T,world,'铁路、港口、湖岛与乐园');
 root.userData.infillTransit=true;
 const sites=[...railwaySites(data,transport.rail,ground),...waterSites(ctx,data,ground),...parkSites(ctx,data.parks,ground)];
 const views={},grid=new Map(),live=new Set(),cell=x=>Math.floor(x/320),key=(a,b)=>a*2048+b;
 const stats={sites:sites.length,platforms:0,entries:0,active:0};
 for(const s of sites){
  if(s.platforms)stats.platforms+=s.platforms.length;
  if(!s.door&&s.group!=='water'&&s.group!=='rail')continue;
  const range=s.range+9;
  for(let i=cell(s.x-range);i<=cell(s.x+range);i++)for(let j=cell(s.z-range);j<=cell(s.z+range);j++){
   const id=key(i,j);if(!grid.has(id))grid.set(id,[]);grid.get(id).push(s);
  }
  if(s.door){
   const [x,z,yaw]=s.door;
   s.entry={name:s.name,key:s.key,x,z,kind:'regional',exitYaw:yaw+Math.PI,site:s};stats.entries++;
   views[s.key]={label:s.title??s.name,pose:s.door,group:s.group};
  }
  s.actions=(s.entries??[]).map(([ride,title,u,v])=>{
   const key=s.key+'-'+ride,x=s.x+u,z=s.z+v;
   views[key]={label:s.name+' · '+title,pose:[x,z,0],group:s.group};stats.entries++;
   return {key,x,z,ride,name:title,site:s,kind:'regional',exitYaw:Math.PI};
  });
 }
 const around=(x,z)=>grid.get(key(cell(x),cell(z)))??[];
 function mount(s){
  if(!s.node){
   s.node=pivot(ctx.T,root,s.name??s.key);s.model=s.build(ctx,s.node,s,ground);
   live.add(s);
  }
  s.node.visible=true;
 }
 let lastX=Infinity,lastZ=Infinity,mode,queue=[],terrain,horizon;
 function update(x,z,t,flight=false){
  const range=flight?2460:940;
  if(!flight&&!inCity(x,z,420)){
   terrain??=underlay(ctx.T,world,ground,transport);
   terrain.layer.visible=true;terrain.update(x,z);
  }else if(terrain)terrain.layer.visible=false;
  // The 8.4 km distant skirt trends to zero height and would cover low
  // waterways. The detailed local terrain takes over outside street bounds.
  if(!flight){
   horizon??=world.children.find(m=>m.name==='外围远景地表');
   if(horizon)horizon.visible=!terrain?.layer.visible;
  }
  if(Math.hypot(x-lastX,z-lastZ)>56||flight!==mode){
   lastX=x;lastZ=z;mode=flight;queue=[];
   for(const s of sites){
    const d=dist(s,x,z)-s.range;
    s.distance=d;s.visible=!!s.use||d<Math.min(range,flight?s.airRange??range:s.streetRange??range);
    if(s.node){
     s.node.visible=s.visible;
     if(d>range+785&&!s.use){
      s.model.dispose?.();release(s.node);s.model=s.node=null;live.delete(s);
     }
    }else if(s.visible)queue.push(s);
   }
   queue.sort((a,b)=>b.distance-a.distance);
  }
  for(let i=0;i<(flight?3:2)&&queue.length;i++)mount(queue.pop());
  for(const s of live)if(s.node.visible)s.model.update?.(t,{x,z,flight,distance:s.distance});
  stats.active=live.size;
 }
 return {root,stats,views,sites,update,around,
  inside(x,z,r){return around(x,z).some(s=>s.door&&dist(s,x,z)<s.range-r);},
  blocked(x,z,vehicle){
   return around(x,z).some(s=>(s.group!=='water'||!inCity(x,z,0))&&s.model?.blocked?.(x,z,vehicle));
  },
  door(x,z){
   for(const s of around(x,z)){
    const ride=s.actions?.find(r=>Math.hypot(x-r.x,z-r.z)<3.64);if(ride)return ride;
    if(s.entry&&Math.hypot(x-s.entry.x,z-s.entry.z)<(s.radius??4.2))return s.entry;
   }
  },
  enter(entry,audio,windowFor){
   const s=entry.site;mount(s);s.use=true;
   const v=s.enter(ctx,entry,s,audio,windowFor),end=v.dispose;
   v.dispose=()=>{s.use=false;end?.();};return v;
  }};
}
