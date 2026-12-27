import {civicCatalog} from './civic-catalog.js';
import {civicSites,districtTypes} from './civic-sites.js';
import {civicArt} from './civic-art.js';
import {civicGeometry} from './civic-models.js';
import {actions,civicActivity} from '../gameplay/civic-activity.js';

function registerFootprint(p,register){
 function box(x,z,w,d,h){register(p.x+p.cos*x+p.sin*z,p.z-p.sin*x+p.cos*z,w/2,d/2,h,0,p.yaw);}
 switch(p.key){
  case 'shelter':box(0,-.61,4.31,.14,2.49);box(-.75,-.25,2.45,.55,.89);break;
  case 'pergola':for(const x of [-1.69,1.69])for(const z of [-.92,.92])box(x,z,.15,.15,2.66);box(0,-.65,2.70,.57,.90);break;
  case 'pingpong':box(0,0,1.58,2.74,.99);break;
  case 'sweep':box(.82,-.12,1.02,.89,1.12);break;
  case 'repair':box(-.36,0,.67,.39,1.52);box(.68,.08,.32,.23,1.10);break;
  case 'laundry':for(const x of [-1.30,1.30])box(x,0,.20,.45,1.9);break;
  case 'clock':case 'scope':box(0,0,.37,.39,2.0);break;
  case 'hydrant':box(-.57,0,.45,.37,.8);break;
  default:{const [,,w,d,h]=p.spec;box(0,0,w*.88,d*.82,Math.min(h,2.9));}
 }
}
// The two heavy gardening models differ only in paint. Keep independent
// geometry/attribute ownership (including GPU buffers), but reuse an already
// cached immutable Float32 backing only after every eligible stream agrees.
function shareGardenSkinBacking(T,geo,peer,stockIndex){
 // StaticDrawUsage (35044) / FloatType (1015); the game runtime facade omits these enums.
 if(!geo||!peer||geo.length!==2||peer.length!==2||!geo[0]||!peer[0]||geo[0]===peer[0]||geo[1]!==null||peer[1]!==null)return;
 const a=geo[0],b=peer[0],pairs=[];
 if(!a.getAttribute('color')||!b.getAttribute('color')||Object.keys(a.attributes).length!==4||Object.keys(b.attributes).length!==4)return;
 // Both indexed skins must preserve the same original triangle stream. The
 // stock geometry supplies the true Uint16 constructor (not in the facade);
 // keep both index attributes and their backing/GPU ownership independent.
 if(a.index||b.index){
  const x=a.index,y=b.index,ap=a.getAttribute('position'),bp=b.getAttribute('position');
  if(!x||!y||x===y||!stockIndex||stockIndex.array?.constructor!==Uint16Array||
     x.constructor!==stockIndex.constructor||y.constructor!==stockIndex.constructor||
     x.isBufferAttribute!==true||y.isBufferAttribute!==true||x.itemSize!==1||y.itemSize!==1||
     x.count!==y.count||x.count<=0||x.count%3!==0||x.normalized!==false||y.normalized!==false||
     x.name!==y.name||x.usage!==35044||y.usage!==35044||x.gpuType!==1015||y.gpuType!==1015||
     x.version!==0||y.version!==0||x.updateRanges?.length!==0||y.updateRanges?.length!==0||
     x.onUploadCallback!==stockIndex.constructor.prototype.onUploadCallback||y.onUploadCallback!==stockIndex.constructor.prototype.onUploadCallback||
     !ap||!bp||ap.count!==bp.count||ap.count<=0||ap.count>65536)return;
  const u=x.array,v=y.array;
  if(!(u instanceof Uint16Array)||!(v instanceof Uint16Array)||u.constructor!==Uint16Array||v.constructor!==Uint16Array||
     !(u.buffer instanceof ArrayBuffer)||!(v.buffer instanceof ArrayBuffer)||u.buffer===v.buffer||
     u.buffer.resizable||v.buffer.resizable||u.byteOffset||v.byteOffset||u.byteLength!==u.buffer.byteLength||
     v.byteLength!==v.buffer.byteLength||u.length!==x.count||v.length!==y.count)return;
  for(let i=0;i<u.length;i++)if(u[i]!==v[i]||u[i]>=ap.count)return;
 }
 for(const [name,size] of [['position',3],['normal',3],['uv',2]]){
  const x=a.getAttribute(name),y=b.getAttribute(name);
  if(!x||!y||x===y||x.constructor!==T.Float32BufferAttribute||y.constructor!==T.Float32BufferAttribute||
     x.itemSize!==size||y.itemSize!==size||x.count!==y.count||x.count<=0||x.normalized!==false||y.normalized!==false||
     x.name!==y.name||x.usage!==35044||y.usage!==35044||x.gpuType!==1015||y.gpuType!==1015||
     x.version!==0||y.version!==0||x.updateRanges?.length!==0||y.updateRanges?.length!==0||
     x.onUploadCallback!==T.Float32BufferAttribute.prototype.onUploadCallback||y.onUploadCallback!==T.Float32BufferAttribute.prototype.onUploadCallback)return;
  const u=x.array,v=y.array;
  if(!(u instanceof Float32Array)||!(v instanceof Float32Array)||u.constructor!==Float32Array||v.constructor!==Float32Array||!(u.buffer instanceof ArrayBuffer)||!(v.buffer instanceof ArrayBuffer)||
     u.buffer===v.buffer||u.buffer.resizable||v.buffer.resizable||u.byteOffset||v.byteOffset||u.byteLength!==u.buffer.byteLength||
     v.byteLength!==v.buffer.byteLength||u.length!==x.count*size||v.length!==y.count*size)return;
  const U=new Uint32Array(u.buffer),V=new Uint32Array(v.buffer);
  if(U.length!==V.length)return;
  for(let i=0;i<U.length;i++)if(U[i]!==V[i])return;
  pairs.push([x,y]);
 }
 for(const [x,y] of pairs)x.array=y.array;
}
const cellSize=120;
export function createCivicLife(T,scene,ground,register,makePerson){
 const art=civicArt(T),shapes={box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(.5,.5,1,10),ball:new T.SphereGeometry(.5,8,6),panel:new T.PlaneGeometry(1,1)};
 const activity=civicActivity(T,scene,shapes,art,makePerson),cells=new Map(),batches=new Map(),views=new Map();
 const pose=new T.Object3D();
 const sites=civicSites.map(([x,z,yaw,type,zone],id)=>{
  const spec=civicCatalog[type],y=ground(x,z)+.073;
  pose.position.set(x,y,z);pose.rotation.y=yaw;pose.updateMatrix();
  const p={id,x,y,z,yaw,type,key:spec[0],spec,area:districtTypes[zone],sin:Math.sin(yaw),cos:Math.cos(yaw),skin:(id+Math.floor(x))&1,matrix:pose.matrix.clone()};
  const index=Math.floor(x/cellSize)+','+Math.floor(z/cellSize);
  if(!cells.has(index))cells.set(index,[]);
  cells.get(index).push(p);registerFootprint(p,register);return p;
 });
 let near=[],lastX=Infinity,lastZ=Infinity,lastMap,lastSmooth;
 function neighborhood(x,z,r){
  const found=[];for(let i=Math.floor((x-r)/cellSize);i<=Math.floor((x+r)/cellSize);i++)for(let j=Math.floor((z-r)/cellSize);j<=Math.floor((z+r)/cellSize);j++)
   for(const p of cells.get(i+','+j)??[])if((x-p.x)**2+(z-p.z)**2<r*r)found.push(p);
  return found;
 }
 function drawBatch(id,rows){
  let b=batches.get(id);
  if(!b){
   const first=rows[0],geo=civicGeometry(T,shapes,art,first.type,first.skin);
   if(first.key==='flowers'||first.key==='nursery')shareGardenSkinBacking(T,geo,batches.get(id^1)?.geo,shapes.ball.index);
   b={geo,meshes:[],capacity:0};batches.set(id,b);
  }
  if(rows.length>b.capacity){
   for(const mesh of b.meshes){scene.remove(mesh);mesh.dispose();}
   b.capacity=Math.max(8,rows.length*2);b.meshes=[];
   for(const [i,geo] of b.geo.entries())if(geo){
    const m=new T.InstancedMesh(geo,i?art.glass:art.material,b.capacity);m.name='城市生活 · '+rows[0].spec[1];
    m.castShadow=!i;m.receiveShadow=!i;m.frustumCulled=false;scene.add(m);b.meshes.push(m);
   }
  }
  for(const mesh of b.meshes){mesh.visible=Boolean(rows.length);mesh.count=rows.length;
   rows.forEach((p,i)=>mesh.setMatrixAt(i,p.matrix));if(rows.length)mesh.instanceMatrix.needsUpdate=true;}
 }
 function update(x,z,map,smooth,time){
  if(map!==lastMap||smooth!==lastSmooth||(lastX-x)**2+(lastZ-z)**2>16){
   lastX=x;lastZ=z;lastSmooth=smooth;lastMap=map;const distance=p=>(p.x-x)**2+(p.z-z)**2;
   near=map?[]:neighborhood(x,z,smooth?105:157).sort((a,b)=>distance(a)-distance(b));
   const groups=new Map();for(const p of near){const key=p.type*2+p.skin;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
   for(const [key,rows] of groups)drawBatch(key,rows);
   for(const [key,b] of batches)if(!groups.has(key))for(const mesh of b.meshes){mesh.visible=false;mesh.count=0;}
  }
  activity.update(near,x,z,time);
 }
 function closest(x,z){
  for(const p of neighborhood(x,z,4.2)){
   if(!actions[p.key])continue;const dx=x-p.x,dz=z-p.z,front=dx*p.sin+dz*p.cos,side=dx*p.cos-dz*p.sin;
   if(front>.16&&front<p.spec[3]/2+2.28&&Math.abs(side)<p.spec[2]/2+.66)return p;
  }
 }
 function destinations(clear){
  for(let type=0;type<civicCatalog.length;type++){
   const candidates=sites.filter(p=>p.type===type).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));
   for(const p of candidates){
    let chosen;
    const sides=p.key==='pingpong'?[3.5,-3.5,2.35,-2.35,.48]:[.48,-.65,0];
    for(const step of [0,.45,-.45])for(const side of sides){
     if(chosen)break;const distance=p.spec[3]/2+(actions[p.key]?1.61:2.43)+step;
     const x=p.x+p.sin*distance+p.cos*side,z=p.z+p.cos*distance-p.sin*side;
     if(clear(x,z)&&clear(x-p.sin*.38,z-p.cos*.38)&&(!actions[p.key]||closest(x,z)===p))chosen=[x,z,Math.atan2(p.x-x,p.z-z)];
    }
    if(chosen){views.set('civicSpot'+type,{p,arrival:chosen});break;}
   }
  }
  return views;
 }
 return {sites,update,destinations,closest,views,actions,activity,interact:activity.interact,get nearby(){return near;}};
}
