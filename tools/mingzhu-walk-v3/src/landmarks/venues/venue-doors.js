import {venues,shopVisit} from './venue-room.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';

export function venueDoors(T,scene,places,shops,ground,materials,clear,arrivalClear){
 const gates=[],shopsByDoor=[],tiles=new Map(),destinations=new Map();
 const spatial=(x,z)=>Math.floor(x/16)+','+Math.floor(z/16);
 function index(e){const key=spatial(e.x,e.z);if(!tiles.has(key))tiles.set(key,[]);tiles.get(key).push(e);}
 function local(x,z,level,collect){const cx=Math.floor(x/16),cz=Math.floor(z/16);let best=null,score=Infinity;
  for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)for(const e of tiles.get(i+','+j)??[]){
   if(Math.abs(e.level-level)>.92)continue;
   const dx=x-e.x,dz=z-e.z,range=Math.hypot(dx,dz);if(range>2.55||!collect&&range>=score)continue;
   if(e.shop&&(dx*e.sin+dz*e.cos<-.24||Math.abs(dx*e.cos-dz*e.sin)>Math.max(.85,e.shop.doorWidth*.69)))continue;
   collect?.(e);if(range<score){best=e;score=range;}
  }return best;
 }
 function find(x,z,yaw,level,offsets,accept=clear){
  for(const r of offsets)for(const offset of [0,.42,-.42,.89,-.89,1.57,-1.57,Math.PI]){
   const a=yaw+offset,px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r;
   if(accept(px,pz,level))return [px,pz];}
 }
 function makeMarker(simulated=false){
  const root=new T.Group(),k=landmarkKit(T,materials,root,()=>0);
  k.box(0,.63,0,.10,1.25,.10,'#525f59');k.box(0,.1,0,.48,.19,.38,'#88887c');
  k.box(0,1.32,0,.77,.75,.094,'#53675f');
  k.face(0,1.32,.051,.74,.72,printBoard(simulated?
   {tag:'游戏场景',title:'改造方案',sub:'游戏入口 · 非现实导航',color:'#715036'}:
   {tag:'VISIT',title:'入口',sub:'入馆参观',color:'#32665a'}),0,true);
  k.finish();return root;
 }
 const markerRoot=makeMarker();
 for(const [outside,name,kind,title,subtitle,simulated=false] of venues){
  const p=places[outside];if(!p)continue;const [x,z,yaw,level=0]=p,dx=Math.sin(yaw),dz=Math.cos(yaw);
  const approach=find(x,z,yaw,level,[0,1,2,3.5,5,8,12]);if(!approach)continue;
  let far=2.1;for(let n=.65;n<=9;n+=.65)if(!clear(approach[0]+dx*n,approach[1]+dz*n,level)){far=Math.max(0,n-.85);break;}
  const dest=find(approach[0]+dx*far,approach[1]+dz*far,yaw,level,[0,.65,1.4])??approach;
  let [px,pz]=dest;const offsets=[1.30,1.92,.92,.44,2.23,0];
  let gatePos=find(px,pz,yaw+Math.PI,level,offsets,arrivalClear);
  if(!gatePos){[px,pz]=approach;gatePos=find(px,pz,yaw+Math.PI,level,offsets,arrivalClear);}
  if(!gatePos)continue;
  const entry={x:px,z:pz,level,yaw,exitYaw:yaw+Math.PI,key:'visit-'+outside,name,title,subtitle,kind,simulated,seed:gates.length};
  if(outside!=='swanTheatre'){
   const labelPos=find(px,pz,yaw+Math.PI*.5,level,[1.50,1.2,1.8,.75])??dest;
   const marker=simulated?makeMarker(true):markerRoot.clone();marker.rotation.y=yaw+Math.PI;marker.position.set(labelPos[0],ground(...labelPos)+level+.05,labelPos[1]);marker.visible=false;scene.add(marker);entry.marker=marker;
  }
  index(entry);gates.push(entry);destinations.set(entry.key,[gatePos[0],gatePos[1],Math.atan2(px-gatePos[0],pz-gatePos[1]),level]);
 }
 for(const shop of shops){
  const {cos,sin,doorSide}=shop,x=shop.x+cos*doorSide,z=shop.z-sin*doorSide,level=shop.base-ground(x,z);
  let arrival;
  for(const front of [1.42,1.82,.96,2.14,.62]){for(const side of [0,.35,-.35,.66,-.66]){
   const px=x+sin*front+cos*side,pz=z+cos*front-sin*side;if(clear(px,pz,level)){arrival=[px,pz,Math.atan2(x-px,z-pz),level];break;}}
   if(arrival)break;}
  if(!arrival)continue;
  const e=Object.assign(shopVisit(shop),{x,z,sin,cos,level,exitYaw:shop.yaw,arrival});index(e);shopsByDoor.push(e);
 }
 // At tight corners, stand on the correct side of the door before offering it as a destination.
 for(let i=shopsByDoor.length-1;i>=0;i--){
  const e=shopsByDoor[i];if(local(e.arrival[0],e.arrival[1],e.level)===e)continue;
  let found=false;
  for(const front of [.66,.91,1.23,1.73,2.03]){for(const side of [0,-.53,.53,-.72,.72]){
   const px=e.x+e.sin*front+e.cos*side,pz=e.z+e.cos*front-e.sin*side;
   if(clear(px,pz,e.level)&&local(px,pz,e.level)===e){e.arrival=[px,pz,Math.atan2(e.x-px,e.z-pz),e.level];found=true;break;}
  }if(found)break;}
  if(!found){const list=tiles.get(spatial(e.x,e.z));list.splice(list.indexOf(e),1);shopsByDoor.splice(i,1);}
 }
 const examples=[];
 for(const e of shopsByDoor)if(e.shop.publicRoom){examples.push(e);destinations.set('visit-'+e.key,e.arrival);}
 for(const id of [0,1,2,12,20,27,28,22,26,39]){const matches=shopsByDoor.filter(e=>e.shop.themeId===id).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));if(matches.length){const e=matches.find(p=>arrivalClear(p.arrival[0],p.arrival[1],p.level));if(!e)continue;examples.push(e);destinations.set('visit-'+e.key,e.arrival);}}
 function update(x,z,overview){for(const e of gates)if(e.marker)e.marker.visible=!overview&&(x-e.x)**2+(z-e.z)**2<72**2;}
 return {gates,shops:shopsByDoor,examples,destinations,local,update};
}
