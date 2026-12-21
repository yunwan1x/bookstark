import assert from 'node:assert/strict';
import {test} from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {linePose} from '../src/landmarks/hub-kit.js';
import {railwaySites} from '../src/transit/regional-rail.js';
import {rollingStock,runConsist,trainKinds,railClass} from '../src/transit/rolling-stock.js';
import {hefeiChanganjiPassenger,prepareChanganjiPassengerStock} from '../src/transit/hefei-changanji-passenger.js';
import {pointRailDistanceSq,railSegmentsDistanceSq} from '../src/transit/hefei-feidong-yunhewan-freight.js';
import {installTransit} from '../src/world/infill-transport.js';
import {expandMap} from '../src/world/map-paths.js';

const read=(dir,name)=>JSON.parse(readFileSync(new URL('../'+dir+'/'+name+'.json',import.meta.url)));
const raw=read('infill','transport'),regions=read('infill','regional'),ground=()=>2;
const way='1581144344',neighbor='1581144343',stationKey='railHub7199441367',name='宁西线 · 长安集站前普客';
const idx=raw.rail.findIndex(r=>r[0]===way),original=raw.rail[idx],site=regions.stations.find(s=>s.key===stationKey);
const observed=[-9286.715674754041,3.13,-835.1795883326129],forward=[-.9119662481549492,-.039189941239172126,-.4083891657865769];
const eps=(a,b,s=1e-6)=>assert.ok(Math.abs(a-b)<s,`${a} != ${b}`);
const plan=hefeiChanganjiPassenger(raw,regions,linePose,ground),straight=plan.path;
const a=straight.point(100),b=straight.point(480),base=straight.point(0),end=straight.point(straight.length);
const vx=(end[0]-base[0])/straight.length,vz=(end[1]-base[1])/straight.length;
const project=({x,y,z})=>[(x-base[0])*vx+(z-base[1])*vz,y,(x-base[0])*vz-(z-base[1])*vx];
const closest=(p)=>Math.sqrt(p.slice(1).reduce((min,v,i)=>Math.min(min,railSegmentsDistanceSq(a,b,p[i],v)),Infinity));
const pixels=(width,height)=>({width,height,data:new Uint8ClampedArray(4*width*height)});
const ctx2d=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
 createImageData:pixels,getImageData:(_x,_y,w,h)=>pixels(w,h)},{get:(o,k)=>o[k]??(()=>{})});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx2d})};
globalThis.Image=class {decode(){return new Promise(()=>{});}};
const ctx={T,dark:{value:0},materials:{unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),
 ball:new T.SphereGeometry(.5,12,8),panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()}};

test('only the confirmed Ningxi chord is eligible, without changing the far station service or any neighboring way',t=>{
 assert.equal(plan.way,way);assert.equal(plan.cars,4);eps(straight.length,721.7298455793549);
 assert.ok(plan.nearby(observed[0],observed[2],640));assert.equal(plan.nearby(0,0,640),false);
 const served=site.path.map(i=>raw.rail[Math.abs(i)-1]);assert.equal(served.length,14);
 assert.ok(served.every(r=>r[0]!==way));assert.ok(served.some(r=>r[0]==='1581144341'));
 const nearRow=raw.rail.find(r=>r[0]===neighbor);
 const near=closest(nearRow[3]),far=Math.min(...served.map(r=>closest(r[3]))),
  active=Math.min(...raw.train.map(([,pts])=>closest(pts))),deck=Math.min(...raw.decks.map(([, , ,w, ,pts])=>closest(pts)-w/2));
 eps(near,4.463864310086317);eps(far,14.866385156782455);eps(active,567.0108896676157);eps(deck,215.05223957687434);
 const point=straight.point(250),cross=[[point[0]-8,point[1]-18,0],[point[0]+8,point[1]+18,0]];
 const reject=(data=raw,r=regions,g=ground)=>assert.equal(hefeiChanganjiPassenger(data,r,linePose,g),null);
 reject({...raw,rail:raw.rail.map(r=>r===original?[way,r[1],1,r[3]]:r)});
 reject({...raw,rail:raw.rail.map(r=>r===nearRow?[...r.slice(0,3),[[...r[3][0]],[r[3][1][0],r[3][1][1]+.11,0]]]:r)});
 reject(raw,{...regions,trackTypes:regions.trackTypes.slice(0,idx)+'f'+regions.trackTypes.slice(idx+1)});
 reject(raw,{...regions,stations:regions.stations.map(s=>s===site?{...s,center:[-9255,-877.65,1.61816]}:s)});
 reject(raw,{...regions,stations:regions.stations.map(s=>s===site?{...s,path:s.path.map((p,i)=>i===5?idx+1:p)}:s)});
 reject({...raw,rail:[...raw.rail,['crossing','',0,cross]]});
 reject({...raw,train:[...raw.train,['competing route',cross]]});
 reject({...raw,decks:[...raw.decks,['deck','bridge','secondary',16,0,cross]]});
 reject({...raw,piers:[...raw.piers,[point[0],point[1],4]]});
 reject(raw,regions,x=>x<-9500?2.03:2);
 t.diagnostic(JSON.stringify({nearAxis:near,oldStationAxis:far,oldActiveRail:active,nearestDeckEdge:deck}));
});

