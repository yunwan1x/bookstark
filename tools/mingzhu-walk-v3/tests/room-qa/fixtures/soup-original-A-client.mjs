// DRAFT, do not launch. Task client only for the verified shared room QA host.
// Actual ordinary fictional room, never a geographic venue or full game entry.
import {T,ActorT,Renderer} from './qa-engine-bridge.mjs';
import {buildingRoom} from './city-rooms.js';
import {streetMaterials} from './community-street.js';
import {contactTexture} from './atmosphere.js';
import {createCharacterFactory} from './characters.js';
import {loadProps} from './city-props.js';
import {retailRecipe,goods} from './tenants.js';
import {suiteInfo,suitePlan} from './building-plan.js';
import {randomStream} from './city-simulation.js';
import {loadCitySurfaces,citySurfaceUniforms} from './city-surfaces.js';
import {furnishSuite} from './room-furniture.js';
import {roomClear} from './road-clearance.js';
const W=1040,H=720,aspect=W/H,pi=Math.PI,seed=731527;
const fixed=[
 {label:'P0',brand:81,front:5,index:0,soup:true,marker:true},
 {label:'P1',brand:82,front:4,index:2,soup:true,marker:true},
 {label:'P2',brand:85,front:1,index:1,soup:true,marker:true},
 {label:'N0',brand:89,front:1,index:-1,soup:false,marker:false},
 {label:'N1',brand:81,front:5,index:0,soup:false,marker:false}
];
class SoupGate extends Error{constructor(code){super(code);this.qaCode=code;}}
const ensure=(ok,code)=>{if(!ok)throw new SoupGate(code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const p3=Math.fround;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const digest=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
function makeEntry(c){
 const t=retailRecipe(c.brand);
 ensure(t?.category==='food'&&t.display==='bread'&&t.front===c.front&&t.items.length===3,'canonical-food');
 ensure(t.items.findIndex(x=>x.id==='food-2')===c.index&&t.items.every(x=>goods.get(x.id)===x),'canonical-sku');
 // Fixed fictional input data (not a real owner or selected location). Scope proof is separate.
 // Marker name must be agreed and byte-locked with future product author before B.
 return {bay:true,storeDoor:true,building:true,tenant:t,seed:4000+c.brand,kind:1,size:0,levels:1,x:0,z:0,width:4,exitYaw:0,
  road:'虚构街巷',arcade:true,parent:1900000+c.brand,unit:1,number:1,hint:'匿名虚构小店',accent:t.tone,generated:true,zone:'residential',
  name:t.name+' · 匿名虚构小店',label:'街坊商铺',text:'模拟 · '+t.name,key:'anonymous-qa',coords:[0,0,pi,0],...(c.marker?{genericFoodSoupQualified:true}:{})};
}
function identify(scene,plan,index,m){
 const shops=plan.zones.filter(z=>z.type==='shop');ensure(shops.length===2,'two-original-shops');
 const ms=[];scene.traverse(o=>{if(o.isInstancedMesh&&o.geometry===m.ball&&o.material===m.shape)ms.push(o);});
 ensure(ms.length===1,'one-original-stock-batch');
 const mesh=ms[0],a=mesh.instanceMatrix.array,co=mesh.instanceColor?.array,color=new T.Color('#d69b57');
 ensure(a instanceof Float32Array&&co instanceof Float32Array,'original-matrix-color');
 let total=0;const targets=[],seen=new Set();
 for(const zone of shops)for(let i=0;i<3;i++)for(let j=0;j<4;j++)for(let l=-2;l<=2;l++){
  const x=zone.x+zone.side*.36,y=.16+j*.54+.11,z=zone.z+(i-1)*1.65+l*.27,hits=[];
  for(let k=0;k<mesh.count;k++){const o=k*16;
   if(Object.is(a[o],p3(.24))&&Object.is(a[o+5],p3(.15))&&Object.is(a[o+10],p3(.24))&&Object.is(a[o+12],p3(x))&&Object.is(a[o+13],p3(y))&&Object.is(a[o+14],p3(z))&&a[o+15]===1&&
   [1,2,3,4,6,7,8,9,11].every(t=>Math.abs(a[o+t])<1e-9)&&Object.is(co[k*3],p3(color.r))&&Object.is(co[k*3+1],p3(color.g))&&Object.is(co[k*3+2],p3(color.b)))hits.push(k);
  }
  ensure(hits.length===1&&!seen.has(hits[0]),'unique-original-stock-ball');seen.add(hits[0]);total++;
  if(i===index&&j===2&&l===0)targets.push({side:zone.side,row:hits[0],x,y,z});
 }
 ensure(total===120&&targets.length===(index>=0?2:0),'original-stock-120-target-count');
 return {mesh,targets,total};
}
function actualFloor(scene,plan,m){
 const rows=[];scene.traverse(o=>{if(!o.isInstancedMesh||o.geometry!==m.unit)return;
  const a=o.instanceMatrix.array;for(let i=0;i<o.count;i++){const j=i*16;if(Object.is(a[j],p3(plan.W*2))&&Object.is(a[j+5],p3(.22))&&Object.is(a[j+10],p3(plan.D*2))&&a[j+12]===0&&Object.is(a[j+13],p3(-.11))&&a[j+14]===0&&[1,2,3,4,6,7,8,9,11].every(k=>Math.abs(a[j+k])<1e-9))rows.push(o.material);}
 });ensure(rows.length===1,'one-actual-floor-material');return rows[0];
}
async function awaitActualAssets(floor){
 const limit=performance.now()+10000;
 while(performance.now()<limit){
  const image=floor.map?.image;
  if(citySurfaceUniforms.mzCityAtlasReady.value===1&&floor.map?.isCanvasTexture&&image?.complete===true&&image.naturalWidth>0&&image.naturalHeight>0)return true;
  await delay(20);
 }
 throw new SoupGate('actual-floor-or-atlas-not-ready');
}
function actualResourceProof(scene,m){
 let lights=0,casters=0,actors=0,meshes=0,instances=0,triangles=0;
 const propKinds=new Set(),geo=new Set(),mat=new Set();
 scene.traverse(o=>{
  if(o.isLight){lights++;if(o.castShadow)casters++;}
  if(!o.isMesh)return;meshes++;const g=o.geometry,position=g?.attributes?.position,color=g?.attributes?.color,index=g?.index;
  geo.add(g);for(const q of Array.isArray(o.material)?o.material:[o.material])mat.add(q);
  const n=o.isInstancedMesh?o.count:1;instances+=n;triangles+=((index?.count??position?.count??0)/3)*n;
  if(o.isSkinnedMesh&&o.constructor===ActorT.SkinnedMesh&&g.attributes.skinIndex&&g.attributes.skinWeight&&o.visible)actors++;
  // Actual binary model headers: stock sofa_02 1070v/4947 indices, coffee table 1034v/2550 indices.
  if(o.isInstancedMesh&&g!==m.unit&&color&&o.material?.vertexColors){if(position.count===1070&&index?.count===4947)propKinds.add('sofa');if(position.count===1034&&index?.count===2550)propKinds.add('table');}
 });
 ensure(actors>0&&propKinds.size===2&&casters===0,'actual-actor-props-no-shadow-coupling');
 return {lights,casters,actors,propKinds:propKinds.size,meshes,instances,triangles,geometries:geo.size,materials:mat.size};
}
function diff(a,b){ensure(a.length===b.length,'rgba-length');let rgb=0,alpha=0,nonopaque=0;for(let i=0;i<a.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])rgb++;if(a[i+3]!==b[i+3])alpha++;if(a[i+3]!==255||b[i+3]!==255)nonopaque++;}return {rgb,alpha,nonopaque};}
// External QA metadata preflight, not a substitute for the actual rendered room.
// Tracked qa-auto/furnished-room.mjs original block collector and 15cm BFS,
// with actual roomClear radius .30 and continuous axis-aligned sweep validation.
const routeExpected=Object.freeze({P0:{mirror:-1,leftLegs:4,rightLegs:1,minMicrometres:70000,leftSteps:64,rightSteps:25},P1:{mirror:-1,leftLegs:4,rightLegs:1,minMicrometres:70000,leftSteps:45,rightSteps:25},P2:{mirror:1,leftLegs:8,rightLegs:1,minMicrometres:4138,leftSteps:71,rightSteps:25}});
const routeRadius=.30,routeGrid=.15,routeEpsilon=1e-8;
const nearPoint=(a,b,eps=1e-7)=>Math.abs(a[0]-b[0])<=eps&&Math.abs(a[1]-b[1])<=eps;
function collectOriginalRoomMetadata(entry,info,plan){
 const {W,D,zones,walls}=plan,solids=[],spots=[];
 const block=(x,z,w,h)=>{ensure([x,z,w,h].every(Number.isFinite)&&w>0&&h>0,'original-route-block-shape');solids.push([x,z,w/2,h/2]);};
 for(const wall of walls)block(...wall);
 // This is the existing tracked furnished-room metadata-only QA collector.
 // No actual renderer/scene uses these visual no-ops. Run before loadProps(T).
 const noop=()=>{},k={box:noop,ball:noop,cyl:noop,leaves:noop,rod:noop,face:noop};
 furnishSuite({entry,k,v:{board:noop},block,person:(x,z,id,role,activity)=>{if(!activity?.seated)block(x,z,.32,.32);},
  spot:(x,z,text,run,r=1.52)=>spots.push({x,z,text,r}),dispatch:{state:{cityLife:{goods:0,bag:{}}}}},plan,info);
 ensure(solids.length===10&&spots.length===9&&zones.filter(z=>z.type==='shop').length===2,'original-route-metadata-count');
 // Original city-rooms entry action precedes furnishSuite; no room-specific coordinates are emitted.
 const actions=[{x:0,z:D-.65,text:'',r:1.49},...spots];
 const open=p=>Math.abs(p[0])<W-.09-routeRadius&&Math.abs(p[1])<D-.09-routeRadius&&roomClear(solids,p[0],p[1],routeRadius);
 const clearance=(a,b)=>{
  if(!nearPoint([a[0],0],[b[0],0])&&!nearPoint([0,a[1]],[0,b[1]]))return -Infinity;
  let min=Math.min(W-.09-routeRadius-Math.max(Math.abs(a[0]),Math.abs(b[0])),D-.09-routeRadius-Math.max(Math.abs(a[1]),Math.abs(b[1])));
  const minX=Math.min(a[0],b[0]),maxX=Math.max(a[0],b[0]),minZ=Math.min(a[1],b[1]),maxZ=Math.max(a[1],b[1]);
  for(const [x,z,w,h] of solids){const dx=Math.max(0,x-w-maxX,minX-(x+w)),dz=Math.max(0,z-h-maxZ,minZ-(z+h));min=Math.min(min,Math.hypot(dx,dz)-routeRadius);}
  return min;
 };
 const edge=(a,b)=>open(a)&&open(b)&&clearance(a,b)>=routeEpsilon;
 function nearAction(p){let best,dist=Infinity;for(const a of actions){const d=Math.hypot(a.x-p[0],a.z-p[1]);if(d>=a.r||d>=dist)continue;
   if(walls.some(([x,z,w,h])=>{if(w>h){if((p[1]-z)*(a.z-z)>=0)return false;return Math.abs(p[0]+(a.x-p[0])*(z-p[1])/(a.z-p[1])-x)<w/2;}
    if((p[0]-x)*(a.x-x)>=0)return false;return Math.abs(p[1]+(a.z-p[1])*(x-p[0])/(a.x-p[0])-z)<h/2;}))continue;
   best=a;dist=d;}return best;}
 return {solids,spots,open,edge,clearance,nearAction};
}
function originalRoomRoute(plan,info,entry,c){
 const expect=routeExpected[c.label],meta=collectOriginalRoomMetadata(entry,info,plan),{open,edge,clearance}=meta;
 ensure(expect&&info.mirror===expect.mirror,'original-route-mirror');
 const shops=plan.zones.filter(z=>z.type==='shop'),targetZ=shops[0].z+(c.index-1)*1.65;
 ensure(Math.abs(targetZ-(shops[1].z+(c.index-1)*1.65))<1e-9,'original-route-targets');
 // These are exactly the prior approved anonymous local normal viewing endpoints.
 const start=[0,plan.D-1.37],left=[-2.20,targetZ],right=[2.20,targetZ];
 ensure(open(start)&&open(left)&&open(right),'original-route-endpoints-clear');
 const q=[{i:0,j:0,p:start,prev:-1}],seen=new Set(['0/0']);let answer=null,visited=0;
 function connect(a,b){if(Math.abs(a[0]-b[0])>routeGrid*1.01||Math.abs(a[1]-b[1])>routeGrid*1.01)return null;
  for(const m of [[b[0],a[1]],[a[0],b[1]]])if(edge(a,m)&&edge(m,b))return [m,b];
  return null;}
 for(let h=0;h<q.length;h++){
  const node=q[h];visited++;const suffix=connect(node.p,left);
  if(suffix){const head=[];for(let j=h;j>=0;j=q[j].prev)head.push(q[j].p);answer=head.reverse().concat(suffix);break;}
  for(const [di,dj] of [[-1,0],[1,0],[0,-1],[0,1]]){const i=node.i+di,j=node.j+dj,key=i+'/'+j;if(seen.has(key))continue;
   const p=[start[0]+i*routeGrid,start[1]+j*routeGrid];if(!open(p)){seen.add(key);continue;}if(!edge(node.p,p))continue;
   seen.add(key);q.push({i,j,p,prev:h});ensure(q.length<=5000,'original-route-bfs-bound');}
 }
 ensure(answer,'original-route-no-legal-bfs-path');
 const cleaned=[];
 for(const p of answer){if(cleaned.length&&nearPoint(cleaned.at(-1),p))continue;
  if(cleaned.length>=2){const a=cleaned.at(-2),b=cleaned.at(-1),axisX=Math.abs(a[1]-b[1])<=1e-9&&Math.abs(b[1]-p[1])<=1e-9,axisZ=Math.abs(a[0]-b[0])<=1e-9&&Math.abs(b[0]-p[0])<=1e-9;
   if((axisX||axisZ)&&edge(a,p)){cleaned[cleaned.length-1]=p;continue;}}
  cleaned.push(p);
 }
 const rightPath=[left,right],minGap=path=>Math.min(...path.slice(1).map((p,i)=>clearance(path[i],p)));
 ensure(nearPoint(cleaned[0],start)&&nearPoint(cleaned.at(-1),left)&&cleaned.slice(1).every((p,i)=>edge(cleaned[i],p))&&edge(left,right),'original-route-continuous-sweep');
 const minMicrometres=Math.round(Math.min(minGap(cleaned),minGap(rightPath))*1e6);
 ensure(cleaned.length-1===expect.leftLegs&&rightPath.length-1===expect.rightLegs&&minMicrometres>=expect.minMicrometres,'original-route-preflight-not-prior-proof');
 const item=entry.tenant.items[c.index];for(const p of [left,right]){const a=meta.nearAction(p);ensure(a?.text?.includes(item.name)&&a.text.includes('¥'+item.price),'original-route-f-preflight');}
 const countSteps=path=>path.slice(1).reduce((n,p,i)=>n+Math.ceil((Math.abs(p[0]-path[i][0])+Math.abs(p[1]-path[i][1])-1e-9)/(.05*3.55)),0);
 const leftPlannedSteps=countSteps(cleaned),rightPlannedSteps=countSteps(rightPath);ensure(leftPlannedSteps===expect.leftSteps&&rightPlannedSteps===expect.rightSteps,'original-route-step-count');
 const aggregate={label:c.label,mirror:info.mirror,blocks:meta.solids.length,spots:meta.spots.length,visited,leftLegs:cleaned.length-1,rightLegs:rightPath.length-1,leftPlannedSteps,rightPlannedSteps,minimumClearanceMicrometres:minMicrometres,originalF2of2:true};
 return {plan,meta,start,left,right,leftPath:cleaned,rightPath,aggregate};
}

