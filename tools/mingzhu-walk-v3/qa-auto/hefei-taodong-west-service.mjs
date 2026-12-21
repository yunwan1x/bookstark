import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {hefeiTaodongWestService,prepareTaodongWestStock} from '../src/transit/hefei-taodong-west-service.js';
import {hefeiNorthHsrPair} from '../src/transit/hefei-north-hsr-pair.js';
import {hefeiXinLixinService} from '../src/transit/hefei-xin-lixin-service.js';
import {linePose} from '../src/landmarks/hub-kit.js';
import {railClass,rollingStock,runConsist,trainKinds} from '../src/transit/rolling-stock.js';
import {installTransit} from '../src/world/infill-transport.js';
import {expandMap} from '../src/world/map-paths.js';

const read=name=>JSON.parse(readFileSync(new URL('../infill/'+name+'.json',import.meta.url)));
const base=read('transport'),region=read('regional'),ground=()=>.18;
const way='93582284',idx=base.rail.findIndex(r=>r[0]===way),row=base.rail[idx],west=hefeiTaodongWestService(base,region,linePose,ground);
const update=(changed)=>({...base,rail:base.rail.map((r,i)=>i===idx?changed:r)});
const eq=(a,b,m=1e-8)=>assert.ok(Math.abs(a-b)<m,String(a)+' vs '+b);
const hook='桃东线 · 西段普速客车',view=[9380.130886467,-15569.097958414];
const g=new Proxy({},{get:(o,k)=>o[k]??(()=>{})});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>g})};
globalThis.Image=class {decode(){return new Promise(()=>{});}};
const ctx={T,materials:{unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),
 ball:new T.SphereGeometry(.5,12,8),panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()}};

test('only the validated conventional west block can start; continuous new overlaps fail closed',()=>{
 assert.equal(row[1],'桃东线');assert.equal(region.trackTypes[idx],'p');
 assert.equal(west.cars,4);assert.equal(west.way,way);assert.equal(west.period,74);
 assert.equal(west.trackTiles.length,2);assert.equal(west.section.length,3);
 const absent=(data,r=region,g=ground)=>assert.equal(hefeiTaodongWestService(data,r,linePose,g),null);
 absent({...base,rail:base.rail.filter(r=>r!==row)});
 absent(update([way,row[1],1,row[3]]));absent(update([way,row[1],0,null]));
 absent(update([way,row[1],0,row[3].slice().reverse()]));
 absent(update([way,row[1],0,row[3].map(([x,z,y],i)=>[x,z+(i===3?.1:0),y])]));
 absent(base,{...region,trackTypes:region.trackTypes.slice(0,idx)+'e'+region.trackTypes.slice(idx+1)});
 absent(base,region,(x)=>x>9550?.35:.18);
 absent({...base,rail:base.rail.filter(r=>r[0]!=='686210431')});
 const p=west.path.point(420),cross=[[p[0]-15,p[1]+19,0],[p[0]+15,p[1]-19,0]];
 absent({...base,train:[...base.train,['同层新列',cross]]});
 absent({...base,rail:[...base.rail,['other','合流轨',0,cross]]});
 absent({...base,decks:[...base.decks,['deck-test','新道路','tertiary',6,0,cross]]});
 absent(base,{...region,stations:[...region.stations,{path:[-(idx+1)]}]});
 // A change to the unmodelled eastern tail must neither select nor move it.
 const beyond=update([way,row[1],0,row[3].slice(0,6).concat([[17000,-11000,0]])]);
 const c=hefeiTaodongWestService(beyond,region,linePose,ground);
 assert.ok(c&&c.path.length===west.path.length&&c.stateAt(42).d===west.stateAt(42).d);
 assert.ok(west.nearby(...view,640));assert.equal(west.nearby(0,0,640),false);
});

test('the same head reference moves smoothly both ways, spends four seconds stopped at each end and does not drift',()=>{
 const d=t=>west.stateAt(t).d,v=(t,h=.001)=>(d(t+h)-d(t-h))/(2*h);
 let top=0,acc=0;
 for(let j=0;j<=7400;j++){
  const t=j*.01;eq(d(t),d(t+74*137));
  assert.ok(d(t)>=306&&d(t)<=438);
  if(t>4.004&&t<36.996)assert.ok(v(t)>0);
  if(t>41.004&&t<73.996)assert.ok(v(t)<0);
  if(t>=0&&t<=4)eq(d(t),306);
  if(t>=37&&t<=41)eq(d(t),438);
  top=Math.max(top,Math.abs(v(t)));acc=Math.max(acc,Math.abs((v(t+.002)-v(t-.002))/.004));
 }
 eq(top,7.5,2e-6);assert.ok(acc>.69&&acc<.71);
 for(const t of [0,2,4,37,39,41,74])eq(v(t),0,.00001);
 assert.deepEqual([0,1.999,2,37,38.999,39,74].map(t=>west.stateAt(t).reverse),[true,true,false,false,false,true,true]);
});

