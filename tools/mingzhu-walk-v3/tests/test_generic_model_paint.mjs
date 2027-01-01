import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readBeforeHouseStorage as readFileSync} from './generic-house-storage-legacy-inverse.mjs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {modelPaintPredecessor} from './generic-model-paint-legacy-inverse.mjs';
import {beveragePriceboardPredecessor,beveragePredecessor} from './generic-beverage-legacy-inverse.mjs';
import {assignFronts,encodeStore} from '../src/buildings/frontage-plan.js';
import {retailRecipe,goods} from '../src/commerce/tenants.js';
import {suitePlan} from '../src/buildings/building-plan.js';
import {prop} from '../src/world/city-props.js';
import {printBoard} from '../src/landmarks/landmark-kit.js';
import {packageDisplay,bakeryLoaf} from '../src/commerce/shop-layout.js';
import {mealTray} from '../src/commerce/meal-service.js';
import {toyParts} from '../src/gameplay/toy-models.js';
import {fashionRack} from '../src/buildings/facility-parts.js';
import {stockHanger} from '../src/buildings/home-furniture.js';
const D=fileURLToPath(new URL('../',import.meta.url)),read=p=>readFileSync(D+p,'utf8'),SHA=s=>createHash('sha256').update(s).digest('hex');
const rp='src/buildings/room-furniture.js',fp='src/buildings/building-life.js',room=read(rp),factory=read(fp),oldRoom=modelPaintPredecessor(rp,room),oldFactory=modelPaintPredecessor(fp,factory);
const brands=Array.from({length:9},(_,i)=>387+i),positive=new Set([388,390,392,394,395]),fronts={388:5,390:5,392:4,394:0,395:1},targetIndex={388:1,390:0,392:2,394:0,395:1};
const palette=['mixed','home','business'];
export function actualBays(brand,parent=123,rows=[],pos=[0,0,0,4]){
 // Genuine assignFronts builds the arcade row and canonical recipe itself;
 // the fixture supplies only an anonymous local strip and actual codec value.
 return assignFronts(rows,[[parent,'fictional',0,2.7,[pos]]],palette,encodeStore(brand+1));
}
function producer(src,facilities=new Map(),held=()=>false){const a=src.indexOf('function shopAddress('),b=src.indexOf('// The stock photo sheet',a);assert(a>=0&&b>a);const v=src.slice(a,b),next=v.includes('function modelPaintArcadeBays(');return new Function('facilities','palette','precinct','heldPlot','retailRecipe','goods',v+'return {shopBay,proof:'+ (next?'modelPaintArcadeBays':'null')+'};')(facilities,palette,()=>({id:0}),held,retailRecipe,goods);}
const beforeProducer=producer(oldFactory),afterProducer=producer(factory);
export function actualEntries(brand,parent=123){const bays=actualBays(brand,parent),b=bays[0],proof=afterProducer.proof(bays,[],[]);return {a:beforeProducer.shopBay(b),b:afterProducer.shopBay(b,proof),bay:b,proof};}
const infoFor=(e,variant=0,mirror=1)=>({tenant:e.tenant,kind:e.kind,variant,wood:'#856449',color:e.tenant.tone,staff:91+variant,id:'anonymous-model-stock',name:'匿名虚拟陈列房',address:'虚拟陈列',mirror});
function qualifier(held=()=>false){const a=room.indexOf('function genericModelPaint('),b=room.indexOf('// Stock sports packages',a);assert(a>=0&&b>a);return new Function('heldPlot','retailRecipe','catalogueGoods',room.slice(a,b)+'return genericModelPaint;')(held,retailRecipe,goods);}
const guard=qualifier(),compile=(src,held=()=>false)=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf','printBoard','mealTray','catalogueGoods',src.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,prop,{},held,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf,printBoard,mealTray,goods);
const before=compile(oldRoom),after=compile(room),donorText=s=>s.slice(s.indexOf('function merchandise('),s.indexOf('\n}',s.indexOf('function merchandise('))+2),merchandise=new Function(donorText(oldRoom)+'\nreturn merchandise;')();
function capture(){const rows=[];return {rows,k:Object.fromEntries(['box','cyl','ball','rod','leaves','part','finishBox','bench','prop','face'].map(n=>[n,(...a)=>rows.push([n,...a])]))};}
function emit(fn,e,variant=0,mirror=1,modify=()=>{}){const info=infoFor(e,variant,mirror),plan=suitePlan(e,info),{rows,k}=capture(),events=[],callbacks=[],checkouts=[];modify(info,plan);const old=Math.random;let rng=0;Math.random=()=>{rng++;return .5;};try{fn({entry:e,k,v:{board:(k2,...a)=>{assert.equal(k2,k);events.push(['board',...a]);}},block:(...a)=>events.push(['block',...a]),spot:(x,z,t,f,r)=>{events.push(['spot',x,z,t,typeof f,r]);callbacks.push({t,f});},person:(...a)=>events.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:t=>checkouts.push(t)},plan,info);}finally{Math.random=old;}for(const {t,f} of callbacks)if(t.endsWith(' · 选购')||t.startsWith('选购 · '))f();return {rows,events,checkouts,info,plan,rng};}
const covers=['#6a888c','#c08067','#647a9d','#a99978','#9c837e'];
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
function merch(d,x,y,z,c,l,wood){const r=capture();assert.equal(merchandise(r.k,d,x,y,z,c,l,wood),true);return r.rows;}
export function auditRows(brand,variant,mirror){const {a:e0,b:e1}=actualEntries(brand),a=emit(before,e0,variant,mirror),b=emit(after,e1,variant,mirror);assert.deepEqual(a.info,b.info);assert.deepEqual(a.plan,b.plan);assert.deepEqual(a.events,b.events);assert.deepEqual(a.checkouts,b.checkouts);assert.equal(a.checkouts.length,7);assert.equal(a.events.filter(r=>r[0]==='person').length,1);assert.equal(a.events.filter(r=>r[0]==='board').length,11);assert.equal(a.rng,0);assert.equal(b.rng,0);
 const all=new Set(),removed=new Set(),added=[];let target=0;
 for(const z of a.plan.zones.filter(q=>q.type==='shop'))for(let i=0;i<3;i++)for(let j=0;j<4;j++)for(let l=-2;l<=2;l++){
  const ax=z.x+z.side*.36,az=z.z+(i-1)*1.65,w=az+l*.27,y=.16+j*.54,c=(l+j)%2?a.info.tenant.tone:covers[(i+j+l+variant+5)%5];
  const car=merch('car',ax,y,w,c,l,a.info.wood);assert.equal(car.length,2);const ids=car.map(r=>{const hit=a.rows.flatMap((q,n)=>eq(q,r)?[n]:[]);assert.equal(hit.length,1);return hit[0];});assert.equal(ids[1],ids[0]+1);assert(ids.every(n=>!all.has(n)));ids.forEach(n=>all.add(n));
  if(a.info.tenant.items[i]!==goods.get('model-4')||!(j===1||j===2))continue;target++;ids.forEach(n=>removed.add(n));const tin=merch('tin',ax,.10+j*.54+.059/2-.0001,w,c,l,a.info.wood);assert.equal(tin.length,2);assert(tin.every(r=>r[0]==='cyl'));assert.equal(tin[0][7],c);assert.equal(tin[1][7],'#f8eddc');added.push(...tin);
 }
 assert.equal(all.size,240);assert.equal(target,positive.has(brand)?20:0);assert.equal(removed.size,target*2);assert.equal(added.length,target*2);const survivors=a.rows.filter((_,i)=>!removed.has(i));assert.deepEqual(b.rows,[...survivors,...added]);const first=rows=>[...new Set(rows.filter(r=>['box','cyl','ball'].includes(r[0])).map(r=>r[0]))];assert.deepEqual(first(b.rows),first(a.rows));assert(first(a.rows).includes('box')&&first(a.rows).includes('cyl'));assert.deepEqual(b.rows.filter(r=>r[0]==='box'),survivors.filter(r=>r[0]==='box'));assert.deepEqual(b.rows.filter(r=>r[0]==='cyl'),[...a.rows.filter(r=>r[0]==='cyl'),...added]);return {a:a.rows,b:b.rows,removed:Array.from(removed),added,target,events:a.events.length,checkout:a.checkouts.length};}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 test('exact model-paint product predecessor and untouched old merchandise and historical test assertions',()=>{
  assert.equal(SHA(oldFactory),'c84a048f004746e6cc41cb33bec5d6f3f405b744aed6b9389aca0e4c0b162165');assert.equal(SHA(oldRoom),'92c70446ed8794ec9513164547797e1cbc683e235fa6c1fb9e1b6daae2c93004');assert.equal(donorText(room),donorText(oldRoom));
  for(const [p,s,o] of [[fp,factory,oldFactory],[rp,room,oldRoom]]){assert.equal(modelPaintPredecessor(p,o),o);assert.throws(()=>modelPaintPredecessor(p,s+'\n'));assert.throws(()=>modelPaintPredecessor(p,o+'\n'));assert.throws(()=>modelPaintPredecessor(p,s.replace('genericModelPaintQualified','fakeModelPaintQualified')));const earlier=beveragePredecessor(p,o);assert.equal(beveragePredecessor(p,s),earlier);assert.equal(beveragePredecessor(p,earlier),earlier);}
  for(const [p,s,o,d] of [[fp,factory,oldFactory,'706d9d0acfa7ab4e56b3317135abe96083ce62fac16fb14d3183725a55214926'],[rp,room,oldRoom,'f9b27ce9e651919e00a6740ec7ceeda10890c0a7200f5d652a9b54b02f7a4b4b']]){assert.equal(SHA(beveragePriceboardPredecessor(p,o)),d);assert.equal(SHA(beveragePriceboardPredecessor(p,s)),d);}
  const ap='tests/generic-beverage-legacy-inverse.mjs',pp='tests/test_generic_beverage_priceboard.mjs',ad=modelPaintPredecessor(ap,read(ap)),pt=modelPaintPredecessor(pp,read(pp));assert.equal(SHA(ad),'2f563e1e044a0665f88be54617a3abf1f33482bcc2d62a301ce494177cee79b0');assert.equal(SHA(pt),'3546350046b39cbb013bc8ee12dc869abbd5fdcf9df1218fa19ac16f0f8967d9');
  for(const [p,s,o] of [[ap,read(ap),ad],[pp,read(pp),pt]]){assert.equal(modelPaintPredecessor(p,o),o);assert.throws(()=>modelPaintPredecessor(p,s+'\n'));assert.throws(()=>modelPaintPredecessor(p,o+'\n'));}
  const a=ad.indexOf('// Later fixed shelf priceboard batch:'),b=ad.indexOf('export function beveragePredecessor(',a);assert(a>=0&&b>a);const inv=(ad.slice(0,a)+ad.slice(b)).replace(' text=beveragePriceboardPredecessor(path,text);\n assert.equal(SHA(text),d.afterSHA,key+\' beverage candidate\');',' assert.equal(digest,d.afterSHA,key+\' beverage candidate\');');assert.equal(SHA(inv),'483c6f58cdb27777e48d06c8c3113ab5a3a7903e9ee2376d048bfd6584baf119');const sp=read('tests/test_generic_beverage_sample_display.mjs');assert.equal(SHA(sp),'68fdab8f8e3b92a679bf68259e1e89cd66976fb363557a50499c4228a1fd66ce');const prior=sp.replace("import {readBeforeBeveragePriceboard as readFileSync} from './generic-beverage-legacy-inverse.mjs';","import {readFileSync} from 'node:fs';");assert.equal(SHA(prior),'0617cb099c7e194e53784a7c4ca0cb26cc5d81ff0b27b6dfe252a9574842efa2');
  const body=factory.slice(factory.indexOf('const bays=assignFronts('));assert(body.indexOf('const modelPaintBays=modelPaintArcadeBays(bays,rows,lots);')<body.indexOf('rows.splice('));assert.equal(body.split('shopBay(bay,modelPaintBays)').length,2);assert.equal(body.split('shopBay(row,modelPaintBays)').length,3);
 });
 test('nine genuine assigned arcade recipes, actual five positive and four legitimate no-SKU; strict parent proof and consumer negatives',()=>{
  for(const brand of brands){const {a,b,bay,proof}=actualEntries(brand),t=retailRecipe(brand),is=positive.has(brand);assert.equal(bay.shop,t);assert.equal(bay.row.arcade,true);assert.equal(bay.seed,2**49+bay.row[0]*65536+bay.index);assert.equal(t.items.some(q=>q===goods.get('model-4')),is);assert.equal(Object.hasOwn(b,'genericModelPaintQualified'),is);const {genericModelPaintQualified,...rest}=b;assert.deepEqual(rest,a);assert.equal(proof.has(bay),is);const info=infoFor(b),plan=suitePlan(b,info);assert.equal(guard(b,info,plan),is);
   if(is){assert.equal(t.front,fronts[brand]);assert.equal(t.items.findIndex(q=>q===goods.get('model-4')),targetIndex[brand]);assert.equal(genericModelPaintQualified,true);}
   assert.deepEqual(afterProducer.shopBay(bay),beforeProducer.shopBay(bay));assert.deepEqual(afterProducer.shopBay({...bay},proof),beforeProducer.shopBay({...bay}));
   const parent=bay.row[0];for(const [rows,lots] of [[[[parent]],[]],[[],[[1,0,0,0,0,[parent]]]],[[],[[1,0,0,0,0,null]]]]){const p=afterProducer.proof([bay],rows,lots);assert(!p.has(bay));assert.deepEqual(afterProducer.shopBay(bay,p),beforeProducer.shopBay(bay));}
   for(const p of [producer(factory,new Map([[parent,true]])),producer(factory,new Map(),()=>true)]){const pf=p.proof([bay],[],[]);assert(!pf.has(bay));const x=p.shopBay(bay,pf);assert(!Object.hasOwn(x,'genericModelPaintQualified'));}
   for(const bad of [{...bay,row:{...bay.row,arcade:false}},{...bay,row:{...bay.row,8:'fictional named'}},{...bay,row:{...bay.row,10:'fictional spec'}},{...bay,row:{...bay.row,0:NaN}},{...bay,row:{...bay.row,0:2**41},seed:2**49},{...bay,seed:bay.seed+1},{...bay,pos:[0,0,0,0]},{...bay,pos:[0,0,0,NaN]},{...bay,shop:{...t}}]){const pf=afterProducer.proof([bad],[],[]);assert(!pf.has(bad));assert(!Object.hasOwn(afterProducer.shopBay(bad,pf),'genericModelPaintQualified'));}
   for(const x of [rest,{...b,genericModelPaintQualified:'true'},{...b,arcade:false},{...b,bay:false},{...b,storeDoor:false},{...b,generated:false},{...b,kind:0},{...b,parent:NaN},{...b,unit:0},{...b,seed:b.seed+1},{...b,width:0},{...b,facility:{}},{...b,spec:'fictional named'},{...b,tenant:{...t}}])assert(!guard(x,infoFor(x),plan));for(const i of [{...info,decor:{}},{...info,program:{}},{...info,plan:{}},{...info,tenant:{...t}}])assert(!guard(b,i,plan));assert(!guard(b,info,{zones:[]}));assert(!qualifier(()=>true)(b,info,plan));
  }
  for(const brand of [0,9,19,27,54,74,99,107]){const b=actualBays(brand)[0],proof=afterProducer.proof([b],[],[]);assert(!proof.has(b));assert.deepEqual(afterProducer.shopBay(b,proof),beforeProducer.shopBay(b));}
 });
 test('all nine canonical recipes x four variants x both mirrors: only original 20 middle target slots use unchanged tin donor, old business and batch row order exact',()=>{
  for(const brand of brands)for(let variant=0;variant<4;variant++)for(const mirror of [-1,1]){const r=auditRows(brand,variant,mirror);assert.equal(r.target,positive.has(brand)?20:0);if(positive.has(brand)){const {a,b}=actualEntries(brand),old=emit(before,a,variant,mirror);const {genericModelPaintQualified,...missing}=b;assert.deepEqual(emit(after,missing,variant,mirror),old);for(const bad of [{...b,genericModelPaintQualified:'true'},{...b,arcade:false},{...b,facility:{}},{...b,seed:b.seed+1}]){const q=emit(after,bad,variant,mirror);assert.deepEqual(q.rows,old.rows);assert.deepEqual(q.events,old.events);}for(const mutate of [(i)=>i.plan={},(i)=>i.program={},(i)=>i.decor={},(i,p)=>p.zones.splice(p.zones.findIndex(z=>z.type==='shop'),1)]){const aa=emit(before,b,variant,mirror,mutate),bb=emit(after,b,variant,mirror,mutate);assert.deepEqual(bb,aa);}}}
 });
}
