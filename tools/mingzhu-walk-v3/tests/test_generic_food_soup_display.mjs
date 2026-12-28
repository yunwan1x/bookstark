import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readBeforeOtherPackages as readFileSync} from './generic-food-soup-legacy-inverse.mjs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {soupPredecessor} from './generic-food-soup-legacy-inverse.mjs';
import {retailRecipe,goods} from '../src/commerce/tenants.js';
import {suitePlan} from '../src/buildings/building-plan.js';
import {mealTray} from '../src/commerce/meal-service.js';
import {rodBetween,landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';
import {packageDisplay,bakeryLoaf} from '../src/commerce/shop-layout.js';
import {toyParts} from '../src/gameplay/toy-models.js';
import {fashionRack} from '../src/buildings/facility-parts.js';
import {stockHanger} from '../src/buildings/home-furniture.js';
const D=fileURLToPath(new URL('../',import.meta.url));
const roomPath='src/buildings/room-furniture.js',factoryPath='src/buildings/building-life.js';
const read=p=>readFileSync(D+p,'utf8');
const room=read(roomPath),factory=read(factoryPath),oldRoom=soupPredecessor(roomPath,room),oldFactory=soupPredecessor(factoryPath,factory);
const SHA=s=>createHash('sha256').update(s).digest('hex');
const positive=new Set([81,82,83,84,85,86,88]);
const cases=[[81,5,0,37],[82,4,2,51],[83,5,2,39],[84,5,0,44],[85,1,1,27],[86,4,0,40],[87,0,-1,34],[88,1,2,32],[89,1,-1,35]];
function factoryOf(s,facilities=new Map(),held=()=>false){
 const a=s.indexOf('function shopAddress('),b=s.indexOf('// The stock photo sheet',a);assert(a>=0&&b>a);
 return new Function('facilities','palette','precinct','heldPlot','retailRecipe','goods',s.slice(a,b)+'return shopBay;')(facilities,['fictional'],()=>({id:0}),held,retailRecipe,goods);
}
const input=(brand,shop=retailRecipe(brand),row={0:brand,1:20,2:30,11:true,13:1},pos=[0,0,0,4])=>({row,pos,index:0,shop,seed:brand,anchor:[0,0]});
const beforeBay=factoryOf(oldFactory),afterBay=factoryOf(factory);
const compile=(src,held=()=>false)=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf','printBoard','mealTray','catalogueGoods',src.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},held,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf,printBoard,mealTray,goods);
const before=compile(oldRoom),after=compile(room);
const shapeNames=['box','ball','cyl','rod','leaves','prop','face'];
const capture=()=>{const rows=[];return {rows,k:Object.fromEntries(shapeNames.map(n=>[n,(...a)=>rows.push([n,...a])]))}};
function emit(fn,e,seed=0,modify=(p,i)=>{}){
 const info={tenant:e.tenant,kind:e.kind,variant:seed%3,wood:'#856449',color:e.tenant.tone,staff:seed===0?91:101,id:'anonymous-scope',name:'匿名食品陈列',address:'虚拟陈列房',mirror:seed===0?-1:1};
 const plan=suitePlan(e,info),{rows,k}=capture(),checks=[],callbacks=[];
 modify(plan,info);
 const ctx={entry:e,k,v:{board:(_, ...a)=>rows.push(['board',...a])},block:(...a)=>rows.push(['block',...a]),spot:(x,z,t,fn,r)=>{rows.push(['spot',x,z,t,typeof fn,r]);callbacks.push({t,fn})},person:(...a)=>rows.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:t=>{checks.push(t);}};
 const random=Math.random;let randomCalls=0;Math.random=()=>{randomCalls++;return .5;};try{fn(ctx,plan,info);}finally{Math.random=random;}
 for(const {t,fn} of callbacks)if(t.endsWith(' · 选购'))fn();
 return {rows,plan,info,checks,randomCalls};
}
const equalRow=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function targetCases(plan,info){
 const all=[];for(const {x,z,side:s} of plan.zones.filter(a=>a.type==='shop'))for(let i=0;i<3;i++){
  const ax=x+s*.36,az=z+(i-1)*1.65,sku=info.tenant.items[i].id;
  all.push({ax,az,s,sku,face:info.tenant.front%3});
 }return all;
}
const stock=(s,j,l)=>['ball',s.ax,.16+j*.54+.11,s.az+l*.27,.24,.15,.24,'#d69b57'];
function donor(s){
 const {rows,k}=capture(),scale=.70,y=.10+2*.54+.059/2+.0007;
 const part=emit=>(a,b,c,w,h,d,color,...rest)=>emit(s.ax+a*scale,y+b*scale,s.az+c*scale,w*scale,h*scale,d*scale,color,...rest);
 mealTray({box:part(k.box),cyl:part(k.cyl),ball:part(k.ball),rod:(a,b,c,A,B,C,width,color)=>k.rod(s.ax+a*scale,y+b*scale,s.az+c*scale,s.ax+A*scale,y+B*scale,s.az+C*scale,width*scale,color)},'soup');
 return rows;
}
function oldIndices(a){
 const ids=[];for(const s of targetCases(a.plan,a.info))for(let j=0;j<4;j++)for(let l=-2;l<=2;l++){
  const r=stock(s,j,l),matches=a.rows.map((v,i)=>equalRow(r,v)?i:-1).filter(i=>i>=0);assert.equal(matches.length,1);
  ids.push({index:matches[0],target:s.sku==='food-2'&&j===2&&l===0});
 }assert.equal(ids.length,120);assert.equal(new Set(ids.map(q=>q.index)).size,120);return ids;
}
test('exact whole predecessor inverse and strictly scoped historical read adapter',()=>{
 assert.equal(SHA(oldRoom),'ce5ff9e83a208c157d48ca2f3360c6a68ed40c7bdbd405dd94b6de1da80f41d2');
 assert.equal(SHA(oldFactory),'26fd526170daf97bf96733215851a6cf29294e6e9c74db97a35297002da09a72');
 for(const [p,s] of [[roomPath,room],[factoryPath,factory]]){assert.throws(()=>soupPredecessor(p,s+'\n'));assert.throws(()=>soupPredecessor(p,s.replace('food-2','food-3')));}
 const legacy=['toy_display','bakery_display','sport_display','daily_priceboard','other_priceboard','daily_package_labels'];
 for(const x of legacy){const p='tests/test_generic_'+x+'.mjs',s=read(p);assert(soupPredecessor(p,s).includes("from 'node:fs';"));assert.throws(()=>soupPredecessor(p,s+'\n'));}
 const untouched=read('src/commerce/meal-service.js');assert.equal(soupPredecessor('src/commerce/meal-service.js',untouched),untouched);
 assert.equal(SHA(untouched),'c23455f98d1627654fd7fac52252cbfcc3e9caca466dbc3c647b85b164c43bca');
});
test('seven canonical soup recipes, two no-soup controls, named/facility/held/invalid/copy rejection',()=>{
 assert.equal(cases.filter(v=>v[2]>=0).reduce((a,v)=>a+v[3],0),270);assert.equal(cases.filter(v=>v[2]<0).reduce((a,v)=>a+v[3],0),69);
 for(const [brand,front,idx] of cases){
  const t=retailRecipe(brand),x=input(brand),b=afterBay(x),a=beforeBay(x);assert.equal(t.front,front);assert.equal(t.items.findIndex(p=>p.id==='food-2'),idx);
  assert.equal(Object.hasOwn(b,'genericFoodSoupQualified'),idx>=0);const {genericFoodSoupQualified,...same}=b;assert.deepEqual(same,a);
  for(const y of [{...x,row:{...x.row,8:'synthetic named'}},{...x,row:{...x.row,10:'synthetic spec'}},{...x,row:{...x.row,11:false}},{...x,row:{...x.row,1:NaN}},{...x,row:{...x.row,0:undefined}},{...x,pos:[0,0,0,0]},{...x,pos:[0,0,0,NaN]},{...x,shop:{...t}}])assert.deepEqual(afterBay(y),beforeBay(y));
  assert.deepEqual(factoryOf(factory,new Map([[brand,true]]))(x),beforeBay(x));
  for(const held of [(...a)=>a.length===4,(x,z)=>x===20&&z===30,()=>true])assert.deepEqual(factoryOf(factory,new Map(),held)(x),beforeBay(x));
  const arcade=afterBay(input(brand,t,{0:brand,arcade:true,13:1}));assert.equal(Object.hasOwn(arcade,'genericFoodSoupQualified'),idx>=0);
 }
 for(const brand of [0,9,63,72,90,99])assert.deepEqual(afterBay(input(brand)),beforeBay(input(brand)));
 const start=room.indexOf('function genericFoodSoup('),end=room.indexOf('function foodSoupTray(',start);assert(start>=0&&end>start);
 const guard=new Function('retailRecipe','heldPlot','catalogueGoods',room.slice(start,end)+'return genericFoodSoup;')(retailRecipe,()=>false,goods),entry=afterBay(input(81)),info={tenant:entry.tenant},plan={zones:[{type:'shop'},{type:'shop'}]};
 assert(guard(entry,info,plan));for(const bad of [{...info,program:{}},{...info,decor:{}},{tenant:{...entry.tenant}}])assert(!guard(entry,bad,plan));
 const t={...entry.tenant};assert(!guard({...entry,tenant:t},{tenant:t},plan));assert(!guard({...entry,kind:2},info,plan));
 // The existing canonical recipe cache is mutable: a same-ID replacement
 // is not the actual catalogue SKU even if name/price/tenant remain equal.
 for(const brand of positive){
  const canonical=retailRecipe(brand),x=input(brand),qualified=afterBay(x),index=canonical.items.findIndex(p=>p.id==='food-2'),original=canonical.items[index];
  assert.equal(goods.get(original.id),original);
  try{
   for(const replacement of [{...original},{...original,id:'food-99'}]){
    canonical.items[index]=replacement;
    assert.deepEqual(afterBay(x),beforeBay(x));assert(!guard(qualified,{tenant:canonical},plan));
    assert.deepEqual(emit(after,qualified),emit(before,qualified));
   }
  }finally{canonical.items[index]=original;}
  assert.equal(goods.get(canonical.items[index].id),canonical.items[index]);assert(afterBay(x).genericFoodSoupQualified===true);
 }
});
test('seven recipes × two mirrors/variants: exactly 2 of 120 old stock rows removed, 22 donor rows appended, all old dispatch/blocks/order/RNG exact',()=>{
 for(const [brand] of cases)for(const seed of [0,1]){
  const e=afterBay(input(brand)),a=emit(before,e,seed),b=emit(after,e,seed);
  assert.deepEqual(a.plan,b.plan);assert.deepEqual(a.info,b.info);assert.equal(a.randomCalls,b.randomCalls);assert.equal(a.randomCalls,0);
  assert.deepEqual(a.checks,b.checks);assert.equal(b.checks.length,6);assert(b.checks.every(v=>v===e.tenant));
  const old=oldIndices(a),remove=old.filter(v=>v.target),targets=targetCases(a.plan,a.info).filter(row=>row.sku==='food-2');
  if(positive.has(brand)){
   assert.equal(targets.length,2);assert.equal(remove.length,2);const indices=new Set(remove.map(q=>q.index));
   const added=targets.flatMap(donor);assert.equal(added.length,22);assert.deepEqual(b.rows,[...a.rows.filter((_,i)=>!indices.has(i)),...added]);
   assert.equal(old.filter(q=>!q.target).length,118);
   // Fail closed for absent/string flag, non-ordinary owner, copied tenant,
   // explicitly held plot and invalid zone count; exact original output.
   for(const bad of [beforeBay(input(brand)),{...e,genericFoodSoupQualified:'true'},{...e,parent:NaN},{...e,width:0},{...e,generated:false},{...e,storeDoor:false},{...e,facility:{}},{...e,spec:'synthetic spec'}])assert.deepEqual(emit(after,bad,seed),emit(before,bad,seed));
   assert.deepEqual(emit(compile(room,()=>true),e,seed),a);
   const mod=(p)=>p.zones.splice(p.zones.findIndex(v=>v.type==='shop'),1);assert.deepEqual(emit(after,e,seed,mod),emit(before,e,seed,mod));
  }else assert.deepEqual(a,b);
 }
});
// Use the original kit's exact rod pose formula and actual shipped geometry.
// This is the tracked source test (r185 vendor); independent packed r187 real
// rendering/batch and resource acceptance remains an additional required gate.
const shapes={box:new T.BoxGeometry(1,1,1),ball:new T.SphereGeometry(.5,10,6),cyl:new T.CylinderGeometry(.5,.5,1,12)};
function normalize(r){if(r[0]!=='rod')return r;let row;rodBetween((...a)=>{row=['cyl',...a]},...r.slice(1));return row;}
function matrix(r){const [n,x,y,z,w,h,d,c,yaw=0,pitch=0,roll=0]=normalize(r),O=new T.Object3D();O.position.set(x,y,z);O.rotation.set(pitch,yaw,roll,'YXZ');O.scale.set(w,h,d);O.updateMatrix();return new Float32Array(O.matrix.elements);}
function bounds(r){const n=normalize(r)[0],M=new T.Matrix4().fromArray(matrix(r)),V=new T.Vector3(),a=shapes[n].attributes.position,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<a.count;i++){V.fromBufferAttribute(a,i).applyMatrix4(M);for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],V.getComponent(j));hi[j]=Math.max(hi[j],V.getComponent(j));}}return {lo,hi};}
const span=rows=>{const v=rows.map(bounds);return{lo:[0,1,2].map(i=>Math.min(...v.map(x=>x.lo[i]))),hi:[0,1,2].map(i=>Math.max(...v.map(x=>x.hi[i])))};};
const separated=(a,b)=>a.lo.some((x,i)=>x>b.hi[i]||a.hi[i]<b.lo[i]);
test('actual Float32 transformed anonymous shelf sample clearance, primitive rows and existing batch identity',()=>{
 for(const brand of positive)for(const seed of [0,1]){
  const e=afterBay(input(brand)),a=emit(before,e,seed),b=emit(after,e,seed),remove=new Set(oldIndices(a).filter(v=>v.target).map(v=>v.index));
  for(const s of targetCases(a.plan,a.info).filter(row=>row.sku==='food-2')){
   const added=donor(s),d=span(added),floor=.10+2*.54+.059/2;
   assert.equal(added.length,11);assert.equal(added.filter(r=>r[0]==='box').length,2);assert.equal(added.filter(r=>r[0]==='cyl').length,2);assert.equal(added.filter(r=>r[0]==='rod').length,2);assert.equal(added.filter(r=>r[0]==='ball').length,5);
   assert(d.lo[1]>floor&&d.lo[1]-floor<.003);assert(d.hi[1]<.10+3*.54-.059/2);
   assert(d.lo[0]>s.ax-.39&&d.hi[0]<s.ax+.39&&d.lo[2]>s.az-.707&&d.hi[2]<s.az+.707);
   for(const l of [-2,-1,1,2])assert(separated(d,bounds(stock(s,2,l))));
   // Against actual original shelf, side boards, top or front trims from old
   // callback rows. Internal tray/food contacts are intentional donor design.
   const structure=a.rows.filter(r=>r[0]==='box'&&Number.isFinite(r[1]));
   for(const r of structure)for(const q of added)assert(separated(bounds(r),bounds(q)), 'new sample intersects existing box');
  }
  const rows=x=>x.filter(r=>['box','cyl','ball','rod'].includes(r[0]));
  const old=rows(a.rows),next=rows(b.rows);assert.equal(next.length-old.length,20);
  const count=(r,n)=>r.filter(q=>normalize(q)[0]===n).length;assert.deepEqual(['box','cyl','ball'].map(n=>count(next,n)-count(old,n)),[4,8,8]);
  const triangles=r=>r.reduce((v,q)=>v+shapes[normalize(q)[0]].index.count/3,0);assert.equal(triangles(next)-triangles(old),1232);assert.equal((next.length-old.length)*76,1520);
  const shape=new T.MeshStandardMaterial(),materials={unit:shapes.box,round:shapes.cyl,ball:shapes.ball,shape};
  const mount=r=>{
   const random=Math.random;let rng=0;Math.random=()=>((++rng*2654435761)>>>0)/4294967296;
   try{const root=new T.Group(),kit=landmarkKit(T,materials,root,()=>0);for(const q of r)kit[q[0]](...q.slice(1));kit.finish();return {children:root.children,rng,uuid:root.uuid};}
   finally{Math.random=random;}
  };
  const oldMount=mount(old),newMount=mount(next),A=oldMount.children,B=newMount.children;assert.equal(oldMount.rng,newMount.rng);assert.equal(oldMount.uuid,newMount.uuid);
  assert.equal(A.length,3);assert.equal(B.length,3);assert.deepEqual(B.map(x=>x.geometry),A.map(x=>x.geometry));assert.deepEqual(B.map(x=>x.uuid),A.map(x=>x.uuid));
  const survivors=rows(a.rows.filter((_,i)=>!remove.has(i)));
  for(let i=0;i<A.length;i++){
   const g=A[i].geometry,n=Object.keys(shapes).find(k=>shapes[k]===g),prior=old.filter(q=>normalize(q)[0]===n),expected=survivors.filter(q=>normalize(q)[0]===n),extra=next.slice(survivors.length).filter(q=>normalize(q)[0]===n);
   assert.equal(A[i].count,prior.length);assert.equal(B[i].count,expected.length+extra.length);assert.equal(B[i].material,A[i].material);assert.equal(B[i].castShadow,A[i].castShadow);assert.equal(B[i].receiveShadow,A[i].receiveShadow);
   const check=(mesh,j,q)=>{const normalized=normalize(q),c=new T.Color(normalized[7]);assert.deepEqual(mesh.instanceMatrix.array.slice(j*16,j*16+16),matrix(q));assert.deepEqual(mesh.instanceColor.array.slice(j*3,j*3+3),new Float32Array([c.r,c.g,c.b]));};
   for(const [j,q] of prior.entries())check(A[i],j,q);
   for(const [j,q] of [...expected,...extra].entries())check(B[i],j,q);
   let last=-1;for(const [j,q] of expected.entries()){
    const prev=prior.findIndex((item,k)=>k>last&&item===q);assert(prev>last);last=prev;
    assert.deepEqual(B[i].instanceMatrix.array.slice(j*16,j*16+16),A[i].instanceMatrix.array.slice(prev*16,prev*16+16));assert.deepEqual(B[i].instanceColor.array.slice(j*3,j*3+3),A[i].instanceColor.array.slice(prev*3,prev*3+3));
   }
  }
  for(const m of [...A,...B])m.dispose();shape.dispose();
 }
 for(const g of Object.values(shapes))g.dispose();
});