test('a single four-car stock moves continuously in both directions and changes its lamps only while stopped',t=>{
 const offset=8+1.5*23.5,center=t=>plan.stateAt(t).d-offset;
 const speed=(s,h=.001)=>(center(s+h)-center(s-h))/(2*h);
 assert.equal(plan.period,104);
 let maximum=0,accel=0;
 for(let i=0;i<=10400;i++){
  const s=i*.01,p=center(s),v=speed(s);
  eps(p,center(s+17*plan.period));
  assert.ok(p>=169-1e-8&&p<=411+1e-8);
  if(s<=4)eps(p,169);
  if(s>=52&&s<=56)eps(p,411);
  if(s>4.02&&s<51.98)assert.ok(v>0);
  if(s>56.02&&s<103.98)assert.ok(v<0);
  maximum=Math.max(maximum,Math.abs(v));accel=Math.max(accel,Math.abs(speed(s+.001)-speed(s-.001))/.002);
 }
 for(const s of [0,2,4,52,54,56,104])eps(speed(s),0,.00001);
 eps(maximum,9.453125);assert.ok(accel>.60&&accel<.61);
 assert.deepEqual([0,1.99,2,52,53.99,54,104].map(s=>plan.stateAt(s).reverse),[true,true,false,false,false,true,true]);
 const target=250;
 let l=4,r=52;for(let i=0;i<45;i++){const m=(l+r)/2;if(center(m)<target)l=m;else r=m;}
 const t1=(l+r)/2,t2=108-t1;eps(center(t1),target);eps(center(t2),target);
 assert.ok(speed(t1)>0&&speed(t2)<0);
 t.diagnostic(JSON.stringify({peakGameMps:maximum,peakGameMps2:accel,centerAtWitness:target,phases:[t1,t2]}));
});

const vertex=new T.Vector3(),instance=new T.Matrix4(),matrix=new T.Matrix4(),color=new T.Color();
const bounds=(o,space,cb)=>{
 const attr=o.geometry.attributes.position;
 for(let i=0,lim=o.isInstancedMesh?o.count:1;i<lim;i++){
  if(o.isInstancedMesh){o.getMatrixAt(i,instance);matrix.multiplyMatrices(o.matrixWorld,instance);}
  else matrix.copy(o.matrixWorld);
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let k=0;k<attr.count;k++){
   vertex.fromBufferAttribute(attr,k).applyMatrix4(matrix);
   const p=space(vertex);
   for(let n=0;n<3;n++){lo[n]=Math.min(lo[n],p[n]);hi[n]=Math.max(hi[n],p[n]);}
  }
  cb(lo,hi,o,i);
 }
};
const meshList=root=>{const m=[];root.traverse(o=>{if(o.isMesh)m.push(o);});return m;};
const collect=(root,space)=>{
 const out=[];
 for(const o of meshList(root))bounds(o,space,(lo,hi,o,i)=>out.push({lo,hi,o,i}));
 return out;
};
const endLamps=root=>{
 const tail=root.getObjectByName('长安集普客 · 尾端标灯');
 return [0,1,2,3].map(i=>{tail.getColorAt(i,color);return color.getHex();});
};