let ran=false;
export async function runSoupOriginalA(){
 ensure(!ran,'single-fixture-invocation');ran=true;
 const out={status:'HOLD',error:null,frames:[],actualFixtures:[],counts:{normal:0,hidden:0,restore:0,inventory:0,moveFrames:0,toast:0},routePreflight:[],routeActual:[],closed:false};
 let renderer,m,contact,avatar,gl,active,scene,camera,realRender,phase='browser-init',rng=seed,rngCalls=0;
 const originalRandom=Math.random;
 const toast=()=>{out.counts.toast++;}; // External UI observation sink only; not a product substitute.
 function frame(key=null,dt=0){ensure(active&&renderer,'actual-room-owner');active.frame(renderer,aspect,new Set(key?[key]:[]),dt,0,toast);if(dt>0)out.counts.moveFrames++;ensure(scene&&camera,'actual-production-render-captured');}
 function rgba(){const b=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,b);ensure(gl.getError()===gl.NO_ERROR,'readback-error');return b;}
 function png(){const s=renderer.domElement.toDataURL('image/png');ensure(s.startsWith('data:image/png;base64,'),'png-format');return s.slice(22);}
 function captureMeta(){return {cameraKey:new TextEncoder().encode(JSON.stringify([camera.position.toArray(),camera.quaternion.toArray(),camera.projectionMatrix.elements])),draws:renderer.info.render.calls,triangles:renderer.info.render.triangles};}
 async function record(label,kind,pixels,png64,meta){
  ensure(pixels.length===W*H*4&&pixels.every((v,i)=>i%4!==3||v===255),'actual-frame-alpha');
  // Only anonymous local camera hash, no raw position/identity, and no raw RGBA transferred.
  const r={phase:label,kind,width:W,height:H,png:png64,rgbaSHA:await digest(pixels),cameraSHA:await digest(meta.cameraKey),draws:meta.draws,triangles:meta.triangles};
  out.frames.push(r);return r;
 }
 async function normal(label){frame();const a=rgba(),image=png(),meta=captureMeta();await record(label,'normal',a,image,meta);out.counts.normal++;return a;}
 async function visible(label,normalPixels,mesh,row){
  const a=mesh.instanceMatrix.array,o=row*16,old=a.slice(o,o+16);ensure(old.length===16,'original-row-snapshot');let hidden,hpng,hmeta;
  // Isolated anonymous external visibility diagnostic only: one original row, actual same renderer.
  // Always restore all 16 Float32 values before any await. No product scene/source write.
  try{a[o+12]=10000;mesh.instanceMatrix.needsUpdate=true;renderer.render(scene,camera);hidden=rgba();hpng=png();hmeta=captureMeta();}
  finally{a.set(old,o);mesh.instanceMatrix.needsUpdate=true;}
  renderer.render(scene,camera);const restored=rgba(),r=diff(normalPixels,restored),d=diff(normalPixels,hidden);
  ensure(r.rgb===0&&r.alpha===0&&r.nonopaque===0&&old.every((v,i)=>Object.is(v,a[o+i])),'exact-old-row-restore');
  ensure(d.rgb>=36&&d.alpha===0&&d.nonopaque===0,'old-target-visible');out.counts.restore++;
  await record(label+'_hidden','hidden',hidden,hpng,hmeta);out.counts.hidden++;return {actualChangedPixels:d.rgb,alphaDifferences:d.alpha,restoredRGBAExact:true};
 }
 function followLegalRoute(path,route){
  const meta=route.meta;let steps=0,min=Infinity;ensure(nearPoint(active.position,path[0],1e-6),'actual-route-start');
  for(let i=1;i<path.length;i++){
   const goal=path[i],from=path[i-1],axis=Math.abs(goal[0]-from[0])>1e-7?0:1,other=1-axis,positive=axis===0?'KeyD':'KeyS',negative=axis===0?'KeyA':'KeyW';let n=0;
   ensure(Math.abs(goal[other]-from[other])<=1e-7&&meta.edge(from,goal)&&nearPoint(active.position,from,1e-6),'actual-route-preflight-leg');
   while(Math.abs(active.position[axis]-goal[axis])>1e-6){
    const before=active.position.slice(0,2),sg=goal[axis]-before[axis],dt=Math.min(.05,Math.abs(sg)/3.55);frame(sg>0?positive:negative,dt);
    const after=active.position.slice(0,2);ensure(Math.sign(after[axis]-before[axis])===Math.sign(sg)&&Math.abs(after[axis]-before[axis])>1e-9&&Math.abs(after[other]-before[other])<=1e-7&&Math.abs(after[other]-goal[other])<=1e-6&&meta.edge(before,after),'original-walk-blocked');
    min=Math.min(min,meta.clearance(before,after));ensure(++n<200&&out.counts.moveFrames<=720,'original-walk-bound');steps++;
   }
   ensure(nearPoint(active.position,goal,1e-6),'actual-route-leg-end');
  }
  ensure(Number.isFinite(min),'actual-route-clearance');return {legs:path.length-1,steps,minimumClearanceMicrometres:Math.round(min*1e6)};
 }
 function yaw(y){active.orbit((active.position[2]-y)/.005,0,true);ensure(Math.abs(active.position[2]-y)<1e-8,'original-orbit-yaw');}
 function aim(t,side){yaw(side*pi/2);const p=active.position,pitch=Math.atan2(t.y-(p[3]+1.66),Math.hypot(t.x-p[0],t.z-p[1]));active.orbit(0,-pitch/.003,false);}
 function closeRoom(){if(!active)return null;const own=scene,expected=[];let released=0;if(own)own.traverse(o=>{if(o.isInstancedMesh&&!o.userData.sharedVenueActor){expected.push(o);o.addEventListener('dispose',()=>released++);}});const room=active;active=null;room.dispose();ensure(own&&own.children.length===0&&released===expected.length&&!document.querySelector('dialog.mz-counter'),'actual-room-dispose');return {instancedOwners:expected.length,released};}
 try{
  Math.random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;rngCalls++;return rng/4294967296;};
  phase='route-preflight';const routes=new Map();
  // Explicit metadata-only preflight before the real renderer/asset factory. No product rendering is substituted.
  for(const c of fixed.filter(c=>c.soup)){
   const before=rngCalls,entry=makeEntry(c),initial=suiteInfo(entry,1,1,1),info={...initial,name:entry.tenant.name,tenant:entry.tenant,address:entry.hint,color:entry.tenant.tone};
   ensure(!info.decor&&!info.program&&!info.plan&&info.tenant===entry.tenant,'anonymous-original-suite');const plan=suitePlan(entry,info);ensure(plan.W===5&&plan.D===5.7,'original-generic-plan');
   const route=originalRoomRoute(plan,info,entry,c);ensure(rngCalls===before,'route-preflight-rng');routes.set(c.label,route);out.routePreflight.push(route.aggregate);
  }
  ensure(out.routePreflight.length===3,'route-preflight-count');phase='browser-init';
  renderer=new Renderer({antialias:true,powerPreference:'high-performance'});renderer.localClippingEnabled=true;
  // Original ordinary-room fixture profile; neutral host defaults remain untouched.
  renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=1;
  renderer.setPixelRatio(1);renderer.setSize(W,H,false);document.body.appendChild(renderer.domElement);
  gl=renderer.getContext();ensure(gl instanceof WebGL2RenderingContext&&gl.getContextAttributes().antialias&&gl.getParameter(gl.SAMPLES)>=4,'actual-webgl2-aa4');
  out.renderer={webgl2:true,samples:gl.getParameter(gl.SAMPLES),viewport:[W,H],sameProductionNamespace:true,shadowEnabled:renderer.shadowMap.enabled,shadowAuto:renderer.shadowMap.autoUpdate};
  realRender=renderer.render.bind(renderer);renderer.render=(s,c)=>{scene=s;camera=c;return realRender(s,c);};
  phase='browser-assets';loadCitySurfaces(T);contact=contactTexture(T);m=streetMaterials(T,contact);
  avatar=createCharacterFactory(ActorT,{faceRandom:randomStream('mingzhu/session/'+seed+'/resident-faces'),bagRandom:randomStream('mingzhu/session/'+seed+'/resident-bags')});
  await Promise.all([avatar.ready,loadProps(T),document.fonts.ready]);
  for(const c of fixed){
   phase='anonymous-entry';const entry=makeEntry(c),initial=suiteInfo(entry,1,1,1),info={...initial,name:entry.tenant.name,tenant:entry.tenant,address:entry.hint,color:entry.tenant.tone};
   ensure(!info.decor&&!info.program&&!info.plan&&info.tenant===entry.tenant,'anonymous-original-suite');const plan=suitePlan(entry,info);ensure(plan.W===5&&plan.D===5.7,'original-generic-plan');
   // Data-only anonymous test boundary. No counterfeit dispatch implementation, no purchases.
   // The actual counter opens/reads this isolated state and closes. Any attempted transaction lacks a handler and fails closed.
   const state={cash:100,cityLife:{goods:0,bag:{},shift:0,hotel:null,until:0}},dispatch=Object.freeze({state}),initialState=JSON.stringify(state);
   phase='actual-building-room';scene=null;camera=null;active=buildingRoom(T,m,entry,avatar,dispatch);ensure(active.visit===entry,'actual-building-room-owner');
   phase='first-original-frame';frame();const floor=actualFloor(scene,plan,m);
   phase='stable-original-assets';await awaitActualAssets(floor);await document.fonts.ready;frame();
   const stock=identify(scene,plan,c.index,m),resources=actualResourceProof(scene,m),meta={label:c.label,recipe:c.brand,front:c.front,index:c.index,marker:c.marker,stockRows:stock.total,oldTargetRows:stock.targets.length,resources,initialRngCalls:rngCalls,visible:[]};
   phase='normal-entry';await normal(c.label+'_entry');
   if(c.soup){const left=stock.targets.find(t=>t.side===-1),right=stock.targets.find(t=>t.side===1);ensure(left&&right&&Math.abs(left.z-right.z)<1e-9,'opposed-targets');
    const route=routes.get(c.label);ensure(route&&same(route.plan,plan)&&nearPoint(active.position,route.start,1e-6)&&Math.abs(left.z-route.left[1])<1e-9&&Math.abs(right.z-route.right[1])<1e-9,'actual-runtime-route-metadata');
    phase='left-original-walk';yaw(pi);const leftTravel=followLegalRoute(route.leftPath,route);ensure(leftTravel.steps===route.aggregate.leftPlannedSteps&&leftTravel.legs===route.aggregate.leftLegs,'actual-left-route-proof');aim(left,-1);
    phase='left-original-view';const l=await normal(c.label+'_left');phase='left-visible-diagnostic';meta.visible.push({side:'left',...await visible(c.label+'_left',l,stock.mesh,left.row)});
    async function checkF(){phase='original-checkout';const item=entry.tenant.items[c.index];ensure(typeof active.prompt==='string'&&active.prompt.includes(item.name)&&active.prompt.includes('¥'+item.price),'actual-f-prompt');ensure(active.use(toast)===true,'actual-f-open');
     const d=document.querySelector('dialog.mz-counter');ensure(d?.open,'actual-counter-dialog');const buttons=[...d.querySelectorAll('button[data-sku]')];ensure(buttons.length===3&&buttons.every((b,i)=>b.dataset.sku===entry.tenant.items[i].id&&b.textContent.includes(entry.tenant.items[i].name)&&b.textContent.includes('¥'+entry.tenant.items[i].price)),'actual-inventory-price-order');
     ensure(JSON.stringify(state)===initialState,'no-transaction');d.close();await delay(30);ensure(!document.querySelector('dialog.mz-counter'),'actual-counter-close');out.counts.inventory++;
    }
    await checkF();phase='right-original-walk';yaw(pi);const rightTravel=followLegalRoute(route.rightPath,route);ensure(rightTravel.steps===route.aggregate.rightPlannedSteps&&rightTravel.legs===route.aggregate.rightLegs&&Math.min(leftTravel.minimumClearanceMicrometres,rightTravel.minimumClearanceMicrometres)>=route.aggregate.minimumClearanceMicrometres,'actual-right-route-proof');aim(right,1);
    phase='right-original-view';const r=await normal(c.label+'_right');phase='right-visible-diagnostic';meta.visible.push({side:'right',...await visible(c.label+'_right',r,stock.mesh,right.row)});await checkF();
    out.routeActual.push({label:c.label,leftLegs:leftTravel.legs,rightLegs:rightTravel.legs,leftSteps:leftTravel.steps,rightSteps:rightTravel.steps,minimumClearanceMicrometres:Math.min(leftTravel.minimumClearanceMicrometres,rightTravel.minimumClearanceMicrometres),originalF2of2:true});
   }
   ensure(JSON.stringify(state)===initialState,'no-transaction');meta.finalRngCalls=rngCalls;phase='original-room-dispose';meta.release=closeRoom();out.actualFixtures.push(meta);
  }
  ensure(out.counts.normal===11&&out.counts.hidden===6&&out.counts.restore===6&&out.counts.inventory===6&&out.routePreflight.length===3&&out.routeActual.length===3&&out.counts.moveFrames===255,'exact-minimal-observations');out.status='GO';
 }catch(e){const allowed=new Set(['Error','TypeError','ReferenceError','RangeError','SyntaxError','DOMException','SecurityError','AbortError']);const hit=String(e?.stack??'').match(/(?:soup-original-A-client\.mjs|qa-engine-bridge\.mjs):(\d+):\d+/);out.error={phase,errorClass:allowed.has(e?.name)?e.name:'Error',code:e instanceof SoupGate?e.qaCode:'unexpected-exception',role:'fixture',qaLine:hit?Number(hit[1]):null};}
 finally{
  let roomClosed=true,rendererClosed=true;
  try{if(active)closeRoom();}catch(e){roomClosed=false;out.status='HOLD';out.error??={phase:'browser-dispose',errorClass:'Error',code:'actual-room-cleanup-error',role:'fixture',qaLine:null};}
  try{if(renderer){if(realRender)renderer.render=realRender;renderer.dispose();out.rendererDisposed=true;renderer.forceContextLoss();out.contextLost=gl?.isContextLost()===true;renderer.domElement.remove();}}
  catch(e){rendererClosed=false;out.status='HOLD';out.error??={phase:'browser-dispose',errorClass:'Error',code:'actual-renderer-cleanup-error',role:'fixture',qaLine:null};}
  finally{Math.random=originalRandom;out.closed=roomClosed&&rendererClosed;}
 }
 if(!out.closed||!out.rendererDisposed||!out.contextLost){out.status='HOLD';out.error??={phase:'browser-dispose',errorClass:'Error',code:'actual-cleanup-incomplete',role:'fixture',qaLine:null};}
 // Shared immutable stock, actor and texture caches live until this isolated browser context closes.
 // The common runner must actually verify browser/context/server and owned-process closure.
 return out;
}
