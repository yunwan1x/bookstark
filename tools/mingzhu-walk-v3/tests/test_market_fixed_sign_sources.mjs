// Actual streetMarket templates and interactions, not full-city startup/FPS.
// Native Canvas if provided; otherwise deterministic portable paint fixture.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {test} from 'node:test';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit as sourceKit,printBoard as sourcePrint} from '../src/landmarks/landmark-kit.js';
import {streetMarket as sourceMarket} from '../src/commerce/stall-market.js';
import {stalls,stallSquares} from '../src/roads/street-locations.js';
import {leijieStalls} from '../src/landmarks/leijie.js';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';
import {hoursText,servicePhase,shift,streetGoods,trading} from '../src/commerce/city-commerce.js';
import {interiorFinish as sourceFinish} from '../src/buildings/interior-finishes.js';
import {seedOf} from '../src/core/city-simulation.js';
import {readCareer,transact} from '../src/gameplay/city-contracts.js';
const wd=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const marketFile='src/commerce/stall-market.js',kitFile='src/landmarks/landmark-kit.js',rev=process.env.MZ_MARKET_BASE;
const moduleAt=(dir,name)=>import(pathToFileURL(resolve(dir,name)));
const compiled=process.env.MZ_MARKET_MODULES,compiledOld=process.env.MZ_MARKET_OLD_MODULES;
const {landmarkKit,printBoard}=compiled?await moduleAt(compiled,'landmark-kit.js'):{landmarkKit:sourceKit,printBoard:sourcePrint};
const {streetMarket}=compiled?await moduleAt(compiled,'scenes.js'):{streetMarket:sourceMarket};
const {interiorFinish}=compiled?await moduleAt(compiled,'interior-finishes.js'):{interiorFinish:sourceFinish};
const oldFinish=compiledOld?(await moduleAt(compiledOld,'interior-finishes.js')).interiorFinish:interiorFinish;

const old=f=>execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:wd,encoding:'utf8'});
const replacements=[
 ['function cart(T,materials,kind,form,fixedPaints){','function cart(T,materials,kind,form){'],
 ["k.matchingStaticFace(fixedPaints,['front',kind,'街头市集',vendor,name+'　'+cost,color],","k.face("],
 ["k.matchingStaticFace(fixedPaints,['price',kind,'今日供应',name,cost,color],","k.face("],
 ["cloth.matchingStaticFace(fixedPaints,['closed',kind,vendor,'已收摊','游戏营业 '+hoursText(hours),'#51483c'],","cloth.face("],
 ['types=new Map(),fixedPaints=new Map(),groups=new Map(),people=[];','types=new Map(),groups=new Map(),people=[];'],
 ['cart(T,materials,p.kind,p.form,fixedPaints)','cart(T,materials,p.kind,p.form)']];
function reverse(s){for(const [a,b]of replacements){assert(s.includes(a),a);s=s.replace(a,b);}return s;}
const legacySource=rev?old(marketFile):reverse(read(marketFile));
const legacy=compiledOld?(await moduleAt(compiledOld,'scenes.js')).streetMarket:new Function('landmarkKit','printBoard','stalls','stallSquares','hoursText','servicePhase','shift','streetGoods','trading','interiorFinish','seedOf',
 legacySource.replace(/^import .*;\n/gm,'').replace(/^export /gm,'')+'return streetMarket;'
 )(landmarkKit,printBoard,stalls,stallSquares,hoursText,servicePhase,shift,streetGoods,trading,interiorFinish,seedOf);