test('actual train, catenary poles and unchanged station geometry clear the full swept envelope',t=>{
 const root=new T.Group(),stock=rollingStock(ctx,root,'express',plan.stockId,4);
 const instances=meshList(stock.root).filter(o=>o.isInstancedMesh);
 const old=instances.map(o=>o.instanceMatrix.array.slice());
 const marker=prepareChanganjiPassengerStock(ctx,stock);
 assert.equal(typeof marker,'function');marker(false);
 assert.equal(stock.root.name,name);assert.equal(stock.root.userData.railWay,way);
 assert.equal(stock.root.children.length,4);assert.equal(stock.root.userData.variant,'HX 3 客车');
 assert.equal(instances.reduce((n,o,i)=>n+Array.from({length:o.count},(_,j)=>j).filter(j=>{
  for(let k=j*16;k<j*16+16;k++)if(o.instanceMatrix.array[k]!==old[i][k])return true;
  return false;
 }).length,0),10);
 assert.deepEqual(endLamps(stock.root),[0xe4503e,0xe4503e,0x34373a,0x34373a]);
 marker(true);assert.deepEqual(endLamps(stock.root),[0x34373a,0x34373a,0xfff5c2,0xfff5c2]);
 const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
 let partCount=0;
 for(let s=169;s<=411;s+=2){
  runConsist(stock,straight,s+8+1.5*23.5,ground);root.updateMatrixWorld(true);
  const parts=collect(stock.root,project);partCount=parts.length;
  for(const {lo,hi} of parts)for(let i=0;i<3;i++){low[i]=Math.min(lo[i],low[i]);high[i]=Math.max(hi[i],high[i]);}
  for(const o of stock.root.children){assert.ok(o.visible);eps(project(o.position)[2],0);}
 }
 assert.ok(low[0]>=120&&high[0]<=460);
 eps(low[1],2.21);eps(high[1],7.804);
 assert.ok(low[2]>=-1.72&&high[2]<=1.72);
 const wire=2+5.86-.061/2-high[1],dropper=2+6.0-.35/2-high[1];
 assert.ok(wire>.025&&dropper>.020);
 const neighborRow=raw.rail.find(r=>r[0]===neighbor);
 const neighborBed=closest(neighborRow[3])-3.65/2-Math.max(-low[2],high[2]);
 assert.ok(neighborBed>.92);
 let poles=0,mastGap=Infinity,ownGap=Infinity;
 for(const [key,points,step] of [[way,original[3].slice(0,2),58],[neighbor,neighborRow[3],49]]){
  const [[x,z],[X,Z]]=points,A=X-x,B=Z-z,mag=Math.hypot(A,B),cos=B/mag,sin=A/mag;
  const sideHalf=Math.abs(.105*(cos*vz+sin*vx))+.110*Math.abs(sin*vz-cos*vx);
  for(let j=Math.floor(x/step);j*step>X;j--){
   const f=(j*step-x)/A;assert.ok(f>=0&&f<1);
   const q=project({x:x+f*A+cos*2.21,y:2,z:z+f*B-sin*2.21});
   if(q[0]<low[0]-.2||q[0]>high[0]+.2)continue;
   const actual=q[2]>0?q[2]-sideHalf-high[2]:low[2]-q[2]-sideHalf;
   if(key===way)ownGap=Math.min(ownGap,actual);else{mastGap=Math.min(mastGap,actual);poles++;}
  }
 }
 assert.ok(poles>=5&&ownGap>.387&&mastGap>.38);
 const regional=railwaySites(regions,raw.rail,ground).find(s=>s.key===stationKey);
 const originalStation=new T.Group(),originalModel=regional.build(ctx,originalStation,regional,ground);
 assert.equal(originalModel.stock.root.children.length,5);
 originalModel.update(149.9866,{x:observed[0],z:observed[2],flight:false,distance:0});originalStation.updateMatrixWorld(true);
 const structures=collect(originalStation.getObjectByName('长安集站 · 站场'),project);
 const nearest=Math.min(...structures.filter(o=>o.hi[0]>=low[0]&&o.lo[0]<=high[0]&&o.hi[1]>=low[1]&&o.lo[1]<=high[1])
  .map(o=>o.lo[2]>=0?o.lo[2]-high[2]:o.hi[2]<=0?low[2]-o.hi[2]:-1));
 eps(nearest,.42604275613330334);
 t.diagnostic(JSON.stringify({wholeTrain:[low,high],partCount,ownGap,mastGap,neighborBed,wire,dropper,realStationMeshGap:nearest,poles}));
});

