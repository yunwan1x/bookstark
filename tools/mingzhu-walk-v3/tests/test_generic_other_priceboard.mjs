import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync as labelsRawReadFileSync} from './generic-food-soup-legacy-inverse.mjs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {retailRecipe} from '../src/commerce/tenants.js';
import {suitePlan} from '../src/buildings/building-plan.js';
import {printBoard} from '../src/landmarks/landmark-kit.js';
import {packageDisplay,bakeryLoaf} from '../src/commerce/shop-layout.js';
import {toyParts} from '../src/gameplay/toy-models.js';
import {fashionRack} from '../src/buildings/facility-parts.js';
import {stockHanger} from '../src/buildings/home-furniture.js';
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

const D=fileURLToPath(new URL('../',import.meta.url)),read=p=>rawReadFileSync(D+p,'utf8');
const SHA=s=>createHash('sha256').update(s).digest('hex');
const locked={"src/buildings/building-life.js": "ba85be58016ed8d4b0f7afd41b98908583d98f1a5423b1e1c6deb7aef2065383", "src/buildings/room-furniture.js": "1f25c5b371a3fe77f18fb0e48cada1a612567f312fb31f103d9d0958d19b862a", "tests/test_generic_toy_display.mjs": "10d7665cfa90eec35d9a284cfea19f5420a093e4d21c6896b8826652b948c156", "tests/test_generic_bakery_display.mjs": "d553141553e2b11d88636ffbabb16fe2a48dbca8e964b036a2ce4b5691c1cb59", "tests/test_generic_sport_display.mjs": "cb089ade271e8bec75dd27483be90bf67c7b760ebcb4f3c7eac2d40d4c50625f", "tests/test_generic_daily_priceboard.mjs": "3b6ff6e4a422109deaea9e862c2b878cdf05e48b8b7706e3137d79ba74e399b0"};
test('whole preceding six files exact after only the four-family delta is inverted',()=>{
 for(const [p,h] of Object.entries(locked)){
  const s=otherOnlyInverse(p,read(p));assert.equal(SHA(s),h,p);
  if(process.env.MZ_OTHER_PRICE_BASE)assert.equal(s,execFileSync('git',['show',process.env.MZ_OTHER_PRICE_BASE+':tools/mingzhu-walk-v3/'+p],{cwd:D,encoding:'utf8'}),p);
 }
});
const block=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j)};
const room=read('src/buildings/room-furniture.js'),factory=read('src/buildings/building-life.js'),oldRoom=otherOnlyInverse('src/buildings/room-furniture.js',room),oldFactory=otherOnlyInverse('src/buildings/building-life.js',factory);
const helpers=block(room,'// Additional fixed priceboard eligibility.','// Stock sports packages replace only');
const local=(held=()=>false)=>new Function('heldPlot','retailRecipe','printBoard',helpers+'return {genericDailyPriceboard,genericOtherPriceboard,dailyPriceCache,dailyPriceboard};')(held,retailRecipe,printBoard);
const {genericDailyPriceboard,genericOtherPriceboard,dailyPriceCache,dailyPriceboard}=local();
const factoryFn=(s,facilities=new Map(),held=()=>false)=>new Function('facilities','palette','precinct','heldPlot','retailRecipe',block(s,'function shopAddress(','// The stock photo sheet')+'return shopBay;')(facilities,['fictional'],()=>({id:0}),held,retailRecipe);
const input=(c,shop=retailRecipe(c),row={0:c,1:20,2:30,11:true,13:1},pos=[0,0,0,4])=>({row,pos,index:0,shop,seed:c,anchor:[0,0]});
const priorBay=factoryFn(oldFactory),nextBay=factoryFn(factory);
const infoFor=e=>({tenant:e.tenant,kind:1,variant:1,wood:'#856449',color:e.tenant.tone,staff:91,id:'scope',name:'匿名虚构陈列',address:'虚拟陈列房',mirror:1});
const families={books:[36,44,'book',[1,2,3,4,5]],craft:[54,62,'box',[0,1,3,4]],sport:[63,71,'ball',[1,2,3,4,5]],tech:[72,80,'box',[0,1,2,3,5]]};
const codes=Object.values(families).flatMap(([a,b])=>Array.from({length:b-a+1},(_,i)=>a+i));
test('36 actual recipes, strict exact category and mother flag, all rejected cases and existing daily/sport flags preserved',()=>{
 for(const c of codes){
  const t=retailRecipe(c),b=input(c),e=nextBay(b),i=infoFor(e),plan=suitePlan(e,i);
  assert.equal(t.display,families[t.category][2]);assert(families[t.category][3].includes(t.front));assert(e.genericOtherPriceboardQualified===true);assert(genericOtherPriceboard(e,i,plan));
  const {genericOtherPriceboardQualified,...same}=e;assert.deepEqual(same,priorBay(b));
  assert(nextBay(input(c,t,{0:c,arcade:true,13:1})).genericOtherPriceboardQualified===true);
  for(const bad of [input(c,{...t}),input(c,t,{...b.row,8:'synthetic named'}),input(c,t,{...b.row,10:'synthetic spec'}),input(c,t,{...b.row,11:false}),input(c,t,{...b.row,1:NaN}),input(c,t,{...b.row,0:undefined}),input(c,t,b.row,[0,0,0,0])])assert.deepEqual(nextBay(bad),priorBay(bad));
  assert.deepEqual(factoryFn(factory,new Map([[c,true]]))(b),factoryFn(oldFactory,new Map([[c,true]]))(b));
  for(const held of [(...a)=>a.length===4,(x,z)=>x===20&&z===30,()=>true])assert.deepEqual(factoryFn(factory,new Map(),held)(b),factoryFn(oldFactory,new Map(),held)(b));
  for(const n of [same,{...e,genericOtherPriceboardQualified:'true'},{...e,parent:NaN},{...e,width:0},{...e,facility:{}},{...e,spec:'named'},{...e,generated:false},{...e,tenant:{...t}}])assert(!genericOtherPriceboard(n,infoFor(n),plan));
  assert(!genericOtherPriceboard(e,{...i,decor:{}},plan));assert(!genericOtherPriceboard(e,{...i,program:{}},plan));assert(!local(()=>true).genericOtherPriceboard(e,i,plan));
  assert(!genericDailyPriceboard(e,i,plan));
 }
 for(const c of [0,1,2,3,4,5,6,7,8,9,17,18,26,27,35,45,53,81,89,90,98,99,107])assert.deepEqual(nextBay(input(c)),priorBay(input(c)));
});
// Instrument actual new control flow. These mocks are not browser font or
// actual resource proof: genuine Native and independent GL witness separately.
const priorDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
const setFonts=f=>Object.defineProperty(globalThis,'document',{configurable:true,value:{fonts:f}});
const restore=()=>{if(priorDocument)Object.defineProperty(globalThis,'document',priorDocument);else delete globalThis.document};
function fakeKit({unsupported=false,reject=false,throwBefore=false}={}){
 const panel={},root={children:[]},calls={paint:0,share:0,old:0,fail:0},owned=new Set();
 function place(x,y,z,w,h,source){root.children.push({geometry:panel,position:[x,y,z],w,h,material:{map:{source}}});}
 function paint(x,y,z,w,h){calls.paint++;const source={isTextureSource:!unsupported,version:1,dataReady:true,data:{width:384,height:187,getContext(){return {}}}};owned.add(source);place(x,y,z,w,h,source)}
 const k={face(x,y,z,w,h,draw,angle,lit,res,capture){assert.equal(typeof draw,'function');assert.deepEqual([angle,lit,res,capture],[0,true,384,true]);paint(x,y,z,w,h);},
 staticFaceFromSource(x,y,z,w,h,source,angle,lit,res){assert.deepEqual([angle,lit,res],[0,true,384]);if(reject||!owned.has(source)){calls.fail++;return false}if(throwBefore){calls.fail++;throw Error('synthetic pre-mount rejection')}calls.share++;place(x,y,z,w,h,source);return true}};
 const v={root,materials:{panel},board(k2,x,y,z,w,h,title,sub,tag,color){assert.equal(k2,k);calls.old++;paint(x,y,z,w,h);}};
 return {k,v,calls};
}
function six(f,change=()=>{},code=74){const e=nextBay(input(code)),i=infoFor(e),plan=suitePlan(e,i),cache=dailyPriceCache(f.k,f.v,e,i,plan);
 for(let side=0;side<2;side++){if(side===1)change(cache);for(let j=0;j<3;j++)dailyPriceboard(f.k,f.v,cache,side+1,j,e.tenant.items[j],i.color)}
 return {src:new Set(f.v.root.children.map(o=>o.material.map.source)).size,mesh:new Set(f.v.root.children).size,mat:new Set(f.v.root.children.map(o=>o.material)).size,tex:new Set(f.v.root.children.map(o=>o.material.map)).size,calls:f.calls};}
