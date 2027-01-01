import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readBeforeModelPaint as readFileSync} from './generic-model-paint-legacy-inverse.mjs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {beveragePriceboardPredecessor,beveragePredecessor} from './generic-beverage-legacy-inverse.mjs';
import {retailRecipe,goods} from '../src/commerce/tenants.js';
import {suitePlan} from '../src/buildings/building-plan.js';
import {printBoard} from '../src/landmarks/landmark-kit.js';
import {packageDisplay,bakeryLoaf} from '../src/commerce/shop-layout.js';
import {mealTray} from '../src/commerce/meal-service.js';
import {toyParts} from '../src/gameplay/toy-models.js';
import {fashionRack} from '../src/buildings/facility-parts.js';
import {stockHanger} from '../src/buildings/home-furniture.js';

const D=fileURLToPath(new URL('../',import.meta.url)),read=p=>readFileSync(D+p,'utf8'),SHA=s=>createHash('sha256').update(s).digest('hex');
const rp='src/buildings/room-furniture.js',fp='src/buildings/building-life.js',room=read(rp),factory=read(fp),oldRoom=beveragePriceboardPredecessor(rp,room),oldFactory=beveragePriceboardPredecessor(fp,factory);
const brands=Array.from({length:18},(_,i)=>18+i),donor=new Set([19,20,21,22,23,24,25,26,27,28,34]);
const input=(brand,shop=retailRecipe(brand),row={0:brand,1:20,2:30,11:true,13:1},pos=[0,0,0,4])=>({row,pos,index:0,shop,seed:brand,anchor:[0,0]});
const infoFor=(e,variant=0)=>({tenant:e.tenant,kind:e.kind,variant,wood:'#856449',color:e.tenant.tone,staff:91+variant,id:'anonymous-price-shelf',name:'匿名虚拟陈列房',address:'虚拟陈列',mirror:variant%2?-1:1});
export function factoryOf(src,facilities=new Map(),held=()=>false){const a=src.indexOf('function shopAddress('),b=src.indexOf('// The stock photo sheet',a);assert(a>=0&&b>a);return new Function('facilities','palette','precinct','heldPlot','retailRecipe','goods',src.slice(a,b)+'return shopBay;')(facilities,['fictional'],()=>({id:0}),held,retailRecipe,goods);}
const beforeBay=factoryOf(oldFactory),afterBay=factoryOf(factory);
function local(held=()=>false){const a=room.indexOf('// Additional fixed priceboard eligibility'),b=room.indexOf('// Only the two original middle-centre soup samples',a);assert(a>=0&&b>a);return new Function('heldPlot','retailRecipe','catalogueGoods','printBoard',room.slice(a,b)+'\nreturn {genericDailyPriceboard,genericOtherPriceboard,genericBeveragePriceboard,dailyPriceCache,dailyPriceboard};')(held,retailRecipe,goods,printBoard);}
const {genericDailyPriceboard,genericOtherPriceboard,genericBeveragePriceboard,dailyPriceCache,dailyPriceboard}=local();
const compile=(src,held=()=>false)=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf','printBoard','mealTray','catalogueGoods',src.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},held,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf,printBoard,mealTray,goods);
const before=compile(oldRoom),after=compile(room);
const origDoc=Object.getOwnPropertyDescriptor(globalThis,'document');const fonts=f=>Object.defineProperty(globalThis,'document',{configurable:true,value:{fonts:f}}),restore=()=>origDoc?Object.defineProperty(globalThis,'document',origDoc):delete globalThis.document;
function fakeKit({unsupported=false,reject=false,throwBefore=false,throwAfter=false}={}){
 const panel={},root={children:[]},events=[],owned=new Set(),primitives=[];
 function place(x,y,z,w,h,source,role){const mesh={geometry:panel,position:[x,y,z],w,h,material:{map:{source}},role};root.children.push(mesh);return mesh;}
 function paint(x,y,z,w,h,role){const source={isTextureSource:!unsupported,version:1,dataReady:true,data:{width:384,height:Math.max(128,Math.round(384*h/w)),getContext(){return {}}}};owned.add(source);events.push([role,x,y,z,w,h]);return place(x,y,z,w,h,source,role);}
 const k={...Object.fromEntries(['box','ball','cyl','rod','leaves','prop'].map(n=>[n,(...a)=>primitives.push([n,...a])])),face(x,y,z,w,h,draw,angle,lit,res,capture){assert.equal(typeof draw,'function');assert.deepEqual([angle,lit,res,capture],[0,true,384,true]);paint(x,y,z,w,h,'capture');},
 staticFaceFromSource(x,y,z,w,h,source,angle,lit,res){assert.deepEqual([angle,lit,res],[0,true,384]);if(reject||!owned.has(source)){events.push(['denied']);return false;}if(throwBefore)throw Error('before-mount');events.push(['share',x,y,z,w,h]);place(x,y,z,w,h,source,'share');if(throwAfter)throw Error('after-mount');return true;}};
 const v={root,materials:{panel},board(k2,x,y,z,w,h,title,sub,tag,color){assert.equal(k2,k);const mesh=paint(x,y,z,w,h,'original');mesh.text=[title,sub,tag,color];}};
 return {k,v,events,primitives};
}
const counts=f=>{const a=f.v.root.children;return {mesh:new Set(a).size,material:new Set(a.map(o=>o.material)).size,texture:new Set(a.map(o=>o.material.map)).size,source:new Set(a.map(o=>o.material.map.source)).size,capture:f.events.filter(x=>x[0]==='capture').length,share:f.events.filter(x=>x[0]==='share').length,original:f.events.filter(x=>x[0]==='original').length};};
function six(f,brand,change=()=>{}){const e=afterBay(input(brand)),i=infoFor(e),p=suitePlan(e,i),cache=dailyPriceCache(f.k,f.v,e,i,p);for(let side=0;side<2;side++){if(side)change(cache,f);for(let j=0;j<3;j++)dailyPriceboard(f.k,f.v,cache,side+1,j,e.tenant.items[j],i.color);}return counts(f);}
function emit(fn,e,variant,flags={},modify=()=>{}){const f=fakeKit(flags),info=infoFor(e,variant),plan=suitePlan(e,info),callbacks=[],checkouts=[],rest=[];modify(plan,info);const rng=Math.random;let random=0;Math.random=()=>{random++;return .5;};try{
 fn({entry:e,k:f.k,v:f.v,block:(...a)=>rest.push(['block',...a]),spot:(x,z,t,cb,r)=>{rest.push(['spot',x,z,t,typeof cb,r]);callbacks.push({t,cb});},person:(...a)=>rest.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:t=>checkouts.push(t)},plan,info);
 }finally{Math.random=rng;}for(const {t,cb} of callbacks)if(t.endsWith(' · 选购'))cb();return {f,plan,info,rest,checkouts,random,counts:counts(f)};}