const camera=(dir)=>{
 const c=new T.PerspectiveCamera(58,1.6,.12,2400);
 c.position.set(...observed);c.lookAt(c.position.clone().add(new T.Vector3(...dir)));c.updateMatrixWorld(true);return c;
};
const gate=[-9253.058815370841,3.13,-836.7459794130599];
const gateFrame=new T.PerspectiveCamera(58,1.6,.12,2400);
gateFrame.position.set(...gate);
gateFrame.quaternion.set(.06992323525212006,.02362163169539667,-.0016562202625380158,.9972712853694153);
gateFrame.updateMatrixWorld(true);
const backGate=gateFrame.clone();
backGate.quaternion.set(.000008007770025772803,.9975509937153282,-.06994284687912714,.00011420980562112872);
backGate.updateMatrixWorld(true);
const coldPhase=71.324,visiblePhase=84.32406965;
const gl=(shadow=false,target=null,xr=false)=>({isWebGLRenderer:true,shadowMap:{enabled:shadow},
 xr:{enabled:xr,isPresenting:xr},getRenderTarget:()=>target});

test('the entire current vehicle box is independently outside one plane whenever first construction is deferred',t=>{
 const stockPhase=plan.stateAt(coldPhase);
 assert.equal(plan.outside(gateFrame),false);
 assert.equal(plan.outside(gateFrame,stockPhase),true);
 assert.equal(plan.outside(gateFrame,plan.stateAt(2)),false);
 assert.equal(plan.outside(new T.OrthographicCamera(),stockPhase),false);
 const altered=gateFrame.clone();altered.projectionMatrix.elements[4]=.1;
 assert.equal(plan.outside(altered,stockPhase),false);
 let seed=0xce9f31d2,total=0,outside=0;
 const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2**32;};
 const checker=(c,p)=>{
  const q=new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse),corners=[];
  const s=p.d-43.25;
  for(const d of [s-46.825,s+47.286])for(const y of [2.209,7.805])for(const u of [-1.718,1.718]){
   const v=straight.at(d);
   corners.push(new T.Vector4(v.x+u*Math.cos(v.heading),y,v.z-u*Math.sin(v.heading),1).applyMatrix4(q));
  }
  if(plan.outside(c,p)){
   assert.ok([v=>v.w,v=>v.w+v.x,v=>v.w-v.x].some(f=>corners.every(v=>f(v)<-1e-8)));
   assert.ok(!corners.some(v=>v.w>0&&Math.abs(v.x)<v.w&&Math.abs(v.y)<v.w));
   outside++;
  }
  total++;
 };
 const lens=(x,y,z,g,fov=58,aspect=1.6)=>{
  const c=new T.PerspectiveCamera(fov,aspect,.12,4200);c.position.set(x,y,z);c.lookAt(...g);c.updateMatrixWorld(true);return c;
 };
 const mid=straight.point(230);
 for(let i=0;i<6100;i++){
  const p=plan.stateAt(rand()*104),[X,Z]=straight.point(p.d-43.25),y=2+130*rand(),x=mid[0]+(rand()-.5)*1150,z=mid[1]+(rand()-.5)*720;
  const goal=i%3===0?[X,y-(rand()-.5)*120,Z]:[x+(rand()-.5)*320,y+(rand()-.5)*70,z+(rand()-.5)*220];
  const aspect=.68+rand()*1.8,c=lens(x,y,z,goal,34+rand()*55,aspect);
  if(i%8===0)c.setViewOffset(1200,720,Math.floor(rand()*280),Math.floor(rand()*80),900,600);
  checker(c,p);
 }
 for(const t of [0,2,4,19.4998,19.5,23.67593,52,54,56,57.6734,84.32407,88.5999,104]){
  const p=plan.stateAt(t),[x,z]=straight.point(p.d-43.25);
  for(const dz of [-3.014,-.13,-.12,-.04,0,.04,.12,.13,3.014])
   for(const dx of [0,.001,-.001])checker(lens(x+dx,4,z+dz,[x+1,4.01,z+dz+1]),p);
 }
 assert.equal(total,6451);assert.ok(outside>2000);
 t.diagnostic(JSON.stringify({poseCount:total,safelyOutside:outside,recordedGateClock:coldPhase,nearClipCases:351}));
});

