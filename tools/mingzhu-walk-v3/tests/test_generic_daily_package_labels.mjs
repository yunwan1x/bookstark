import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from './generic-food-soup-legacy-inverse.mjs';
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

const D=fileURLToPath(new URL('../',import.meta.url)),read=p=>readFileSync(D+p,'utf8');
const SHA=s=>createHash('sha256').update(s).digest('hex');
const once=(s,a,b='')=>{assert.equal(s.split(a).length,2,a.slice(0,60));return s.replace(a,b)};
const block=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j)};
const inversePairs=[["// Reuse the existing package label proportions on the original shelf box.\n// Only its label callbacks are needed; the body has already been emitted.\nfunction dailyShelfPackageLabels(rows,x,y,z,side,tone,sku){\n const accent=covers[dailyPriceSKUs.indexOf(sku)];\n let line=false;\n packageDisplay(()=>{},(u,Y,v,w,h,c)=>{\n  const e=line?.006:.002,depth=line?.004:.006;\n  rows.push([x-side*(.225+e),y+Y-.59,z+u,depth,h,w,c]);\n  line=true;\n },0,0,.22,.32,.45,tone,false,accent);\n}\n\n// Furniture is placed in the coordinates of its room.","// Furniture is placed in the coordinates of its room."],[" const fixedDailyPriceboards=dailyPriceCache(k,v,entry,info,plan);\n const dailyPackageLabels=genericDailyPriceboard(entry,info,plan)?[]:null;\n"," const fixedDailyPriceboards=dailyPriceCache(k,v,entry,info,plan);\n"],["       else{\n        box(ax,y+.16,w,.45,.32,display==='book'?.13:.22,c);\n        if(dailyPackageLabels&&type==='shop'&&(j===1||j===2))\n         dailyShelfPackageLabels(dailyPackageLabels,ax,y,w,s,c,info.tenant.items[i].id);\n       }\n","       else box(ax,y+.16,w,.45,.32,display==='book'?.13:.22,c);\n"],[" }\n // Keep every original instance in its original order within the room kit.\n if(dailyPackageLabels)for(const row of dailyPackageLabels)box(...row);\n}\n\n// Small props share the room kit's batches."," }\n}\n\n// Small props share the room kit's batches."]];
const oldRoom=s=>inversePairs.reduce((v,[a,b])=>once(v,a,b),s);
const priorTests={"tests/test_generic_bakery_display.mjs": "e95d219de39c50c1954c6eba0c8223ebe732d8cc5cd012201e025725dfe909a9", "tests/test_generic_daily_priceboard.mjs": "03083fc50198a793a1aa9707ecd485d016ad080ab278dc0d688607c5014994ba", "tests/test_generic_other_priceboard.mjs": "1ec0823f56e99050f00f2579ef1a32c3c5a2c0d9c24ea871775326202b71ff4f", "tests/test_generic_sport_display.mjs": "6c2c9501a7dbdc3ad14e44f0945e54b8314d00218149868d1a352259fad142fd", "tests/test_generic_toy_display.mjs": "374332164fa8be8f8e524b4544ce98841a36d464a37b39e2a51f84593f592e2b"};
const oldTest=s=>{
 const a=s.indexOf("// A later daily-package label batch: restore only its exact new delta."),end='\n// End daily-package-label-only inverse adapter.\n',b=s.indexOf(end,a);assert(a>=0&&b>a);
 assert.equal(SHA(s.slice(a,b+end.length)),'3529f1f078853be2c39afc6858687036c8017f78fc84e2aff0a9036a98d297fa');
 return once(s.slice(0,a)+s.slice(b+end.length),"\nimport {readFileSync as labelsRawReadFileSync} from 'node:fs';\n","\nimport {readFileSync as rawReadFileSync} from 'node:fs';\n");
};
const room=read('src/buildings/room-furniture.js'),beforeSource=oldRoom(room),factory=read('src/buildings/building-life.js');
test('exact parent source inverse and all five prior test texts restored without weakening',()=>{
 assert.equal(SHA(beforeSource),'87a13825e2e522372356aa53dd0eb02acd3932665bd30c24121871406b7a9ef6');
 assert.equal(SHA(factory),'26fd526170daf97bf96733215851a6cf29294e6e9c74db97a35297002da09a72');
 for(const [p,h] of Object.entries(priorTests))assert.equal(SHA(oldTest(read(p))),h,p);
 if(process.env.MZ_DAILY_LABEL_BASE)for(const [p,s] of Object.entries({'src/buildings/room-furniture.js':beforeSource,'src/buildings/building-life.js':factory,...Object.fromEntries(Object.keys(priorTests).map(p=>[p,oldTest(read(p))]))}))
  assert.equal(s,execFileSync('git',['show',process.env.MZ_DAILY_LABEL_BASE+':tools/mingzhu-walk-v3/'+p],{cwd:D,encoding:'utf8'}),p);
});
const producer=(held=()=>false,facilities=new Map())=>new Function('facilities','palette','precinct','heldPlot','retailRecipe',block(factory,'function shopAddress(','// The stock photo sheet')+'return shopBay;')(facilities,['fictional'],()=>({id:0}),held,retailRecipe);
const input=(code,shop=retailRecipe(code),row={0:code,1:20,2:30,11:true,13:1},pos=[0,0,0,4])=>({row,pos,index:0,shop,seed:code,anchor:[0,0]});
const boardColors=['#6a888c','#c08067','#647a9d','#a99978','#9c837e'];
const compile=s=>new Function('facilityPart','facilityFinish','interiorParts','prop','climate','heldPlot','household','householdAt','fashionRack','stockHanger','packageDisplay','toyParts','retailRecipe','bakeryLoaf','printBoard',s.replace(/^import .*;\n/gm,'').replace('export function furnishSuite','function furnishSuite')+'return furnishSuite;')(()=>false,()=>{},()=>null,(k,...a)=>k.prop(...a),{},()=>false,()=>null,()=>null,fashionRack,stockHanger,packageDisplay,toyParts,retailRecipe,bakeryLoaf,printBoard);
const before=compile(beforeSource),after=compile(room);
const infoFor=(e,variant=1)=>({tenant:e.tenant,kind:1,variant,wood:'#856449',color:e.tenant.tone,staff:91,id:'scope',name:'匿名虚构日用品',address:'虚拟陈列房',mirror:1});
function trace(fn,e,variant=1){
 const info=infoFor(e,variant),plan=suitePlan(e,info),rows=[],k=Object.fromEntries(['box','ball','cyl','rod','leaves','prop','face'].map(n=>[n,(...a)=>rows.push([n,...a])]));
 fn({entry:e,k,v:{board:(_, ...a)=>rows.push(['board',...a])},block:(...a)=>rows.push(['block',...a]),spot:(x,z,t,fn,r)=>rows.push(['spot',x,z,t,typeof fn,r]),person:(...a)=>rows.push(['person',...a]),dispatch:{state:{cityLife:{goods:0}}},sit:()=>{},checkout:()=>{throw Error('no transaction')}},plan,info);return {rows,plan};
}
const selected=(p,e)=>p.zones.filter(z=>z.type==='shop').flatMap(z=>e.tenant.items.flatMap((item,i)=>[1,2].flatMap(j=>[-2,-1,0,1,2].flatMap(l=>{
 const x=z.x+z.side*.36,y=.16+j*.54,w=z.z+(i-1)*1.65+l*.27,accent=boardColors[Number(item.id.at(-1))];
 return [['box',x-z.side*(.225+.002),y+(.61+.32*.42)-.59,w,.006,.32*.56,.22*.69,'#eee8d4'],
         ['box',x-z.side*(.225+.006),y+(.585+.32*.76)-.59,w,.004,.013,.22*.59,accent]];
}))));
test('all nine exact daily recipes/4 variants keep complete prior emission prefix; 60 middle packages only, original 120 bodies and 6 boards',()=>{
 for(let code=0;code<9;code++)for(let variant=0;variant<4;variant++){
  const e=producer()(input(code));assert.equal(e.genericDailyPriceboardQualified,true);
  const a=trace(before,e,variant),b=trace(after,e,variant),expected=selected(a.plan,e);
  assert.equal(expected.length,120);assert.deepEqual(b.rows.slice(0,a.rows.length),a.rows);
  assert.deepEqual(b.rows.slice(a.rows.length),expected);
  assert.equal(a.rows.filter(r=>r[0]==='box'&&r[4]===.45&&r[5]===.32&&r[6]===.22).length,120);
  assert.equal(a.rows.filter(r=>r[0]==='board'&&r[2]===1.50&&r[4]===.74&&r[5]===.36).length,6);
  assert.deepEqual(b.plan,a.plan);
 }
});
test('strict guard: held, cloned recipe, wrong flag, named/facility and other recipe family; valid exclusions remain whole-old',()=>{
 const qualifier=(held=()=>false)=>new Function('heldPlot','retailRecipe',block(room,'const dailyPriceSKUs=','function dailyPriceFonts()')+'return genericDailyPriceboard;')(held,retailRecipe);
 for(let code=0;code<9;code++){
  const t=retailRecipe(code),e=producer()(input(code)),{genericDailyPriceboardQualified,...missing}=e,plan=suitePlan(e,infoFor(e));
  for(const n of [missing,{...e,genericDailyPriceboardQualified:'true'},{...e,parent:NaN},{...e,width:0},{...e,facility:{}},{...e,spec:'named'},{...e,generated:false},{...e,tenant:{...t}}])assert(!qualifier()(n,infoFor(n),plan));
  assert(!qualifier(()=>true)(e,infoFor(e),plan));assert(!qualifier()(e,{...infoFor(e),decor:{}},plan));assert(!qualifier()(e,{...infoFor(e),program:{}},plan));
  for(const n of [missing,{...e,genericDailyPriceboardQualified:'true'},{...e,tenant:{...t}},producer(()=>true)(input(code)),producer(()=>false,new Map([[code,true]]))(input(code))])assert.deepEqual(trace(after,n).rows,trace(before,n).rows);
 }
 for(const code of [9,13,18,27,35,36,39,44,45,53,54,57,62,63,65,71,72,74,80,81,89,90,95,98,99,100,107]){const e=producer()(input(code));assert.deepEqual(trace(after,e).rows,trace(before,e).rows,code);}
});
const f=Math.fround,bounds=r=>({min:[0,1,2].map(i=>f(r[i+1])-f(r[i+4])/2),max:[0,1,2].map(i=>f(r[i+1])+f(r[i+4])/2)});
const overlaps=(a,b)=>a.min.every((v,i)=>Math.min(a.max[i],b.max[i])-Math.max(v,b.min[i])>1e-7);
test('actual F32 new label main touches only own old body, accent touches its main, no old shelves/other packages or coplanar outward surface',()=>{
 for(let code=0;code<9;code++)for(let variant=0;variant<4;variant++){
  const e=producer()(input(code)),a=trace(before,e,variant),b=trace(after,e,variant),stock=a.rows.filter(r=>r[0]==='box'),labels=b.rows.slice(a.rows.length);
  const bodies=stock.filter(r=>r[4]===.45&&r[5]===.32&&r[6]===.22),rack=stock.filter(r=>r[4]===.78||r[4]===.81||r[4]===.05||r[4]===.08);
  for(let n=0;n<labels.length;n+=2){
   const [m,v]=labels.slice(n,n+2),main=bounds(m),accent=bounds(v),own=bodies.filter(r=>overlaps(bounds(r),main));
   assert.equal(own.length,1);assert(overlaps(main,accent));assert(!bodies.some(r=>overlaps(bounds(r),accent)));
   const ob=bounds(own[0]);for(const g of [main,accent]){for(const i of [1,2])assert(g.min[i]>=ob.min[i]-1e-7&&g.max[i]<=ob.max[i]+1e-7);assert(rack.every(r=>!overlaps(bounds(r),g)));}
   const direction=Math.sign(m[1]-own[0][1]),face=direction===1?'max':'min';
   assert(Math.abs(main[face][0]-ob[face][0])>.0049);assert(Math.abs(accent[face][0]-main[face][0])>.0029);
   for(let j=0;j<labels.length;j++)if(j!==n&&j!==n+1){assert(!overlaps(main,bounds(labels[j])));assert(!overlaps(accent,bounds(labels[j])));}
  }
 }
});
