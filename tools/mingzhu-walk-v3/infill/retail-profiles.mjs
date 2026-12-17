// Run against the final map, never from the live render loop.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {expandMap} from '../src/world/map-paths.js';
import {outerFootprints} from '../src/world/flight-city.js';
import {outerDoor} from '../src/world/outer-city.js';
import {heldPlot,installDistricts,quarter,roll} from '../src/world/district-mods.js';
import {assignFronts,encodeStore} from '../src/buildings/frontage-plan.js';
import {sectors,useGroups,brandsByType,goods,retailRecipe} from '../src/commerce/tenants.js';
import {prepareFacilities} from '../src/buildings/building-plan.js';

const asset=f=>readFileSync('release/assets/'+f);
const source=JSON.parse(asset('district.json'));
const {districts,outer}=expandMap(source,asset(source.pathFile)).infill;
installDistricts(districts);
globalThis.fetch=async()=>new Response(asset('hefei-air.bin'));
const air=await outerFootprints();
const {palette,arcades}=districts;
const rows=JSON.parse(asset('blocks.json')).concat(air.map((b,i)=>outerDoor(i,b,outer,palette)).filter(Boolean));
prepareFacilities(rows,districts.facilities);
const bays=assignFronts(rows,arcades,palette);
const zones=new Map(),names=new Map();
const offered=Object.fromEntries(Object.entries(useGroups).map(([key,ids])=>[key,ids.map(k=>{
 const id=sectors.indexOf(k);assert.ok(id>=0,k);return id;
})]));
const keys=new Set();
for(const b of bays){
 const [x,z,,,]=b.pos;
 const r=b.pos[3]*.5;
 b.original=b.shop;
 b.keep=!!b.row[10]||heldPlot(x-r,z-r,x+r,z+r)||(!b.row.arcade&&heldPlot(b.row[1],b.row[2]));
 const zone=quarter(x,z,palette[b.row[13]-1]).key;
 b.zone=zone;b.rank=roll(b.seed,'order',4294967296);
 keys.add(b.seed);
}
assert.equal(keys.size,bays.length);
const order=bays.slice().sort((a,b)=>Number(b.keep)-Number(a.keep)||a.rank-b.rank||a.seed-b.seed);
function resolve(b,local){
 if(b.keep)return 0;
 const options=offered[b.zone],k=roll(b.seed,'trade',options.length);
 const rowNames=names.get(b.row)??new Set();names.set(b.row,rowNames);
 let best=Infinity,code;
 // Prefer the local mix but avoid neighbours sharing a trade, name, or look.
 for(let j=0;j<Math.min(8,options.length);j++){
  const type=options[(k+j)%options.length];
  let cost=j*.4;
  const key=sectors[type];
  for(const [other,d] of local)if(other.shop.category===key)cost+=d<12?22:d<30?4:.18;
  if(cost>=best)continue;
  const start=roll(b.seed,'brand/'+type,9);
  for(let h=0;h<9;h++){
   const brand=(start+h)%9,name=brandsByType[type][brand];
   let score=cost+h*.025+(rowNames.has(name)?60:0);
   for(const [other,d] of local)if(other.shop.name===name)score+=d<25?200:37;
   if(score<best){best=score;code=type*9+brand;}
   if(score===cost+h*.025)break;
  }
 }
 b.shop=retailRecipe(code);rowNames.add(b.shop.name);
 return code+1;
}
let old=new Set(),same=new Set(),unlocked=new Set(),grid=new Map();
for(const b of order){
 const [x,z]=b.pos,i=Math.floor(x/100),j=Math.floor(z/100),cell=i*10000+j;
 const local=[];
 for(let m=i-1;m<=i+1;m++)for(let n=j-1;n<=j+1;n++)
  for(const a of grid.get(m*10000+n)??[]){
   const d=Math.hypot(a.pos[0]-x,a.pos[1]-z);
   if(d<=100)local.push([a,d]);
  }
 b.code=resolve(b,local);
 for(const [a,d] of local){
  if(a.original.name===b.original.name)old.add(a).add(b);
  if(a.shop.name===b.shop.name){
   same.add(a).add(b);if(!a.keep)unlocked.add(a);if(!b.keep)unlocked.add(b);
  }
 }
 if(!grid.has(cell))grid.set(cell,[]);
 grid.get(cell).push(b);
 zones.set(b.zone,(zones.get(b.zone)??0)+1);
}
const packed=bays.map(b=>encodeStore(b.code)).join('');
const check=assignFronts(rows,arcades,palette,packed);
for(const [i,b] of bays.entries()){
 const a=check[i];assert.equal(a.seed,b.seed);assert.equal(a.shop.name,b.shop.name);assert.equal(a.shop.category,b.shop.category);
 assert.ok(a.shop.items.every(item=>goods.get(item.id)===item));
 if(b.keep)assert.deepEqual(a.shop,b.original);
}
const count=fn=>new Set(bays.map(fn)).size;
const report={bays:bays.length,held:bays.filter(b=>b.keep).length,oldNames:count(b=>b.original.name),names:count(b=>b.shop.name),
 trades:count(b=>b.shop.category),displays:count(b=>b.shop.display),items:goods.size,prior100:old.size,after100:same.size,ordinary100:unlocked.size,zones:Object.fromEntries(zones)};
console.log('Frontage',JSON.stringify(report));
assert.ok(report.trades>=60&&report.after100<report.prior100*.5);
if(process.argv.includes('--pack')){
 const path='release/building-life.js',src=readFileSync(path,'utf8');
 assert.equal(src.split('__MZ_SHOP_CODES__').length,2);
 writeFileSync(path,src.replace('__MZ_SHOP_CODES__',packed));
}else assert.ok(readFileSync(existsSync('release/building-life.js')?'release/building-life.js':'release/scenes.js','utf8').includes(packed));