const boardMeta=f=>f.v.root.children.map(o=>[o.position,o.w,o.h]);

if(process.argv[1]===fileURLToPath(import.meta.url)){
 test('three exact latest product edits, all former accepted source/tests left exact by strict inverses',()=>{
  assert.equal(SHA(oldRoom),'f9b27ce9e651919e00a6740ec7ceeda10890c0a7200f5d652a9b54b02f7a4b4b');assert.equal(SHA(oldFactory),'706d9d0acfa7ab4e56b3317135abe96083ce62fac16fb14d3183725a55214926');
  for(const [p,cur,old] of [[rp,room,oldRoom],[fp,factory,oldFactory]]){assert.equal(beveragePriceboardPredecessor(p,old),old);assert.throws(()=>beveragePriceboardPredecessor(p,cur+'\n'));assert.throws(()=>beveragePriceboardPredecessor(p,old+'\n'));assert.throws(()=>beveragePriceboardPredecessor(p,cur.replace('genericBeveragePriceboardQualified','fakeBeveragePriceboardQualified')));const earlier=beveragePredecessor(p,old);assert.equal(beveragePredecessor(p,cur),earlier);assert.equal(beveragePredecessor(p,earlier),earlier);}
  const adapter=read('tests/generic-beverage-legacy-inverse.mjs'),start=adapter.indexOf('// Later fixed shelf priceboard batch:'),end=adapter.indexOf('export function beveragePredecessor(',start);assert(start>=0&&end>start);const stripped=(adapter.slice(0,start)+adapter.slice(end)).replace(' text=beveragePriceboardPredecessor(path,text);\n assert.equal(SHA(text),d.afterSHA,key+\' beverage candidate\');',' assert.equal(digest,d.afterSHA,key+\' beverage candidate\');');assert.equal(SHA(stripped),'483c6f58cdb27777e48d06c8c3113ab5a3a7903e9ee2376d048bfd6584baf119');
  const previous=read('tests/test_generic_beverage_sample_display.mjs').replace("import {readBeforeBeveragePriceboard as readFileSync} from './generic-beverage-legacy-inverse.mjs';","import {readFileSync} from 'node:fs';");assert.equal(SHA(previous),'0617cb099c7e194e53784a7c4ca0cb26cc5d81ff0b27b6dfe252a9574842efa2');
 });
 test('18 canonical recipes, actual production marker is independent from the accepted donor marker and rejects ineligible mothers and consumers',()=>{
  let pos=0,withoutDonor=0;const faces=new Set(),skus=new Set();
  for(const brand of brands){const t=retailRecipe(brand),x=input(brand),e=afterBay(x),i=infoFor(e),p=suitePlan(e,i),old=beforeBay(x);assert.equal(t.items.length,3);assert(t.items.every(item=>goods.get(item.id)===item));assert.equal(e.genericBeveragePriceboardQualified,true);assert(genericBeveragePriceboard(e,i,p));assert(!genericDailyPriceboard(e,i,p));assert(!genericOtherPriceboard(e,i,p));const {genericBeveragePriceboardQualified,...rest}=e;assert.deepEqual(rest,old);assert.equal(Object.hasOwn(e,'genericBeverageSampleQualified'),donor.has(brand));assert.equal(t.items.some(q=>q.id===(brand<27?'tea-0':'coffee-1')),donor.has(brand));if(!donor.has(brand))withoutDonor++;pos++;faces.add(t.front%3);t.items.forEach(q=>skus.add(q.id));assert(afterBay(input(brand,t,{0:brand,arcade:true,13:1})).genericBeveragePriceboardQualified===true);
   for(const bad of [{...x,row:{...x.row,8:'fictional named'}},{...x,row:{...x.row,10:'fictional spec'}},{...x,row:{...x.row,11:false}},{...x,row:{...x.row,1:NaN}},{...x,row:{...x.row,0:undefined}},{...x,pos:[0,0,0,0]},{...x,pos:[0,0,0,NaN]},{...x,shop:{...t}}])assert.deepEqual(afterBay(bad),beforeBay(bad));
   assert.deepEqual(factoryOf(factory,new Map([[brand,true]]))(x),factoryOf(oldFactory,new Map([[brand,true]]))(x));for(const held of [(...a)=>a.length===4,(x,z)=>x===20&&z===30,()=>true])assert.deepEqual(factoryOf(factory,new Map(),held)(x),factoryOf(oldFactory,new Map(),held)(x));
   for(const bad of [rest,{...e,genericBeveragePriceboardQualified:'true'},{...e,parent:NaN},{...e,bay:false},{...e,generated:false},{...e,storeDoor:false},{...e,kind:0},{...e,width:0},{...e,x:NaN},{...e,facility:{}},{...e,spec:'fictional spec'},{...e,tenant:{...t}}])assert(!genericBeveragePriceboard(bad,infoFor(bad),p));
   for(const inf of [{...i,tenant:{...t}},{...i,decor:{}},{...i,program:{}},{...i,plan:{}},{...i,color:null}])assert(!genericBeveragePriceboard(e,inf,p));assert(!genericBeveragePriceboard(e,i,{zones:p.zones.filter(z=>z.type!=='shop')}));assert(!genericBeveragePriceboard(e,i,{}));assert(!local(()=>true).genericBeveragePriceboard(e,i,p));
  }assert.equal(pos,18);assert.equal(withoutDonor,7);assert.equal(faces.size,3);assert.equal(skus.size,10);
  for(const c of [0,8,9,17,36,44,45,54,63,72,80,81,88,99,107])assert.deepEqual(afterBay(input(c)),beforeBay(input(c)));
 });
 test('existing font and source gates, same owner pairing, descriptor and actual no-duplicate failure paths',()=>{try{
  fonts({status:'loaded',size:0});for(const brand of brands)assert.deepEqual(six(fakeKit(),brand),{mesh:6,material:6,texture:6,source:3,capture:3,share:3,original:0});
  for(const f of [undefined,{status:'loading',size:0},{status:'loaded',size:1}]){fonts(f);for(const brand of [19,29])assert.deepEqual(six(fakeKit(),brand),{mesh:6,material:6,texture:6,source:6,capture:0,share:0,original:6});}
  for(const change of [()=>fonts({status:'loaded',size:0}),()=>{document.fonts.status='loading'},()=>{document.fonts.size=1},(cache,f)=>{f.v.root.children[0].material.map.source.version=2},(cache,f)=>{f.v.root.children[0].material.map.source.data.width=383}]){fonts({status:'loaded',size:0});const x=six(fakeKit(),29,change);assert.equal(x.source,6);assert.equal(x.share,0);assert.equal(x.mesh,6);}
  fonts({status:'loaded',size:0});for(const flags of [{unsupported:true},{reject:true},{throwBefore:true}]){const x=six(fakeKit(flags),19);assert.equal(x.source,6);assert.equal(x.share,0);assert.equal(x.mesh,6);}
  const f=fakeKit({throwAfter:true}),e=afterBay(input(29)),i=infoFor(e),p=suitePlan(e,i),cache=dailyPriceCache(f.k,f.v,e,i,p),q=e.tenant.items[0];dailyPriceboard(f.k,f.v,cache,1,1,q,i.color);assert.throws(()=>dailyPriceboard(f.k,f.v,cache,-1,1,q,i.color),/after-mount/);assert.equal(f.v.root.children.length,2);assert.equal(counts(f).original,0);
  const g=fakeKit(),c=dailyPriceCache(g.k,g.v,e,i,p);dailyPriceboard(g.k,g.v,c,1,1,q,i.color);dailyPriceboard(g.k,g.v,c,-1,1,q,'#000000');assert.equal(counts(g).share,0);assert.equal(counts(g).source,2);
  const r=fakeKit(),s=fakeKit();six(r,19);six(s,19);assert(r.v.root.children.every(x=>!s.v.root.children.some(y=>x.material.map.source===y.material.map.source)));
 }finally{restore()}});
 test('all 18 recipes x 4 variants retain real old shelf/body/reception/other board placements and business, with 6 shelf→3 Source only',()=>{try{
  for(const brand of brands)for(let variant=0;variant<4;variant++){
   fonts({status:'loaded',size:0});const e=afterBay(input(brand)),a=emit(before,e,variant),b=emit(after,e,variant);assert.equal(a.counts.mesh,11);assert.equal(a.counts.source,11);assert.equal(b.counts.mesh,11);assert.equal(b.counts.material,11);assert.equal(b.counts.texture,11);assert.equal(b.counts.source,8);assert.equal(b.counts.capture,3);assert.equal(b.counts.share,3);assert.equal(b.counts.original,5);
   assert.deepEqual(boardMeta(b.f),boardMeta(a.f));assert.deepEqual(b.f.primitives,a.f.primitives);assert.deepEqual(b.rest,a.rest);assert.deepEqual(b.plan,a.plan);assert.deepEqual(b.info,a.info);assert.deepEqual(b.checkouts,a.checkouts);assert.equal(b.checkouts.length,6);assert.equal(a.random,b.random);
   const originals=b.f.v.root.children.filter(o=>o.role==='original');assert.deepEqual(originals.map(o=>[o.position,o.text]),a.f.v.root.children.filter(o=>!(o.position[1]===1.50&&o.w===.74&&o.h===.36)).map(o=>[o.position,o.text]));
   const shelf=b.f.v.root.children.filter(o=>o.position[1]===1.50&&o.w===.74&&o.h===.36);assert.equal(shelf.length,6);for(let j=0;j<3;j++)assert.equal(shelf[j].material.map.source,shelf[j+3].material.map.source);
   const {genericBeveragePriceboardQualified,...missing}=e,neg=emit(after,missing,variant);assert.deepEqual(neg.counts,a.counts);assert.deepEqual(boardMeta(neg.f),boardMeta(a.f));assert.deepEqual(neg.f.primitives,a.f.primitives);
   fonts({status:'loaded',size:1});const fall=emit(after,e,variant);assert.deepEqual(fall.counts,a.counts);assert.deepEqual(boardMeta(fall.f),boardMeta(a.f));assert.deepEqual(fall.f.primitives,a.f.primitives);
  }
 }finally{restore()}});
}
