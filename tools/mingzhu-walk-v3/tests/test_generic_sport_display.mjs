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
const D=fileURLToPath(new URL('../',import.meta.url)),read=p=>dailyOnlyInverse(p,readFileSync(D+p,'utf8'));
const SHA=s=>createHash('sha256').update(s).digest('hex');
const once=(s,a,b='')=>{assert.equal(s.split(a).length,2,a.slice(0,60));return s.replace(a,b)};
const block=(s,a,b)=>{assert(s.indexOf(a)>=0&&s.indexOf(b,s.indexOf(a))>s.indexOf(a));return s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)))};
const room=read('src/buildings/room-furniture.js'),factory=read('src/buildings/building-life.js');
const helpers=block(room,'// Stock sports packages replace only','// Stock bakery displays only'),
producer=block(factory,' // Sports displays apply only',' return out;');
const oldRoom=once(once(once(room,helpers),"    const sports=type==='shop'&&genericSportShelf(entry,info,i);\n"),"       if(sports){sportShelfStock(k,ax,w,s,j,l,info.tenant.items[i].id,tone);continue;}\n"),oldFactory=once(factory,producer);
const oldTests={
 'tests/test_generic_toy_display.mjs':"a2b9e758f0ad75df8d75198fb04cf8d8cdc81dfab9f88ac57db8fa19f50cdcdb",
 'tests/test_generic_bakery_display.mjs':"db632f9e94a0f58279d6dc9d3db9a90c7d967febf822d1da5057390df8add8e3"
};
function restoreOldTest(s){
 s=once(s,block(s,'// A later sports-only batch',s.includes('// The next independent bakery batch')?'// The next independent bakery batch':'const D=fileURLToPath'));
 s=s.replace("toyRoomOnly(sportOnlyInverse('src/buildings/room-furniture.js',readFileSync(D+'src/buildings/room-furniture.js','utf8')))","toyRoomOnly(readFileSync(D+'src/buildings/room-furniture.js','utf8'))").replace("toyFactoryOnly(sportOnlyInverse('src/buildings/building-life.js',readFileSync(D+'src/buildings/building-life.js','utf8')))","toyFactoryOnly(readFileSync(D+'src/buildings/building-life.js','utf8'))").replace("read=p=>sportOnlyInverse(p,readFileSync(D+p,'utf8'))","read=p=>readFileSync(D+p,'utf8')");
 return s;
}
test('whole original two source files and both prior acceptance tests exact after only sports inverse',()=>{
 assert.equal(SHA(oldFactory),'12d347db6167faee803af605bdbbf73c9e89d3de3ba3f0353c57a64b1b1f32cc');
 assert.equal(SHA(oldRoom),'48d8ee18469aafc1729234362bbd20f71170347beece3961346a82a6f59d3743');
 assert.equal(SHA(read('src/commerce/shop-layout.js')),'79c0d6fbc0232d1a07c8644c3e64cd01a692d47105192450c9d829b1a0eca3ea');
 for(const [p,h]of Object.entries(oldTests))assert.equal(SHA(restoreOldTest(read(p))),h);
 if(process.env.MZ_SPORT_BASE)for(const [p,s] of [['src/buildings/room-furniture.js',oldRoom],['src/buildings/building-life.js',oldFactory],...Object.keys(oldTests).map(p=>[p,restoreOldTest(read(p))])])
  assert.equal(s,execFileSync('git',['show',process.env.MZ_SPORT_BASE+':tools/mingzhu-walk-v3/'+p],{cwd:D,encoding:'utf8'}));
});
const covers=['#6a888c','#c08067','#647a9d','#a99978','#9c837e'];
const control=held=>new Function('heldPlot','retailRecipe','packageDisplay','covers',helpers+'return {genericSportShelf,sportShelfStock};')(held,retailRecipe,packageDisplay,covers);
const {genericSportShelf,sportShelfStock}=control(()=>false);
const factoryFn=(s,facilities=new Map(),held=()=>false)=>new Function('facilities','palette','precinct','heldPlot','retailRecipe',block(s,'function shopAddress(','// The stock photo sheet')+'return shopBay;')(facilities,['fictional'],()=>({id:0}),held,retailRecipe);
const entry=(c,shop=retailRecipe(c),row={0:c,1:20,2:30,11:true,13:1},pos=[0,0,0,4])=>({row,pos,index:0,shop,seed:c,anchor:[0,0]});
const beforeBay=factoryFn(oldFactory),afterBay=factoryFn(factory);
const targets=['sport-2','sport-3','sport-4'],recipeFront=[2,2,1,4,5,3,5,4,4];
test('every real sports recipe; exact positive flag and all mother/plot/identity negatives',()=>{
 for(let c=63;c<=71;c++){
  const t=retailRecipe(c),input=entry(c),e=afterBay(input);assert.equal(t.front,recipeFront[c-63]);assert.equal(e.genericSportDisplayQualified,true);
  const {genericSportDisplayQualified,...rest}=e;assert.deepEqual(rest,beforeBay(input));
  assert(afterBay(entry(c,t,{0:c,arcade:true,13:1})).genericSportDisplayQualified===true);
  for(let i=0;i<3;i++)assert.equal(genericSportShelf(e,{tenant:t},i),targets.includes(t.items[i].id));
  assert(!genericSportShelf(e,{tenant:t},3));
  for(const input2 of [entry(c,{...t}),entry(c,t,{...input.row,8:'synthetic named'}),entry(c,t,{...input.row,10:'synthetic spec'}),entry(c,t,{...input.row,11:false}),entry(c,t,{...input.row,1:NaN}),entry(c,t,{...input.row,0:undefined}),entry(c,t,input.row,[0,0,0,0]),entry(c,t,input.row,[0,0,0,NaN])])assert.deepEqual(afterBay(input2),beforeBay(input2));
  assert.deepEqual(factoryFn(factory,new Map([[c,true]]))(input),factoryFn(oldFactory,new Map([[c,true]]))(input));
  for(const held of [(...a)=>a.length===4,(x,z)=>x===20&&z===30,()=>true])assert.deepEqual(factoryFn(factory,new Map(),held)(input),beforeBay(input));
  for(const m of [rest,{...e,genericSportDisplayQualified:'true'},{...e,parent:NaN},{...e,width:0},{...e,facility:{}},{...e,spec:'named'},{...e,generated:false},{...e,tenant:{...t}}])
   assert(m.tenant.items.every((_,i)=>!genericSportShelf(m,{tenant:m.tenant},i)));
  assert(t.items.every((_,i)=>!control(()=>true).genericSportShelf(e,{tenant:t},i)));
 }
 for(const c of [9,17,62,72,99,107])assert.deepEqual(afterBay(entry(c)),beforeBay(entry(c)));
});
const capture=()=>{const rows=[];return {rows,k:Object.fromEntries(['box','ball','cyl','rod','leaves','prop','face'].map(n=>[n,(...a)=>rows.push([n,...a])]))}};
const compile=s=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf',s.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},()=>false,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf);
const before=compile(oldRoom),after=compile(room);
function trace(fn,e,variant=1){
 const info={tenant:e.tenant,kind:1,variant,wood:'#856449',color:e.tenant.tone,staff:91,id:'scope',name:'匿名虚构运动陈列',address:'虚拟陈列房',mirror:1},plan=suitePlan(e,info),{rows,k}=capture();
 fn({entry:e,k,v:{board:(_, ...a)=>rows.push(['board',...a])},block:(...a)=>rows.push(['block',...a]),spot:(x,z,t,fn,r)=>rows.push(['spot',x,z,t,typeof fn,r]),person:(...a)=>rows.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:()=>{throw Error('no transaction')}},plan,info);return {rows,info,plan};
}
function shelves(plan,info){const all=[];for(const {x,z,side:s} of plan.zones.filter(a=>a.type==='shop'))for(let i=0;i<3;i++)all.push({ax:x+s*.36,az:z+(i-1)*1.65,s,i,sku:info.tenant.items[i].id,face:info.tenant.front%3});assert.equal(all.length,6);return all;}
function sample(s,j,l,tone){const d=capture();sportShelfStock(d.k,s.ax,s.az+l*.27,s.s,j,l,s.sku,tone);return d.rows;}
test('nine complete genuine recipe emitter streams: all unchanged balls and other stock, collision, original price labels and checkout callbacks remain exact',()=>{
 for(let c=63;c<=71;c++){
  const e=afterBay(entry(c)),a=trace(before,e),b=trace(after,e),changes=new Map();
  let kept=0;for(const s of shelves(a.plan,a.info))for(let j=0;j<4;j++)for(let l=-2;l<=2;l++){
   const old=['ball',s.ax,.16+j*.54+.11,s.az+l*.27,.24,.24,.24,(l+j)%2?e.tenant.tone:covers[(s.i+j+l+a.info.variant+5)%5]];
   const matches=a.rows.map((x,i)=>JSON.stringify(x)===JSON.stringify(old)?i:-1).filter(i=>i>=0);assert.equal(matches.length,1);
   if(targets.includes(s.sku)){assert(!changes.has(matches[0]));changes.set(matches[0],sample(s,j,l,e.tenant.tone));}else kept++;
  }
  assert.equal(changes.size+kept,120);assert.equal(changes.size,40*e.tenant.items.filter(p=>targets.includes(p.id)).length);
  assert.deepEqual(b.rows,a.rows.flatMap((r,i)=>changes.get(i)??[r]));
  assert.deepEqual(a.rows.filter(r=>['board','block','spot','person'].includes(r[0])),b.rows.filter(r=>['board','block','spot','person'].includes(r[0])));
  for(const q of [beforeBay(entry(c)),afterBay(entry(c,e.tenant,{0:c,1:20,2:30,11:true,8:'synthetic named',13:1})),factoryFn(factory,new Map([[c,true]]))(entry(c))])assert.deepEqual(trace(after,q),trace(before,q));
 }
 for(const c of [9,13,16,90,99,100,107]){const e=afterBay(entry(c));assert.deepEqual(trace(after,e),trace(before,e))}
});
test('all actual recipe styles and both sides: real Float32 stock vertices align with original boards and existing labels, lowering triangle cost without new geometry',()=>{
 const g=new T.BoxGeometry(1,1,1),sph=new T.SphereGeometry(.5,10,6),p=new T.Object3D(),v=new T.Vector3();
 function bounds(row){const [kind,x,y,z,w,h,d]=row;assert.equal(kind,'box');p.position.set(x,y,z);p.scale.set(w,h,d);p.updateMatrix();const m=new T.Matrix4().fromArray(new Float32Array(p.matrix.elements));let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<g.attributes.position.count;i++){v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(m);for(let t=0;t<3;t++){lo[t]=Math.min(lo[t],v.getComponent(t));hi[t]=Math.max(hi[t],v.getComponent(t))}}return{lo,hi}}
 const overlap=(a,b,t)=>Math.min(a.hi[t],b.hi[t])-Math.max(a.lo[t],b.lo[t]),contained=(a,b,t)=>Math.min(b.hi[t]-a.hi[t],a.lo[t]-b.lo[t]);
 let slots=0,rows=0;
 for(let c=63;c<=71;c++){
  const e=afterBay(entry(c)),{plan,info}=trace(before,e);
  for(const s of shelves(plan,info).filter(s=>targets.includes(s.sku)))for(let j=0;j<4;j++){
   const shelf=bounds(['box',s.ax,.10+j*.54,s.az,.78,.059,1.49]);let previous;
   for(let l=-2;l<=2;l++){const r=sample(s,j,l,e.tenant.tone),all=r.map(bounds),body=all[0],joint=shelf.hi[1]-body.lo[1];assert(joint>.00005&&joint<.0002);
    const span={lo:[0,1,2].map(k=>Math.min(...all.map(a=>a.lo[k]))),hi:[0,1,2].map(k=>Math.max(...all.map(a=>a.hi[k])))};
    if(previous)assert(previous.hi[2]<span.lo[2]);previous=span;
    for(const t of [0,2])assert(contained(span,shelf,t)>.001);
    if(j===3&&s.face===1){const cover=bounds(['box',s.ax,1.92,s.az,.81,.095,1.51]);assert(cover.lo[1]-span.hi[1]>.02)}
    if(s.face===0){const back=bounds(['box',s.ax+s.s*.364,.98,s.az,.05,1.82,1.43]);assert(s.s===1?back.lo[0]-span.hi[0]>.2:span.lo[0]-back.hi[0]>.2)}
    if(s.face===2)for(const q of [-1,1]){const post=bounds(['box',s.ax-s.s*.35,.96,s.az+q*.67,.08,1.81,.075]);assert(s.s===1?span.lo[0]-post.hi[0]>.2:post.lo[0]-span.hi[0]>.2)}
    assert.equal(r.length,l===0?3:1);if(all.length===3){assert(overlap(all[0],all[1],0)>.001);assert(overlap(all[1],all[2],0)>.0005);for(const t of [1,2]){assert(contained(all[1],all[0],t)>.001);assert(contained(all[2],all[1],t)>.005)}}
    slots++;rows+=all.length;
   }
  }
 }
 assert.equal(slots,640);assert.equal(rows,896);assert.equal(rows*g.index.count/3-slots*sph.index.count/3,-53248);assert.equal((rows-slots)*76,19456);g.dispose();sph.dispose();
});
