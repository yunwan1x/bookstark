import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readBeforeHouseStorage as readFileSync} from './generic-house-storage-legacy-inverse.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';
import {stockHanger} from '../src/buildings/home-furniture.js';
import {fashionRack} from '../src/buildings/facility-parts.js';
import {retailRecipe,goods as catalogueGoods} from '../src/commerce/tenants.js';
import {packageDisplay,bakeryLoaf} from '../src/commerce/shop-layout.js';
import {toyParts} from '../src/gameplay/toy-models.js';
import {mealTray} from '../src/commerce/meal-service.js';
import {suitePlan} from '../src/buildings/building-plan.js';
const dir=fileURLToPath(new URL('../',import.meta.url));
const files=['src/buildings/home-furniture.js','src/buildings/facility-parts.js','src/buildings/room-furniture.js'];
const [home,facility,room]=files.map(f=>readFileSync(dir+f,'utf8'));
const slice=(s,a,b)=>{assert.equal(s.split(a).length,2);return s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)))};
const h=slice(home,'export function stockHanger(','export function furnish201('),f=slice(facility,'export function fashionRack(','// A module owns its collision');
const r=slice(room,'// The catalogue has already excluded surveyed and protected bays.','// Furniture is placed in the coordinates of its room.');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a.slice(0,70));return s.replace(a,b)};
const oldH="     p.rod(0,2.53,z,0,2.45,z,.013,'#b4b7b1');p.rod(0,2.45,z,-.16,2.35,z,.013,'#c1c2b8');p.rod(.16,2.35,z,0,2.45,z,.013,'#c1c2b8');";
const oldF=[
 '     for(const h of [-1,1])C(u+h*1.14,.87,Z,.052,1.74,.052,silver);',
 '     R(u-1.18,1.68,Z,u+1.18,1.68,Z,.057,silver);',
 '     for(let i=-2;i<=2;i++){',
 '      const X=u+i*.415;B(X,1.076,Z,.34,.81,.51,paint(i+2));B(X,1.4,Z,.37,.24,.71,paint(i+2));',
 '     }'].join('\n');
