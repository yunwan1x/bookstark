import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {linePose} from '../src/landmarks/hub-kit.js';
import {rollingStock,runConsist} from '../src/transit/rolling-stock.js';
import {residentSelector} from '../src/characters/cartoon-population.js';
import {feidongYunhewanFreight,prepareFeidongYunhewanStock,feidongFirstView} from '../src/transit/hefei-feidong-yunhewan-freight.js';
import {installTransit} from '../src/world/infill-transport.js';
import {expandMap} from '../src/world/map-paths.js';

const read=name=>JSON.parse(readFileSync(new URL('../infill/'+name+'.json',import.meta.url)));
const transport=read('transport'),regional=read('regional'),ground=()=>.18;
const id='1534643104',other='1534643102',i=transport.rail.findIndex(row=>row[0]===id),j=transport.rail.findIndex(row=>row[0]===other);
const name='肥东联络线 · 云河湾集装箱货列',period=92,view=[13114.3,-11764.602];
const svc=feidongYunhewanFreight(transport,regional,linePose,ground),disabled={...regional,trackTypes:regional.trackTypes.slice(0,j)+'p'+regional.trackTypes.slice(j+1)};
const eps=(got,want,tol=1e-6)=>assert.ok(Math.abs(got-want)<tol,`${got} != ${want}`);
const stubs=new Proxy({},{get:(o,k)=>o[k]??(()=>{})});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>stubs})};
globalThis.Image=class {decode(){return new Promise(()=>{});}};
const ctx={T,materials:{unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),
 ball:new T.SphereGeometry(.5,12,8),panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()}};