const sq=r=>r*r;
function pointToPath(point,points){
 let best={gap:Infinity,d:0},dist=0;
 for(let i=1;i<points.length;i++){
  const [x,z]=points[i-1],[X,Z]=points[i],dx=X-x,dz=Z-z,len=Math.hypot(dx,dz);
  const f=Math.min(1,Math.max(0,((point.x-x)*dx+(point.z-z)*dz)/sq(len)));
  const gap=Math.hypot(point.x-x-f*dx,point.z-z-f*dz);
  if(gap<best.gap)best={gap,d:dist+f*len};dist+=len;
 }
 return best;
}
function fitRect(x,z,yaw,w,l){return {x,z,s:Math.sin(yaw),c:Math.cos(yaw),w,l};}
function sat(a,b){
 const dx=a.x-b.x,dz=a.z-b.z,dot=Math.abs(a.s*b.s+a.c*b.c),cross=Math.abs(a.s*b.c-a.c*b.s);
 if(Math.abs(dx)>a.w+a.l+b.w+b.l+9||Math.abs(dz)>a.w+a.l+b.w+b.l+9)return Infinity;
 return Math.max(Math.abs(dx*a.s+dz*a.c)-a.l-dot*b.l-cross*b.w,Math.abs(dx*a.c-dz*a.s)-a.w-dot*b.w-cross*b.l,
  Math.abs(dx*b.s+dz*b.c)-b.l-dot*a.l-cross*a.w,Math.abs(dx*b.c-dz*b.s)-b.w-dot*a.w-cross*a.l);
}
function masts(){
 const pieces=[],track=row[3].slice(0,6);
 for(let i=1;i<track.length;i++){
  const [x,z]=track[i-1],[X,Z]=track[i],dx=X-x,dz=Z-z,l=Math.hypot(dx,dz),step=58;
  const c=Math.abs(dx)>Math.abs(dz)?x:z,s=Math.abs(dx)>Math.abs(dz)?dx:dz;
  for(let j=s>0?Math.ceil(c/step):Math.floor(c/step);;j+=Math.sign(s)){
   const f=(j*step-c)/s;if(f>=1)break;
   pieces.push(fitRect(x+dx*f+dz/l*2.21,z+dz*f-dx/l*2.21,Math.atan2(dx,dz),.105,.11));
  }
 }
 return pieces;
}
function bounds(objects){
 return objects.map(car=>{
  const a=new T.Box3().setFromObject(car),mid=a.getCenter(new T.Vector3()).sub(car.position),dims=a.getSize(new T.Vector3()).multiplyScalar(.5);
  return {mid,x:dims.x,y:dims.y,z:dims.z,top:a.max.y,bottom:a.min.y};
 });
}
const members=obj=>{const m=[];obj.traverse(o=>{if(o.isInstancedMesh)m.push(o);});return m;};
const buffers=stock=>members(stock.root).map(mesh=>[mesh.instanceMatrix.array.slice(),mesh.instanceColor.array.slice()]);
test('measure the true stock: only 10 local roof instances move, the wheels stay on the rails and the same four cars stay in bounds',t=>{
 const w=new T.Group(),model=rollingStock(ctx,w,'express',west.stockId,4),legacy=rollingStock(ctx,w,'express',west.stockId,4);
 const comp=buffers(legacy),old=buffers(model),hullIds=model.root.children.map(c=>c.uuid);
 w.updateMatrixWorld(true);const original=bounds(legacy.root.children);
 const toggle=prepareTaodongWestStock(ctx,model);
 assert.equal(typeof toggle,'function');assert.equal(model.root.name,hook);assert.equal(model.root.userData.railWay,way);
 w.updateMatrixWorld(true);const fit=bounds(model.root.children);
 const tail=model.root.getObjectByName('桃东西段 · 尾端标灯');assert.ok(tail?.count===4);
 assert.deepEqual(buffers(legacy),comp);
 let changed=0;
 for(const [i,mesh] of members(model.root).filter(m=>m!==tail).entries()){
  const after=mesh.instanceMatrix.array,was=old[i][0];
  for(let j=0;j<mesh.count;j++)if(Array.from(after.slice(j*16,(j+1)*16)).some((v,k)=>v!==was[k+j*16]))changed++;
 }
 assert.equal(changed,10,'only the two roof shoes and eight rods');
 eq(original[0].top,5.8415,1e-6);eq(fit[0].top,5.574,1e-6);
 for(const [i,v] of fit.entries()){eq(v.bottom,original[i].bottom);eq(v.x,original[i].x);}
 toggle(false);const out=tail.instanceColor.array.slice(),colors=buffers(model).map(r=>r[1]),rev=tail.instanceColor.version;
 toggle(false);assert.equal(tail.instanceColor.version,rev);
 toggle(true);assert.notDeepEqual(tail.instanceColor.array,out);
 assert.notDeepEqual(buffers(model).map(r=>r[1]),colors);
 toggle(false);assert.deepEqual(tail.instanceColor.array,out);
 assert.deepEqual(model.root.children.map(c=>c.uuid),hullIds);

 const nearest=base.rail.filter(r=>['686210431','686210432'].includes(r[0])).flatMap(r=>r[3].slice(1).map(([X,Z],i)=>{
  const [x,z]=r[3][i];return fitRect((x+X)/2,(z+Z)/2,Math.atan2(X-x,Z-z),1.825,Math.hypot(X-x,Z-z)/2+.09);
 }));
 const posts=masts(),viewport=new T.Vector3(),axisPose=new T.Matrix4();
 const axleLocal=model.root.children.map(car=>members(car).flatMap(m=>{
   if(m.geometry!==ctx.materials.round)return [];
   const rows=[];
   for(let k=0;k<m.count;k++){m.getMatrixAt(k,axisPose);const e=axisPose.elements;
    if(Math.abs(e[13]-.43)<.00001&&Math.abs(e[12])<.00001)rows.push(new T.Vector3(0,.43,e[14]));}
   return rows;
 }));
 assert.ok(axleLocal.every(a=>a.length===4));
 let nearBed=Infinity,nearPost=Infinity,minD=Infinity,maxD=-Infinity,axle=0,minY=Infinity,maxRoof=-Infinity;
 for(let j=0;j<=1320;j++){
  const d=306+j*.1;
  toggle(j>660);runConsist(model,west.path,d,ground);model.root.updateMatrixWorld(true);
  for(const [i,car] of model.root.children.entries()){
   assert.ok(car.visible);
   const v=fit[i],mid=car.localToWorld(v.mid.clone()),r=fitRect(mid.x,mid.z,car.rotation.y,v.x,v.z);
   for(const other of nearest)nearBed=Math.min(nearBed,sat(r,other));
   for(const post of posts)nearPost=Math.min(nearPost,sat(r,post));
   for(const x of [v.mid.x-v.x,v.mid.x+v.x])for(const z of [v.mid.z-v.z,v.mid.z+v.z]){
    const p=car.localToWorld(viewport.set(x,v.bottom,z)),q=pointToPath(p,row[3]);
    minD=Math.min(minD,q.d);maxD=Math.max(maxD,q.d);
   }
   for(const p of axleLocal[i])axle=Math.max(axle,pointToPath(car.localToWorld(p.clone()),row[3]).gap);
   minY=Math.min(minY,car.position.y+v.bottom);maxRoof=Math.max(maxRoof,car.position.y+v.top);
  }
 }
 assert.ok(minD>212&&maxD<445);eq(minY,.39,1e-6);
 eq(maxRoof,5.984,1e-6);
 assert.ok(ground()+5.8295-maxRoof>.02549&&ground()+5.825-maxRoof>.02099);
 assert.ok(axle<.05&&nearBed>2.80&&nearPost>.23,[axle,nearBed,nearPost]);
 let meshes=0;model.root.traverse(o=>meshes+=+!!o.isMesh);assert.equal(meshes,68);
 t.diagnostic(JSON.stringify({lengthLimits:[minD,maxD],trackWheelBottom:minY,roof:maxRoof,axle,nearBed,nearPost,meshes}));
});

