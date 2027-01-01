import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync as labelsRawReadFileSync} from './generic-food-soup-legacy-inverse.mjs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {packageDisplay} from '../src/commerce/shop-layout.js';
import {toyParts} from '../src/gameplay/toy-models.js';
import {fashionRack} from '../src/buildings/facility-parts.js';
import {stockHanger} from '../src/buildings/home-furniture.js';
import {retailRecipe} from '../src/commerce/tenants.js';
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
// The next independent bakery batch touches shared files. Reconstruct the
// exact accepted toy inputs by removing only its locked new hunks, before
// running all original toy assertions and whole-source/donor byte checks.
const removeBakeryOnce=(s,a,b='')=>{assert.equal(s.split(a).length,2,a.slice(0,60));return s.replace(a,b)};
const removeBakeryBlock=(s,first,last,h)=>{
 const a=s.indexOf(first),b=s.indexOf(last,a);assert(a>=0&&b>a);
 const chunk=s.slice(a,b);assert.equal(createHash('sha256').update(chunk).digest('hex'),h);
 return s.slice(0,a)+s.slice(b);
};
const toyRoomOnly=s=>{
 s=removeBakeryBlock(s,'// Stock bakery displays only','// Only anonymous, ordinary generated toy displays.','08cdedf75516de52f29d694d980b743e79d05b27ea77550f996aaaeb15d0c6c9');
 s=removeBakeryOnce(s,"import {packageDisplay,bakeryLoaf} from '../commerce/shop-layout.js';\nimport {retailRecipe} from '../commerce/tenants.js';","import {packageDisplay} from '../commerce/shop-layout.js';");
 for(const a of ["    const bakery=type==='shop'&&genericBakeryShelf(entry,info,i);\n","     if(bakery&&j===2)bakeryTray(k,ax,az,j);\n","       if(bakery){bakeryShelfStock(k,ax,w,s,j,l,info.tenant.items[i].id);continue;}\n"])s=removeBakeryOnce(s,a);
 return s;
};
const toyFactoryOnly=s=>removeBakeryOnce(removeBakeryBlock(s,' // Bakery displays also require an actual nameless',' return out;','ada12dc549605ece56cd16d593ce7320bd4fe6211c416965454de22ffb5858d5'),"import {shopUnit,retailRecipe} from '../commerce/tenants.js';","import {shopUnit} from '../commerce/tenants.js';");
const toyShopLayoutOnly=s=>removeBakeryBlock(s,"const bread = ['#ba783d', '#e3ad63', '#d59950', '#bf8241'];","// Generic packaged display stock, shared by the original storefront and private room.",'5d84c5ae8a0fe957ae8f893807fe62c9f497e4186c266129e108b81830539180');
const D=fileURLToPath(new URL('../',import.meta.url)),source=toyRoomOnly(sportOnlyInverse('src/buildings/room-furniture.js',dailyOnlyInverse('src/buildings/room-furniture.js',readFileSync(D+'src/buildings/room-furniture.js','utf8'))));
const start='// Only anonymous, ordinary generated toy displays.',stop='// The catalogue has already excluded surveyed and protected bays.';
assert.equal(source.split(start).length,2);assert.equal(source.split(stop).length,2);
const helper=source.slice(source.indexOf(start),source.indexOf(stop));
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a.slice(0,60));return s.replace(a,b)};
const r1Source=once(source," return entry.genericToyDisplayQualified===true&&Number.isSafeInteger(entry.parent)&&entry.bay===true&&entry.generated===true&&!entry.facility&&!entry.spec&&Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&!heldPlot(entry.x,entry.z)&&\n  t===entry.tenant&&t?.category==='play'"," return entry.bay===true&&entry.generated===true&&!entry.facility&&!entry.spec&&Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&!heldPlot(entry.x,entry.z)&&\n  t===entry.tenant&&t?.category==='play'");
const r1Helper=r1Source.slice(r1Source.indexOf(start),r1Source.indexOf(stop));
const factorySource=toyFactoryOnly(sportOnlyInverse('src/buildings/building-life.js',dailyOnlyInverse('src/buildings/building-life.js',readFileSync(D+'src/buildings/building-life.js','utf8'))));
const originalFactory=once(once(once(factorySource,"import {precinct,roll,streetStyles,heldPlot} from '../world/district-mods.js';","import {precinct,roll,streetStyles} from '../world/district-mods.js';")," const out={bay:true,districtId,storeDoor:true,building:true,tenant:shop,seed,kind:1,size:0,levels:1,x,z,width,exitYaw,road:row[9],"," return {bay:true,districtId,storeDoor:true,building:true,tenant:shop,seed,kind:1,size:0,levels:1,x,z,width,exitYaw,road:row[9],"),"  text:'模拟 · '+shop.name+' · '+hint,key:'block-'+seed,coords:[x,z,exitYaw+Math.PI,0]};\n // Only an explicitly eligible generated bay can enable decorative toy stock.\n // Consult the existing parent model map after the ordinary catalogue setup;\n // missing parent IDs, any named/spec mother record or mapped parent fail closed.\n if(shop?.category==='play'&&shop.display==='ball'&&Number.isInteger(shop.brand)&&shop.brand>=99&&shop.brand<=107&&\n  shop.id==='chain/'+shop.brand&&[0,1,3,4].includes(shop.front)&&Array.isArray(shop.items)&&shop.items.length===3&&\n  shop.items.every(p=>['play-0','play-1','play-2','play-3','play-4'].includes(p?.id))&&new Set(shop.items.map(p=>p.id)).size===3&&\n  Number.isSafeInteger(row[0])&&!row[8]&&!row[10]&&!facilities.has(row[0])&&Number.isFinite(x)&&Number.isFinite(z)&&!heldPlot(x,z))\n  out.genericToyDisplayQualified=true;\n return out;\n}\n// The stock photo sheet","  text:'模拟 · '+shop.name+' · '+hint,key:'block-'+seed,coords:[x,z,exitYaw+Math.PI,0]};\n}\n// The stock photo sheet");
let original=once(r1Source,r1Helper,'');
for(const a of ["import {packageDisplay} from '../commerce/shop-layout.js';\n","import {toyParts} from '../gameplay/toy-models.js';\n","    const toys=type==='shop'&&genericToyShelf(entry,info,i);\n","       if(toys){toyShelfStock(k,ax,w,s,j,l,c,info.tenant.items[i].id,tone);continue;}\n"])original=once(original,a,'');
const sha=s=>createHash('sha256').update(s).digest('hex');
const control=held=>new Function('heldPlot','packageDisplay','toyParts',helper+'return {genericToyShelf,toyShelfStock};')(()=>held,packageDisplay,toyParts);
const {genericToyShelf,toyShelfStock}=control(false);
const counts=[106,78,89,81,80,73,86,76,78],fronts=[3,1,4,1,0,1,0,1,0];
// Execute the actual old/new shopBay factory body, not a hand-added true flag.
// Its synthetic metadata-only inputs below are unit tests; full real catalogue
// coverage is separately run with the original packed assignment and Map.
function bayFactory(s,facilities=new Map(),held=false){
 const begin=s.indexOf('function shopAddress('),end=s.indexOf('// The stock photo sheet',begin);
 assert(begin>=0&&end>begin);
 return new Function('facilities','palette','precinct','heldPlot',s.slice(begin,end)+'return shopBay;')(facilities,['mixed'],()=>({id:0}),()=>held);
}
function makeInput(code,t=retailRecipe(code),row={0:code,13:1}){return {row,pos:[0,0,0,4],index:0,shop:t,seed:code,anchor:[0,0]}}
const oldBay=bayFactory(originalFactory),newBay=bayFactory(factorySource);
const entryFor=(code,t=retailRecipe(code))=>newBay(makeInput(code,t));
const shapeNames=['box','ball','cyl','rod','leaves','prop','face'],capture=()=>{const rows=[];return {rows,k:Object.fromEntries(shapeNames.map(n=>[n,(...a)=>rows.push([n,...a])]))}};
test('whole original source inverse, original donor bytes and unrelated production unchanged',()=>{
 assert.equal(sha(original),'676a3e595ccf7f9ffcb8ed0d2e57dfb7929fa32e939555dc8b3c4cb4a74590f5');
 assert.equal(sha(r1Source),'938e70977737e5e1af51807da491914b5bb7eeb004a138a6ddc5ee99abb9bcf9');
 assert.equal(sha(originalFactory),'fa6e5d79a1f929b66b467b3d96eee36c8097b087fc5a3f114d8c04ba9c621ab4');
 assert.equal(sha(toyShopLayoutOnly(readFileSync(D+'src/commerce/shop-layout.js','utf8'))),'04652bd73a612c97150340cfe9ad1d980a6812b38fa723441e46ca4a1457d861');
 assert.equal(sha(readFileSync(D+'src/gameplay/toy-models.js')),'8330ff0f0c3c9dff891c0a02759f8208de8567d077031e2741e7be56039791d8');
 if(process.env.MZ_TOY_BASE){
  const get=p=>execFileSync('git',['show',process.env.MZ_TOY_BASE+':tools/mingzhu-walk-v3/'+p],{cwd:D,encoding:'utf8'});
  assert.equal(original,get('src/buildings/room-furniture.js'));
  for(const p of ['src/commerce/shop-layout.js','src/gameplay/toy-models.js','src/buildings/city-rooms.js','src/buildings/building-plan.js','src/buildings/facility-parts.js','src/commerce/tenants.js','src/commerce/shop-counter.js','src/buildings/building-life.js','src/buildings/frontage-plan.js','src/landmarks/landmark-kit.js','tests/test_generic_fashion_display.mjs'])assert.equal(p==='src/buildings/building-life.js'?originalFactory:p==='src/commerce/shop-layout.js'?toyShopLayoutOnly(readFileSync(D+p,'utf8')):readFileSync(D+p,'utf8'),get(p),p);
 }
});
test('strict eligibility for the nine actual recipes, supported faces and products',()=>{
 let total=0,cars=0,mod=[0,0,0],fc={};
 for(let i=0;i<9;i++){
  const code=99+i,t=retailRecipe(code),e=entryFor(code,t);
  assert.equal(t.front,fronts[i]);assert(t.items.every((_,i)=>genericToyShelf(e,{tenant:t},i)));
  assert(!genericToyShelf(e,{tenant:t},3));
  total+=counts[i];fc[t.front]=(fc[t.front]??0)+counts[i];mod[t.front%3]+=counts[i];
  if(t.items.some(p=>p.id==='play-2'))cars+=counts[i];
 }
 assert.equal(total,747);assert.equal(cars,475);assert.deepEqual(mod,[350,397,0]);assert.deepEqual(fc,{0:244,1:308,3:106,4:89});
 for(const e of [entryFor(90),entryFor(98),entryFor(108)])assert(!genericToyShelf(e,{tenant:e.tenant},0));
 const t=retailRecipe(100),e=entryFor(100,t);
 const {genericToyDisplayQualified,...noFlag}=e;
 for(const m of [noFlag,{...e,genericToyDisplayQualified:false},{...e,genericToyDisplayQualified:1},{...e,genericToyDisplayQualified:'true'},{...e,parent:undefined},{...e,parent:NaN}])assert(!genericToyShelf(m,{tenant:t},0));
 for(const m of [{...e,bay:false},{...e,generated:false},{...e,facility:{}},{...e,spec:'named'},{...e,x:NaN},{...e,z:Infinity}])assert(!genericToyShelf(m,{tenant:t},0));
 for(const m of [{...t,category:'sport'},{...t,display:'box'},{...t,id:'surveyed'},...[-1,2,5,6,null,'1'].map(front=>({...t,front})),{...t,brand:100.5},{...t,items:t.items.slice(0,2)},{...t,items:[t.items[0],t.items[0],t.items[2]]},{...t,items:t.items.map((o,i)=>i?o:{...o,id:'other-0'})}])assert(!genericToyShelf({...e,tenant:m},{tenant:m},0));
 assert(!control(true).genericToyShelf(e,{tenant:t},0));assert(!genericToyShelf(e,{tenant:{...t}},0));
});
test('strict producer qualification and exact preservation of all excluded old entries',()=>{
 const strip=o=>{const {genericToyDisplayQualified,...rest}=o;return rest;};
 const eligible=[56,46,60,52,46,45,39,48,50],associated=[25,18,18,16,17,11,24,11,13],named=[25,14,11,13,17,17,23,17,15];
 let n=0,cars=0,front={};
 for(let code=99;code<=107;code++){
  const i=code-99,t=retailRecipe(code),input=makeInput(code,t);
  assert.equal(counts[i],eligible[i]+associated[i]+named[i]);
  n+=eligible[i];if(t.items.some(p=>p.id==='play-2'))cars+=eligible[i];front[t.front]=(front[t.front]??0)+eligible[i];
  const got=newBay(input);assert.equal(got.genericToyDisplayQualified,true);assert.deepEqual(strip(got),oldBay(input));
  const mapped=new Map([[code,{}]]);
  assert.deepEqual(bayFactory(factorySource,mapped)(input),bayFactory(originalFactory,mapped)(input));
  for(const row of [{0:code,8:'synthetic-name',13:1},{0:code,8:'synthetic-name',11:true,13:1},{0:code,10:'synthetic-spec',13:1},{13:1},{0:NaN,13:1}]){
   const altered=makeInput(code,t,row);assert.deepEqual(newBay(altered),oldBay(altered));assert(!genericToyShelf(newBay(altered),{tenant:t},0));
  }
  assert.deepEqual(bayFactory(factorySource,new Map(),true)(input),bayFactory(originalFactory,new Map(),true)(input));
 }
 assert.equal(n,442);assert.equal(cars,301);assert.deepEqual(front,{0:135,1:191,3:56,4:60});
 for(const q of [90,98,108])assert.deepEqual(newBay(makeInput(q)),oldBay(makeInput(q)));
});
const compile=(s,held=false)=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts',s.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},()=>held,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts);
const covers=['#6a888c','#c08067','#647a9d','#a99978','#9c837e'];
function run(fn,e){
 const info={tenant:e.tenant,kind:1,variant:1,wood:'#856449',color:e.tenant.tone,staff:91,id:'scope',name:'匿名虚构玩具',address:'虚拟陈列房',mirror:1};
 const plan=suitePlan(e,info),{rows,k}=capture();
 const ctx={entry:e,k,v:{board:(_, ...a)=>rows.push(['board',...a])},block:(...a)=>rows.push(['block',...a]),spot:(x,z,t,fn,r)=>rows.push(['spot',x,z,t,typeof fn,r]),person:(...a)=>rows.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:()=>{throw Error('no transaction')}};
 fn(ctx,plan,info);return {rows,plan,info};
}
function shelfCases(plan,info){
 const all=[];
 for(const {x,z,side:s} of plan.zones.filter(a=>a.type==='shop'))for(let i=0;i<3;i++){
  const ax=x+s*.36,az=z+(i-1)*1.65,sku=info.tenant.items[i].id;
  for(let j=0;j<4;j++)for(let l=-2;l<=2;l++){
   const w=az+l*.27,c=(l+j)%2?info.tenant.tone:covers[(i+j+l+info.variant+5)%5];
   all.push({ax,w,s,j,l,c,sku,old:['ball',ax,.16+j*.54+.11,w,.24,.24,.24,c]});
  }
 }
 return all;
}
function display(v,tenant){const d=capture();toyShelfStock(d.k,v.ax,v.w,v.s,v.j,v.l,v.c,v.sku,tenant.tone);return d.rows}
test('all nine complete room emitter streams differ only in the actual 120 old sphere slots',()=>{
 const before=compile(original),after=compile(source);
 for(let code=99;code<=107;code++){
  const e=entryFor(code),a=run(before,e),b=run(after,e),targets=shelfCases(a.plan,a.info);assert.equal(targets.length,120);
  const map=new Map();
  for(const t of targets){
   const k=JSON.stringify(t.old),matches=a.rows.map((r,i)=>JSON.stringify(r)===k?i:-1).filter(i=>i>=0);assert.equal(matches.length,1);assert(!map.has(matches[0]));map.set(matches[0],display(t,e.tenant));
  }
  assert.deepEqual(b.rows,a.rows.flatMap((r,i)=>map.get(i)??[r]));
  assert.deepEqual(a.rows.filter(r=>['board','block','spot','person'].includes(r[0])),b.rows.filter(r=>['board','block','spot','person'].includes(r[0])));
 }
 const t=retailRecipe(100);for(const e of [entryFor(90),entryFor(98),entryFor(108),{...entryFor(100),generated:false},{...entryFor(100),facility:{}},{...entryFor(100),spec:'named'},entryFor(100,{...t,front:2})])assert.deepEqual(run(after,e),run(before,e));
 assert.deepEqual(run(compile(source,true),entryFor(100)),run(compile(original,true),entryFor(100)));
 for(let code=99;code<=107;code++){
  const t=retailRecipe(code),input=makeInput(code,t),excluded=[
   oldBay(input),bayFactory(factorySource,new Map([[code,{}]]))(input),
   newBay(makeInput(code,t,{0:code,8:'synthetic-name',13:1})),
   newBay(makeInput(code,t,{0:code,8:'synthetic-name',11:true,13:1}))
  ];
  for(const e of excluded){assert(!Object.hasOwn(e,'genericToyDisplayQualified'));assert.deepEqual(run(after,e),run(before,e));}
 }
 const stock=t.items.map((item,i)=>item.id==='play-2'?{...item,id:'play-0'}:item),mut={...t,items:stock};
 assert(mut.items.length===3&&new Set(mut.items.map(p=>p.id)).size===3);
 const e=entryFor(100,mut),a=run(before,e),b=run(after,e);assert(a.info.tenant===mut&&b.info.tenant===mut);
 assert(shelfCases(a.plan,a.info).every(v=>display(v,mut).length===3));
});
test('actual Float32 fit and same-stock emission across both faces, all shelves and both stock types',()=>{
 const m={unit:new T.BoxGeometry(1,1,1),ball:new T.SphereGeometry(.5,10,6),shape:new T.MeshStandardMaterial()};
 const M=new T.Matrix4(),V=new T.Vector3(),pose=new T.Object3D();
 function bounds(r){
  const [kind,x,y,z,w,h,d,c,yaw=0]=r,g=kind==='box'?m.unit:m.ball;
  pose.position.set(x,y,z);pose.rotation.set(0,yaw,0,'YXZ');pose.scale.set(w,h,d);pose.updateMatrix();M.fromArray(new Float32Array(pose.matrix.elements));
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],a=g.attributes.position;
  for(let i=0;i<a.count;i++){V.fromBufferAttribute(a,i).applyMatrix4(M);for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],V.getComponent(j));hi[j]=Math.max(hi[j],V.getComponent(j));}}
  return {lo,hi};
 }
 for(const code of [99,100,107]){
  const e=entryFor(code),a=run(compile(original),e),targets=shelfCases(a.plan,a.info),root=new T.Group(),k=landmarkKit(T,m,root,()=>0);
  let emitted=0,hero=0;
  for(const v of targets){
   const r=display(v,e.tenant),b=r.map(bounds),x=v.ax,z=v.w,top=.10+v.j*.54+.059/2,next=v.j===3?Math.min(1.88,e.tenant.front%3===1?1.92-.095/2:1.88):.10+(v.j+1)*.54-.059/2;
   const lo=[0,1,2].map(j=>Math.min(...b.map(p=>p.lo[j]))),hi=[0,1,2].map(j=>Math.max(...b.map(p=>p.hi[j])));
   assert(top-lo[1]>0&&top-lo[1]<.001&&hi[1]<next&&lo[2]>z-.135&&hi[2]<z+.135);
   assert(.339-v.s*(v.s>0?hi[0]-x:lo[0]-x)>0&&.39-(-v.s)*(v.s>0?lo[0]-x:hi[0]-x)>0);
   if(v.sku==='play-2'&&v.j===2&&v.l===0){hero++;assert.equal(r.length,16);assert.equal(r.filter(p=>p[0]==='ball').length,8)}
   else {assert.equal(r.length,3);const overlap=(a,b)=>Math.min(a.hi[0],b.hi[0])-Math.max(a.lo[0],b.lo[0]);assert(overlap(b[0],b[1])>0&&overlap(b[1],b[2])>0)}
   for(const [kind,...args]of r)k[kind](...args);emitted+=r.length;
  }
  k.finish();const car=e.tenant.items.some(q=>q.id==='play-2');assert.equal(hero,car?2:0);assert.equal(emitted,car?386:360);
  let triangles=0,bytes=0;for(const o of root.children){assert(o.isInstancedMesh&&o.material===m.shape&&(o.geometry===m.unit||o.geometry===m.ball));assert(o.castShadow&&o.receiveShadow);triangles+=o.geometry.index.count/3*o.count;bytes+=o.instanceMatrix.array.byteLength+o.instanceColor.array.byteLength;}
  assert.equal(root.children.length,car?2:1);assert.equal(triangles,car?6040:4320);assert.equal(bytes,car?29336:27360);
  for(const o of root.children)o.dispose();
 }
});
