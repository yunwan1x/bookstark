import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readBeforeBeverage as readFileSync} from './generic-beverage-legacy-inverse.mjs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {otherPackagesPredecessor} from './generic-food-soup-legacy-inverse.mjs';
import {retailRecipe,goods} from '../src/commerce/tenants.js';
import {suitePlan} from '../src/buildings/building-plan.js';
import {mealTray} from '../src/commerce/meal-service.js';
import {rodBetween,landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';
import {packageDisplay,bakeryLoaf} from '../src/commerce/shop-layout.js';
import {toyParts} from '../src/gameplay/toy-models.js';
import {fashionRack} from '../src/buildings/facility-parts.js';
import {stockHanger} from '../src/buildings/home-furniture.js';
const D=fileURLToPath(new URL('../',import.meta.url)),read=p=>readFileSync(D+p,'utf8'),SHA=s=>createHash('sha256').update(s).digest('hex');
const roomPath='src/buildings/room-furniture.js',factoryPath='src/buildings/building-life.js',room=read(roomPath),factory=read(factoryPath),oldRoom=otherPackagesPredecessor(roomPath,room);
const brands=[...Array.from({length:9},(_,i)=>54+i),...Array.from({length:9},(_,i)=>72+i)];
const familyCounts={craft:[7,6,7,7,11,12,5,6,11],tech:[50,42,54,48,45,46,48,51,47]};
const beforeHelper=room=>room.slice(room.indexOf('function genericOtherPriceboard('),room.indexOf('// Static paired price artwork',room.indexOf('function genericOtherPriceboard(')));
const qualifier=(held=()=>false)=>{
 const begin=room.indexOf('const otherBoxStockSKUs='),end=room.indexOf('// Reuse the existing package label proportions',begin);assert(begin>=0&&end>begin);
 return new Function('retailRecipe','heldPlot','catalogueGoods',beforeHelper(room)+room.slice(begin,end)+'return qualifiedOtherBoxSKUs;')(retailRecipe,held,goods);
};
function producer(held=()=>false,facilities=new Map()){
 const a=factory.indexOf('function shopAddress('),b=factory.indexOf('// The stock photo sheet',a);assert(a>=0&&b>a);
 return new Function('facilities','palette','precinct','heldPlot','retailRecipe','goods',factory.slice(a,b)+'return shopBay;')(facilities,['fictional'],()=>({id:0}),held,retailRecipe,goods);
}
const input=(brand,shop=retailRecipe(brand),row={0:brand,1:20,2:30,11:true,13:1},pos=[0,0,0,4])=>({row,pos,index:0,shop,seed:brand,anchor:[0,0]});
const infoFor=(entry,variant=0)=>({tenant:entry.tenant,kind:entry.kind,variant,wood:'#856449',color:entry.tenant.tone,staff:91+variant,id:'anonymous-scope',name:'匿名虚拟陈列房',address:'虚拟陈列',mirror:variant%2?-1:1});
const compile=(src,held=()=>false)=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf','printBoard','mealTray','catalogueGoods',src.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},held,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf,printBoard,mealTray,goods);
const before=compile(oldRoom),after=compile(room),originalProducer=producer();
const shapeNames=['box','ball','cyl','rod','leaves','prop','face'];
function trace(fn,e,variant=0,infoOverride=null){
 const info=infoFor(e,variant),plan=suitePlan(e,info),rows=[],callbacks=[],checkouts=[],k=Object.fromEntries(shapeNames.map(n=>[n,(...a)=>rows.push([n,...a])]));
 if(infoOverride)Object.assign(info,infoOverride);
 const random=Math.random;let rng=0;Math.random=()=>{rng++;return .5;};try{fn({entry:e,k,v:{board:(_, ...a)=>rows.push(['board',...a])},block:(...a)=>rows.push(['block',...a]),spot:(x,z,t,f,r)=>{rows.push(['spot',x,z,t,typeof f,r]);callbacks.push({t,f});},person:(...a)=>rows.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:t=>checkouts.push(t)},plan,info);}finally{Math.random=random;}
 for(const {t,f} of callbacks)if(t.endsWith(' · 选购'))f();
 return {rows,plan,checkouts,rng};
}
const colors=['#6a888c','#c08067','#647a9d','#a99978','#9c837e'];
// Same proven existing daily label geometry, independently reconstructed on
// the original middle-layer stock bodies. No product label generator used here.
function expectedLabels(plan,e){return plan.zones.filter(z=>z.type==='shop').flatMap(z=>e.tenant.items.flatMap((item,i)=>[1,2].flatMap(j=>[-2,-1,0,1,2].flatMap(l=>{
 const x=z.x+z.side*.36,y=.16+j*.54,w=z.z+(i-1)*1.65+l*.27,accent=colors[Number(item.id.at(-1))];
 return [['box',x-z.side*(.225+.002),y+(.61+.32*.42)-.59,w,.006,.32*.56,.22*.69,'#eee8d4'],['box',x-z.side*(.225+.006),y+(.585+.32*.76)-.59,w,.004,.013,.22*.59,accent]];
 }))));}
const primitiveRows=rows=>rows.filter(r=>['box','cyl','ball','rod'].includes(r[0]));
const isBody=r=>r[0]==='box'&&r[4]===.45&&r[5]===.32&&r[6]===.22;
test('one production source exact predecessor inverse; all old verification assertions preserved',()=>{
 assert.equal(SHA(oldRoom),'f2cc4b845a1d1f0850ed000a06ec5a8aad1d7eff59df4640c42dbbc5a316d9fa');
 assert.equal(SHA(factory),'c05d3310f1e2ffcd0f39001ae28e0c4aefb67f80850cc6a9a61b13dd71bae2e1');
 assert.throws(()=>otherPackagesPredecessor(roomPath,room+'\n'));assert.throws(()=>otherPackagesPredecessor(roomPath,oldRoom+'\n'));
 assert.throws(()=>otherPackagesPredecessor(roomPath,room.replace('qualifiedOtherBoxSKUs','invalidOtherBoxSKUs')));
 assert.equal(otherPackagesPredecessor(factoryPath,factory),factory);
 const helper=read('tests/generic-food-soup-legacy-inverse.mjs'),start=helper.indexOf('// A later box-label reuse batch'),end=helper.indexOf('export function soupPredecessor(path,text){\n',start);assert(start>=0&&end>start);
 const same=helper.slice(0,start)+helper.slice(end).replace(' text=otherPackagesPredecessor(path,text);\n','');assert.equal(SHA(same),'982e8a2abb9ec8248d3f26a84298e140f0e4e3672f983a083118d6bd48099a81');
 const soup=read('tests/test_generic_food_soup_display.mjs').replace("\nimport {readBeforeOtherPackages as readFileSync} from './generic-food-soup-legacy-inverse.mjs';\n","\nimport {readFileSync} from 'node:fs';\n");assert.equal(SHA(soup),'2b28a384e677f17d1132c981b0653822a26e753b1a8ff58931f35df519ca1b0e');
});
test('18 real canonical recipes, all shelf types, strict original marker/held/facility and actual SKU identity negatives',()=>{
 assert.equal(familyCounts.tech.reduce((a,b)=>a+b),431);assert.equal(familyCounts.craft.reduce((a,b)=>a+b),72);
 const fronts=new Set(),seen={tech:new Set(),craft:new Set()};
 for(const brand of brands){
  const t=retailRecipe(brand),x=input(brand),e=originalProducer(x),info=infoFor(e),plan=suitePlan(e,info),guard=qualifier();
  assert.equal(e.genericOtherPriceboardQualified,true);const codes=guard(e,info,plan);assert(codes&&codes.length===5&&t.items.every(p=>codes.includes(p.id)&&goods.get(p.id)===p));fronts.add(t.front%3);for(const p of t.items)seen[t.category].add(p.id);
  const {genericOtherPriceboardQualified,...missing}=e;
  for(const bad of [missing,{...e,genericOtherPriceboardQualified:'true'},{...e,parent:NaN},{...e,width:0},{...e,facility:{}},{...e,spec:'synthetic spec'},{...e,generated:false},{...e,storeDoor:false},{...e,kind:2},{...e,tenant:{...t}}])assert(!guard(bad,infoFor(bad),plan));
  assert(!qualifier(()=>true)(e,info,plan));assert(!guard(e,{...info,decor:{}},plan));assert(!guard(e,{...info,program:{}},plan));assert(!guard(e,{...info,plan:{}},plan));assert(!guard(e,info,{...plan,zones:plan.zones.filter(z=>z.type!=='shop')}));
  for(const bad of [{...x,row:{...x.row,8:'synthetic named'}},{...x,row:{...x.row,10:'synthetic spec'}},{...x,row:{...x.row,11:false}},{...x,shop:{...t}}])assert(!guard(originalProducer(bad),info,plan));
  assert(!guard(producer(()=>false,new Map([[brand,true]]))(x),info,plan));assert(!guard(producer(()=>true)(x),info,plan));
  assert.deepEqual(trace(after,e,0,{plan:{}}),trace(before,e,0,{plan:{}}));
 const original=t.items[0];try{for(const item of [{...original},{...original,id:t.category+'-99'}]){t.items[0]=item;assert(!guard(e,info,plan));assert.deepEqual(trace(after,e),trace(before,e));}}finally{t.items[0]=original;}assert(guard(e,info,plan));
 }assert.deepEqual([...fronts].sort(),[0,1,2]);assert.equal(seen.tech.size,5);assert.equal(seen.craft.size,5);
});
test('all 18 actual recipes × 4 variants: old entire stream prefix, 120 bodies, six priceboards, original F checkout and zero new RNG',()=>{
 for(const brand of brands)for(let variant=0;variant<4;variant++){
  const e=originalProducer(input(brand)),a=trace(before,e,variant),b=trace(after,e,variant),labels=expectedLabels(a.plan,e);
  assert.equal(labels.length,120);assert.equal(a.rows.filter(isBody).length,120);assert.equal(b.rows.filter(isBody).length,120);
  assert.equal(a.rows.filter(r=>r[0]==='board'&&r[2]===1.50&&r[4]===.74&&r[5]===.36).length,6);assert.deepEqual(b.rows,[...a.rows,...labels]);assert.deepEqual(a.plan,b.plan);assert.deepEqual(a.checkouts,b.checkouts);assert.equal(a.checkouts.length,6);assert(a.checkouts.every(t=>t===e.tenant));assert.equal(a.rng,0);assert.equal(b.rng,0);
  const {genericOtherPriceboardQualified,...missing}=e;for(const bad of [missing,{...e,genericOtherPriceboardQualified:'true'}])assert.deepEqual(trace(after,bad,variant),trace(before,bad,variant));
  assert.deepEqual(trace(compile(room,()=>true),e,variant),trace(compile(oldRoom,()=>true),e,variant));
 }
 // Existing daily labels and every earlier accepted category remain whole-old.
 for(const brand of [0,1,8,9,13,18,27,35,36,39,44,45,53,63,65,71,81,89,90,95,98,99,100,107])for(const variant of [0,1]){const e=originalProducer(input(brand));assert.deepEqual(trace(after,e,variant),trace(before,e,variant));}
});
const shapes={box:new T.BoxGeometry(1,1,1),ball:new T.SphereGeometry(.5,10,6),cyl:new T.CylinderGeometry(.5,.5,1,12)},M=new T.Matrix4(),O=new T.Object3D(),V=new T.Vector3();
function normalize(r){if(r[0]!=='rod')return r;let row;rodBetween((...v)=>{row=['cyl',...v]},...r.slice(1));return row;}
function matrix(r){const [type,x,y,z,w,h,d,color,yaw=0,pitch=0,roll=0]=normalize(r);O.position.set(x,y,z);O.rotation.set(pitch,yaw,roll,'YXZ');O.scale.set(w,h,d);O.updateMatrix();return new Float32Array(O.matrix.elements);}
function bounds(r){M.fromArray(matrix(r));const attr=shapes[normalize(r)[0]].attributes.position,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<attr.count;i++){V.fromBufferAttribute(attr,i).applyMatrix4(M);for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],V.getComponent(j));hi[j]=Math.max(hi[j],V.getComponent(j));}}return{lo,hi};}
const overlap=(a,b)=>a.lo.every((v,i)=>Math.min(a.hi[i],b.hi[i])-Math.max(v,b.lo[i])>1e-7);
test('real shipped Float32 geometry: label main touches only own original body, accent touches main only, no old rack or other labels; existing unit batch and old upload rows unchanged',()=>{
 for(const brand of brands)for(let variant=0;variant<4;variant++){
  const e=originalProducer(input(brand)),a=trace(before,e,variant),b=trace(after,e,variant),labels=b.rows.slice(a.rows.length),stock=a.rows.filter(r=>r[0]==='box'),bodies=stock.filter(isBody),bodyBounds=bodies.map(bounds),other=stock.filter(r=>!isBody(r)).map(bounds),lb=labels.map(bounds);
  for(let n=0;n<labels.length;n+=2){
   const main=lb[n],accent=lb[n+1],own=bodyBounds.map((r,i)=>overlap(r,main)?i:-1).filter(i=>i>=0);assert.equal(own.length,1);assert(overlap(main,accent));assert(!bodyBounds.some(r=>overlap(r,accent)));
   const body=bodyBounds[own[0]];for(const g of [main,accent]){for(const i of [1,2])assert(g.lo[i]>=body.lo[i]-1e-7&&g.hi[i]<=body.hi[i]+1e-7);assert(other.every(r=>!overlap(r,g)));}
   const face=Math.sign(labels[n][1]-bodies[own[0]][1])===1?'hi':'lo';assert(Math.abs(main[face][0]-body[face][0])>.0049);assert(Math.abs(accent[face][0]-main[face][0])>.0029);
   for(let j=0;j<lb.length;j++)if(j!==n&&j!==n+1){assert(!overlap(main,lb[j]));assert(!overlap(accent,lb[j]));}
  }
  const old=primitiveRows(a.rows),next=primitiveRows(b.rows);assert.equal(next.length-old.length,120);assert.equal(labels.length*76,9120);assert.equal(labels.length*shapes.box.index.count/3,1440);const shape=new T.MeshStandardMaterial(),materials={unit:shapes.box,round:shapes.cyl,ball:shapes.ball,shape};
  const mount=rows=>{const random=Math.random;let rng=0;Math.random=()=>((++rng*2654435761)>>>0)/4294967296;try{const root=new T.Group(),kit=landmarkKit(T,materials,root,()=>0);for(const r of rows)kit[r[0]](...r.slice(1));kit.finish();return {meshes:root.children,uuid:root.uuid,rng};}finally{Math.random=random;}};
  const A=mount(old),B=mount(next);assert.equal(A.meshes.length,B.meshes.length);assert.equal(A.uuid,B.uuid);assert.equal(A.rng,B.rng);
  let foundUnit=0;for(let i=0;i<A.meshes.length;i++){
   const x=A.meshes[i],y=B.meshes[i],unit=x.geometry===shapes.box;assert.equal(y.geometry,x.geometry);assert.equal(y.material,x.material);assert.equal(y.uuid,x.uuid);assert.equal(y.castShadow,x.castShadow);assert.equal(y.receiveShadow,x.receiveShadow);assert.equal(y.count,x.count+(unit?120:0));
   assert.deepEqual(y.instanceMatrix.array.slice(0,x.count*16),x.instanceMatrix.array);assert.deepEqual(y.instanceColor.array.slice(0,x.count*3),x.instanceColor.array);
   if(unit){foundUnit++;for(const [j,r] of labels.entries()){const c=new T.Color(r[7]);assert.deepEqual(y.instanceMatrix.array.slice((x.count+j)*16,(x.count+j+1)*16),matrix(r));assert.deepEqual(y.instanceColor.array.slice((x.count+j)*3,(x.count+j+1)*3),new Float32Array([c.r,c.g,c.b]));}}
   x.dispose();y.dispose();
  }assert.equal(foundUnit,1);shape.dispose();
 }for(const g of Object.values(shapes))g.dispose();
});
