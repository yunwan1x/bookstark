import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {linePose} from '../src/landmarks/hub-kit.js';
import {rollingStock,runConsist} from '../src/transit/rolling-stock.js';
import {taohuadianFreight,prepareTaohuadianStock} from '../src/transit/hefei-taohuadian-freight.js';
import {installTransit} from '../src/world/infill-transport.js';
import {expandMap} from '../src/world/map-paths.js';

const read=name=>JSON.parse(readFileSync(new URL('../infill/'+name+'.json',import.meta.url)));
const transport=read('transport'),regional=read('regional'),ground=()=>.18;
const way='1254891803',key='railHub9922691109',name='合武绕行线 · 桃花店罐车货列',oldFeidong='肥东联络线 · 云河湾集装箱货列';
const gate=[3251.8367121074457,-13022.772668008312],view=[3263.9876757908505,-13039.91027306464];
const i=transport.rail.findIndex(row=>row[0]===way),row=transport.rail[i],station=regional.stations.find(s=>s.key===key);
const plan=taohuadianFreight(transport,regional,linePose,ground),[a,b]=[20,320].map(d=>plan.path.point(d));
const pixels=(width,height)=>({width,height,data:new Uint8ClampedArray(4*width*height)});
const stubs=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
 createImageData:pixels,getImageData:(_x,_y,w,h)=>pixels(w,h)},{get:(o,k)=>o[k]??(()=>{})});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>stubs})};
globalThis.Image=class {decode(){return new Promise(()=>{});}};
const ctx={T,dark:{value:0},materials:{unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),
 ball:new T.SphereGeometry(.5,12,8),panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()}};
const eps=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,`${x} != ${y}`);
const ax=(b[0]-a[0])/300,az=(b[1]-a[1])/300;
const project=(x,z)=>[20+(x-a[0])*ax+(z-a[1])*az,(x-a[0])*az-(z-a[1])*ax];
function gap(p,a,b){
 const x=b[0]-a[0],z=b[1]-a[1],v=Math.min(1,Math.max(0,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z||1)));
 return Math.hypot(p[0]-a[0]-v*x,p[1]-a[1]-v*z);
}
function separation(points){
 let best=Infinity;
 for(let j=1;j<points.length;j++){
  const p=points[j-1],q=points[j],u=q[0]-p[0],v=q[1]-p[1],dx=p[0]-a[0],dz=p[1]-a[1],m=ax*v-az*u;
  const X=(dx*v-dz*u)/m,Y=(dx*az-dz*ax)/m;
  if(X>=0&&X<=300&&Y>=0&&Y<=1)return 0;
  best=Math.min(best,gap(a,p,q),gap(b,p,q),gap(p,a,b),gap(q,a,b));
 }
 return best;
}

test('only the original ground freight chord is usable, separately from all fourteen station experience ways',t=>{
 assert.equal(regional.trackTypes[i],'f');assert.equal(row[1],'合武绕行线');
 assert.equal(plan.railWay,way);assert.equal(plan.period,86);eps(plan.path.length,334.560995932766);
 const ids=station.path.map(r=>transport.rail[Math.abs(r)-1][0]);
 assert.equal(ids.length,14);assert.ok(!ids.includes(way));
 const closest=transport.rail.reduce((n,r)=>r===row?n:Math.min(n,separation(r[3])),Infinity);
 const stationGap=separation(station.path.flatMap(r=>{
  const p=transport.rail[Math.abs(r)-1][3];return r>0?p:p.slice().reverse();
 }));
 eps(closest,5.066300520378787);eps(stationGap,14.776010783988061);
 const mid=plan.path.point(178),cross=[[mid[0]-15,mid[1]-16,0],[mid[0]+15,mid[1]+17,0]];
 const reject=(data=transport,region=regional,h=ground)=>assert.equal(taohuadianFreight(data,region,linePose,h),null);
 reject({...transport,rail:transport.rail.map(r=>r===row?[way,row[1],1,row[3]]:r)});
 reject(transport,{...regional,trackTypes:regional.trackTypes.slice(0,i)+'e'+regional.trackTypes.slice(i+1)});
 reject(transport,{...regional,stations:regional.stations.map(s=>s===station?{...s,path:[i+1]}:s)});
 reject(transport,{...regional,stations:regional.stations.map(s=>s===station?{...s,center:[3218.5,-13046.5,2.52444]}:s)});
 reject({...transport,rail:[...transport.rail,['new shared switch','并线',0,cross]]});
 reject({...transport,train:[...transport.train,['new through train',cross]]});
 reject({...transport,decks:[...transport.decks,['wide span','test','secondary',21,0,cross]]});
 reject({...transport,piers:[...transport.piers,[mid[0]+1,mid[1],3]]});
 reject(transport,regional,(x)=>x>3300?.205:.18);
 assert.ok(plan.nearby(...view,640));assert.equal(plan.nearby(0,0,640),false);
 t.diagnostic(JSON.stringify({closestRail:closest,oldStationTrack:stationGap}));
});