test('the first real projection uses the current train pose, without changing existing actors or secondary passes',t=>{
 const away=camera([.08,0,1]),towards=camera(forward);
 assert.equal(plan.outside(away,plan.stateAt(coldPhase)),true);
 assert.equal(plan.outside(towards,plan.stateAt(visiblePhase)),false);
 const make=(d=raw,mode={})=>{
  const scene=new T.Scene(),street={
   ...ctx,changanjiStreetView:c=>[away,towards].includes(c)&&!mode.photo&&!mode.capture
  };
  const result=installTransit(street,scene,d,ground,()=>true,regions);
  return {scene,result,root:scene.children[0]};
 };
 // A name-only negative case keeps each rail tile and old actor setup identical.
 const oldSource={...raw,rail:raw.rail.map(r=>r[0]===way?[way,'',r[2],r[3]]:r)};
 const old=make(oldSource),now=make();
 const worldItems=w=>w.root.children.filter(o=>o.visible&&o.name&&o.name!==name).map(o=>
  [o.name,o.position.toArray(),o.rotation.toArray(),o.children.map(c=>[c.name,c.position.toArray(),c.rotation.toArray(),c.visible])]);
 const current=w=>w.root.getObjectByName(name);
 function update(w,phase){
   w.result.update(observed[0],observed[2],ground(),phase,false);
   w.scene.updateMatrixWorld(true);
 }
 assert.equal(old.result.stats.changanjiPassenger,0);assert.equal(now.result.stats.changanjiPassenger,1);
 for(let n=0;n<26;n++){
  update(old,n);update(now,n);
  const originalRng=Math.random;
  let randomCalls=0;
  try{Math.random=()=>{randomCalls++;return originalRng();};now.scene.onBeforeRender(gl(),now.scene,away,null);}
  finally{Math.random=originalRng;}
  assert.equal(randomCalls,0);assert.equal(current(now),undefined);
 }
 assert.deepEqual(worldItems(now),worldItems(old));
 const phase=31.6;update(now,phase);now.scene.onBeforeRender(gl(),now.scene,towards,null);
 const train=current(now);assert.ok(train?.visible);assert.equal(train.children.length,4);
 for(const [n,c] of train.children.entries()){
  const d=plan.stateAt(phase).d-n*23.5;
  eps(project(c.position)[0],d);eps(project(c.position)[2],0);
  assert.deepEqual(c.getWorldPosition(new T.Vector3()).toArray(),c.position.toArray());
 }
 update(now,77);now.scene.onBeforeRender(gl(),now.scene,towards,null);
 assert.equal(current(now),train);
 const fallback=({shadow=false,target=null,xr=false,view=away,mode={}}={})=>{
   const w=make(raw,mode);for(let n=0;n<18;n++)update(w,n);
   assert.equal(current(w),undefined);w.scene.onBeforeRender(gl(shadow,target,xr),w.scene,view,target);
   assert.ok(current(w)?.visible);eps(project(current(w).children[0].position)[0],plan.stateAt(17).d);
 };
 fallback({shadow:true});
 fallback({target:{name:'private-photo-or-reflection'}});
 fallback({xr:true});
 fallback({mode:{photo:true}});
 fallback({mode:{capture:true},target:{mzDisplay:true}});
 fallback({view:away.clone()}); // Unknown camera, even if the pose itself looks normal.
 t.diagnostic('Old actors match; shadow, private RT, XR, default photo, display capture and an unknown camera attach the current position.');
});

