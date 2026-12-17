// Enumerate addresses, not meshes. Include both units in a paired tower.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {outerFootprints} from '../src/world/flight-city.js';
import {outerDoor} from '../src/world/outer-city.js';
import {installDistricts,heldPlot} from '../src/world/district-mods.js';
import {frontage} from '../src/buildings/estate-kit.js';
import {suiteInfo,buildingCapacity,prepareFacilities} from '../src/buildings/building-plan.js';
import {homeStyles} from '../src/buildings/decor-styles.js';
import {roomStyle} from '../src/buildings/home-kit.js';
import {choosePainting,catalog,imageURL} from '../src/landmarks/venues/museum-art.js';

const asset=file=>readFileSync('release/assets/'+file);
const packed=JSON.parse(asset('district.json'));
const {districts,outer}=expandMap(packed,asset(packed.pathFile)).infill;
installDistricts(districts);
const {palette}=districts;
globalThis.fetch=async()=>new Response(asset('hefei-air.bin'));
const air=await outerFootprints();
const blocks=JSON.parse(asset('blocks.json'));
const entries=blocks.concat(air.map((house,i)=>outerDoor(i,house,outer,palette)).filter(Boolean));
const facilities=prepareFacilities(entries,districts.facilities);
const samples=homeStyles.map(({name})=>({name,count:0,parts:new Set(),art:new Set(),plans:new Set()}));
const marks=new Set(),used=new Set();
const keys=Object.keys(homeStyles[0].options);
let houses=0,doors=0,checked=0;
for(const [seed,x,z,,kind,levels,size,width,,road,spec,,,area] of entries){
 const zone=palette[Math.abs(area)-1];
 const d={seed,x,z,kind,levels,size,width,spec,road,zone,facility:facilities.get(seed)};
 d.estate=frontage(d);
 if(kind||!d.estate){
  assert.ok(!roomStyle(d,1,1,1)?.decor?.backdrop);continue;
 }
 assert.ok(!spec&&!heldPlot(x,z)&&!d.facility);
 houses++;
 const {units,perFloor}=buildingCapacity(d);
 for(let u=1;u<=units;u++)for(let f=1;f<=levels;f++)for(let i=1;i<=perFloor;i++){
  const {decor:c,plan}=roomStyle(d,u,f,i),stat=samples[c.id];
  stat.count++;stat.plans.add(plan.id);
  stat.parts.add(keys.map(k=>c[k]).join('|')+'|'+c.picture);
  used.clear();
  const doorId=seed+'/'+u+'/'+(f*100+i);
  const vertical=c.picture==='portrait';
  const chosen=choosePainting(doorId,'sofa',vertical,used);
  assert.equal(chosen.ratio<1,vertical);
  marks.add(chosen.id);stat.art.add(chosen.id);
  if(doors++%67===0){
   const suite=suiteInfo(d,u,f,i);
   assert.deepEqual(c,suite.decor);
   for(const key of keys)assert.ok(homeStyles[c.id].options[key].includes(c[key]));
   assert.equal(suite.id,doorId);
   assert.equal(chosen,choosePainting(suite.id,'sofa',vertical,used));
   used.add(chosen.id);
   const other=choosePainting(suite.id,'sideboard',false,used);
   assert.notEqual(other.id,chosen.id);assert.ok(other.ratio>=1);
   checked++;
  }
 }
}
assert.equal(catalog.length,640);
assert.equal(new Set(catalog.map(w=>w.id)).size,catalog.length);
for(const w of catalog)assert.match(imageURL(w),/^https:\/\/cloud\.vs2010wy\.top\/dav-public\/admin\/games\/mingzhu-walk\/paintings\/nga-640-[a-f0-9]{12}\/\d+\.jpg$/);
console.table(samples.map(({name,count,parts,art,plans})=>({name,count,combinations:parts.size,paintings:art.size,layouts:plans.size})));
console.log({houses,doors,checked,paintings:marks.size,combos:samples.reduce((n,v)=>n+v.parts.size,0)});
assert.equal(doors,888070);assert.equal(houses,55671);
assert.equal(marks.size,catalog.length);assert.equal(homeStyles.length,12);
for(const s of samples)assert.ok(s.parts.size>100&&s.plans.size>=12&&s.art.size===catalog.length);