test('world attachment waits for track tiles, streams one train, and keeps old actor identities and poses exact',()=>{
 const ordinary=new T.Group(),candidate=new T.Group();
 const A=installTransit(ctx,ordinary,base,ground,()=>true,{...region,trackTypes:region.trackTypes.slice(0,idx)+'f'+region.trackTypes.slice(idx+1)}),
  B=installTransit(ctx,candidate,base,ground,()=>true,region);
 assert.equal(A.stats.train,B.stats.train);assert.equal(A.stats.railShuttles,B.stats.railShuttles);
 assert.equal(A.stats.taodongWest,0);assert.equal(B.stats.taodongWest,1);
 const snapshot=w=>w.children[0].children.filter(o=>o.name&&o.name!==hook).map(o=>[
  o.name,o.visible,o.position.toArray(),o.rotation.toArray(),o.children.map(c=>[c.visible,c.position.toArray(),c.rotation.toArray()])
 ]);
 function tick(p,t){A.update(...p,0,t,false);B.update(...p,0,t,false);assert.deepEqual(snapshot(ordinary),snapshot(candidate));}
 tick([0,0],0);assert.equal(candidate.getObjectByName(hook),undefined);
 tick(view,5);assert.equal(candidate.getObjectByName(hook),undefined,'the first map tile cannot draw a floating train');
 for(let i=0;i<24;i++)tick(view,5);
 const stock=candidate.getObjectByName(hook);assert.ok(stock?.visible&&stock.children.every(c=>c.visible));
 const inOrder=stock.children.map(o=>o.uuid),signature=()=>stock.children.map(c=>[c.position.toArray(),c.rotation.toArray()]);
 tick(view,16);const m=signature();tick(view,18);assert.notDeepEqual(signature(),m);
 tick(view,37.1);const stop=signature();tick(view,39.1);assert.deepEqual(signature(),stop,'direction change does not move or rotate a car');
 tick(view,53);assert.notDeepEqual(signature(),stop);
 tick([0,0],67);assert.equal(stock.visible,false);
 for(let i=0;i<24;i++)tick(view,86);
 assert.ok(stock.visible);assert.deepEqual(stock.children.map(o=>o.uuid),inOrder);
 assert.equal(candidate.getObjectByName(hook),stock);
 const older=base.train.map(([name,p])=>({path:linePose(p),kind:railClass(name)}));
 const north=hefeiNorthHsrPair(base,linePose),lixin=hefeiXinLixinService(base,linePose);
 for(const [i,actor] of older.entries())for(const t of [57,58]){
  const {path,kind}=actor,d=(t*trainKinds[kind][2]+path.length*(.25+i*.137))%(path.length+145);
  tick(path.point(d).slice(0,2),t);
 }
 for(const [i,p] of base.ships.entries()){
  const path=linePose(p),t=52,d=(t*4.3+path.length*(.25+(7+i)*.137))%path.length;
  tick(path.point(d).slice(0,2),t);
 }
 tick(north.path.point(north.headAt(57)).slice(0,2),57);
 tick(lixin.path.point(lixin.stateAt(57).d).slice(0,2),57);
 assert.ok(snapshot(ordinary).length>=13,'old through trains, vessels and the existing local services were sampled');
});