test('the standard release uses the same verified game track and includes the dedicated operation',t=>{
 const p=new URL('../release/assets/district.json',import.meta.url);
 if(!existsSync(p)){t.skip('standard no-ZIP build required for package checks');return;}
 const pack=JSON.parse(readFileSync(p)),map=expandMap(pack,readFileSync(new URL('../release/assets/'+pack.pathFile,import.meta.url)));
 const d=map.infill.transport,r=map.infill.regional;
 const mounted=hefeiChanganjiPassenger(d,r,linePose,ground);assert.equal(mounted?.way,way);
 const closestRoad=Math.min(...map.infill.outer.roads.map(road=>closest(road[5])));
 const closestBridge=Math.min(...map.railBridges.map(rail=>closest(rail.points)));
 eps(closestRoad,85.44276002677745);eps(closestBridge,6428.682904215038);
 const contents=readFileSync(new URL('../release/scenes.js',import.meta.url),'utf8');
 assert.ok(contents.includes(name));assert.ok(contents.includes('合武绕行线 · 桃花店罐车货列'));
 assert.ok(!/from["']\.\/hefei-changanji-passenger\.js/.test(contents),'dangling module import');
 assert.equal(read('release','tool').version,'3.138.190');
 const game=readFileSync(new URL('../release/game.js',import.meta.url),'utf8');
 assert.match(game,/changanjiStreetView:camera=>camera===_7&&\s*__mzGame\?\.photoMode===false&&__mzJournal\?\.capturePending===false/);
 t.diagnostic(JSON.stringify({existingGroundRoad:closestRoad,existingCoreRailBridge:closestBridge}));
});

const sourceBase=process.env.MZ_CHANGANJI_BASE_RELEASE;
if(sourceBase)test('official .190 scene modules: original station, railway and ship submissions remain exact',async t=>{
 const release=new URL('../release/',import.meta.url);
 const A=await import(pathToFileURL(resolve(sourceBase,'scenes.js'))),B=await import(new URL('scenes.js',release));
 const pack=read('release/assets','district'),city=expandMap(pack,readFileSync(new URL('assets/'+pack.pathFile,release)));
 const {transport,regional}=city.infill;
 const onlyStation={...regional,stations:regional.stations.filter(s=>s.key===stationKey),docks:[],parks:[],water:[],piers:[],islands:[]};
 const variants=[A,B].map(mod=>{
  const travel=new T.Scene(),transit=mod.installTransit({...ctx,changanjiStreetView:()=>true},travel,transport,ground,()=>true,regional);
  const world=new T.Scene(),places=mod.regionalSystem(ctx,world,ground,onlyStation,transport,()=>true);
  return {travel,transit,world,places};
 });
 const [old,next]=variants;
 function digest(o){
  const h=createHash('sha256');
  const put=(m)=>h.update(m?Buffer.from(m.buffer,m.byteOffset,m.byteLength):'none');
  o.traverse(node=>{
   h.update(JSON.stringify([node.name,node.type,node.visible,node.castShadow,node.receiveShadow,
    node.position.toArray(),node.quaternion.toArray(),node.scale.toArray(),node.material?.color?.getHexString(),node.material?.transparent]));
   if(node.geometry){
    for(const p of ['position','normal','uv','color'])put(node.geometry.attributes[p]?.array);
    put(node.geometry.index?.array);put(node.instanceMatrix?.array);put(node.instanceColor?.array);
   }
  });
  return h.digest('hex');
 }
 assert.deepEqual(old.places.views,next.places.views);
 let oldVisible=0;
 for(const time of [0,9,15,27,33,44,59,72,99,121,163,213.75]){
  for(const {places,world} of variants){places.update(observed[0],observed[2],time);world.updateMatrixWorld();}
  assert.equal(digest(old.places.root),digest(next.places.root));
  const displayed=next.places.sites[0].model.stock.root;assert.equal(displayed.children.length,5);
  if(displayed.visible)oldVisible++;
 }
 assert.ok(oldVisible>0);
 // Sample an actual old rail actor and a real old vessel at their absolute
 // phase, not just differences between two empty scenes near Chang'anji.
 const slot=2,time=125;
 const [oldTrainName,pts]=transport.train[slot],line=linePose(pts),kind=railClass(oldTrainName);
 const point=line.point((time*trainKinds[kind][2]+line.length*(.25+slot*.137))%(line.length+145));
 const boatId=0,boatSlot=transport.train.length+boatId,boatPath=linePose(transport.ships[boatId]);
 const boatTime=(boatPath.length*.5-boatPath.length*(.25+boatSlot*.137)%boatPath.length+boatPath.length)%boatPath.length/4.3;
 const boatPoint=boatPath.point(boatPath.length*.5);
 function sample(w,p,s){
  for(let n=0;n<14;n++)w.transit.update(p[0],p[1],2,s,false);
  w.travel.updateMatrixWorld();
 }
 for(const w of variants)sample(w,point,time);
 const oldName='市域列车 · '+oldTrainName;
 const oldRail=old.travel.getObjectByName(oldName),matchingRail=next.travel.getObjectByName(oldName);
 assert.ok(oldRail?.visible&&matchingRail?.visible);assert.equal(digest(oldRail),digest(matchingRail));
 for(const w of variants)sample(w,boatPoint,boatTime);
 const oldBoat=old.travel.children[0].children.filter(o=>o.visible&&o.name&&Math.hypot(o.position.x-boatPoint[0],o.position.z-boatPoint[1])<4);
 const matchingBoats=next.travel.children[0].children.filter(o=>o.visible&&o.name&&Math.hypot(o.position.x-boatPoint[0],o.position.z-boatPoint[1])<4);
 assert.ok(oldBoat.length&&oldBoat.some(o=>o.name.includes('船')||o.name.includes('轮')));assert.deepEqual(oldBoat.map(digest),matchingBoats.map(digest));
 const c=camera(forward),renderer={isWebGLRenderer:true,shadowMap:{enabled:false},
  xr:{enabled:false,isPresenting:false},getRenderTarget:()=>null};
 for(const {travel,transit} of variants){
  for(let n=0;n<25;n++)transit.update(observed[0],observed[2],2,23.67593,false);
  travel.updateMatrixWorld();travel.onBeforeRender(renderer,travel,c,null);
 }
 assert.equal(old.travel.getObjectByName(name),undefined);
 const stock=next.travel.getObjectByName(name);
 assert.ok(stock?.visible);
 const sample202=stock.children.map(o=>o.position.clone());
 next.transit.update(observed[0],observed[2],2,84.32407,false);
 next.travel.updateMatrixWorld();next.travel.onBeforeRender(renderer,next.travel,c,null);
 assert.equal(next.travel.getObjectByName(name),stock);
 for(const [i,o] of stock.children.entries())assert.ok(o.position.distanceTo(sample202[i])<.000004);
 assert.deepEqual(endLamps(stock),[0x34373a,0x34373a,0xfff5c2,0xfff5c2]);
 t.diagnostic(JSON.stringify({sameStationFrames:12,oldVisible,oldTrain:oldName,oldBoats:oldBoat.map(o=>o.name),newStock:stock.name}));
});

const heldSource=process.env.MZ_CHANGANJI_HELD_RELEASE;
if(sourceBase&&heldSource)test('exact A / held B / C packed engines: the needless gate allocation disappears, first visible frame and lamps are identical',async t=>{
 const release=new URL('../release/',import.meta.url);
 const [A,B,C]=await Promise.all([sourceBase,heldSource].map(p=>import(pathToFileURL(resolve(p,'scenes.js'))))
  .concat(import(new URL('scenes.js',release))));
 const pack=read('release/assets','district'),city=expandMap(pack,readFileSync(new URL('assets/'+pack.pathFile,release)));
 const {transport,regional}=city.infill,front=camera(forward);
 const mk=mod=>{
  const scene=new T.Scene(),mode={primary:null,photo:false,capture:false};
  const transit=mod.installTransit({...ctx,changanjiStreetView:c=>c===mode.primary&&!mode.photo&&!mode.capture},scene,transport,ground,()=>true,regional);
  return {scene,transit,mode};
 };
 const w=[A,B,C].map(mk);
 const oldHash=(root,excludeNew=false)=>{
  const h=createHash('sha256');
  function walk(o){
   if(excludeNew&&o.name===name)return;
   h.update(JSON.stringify([o.name,o.type,o.visible,o.matrixWorld.elements,o.material?.color?.getHex(),o.material?.name,o.castShadow]));
   for(const array of [o.geometry?.attributes?.position?.array,o.geometry?.attributes?.uv?.array,o.geometry?.attributes?.normal?.array,
    o.geometry?.index?.array,o.instanceMatrix?.array,o.instanceColor?.array])if(array)h.update(Buffer.from(array.buffer,array.byteOffset,array.byteLength));
   for(const c of o.children)walk(c);
  }
  walk(root);return h.digest('hex');
 };
 function frame(w,cam,time,opts={}){
  const {scene,transit,mode}=w,{shadow=false,target=null,xr=false,photo=false,capture=false}=opts;
  mode.primary=cam;mode.photo=photo;mode.capture=capture;
  for(let n=0;n<22;n++)transit.update(cam.position.x,cam.position.z,0,time,false);
  scene.updateMatrixWorld();
  let draws=0;const prev=Math.random;
  try{Math.random=()=>{draws++;return prev();};scene.onBeforeRender(gl(shadow,target,xr),scene,cam,target);}
  finally{Math.random=prev;}
  return {train:scene.getObjectByName(name),draws};
 }
 const cold=w.map(v=>frame(v,gateFrame,coldPhase));
 assert.equal(cold[0].train,undefined);assert.ok(cold[1].train?.visible);assert.equal(cold[2].train,undefined);
 assert.equal(cold[0].draws,0);assert.ok(cold[1].draws>0);assert.equal(cold[2].draws,cold[0].draws);
 assert.ok(w.every(v=>oldHash(v.scene,true)===oldHash(w[0].scene,true)));
 assert.equal(frame(w[2],backGate,coldPhase+.1).train,undefined);
 const [_,b,c]=w.map(v=>frame(v,front,visiblePhase));
 assert.ok(b.train?.visible&&c.train?.visible);
 assert.equal(oldHash(b.train),oldHash(c.train));
 assert.equal(frame(w[2],backGate,visiblePhase+.3).train,c.train);
 assert.ok(c.train.visible);
 for(const t of [0,2,4,23.67593,52,54,56,84.32407,104]){
  const b=frame(w[1],front,t).train,c=frame(w[2],front,t).train;
  assert.equal(oldHash(b),oldHash(c));assert.deepEqual(endLamps(b),endLamps(c));
 }
 for(const opts of [{shadow:true},{photo:true},{capture:true,target:{mzDisplay:true}},{target:{xrScene:false}},{xr:true}]){
  const b=frame(mk(B),gateFrame,coldPhase,opts).train,c=frame(mk(C),gateFrame,coldPhase,opts).train;
  assert.ok(b?.visible&&c?.visible);assert.equal(oldHash(b),oldHash(c));
 }
 t.diagnostic(JSON.stringify({atOriginalGate:coldPhase,randomCallsInActualHook:cold.map(r=>r.draws),
  firstWorldStockSame:true,oldBOnlyComparisonData:true}));
});