test('same synchronous font identity and exact descriptor select three original paints and three source placements, independent peer objects',()=>{
 try{setFonts({status:'loaded',size:0});for(const code of codes)assert.deepEqual(six(fakeKit(),()=>{},code),{src:3,mesh:6,mat:6,tex:6,calls:{paint:3,share:3,old:0,fail:0}});}finally{restore()}
});
test('unsupported/late fonts and identity/descriptor changes, source rejection and other owners fail closed',()=>{
 try{
  for(const fonts of [undefined,{status:'loading',size:0},{status:'loaded',size:1}]){setFonts(fonts);const x=six(fakeKit());assert.equal(x.src,6);assert.equal(x.calls.old,6)}
  for(const change of [()=>setFonts({status:'loaded',size:0}),()=>{document.fonts.status='loading'},()=>{document.fonts.size=1}]){
   setFonts({status:'loaded',size:0});const x=six(fakeKit(),change);assert.equal(x.src,6);assert.equal(x.calls.share,0);assert.equal(x.calls.old,3);
  }
  setFonts({status:'loaded',size:0});
  for(const flags of [{unsupported:true},{reject:true},{throwBefore:true}]){const x=six(fakeKit(flags));assert.equal(x.src,6);assert.equal(x.calls.share,0);}
  const f=fakeKit(),e=nextBay(input(74)),i=infoFor(e),cache=dailyPriceCache(f.k,f.v,e,i,suitePlan(e,i)),p=e.tenant.items[0];
  dailyPriceboard(f.k,f.v,cache,1,1,p,i.color);dailyPriceboard(f.k,f.v,cache,-1,1,p,'#000000');assert.equal(f.calls.share,0);assert.equal(f.calls.old,1);
  const a=fakeKit(),b=fakeKit();six(a);six(b);assert(a.v.root.children.every(x=>!b.v.root.children.some(y=>x.material.map.source===y.material.map.source)));
 }finally{restore()}
});
const capture=()=>{const rows=[];return {rows,k:Object.fromEntries(['box','ball','cyl','rod','leaves','prop','face'].map(n=>[n,(...a)=>rows.push([n,...a])]))}};
const compile=s=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf','printBoard',s.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},()=>false,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf,printBoard);
const before=compile(oldRoom),after=compile(room);
function trace(fn,e){
 const info=infoFor(e),plan=suitePlan(e,info),{rows,k}=capture();
 fn({entry:e,k,v:{board:(_, ...a)=>rows.push(['board',...a])},block:(...a)=>rows.push(['block',...a]),spot:(x,z,t,fn,r)=>rows.push(['spot',x,z,t,typeof fn,r]),person:(...a)=>rows.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:()=>{throw Error('no transaction')}},plan,info);return {rows,info,plan};
}
test('all 36 additional complete actual recipe emitter streams and other accepted categories remain identical in unavailable cache/font fallback',()=>{
 for(const c of [...codes,0,4,9,13,99,100]){
  const e=nextBay(input(c));const a=trace(before,e),b=trace(after,e);assert.deepEqual(a,b);
  if(codes.includes(c)||c<9)assert.equal(a.rows.filter(x=>x[0]==='board'&&x[2]===1.50&&x[4]===.74&&x[5]===.36).length,6);
 }
});
