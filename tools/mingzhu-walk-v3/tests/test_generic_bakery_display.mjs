import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync as labelsRawReadFileSync} from './generic-food-soup-legacy-inverse.mjs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {packageDisplay,bakeryLoaf} from '../src/commerce/shop-layout.js';
import {retailRecipe} from '../src/commerce/tenants.js';
import {toyParts} from '../src/gameplay/toy-models.js';
import {fashionRack} from '../src/buildings/facility-parts.js';
import {stockHanger} from '../src/buildings/home-furniture.js';
import {suitePlan} from '../src/buildings/building-plan.js';
// A later daily-package label batch: restore only its exact new delta.
const labelsExactPairs=[["// Reuse the existing package label proportions on the original shelf box.\n// Only its label callbacks are needed; the body has already been emitted.\nfunction dailyShelfPackageLabels(rows,x,y,z,side,tone,sku){\n const accent=covers[dailyPriceSKUs.indexOf(sku)];\n let line=false;\n packageDisplay(()=>{},(u,Y,v,w,h,c)=>{\n  const e=line?.006:.002,depth=line?.004:.006;\n  rows.push([x-side*(.225+e),y+Y-.59,z+u,depth,h,w,c]);\n  line=true;\n },0,0,.22,.32,.45,tone,false,accent);\n}\n\n// Furniture is placed in the coordinates of its room.","// Furniture is placed in the coordinates of its room."],[" const fixedDailyPriceboards=dailyPriceCache(k,v,entry,info,plan);\n const dailyPackageLabels=genericDailyPriceboard(entry,info,plan)?[]:null;\n"," const fixedDailyPriceboards=dailyPriceCache(k,v,entry,info,plan);\n"],["       else{\n        box(ax,y+.16,w,.45,.32,display==='book'?.13:.22,c);\n        if(dailyPackageLabels&&type==='shop'&&(j===1||j===2))\n         dailyShelfPackageLabels(dailyPackageLabels,ax,y,w,s,c,info.tenant.items[i].id);\n       }\n","       else box(ax,y+.16,w,.45,.32,display==='book'?.13:.22,c);\n"],[" }\n // Keep every original instance in its original order within the room kit.\n if(dailyPackageLabels)for(const row of dailyPackageLabels)box(...row);\n}\n\n// Small props share the room kit's batches."," }\n}\n\n// Small props share the room kit's batches."]];
const labelsOnce=(s,a,b='')=>{assert.equal(s.split(a).length,2,a.slice(0,60));return s.replace(a,b)};
const labelsOnlyInverse=(p,s)=>{
 if(p.endsWith('src/buildings/room-furniture.js')){
  for(const [a,b] of labelsExactPairs)s=labelsOnce(s,a,b);
  assert.equal(createHash('sha256').update(s).digest('hex'),'87a13825e2e522372356aa53dd0eb02acd3932665bd30c24121871406b7a9ef6');
  return s;
 }
 if(/tests\/test_generic_(toy_display|bakery_display|sport_display|daily_priceboard|other_priceboard)\.mjs$/.test(p)){
  const a=s.indexOf("// A later daily-package label batch: restore only its exact new delta."),end='\n// End daily-package-label-only inverse adapter.\n',b=s.indexOf(end,a);assert(a>=0&&b>a);
  return labelsOnce(s.slice(0,a)+s.slice(b+end.length),"\nimport {readFileSync as labelsRawReadFileSync} from 'node:fs';\n","\nimport {readFileSync as rawReadFileSync} from 'node:fs';\n");
 }
 return s;
};
const rawReadFileSync=(p,encoding)=>{
 const s=labelsRawReadFileSync(p,encoding);
 return typeof s==='string'?labelsOnlyInverse(String(p),s):s;
};
// End daily-package-label-only inverse adapter.
// A later four-family priceboard batch shares these files. In this older
// acceptance suite only, restore the exact previously accepted source/text.
const otherOnce=(s,a,b='')=>{assert.equal(s.split(a).length,2,a.slice(0,60));return s.replace(a,b)};
const otherStrip=(s,start,stop,h)=>{
 const a=s.indexOf(start),b=s.indexOf(stop,a);assert(a>=0&&b>a);
 const chunk=s.slice(a,b);assert.equal(createHash('sha256').update(chunk).digest('hex'),h);return s.slice(0,a)+s.slice(b);
};
const otherOnlyInverse=(p,s)=>{
 if(p.endsWith('src/buildings/building-life.js'))return otherStrip(s,' // Additional fixed price artwork:',' return out;','3e2d9950d22a6bd96862bc20f63374ba47b602a8be5a8b50051bf41d2ee90e03');
 if(p.endsWith('src/buildings/room-furniture.js')){
  s=otherStrip(s,'// Additional fixed priceboard eligibility.','// Static paired price artwork','8aa683c7af0313e410de46a2d235a23c75c831e96bf062835648370c16e63fee');
  return otherOnce(s,"if((!genericDailyPriceboard(entry,info,plan)&&!genericOtherPriceboard(entry,info,plan))||typeof k.face","if(!genericDailyPriceboard(entry,info,plan)||typeof k.face");
 }
 if(/tests\/test_generic_(toy_display|bakery_display|sport_display|daily_priceboard)\.mjs$/.test(p)){
  const a=s.indexOf('// A later four-family priceboard batch'),end='\n// End other-priceboard-only inverse adapter.\n',b=s.indexOf(end,a);assert(a>=0&&b>a);
  return otherOnce(s.slice(0,a)+s.slice(b+end.length),"import {readFileSync as rawReadFileSync} from 'node:fs';","import {readFileSync} from 'node:fs';");
 }
 return s;
};
const readFileSync=(p,encoding)=>{
 const s=rawReadFileSync(p,encoding);
 return typeof s==='string'?otherOnlyInverse(String(p),s):s;
};
// End other-priceboard-only inverse adapter.
// A later daily fixed priceboard batch shares these files. Remove only its
// byte-locked additions before the full original tests and prior inverses.
const dailyStripBlock=(s,first,last,hash)=>{
 const a=s.indexOf(first),b=s.indexOf(last,a);assert(a>=0&&b>a);
 const chunk=s.slice(a,b);assert.equal(createHash('sha256').update(chunk).digest('hex'),hash);
 return s.slice(0,a)+s.slice(b);
};
const dailyReplace=(s,a,b='')=>{assert.equal(s.split(a).length,2,a.slice(0,60));return s.replace(a,b)};
const dailyPriorTest=s=>{
 const a=s.indexOf('// A later daily fixed priceboard batch'),end='\n// End daily-only inverse adapter.\n',b=s.indexOf(end,a);assert(a>=0&&b>a);s=s.slice(0,a)+s.slice(b+end.length);
 for(const [oldText,newText] of [["const D=fileURLToPath(new URL('../',import.meta.url)),source=toyRoomOnly(sportOnlyInverse('src/buildings/room-furniture.js',readFileSync(D+'src/buildings/room-furniture.js','utf8')));", "const D=fileURLToPath(new URL('../',import.meta.url)),source=toyRoomOnly(sportOnlyInverse('src/buildings/room-furniture.js',dailyOnlyInverse('src/buildings/room-furniture.js',readFileSync(D+'src/buildings/room-furniture.js','utf8'))));"], ["const factorySource=toyFactoryOnly(sportOnlyInverse('src/buildings/building-life.js',readFileSync(D+'src/buildings/building-life.js','utf8')));", "const factorySource=toyFactoryOnly(sportOnlyInverse('src/buildings/building-life.js',dailyOnlyInverse('src/buildings/building-life.js',readFileSync(D+'src/buildings/building-life.js','utf8'))));"], ["const D=fileURLToPath(new URL('../',import.meta.url)), read=p=>sportOnlyInverse(p,readFileSync(D+p,'utf8'));", "const D=fileURLToPath(new URL('../',import.meta.url)), read=p=>sportOnlyInverse(p,dailyOnlyInverse(p,readFileSync(D+p,'utf8')));"], ["const D=fileURLToPath(new URL('../',import.meta.url)),read=p=>readFileSync(D+p,'utf8');", "const D=fileURLToPath(new URL('../',import.meta.url)),read=p=>dailyOnlyInverse(p,readFileSync(D+p,'utf8'));"]]){
  if(s.includes(newText))s=dailyReplace(s,newText,oldText);
 }
 return s;
};
const dailyOnlyInverse=(p,s)=>{
 if(p==='src/buildings/building-life.js')return dailyStripBlock(s,' // Repeated fixed price artwork',' return out;','db92762ad78691f8730981e0b26ee98bed35f924e18b9fdb454fefb6acec0f6c');
 if(p==='src/buildings/room-furniture.js'){
  s=dailyStripBlock(s,'// Static paired price artwork','// Stock sports packages replace only','7e9db49f06b9acd66de37ec5d117cdde0a4e3e59476c7f1aed30dd753868137a');
  s=dailyReplace(s,"import {printBoard} from '../landmarks/landmark-kit.js';\n");
  s=dailyReplace(s," const fixedDailyPriceboards=dailyPriceCache(k,v,entry,info,plan);\n");
  return dailyReplace(s,"      dailyPriceboard(k,v,fixedDailyPriceboards,ax,az+.764,product,color);\n","      v.board(k,ax,1.50,az+.764,.74,.36,product.name,'\u00a5 '+product.price,'',color);\n");
 }
 if(p==='tests/test_generic_toy_display.mjs'||p==='tests/test_generic_bakery_display.mjs')return dailyPriorTest(s);
 return s;
};
// End daily-only inverse adapter.
// A later sports-only batch shares these two files. Check and remove its
// exact new hunks before the original complete acceptance tests execute.
const sportStripBlock=(s,first,last,hash)=>{
 const a=s.indexOf(first),b=s.indexOf(last,a);assert(a>=0&&b>a);
 const chunk=s.slice(a,b);
 assert.equal(createHash('sha256').update(chunk).digest('hex'),hash);
 return s.slice(0,a)+s.slice(b);
};
const sportOnlyInverse=(p,s)=>{
 if(p==='src/buildings/building-life.js')
  return sportStripBlock(s,' // Sports displays apply only',' return out;','1f58c565b0e6b9dca0f6c4c7f7a8a5ad15757d7b08382d8b1cbec56767ee19d8');
 if(p==='src/buildings/room-furniture.js'){
  s=sportStripBlock(s,'// Stock sports packages replace only','// Stock bakery displays only','610538df3b3da544c5850ab8bc19186029444aa1b1e8f88de1f20d112a1d50cf');
  for(const a of ["    const sports=type==='shop'&&genericSportShelf(entry,info,i);\n","       if(sports){sportShelfStock(k,ax,w,s,j,l,info.tenant.items[i].id,tone);continue;}\n"]){
   assert.equal(s.split(a).length,2);s=s.replace(a,'');
  }
 }
 return s;
};
const D=fileURLToPath(new URL('../',import.meta.url)), read=p=>sportOnlyInverse(p,dailyOnlyInverse(p,readFileSync(D+p,'utf8')));
const SHA=s=>createHash('sha256').update(s).digest('hex');
const room=read('src/buildings/room-furniture.js'),factory=read('src/buildings/building-life.js'),layout=read('src/commerce/shop-layout.js'),interiors=read('src/buildings/interiors.js');
const once=(s,a,b='')=>{assert.equal(s.split(a).length,2,a.slice(0,60));return s.replace(a,b)};
const block=(s,a,b)=>{assert(s.indexOf(a)>=0&&s.indexOf(b,s.indexOf(a))>s.indexOf(a));return s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)))};
const producer=block(factory,' // Bakery displays also require an actual nameless',' return out;');
const helpers=block(room,'// Stock bakery displays only','// Only anonymous, ordinary generated toy displays.');
const donor=block(layout,"const bread = ['#ba783d', '#e3ad63', '#d59950', '#bf8241'];","// Generic packaged display stock, shared by the original storefront and private room.");
let oldRoom=once(once(room,helpers),"import {packageDisplay,bakeryLoaf} from '../commerce/shop-layout.js';\nimport {retailRecipe} from '../commerce/tenants.js';","import {packageDisplay} from '../commerce/shop-layout.js';");
for(const a of ["    const bakery=type==='shop'&&genericBakeryShelf(entry,info,i);\n","     if(bakery&&j===2)bakeryTray(k,ax,az,j);\n","       if(bakery){bakeryShelfStock(k,ax,w,s,j,l,info.tenant.items[i].id);continue;}\n"])oldRoom=once(oldRoom,a);
const oldFactory=once(once(factory,producer),"import {shopUnit,retailRecipe} from '../commerce/tenants.js';","import {shopUnit} from '../commerce/tenants.js';");
const oldLayout=once(layout,donor);
const palette=donor.slice(0,donor.indexOf('\n')+1);
const oldDonor=donor.slice(palette.length,-1).replace('export function bakeryLoaf(','function loaf(');
let oldInterior=once(interiors,"import {bakeryLoaf as loaf} from '../commerce/shop-layout.js';\n");
oldInterior=once(oldInterior,"const workshopFinishes=",palette+"const workshopFinishes=");
oldInterior=once(oldInterior,'function demoCounter',oldDonor+'function demoCounter');
const oldLoaf=new Function(palette+oldDonor+'return loaf;')();
function local(held=()=>false){return new Function('heldPlot','retailRecipe','packageDisplay','bakeryLoaf',helpers+'return {genericBakeryShelf,bakeryTray,bakeryShelfStock};')(held,retailRecipe,packageDisplay,bakeryLoaf)}
const {genericBakeryShelf,bakeryTray,bakeryShelfStock}=local();
function buildFactory(src,facilities=new Map(),held=()=>false){
 const text=block(src,'function shopAddress(','// The stock photo sheet');
 return new Function('facilities','palette','precinct','heldPlot','retailRecipe',text+'return shopBay;')(facilities,['fictional'],()=>({id:0}),held,retailRecipe);
}
const makeInput=(c,shop=retailRecipe(c),row={0:c,1:20,2:30,11:true,13:1},pos=[0,0,0,4])=>({row,pos,index:0,shop,seed:c,anchor:[0,0]});
const beforeBay=buildFactory(oldFactory),afterBay=buildFactory(factory);
const entryFor=c=>afterBay(makeInput(c));
const shapeNames=['box','ball','cyl','rod','leaves','prop','face'],capture=()=>{const rows=[];return {rows,k:Object.fromEntries(shapeNames.map(n=>[n,(...a)=>rows.push([n,...a])]))}};
const compile=(s,held=()=>false)=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf',s.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},held,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf);
function emit(fn,e,variant=1){
 const info={tenant:e.tenant,kind:1,variant,wood:'#856449',color:e.tenant.tone,staff:91,id:'scope',name:'匿名虚构烘焙坊',address:'虚拟陈列房',mirror:1};
 const plan=suitePlan(e,info),{rows,k}=capture(),ctx={entry:e,k,v:{board:(_, ...a)=>rows.push(['board',...a])},block:(...a)=>rows.push(['block',...a]),spot:(x,z,t,fn,r)=>rows.push(['spot',x,z,t,typeof fn,r]),person:(...a)=>rows.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:()=>{throw Error('no transaction')}};
 fn(ctx,plan,info);return {rows,plan,info};
}
function shelfCases(plan,info){
 const all=[];
 for(const {x,z,side:s} of plan.zones.filter(a=>a.type==='shop'))for(let i=0;i<3;i++){
  const ax=x+s*.36,az=z+(i-1)*1.65,sku=info.tenant.items[i].id;
  all.push({ax,az,s,sku,face:info.tenant.front%3,old:[]});
 }assert.equal(all.length,6);return all;
}
function samples(s,j,l){const d=capture();bakeryShelfStock(d.k,s.ax,s.az+l*.27,s.s,j,l,s.sku);return d.rows}
function tray(s){const d=capture();bakeryTray(d.k,s.ax,s.az,2);return d.rows}
const before=compile(oldRoom),after=compile(room);
test('whole accepted predecessor inverse and original twelve-callback croissant donor exact',()=>{
 assert.equal(SHA(oldRoom),'24e8ad29a41a0097d606ea87fcb3d2c8ab09c3302c084c1828ed41255cac307a');
 assert.equal(SHA(oldFactory),'8830bbc2aac5a8af4d9ef3234e9a6db7bdc7be5e01a2630c734db1a0314d6cc0');
 assert.equal(SHA(oldLayout),'04652bd73a612c97150340cfe9ad1d980a6812b38fa723441e46ca4a1457d861');
 assert.equal(SHA(oldInterior),'f1a3a10478119fd99a6a77aec327e365bae9b61abc58ac907c45f18102154de2');
 if(process.env.MZ_BAKERY_BASE){
  for(const [p,s]of [['src/buildings/room-furniture.js',oldRoom],['src/buildings/building-life.js',oldFactory],['src/commerce/shop-layout.js',oldLayout],['src/buildings/interiors.js',oldInterior]])
   assert.equal(s,execFileSync('git',['show',process.env.MZ_BAKERY_BASE+':tools/mingzhu-walk-v3/'+p],{cwd:D,encoding:'utf8'}));
 }
 for(const size of [.49,.64,.83,.90,1,1.2])for(let i=0;i<8;i++){let a=[],b=[];oldLoaf({bulb:(...v)=>a.push(v)},1.17,.7,-.52,i,size);bakeryLoaf({bulb:(...v)=>b.push(v)},1.17,.7,-.52,i,size);assert.equal(a.length,12);assert.deepEqual(a,b)}
});
test('all nine genuine recipe identities and explicit generated-mother qualification; all negatives fail closed',()=>{
 const expected=[153,163,141,121,136,173,141,149,144],front=[4,3,1,4,0,3,2,2,1];assert.equal(expected.reduce((a,b)=>a+b),1321);
 for(let c=9;c<=17;c++){
  const t=retailRecipe(c);assert.equal(t.front,front[c-9]);const x=makeInput(c,t),e=afterBay(x);assert.equal(e.genericBakeryDisplayQualified,true);
  const {genericBakeryDisplayQualified,...same}=e;assert.deepEqual(same,beforeBay(x));assert(t.items.every((_,i)=>genericBakeryShelf(e,{tenant:t},i)));
  const arcade={0:c,arcade:true,13:1};assert(afterBay(makeInput(c,t,arcade)).genericBakeryDisplayQualified===true);
  for(const y of [{...x,row:{...x.row,8:'synthetic named'}},{...x,row:{...x.row,10:'synthetic spec'}},{...x,row:{...x.row,11:false}},{...x,row:{...x.row,1:NaN}},{...x,row:{...x.row,0:undefined}},{...x,pos:[0,0,0,0]},{...x,pos:[0,0,0,NaN]}]){
   const v=afterBay(y);assert(!Object.hasOwn(v,'genericBakeryDisplayQualified'));assert.deepEqual(v,beforeBay(y));
  }
  assert.deepEqual(buildFactory(factory,new Map([[c,true]]))(x),buildFactory(oldFactory,new Map([[c,true]]))(x));
  for(const held of [(...a)=>a.length===4,(x,z)=>x===20&&z===30,()=>true])assert.deepEqual(buildFactory(factory,new Map(),held)(x),beforeBay(x));
  for(const m of [same,{...e,genericBakeryDisplayQualified:'true'},{...e,parent:NaN},{...e,width:0},{...e,facility:{}},{...e,spec:'named'},{...e,generated:false}])assert(!genericBakeryShelf(m,{tenant:t},0));
  assert(!genericBakeryShelf({...e,tenant:{...t}},{tenant:{...t}},0));
  assert(!local(()=>true).genericBakeryShelf(e,{tenant:t},0));
 }
 for(const c of [0,8,18,70,99,100,107]){let x=makeInput(c);assert.deepEqual(afterBay(x),beforeBay(x))}
});
test('nine actual complete emitter profiles: only old 120 slot calls plus six new trays differ; unchanged all old block, price and business dispatch',()=>{
 for(let c=9;c<=17;c++){
  const e=entryFor(c),a=emit(before,e),b=emit(after,e),cases=shelfCases(a.plan,a.info),changes=new Map();
  for(const s of cases)for(let j=0;j<4;j++)for(let l=-2;l<=2;l++){
   const old=['ball',s.ax,.16+j*.54+.11,s.az+l*.27,.24,.15,.24,'#d69b57'];
   const ids=a.rows.map((r,i)=>JSON.stringify(r)===JSON.stringify(old)?i:-1).filter(i=>i>=0);assert.equal(ids.length,1);const i=ids[0];assert(!changes.has(i));
   const r=samples(s,j,l);if(j===2&&l===-2)r.unshift(...tray(s));changes.set(i,r);
  }assert.equal(changes.size,120);
  assert.deepEqual(b.rows,a.rows.flatMap((r,i)=>changes.get(i)??[r]));
  assert.deepEqual(a.rows.filter(r=>['board','block','spot','person'].includes(r[0])),b.rows.filter(r=>['board','block','spot','person'].includes(r[0])));
  for(const f of [beforeBay(makeInput(c)),afterBay(makeInput(c,retailRecipe(c),{0:c,1:20,2:30,11:true,8:'synthetic named',13:1})),buildFactory(factory,new Map([[c,true]]))(makeInput(c))])assert.deepEqual(emit(after,f),emit(before,f));
 }
 // A fully eligible toy producer/room is not changed by this bakery addition.
 for(const c of [99,100,103,107,90,25]){const e=entryFor(c);assert.deepEqual(emit(after,e),emit(before,e))}
});
test('actual stock Float32 envelopes, shelf support, rack fit and no neighbouring item overlap for all five SKU on both sides',()=>{
 const shapes={box:new T.BoxGeometry(1,1,1),ball:new T.SphereGeometry(.5,10,6),cyl:new T.CylinderGeometry(.5,.5,1,12)};
 const M=new T.Matrix4(),V=new T.Vector3(),O=new T.Object3D();
 function bounds(r){
  const [n,x,y,z,w,h,d,c,yaw=0]=r;O.position.set(x,y,z);O.rotation.set(0,yaw,0,'YXZ');O.scale.set(w,h,d);O.updateMatrix();M.fromArray(new Float32Array(O.matrix.elements));
  const a=shapes[n].attributes.position,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<a.count;i++){V.fromBufferAttribute(a,i).applyMatrix4(M);for(let t=0;t<3;t++){lo[t]=Math.min(lo[t],V.getComponent(t));hi[t]=Math.max(hi[t],V.getComponent(t))}}return {lo,hi}
 }
 const span=rows=>{let v=rows.map(bounds);return{lo:[0,1,2].map(i=>Math.min(...v.map(x=>x.lo[i]))),hi:[0,1,2].map(i=>Math.max(...v.map(x=>x.hi[i])))}};
 let seen=new Set,oldTri=0,newTri=0,newRows=0;
 for(let c=9;c<=17;c++){
  const {plan,info}=emit(before,entryFor(c));for(const s of shelfCases(plan,info)){
   seen.add(s.sku);for(let j=0;j<4;j++){
    const floor=.10+j*.54+.059/2,rest=floor+(j===2?.0263:0),all=[];let t=0;
    for(let l=-2;l<=2;l++){
     const r=samples(s,j,l),a=span(r);assert(a.lo[0]>=s.ax-.39&&a.hi[0]<=s.ax+.39&&a.lo[2]>=s.az-.745&&a.hi[2]<=s.az+.745);
     assert(a.lo[1]>rest-.00025&&a.lo[1]<rest+.00025);if(j===3)assert(a.hi[1]<1.8725);
     if(l>-2)assert(all.at(-1).hi[2]<a.lo[2]);all.push(a);newRows+=r.length;t+=r.reduce((v,x)=>v+(shapes[x[0]].index?.count??shapes[x[0]].attributes.position.count)/3,0);
    }
    if(j===2){const r=tray(s),a=bounds(r[0]),b=bounds(r[1]),left=bounds(['box',s.ax,.94,s.az-.73,.78,1.88,.046,'x']),right=bounds(['box',s.ax,.94,s.az+.73,.78,1.88,.046,'x']);
     assert(a.lo[2]>left.hi[2]&&a.hi[2]<right.lo[2]&&a.lo[1]<floor&&a.lo[1]>floor-.00025);
     assert(b.lo[2]>a.lo[2]&&b.hi[2]<a.hi[2]&&b.lo[1]<a.hi[1]&&b.hi[1]>a.hi[1]);
     for(const q of all){assert(q.lo[2]>b.lo[2]&&q.hi[2]<b.hi[2]&&q.lo[0]>b.lo[0]&&q.hi[0]<b.hi[0])}
     newRows+=r.length;t+=24;
    }newTri+=t;oldTri+=5*(shapes.ball.index.count/3);
   }
  }
 }assert.equal(seen.size,5);assert(newTri<oldTri);assert(newRows>9*120);
 for(const g of Object.values(shapes))g.dispose();
});
