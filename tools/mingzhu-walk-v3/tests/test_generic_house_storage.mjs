// Source/native component tests for the real ordinary anonymous producer and stock emitter.
// These are fictional local records, not actual map rooms or GL screenshots.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {houseStoragePredecessor,readBeforeHouseStorage} from './generic-house-storage-legacy-inverse.mjs';
import {electronicsWindowPredecessor} from './electronics-window-legacy-inverse.mjs';
import {beveragePredecessor,beveragePriceboardPredecessor} from './generic-beverage-legacy-inverse.mjs';
import {readFileSync as readBeforeSoup} from './generic-food-soup-legacy-inverse.mjs';
import {modelPaintPredecessor} from './generic-model-paint-legacy-inverse.mjs';
import {assignFronts,encodeStore} from '../src/buildings/frontage-plan.js';
import {retailRecipe,goods} from '../src/commerce/tenants.js';
import {suiteInfo,suitePlan,prepareFacilities} from '../src/buildings/building-plan.js';
import {installDistricts,heldPlot,quarter,precinct,climate,household,householdAt} from '../src/world/district-mods.js';
import {furnishSuite as actualFurnishSuite} from '../src/buildings/room-furniture.js';
import {facilityPart,facilityFinish,fashionRack} from '../src/buildings/facility-parts.js';
import {stockHanger} from '../src/buildings/home-furniture.js';
import {interiorParts} from '../src/buildings/interior-parts.js';
import {prop} from '../src/world/city-props.js';
import {printBoard} from '../src/landmarks/landmark-kit.js';
import {packageDisplay,bakeryLoaf} from '../src/commerce/shop-layout.js';
import {mealTray} from '../src/commerce/meal-service.js';
import {toyParts} from '../src/gameplay/toy-models.js';
const dir=fileURLToPath(new URL('../',import.meta.url)),read=p=>readFileSync(dir+p,'utf8'),SHA=s=>createHash('sha256').update(s).digest('hex');
const fp='src/buildings/building-life.js',rp='src/buildings/room-furniture.js',factory=electronicsWindowPredecessor(fp,read(fp)),room=read(rp),oldFactory=houseStoragePredecessor(fp,factory),oldRoom=houseStoragePredecessor(rp,room);
const brands=Array.from({length:9},(_,i)=>414+i),expectedFront=[5,1,5,5,1,4,5,2,0],expectedIndex=[-1,-1,1,1,2,-1,0,-1,1],positives=new Set([416,417,418,420,422]),palette=['mixed','home','business'];
const clear={tile:160,tiles:[],palette:[],context:{step:10,origin:[-10,-10],n:2,holds:[[],[]]}};
const protectedContext={...clear,context:{...clear.context,holds:[[0,2],[0,2]]}};
const overlapContext={...clear,context:{...clear.context,holds:[[1,2],[]]}};
const missing={tile:160,tiles:[],palette:[]},mapped={...clear,tiles:[[0,0]],palette:['business']};
const flag='genericHouseStorageQualified',modelFlag='genericModelPaintQualified',has=(o,k=flag)=>Object.hasOwn(o,k);
const strip=o=>{const {[flag]:_,...rest}=o;return rest;};
function actualBays(codes,parent=1900416,area=2,positions=codes.map((_,i)=>[i*.5,0,0,4])){
 return assignFronts([],[[parent,'匿名虚构QA',area,2,positions]],palette,codes.map(x=>encodeStore(x+1)).join(''));
}
const house=brand=>actualBays([brand])[0];
function producer(src,facilities=new Map()){
 const a=src.indexOf('function shopAddress('),b=src.indexOf('// The stock photo sheet',a);assert(a>=0&&b>a);
 const code=src.slice(a,b);
 const more=code.includes('function qualifiedArcadeMerchandiseBays(')?',combined:qualifiedArcadeMerchandiseBays':'';
 return new Function('facilities','palette','precinct','heldPlot','quarter','retailRecipe','goods',code+'return {shopBay,modelOnly:modelPaintArcadeBays'+more+'};')(facilities,palette,precinct,heldPlot,quarter,retailRecipe,goods);
}
function pair(bays,rows=[],lots=[],facilities=new Map()){
 const a=producer(oldFactory,facilities),b=producer(factory,facilities),q=b.combined(bays,rows,lots,true),old=a.modelOnly(bays,rows,lots);
 const get=b0=>({old:a.shopBay(b0,old),actual:b.shopBay(b0,q.modelPaintBays,q.houseStorageProof)});
 return {a,b,q,old,get};
}
function originalInfo(entry){const base=suiteInfo(entry,1,1,1);assert.equal(base.tenant,null);return {...base,name:entry.tenant.name,tenant:entry.tenant,address:entry.hint,color:entry.tenant.tone};}
function guardFrom(src){const a=src.indexOf('function genericHouseStorage('),b=src.indexOf('// Stock sports packages',a);assert(a>=0&&b>a);return new Function('heldPlot','quarter','retailRecipe','catalogueGoods',src.slice(a,b)+'return genericHouseStorage;')(heldPlot,quarter,retailRecipe,goods);}
const guard=guardFrom(room);
function assertDenied(b0,p=pair([b0])){
 assert(!has(p.get(b0).actual));assert.deepEqual(p.get(b0).actual,p.get(b0).old);
}
function compile(s){
 return new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','quarter','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf','printBoard','mealTray','catalogueGoods',s.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(facilityPart,facilityFinish,interiorParts,prop,climate,heldPlot,quarter,household,householdAt,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf,printBoard,mealTray,goods);
}
const before=compile(oldRoom),after=compile(room);
function emit(fn,e,variant,mirror){
 const info=originalInfo(e);if(variant!==undefined)info.variant=variant;if(mirror!==undefined)info.mirror=mirror;
 const plan=suitePlan(e,info),rows=[],events=[],callbacks=[],checkouts=[],k=Object.fromEntries(['box','cyl','ball','rod','leaves','part','finishBox','bench','face'].map(n=>[n,(...v)=>rows.push([n,...v])]));
 const state={cash:100,cityLife:{goods:0,bag:{},shift:0,hotel:null,until:0}},original=JSON.stringify(state),oldRandom=Math.random;let rng=0;
 Math.random=()=>{rng++;return .5;};
 try{
  fn({entry:e,k,v:{board:(other,...v)=>{assert.equal(other,k);events.push(['board',...v])}},block:(...v)=>events.push(['block',...v]),
    spot:(x,z,t,f,r)=>{events.push(['spot',x,z,t,typeof f,r]);callbacks.push({t,f})},
    person:(...v)=>events.push(['person',...v]),dispatch:{state},checkout:t=>checkouts.push(t),sit:()=>{},startJob:()=>{}},plan,info);
  for(const {t,f} of callbacks)if(t.endsWith(' · 选购')||t.startsWith('选购 · '))f();
 }finally{Math.random=oldRandom}
 assert.equal(JSON.stringify(state),original,'no transaction');
 return {rows,events,checkouts,info,plan,rng};
}
const covers=['#6a888c','#c08067','#647a9d','#a99978','#9c837e'];
const equalRow=(a,b)=>a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
function uniqueRow(rows,r){const ids=rows.flatMap((q,i)=>equalRow(q,r)?[i]:[]);assert.equal(ids.length,1,'original unique stock/support row');return ids[0]}
function auditRows(brand,variant,mirror){
 const raw=house(brand),{old:e0,actual:e1}=pair([raw]).get(raw),a=emit(before,e0,variant,mirror),b=emit(after,e1,variant,mirror);
 assert.deepEqual(b.info,a.info);assert.deepEqual(b.plan,a.plan);assert.deepEqual(b.events,a.events);assert.deepEqual(b.checkouts,a.checkouts);
 assert.equal(a.events.filter(x=>x[0]==='board').length,11);assert.equal(a.events.filter(x=>x[0]==='block').length,9);assert.equal(a.events.filter(x=>x[0]==='person').length,1);assert.equal(a.checkouts.length,7);assert(a.checkouts.every(x=>x===e0.tenant));assert.equal(a.rng,0);assert.equal(b.rng,0);
 const all=new Set(),removed=new Set(),added=[],tiers=[0,0,0,0],sides={'-1':0,'1':0};let target=0;
 for(const z of a.plan.zones.filter(q=>q.type==='shop'))for(let i=0;i<3;i++)for(let j=0;j<4;j++)for(let l=-2;l<=2;l++){
  const ax=z.x+z.side*.36,az=z.z+(i-1)*1.65,w=az+l*.27,y=.16+j*.54,c=(l+j)%2?a.info.tenant.tone:covers[(i+j+l+a.info.variant+5)%5];
  const old=[['cyl',ax,y+.13,w,.11,.26,.11,c],['cyl',ax,y+.30,w,.235,.11,.235,'#f8eddc']].map(q=>uniqueRow(a.rows,q));
  assert.equal(old[1],old[0]+1);for(const n of old){assert(!all.has(n));all.add(n)}
  if(!positives.has(brand)||a.info.tenant.items[i]!==goods.get('house-2'))continue;
  target++;tiers[j]++;sides[z.side]++;old.forEach(n=>removed.add(n));
  const base=.10+j*.54+.059/2-.0001,donor=['box',ax,base+.16,w,.45,.32,.22,c];
  uniqueRow(a.rows,['box',ax,.10+j*.54,az,.78,.059,1.49,a.info.wood]);
  if(j<3){uniqueRow(a.rows,['box',ax,.10+(j+1)*.54,az,.78,.059,1.49,a.info.wood]);assert(.10+(j+1)*.54-.059/2-(donor[2]+.16)>.16);}
  for(const s of [-1,1])uniqueRow(a.rows,['box',ax,.94,az+s*.73,.78,1.88,.046,'#5a686b']);
  assert(Math.abs((.10+j*.54+.059/2)-(donor[2]-.16)-.0001)<1e-9);
  assert(.78/2-.45/2>=.165-1e-9&&1.49/2-Math.abs(w-az)-.22/2>=.094999999&&.73-.046/2-Math.abs(w-az)-.22/2>=.056999999);
  assert(.27-.22>=.049999999);added.push(donor);
 }
 assert.equal(all.size,240);assert.equal(target,positives.has(brand)?40:0);assert.equal(removed.size,target*2);assert.equal(added.length,target);
 if(target){assert.deepEqual(tiers,[10,10,10,10]);assert.deepEqual(sides,{'-1':20,'1':20})}
 const surviving=a.rows.filter((_,i)=>!removed.has(i));
 assert.deepEqual(b.rows,[...surviving,...added]);
 assert.deepEqual(b.rows.filter(x=>x[0]==='box'),[...surviving.filter(x=>x[0]==='box'),...added]);
 assert.deepEqual(b.rows.filter(x=>x[0]==='cyl'),surviving.filter(x=>x[0]==='cyl'));
 const first=q=>[...new Set(q.filter(x=>['box','cyl','ball'].includes(x[0])).map(x=>x[0]))];assert.deepEqual(first(b.rows),first(a.rows));
 assert.equal(b.rows.length,a.rows.length-target);
 return {a,b,e0,e1,target,removed,added};
}
test('exact source predecessor, one combined catalogue pass and unchanged prior donor',()=>{
 assert.equal(SHA(oldFactory),'f607052165c7edb0b549396501d075e42103bcbc6d9e564bafab61db3be9e6f5');
 assert.equal(SHA(oldRoom),'78259a796b690f2c10d515cff8ae0eb2f5275bd446382324062ead3ab46bcb63');
 for(const [p,text,old]of [[fp,factory,oldFactory],[rp,room,oldRoom]]){
  assert.equal(houseStoragePredecessor(p,old),old);assert.throws(()=>houseStoragePredecessor(p,text+'\n'));assert.throws(()=>houseStoragePredecessor(p,text.replace(flag,'wrongHouseFlag')));assert.equal(modelPaintPredecessor(p,text),modelPaintPredecessor(p,old));
 }
 const fn=factory.slice(factory.indexOf('function qualifiedArcadeMerchandiseBays('),factory.indexOf('// Keep the old three-argument'));
 for(const s of ['for(const b of bays)','for(const row of rows)','for(const lot of lots)'])assert.equal(fn.split(s).length,2);
 const body=factory.slice(factory.indexOf('const bays=assignFronts('));
 assert.equal(body.split('qualifiedArcadeMerchandiseBays(bays,rows,lots,true)').length,2);
 assert(body.indexOf('qualifiedArcadeMerchandiseBays(bays,rows,lots,true)')<body.indexOf('rows.splice('));
 assert.equal(body.split('shopBay(bay,modelPaintBays,houseStorageProof)').length,2);
 assert.equal(body.split('shopBay(row,modelPaintBays,houseStorageProof)').length,3);
 assert.equal(room.slice(room.indexOf('function merchandise(')),oldRoom.slice(oldRoom.indexOf('function merchandise(')));
});
test('historical exact readers retain all six old test adapters, including the optional wood/toy BASE paths',()=>{
 const hashes={"tests/generic-model-paint-legacy-inverse.mjs":["40738d02ecf673e6bba5c22c05c66801dc6718e9ce8717ec4e52318953fc354e","9ff8094735298c7930ba435770c4dd3611d86fd089ceae1d2e166d5fbafaedb2"],"tests/test_generic_model_paint.mjs":["06d4335766b3c365ee38283661100648a9ba45e9fa5b97398e4efb299abe26b2","89f426905b5a122e4a1374b4107e4de50f4a98548f1551c6c25e98a662366fdd"],"tests/test_generic_fashion_display.mjs":["8c68ddf9eb65552ee03f3cf7c2221d61f098e05e075af0b878c0b12b6e20cd7d","00fb647d311d711b7732b263da49e959f7f24429b7423b5842c8b6f23b3e770b"],"tests/test_city_surface_source_reuse.mjs":["94d0a340502d495c9dae3d7f15a4f0b18a94c889f3f776774b459c49207f89a3","b6b8c7b8ff5aae1ad54c2632d4771d821cc25af0e4dacb98ce1c667b7c35ce74"],"tests/test_wood_floor_surface_source_reuse.mjs":["93378bf83cf049178264b8804d685e4b3ac6d1d2efd35db8b20409644cd92bec","910cceed7cea9a490f9cfac72adcab5bf7b697af44306622ccb643eae03299d5"],"tests/generic-beverage-legacy-inverse.mjs":["36fe3a4969efe1c1b7280629c934d83d5a80995fb99eb9b339b0715082b6fd77","3fac87fb336dd56a14634959f8897bed45adf423f246fb753e34e70c071a9904"]};
 for(const [p,[beforeSHA,afterSHA]] of Object.entries(hashes)){
  const raw=read(p),before=houseStoragePredecessor(p,raw),path=dir+p,url=new URL('../'+p,import.meta.url);
  // Read actual accepted-after files; do not compare an inverse to itself.
  assert.equal(SHA(raw),afterSHA);assert.equal(SHA(before),beforeSHA);assert.notEqual(raw,before);
  assert.equal(houseStoragePredecessor(p,before),before);
  assert.equal(readBeforeHouseStorage(path,'utf8'),before);assert.equal(readBeforeHouseStorage(url,'utf8'),before);
  assert.deepEqual(readBeforeHouseStorage(url),readFileSync(url));
  assert.equal(modelPaintPredecessor(p,raw),modelPaintPredecessor(p,before));
  for(const inverse of [houseStoragePredecessor,beveragePriceboardPredecessor,beveragePredecessor]){
   assert.equal(inverse(path,raw),before);assert.equal(inverse(url,before),before);
   assert.throws(()=>inverse(path,raw+'\n'));assert.throws(()=>inverse(path,before+'\n'));
  }
 }
 // Actual historical readers for the two optional BASE comparisons.
 for(const p of ['tests/test_city_surface_source_reuse.mjs','tests/test_generic_fashion_display.mjs']){
  const path=dir+p,before=houseStoragePredecessor(p,read(p));
  assert.equal(readBeforeHouseStorage(new URL('../'+p,import.meta.url),'utf8'),before);
  assert.equal(readBeforeSoup(path,'utf8'),before);
 }
 const unknown='tests/fictional-unregistered-qa-file.mjs',untouched='unregistered test text';
 for(const inverse of [houseStoragePredecessor,modelPaintPredecessor,beveragePriceboardPredecessor,beveragePredecessor])assert.equal(inverse(unknown,untouched),untouched);
});
test('all nine canonical house recipes, strict real quarter and original raw owner proof',()=>{
 installDistricts(clear);
 for(const [i,brand] of brands.entries()){
  const b0=house(brand),t=retailRecipe(brand),p=pair([b0]),{old,actual}=p.get(b0);
  assert.equal(b0.shop,t);assert.equal(b0.row.arcade,true);assert.equal(b0.seed,2**49+b0.row[0]*65536+b0.index);
  assert.equal(t.front,expectedFront[i]);assert.equal(t.items.findIndex(x=>x===goods.get('house-2')),expectedIndex[i]);
  assert.equal(has(actual),positives.has(brand));assert.deepEqual(strip(actual),old);
  if(positives.has(brand)){assert.equal(actual[flag],true);const info=originalInfo(actual),plan=suitePlan(actual,info);assert(guard(actual,info,plan));assert(guard({...actual},info,plan),'ordinary search-spread provenance');assert.deepEqual(p.get(b0).actual,actual,'normal reacquire descriptor');}
  assert.deepEqual(p.b.shopBay(b0),old);assert.deepEqual(p.b.shopBay({...b0},p.q.modelPaintBays,p.q.houseStorageProof),old);
 }
 for(const brand of [0,9,19,27,54,66,74,99,107,423,432])assertDenied(house(brand));
 const b0=house(416),p=pair([b0]),good=p.get(b0).actual;assert(has(good));
 const home=actualBays([416],1900417,1)[0],mixed=actualBays([416],1900418,0)[0];
 assertDenied(home);assertDenied(mixed);
 installDistricts(mapped);const actual=pair([mixed]).get(mixed).actual;assert.equal(actual.zone,'mixed');assert.equal(quarter(actual.x,actual.z,actual.zone).key,'business');assert(has(actual));
 installDistricts(clear);
 for(const data of [protectedContext,missing]){installDistricts(data);assertDenied(b0);assert(!has(p.b.shopBay(b0,p.q.modelPaintBays,p.q.houseStorageProof)));const info=originalInfo(good);assert(!guard(good,info,suitePlan(good,info)));}
 installDistricts(clear);assert(has(p.b.shopBay(b0,p.q.modelPaintBays,p.q.houseStorageProof)));
 const outside=actualBays([416],1900419,2,[[100,100,0,4]])[0];assertDenied(outside);
 installDistricts(overlapContext);const edge=actualBays([416],1900420,2,[[-.8,-5,0,4]])[0];assert(!heldPlot(-.8,-5));assert(heldPlot(-2.8,-7,1.2,-3));assertDenied(edge);
 installDistricts(clear);
});
test('one actual bay/row/lot scan; private domain proof, copied/wrong/changed token negatives and old model equality',()=>{
 installDistricts(clear);const pairRows=actualBays([388,416],1900421),[model,box]=pairRows,p0=producer(oldFactory),p1=producer(factory);
 const counts=[0,0,0],counted=(rows,i)=>({*[Symbol.iterator](){counts[i]++;yield*rows;}});
 const q=p1.combined(counted(pairRows,0),counted([],1),counted([],2),true);assert.deepEqual(counts,[1,1,1]);
 const known=p0.modelOnly(pairRows,[],[]);for(const b of pairRows)assert.equal(q.modelPaintBays.has(b),known.has(b));assert(q.modelPaintBays.has(model));assert(!q.modelPaintBays.has(box));
 assert(has(p1.shopBay(model,q.modelPaintBays,q.houseStorageProof),modelFlag));assert(has(p1.shopBay(box,q.modelPaintBays,q.houseStorageProof)));
 assert(!has(p1.shopBay(box,q.modelPaintBays,q.modelPaintBays)));assert(!has(p1.shopBay(model,q.houseStorageProof,q.houseStorageProof),modelFlag));
 assert(!has(p1.shopBay(box,q.modelPaintBays,{...q.houseStorageProof})));assert(!has(p1.shopBay(box,q.modelPaintBays,Object.create(q.houseStorageProof))));assert(!has(p1.shopBay(box,q.modelPaintBays,{hasHouseStorageBay:()=>true})));
 assert(!has(p1.shopBay(box,q.modelPaintBays,Object.freeze({[Symbol('house-storage-bay-proof')]:()=>true}))));
 const copy={...box};assert(!has(p1.shopBay(copy,q.modelPaintBays,q.houseStorageProof)));
 assert.equal(Object.keys(q.houseStorageProof).length,0);assert.equal(Object.getOwnPropertySymbols(q.houseStorageProof).length,1);assert(Object.isFrozen(q.houseStorageProof));
 const mRecipe=model.shop,hRecipe=box.shop;model.shop=hRecipe;box.shop=mRecipe;
 try{for(const b of [model,box]){const e=p1.shopBay(b,q.modelPaintBays,q.houseStorageProof);assert(!has(e));assert(!has(e,modelFlag));}}
 finally{model.shop=mRecipe;box.shop=hRecipe}
 assert(has(p1.shopBay(model,q.modelPaintBays,q.houseStorageProof),modelFlag));assert(has(p1.shopBay(box,q.modelPaintBays,q.houseStorageProof)));
 const originalItems=hRecipe.items,goodEntry=p1.shopBay(box,q.modelPaintBays,q.houseStorageProof),goodInfo=originalInfo(goodEntry),goodPlan=suitePlan(goodEntry,goodInfo),sparse=originalItems.slice();delete sparse[0];
 try{
  for(const items of [sparse,originalItems.map((x,i)=>i?x:{...x}),[originalItems[0],originalItems[0],originalItems[2]],originalItems.slice(0,2),retailRecipe(415).items]){
   hRecipe.items=items;const fresh=p1.combined([box],[],[],true);assert(!has(p1.shopBay(box,fresh.modelPaintBays,fresh.houseStorageProof)));assert(!has(p1.shopBay(box,q.modelPaintBays,q.houseStorageProof)));assert(!guard(goodEntry,goodInfo,goodPlan));
  }
 }finally{hRecipe.items=originalItems}
 assert(has(p1.shopBay(box,q.modelPaintBays,q.houseStorageProof)));assert(guard(goodEntry,goodInfo,goodPlan));
 const parent=box.row[0],block=[parent,0,0,0,2,1,0,4,'匿名QA办公','虚构','office',1,3,3];
 for(const [rows,lots] of [[[block],[]],[[],[[1,'office','虚构',0,100,[parent]]]],[[],[[1,'office','虚构',0,100,null]]]]){
  const p=pair(pairRows,rows,lots);for(const b of pairRows){assert(!p.q.modelPaintBays.has(b));assert(!has(p.get(b).actual));assert(!has(p.get(b).actual,modelFlag));}
 }
 const facilities=prepareFacilities([block],[]);assert(facilities.has(parent));const m=pair(pairRows,[],[],facilities);assert(!has(m.get(box).actual));assert(!m.q.modelPaintBays.has(model));
 for(const mod of [
  {...box,row:{...box.row,arcade:false}},{...box,row:{...box.row,8:'匿名测试名'}},{...box,row:{...box.row,10:'spec'}},
  {...box,row:{...box.row,0:NaN}},{...box,row:{...box.row,0:2**41}},{...box,index:-1},{...box,index:65536},{...box,index:1.5},{...box,seed:box.seed+1},
  {...box,pos:[0,0,0,0]},{...box,pos:[0,0,0,NaN]},{...box,shop:{...hRecipe}},{...box,shop:{...hRecipe,items:hRecipe.items.map(x=>({...x}))}}
 ]){const p=pair([mod]);assert(!has(p.get(mod).actual));}
 const fallback=assignFronts([],[[1900430,'匿名虚构QA',2,2,[[0,0,0,4]]]],palette,'AA')[0];assert(!Number.isInteger(fallback.shop.brand)||fallback.shop!==retailRecipe(fallback.shop.brand));assertDenied(fallback);
 const legacy=actualBays([416])[0];legacy.shop={...legacy.shop};assertDenied(legacy);
 for(let brand=387;brand<=395;brand++){
  const b=actualBays([brand])[0],p=pair([b]);assert.equal(p.q.modelPaintBays.has(b),p.old.has(b));assert.deepEqual(p.get(b).actual,p.get(b).old);
  assert.equal(p.b.modelOnly([b],[],[]).has(b),p.old.has(b));
 }
});
test('strict room recheck denies absent marker, malformed layout, wrong canonical identity, protection and domain drift',()=>{
 installDistricts(clear);const raw=house(416),e=pair([raw]).get(raw).actual,info=originalInfo(e),plan=suitePlan(e,info);assert(guard(e,info,plan));
 for(const entry of [
  strip(e),{...e,[flag]:false},{...e,[flag]:'true'},Object.create(e),{...e,arcade:false},{...e,bay:false},{...e,generated:false},{...e,storeDoor:false},{...e,building:false},
  {...e,kind:0},{...e,size:1},{...e,levels:2},{...e,parent:-1},{...e,parent:2**41},{...e,unit:0},{...e,unit:65537},{...e,seed:e.seed+1},
  {...e,x:NaN},{...e,z:Infinity},{...e,width:0},{...e,zone:'home'},{...e,facility:{}},{...e,spec:'fictional'},{...e,tenant:{...e.tenant}}
 ])assert(!guard(entry,{...info,tenant:entry.tenant},plan));
 for(const i of [{...info,decor:{}},{...info,program:{}},{...info,plan:{}},{...info,tenant:{...info.tenant}},{...info,mirror:0}])assert(!guard(e,i,plan));
 const sparseZones=plan.zones.slice();delete sparseZones[2];
 const secondShopMissing=plan.zones.slice();delete secondShopMissing[3];
 const inheritedZones=plan.zones.slice();delete inheritedZones[2];
 Object.setPrototypeOf(inheritedZones,Object.assign(Object.create(Array.prototype),{2:plan.zones[2]}));
 const getterZones=plan.zones.slice();Object.defineProperty(getterZones,2,{get(){throw Error('room guard must not read an inherited or accessor zone');}});
 assert.equal(sparseZones.length,4);assert.equal(secondShopMissing.length,4);
 assert.equal(inheritedZones.length,4);assert.equal(Object.hasOwn(inheritedZones,2),false);
 for(const zones of [sparseZones,secondShopMissing,inheritedZones,getterZones])assert(!guard(e,info,{...plan,zones}));
 for(const p of [
  {...plan,W:5.4},{...plan,D:6},{...plan,walls:[[0,0,1,1]]},{...plan,gaps:[{}]},{...plan,zones:plan.zones.slice(0,3)}, {...plan,zones:[...plan.zones,plan.zones[3]]},
  {...plan,zones:plan.zones.map((z,i)=>i===3?{...z,side:plan.zones[2].side}:z)},
  {...plan,zones:plan.zones.map((z,i)=>i===2?{...z,z:z.z+.1}:z)}
 ])assert(!guard(e,info,p));
 const noTarget=house(415),t=noTarget.shop;assert(!guard({...e,tenant:t},{...info,tenant:t},plan));
 installDistricts(protectedContext);assert(!guard(e,info,plan));installDistricts(missing);assert(!guard(e,info,plan));installDistricts(clear);
});
test('exact all 40 target lamps to 40 same-existing box rows, all old surviving rows/boards/F callbacks/actor/collision unchanged, all 9 recipes x 4 variants x 2 mirrors',()=>{
 installDistricts(clear);
 for(const brand of brands)for(let variant=0;variant<4;variant++)for(const mirror of [-1,1]){
  const q=auditRows(brand,variant,mirror);assert.equal(q.target,positives.has(brand)?40:0);
  if(q.target){const old=emit(before,q.e0,variant,mirror),excluded=emit(after,strip(q.e1),variant,mirror);assert.deepEqual(excluded,old);
   for(const e of [{...q.e1,[flag]:'true'},{...q.e1,arcade:false},{...q.e1,zone:'home'},{...q.e1,seed:q.e1.seed+1}]){
    const a=emit(before,e,variant,mirror),b=emit(after,e,variant,mirror);assert.deepEqual(b,a);
   }
  }
 }
 // Source-level real exported emitter parity on the same original A recipe
 // and genuine assigned producer; normal actual packed GL still separate.
 const b0=house(416),e=pair([b0]).get(b0).actual;assert.deepEqual(emit(actualFurnishSuite,e),emit(after,e));
});
