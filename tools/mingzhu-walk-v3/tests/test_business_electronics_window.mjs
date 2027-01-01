// Real canonical owner/source checks and controlled paint-call traces for the
// two anonymous electronics storefront families. No city geometry, DOM or GL.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {electronicsWindowPredecessor,electronicsWindowRasterPredecessor} from './electronics-window-legacy-inverse.mjs';
import {houseStoragePredecessor} from './generic-house-storage-legacy-inverse.mjs';
import {assignFronts,encodeStore} from '../src/buildings/frontage-plan.js';
import {retailRecipe,goods,sectors} from '../src/commerce/tenants.js';
import {installDistricts,precinct,roll,streetStyles,heldPlot,quarter} from '../src/world/district-mods.js';
import {canopy} from '../src/roads/street-detail-art.js';
import {shopStatus} from '../src/commerce/shop-counter.js';
import {day} from '../src/gameplay/daily-life.js';
const root=fileURLToPath(new URL('../',import.meta.url)),read=p=>readFileSync(root+p,'utf8'),SHA=s=>createHash('sha256').update(s).digest('hex');
const fp='src/buildings/building-life.js',current=read(fp),prior=electronicsWindowPredecessor(fp,current);
const palette=['mixed','home','business'],brandRows=[
 [459,3,'320',36],[460,4,'234',33],[461,4,'240',30],[462,0,'410',39],[463,0,'201',31],[464,5,'230',32],[465,1,'214',46],[466,1,'042',41],[467,2,'304',43],
 [468,2,'041',33],[469,5,'210',31],[470,2,'103',35],[471,2,'341',43],[472,1,'431',35],[473,4,'021',44],[474,3,'201',46],[475,5,'120',37],[476,2,'140',35]
];
const targets=new Set(brandRows.map(r=>r[0]));
const same=(a,b)=>assert.deepEqual(a,b);
function clear(held=false){const holds=Array.from({length:20},()=>[]);if(held){holds[9]=[9,11];holds[10]=[9,11]}installDistricts({tile:160,palette,tiles:[],context:{step:10,origin:[-100,-100],n:20,holds}})}
function actualBays(codes,parent=42001,area=2,pos=codes.map((_,i)=>[i*.3,0,0,5.93])){
 return assignFronts([],[[parent,'fictional local test',area,3.7,pos]],palette,codes.map(x=>encodeStore(x+1)).join(''))
}
function factory(src,facilities=new Map()){
 const a=src.indexOf('const windowTypes='),b=src.indexOf('export async function cityBuildings(',a);assert(a>=0&&b>a);
 const body=src.slice(a,b),base='shopBay,combined:qualifiedArcadeMerchandiseBays,modelOnly:modelPaintArcadeBays,signPainter,displayWindow,drawBay';
 const more=body.includes('class ElectronicsWindowProof')?',permit:electronicsWindowPermit,key:electronicsWindowArcadeKey,recipe:electronicsWindowRecipe,entry:electronicsWindowEntry,seal:electronicsWindowSeal':'';
 return new Function('facilities','palette','precinct','heldPlot','quarter','retailRecipe','goods','roll','streetStyles','canopy','shopStatus',body+';return {'+base+more+'};')(facilities,palette,precinct,heldPlot,quarter,retailRecipe,goods,roll,streetStyles,canopy,shopStatus)
}
const rasterR1=electronicsWindowRasterPredecessor(current),A=factory(prior),R1=factory(rasterR1),B=factory(current);
const descriptor=(p,b,q)=>p.shopBay(b,q.modelPaintBays,q.houseStorageProof);
const old=(b,r=[],l=[])=>A.combined(b,r,l,true),candidate=(b,r=[],l=[])=>B.combined(b,r,l,true,true);
function pair(b,rows=[],lots=[],a=A,p=B){const x=a.combined([b],rows,lots,true),y=p.combined([b],rows,lots,true,true),d=descriptor(p,b,y);same(d,descriptor(a,b,x));return {d,key:p.permit(b,d,y.electronicsWindowProof),proof:y.electronicsWindowProof,old:x,new:y}}
const accepted=(p,b,q)=>p.permit(b,descriptor(p,b,q),q.electronicsWindowProof)!==null;
test('exact whole predecessor, private exterior-only call and original public descriptor source unchanged',()=>{
 const pins={"src/buildings/building-life.js":["6d671192b4f04d437ba7721a862f665ffb7ead896708e4698e5f04e77f5071ad","d63cbad07d97a40595be739ef36bad8afc66d04604915db6135edcd5aeca8136"],"tests/generic-house-storage-legacy-inverse.mjs":["8cd3db303f79ed91ed94277fde0a9b39389907565fcbec8c1c03dac0befc040b","14807ccc1557a0e6c67a8c4c8bb5c6c1062fcab86bd26377979bcb14aa7e009e"],"tests/test_generic_house_storage.mjs":["ea158da5fb3da642d9fa933abb1e37faebf729a3c1aae22c63910adef1c08cdd","1a6f5365eaae8b94503cd058c1f346f86d1bc623a5d7bd8c681aeb114f45f588"]};
 for(const [f,[before,after]]of Object.entries(pins)){const raw=read(f),p=electronicsWindowPredecessor(f,raw);assert.equal(SHA(p),before);assert.equal(SHA(raw),after);assert.equal(electronicsWindowPredecessor(f,p),p);assert.throws(()=>electronicsWindowPredecessor(f,raw+'\n'))}
 assert.equal(SHA(rasterR1),'a963cd9a8041ddb4b4de8562a02802fbc60e9018ac93c95f0e2705871bd828fe');
 assert.equal(electronicsWindowRasterPredecessor(rasterR1),rasterR1);
 assert.equal(electronicsWindowPredecessor(fp,rasterR1),prior);
 assert.throws(()=>electronicsWindowRasterPredecessor(current+'\n'));
 assert.equal(SHA(houseStoragePredecessor(fp,current)),'f607052165c7edb0b549396501d075e42103bcbc6d9e564bafab61db3be9e6f5');
 assert.equal(SHA(read('src/buildings/room-furniture.js')),'6fe75d102414a05563e8c27c8d1a8acb769dc43c4c1f57bd9a725de68f2c67e3');
 const slice=s=>s.slice(s.indexOf('function shopBay('),s.indexOf('// The stock photo sheet'));
 assert.equal(slice(current),slice(prior));assert.equal(current.slice(current.indexOf('function shopBay('),current.indexOf('// The stock photo sheet')).includes('electronicsWindow'),false);
 const f=current.slice(current.indexOf('function qualifiedArcadeMerchandiseBays('),current.indexOf('// Keep the old three-argument'));
 for(const q of ['for(const b of bays)','for(const row of rows)','for(const lot of lots)'])assert.equal(f.split(q).length,2);
 const body=current.slice(current.indexOf('export async function cityBuildings('));assert.equal(body.split('qualifiedArcadeMerchandiseBays(bays,rows,lots,true,true)').length,2);
 assert(body.includes('key=electronicsWindowPermit(row,d,electronicsWindowProof)')&&body.includes('else drawBay(kit,d,ground,photo,updates,pavers,key,electronicsWindowSeal)'));
 assert.equal(body.split('electronicsWindowPermit(').length,2);assert.equal(body.split('electronicsWindowSeal').length,2);
});
test('all 18 genuine canonical recipes and actual nominal parent/unit/brand bound permit, no public marker',()=>{
 clear();let positives=0;
 for(const [brand,front,ids]of brandRows){const b=actualBays([brand],brand)[0],t=b.shop,cat=brand<468?'phone':'computer',r=pair(b);
  assert.equal(t,retailRecipe(brand));assert.equal(t.front,front);same(t.items.map(p=>p.id),[...ids].map(i=>cat+'-'+i));assert(t.items.every(p=>p===goods.get(p.id)));assert.equal(B.recipe(t),brand<468?1:2);assert(r.key!==null);assert.equal(B.entry(r.d,t,r.key,B.seal),brand<468?1:2);assert.equal(r.key,brand*2**21+(brand-458));assert(!Object.keys(r.d).some(k=>/electronics/i.test(k)));positives++;
 }
 assert.equal(positives,18);
 const zero=actualBays([467],0)[0];assert.equal(pair(zero).key,9);
 const max=actualBays([476],0xffffffff)[0];max.index=65535;max.seed=2**49+max.row[0]*65536+max.index;
 const k=pair(max).key;assert.equal(k,(2**48-1)*32+18);assert(Number.isSafeInteger(k));
 for(const brand of [0,63,72,388,416,450,457,458,477]){const b=actualBays([brand],50000+brand)[0];assert.equal(pair(b).key,null)}
 const b=actualBays([467],53001,1)[0];assert.equal(quarter(b.pos[0],b.pos[1],palette[b.row[13]-1]).key,'home');assert.equal(pair(b).key,null);
});
test('fail closed on wrong/copy/mutated raw/descriptor/private proof, protected/mapped/lot exclusions',()=>{
 clear();const b=actualBays([467],54001)[0],r=pair(b),p=r.proof,d=r.d;
 assert(r.key!==null);assert(Object.isFrozen(p));assert.throws(()=>new p.constructor(null,new WeakMap()));assert.equal(B.permit(b,d,Object.create(Object.getPrototypeOf(p))),null);
 assert.equal(B.permit(b,null,p),null);for(const proof of [null,{},new WeakMap([[b,r.key]]),new WeakSet([b])])assert.equal(B.permit(b,d,proof),null);
 const copy={...b};assert.equal(B.permit(copy,d,p),null);
 for(const mod of [{shared:true},{facility:{}},{spec:'fictional'},{plan:{}},{program:{}},{decor:{}},{arcade:false},{unit:2},{parent:d.parent+1},{seed:d.seed+1},{width:.10},{exitYaw:NaN},{x:d.x+1},{tenant:retailRecipe(466)}]){
  const e={...d,...mod};assert.equal(B.permit(b,e,p),null);
 }
 for(const v of [null,0,{},Symbol('spoof')])assert.equal(B.entry(d,d.tenant,r.key,v),0);
 assert.equal(B.entry(d,d.tenant,r.key+1,B.seal),0);
 const originalRow=b.row[0],originalSeed=b.seed,originalIndex=b.index,originalShop=b.shop;
 b.row[0]++;b.seed=2**49+b.row[0]*65536;assert.equal(B.permit(b,descriptor(B,b,r.new),p),null);b.row[0]=originalRow;b.seed=originalSeed;
 b.index++;b.seed=originalSeed+1;assert.equal(B.permit(b,descriptor(B,b,r.new),p),null);b.index=originalIndex;b.seed=originalSeed;
 b.shop=retailRecipe(466);assert.equal(B.permit(b,descriptor(B,b,r.new),p),null);b.shop={...originalShop};assert.equal(B.key(b),null);b.shop=originalShop;
 const t=b.shop,items=t.items,sku=items[0],price=sku.price,name=sku.name,front=t.front;
 try{sku.price=price+1;assert.equal(B.recipe(t),0);sku.price=price;sku.name='fictional wrong';assert.equal(B.recipe(t),0);sku.name=name;t.front=(front+1)%6;assert.equal(B.recipe(t),0);t.front=front;t.items=[items[0],,items[2]];assert.equal(B.recipe(t),0);t.items=[items[1],items[0],items[2]];assert.equal(B.recipe(t),0)}finally{sku.price=price;sku.name=name;t.front=front;t.items=items}
 assert.equal(pair(b,[[originalRow]]).key,null);assert.equal(pair(b,[],[[42,'fixture',0,0,0,[originalRow]]]).key,null);assert.equal(pair(b,[],[[42,'fixture',0,0,0,null]]).key,null);
 const f=new Map([[originalRow,{}]]);assert.equal(pair(b,[],[],factory(prior,f),factory(current,f)).key,null);
 b.row[8]='fictional named';assert.equal(B.key(b),null);delete b.row[8];b.row[10]='fictional special';assert.equal(B.key(b),null);delete b.row[10];
 const rawPos=b.pos;b.pos=[0,0,,5.93];assert.equal(B.key(b),null);b.pos=rawPos;
 clear(true);assert.equal(pair(b).key,null);clear();assert.equal(pair(b).key,r.key);
});
test('one actual bay/row/lot scan, conflict is sticky only in new nominal domain and old model/house outputs still exact',()=>{
 clear();const codes=[388,416,467,473,415,457],bays=actualBays(codes,55001),seen=[0,0,0];
 const counted=(v,i)=>({*[Symbol.iterator](){seen[i]++;yield* v}}),q=B.combined(counted(bays,0),counted([],1),counted([],2),true,true);same(seen,[1,1,1]);
 const a=old(bays),disabled=B.combined(bays,[],[],true),modelOnly=B.combined(bays,[],[]);
 same(Object.keys(disabled),Object.keys(a));same(Object.keys(modelOnly),Object.keys(A.combined(bays,[],[])));
 for(const b of bays){same(descriptor(A,b,a),descriptor(B,b,q));same(descriptor(A,b,a),descriptor(B,b,disabled));assert.equal(q.modelPaintBays.has(b),a.modelPaintBays.has(b));assert.equal(accepted(B,b,q),targets.has(b.shop.brand))}
 const b=actualBays([467],55002)[0],t=b.shop,seed=b.seed,parent=b.row[0],index=b.index;
 assert(accepted(B,b,candidate([b,b])));
 const sequence=(mods)=>({*[Symbol.iterator](){try{for(const f of mods){f();yield b}}finally{b.shop=t;b.row[0]=parent;b.seed=seed;b.index=index}}});
 const original=()=>{b.shop=t;b.row[0]=parent;b.seed=seed;b.index=index},model=()=>{original();b.shop=retailRecipe(388)},house=()=>{original();b.shop=retailRecipe(416)};
 for(const f of [model,house])for(const order of [[original,f,original],[f,original,f]]){const proof=B.combined(sequence(order),[],[],true,true);assert(!accepted(B,b,proof));assert.equal(proof.modelPaintBays.has(b),f===model);if(f===house){try{house();assert.equal(descriptor(B,b,proof).genericHouseStorageQualified,true)}finally{original()}}}
 const parent2=()=>{original();b.row[0]=parent+1;b.seed=seed+65536},index2=()=>{original();b.index=1;b.seed=seed+1},brand2=()=>{original();b.shop=retailRecipe(466)};
 for(const f of [parent2,index2,brand2]){const proof=B.combined(sequence([original,f,original]),[],[],true,true);assert(!accepted(B,b,proof))}
 for(const b of bays){const malformed=B.combined(bays,[],[[0,0,0,0,0,null]],true,true);assert(!accepted(B,b,malformed));assert(!malformed.modelPaintBays.has(b))}
});
function trace(){
 const ops=[],methods=new Set(['save','restore','scale','translate','rotate','beginPath','rect','ellipse','arc','clip','fill','stroke','fillRect','fillText','moveTo','lineTo','drawImage']);let depth=0;
 const properties=new Set(['fillStyle','strokeStyle','font','textAlign','textBaseline','shadowColor','shadowOffsetY','lineWidth']);
 const g=new Proxy({},{
  get(_,name){if(name==='createLinearGradient'||name==='createRadialGradient')return (...args)=>{const v={kind:name,args,stops:[]};ops.push([name,args]);return {...v,addColorStop:(...p)=>{v.stops.push(p);ops.push(['colorStop',p])},record:v}};
   assert(methods.has(name),'unexpected paint API '+String(name));return (...args)=>{if(name==='save')depth++;if(name==='restore')depth--;assert(depth>=0);ops.push([name,args.map(x=>x?.naturalWidth!==undefined?{photo:[x.naturalWidth,x.naturalHeight]}:x)]);};},
  set(_,name,v){assert(properties.has(name),'unexpected paint attribute '+String(name));ops.push(['set',name,v?.record??v]);return true;}
 });
 return {g,ops,done:()=>{assert.equal(depth,0);return JSON.parse(JSON.stringify(ops))}};
}
const ready={naturalWidth:1344,naturalHeight:896},cold={naturalWidth:0,naturalHeight:0};
const dimensions=w=>Math.max(128,Math.round(512*3.074/(w-.10)));
function paint(p,d,photo,open,key=null,seal=null,tenant=d.tenant,W=512,H=dimensions(d.width)){const tr=trace();p.signPainter(d,photo,open,key,seal,tenant)(tr.g,W,H);return tr.done()}
function art(p,t,kind,W=512,H=270){const tr=trace();p.displayWindow(tr.g,t,W,H,kind);return tr.done()}
const tvStart=prior.indexOf('    for(const offset of [.03,.67]){'),tvEnd=prior.indexOf('\n   }\n   if(front!=null',tvStart);assert(tvStart>=0&&tvEnd>tvStart);
const oldTV=new Function('ctx','W','H','h',prior.slice(tvStart,tvEnd));
function tvTrace(W,H){const tr=trace();oldTV(tr.g,W,H,Math.round(H*.254));return tr.done()}
function removeOnce(all,part){assert(part.length>0);const text=JSON.stringify(part),starts=[];for(let i=0;i+part.length<=all.length;i++)if(JSON.stringify(all.slice(i,i+part.length))===text)starts.push(i);assert.equal(starts.length,1);return all.slice(0,starts[0]).concat(all.slice(starts[0]+part.length))}
// R2 is a raster-scope correction of the already tested R1 art only. Restore
// exactly the two clip path arguments and eight shelf calls of the controlled
// trace, then compare every other R1 call/property/value in its original order.
function rasterTraceR1(extra,H){
 const pixelTop=Math.ceil(89*H/320)+1,top=pixelTop*320/H,clip=[1,top,175,320-top];
 assert.equal(1+175,176);
 assert(Math.abs(top*H/320-pixelTop)<1e-9&&pixelTop>=Math.floor(89*H/320)+1&&pixelTop<H);
 let clips=0,shelves=0;
 const inverse=extra.map(op=>{
  if(op[0]==='rect'){same(op[1],clip);clips++;return ['rect',[0,89,177,231]]}
  if(op[0]==='fillRect'&&op[1][0]===1&&op[1][2]===175&&[187,279].includes(op[1][1])&&[7,2].includes(op[1][3])){
   shelves++;return ['fillRect',[0,op[1][1],177,op[1][3]]];
  }
  return op;
 });
 assert.equal(clips,2);assert.equal(shelves,8);
 return inverse;
}
test('real painter call trace: replace only the four old screen blocks in two original clips; all 18 targets, all remaining 72-family recipes and phase controls',()=>{
 clear();assert.equal(sectors.length,72);
 for(const [brand]of brandRows){
  const extrema=brand<468?[253,323]:[232,306],extremeWidths=extrema.map(H=>.10+512*3.074/H);
  same(extremeWidths.map(dimensions),extrema);
  for(const width of [4.27,5.93,7.01,...extremeWidths]){
  const b=actualBays([brand],57000+brand,2,[[0,0,0,width]])[0],r=pair(b),d=r.d,H=dimensions(width),kind=brand<468?1:2;
  const before=paint(A,d,ready,true),after=paint(B,d,ready,true,r.key,B.seal),extra=art(B,b.shop,kind,512,H);
  same(removeOnce(before,tvTrace(512,H)),removeOnce(after,extra));
  assert.equal(extra.filter(x=>x[0]==='clip').length,2);same(extra.filter(x=>x[0]==='translate'),[['translate',[0,0]],['translate',[335,0]]]);
  const top=(Math.ceil(89*H/320)+1)*320/H;
  same(extra.filter(x=>x[0]==='rect'),[['rect',[1,top,175,320-top]],['rect',[1,top,175,320-top]]]);assert(!extra.some(x=>['fillText','drawImage'].includes(x[0])));
  same(rasterTraceR1(extra,H),art(R1,b.shop,kind,512,H));
  same(before.filter(x=>x[0]==='fillText'),after.filter(x=>x[0]==='fillText'));
  same(before,paint(B,d,ready,true,r.key,Symbol('fake')));same(before,paint(B,d,ready,true,null,B.seal));same(before,paint(B,d,ready,true,r.key,B.seal,retailRecipe(0)));
  for(const [photo,open]of [[cold,true],[ready,false],[{naturalWidth:1344,naturalHeight:895},true]])same(paint(A,d,photo,open),paint(B,d,photo,open,r.key,B.seal));
  same(paint(A,d,ready,true,null,null,d.tenant,511,H),paint(B,d,ready,true,r.key,B.seal,d.tenant,511,H));
  }
 }
 for(let brand=0;brand<sectors.length*9;brand++){const b=actualBays([brand],59000+brand)[0],r=pair(b),d=r.d;for(const [photo,open]of [[ready,true],[ready,false],[cold,true]])same(paint(A,d,photo,open),paint(B,d,photo,open));if(!targets.has(brand)){assert.equal(r.key,null);same(paint(A,d,ready,true),paint(B,d,ready,true,d.parent*2**21+(brand-458),B.seal));}}
});
function draw(p,d,key=null,seal=null){const rows=[],updates=[],paints=[],photo={...cold};let faceCalls=0;const k={};for(const n of ['box','finishBox','ball','rod','leaves'])k[n]=(...args)=>rows.push([n,args]);k.face=(x,y,z,w,h,callback,yaw,lit,res)=>{faceCalls++;rows.push(['face',[x,y,z,w,h,yaw,lit,res]]);const invoke=fn=>{const tr=trace();fn(tr.g,res,Math.max(128,Math.round(res*h/w)));paints.push(tr.done())};invoke(callback);return invoke};
 day.select(1);p.drawBay(k,d,()=>0,photo,updates,'fictional-material',key,seal);assert.equal(faceCalls,1);assert.equal(updates.length,1);updates[0]();assert.equal(paints.length,1);Object.assign(photo,ready);updates[0]();updates[0]();assert.equal(paints.length,2);day.select(3);updates[0]();updates[0]();assert.equal(paints.length,3);day.select(1);updates[0]();updates[0]();assert.equal(paints.length,4);return {rows,paints,faceCalls}}