// After the normal no-ZIP build, opt in to test its actual browser module
// graph and packed map, never the looser source-only module resolution.
if(process.env.MZ_TEST_WEST_RELEASE==='1')test('formal scenes entry imports with the shipped graph and starts the west train',async t=>{
 const {installTransit:installed}=await import('../release/scenes.js');
 const read=n=>readFileSync(new URL('../release/assets/'+n,import.meta.url));
 const packed=JSON.parse(read('district.json'));
 const {infill:{transport,regional}}=expandMap(packed,read(packed.pathFile));
 const scene=new T.Group(),runtime=installed(ctx,scene,transport,ground,()=>true,regional);
 assert.deepEqual(transport.train.map(([name])=>name),base.train.map(([name])=>name));
 assert.equal(runtime.stats.train,transport.train.length+Number(!!hefeiNorthHsrPair(transport,linePose)));
 assert.equal(runtime.stats.railShuttles,1);
 for(let i=0;i<24;i++)runtime.update(...view,0,16,false);
 const train=scene.getObjectByName(hook);
 assert.equal(runtime.stats.taodongWest,1);
 assert.ok(train?.visible&&train.children.length===4&&train.children.every(c=>c.visible));
 const lead=train.children[0];
 const beforeEast=lead.position.clone();
 runtime.update(...view,0,17,false);const east=lead.position.clone().sub(beforeEast);
 runtime.update(...view,0,62,false);const beforeWest=lead.position.clone();
 runtime.update(...view,0,63,false);const west=lead.position.clone().sub(beforeWest);
 assert.ok(east.x>5&&west.x< -5,[east.x,west.x]);
 assert.equal(scene.getObjectByName(hook),train);
 t.diagnostic(`Same four published-stock cars: ${east.length().toFixed(3)} m eastbound and ${west.length().toFixed(3)} m westbound per sampled second.`);
});