test('uses the same four-car consist throughout both traversals, with a true stationary lamp change',t=>{
 const p=t=>plan.stateAt(t).d-37.67,v=(t,h=.001)=>(p(t+h)-p(t-h))/(2*h);
 let speed=0,acceleration=0;
 for(let i=0;i<=8600;i++){
  const s=i*.01;assert.ok(p(s)>=83-1e-7&&p(s)<=257+1e-7);
  eps(p(s),p(s+86*280));
  if(s>4.006&&s<42.994)assert.ok(v(s)>0);
  if(s>47.006&&s<85.994)assert.ok(v(s)<0);
  if(s<=4)eps(p(s),83);
  if(s>=43&&s<=47)eps(p(s),257);
  speed=Math.max(speed,Math.abs(v(s)));
  acceleration=Math.max(acceleration,Math.abs((v(s+.002)-v(s-.002))/.004));
 }
 eps(speed,174*1.875/39);assert.ok(acceleration>.65&&acceleration<.67);
 for(const s of [0,4,43,47,86])eps(v(s),0,.00001);
 assert.deepEqual([0,1.9,2,43,44.9,45,47,86].map(s=>plan.stateAt(s).reverse),[true,true,false,false,false,true,true,true]);
 eps(p(24.1),175.0160637127);eps(p(65.9),p(24.1));
 t.diagnostic(JSON.stringify({speed,acceleration,bothSightlineRunsAt:p(24.1)}));
});

const allMeshes=root=>{const meshes=[];root.traverse(o=>{if(o.isMesh)meshes.push(o);});return meshes;};
const matrix=new T.Matrix4(),color=new T.Color();
function markers(model){
 const tail=model.getObjectByName('桃花店货列 · 端部标灯');
 return Array.from({length:4},(_,i)=>{tail.getColorAt(i,color);return color.getHex();});
}