test('actual original drawBay stock geometry, single repaint handle and lifecycle sequence; only ready open side art changes',()=>{
 clear();for(const brand of [467,473,72,457]){const b=actualBays([brand],61000+brand,brand===457?1:2)[0],r=pair(b),a=draw(A,r.d),c=draw(B,r.d,r.key,r.key===null?null:B.seal);same(a.rows,c.rows);assert.equal(a.faceCalls,c.faceCalls);same(a.paints[0],c.paints[0]);same(a.paints[2],c.paints[2]);
 if(targets.has(brand)){const extra=art(B,b.shop,brand<468?1:2);same(removeOnce(a.paints[1],tvTrace(512,270)),removeOnce(c.paints[1],extra));same(c.paints[1],c.paints[3])}else same(a.paints,c.paints)}
});
if(process.env.MZ_ELECTRONICS_WINDOW_COST==='1')test('controlled genuine source proof cost: two fixed ABBA cohorts, all real eligible membership and old outputs checked, no selection',()=>{
 assert.equal(typeof globalThis.gc,'function');clear();
 function cohort(mixed){
  const rows=[],strips=[],rowCodes=[],stripCodes=[];let parent=70000;
  const positiveCodes=brandRows.flatMap(([brand,, ,n])=>Array(n).fill(brand));assert.equal(positiveCodes.length,670);
  let cursor=0;for(let i=0;i<626;i++){const n=i<44?2:1,slots=Array.from({length:n},(_,j)=>[j*.3,0,0,5.93]);strips.push([parent++,'fictional proof benchmark',2,3.7,slots]);stripCodes.push(...positiveCodes.slice(cursor,cursor+n));cursor+=n}assert.equal(cursor,670);
  function add(brand,n,area){for(let i=0;i<n;i++){strips.push([parent++,'fictional proof benchmark',area,3.7,[[0,0,0,5.93]]]);stripCodes.push(brand)}}
  function nonarc(brand,n){for(let i=0;i<n;i++){rows.push([parent++,0,0,0,1,1,0,5.93,'','fictional',null,true,null,3,[[0,0,0,5.93]]]);rowCodes.push(brand)}}
  add(467,25,1);add(473,2,1);add(388,197,2);
  if(mixed){nonarc(467,396);nonarc(473,265);add(416,194,2);add(0,1287,2)}else add(0,2142,2);
  const packed=[...rowCodes,...stripCodes].map(x=>encodeStore(x+1)).join(''),bays=assignFronts(rows,strips,palette,packed);assert.equal(bays.length,3036);
  const oa=()=>A.combined(bays,rows,[],true),nb=()=>B.combined(bays,rows,[],true,true);
  {const a=oa(),b=nb();let target=0,model=0,house=0;for(const r of bays){same(descriptor(A,r,a),descriptor(B,r,b));assert.equal(a.modelPaintBays.has(r),b.modelPaintBays.has(r));if(accepted(B,r,b))target++;if(b.modelPaintBays.has(r))model++;if(descriptor(B,r,b).genericHouseStorageQualified===true)house++;}assert.equal(target,670);assert.equal(model,197);assert.equal(house,mixed?194:0)}
  const pos=bays[rowCodes.length],neg=bays[rowCodes.length+670],model=bays[rowCodes.length+697];
  function verify(arm,p){assert(p.modelPaintBays.has(model));assert(!p.modelPaintBays.has(pos));if(arm==='B'){assert(accepted(B,pos,p));assert(!accepted(B,neg,p))}else assert(!Object.hasOwn(p,'electronicsWindowProof'))}
  for(let i=0;i<3;i++){verify('A',oa());verify('B',nb())}
  function one(arm){globalThis.gc();const mem=process.memoryUsage().heapUsed,t=performance.now(),p=arm==='A'?oa():nb(),wall=performance.now()-t,pre=process.memoryUsage().heapUsed-mem;globalThis.gc();const retained=process.memoryUsage().heapUsed-mem;verify(arm,p);return {arm,wall,retained,pre}}
  const runs=['A','B','B','A','A','B','B','A'].map(one),pairs=[];for(let i=0;i<runs.length;i+=2){const a=runs[i].arm==='A'?runs[i]:runs[i+1],b=runs[i].arm==='B'?runs[i]:runs[i+1];pairs.push({wall:b.wall-a.wall,retained:b.retained-a.retained,pre:b.pre-a.pre})}
  const median=a=>{const z=[...a].sort((a,b)=>a-b);return(z[1]+z[2])/2},wallMedian=median(pairs.map(p=>p.wall)),heapMedian=median(pairs.map(p=>p.retained)),gate=wallMedian<=4&&pairs.every(p=>p.wall<=10)&&heapMedian<=131072&&pairs.every(p=>p.retained<=262144);const result={cohort:mixed?'mixed-actual-count-controls':'primary',controlledSourceOnly:true,actualWorld:false,bays:bays.length,electronicsPositive:670,nonBusiness:27,nonArcade:mixed?661:0,model:197,house:mixed?194:0,other:mixed?1287:2142,runs,pairs,wallMedian,heapMedian,gate};console.log(JSON.stringify(result));return gate;
 }
 const primary=cohort(false),mixed=cohort(true);assert(primary&&mixed,'both fixed original proof wall/retained gates');
});