const native=process.env.MZ_MARKET_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_MARKET_NATIVE_CANVAS):null;
for(const font of [process.env.MZ_MARKET_FONT_REGULAR,process.env.MZ_MARKET_FONT_BOLD])if(native&&font)native.GlobalFonts.registerFromPath(font,'Noto Sans CJK SC');
const hash=d=>createHash('sha256').update(d).digest('hex'),raw=a=>hash(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
const meta=new WeakMap();let active=null;
function canvas(m){
 let c,ctx;
 if(native){
  c=native.createCanvas(1,1);const get=c.getContext.bind(c),seen=new WeakSet();
  c.getContext=(...args)=>{const g=get(...args);if(seen.has(g))return g;seen.add(g);
   const f=g.fillText.bind(g),r=g.getImageData.bind(g);g.fillText=(...a)=>{m.text.push(String(a[0]));return f(...a);};
   g.getImageData=(...a)=>{m.reads++;if(m.fault==='throw')throw Error('controlled readback failure');const d=r(...a);if(m.fault==='pixel')d.data[0]^=1;if(m.fault==='alpha')d.data[3]=254;return d;};return g;};
 }else{
  let stored;const state={},ops=[];
  ctx=new Proxy(state,{get(o,k){if(k==='canvas')return c;if(k==='getContextAttributes')return ()=>({colorSpace:'srgb'});
   if(k==='createImageData')return(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
   if(k==='putImageData')return v=>{stored=new Uint8ClampedArray(v.data);};
   if(k==='getImageData')return(x,y,w,h)=>{m.reads++;if(m.fault==='throw')throw Error('controlled readback failure');
    const d=stored?new Uint8ClampedArray(stored):new Uint8ClampedArray(w*h*4);if(!stored){const bytes=Buffer.from(hash(JSON.stringify(ops)),'hex');
    for(let i=0;i<d.length;i+=4){d[i]=bytes[(i/4)%32];d[i+1]=bytes[(i/4+7)%32];d[i+2]=bytes[(i/4+13)%32];d[i+3]=255;}}
    if(m.fault==='pixel')d[0]^=1;if(m.fault==='alpha')d[3]=254;return {data:d};};
   if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});
   if(k in o)return o[k];return(...a)=>{ops.push([k,...a]);if(k==='fillText')m.text.push(String(a[0]));};
  },set(o,k,v){o[k]=v;ops.push([k,v]);return true;}});
  c={width:1,height:1,getContext:()=>ctx};
 }
 meta.set(c,m);return c;
}
globalThis.document={createElement(tag){assert.equal(tag,'canvas');const m={text:[],reads:0,fault:active?.nextFault??null};if(active)active.nextFault=null;const c=canvas(m);if(active)active.created.push(m);return c;}};
globalThis.Image=class extends EventTarget{decode(){return new Promise(()=>{});}};
const T={...THREE};
for(const finish of new Set([oldFinish,interiorFinish])){
 const prior=Math.random;let n=4321;Math.random=()=>{n=(Math.imul(1664525,n)+1013904223)|0;return(n>>>0)/4294967296;};
 try{for(const kind of ['steel','powderCoat','wood','fabric'])finish(T,kind);}finally{Math.random=prior;}
}
const mats={panel:new T.PlaneGeometry(1,1),unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),shape:new T.MeshStandardMaterial({roughness:.71,metalness:.09})};
const garden=JSON.parse(read('src/assets/botanic-map.json')),ring=garden.market,[a,b]=ring;
const yaw=Math.atan2(a[1]-b[1],b[0]-a[0]),c=Math.cos(yaw),s=Math.sin(yaw),edge=ring.slice(0,-1);
const ox=edge.reduce((sum,p)=>sum+p[0],0)/edge.length,oz=edge.reduce((sum,p)=>sum+p[1],0)/edge.length,at=(u,v)=>[ox+c*u+s*v,oz-s*u+c*v];
const botanic=[[-13.4,6.4,0],[-7,6.5,1],[1.9,6.5,2],[8.5,6.6,5],[14.0,6.45,4]].map(([u,v,kind])=>[...at(u,v),yaw,kind]);
const main=pathLine(JSON.parse(read('src/assets/old-town-map.json')).lanes['89922674']),oldTown=[];
for(const [i,n]of [113,236,333,508,674,724,786,839,876].entries()){const [x,z,yaw]=main.at(n),side=i%2?1:-1,offset=side*(i===1?3.75:7.45);oldTown.push([x+Math.cos(yaw)*offset,z-Math.sin(yaw)*offset,yaw-side*Math.PI/2,[5,3,8,7,2,5,3,4,8][i]]);}
const additional=leijieStalls.concat(botanic,oldTown),all=stalls.concat(additional),keys=[...new Set(all.map(([x,z,_,kind])=>kind*3+seedOf('stall/'+x+'/'+z)%3))].sort((a,b)=>a-b);
assert.equal(all.length,146);assert.equal(keys.length,28);
const isSign=o=>o.isMesh&&o.geometry===mats.panel&&o.material?.map;
const sampler=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY','unpackAlignment','colorSpace','matrixAutoUpdate','rotation','compareFunction'];
const grade=(x,z)=>Math.sin(x*.0031)*.17+Math.cos(z*.0042)*.21,bitMemo=new WeakMap(),geoMemo=new WeakMap();
function bitmap(t){const c=t.image;if(!bitMemo.has(c)){const m=meta.get(c),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;bitMemo.set(c,[c.width,c.height,m.text,raw(d)]);}return bitMemo.get(c);}
function geo(g){if(!geoMemo.has(g))geoMemo.set(g,[Object.entries(g.attributes).map(([k,v])=>[k,raw(v.array)]),g.index&&raw(g.index.array)]);return geoMemo.get(g);}
function snapshot(root){const out=[];root.traverse(o=>{const m=o.material,t=m?.map;out.push([o.name,o.type,o.uuid,o.position.toArray(),o.rotation.toArray(),o.scale.toArray(),o.visible,o.castShadow,o.receiveShadow,m&&[m.type,m.uuid,m.color?.toArray(),m.roughness,m.metalness,m.side,m.toneMapped,m.customProgramCacheKey(),isSign(o)&&[t.uuid,bitmap(t),sampler.map(k=>t[k]??null),t.offset.toArray(),t.repeat.toArray(),t.center.toArray(),t.matrix.toArray(),t.version,t.source.version]],o.geometry&&geo(o.geometry),o.isInstancedMesh?[o.count,raw(o.instanceMatrix.array),o.instanceColor&&raw(o.instanceColor.array)]:null]);});return hash(JSON.stringify(out));}
function person(){const group=new T.Group(),armR=new T.Object3D(),forearmR=new T.Object3D();group.add(armR,forearmR);return {group,rig:{armR,forearmR},pose(p){group.userData.pose=p;}};}
const find=(scene,row)=>scene.children.find(o=>o.name===streetGoods[row.kind].vendor&&o.position.x===row.x&&o.position.z===row.z);
const signs=root=>{const a=[];root.traverse(o=>{if(isSign(o))a.push(o);});assert.equal(a.length,3);return a;};
function run(factory){
 const created=[],register=[],snapshots=[],templates=new Map(),prior=Math.random;let rng=0,seed=12345,clock=720,t=0;
 Math.random=()=>{rng++;seed=(Math.imul(1664525,seed)+1013904223)|0;return(seed>>>0)/4294967296;};
 const scene=new T.Scene();active={created,nextFault:null};
 try{
  const game=factory(T,scene,grade,mats,(...a)=>register.push(a),person,()=>clock,additional);
  for(const row of game.rows){clock=(row.hours[0]+10)%1440;t+=1;game.update(row.x,row.z,false,t,.016,.8);
   const group=find(scene,row);assert(group,row.id);const list=signs(group),key=row.kind*3+row.form;
   if(!templates.has(key))templates.set(key,list);else assert.deepEqual(list.map(o=>o.material.map),templates.get(key).map(o=>o.material.map));
   assert.deepEqual(group.position.toArray(),[row.x,grade(row.x,row.z)+.085,row.z]);assert.equal(group.rotation.y,row.yaw);
   snapshots.push(snapshot(group));assert(game.lightSites[row.id].active());}
  const row=game.rows[0];clock=427;t+=2;game.update(row.x,row.z,false,t,.016,.8);
  const front=find(scene,row),original=signs(front),source=original.map(o=>o.material.map.source);let disposed=0;
  for(const sign of original)sign.material.map.addEventListener('dispose',()=>disposed++);
  game.update(row.x,row.z,true,t+1,.016,.8);assert(!find(scene,row));assert.equal(disposed,0);
  game.update(row.x,row.z,false,t+2,.016,.8);const back=find(scene,row);assert.notEqual(front,back);assert.deepEqual(signs(back).map(o=>o.material.map.source),source);assert(original.every((o,i)=>o.material===signs(back)[i].material));
  const closed=back.getObjectByName('摊车罩布');clock=1000;t+=5;game.update(row.x,row.z,false,t,.016,.8);
  assert(closed.visible);assert.equal(closed.scale.y,1);assert(!back.getObjectByName('摊头价牌').visible);
  clock=347;t+=4;game.update(row.x,row.z,false,t,.016,.8);assert.equal(closed.scale.y,.64);assert(!back.getObjectByName('摊头价牌').visible);
  clock=427;t+=4;game.update(row.x,row.z,false,t,.016,.8);assert(!closed.visible);assert(back.getObjectByName('摊头价牌').visible);assert(back.getObjectByName('摊位暖灯').visible);
  assert.equal(game.closest(row.x+Math.sin(row.yaw)*1.3,row.z+Math.cos(row.yaw)*1.3),row);
  const logs=[],rig={forearmL:new T.Object3D()};let wallet=readCareer('{"cash":22}'),buys=0;
  const buy=kind=>{buys++;const w=transact(wallet,{kind:'market-buy',product:kind});if(w)wallet=w;return w;},toast=(...a)=>logs.push(a);
  logs.push(game.prompt(row,t));game.use(row,t,wallet.cash,buy,toast,rig);assert.equal(buys,0);logs.push(game.prompt(row,t+1));
  game.use(row,t+1,wallet.cash,buy,toast,rig);assert.equal(buys,1);assert.equal(wallet.cash,14);assert(rig.forearmL.children[0]?.visible);
  game.carry(rig,t+19,true);assert(!rig.forearmL.children[0].visible);
  clock=1000;t+=24;game.update(row.x,row.z,false,t,.016,1);game.use(row,t,wallet.cash,buy,toast,rig);assert.equal(buys,1);logs.push(game.prompt(row,t),wallet.cash);
  const lights=game.lightSites.map(p=>[p.x,p.y,p.z,p.kind,p.active()]),meshes=[...templates.values()].flat(),maps=meshes.map(o=>o.material.map);
  assert.equal(templates.size,28);assert.equal(created.length,84);assert.equal(new Set(maps).size,84);assert.equal(new Set(meshes.map(o=>o.material)).size,84);
  return {game,scene,register,snapshots,templates,maps,created,rng,logs,lights};
 }finally{active=null;Math.random=prior;}
}
let suite;
test('146 actual rows, 28 lazy forms: 84 fresh paints and textures, 30 qualified Sources, exact original labels, geometry, RNG, registration and gameplay',()=>{
 const A=run(legacy),B=run(streetMarket);suite={A,B};
 assert.deepEqual(B.game.rows,A.game.rows);assert.deepEqual(B.register,A.register);assert.deepEqual(B.lights,A.lights);assert.deepEqual(B.snapshots,A.snapshots);assert.equal(B.rng,A.rng);assert.deepEqual(B.logs,A.logs);assert.equal(B.register.length,146);
 assert.equal(new Set(A.maps.map(t=>t.source)).size,84);assert.equal(new Set(B.maps.map(t=>t.source)).size,30);
 assert.equal(new Set(A.maps.map(t=>t.image)).size,84);assert.equal(new Set(B.maps.map(t=>t.image)).size,30);
 assert([...A.maps,...B.maps].every(t=>t.version===1&&t.source.version===1));
 const labels=p=>[...p.templates].map(([k,list])=>[k,list.map(o=>bitmap(o.material.map))]);
 assert.deepEqual(labels(A),labels(B));
 const byKind=new Map();for(const [key,list]of B.templates){const kind=Math.floor(key/3),maps=list.map(o=>o.material.map.source);if(byKind.has(kind))assert.deepEqual(maps,byKind.get(kind));else byKind.set(kind,maps);}
 assert.equal(new Set([...byKind.values()].flat()).size,30);
 const bytes=m=>[...new Set(m.map(t=>t.source))].reduce((n,s)=>n+s.data.width*s.data.height*4,0);
 assert.deepEqual([bytes(A.maps),bytes(B.maps)],[101814272,36362240]);
 console.log(native?'native actual RGBA':'portable operations','rows/types/paint/Sources A/B',146,28,84,84,84,30,'RNG',A.rng,B.rng,'qualified RGBA bytes',bytes(A.maps),bytes(B.maps));
 console.log('labels and hashes',JSON.stringify(labels(A).filter(([k])=>k%3===0)));
});
test('actual old/new purchase, receipt, close/setup/open, old clone removal and same template re-entry; separate market owner sources',()=>{
 const {A,B}=suite;assert.deepEqual(B.logs,A.logs);assert.equal(A.logs.at(-1),14);assert(A.logs.some(v=>String(v).includes('再按互动键确认购买')));assert(A.logs.some(v=>String(v).includes('已购买鸡蛋煎饼')));
 const scene=new T.Scene(),row=B.game.rows[0];const next=streetMarket(T,scene,grade,mats,()=>{},person,()=>427,additional);
 next.update(row.x,row.z,false,1,.016,.5);const maps=signs(find(scene,row)).map(o=>o.material.map);assert(maps.every(t=>B.maps.every(s=>s.source!==t.source)));
 next.update(row.x,row.z,true,2,.016,1);assert(!find(scene,row));next.update(row.x,row.z,false,3,.016,1);assert.deepEqual(signs(find(scene,row)).map(o=>o.material.map),maps);
});
function tiny(T,owner,key,draw,res=128){const root=new T.Group(),k=landmarkKit(T,mats,root,()=>0);assert.equal(k.matchingStaticFace(owner,key,0,1,0,1,1,draw,0,true,res),undefined);return root.children[0].material.map;}
const draw=(g,w,h)=>{g.fillStyle='#31525d';g.fillRect(0,0,w,h);g.fillStyle='#f2e5bf';g.font='bold 30px sans-serif';g.fillText('已收摊',7,90);};
test('failed readback, pixel/alpha, changed paint/late font, sampler/dimensions/semantic key and dynamic negative controls',()=>{
 const owner=new Map(),created=[];active={created,nextFault:null};
 try{const first=tiny(T,owner,['a'],draw),same=tiny(T,owner,['a'],draw);assert.equal(same.source,first.source);
 for(const fault of ['throw','pixel','alpha']){active.nextFault=fault;const t=tiny(T,owner,['a'],draw);assert.notEqual(t.source,first.source,fault);t.dispose();}
 const changed=tiny(T,owner,['a'],(g,w,h)=>{draw(g,w,h);g.fillStyle='#f40';g.fillRect(1,1,1,1);});assert.notEqual(changed.source,first.source);
 const changedT={...T,CanvasTexture:class extends T.CanvasTexture{constructor(c){super(c);this.magFilter=T.NearestFilter;}}};
 assert.notEqual(tiny(changedT,owner,['a'],draw).source,first.source);
 assert.notEqual(tiny(T,owner,['a'],draw,256).source,first.source);assert.notEqual(tiny(T,owner,['other raw text'],draw).source,first.source);
 assert.equal(tiny(T,owner,['a'],draw).source,first.source);assert.equal(first.source.version,1);
 const root=new T.Group(),k=landmarkKit(T,mats,root,()=>0),repaint=k.face(0,1,0,1,1,draw,0,true,128),dynamic=root.children[0].material.map;
 assert.notEqual(dynamic.source,first.source);repaint((g,w,h)=>{g.fillStyle='#224466';g.fillRect(0,0,w,h);});assert.equal(dynamic.version,2);assert.equal(first.version,1);assert.equal(first.source.version,1);
 }finally{active=null;}
});
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
function cache(){
 const webgl=readFileSync(new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url),'utf8');assert.equal(THREE.REVISION,'185');
 const dispose=cut(webgl,'function U(e){const t=e.target;t.removeEventListener("dispose",U)','function w(t)'),
 release=cut(webgl,'function I(t){const n=r.get(t);e.deleteTexture(n.__webglTexture)','let N=0;'),
 init=cut(webgl,'function z(t,n){let i=!1;void 0===t.__webglInit','function k(e,t,n){');
 assert.match(webgl,/const c=z\(t,n\),d=n.source;i.bindTexture\(l,t.__webglTexture,e.TEXTURE0\+s\);const u=r.get\(d\);if\(d.version!==u.__version\|\|!0===c\)/);
 const props=new WeakMap(),sources=new WeakMap(),live=new Set(),stats={memory:{textures:0}},R={get(o){if(!props.has(o))props.set(o,{});return props.get(o);},remove:o=>props.delete(o)};
 let creates=0,deletes=0,uploads=0;const gl={createTexture(){const h={id:++creates};live.add(h);return h;},deleteTexture(h){assert(live.delete(h));deletes++;}};
 const bindings=new Function('e','r','_','s','u','m',dispose+release+init+'return {z,U};')(gl,R,sources,stats,new WeakMap(),new WeakMap());
 return {use(t){const p=R.get(t);if(t.version>0&&p.__version!==t.version){const c=bindings.z(p,t),d=t.source,u=R.get(d);if(d.version!==u.__version||c===true){uploads++;u.__version=d.version;}p.__version=t.version;}return p.__webglTexture;},state:()=>({creates,deletes,uploads,live:live.size,textures:stats.memory.textures}),refs(t){const p=R.get(t);return sources.get(t.source)?.[p.__cacheKey]?.usedTimes??0;}};
}
test('genuine pinned Three allocator/sampling key, sequential controlled GL handles 84 to 30, independent disposal and complete release',()=>{
 const {A,B}=suite,a=cache(),b=cache(),ah=A.maps.map(t=>a.use(t)),bh=B.maps.map(t=>b.use(t));assert.equal(new Set(ah).size,84);assert.equal(new Set(bh).size,30);
 assert.deepEqual(a.state(),{creates:84,deletes:0,uploads:84,live:84,textures:84});assert.deepEqual(b.state(),{creates:30,deletes:0,uploads:30,live:30,textures:30});
 const first=B.maps.find(t=>b.refs(t)===3),siblings=B.maps.filter(t=>t.source===first.source&&t!==first);assert.equal(siblings.length,2);first.dispose();assert.equal(b.refs(siblings[0]),2);assert.equal(b.state().deletes,0);
 const other=new T.CanvasTexture(first.image);other.source=first.source;other.colorSpace=first.colorSpace;other.anisotropy=first.anisotropy;other.magFilter=T.NearestFilter;assert.notEqual(b.use(other),b.use(siblings[0]));other.dispose();
 for(const t of A.maps)t.dispose();for(const t of B.maps)if(t!==first)t.dispose();
 assert.deepEqual(a.state(),{creates:84,deletes:84,uploads:84,live:0,textures:0});assert.deepEqual(b.state(),{creates:31,deletes:31,uploads:31,live:0,textures:0});console.log('controlled allocator final',a.state(),b.state(),'not GPU memory/FPS');
});
test('exact reversal to old market/kit default paths; original integration, road positions, commerce and rail cabin unchanged',()=>{
 assert.equal(reverse(read(marketFile)),legacySource);
 if(rev){let k=read(kitFile);k=k.replace(cut(k,'// A completed, never-repainted CanvasTexture','export function landmarkKit'),'').replace(cut(k,'  // The caller owns both this small cache','  // A caller that has already validated'),'').replace('rod,face,matchingStaticFace,staticFaceFromSource','rod,face,staticFaceFromSource');assert.equal(k,old(kitFile));
 for(const f of ['src/core/integration.js','src/roads/street-locations.js','src/commerce/city-commerce.js','src/gameplay/city-contracts.js','src/landmarks/leijie.js','src/landmarks/old-town.js','src/landmarks/parks/botanic-transit.js','src/transit/rail-cabin.js'])assert.equal(read(f),old(f),f);}
 assert.match(read('src/core/integration.js'),/leijieStalls\.concat\(__mzBotanicTransit\.stalls,__mzOldTown\.stalls\)/);assert.match(read('src/landmarks/old-town.js'),/\[113,236,333,508,674,724,786,839,876\]/);
 assert.match(read('src/landmarks/parks/botanic-transit.js'),/\[\[-13\.4,6\.4,0\],\[-7,6\.5,1\],\[1\.9,6\.5,2\],\[8\.5,6\.6,5\],\[14\.0,6\.45,4\]\]/);
});