test('sweeps the actual tank cars and wheelsets past every relevant post, stays under existing wire and within s40–300',t=>{
 const world=new T.Group(),stock=rollingStock(ctx,world,'freight',plan.stockId,4);
 const ten=allMeshes(stock.root).filter(o=>o.isInstancedMesh).map(o=>o.instanceMatrix.array.slice());
 const flip=prepareTaohuadianStock(ctx,stock);assert.equal(typeof flip,'function');flip(false);
 const [engine,...tanks]=stock.root.children,ids=stock.root.children.map(c=>c.uuid);
 assert.equal(stock.root.name,name);assert.equal(stock.root.userData.variant,'HX 1 罐车');assert.equal(stock.root.userData.railWay,way);
 assert.deepEqual(markers(stock.root),[0xe4503e,0xe4503e,0x34373a,0x34373a]);flip(true);
 assert.deepEqual(markers(stock.root),[0x34373a,0x34373a,0xfff5c2,0xfff5c2]);
 const meshes=allMeshes(stock.root),matched=meshes.filter(o=>o.isInstancedMesh&&o.name!=='桃花店货列 · 端部标灯');
 let fittings=0;
 for(const [i,m] of matched.entries())for(let j=0;j<m.count;j++)if(m.instanceMatrix.array.subarray(j*16,(j+1)*16).some((v,q)=>v!==ten[i][j*16+q]))fittings++;
 assert.equal(fittings,10);assert.equal(meshes.length,18);
 world.updateMatrixWorld();
 const bounds=[engine,...tanks].map(car=>{
  const box=new T.Box3().setFromObject(car);box.min.sub(car.position);box.max.sub(car.position);
  return {mid:box.getCenter(new T.Vector3()),half:box.getSize(new T.Vector3()).multiplyScalar(.5),box};
 });
 eps(bounds[0].box.max.y,5.574);for(const f of bounds.slice(1))eps(f.box.max.y,4.325);
 const wheels=stock.root.children.map(car=>allMeshes(car).flatMap(m=>{
  if(!m.isInstancedMesh||m.geometry!==ctx.materials.round)return [];
  const found=[];for(let i=0;i<m.count;i++){
   m.getMatrixAt(i,matrix);const e=matrix.elements;
   if(Math.abs(e[13]-.43)<.00001&&Math.abs(e[12])<.00001)found.push(new T.Vector3(0,.43,e[14]));
  }return found;
 }));
 assert.ok(wheels.every(w=>w.length===4));
 const posts=[];
 for(const [i,[id,,,points]] of transport.rail.entries()){
  if(separation(points)>12||regional.trackTypes[i]==='m')continue;
  const step=regional.trackTypes[i]==='e'?49:58;
  for(let j=1;j<points.length;j++){
   const [x,z]=points[j-1],[X,Z]=points[j],dx=X-x,dz=Z-z,n=Math.hypot(dx,dz);
   if(n<.01)continue;
   const byX=Math.abs(dx)>Math.abs(dz),p=byX?x:z,d=byX?dx:dz;
   for(let k=d>0?Math.ceil(p/step):Math.floor(p/step);;k+=Math.sign(d)){
    const f=(k*step-p)/d;if(f>=1)break;
    const [s,u]=project(x+f*dx+2.21*dz/n,z+f*dz-2.21*dx/n),parallel=Math.abs((dx*ax+dz*az)/n),transverse=Math.abs((dx*az-dz*ax)/n);
    posts.push({id,s,u,along:.11*parallel+.105*transverse,across:.105*parallel+.11*transverse});
   }
  }
 }
 let lo=Infinity,hi=-Infinity,floor=Infinity,roof=-Infinity,lateral=0,mast=Infinity,otherMast=Infinity,halfWidth=0;
 for(let k=0;k<=1740;k++){
  runConsist(stock,plan.path,plan.stateAt(0).d+k*.1,ground);world.updateMatrixWorld();
  for(const [i,cp] of stock.root.children.entries()){
   assert.ok(cp.visible);const {mid,half}=bounds[i],pos=cp.localToWorld(mid.clone()),[s,u]=project(pos.x,pos.z);
   lo=Math.min(lo,s-half.z);hi=Math.max(hi,s+half.z);halfWidth=Math.max(halfWidth,Math.abs(u)+half.x);
   floor=Math.min(floor,pos.y-half.y);roof=Math.max(roof,pos.y+half.y);
   for(const v of wheels[i]){const p=cp.localToWorld(v.clone());lateral=Math.max(lateral,Math.abs(project(p.x,p.z)[1]));}
   for(const {u:x,s:z,along,across,id} of posts)if(Math.abs(z-s)<half.z+along){
    const gap=Math.abs(x-u)-half.x-across;
    if(id===way)mast=Math.min(mast,gap);else otherMast=Math.min(otherMast,gap);
   }
  }
 }
 const otherBallast=transport.rail.reduce((n,r)=>r===row?n:Math.min(n,separation(r[3])-1.825-halfWidth),Infinity);
 assert.ok(lo>40&&hi<300&&lateral<1e-6&&mast>.43&&otherMast>.85&&otherBallast>1.55);
 eps(floor,.39);eps(roof,5.984);assert.ok(ground()+5.8295-roof>.02549&&ground()+5.825-roof>.02099);
 assert.deepEqual(stock.root.children.map(c=>c.uuid),ids);
 t.diagnostic(JSON.stringify({vehicleRange:[lo,hi],floor,roof,lateral,mast,otherMast,otherBallast,parts:meshes.length}));
});