function gap(point,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.min(1,Math.max(0,((point[0]-a[0])*dx+(point[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(point[0]-a[0]-t*dx,point[1]-a[1]-t*dz);
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function minAxis(a,b,points){
 let nearest=Infinity;
 for(let k=1;k<points.length;k++){
  const p=points[k-1],q=points[k];
  if(cross(a,b,p)*cross(a,b,q)<0&&cross(p,q,a)*cross(p,q,b)<0)return 0;
  nearest=Math.min(nearest,gap(a,p,q),gap(b,p,q),gap(p,a,b),gap(q,a,b));
 }
 return nearest;
}

test('binds only the verified Yunhewan freight chord and refuses new same-level conflicts',t=>{
 assert.ok(svc);assert.equal(svc.track,id);assert.equal(regional.trackTypes[i],'f');
 assert.equal(svc.cars,4);assert.equal(svc.period,period);eps(svc.path.length,874.020488212655);
 const a=svc.path.point(520),b=svc.path.point(850),parallel=transport.rail[j][3];
 eps(minAxis(a,b,parallel),5.012774781728522);
 assert.ok(svc.nearby(...view,640));assert.equal(svc.nearby(0,0,640),false);
 const absent=(data=transport,region=regional,h=ground)=>assert.equal(feidongYunhewanFreight(data,region,linePose,h),null);
 const row=transport.rail[i],modify=(which,v)=>({...transport,rail:transport.rail.map((row,k)=>k===which?v:row)});
 absent(transport,disabled);absent(modify(i,[id,'合肥动车走行线',0,row[3]]));
 absent(modify(i,[id,row[1],0,row[3].slice().reverse()]));
 absent(modify(i,[id,row[1],1,row[3]]));absent(transport,regional,x=>x>13000?.21:.18);
 absent({...transport,rail:transport.rail.filter(row=>row[0]!==other)});
 const mid=svc.path.point(670),crossing=[[mid[0]-8,mid[1]-18,0],[mid[0]+8,mid[1]+18,0]];
 absent({...transport,train:[...transport.train,['new same-level train',crossing]]});
 absent({...transport,decks:[...transport.decks,['test bridge','wide route','primary',9,0,crossing]]});
 absent({...transport,piers:[...transport.piers,[mid[0]+1,mid[1],1]]});
 absent({...transport,rail:[...transport.rail,['new-fork','same-level siding',0,crossing]]});
 absent(transport,{...regional,stations:[...regional.stations,{path:[-(i+1)]}]});
 absent(modify(j,[other,transport.rail[j][1],0,crossing]));
 t.diagnostic('Checked the entire s520–850 block, not only either terminal or the public camera.');
});

const center=d=>d-37.67;
test('the same stock moves continuously in both directions, with time to stop and switch markers',t=>{
 const s=seconds=>center(svc.stateAt(seconds).d),vel=(time,h=.001)=>(s(time+h)-s(time-h))/(2*h);
 let peak=0,acceleration=0;
 for(let i=0;i<=9200;i++){
  const sec=i*.01,value=s(sec);assert.ok(value>=583-1e-9&&value<=787+1e-9);
  eps(value,s(sec+period*53));
  if(sec>=0&&sec<=4)eps(value,583);
  if(sec>=46&&sec<=50)eps(value,787);
  if(sec>4.006&&sec<45.994)assert.ok(vel(sec)>0);
  if(sec>50.006&&sec<91.994)assert.ok(vel(sec)<0);
  peak=Math.max(peak,Math.abs(vel(sec)));
  acceleration=Math.max(acceleration,Math.abs((vel(sec+.002)-vel(sec-.002))/.004));
 }
 eps(peak,204*1.875/42);assert.ok(acceleration>.66&&acceleration<.67);
 for(const t of [0,4,46,50,92])eps(vel(t),0,.000005);
 assert.deepEqual([0,1.99,2,46,47.99,48,92].map(t=>svc.stateAt(t).reverse),[true,true,false,false,false,true,true]);
 eps(s(22.8),s(73.2));eps(s(22.8),665.1103984465);
 t.diagnostic(JSON.stringify({peak,acceleration,centerAtBothPublicPasses:s(22.8)}));
});

const meshList=root=>{const list=[];root.traverse(o=>{if(o.isInstancedMesh)list.push(o);});return list;};
const snapshotMatrices=root=>meshList(root).map(mesh=>mesh.instanceMatrix.array.slice());
const matrix=new T.Matrix4(),color=new T.Color();
function lightReadbacks(engine){
 const out=[];
 for(const m of meshList(engine))if(m.geometry===ctx.materials.round&&m.material===ctx.materials.shape)for(let i=0;i<m.count;i++){
  m.getMatrixAt(i,matrix);
  const e=matrix.elements,u=Math.abs(e[14]+8),a=Math.abs(e[12]),height=e[13];
  const near=(a,b)=>Math.abs(a-b)<.001;
  if((near(a,1.11)&&near(u,9.716)&&(near(height,1.96)||near(height,2.25)))||
     (near(a,.213)&&near(u,8.03)&&near(height,3.962))){
   m.getColorAt(i,color);out.push({ahead:e[14]+8>0,beam:height>2,tint:color.getHex()});
  }
 }
 return out;
}
function footprint(bounds,car){
 const mid=bounds.getCenter(new T.Vector3()),half=bounds.getSize(new T.Vector3()).multiplyScalar(.5);
 return {mid:car.localToWorld(mid),half};
}

test('sweeps all four real Three models, wheel samples, trackside masts and the original wire',t=>{
 const world=new T.Group(),stock=rollingStock(ctx,world,'freight',svc.stockId,svc.cars),control=rollingStock(ctx,world,'freight',svc.stockId,svc.cars);
 assert.equal(stock.root.userData.variant,'HX 1 箱车');
 const unchanged=snapshotMatrices(control.root),before=snapshotMatrices(stock.root),carIDs=stock.root.children.map(o=>o.uuid);
 const [engine,...cars]=stock.root.children;
 world.updateMatrixWorld(true);
 const raw=new T.Box3().setFromObject(engine),flip=prepareFeidongYunhewanStock(ctx,stock);
 assert.equal(typeof flip,'function');assert.equal(stock.root.userData.railWay,id);assert.equal(stock.root.name,name);
 const tail=stock.root.getObjectByName('云河湾货列 · 端部标灯');assert.ok(tail?.count===4);
 const changed=meshList(stock.root).filter(m=>m!==tail).reduce((n,m,i)=>{
  for(let j=0;j<m.count;j++)if(Array.from(m.instanceMatrix.array.subarray(j*16,(j+1)*16)).some((v,k)=>v!==before[i][j*16+k]))n++;
  return n;
 },0);
 assert.equal(changed,10);assert.deepEqual(snapshotMatrices(control.root),unchanged);
 world.updateMatrixWorld(true);
 const box=stock.root.children.map(car=>{
  const b=new T.Box3().setFromObject(car);b.min.sub(car.position);b.max.sub(car.position);return b;
 });
 eps(raw.max.y,5.8415);eps(box[0].max.y,5.574);for(const b of box)eps(b.min.y,-.02);
 for(const reverse of [false,true,false]){
  flip(reverse);const lamps=lightReadbacks(engine);assert.equal(lamps.length,12);
  for(const {ahead,beam,tint} of lamps)assert.equal(tint,ahead&&beam!==reverse?(beam?0xfff5c2:0xe4503e):0x34373a);
  tail.getColorAt(0,color);assert.equal(color.getHex(),reverse?0x34373a:0xe4503e);
  tail.getColorAt(2,color);assert.equal(color.getHex(),reverse?0xfff5c2:0x34373a);
 }
 const v=tail.instanceColor.version;flip(false);assert.equal(tail.instanceColor.version,v);

 const row=transport.rail[i][3],a=svc.path.point(520),b=svc.path.point(850),dx=(b[0]-a[0])/330,dz=(b[1]-a[1])/330;
 const pos=(x,z)=>[520+(x-a[0])*dx+(z-a[1])*dz,(x-a[0])*dz-(z-a[1])*dx];
 const along=[],stations=transport.rail.filter(r=>minAxis(a,b,r[3])<12);
 for(const [way,,,points] of stations){
  const type=regional.trackTypes[transport.rail.findIndex(row=>row[0]===way)],step=type==='e'?49:58;
  for(let i=1;i<points.length;i++){
   const [x,z]=points[i-1],[X,Z]=points[i],rise=X-x,side=Z-z,mag=Math.hypot(rise,side);
   const byX=Math.abs(rise)>Math.abs(side),c=byX?x:z,d=byX?rise:side;
   for(let j=d>0?Math.ceil(c/step):Math.floor(c/step);;j+=Math.sign(d)){
    const f=(j*step-c)/d;if(f>=1)break;
    const [s,u]=pos(x+f*rise+2.21*side/mag,z+f*side-2.21*rise/mag);
    // The yaw-aligned .21 x .22 post footprint projected onto our own axes.
    const e1=Math.abs((rise*dx+side*dz)/mag),e2=Math.abs((rise*dz-side*dx)/mag);
    along.push({s,u,along:.11*e1+.105*e2,across:.105*e1+.11*e2,way});
   }
  }
 }
 const wheelCentres=stock.root.children.map(car=>meshList(car).flatMap(mesh=>{
  if(mesh.geometry!==ctx.materials.round)return [];
  const points=[];for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);const e=matrix.elements;
   if(Math.abs(e[13]-.43)<.00001&&Math.abs(e[12])<.00001)points.push(new T.Vector3(0,.43,e[14]));
  }
  return points;
 }));
 assert.ok(wheelCentres.every(points=>points.length===4));
 let from=Infinity,to=-Infinity,bottom=Infinity,roof=-Infinity,axle=0,mast=Infinity,adjacentMast=Infinity;
 const avoidOther=transport.rail.filter(r=>r[0]!==id).reduce((nearest,r)=>Math.min(nearest,minAxis(a,b,r[3])-1.825),Infinity);
 let sideReach=0;
 for(let k=0;k<=2040;k++){
  runConsist(stock,svc.path,svc.stateAt(0).d+k*.1,ground);stock.root.updateMatrixWorld(true);
  for(const [i,car] of stock.root.children.entries()){
   assert.ok(car.visible);
   const {mid,half}=footprint(box[i],car),[s,u]=pos(mid.x,mid.z);
   from=Math.min(from,s-half.z);to=Math.max(to,s+half.z);sideReach=Math.max(sideReach,Math.abs(u)+half.x);
   bottom=Math.min(bottom,mid.y-half.y);roof=Math.max(roof,mid.y+half.y);
   for(const point of wheelCentres[i]){
    const q=car.localToWorld(point.clone());axle=Math.max(axle,Math.abs(pos(q.x,q.z)[1]));
   }
   for(const post of along)if(Math.abs(post.s-s)<half.z+post.along){
    const clearance=Math.abs(post.u-u)-half.x-post.across;
    if(post.way===id)mast=Math.min(mast,clearance);else adjacentMast=Math.min(adjacentMast,clearance);
   }
  }
 }
 assert.ok(from>540&&to<830);eps(bottom,.39);eps(roof,5.984);
 assert.ok(axle<.00001&&mast>.43&&adjacentMast>.85&&avoidOther-sideReach>1.5);
 assert.ok(ground()+5.8295-roof>.02549&&ground()+5.825-roof>.02099);
 assert.deepEqual(stock.root.children.map(o=>o.uuid),carIDs);
 let meshes=0;stock.root.traverse(o=>meshes+=+!!o.isMesh);assert.equal(meshes,15);
 t.diagnostic(JSON.stringify({wholeVehicle:[from,to],bottom,roof,axle,mast,adjacentMast,otherBallast:avoidOther-sideReach,meshes}));
});

const objects=w=>w.children[0].children.filter(o=>o.name&&o.name!==name).map(o=>[
 o.name,o.visible,o.position.toArray(),o.rotation.toArray(),o.children.map(c=>[c.visible,c.position.toArray(),c.rotation.toArray()])
]);

test('streams one train only after its track loads; previous ambient, station, ship and rail rehearsal outputs stay unchanged',()=>{
 const world=new T.Group(),control=new T.Group(),now=installTransit(ctx,world,transport,ground,()=>true,regional),
  old=installTransit(ctx,control,transport,ground,()=>true,disabled);
 assert.equal(now.stats.feidongFreight,1);assert.equal(old.stats.feidongFreight,0);
 assert.equal(now.stats.train,old.stats.train);assert.equal(now.stats.taodongWest,old.stats.taodongWest);
 function step(p,time){now.update(...p,0,time,false);old.update(...p,0,time,false);assert.deepEqual(objects(world),objects(control));}
 step([0,0],0);assert.equal(world.getObjectByName(name),undefined);
 for(let tick=0;tick<24;tick++)step(view,21);
 const train=world.getObjectByName(name),cars=train.children.map(c=>c.uuid);
 assert.ok(train?.visible&&train.children.length===4&&train.children.every(c=>c.visible));
 const pose=()=>train.children.map(c=>[c.position.toArray(),c.rotation.toArray()]);
 const lead=train.children[0];step(view,22.8);const x=lead.position.x;step(view,23.8);assert.ok(lead.position.x>x+8);
 step(view,46);const before=pose();step(view,49);assert.deepEqual(pose(),before);
 step(view,73.2);const r=lead.position.x;step(view,74.2);assert.ok(lead.position.x<r-8);
 step([0,0],75);assert.equal(train.visible,false);
 for(let tick=0;tick<24;tick++)step(view,113);
 assert.ok(train.visible);assert.deepEqual(train.children.map(c=>c.uuid),cars);assert.equal(world.getObjectByName(name),train);
 for(const [position,time] of [[[9380,-15569],16],[[11498,-16162],76],[[6160,-14790],81],[[13050,-12340],92],[[14392,-4770],106]]){
  for(let tick=0;tick<24;tick++)step(position,time+tick);
 }
});

if(process.env.MZ_TEST_FEIDONG_RELEASE==='1')test('imports the real formal module graph and compares the originally shipped world at the existing Yunhewan location',async t=>{
 const dir=new URL('../release/',import.meta.url),read=n=>readFileSync(new URL('assets/'+n,dir));
 const packed=JSON.parse(read('district.json')),data=expandMap(packed,read(packed.pathFile));
 const {infill:{transport,regional,outer}}=data,compiled=await import(new URL('scenes.js',dir));
 const now=new T.Group(),scene=compiled.installTransit(ctx,now,transport,ground,()=>true,regional);
 assert.equal(scene.stats.feidongFreight,1);
 const [a,b]=[520,850].map(d=>svc.path.point(d));
 const roads=[...data.features.filter(r=>r[0]==='road'),...outer.roads];
 const groundRoads=roads.reduce((n,r)=>Math.min(n,minAxis(a,b,r[5])),Infinity);
 const deckEdge=transport.decks.reduce((n,r)=>Math.min(n,minAxis(a,b,r[5])-r[3]/2),Infinity);
 const oldBridge=data.railBridges.reduce((n,r)=>Math.min(n,minAxis(a,b,r.points)),Infinity);
 assert.ok(groundRoads>45&&deckEdge>110&&oldBridge>14000);
 let A=null,prior=null;
 if(process.env.MZ_FEIDONG_BASE_RELEASE){
  const path=process.env.MZ_FEIDONG_BASE_RELEASE,original=await import(pathToFileURL(join(path,'scenes.js')));
  A=new T.Group();prior=original.installTransit(ctx,A,transport,ground,()=>true,regional);
  assert.equal(scene.stats.train,prior.stats.train);assert.equal(scene.stats.taodongWest,prior.stats.taodongWest);
 }
 function step(p,time){scene.update(...p,0,time,false);if(prior){prior.update(...p,0,time,false);assert.deepEqual(objects(now),objects(A));}}
 for(let tick=0;tick<24;tick++)step(view,22.8);
 const train=now.getObjectByName(name),lead=train.children[0];assert.ok(train.visible&&train.children.every(c=>c.visible));
 const starts=lead.position.clone();step(view,23.8);const east=lead.position.clone().sub(starts);
 step(view,73.2);const turn=lead.position.clone();step(view,74.2);const west=lead.position.clone().sub(turn);
 assert.ok(east.x>8&&west.x< -8);assert.equal(train,now.getObjectByName(name));
 t.diagnostic(JSON.stringify({groundRoads,deckEdge,oldBridge,east:east.length(),west:west.length(),oldPackage:!!prior}));
});

const entrance=[13114.3,-11776.819];
function eye([x,z]=entrance,yaw=0,pitch=.14){
 const camera=new T.PerspectiveCamera(58,1.6,.1,2500);
 camera.position.set(x,1.31,z);camera.lookAt(x+Math.sin(yaw)*16,1.31+Math.tan(pitch)*16,z+Math.cos(yaw)*16);
 camera.updateMatrixWorld(true);return camera;
}
const front=()=>eye(view,-2.9536,-.0552);
function renderer(target=null,shadows=false,xr=false){
 return {isWebGLRenderer:true,getRenderTarget:()=>target,shadowMap:{enabled:shadows},xr:{enabled:xr,isPresenting:xr}};
}
function present(world,camera,display=renderer(),target=null){
 // The actual WebGLRenderer scene callback runs after both matrix updates
 // and before it projects the world / builds the main and shadow draws.
 world.updateMatrixWorld();camera.updateMatrixWorld();
 world.onBeforeRender(display,world,camera,target);
}
const signature=model=>{
 const draws=[];
 model.traverse(o=>{
  if(!o.isMesh)return;
  draws.push({matrix:Array.from(o.matrixWorld.elements),geometry:o.geometry.attributes.position.count,
   color:o.instanceColor&&Array.from(o.instanceColor.array),poses:o.instanceMatrix&&Array.from(o.instanceMatrix.array),
   cast:o.castShadow,receive:o.receiveShadow,material:o.material.type});
 });
 return draws;
};

test('strict whole-envelope eye/side proof, with photo, mirror, window, clipping and shadow fallbacks',()=>{
 assert.equal(svc.outside(eye()),true);assert.equal(svc.outside(front()),false);
 assert.equal(svc.outside(eye(view,-Math.PI/2,0)),false,'when just part of the block may be in front, never defer');
 const closeEdge=eye([13114.3,-11804.8],Math.PI/2,0);closeEdge.near=21;closeEdge.updateProjectionMatrix();
 assert.equal(svc.outside(closeEdge),false,'a near-clip plane is not a hidden guarantee');
 for(const side of [0,Math.PI/4,Math.PI*.75,Math.PI,Math.PI*1.25,Math.PI*1.75]){
  for(const pitch of [-.6,0,.73]){
   const c=eye(view,side,pitch);
   if(!svc.outside(c))continue;
   for(let s=540;s<=830;s+=.25){
    const [x,z,y]=svc.path.point(s);
    for(const dx of [-2,2])for(const dz of [-2,2])for(const dy of [.18,5.85]){
     const point=new T.Vector4(x+dx,y+dy,z+dz,1).applyMatrix4(c.matrixWorldInverse);
     const clip=point.clone().applyMatrix4(c.projectionMatrix);
     assert.ok(point.z>0||clip.x<-clip.w||clip.x>clip.w,'each stock corner is outside without division by w');
    }
   }
  }
 }
 function exercise(camera,gl,target=null,changeParent=false,doesDefer=false){
  const world=new T.Scene(),parent=new T.Group(),calls=[],phaseA={d:655,reverse:false},phaseB={d:703,reverse:true};
  world.add(parent);if(changeParent)parent.position.x=4;
  const original=world.onBeforeRender,view=feidongFirstView(T,world,parent,svc.outside,p=>calls.push(p));
  assert.ok(view.defer(phaseA));assert.ok(view.defer(phaseB));
  present(world,camera,gl,target);
  assert.deepEqual(calls,doesDefer?[]:[phaseB]);
  if(doesDefer){present(world,front());assert.deepEqual(calls,[phaseB]);}
  assert.equal(world.onBeforeRender,original);assert.equal(Object.hasOwn(world,'onBeforeRender'),false);
  present(world,front());assert.deepEqual(calls,[phaseB], 'subsequent passes keep the normal renderer hook');
 }
 exercise(eye(),renderer(),null,false,true);
 const streetDisplay={mzDisplay:true};exercise(eye(),renderer(streetDisplay),streetDisplay,false,true);
 exercise(eye(),renderer(null,true)); // actual texture/shadow pass would still need the caster
 exercise(eye(),renderer(null,false,true));
 exercise(eye(),renderer({}),{}); // unsupported reflection/TV framebuffer
 const mirror={texture:{}};exercise(eye(),renderer(mirror),mirror);
 exercise(front(),renderer(mirror),mirror); // reflection or train window seeing the object
 exercise(front(),renderer()); // ordinary frame or photograph
 exercise(closeEdge,renderer());
 exercise(eye(),renderer(),null,true);
 const oblique=eye();oblique.projectionMatrix.elements[11]=-.98;exercise(oblique,renderer());
 exercise(new T.OrthographicCamera(-10,10,10,-10,.1,150),renderer());
 const world=new T.Scene(),parent=new T.Group(),other=()=>{},unarmed=feidongFirstView(T,world,parent,svc.outside,()=>assert.fail('foreign lifecycle'));
 world.add(parent);world.onBeforeRender=other;assert.equal(unarmed.defer({d:100,reverse:false}),false);
 unarmed.stop();assert.equal(world.onBeforeRender,other);
 const implicit=new T.Scene(),group=new T.Group();implicit.add(group);implicit.onBeforeRender=T.Object3D.prototype.onBeforeRender;
 const idle=feidongFirstView(T,implicit,group,svc.outside,()=>assert.fail('discarded cold route'));
 assert.ok(idle.defer({d:100,reverse:false}));idle.stop();
 assert.equal(implicit.onBeforeRender,T.Object3D.prototype.onBeforeRender);assert.ok(Object.hasOwn(implicit,'onBeforeRender'));
});

test('turning onto the track materializes the exact latest pose before this first projection, never on a later frame',()=>{
 const world=new T.Scene(),eager=new T.Group();
 const C=installTransit(ctx,world,transport,ground,()=>true,regional),B=installTransit(ctx,eager,transport,ground,()=>true,regional);
 const backward=eye(),headOn=front(),oldBefore=world.onBeforeRender;
 for(let j=0;j<58;j++){
  const time=22.8+.2*j;C.update(...entrance,0,time,false);B.update(...entrance,0,time,false);
  present(world,backward);assert.ok(!world.getObjectByName(name),'cold arrival must not create a model behind the camera');
 }
 assert.notEqual(world.onBeforeRender,oldBefore,'cold route is permitted to defer');
 C.update(0,0,0,53,false);
 assert.equal(world.onBeforeRender,oldBefore,'leaving clears a never-observed pending route');
 for(let j=0;j<24;j++){C.update(...entrance,0,72.3,false);present(world,backward);}
 C.update(...view,0,73.2,false);B.update(...view,0,73.2,false);eager.updateMatrixWorld();
 present(world,headOn);
 const train=world.getObjectByName(name),running=eager.getObjectByName(name);
 assert.ok(train?.visible&&train.children.length===4);assert.equal(world.onBeforeRender,oldBefore);
 assert.deepEqual(signature(train),signature(running));
 assert.equal(train.userData.railWay,id);
 const identities=train.children.map(x=>x.uuid);
 for(const [viewCam,time] of [[backward,73.7],[backward,88],[headOn,94],[headOn,116]]){
  C.update(...entrance,0,time,false);B.update(...entrance,0,time,false);
  present(world,viewCam);eager.updateMatrixWorld();
  assert.deepEqual(signature(train),signature(running));assert.deepEqual(train.children.map(x=>x.uuid),identities);
 }
});

const coldSeed=612421;
function rng(seed=coldSeed){return ()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};}
function sameSeed(work){
 const old=Math.random;let n=0;const uniform=rng();
 try{Math.random=()=>{n++;return uniform();};const result=work();return {result,calls:n};}
 finally{Math.random=old;}
}
if(process.env.MZ_TEST_FEIDONG_RELEASE==='1'&&process.env.MZ_FEIDONG_HELD_RELEASE&&process.env.MZ_FEIDONG_BASE_RELEASE)
 test('formal A, held B and deferred C: unseen arrival leaves the old random sequence; first actual projection matches B',async t=>{
  const dir=new URL('../release/',import.meta.url),read=n=>readFileSync(new URL('assets/'+n,dir));
  const origin=process.env.MZ_FEIDONG_BASE_RELEASE,hold=process.env.MZ_FEIDONG_HELD_RELEASE;
  const a=await import(pathToFileURL(join(origin,'scenes.js'))),b=await import(pathToFileURL(join(hold,'scenes.js'))),c=await import(new URL('scenes.js',dir));
  const packed=JSON.parse(read('district.json')),{infill:{transport,regional}}=expandMap(packed,read(packed.pathFile));
  function arrive(mod,firstEye=eye()){
   const world=new T.Scene(),app=mod.installTransit(ctx,world,transport,ground,()=>true,regional);
   for(let j=0;j<46;j++){app.update(...entrance,0,22.8+j*.3,false);present(world,firstEye);}
   return {world,app};
  }
  // Warm pre-existing geometry labels and textures equally before resetting
  // the test RNG. The production path never replaces Math.random.
  for(const mod of [a,b,c])arrive(mod,front());
  const readTraffic=mod=>sameSeed(()=>{
   const {world}=arrive(mod),select=residentSelector();
   return {freight:!!world.getObjectByName(name),old:objects(world),
    looks:Array.from({length:24},()=>select(null,false,'pedestrian').design)};
  });
  const A=readTraffic(a),B=readTraffic(b),C=readTraffic(c);
  assert.deepEqual(A,C,'unseen freight must not consume global randomness or change the old actor list');
  assert.equal(A.result.freight,false);assert.equal(B.result.freight,true);assert.ok(B.calls>A.calls);
  assert.notDeepEqual(A.result.looks,B.result.looks);
  const deferred=arrive(c),held=arrive(b),oldHook=T.Object3D.prototype.onBeforeRender;
  assert.ok(!deferred.world.getObjectByName(name),'cold packed arrival deferred its model');
  for(const [time,camera] of [[73.2,front()],[74.2,front()],[90,eye()],[114.8,front()]]){
   deferred.app.update(...view,0,time,false);held.app.update(...view,0,time,false);
   present(deferred.world,camera);present(held.world,camera);
   assert.equal(deferred.world.onBeforeRender,oldHook);
   assert.deepEqual(signature(deferred.world.getObjectByName(name)),signature(held.world.getObjectByName(name)));
  }
  t.diagnostic(JSON.stringify({seed:coldSeed,randomCalls:{A:A.calls,B:B.calls,C:C.calls},sameOldLooks:A.result.looks.every((r,i)=>r===C.result.looks[i]),normalWorldFirstProjectionCompared:true}));
 });