const oldHome=once(once(home,h,''),'     stockHanger(p.rod,0,z,2.53,2.45,2.35,.16);',oldH);
const oldFacility=once(once(facility,f,''),'     fashionRack(k,u,Z,paint);',oldF);
const oldRoom=once(once(once(once(once(room,r,''),"import {facilityPart,facilityFinish,fashionRack} from './facility-parts.js';\nimport {stockHanger} from './home-furniture.js';","import {facilityPart,facilityFinish} from './facility-parts.js';"),"    const hanging=type==='shop'&&genericShirtRack(entry,info,i);\n",''),"     if(hanging&&j)continue; // Keep the original bottom shelf and its five packages.\n",''),"    if(hanging)shirtRack(k,ax,az,n=>{const l=n-2;return l%2?info.tenant.tone:covers[(i+l+variant+5)%5];});\n",'');
const controls=(held=false)=>new Function('heldPlot','fashionRack','stockHanger',r+'return {genericShirtRack,shirtRack};')(()=>held,fashionRack,stockHanger);
const {genericShirtRack,shirtRack}=controls();
test('whole source inverses and untouched commerce, room/collision and old tests',()=>{
 const base=process.env.MZ_APPAREL_BASE;
 if(base){
  const g=p=>execFileSync('git',['show',base+':tools/mingzhu-walk-v3/'+p],{cwd:dir,encoding:'utf8'});
  for(const [i,s]of [oldHome,oldFacility,oldRoom].entries())assert.equal(s,g(files[i]),files[i]);
  for(const p of ['src/buildings/city-rooms.js','src/buildings/building-plan.js','src/commerce/tenants.js','src/commerce/shop-counter.js','src/buildings/building-life.js','src/buildings/frontage-plan.js','src/landmarks/landmark-kit.js','src/landmarks/venues/venue-walk.js','tests/test_shop_dish_search.mjs','tests/test_food_pay_transaction.mjs'])assert.equal(readFileSync(dir+p,'utf8'),g(p),p);
 }
});
test('real stock home and facility old emitters preserve all F64 calls, colors and order',()=>{
 const a=[],b=[],p={rod:(...v)=>a.push(v)};
 const go=new Function('p','z',oldH);
 for(let i=0;i<4;i++){const z=-.45+i*.29;go(p,z);stockHanger((...v)=>b.push(v),0,z,2.53,2.45,2.35,.16)}
 assert.deepEqual(a,b);assert.equal(a.length,12);
 const run=(fn,u,z)=>{const out=[],k=Object.fromEntries(['box','cyl','rod'].map(v=>[v,(...a)=>out.push([v,...a])]));fn(k,u,z,n=>'color'+n);return out};
 const orig=new Function('k','u','Z','paint',"const {box:B,cyl:C,rod:R}=k,silver='#8c9ba1';\n"+oldF);
 for(const u of [-2.7,0,3.1])for(const z of [-5.31,.2,2.7]){
  const p=run(orig,u,z),q=run(fashionRack,u,z);assert.deepEqual(p,q);assert.equal(q.length,13);
 }
});
function entryFor(code,tenant=retailRecipe(code)){return {kind:1,size:0,levels:1,bay:true,generated:true,tenant,x:0,z:0,seed:code};}
test('real nine recipes, strict SKU-only same face/brand negative, held and protected controls',()=>{
 const yes=[90,91,92,94,95,96],no=[93,97,98];
 for(const code of [...yes,...no]){
  const e=entryFor(code),info={tenant:e.tenant},arr=e.tenant.items.map((_,i)=>genericShirtRack(e,info,i));
  assert.equal(arr.filter(Boolean).length,yes.includes(code)?1:0);
  assert.deepEqual(arr,e.tenant.items.map(x=>x.id==='fashion-2'));
 }
 for(const code of [90,95]){
  const e=entryFor(code),tenant=e.tenant,i=tenant.items.findIndex(x=>x.id==='fashion-2');assert(genericShirtRack(e,{tenant},i));
  const other={...tenant,items:tenant.items.map((x,j)=>j===i?{...x,id:'fashion-1'}:x)},mut={...e,tenant:other};
  assert.equal(other.front,tenant.front);assert.equal(other.brand,tenant.brand);assert(!genericShirtRack(mut,{tenant:other},i));
  for(const n of [{...e,bay:false},{...e,generated:false},{...e,facility:{}},{...e,spec:'named'},{...e,x:NaN},{...e,tenant:{...tenant,id:'surveyed'}},{...e,tenant:{...tenant,front:null}},{...e,tenant:{...tenant,category:'kids'}}])assert(!genericShirtRack(n,{tenant:n.tenant},i));
  assert(!controls(true).genericShirtRack(e,{tenant},i));assert(!genericShirtRack(e,{tenant:{...tenant}},i));
 }
});
test('actual stock Float32 rows, two mirror back-panel gaps and existing bottom clearance, true rods and capacity',()=>{
 const m={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),shape:new T.MeshStandardMaterial()};
 for(const side of [-1,1]){
  const x=side*3.32,z=-2.63,root=new T.Group(),k=landmarkKit(T,m,root,()=>0);
  const rods=[],record={...k,rod:(...a)=>{rods.push(a);k.rod(...a)}};
  shirtRack(record,x,z,i=>['#983f32','#31525a','#47746c','#865741','#455f78'][i]);k.finish();
  const boxes=root.children.find(o=>o.geometry===m.unit),cyls=root.children.find(o=>o.geometry===m.round);
  assert.equal(root.children.length,2);assert.equal(boxes.count,10);assert.equal(cyls.count,18);assert.equal(rods.length,16);
  for(const o of root.children){
   assert.equal(o.material,m.shape);assert(o.receiveShadow&&o.castShadow);
   const a=o.geometry.attributes.position,mx=new T.Matrix4(),v=new T.Vector3();
   for(let i=0;i<o.count;i++){
    o.getMatrixAt(i,mx);
    for(let j=0;j<a.count;j++){
     v.fromBufferAttribute(a,j).applyMatrix4(mx);
     assert(Math.abs(v.x-x)<=.339+1e-6&&Math.abs(v.z-z)<=.707+1e-6&&v.y>=-1e-6&&v.y<=1.74+1e-6);
    }
   }
   assert.equal(o.instanceMatrix.array.byteLength+o.instanceColor.array.byteLength,76*o.count);
  }
  // The old lower packages end at +/- .65; the newly fitted stock columns
  // remain outside that outline and inside the preserved steel side panels.
  const p=cyls.instanceMatrix.array;for(let i=0;i<2;i++){assert(Math.abs(p[i*16+14]-z)-Math.abs(p[i*16+10])*.5>.65);assert(Math.abs(p[i*16+14]-z)+Math.abs(p[i*16+10])*.5<.707)}
  for(let i=0;i<5;i++){
   const [a,b,c]=rods.slice(1+i*3,4+i*3);assert.equal(a[1],1.656);assert.equal(a[4],1.605);
   assert.equal(b[4],1.515);assert.equal(c[1],1.515);
   assert(1.656>1.68-.057/2&&1.515<1.52&&Math.abs(b[3]-x)<.3266&&Math.abs(c[0]-x)<.3266);
  }
  assert.equal(2*((10-18)*m.unit.index.count/3+18*m.round.index.count/3),1536);
  assert.equal(2*(10+18-18)*76,1520);
 }
});
test('same generic brand and face but SKU-only substitution keeps every old room emitter and interaction',()=>{
 // The historical inverse above must stay byte-exact for its BASE assertion.
 // For the runtime-only old emitter, retain the real later stock helpers that
 // the older apparel block boundary would otherwise remove.
 const furnitureMarker='// Furniture is placed in the coordinates of its room.';
 const laterHelpers=slice(room,'// These two existing box-stock families use the same middle-shelf labels.',furnitureMarker);
 const runtimeOld=once(oldRoom,furnitureMarker,laterHelpers+furnitureMarker);
 const compile=(s)=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','bakeryLoaf','retailRecipe','catalogueGoods','toyParts','printBoard','mealTray',s.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},()=>false,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,bakeryLoaf,retailRecipe,catalogueGoods,toyParts,printBoard,mealTray);
 const old=compile(runtimeOld),now=compile(room);
 function run(fn,e){
  const info={tenant:e.tenant,kind:1,variant:1,wood:'#856449',color:e.tenant.tone,staff:91,id:'scope',name:'匿名虚构成衣',address:'虚拟陈列房',mirror:1};
  const plan=suitePlan(e,info),rows=[],k={};
  for(const n of ['box','cyl','ball','rod','leaves','prop','face'])k[n]=(...a)=>{rows.push([n,...a]);};
  const ctx={k,v:{board:(_, ...a)=>rows.push(['board',...a])},entry:e,block:(...a)=>rows.push(['block',...a]),spot:(x,z,t,fn,r)=>rows.push(['spot',x,z,t,typeof fn,r]),person:(...a)=>rows.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:()=>{}};
  fn(ctx,plan,info);return rows;
 }
 for(const code of [90,95]){
  const t=retailRecipe(code),i=t.items.findIndex(v=>v.id==='fashion-2');const tenant={...t,items:t.items.map((v,j)=>j===i?{...v,id:'fashion-1'}:v)},e=entryFor(code,tenant);
  assert.deepEqual(run(now,e),run(old,e));
 }
 for(const code of [93,97,98]){const e=entryFor(code);assert.deepEqual(run(now,e),run(old,e));}
});
