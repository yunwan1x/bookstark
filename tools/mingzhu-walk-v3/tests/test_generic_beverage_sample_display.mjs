import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readBeforeBeveragePriceboard as readFileSync} from './generic-beverage-legacy-inverse.mjs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {beveragePredecessor} from './generic-beverage-legacy-inverse.mjs';
import {retailRecipe,goods} from '../src/commerce/tenants.js';
import {suitePlan} from '../src/buildings/building-plan.js';
import {mealTray} from '../src/commerce/meal-service.js';
import {rodBetween,landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';
import {packageDisplay,bakeryLoaf} from '../src/commerce/shop-layout.js';
import {toyParts} from '../src/gameplay/toy-models.js';
import {fashionRack} from '../src/buildings/facility-parts.js';
import {stockHanger} from '../src/buildings/home-furniture.js';
const D=fileURLToPath(new URL('../',import.meta.url)),read=p=>readFileSync(D+p,'utf8'),SHA=s=>createHash('sha256').update(s).digest('hex');
const roomPath='src/buildings/room-furniture.js',factoryPath='src/buildings/building-life.js',room=read(roomPath),factory=read(factoryPath),oldRoom=beveragePredecessor(roomPath,room),oldFactory=beveragePredecessor(factoryPath,factory);
const positives=new Set([19,20,21,22,23,24,25,26,27,28,34]),brands=Array.from({length:18},(_,i)=>18+i);
const catalogCounts={tea:[0,179,183,196,201,170,197,213,158],coffee:[39,63,0,0,0,0,0,55,0]};
const target=brand=>brand<27?'tea-0':'coffee-1',kind=brand=>brand<27?'drink':'coffee';
function factoryOf(src,facilities=new Map(),held=()=>false){
 const a=src.indexOf('function shopAddress('),b=src.indexOf('// The stock photo sheet',a);assert(a>=0&&b>a);
 return new Function('facilities','palette','precinct','heldPlot','retailRecipe','goods',src.slice(a,b)+'return shopBay;')(facilities,['fictional'],()=>({id:0}),held,retailRecipe,goods);
}
const input=(brand,shop=retailRecipe(brand),row={0:brand,1:20,2:30,11:true,13:1},pos=[0,0,0,4])=>({row,pos,index:0,shop,seed:brand,anchor:[0,0]});
const beforeBay=factoryOf(oldFactory),afterBay=factoryOf(factory);
function qualifier(held=()=>false){
 const a=room.indexOf('function genericBeverageSample('),b=room.indexOf('function beverageSampleTray(',a);assert(a>=0&&b>a);
 return new Function('retailRecipe','heldPlot','catalogueGoods',room.slice(a,b)+'return genericBeverageSample;')(retailRecipe,held,goods);
}
const compile=(src,held=()=>false)=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf','printBoard','mealTray','catalogueGoods',src.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},held,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf,printBoard,mealTray,goods);
const before=compile(oldRoom),after=compile(room);
const capture=()=>{const rows=[];return {rows,k:Object.fromEntries(['box','ball','cyl','rod','leaves','prop','face'].map(n=>[n,(...a)=>rows.push([n,...a])]))}};
const infoFor=(e,variant=0)=>({tenant:e.tenant,kind:e.kind,variant,wood:'#856449',color:e.tenant.tone,staff:91+variant,id:'anonymous-scope',name:'匿名虚拟陈列房',address:'虚拟陈列',mirror:variant%2?-1:1});
function emit(fn,e,variant=0,modify=()=>{}){
 const info=infoFor(e,variant),plan=suitePlan(e,info),{rows,k}=capture(),checks=[],callbacks=[];
 modify(plan,info);
 const ctx={entry:e,k,v:{board:(_, ...a)=>rows.push(['board',...a])},block:(...a)=>rows.push(['block',...a]),spot:(x,z,t,f,r)=>{rows.push(['spot',x,z,t,typeof f,r]);callbacks.push({t,f});},person:(...a)=>rows.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:t=>{checks.push(t);}};
 const random=Math.random;let rng=0;Math.random=()=>{rng++;return .5;};
 try{fn(ctx,plan,info);}finally{Math.random=random;}
 for(const {t,f} of callbacks)if(t.endsWith(' · 选购'))f();
 return {rows,plan,info,checks,rng};
}
test('exact beverage predecessor and strict historical adapter inverse; stock donor and old tests not rewritten',()=>{
 const checks=[
  [factoryPath,'c05d3310f1e2ffcd0f39001ae28e0c4aefb67f80850cc6a9a61b13dd71bae2e1'],
  [roomPath,'a9e3707929a499cf4032d8fa2bcd17620011276740d58b7ecbe34ab51a670c5d'],
  ['tests/generic-food-soup-legacy-inverse.mjs','68ffb9bd2be61257220214b94535f04314861bcc74c968ab26320c1c0f24e7d5'],
  ['tests/test_generic_other_package_labels.mjs','c2f9269ed42b36f0c53f30b3ff82ece5f3be7e20065d20a64fe0de1faa618cb8']
 ];
 for(const [p,expected] of checks){const current=read(p),old=beveragePredecessor(p,current);assert.equal(SHA(old),expected);assert.equal(beveragePredecessor(p,old),old);assert.throws(()=>beveragePredecessor(p,current+'\n'));assert.throws(()=>beveragePredecessor(p,old+'\n'));}
 const donor=read('src/commerce/meal-service.js');assert.equal(SHA(donor),'c23455f98d1627654fd7fac52252cbfcc3e9caca466dbc3c647b85b164c43bca');assert.equal(beveragePredecessor('src/commerce/meal-service.js',donor),donor);
 // The source inverse covers the entire old accepted Soup and both old box-label paths.
 assert.equal(SHA(read('src/commerce/tenants.js')),'cf127c342094e1f896c2c9f2c4230b50b6ccbede771af063bc9dd35a15cdb43a');
});
test('eighteen canonical recipes, both kinds, exact production marker and strict repeated consumer qualification',()=>{
 assert.equal(catalogCounts.tea.reduce((a,b)=>a+b),1497);assert.equal(catalogCounts.coffee.reduce((a,b)=>a+b),157);
 const frontSet=new Set(),indices=new Set(),guard=qualifier();
 for(const brand of brands){
  const t=retailRecipe(brand),x=input(brand),a=beforeBay(x),e=afterBay(x),info=infoFor(e),plan=suitePlan(e,info),positive=positives.has(brand),which=kind(brand);
  assert.equal(t.items.length,3);assert(t.items.every(v=>goods.get(v.id)===v));assert.equal(t.items.some(v=>v.id===target(brand)),positive);
  assert.equal(Object.hasOwn(e,'genericBeverageSampleQualified'),positive);
  const {genericBeverageSampleQualified,...original}=e;assert.deepEqual(original,a);
  assert.equal(guard(e,info,plan),positive?which:null);
  if(positive){assert.equal(genericBeverageSampleQualified,true);frontSet.add(t.front%3);indices.add(t.items.findIndex(v=>v.id===target(brand)));}
  for(const bad of [
   {...x,row:{...x.row,8:'fictional named'}},{...x,row:{...x.row,10:'fictional spec'}},{...x,row:{...x.row,11:false}},{...x,row:{...x.row,1:NaN}},
   {...x,row:{...x.row,0:undefined}},{...x,pos:[0,0,0,0]},{...x,pos:[0,0,0,NaN]},{...x,shop:{...t}}
  ])assert.deepEqual(afterBay(bad),beforeBay(bad));
  assert.deepEqual(factoryOf(factory,new Map([[brand,true]]))(x),beforeBay(x));
  for(const held of [(...a)=>a.length===4,(x,z)=>x===20&&z===30,()=>true])assert.deepEqual(factoryOf(factory,new Map(),held)(x),beforeBay(x));
  const arcade=afterBay(input(brand,t,{0:brand,arcade:true,13:1}));assert.equal(Object.hasOwn(arcade,'genericBeverageSampleQualified'),positive);
  if(!positive)continue;
  const {genericBeverageSampleQualified:flag,...missing}=e;
  for(const bad of [missing,{...e,genericBeverageSampleQualified:'true'},{...e,parent:NaN},{...e,width:0},{...e,x:NaN},{...e,facility:{}},{...e,spec:'synthetic spec'},{...e,generated:false},{...e,storeDoor:false},{...e,bay:false},{...e,kind:2},{...e,tenant:{...t}}])assert.equal(guard(bad,infoFor(bad),plan),null);
  for(const bad of [{...info,tenant:{...t}},{...info,decor:{}},{...info,program:{}},{...info,plan:{}}])assert.equal(guard(e,bad,plan),null);
  assert.equal(guard(e,info,{...plan,zones:plan.zones.filter(z=>z.type!=='shop')}),null);
  assert.equal(qualifier(()=>true)(e,info,plan),null);
  // Same-ID or wrong-SKU copies and duplicate canonical rows cannot gain a flag,
  // even when a previously qualified entry still carries its old positive marker.
  const at=t.items.findIndex(v=>v.id===target(brand)),item=t.items[at],other=t.items[(at+1)%3],name=item.name;
  try{
   for(const replacement of [{...item},{...item,id:t.category+'-99'},other]){
    t.items[at]=replacement;assert.deepEqual(afterBay(x),beforeBay(x));assert.equal(guard(e,info,plan),null);assert.deepEqual(emit(after,e),emit(before,e));
   }
   t.items[at]=item;item.name='fictional changed product';assert.deepEqual(afterBay(x),beforeBay(x));assert.equal(guard(e,info,plan),null);
  }finally{t.items[at]=item;item.name=name;}
  assert.equal(guard(e,info,plan),which);assert.equal(afterBay(x).genericBeverageSampleQualified,true);
 }
 assert.deepEqual([...frontSet].sort(),[0,1,2]);assert.deepEqual([...indices].sort(),[0,1,2]);
 for(const brand of [0,9,36,45,54,63,72,81,90,99])assert.deepEqual(afterBay(input(brand)),beforeBay(input(brand)));
});
const covers=['#6a888c','#c08067','#647a9d','#a99978','#9c837e'];
function shelfCases(plan,info){
 const all=[];for(const {x,z,side:s} of plan.zones.filter(z=>z.type==='shop'))for(let i=0;i<3;i++){
  all.push({ax:x+s*.36,az:z+(i-1)*1.65,i,sku:info.tenant.items[i].id,tone:info.tenant.tone,variant:info.variant});
 }return all;
}
function stock(s,j,l){
 const y=.16+j*.54,w=s.az+l*.27,c=(l+j)%2?s.tone:covers[(s.i+j+l+s.variant+5)%5];
 return [['cyl',s.ax,y+.14,w,.18,.28,.18,c],['cyl',s.ax,y+.29,w,.21,.03,.21,'#fef5dd']];
}
function donor(s,kind){
 const {rows,k}=capture(),scale=.80,y=.10+2*.54+.059/2-.0009;
 const part=emit=>(a,b,c,w,h,d,color,...rest)=>emit(s.ax+a*scale,y+b*scale,s.az+c*scale,w*scale,h*scale,d*scale,color,...rest);
 mealTray({box:part(k.box),cyl:part(k.cyl),rod:(a,b,c,A,B,C,w,color)=>k.rod(s.ax+a*scale,y+b*scale,s.az+c*scale,s.ax+A*scale,y+B*scale,s.az+C*scale,w*scale,color)},kind);
 return rows;
}
function stockIndices(a,brand){
 const out=[];for(const s of shelfCases(a.plan,a.info))for(let j=0;j<4;j++)for(let l=-2;l<=2;l++)for(const r of stock(s,j,l)){
  const matches=a.rows.map((v,i)=>JSON.stringify(v)===JSON.stringify(r)?i:-1).filter(i=>i>=0);assert.equal(matches.length,1);
  out.push({index:matches[0],target:s.sku===target(brand)&&j===2&&l===0});
 }
 assert.equal(out.length,240);assert.equal(new Set(out.map(q=>q.index)).size,240);return out;
}
test('18 recipes × four variants: 120 cups, only two chosen bodies/lids replaced, old rows/order/F/boards and RNG exact',()=>{
 for(const brand of brands)for(let variant=0;variant<4;variant++){
  const e=afterBay(input(brand)),a=emit(before,e,variant),b=emit(after,e,variant),stock=stockIndices(a,brand);
  assert.deepEqual(b.plan,a.plan);assert.deepEqual(b.info,a.info);assert.deepEqual(b.checks,a.checks);assert.equal(b.checks.length,6);assert(b.checks.every(x=>x===e.tenant));assert.equal(a.rng,0);assert.equal(b.rng,0);
  assert.equal(a.rows.filter(r=>r[0]==='board'&&r[2]===1.50&&r[4]===.74&&r[5]===.36).length,6);
  assert.equal(a.rows.filter(r=>r[0]==='board').length,11);
  if(positives.has(brand)){
   const selected=shelfCases(a.plan,a.info).filter(s=>s.sku===target(brand)),removed=stock.filter(q=>q.target),indices=new Set(removed.map(q=>q.index)),added=selected.flatMap(s=>donor(s,kind(brand)));
   assert.equal(selected.length,2);assert.equal(removed.length,4);assert.equal(stock.filter(q=>!q.target).length,236);assert.equal(added.length,12);
   assert.deepEqual(b.rows,[...a.rows.filter((_,i)=>!indices.has(i)),...added]);
   for(const bad of [beforeBay(input(brand)),{...e,genericBeverageSampleQualified:'true'},{...e,generated:false},{...e,storeDoor:false},{...e,facility:{}},{...e,spec:'synthetic spec'}])assert.deepEqual(emit(after,bad,variant),emit(before,bad,variant));
   assert.deepEqual(emit(compile(room,()=>true),e,variant),emit(compile(oldRoom,()=>true),e,variant));
   for(const modify of [(p,i)=>{i.plan={};},(p,i)=>{i.program={};},(p,i)=>{i.decor={};},p=>p.zones.splice(p.zones.findIndex(z=>z.type==='shop'),1)])assert.deepEqual(emit(after,e,variant,modify),emit(before,e,variant,modify));
  }else{assert.equal(stock.filter(q=>q.target).length,0);assert.deepEqual(b,a);}
 }
 for(const brand of [0,1,8,9,13,17,36,39,44,45,53,54,62,63,65,71,72,80,81,88,89,90,95,98,99,107])for(const variant of [0,1]){
  const e=afterBay(input(brand));assert.deepEqual(emit(after,e,variant),emit(before,e,variant));
 }
});
// Tracked source uses the shipped vendor engine (r185); the separate packed
// r187 donor and real B renderer are independent acceptance gates.
const shapes={box:new T.BoxGeometry(1,1,1),ball:new T.SphereGeometry(.5,10,6),cyl:new T.CylinderGeometry(.5,.5,1,12)};
const O=new T.Object3D(),M=new T.Matrix4(),V=new T.Vector3();
function normalized(r){if(r[0]!=='rod')return r;let q;rodBetween((...v)=>{q=['cyl',...v]},...r.slice(1));return q;}
function matrix(r){
 const [n,x,y,z,w,h,d,c,yaw=0,pitch=0,roll=0]=normalized(r);
 O.position.set(x,y,z);O.rotation.set(pitch,yaw,roll,'YXZ');O.scale.set(w,h,d);O.updateMatrix();return new Float32Array(O.matrix.elements);
}
function bounds(r){
 const type=normalized(r)[0],a=shapes[type].attributes.position,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];M.fromArray(matrix(r));
 for(let i=0;i<a.count;i++){V.fromBufferAttribute(a,i).applyMatrix4(M);for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],V.getComponent(j));hi[j]=Math.max(hi[j],V.getComponent(j));}}
 return{lo,hi};
}
const span=rows=>{const a=rows.map(bounds);return{lo:[0,1,2].map(i=>Math.min(...a.map(q=>q.lo[i]))),hi:[0,1,2].map(i=>Math.max(...a.map(q=>q.hi[i])))};};
const gap=(a,b)=>Math.max(...a.lo.map((v,i)=>Math.max(v-b.hi[i],b.lo[i]-a.hi[i])));
const primitive=rows=>rows.filter(r=>['box','cyl','ball','rod'].includes(r[0]));
test('actual shipped Float32 stock and all surviving rows; same batch/material/RNG, shelf contact and exact donor resource budget',()=>{
 for(const brand of positives)for(const variant of [0,1]){
  const e=afterBay(input(brand)),a=emit(before,e,variant),b=emit(after,e,variant),remove=new Set(stockIndices(a,brand).filter(q=>q.target).map(q=>q.index));
  for(const s of shelfCases(a.plan,a.info).filter(s=>s.sku===target(brand))){
   const added=donor(s,kind(brand)),d=span(added),floor=.10+2*.54+.059/2;
   assert.equal(added.length,6);
   assert.deepEqual(added.map(r=>r[0]),['box','box','cyl','cyl',kind(brand)==='drink'?'rod':'cyl','box']);
   assert(d.lo[1]<floor&&floor-d.lo[1]<.00012&&floor-d.lo[1]>.00008);assert(d.hi[1]<.10+3*.54-.059/2);
   assert(d.lo[0]>s.ax-.39&&d.hi[0]<s.ax+.39&&d.lo[2]>s.az-.707&&d.hi[2]<s.az+.707);
   for(const l of [-2,-1,1,2])for(const r of stock(s,2,l))assert(gap(d,bounds(r))>=.0209);
   const structure=a.rows.filter(r=>r[0]==='box'&&Number.isFinite(r[1]));
   for(const r of structure){
    const support=r[1]===s.ax&&r[2]===.10+2*.54&&r[3]===s.az&&r[4]===.78&&r[5]===.059&&r[6]===1.49;
    for(const [i,q] of added.entries()){
     const g=gap(bounds(q),bounds(r));
     if(support&&i===0)assert(g<0&&g>-.00012);
     else assert(g>=0,'donor overlaps non-support box');
    }
   }
  }
  const old=primitive(a.rows),next=primitive(b.rows),survivors=primitive(a.rows.filter((_,i)=>!remove.has(i)));
  assert.equal(next.length-old.length,8);const count=(r,n)=>r.filter(q=>normalized(q)[0]===n).length;
  assert.deepEqual(['box','cyl','ball'].map(n=>count(next,n)-count(old,n)),[6,2,0]);
  const tris=r=>r.reduce((v,q)=>v+shapes[normalized(q)[0]].index.count/3,0);assert.equal(tris(next)-tris(old),168);assert.equal((next.length-old.length)*76,608);
  const shape=new T.MeshStandardMaterial(),materials={unit:shapes.box,round:shapes.cyl,ball:shapes.ball,shape};
  const mount=rows=>{const random=Math.random;let rng=0;Math.random=()=>((++rng*2654435761)>>>0)/4294967296;
   try{const root=new T.Group(),kit=landmarkKit(T,materials,root,()=>0);for(const r of rows)kit[r[0]](...r.slice(1));kit.finish();return {meshes:root.children,uuid:root.uuid,rng};}finally{Math.random=random;}};
  const A=mount(old),B=mount(next);assert.equal(A.meshes.length,B.meshes.length);assert.equal(A.uuid,B.uuid);assert.equal(A.rng,B.rng);
  for(let i=0;i<A.meshes.length;i++){
   const x=A.meshes[i],y=B.meshes[i],name=Object.keys(shapes).find(k=>shapes[k]===x.geometry),prior=old.filter(r=>normalized(r)[0]===name),expected=survivors.filter(r=>normalized(r)[0]===name),extra=next.slice(survivors.length).filter(r=>normalized(r)[0]===name);
   assert.equal(y.geometry,x.geometry);assert.equal(y.material,x.material);assert.equal(y.uuid,x.uuid);assert.equal(y.castShadow,x.castShadow);assert.equal(y.receiveShadow,x.receiveShadow);
   assert.equal(x.count,prior.length);assert.equal(y.count,expected.length+extra.length);
   const check=(mesh,j,r)=>{const c=new T.Color(normalized(r)[7]);assert.deepEqual(mesh.instanceMatrix.array.slice(j*16,j*16+16),matrix(r));assert.deepEqual(mesh.instanceColor.array.slice(j*3,j*3+3),new Float32Array([c.r,c.g,c.b]));};
   for(const [j,r] of prior.entries())check(x,j,r);
   for(const [j,r] of [...expected,...extra].entries())check(y,j,r);
   let prev=-1;for(const [j,r] of expected.entries()){
    const at=prior.findIndex((item,k)=>k>prev&&item===r);assert(at>prev);prev=at;
    assert.deepEqual(y.instanceMatrix.array.slice(j*16,j*16+16),x.instanceMatrix.array.slice(at*16,at*16+16));assert.deepEqual(y.instanceColor.array.slice(j*3,j*3+3),x.instanceColor.array.slice(at*3,at*3+3));
   }
   x.dispose();y.dispose();
  }shape.dispose();
 }
 for(const g of Object.values(shapes))g.dispose();
});