function camera([x,z],yaw,pitch=.03){
 const c=new T.PerspectiveCamera(58,1.6,.1,2500);c.position.set(x,1.31,z);
 c.lookAt(x+Math.sin(yaw)*16,1.31+Math.tan(pitch)*16,z+Math.cos(yaw)*16);c.updateMatrixWorld(true);return c;
}
function present(world,camera,shadows=false,target=null){
 world.updateMatrixWorld();camera.updateMatrixWorld();
 world.onBeforeRender({isWebGLRenderer:true,getRenderTarget:()=>target,shadowMap:{enabled:shadows},xr:{enabled:false,isPresenting:false}},world,camera,target);
}
function digest(object){
 const hash=createHash('sha256');
 const bytes=a=>hash.update(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
 object.traverse(o=>{
  hash.update(JSON.stringify([o.name,o.visible,o.matrixWorld.elements,o.castShadow,o.receiveShadow,o.count??null]));
  if(o.isMesh){
   const m=o.material;hash.update(JSON.stringify([m.name,m.type,m.color?.getHex(),m.transparent,m.depthWrite,m.opacity,m.roughness,m.metalness,!!m.map]));
   bytes(o.geometry.attributes.position.array);
   if(o.geometry.index)bytes(o.geometry.index.array);
   if(o.instanceMatrix)bytes(o.instanceMatrix.array);
   if(o.instanceColor)bytes(o.instanceColor.array);
  }
 });return hash.digest('hex');
}
const loaded=(variant,points,dir=transport,r=regional)=>{
 const world=new T.Scene(),app=variant(ctx,world,dir,ground,()=>true,r);
 for(let j=0;j<30;j++)app.update(...points,0,24.1,false);
 return {world,app};
};

test('the first actual pass attaches the current stock without hiding a visible rail, photo or shadow',()=>{
 const back=camera(gate,0),forward=camera(view,2.878436,-.0584);
 assert.ok(plan.outside(back));assert.equal(plan.outside(forward),false);
 const {world,app}=loaded(installTransit,gate),noop=T.Object3D.prototype.onBeforeRender;
 assert.equal(app.stats.taohuadianFreight,1);present(world,back);
 assert.ok(!world.getObjectByName(name));assert.notEqual(world.onBeforeRender,noop);
 app.update(...view,0,65.9,false);present(world,forward);
 const train=world.getObjectByName(name);assert.ok(train?.visible&&train.children.length===4);
 assert.equal(world.onBeforeRender,noop);
 const ref=new T.Group(),stock=rollingStock(ctx,ref,'freight',plan.stockId,4),flip=prepareTaohuadianStock(ctx,stock);
 const p=plan.stateAt(65.9);flip(p.reverse);runConsist(stock,plan.path,p.d,ground);ref.updateMatrixWorld();
 assert.equal(digest(train),digest(stock.root),'first projection sees the correct world pose and directional lights');
 for(const params of [[true,null],[false,{}]]){
  const {world}=loaded(installTransit,gate);present(world,back,...params);
  assert.ok(world.getObjectByName(name)?.visible);assert.equal(world.onBeforeRender,noop);
 }
});

if(process.env.MZ_TAOHUADIAN_BASE_RELEASE)test('formal package: old Yunhewan stock, camera guards and Taohuadian station stay equivalent to production',async t=>{
 const dir=new URL('../release/',import.meta.url),read=n=>readFileSync(new URL('assets/'+n,dir));
 const old=process.env.MZ_TAOHUADIAN_BASE_RELEASE;
 const A=await import(pathToFileURL(join(old,'scenes.js'))),B=await import(new URL('scenes.js',dir));
 const packed=JSON.parse(read('district.json')),map=expandMap(packed,read(packed.pathFile));
 const {infill:{transport,regional,outer}}=map;
 const roadGap=[...map.features.filter(r=>r[0]==='road'),...outer.roads].reduce((n,r)=>Math.min(n,separation(r[5])),Infinity);
 const deckGap=transport.decks.reduce((n,r)=>Math.min(n,separation(r[5])-r[3]/2),Infinity);
 assert.ok(roadGap>33&&deckGap>213);
 const park=[13114.3,-11776.819],towards=[13114.3,-11764.602];
 let frames=0;
 for(const [shadow,lessOrdinary] of [[false,false],[true,false],[false,true]]){
  const L=loaded(A.installTransit,park,transport,regional),R=loaded(B.installTransit,park,transport,regional);
  for(let j=0;j<60;j++){
   const time=22+j*1.11,turn=j===5||j>=12&&j%3!==0,cam=turn?camera(towards,-2.9536,-.0552):camera(park,0,.14),target=lessOrdinary?{}:null;
   for(const {world,app} of [L,R]){app.update(...park,0,time,false);present(world,cam,shadow,target);}
   const old=L.world.getObjectByName(oldFeidong),now=R.world.getObjectByName(oldFeidong);
   assert.equal(!!old,!!now,'existing Yunhewan first-view/auxiliary timing');
   assert.equal(L.world.onBeforeRender===T.Object3D.prototype.onBeforeRender,R.world.onBeforeRender===T.Object3D.prototype.onBeforeRender);
   if(old)assert.equal(digest(old),digest(now));
   frames++;
  }
 }
 const onlyStation={...regional,stations:regional.stations.filter(s=>s.key===key),docks:[],parks:[],water:[],piers:[],islands:[]};
 const worlds=[A,B].map(mod=>{
  const world=new T.Scene(),local=mod.regionalSystem(ctx,world,ground,onlyStation,transport,()=>true);
  return {world,local};
 });
 assert.deepEqual(worlds[0].local.views,worlds[1].local.views);
 const m=new T.Matrix4(),im=new T.Matrix4(),point=new T.Vector3();let stationClearance=Infinity,tested=0,closest=null;
 for(const sec of [0,9,15,27,33,44,59,72,99,121,163,213.75]){
  for(const {world,local} of worlds){local.update(...view,sec);world.updateMatrixWorld();}
  assert.equal(digest(worlds[0].local.root),digest(worlds[1].local.root),'old public site and vehicle');
  const site=worlds[0].local.sites[0],old=site.model.stock.root;
  assert.equal(site.path.length,14);
  for(const mesh of allMeshes(site.node)){
   if(!mesh.visible)continue;
   let visible=true;for(let p=mesh;p&&p!==site.node;p=p.parent)if(!p.visible)visible=false;
   if(!visible)continue;
   if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();const {min,max}=mesh.geometry.boundingBox;
   for(let j=0;j<(mesh.isInstancedMesh?mesh.count:1);j++){
    m.copy(mesh.matrixWorld);if(mesh.isInstancedMesh){mesh.getMatrixAt(j,im);m.multiply(im);}
    let lo=Infinity,hi=-Infinity,L=Infinity,R=-Infinity,y0=Infinity,y1=-Infinity;
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
     point.set(x,y,z).applyMatrix4(m);const [d,u]=project(point.x,point.z);
     lo=Math.min(lo,d);hi=Math.max(hi,d);L=Math.min(L,u);R=Math.max(R,u);y0=Math.min(y0,point.y);y1=Math.max(y1,point.y);
    }
    tested++;if(lo>300||hi<40||y0>5.984||y1<.39)continue;
    const clearance=Math.max(L,-R)-1.66;
    if(clearance<stationClearance){
     stationClearance=clearance;const ancestry=[];let rolling=false;
     for(let p=mesh;p&&p!==site.node;p=p.parent){ancestry.push(p.name);rolling||=p===old;}
     closest={clearance,sec,instance:j,ancestry,rolling,material:mesh.material.name,geometry:mesh.geometry.type,
      line:[lo,hi],lateral:[L,R],height:[y0,y1]};
    }
   }
  }
  assert.ok(old.children.length>=7,'station still has its own stock, not the new four-car train');
 }
 // The conservative nearest box is a fixed station mullion rather than
 // a vehicle or vegetation. It has slightly more room than the host masts
 // (0.445m); all source station objects and train phases are unchanged.
 assert.ok(tested>100&&stationClearance>.45&&closest&&!closest.rolling&&closest.geometry==='BoxGeometry',JSON.stringify(closest));
 eps(stationClearance,.48163487855003617);t.diagnostic(JSON.stringify({nearestFixedStationPart:closest}));
 const actual=loaded(B.installTransit,view,transport,regional);present(actual.world,camera(view,2.878436,-.0584));
 const stock=actual.world.getObjectByName(name);assert.ok(stock?.visible);
 actual.app.update(...view,0,65.9,false);present(actual.world,camera(view,2.878436,-.0584));
 assert.equal(actual.world.getObjectByName(name),stock);
 t.diagnostic(JSON.stringify({oldYunhewanFrames:frames,stationSpansChecked:tested,stationClearance,roadGap,deckGap}));
});
