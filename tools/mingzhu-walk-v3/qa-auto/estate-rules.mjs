import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {outerFootprints} from '../src/world/flight-city.js';
import {outerDoor} from '../src/world/outer-city.js';
import {installDistricts,heldPlot} from '../src/world/district-mods.js';
import {communitySites} from '../src/world/community-sites.js';
import {shellStyle,hipRoof,frontage,yardStreet,yardBed} from '../src/buildings/estate-kit.js';
import {suiteInfo,buildingCapacity} from '../src/buildings/building-plan.js';
import {homeTypes} from '../src/buildings/home-kit.js';
import {checkRoom,trials,rooms,actions,uses,failures} from './furnished-room.mjs';
for(let kind=0;kind<=6;kind++){
 for(const size of (kind?[0,3]:[1])){
  const entry={seed:1357,kind,size,levels:6,estate:{id:3}};
  for(const plan of (kind?[undefined]:homeTypes))for(const mirror of [-1,1])for(let extra=0;extra<6;extra++)
   checkRoom(entry,{...suiteInfo(entry,1,1,1),extra,mirror,plan,name:plan?.name??'use '+kind});
 }
}
console.log('furnished', {trials,rooms,actions,uses:uses.size,failures:failures.length},failures.slice(0,8));
assert.equal(failures.length,0);
const asset=file=>readFileSync('release/assets/'+file);
const packed=JSON.parse(asset('district.json'));
const data=expandMap(packed,asset(packed.pathFile)).infill;
const {districts,outer}=data;
installDistricts(districts);
for(const [,x,z,,,,loop] of communitySites){
 assert.equal(heldPlot(x,z),true);
 assert.equal(frontage({zone:'home',width:6,x,z}),undefined);
 for(const [a,b] of loop)assert.equal(heldPlot(a,b),true);
}
assert.equal(communitySites.length,65);
const {graph,garden}=JSON.parse(asset('campus.json'));
const rows=graph.map(([group,,path])=>yardStreet(group,path));
const lawns=garden.map(p=>yardBed(...p));
const huadi=graph.filter(([group],i)=>group==='runyuan'&&!rows[i]);
assert.equal(huadi.length,29);
console.log('yards',JSON.stringify({existing:graph.length,styled:rows.filter(Boolean).length,plants:garden.length,styledBeds:lawns.filter(Boolean).length,held:communitySites.length,runyuan:huadi.length}));
const palette=districts.palette;
globalThis.fetch=async()=>new Response(asset('hefei-air.bin'));
const air=await outerFootprints();
const blocks=JSON.parse(asset('blocks.json'));
const outerRows=air.map((house,i)=>outerDoor(i,house,outer,palette)).filter(Boolean);
for(const [region,footprints,entries] of [['core',data.houses,blocks],['outer',air,outerRows]]){
 let shells=0,roofs=0,homes=0,suites=0,flats=0,updated=0,all=0;
 const styles=new Set(),profiles=new Set(),plans=new Set(),decors=new Set(),kindCounts=Array(7).fill(0),rejected={};
 for(const [h,f,ring] of footprints){
  const look=shellStyle(ring,h,f);
  if(!look)continue;
  styles.add(look.mode);shells++;
  const roof=hipRoof(ring,h,look);
  if(!roof)continue;
  const openRing=ring.slice(0,4);
  assert.deepEqual(hipRoof(openRing,h,shellStyle(openRing,h,f)),roof);
  roofs++;assert.equal(roof.slopes.length,6);assert.ok(roof.base<h);
  for(const [[x,y,z],[u,v,w],[a,b,c]] of roof.slopes){
   assert.ok((w-z)*(a-x)-(u-x)*(c-z)>0);
   assert.ok(Math.min(y,v,b)>=roof.base&&Math.max(y,v,b)===h);
  }
 }
 for(const [seed,x,z,,kind,levels,size,width,,road,spec,,,area] of entries){
  const zone=palette[Math.abs(area)-1];
  const d={seed,x,z,kind,levels,size,width,spec,road,zone};
  const cap=buildingCapacity(d);all+=cap.total;
  d.estate=frontage(d);
  if(!d.estate){
   assert.equal(suiteInfo(d,1,1,1).decor,undefined);
   const why=spec?'special':!zone?'noZone':!width?'noFront':'guard';
   rejected[why]=(rejected[why]??0)+1;continue;
  }
  assert.ok(!spec&&!heldPlot(x,z));profiles.add(d.estate.id);
  kindCounts[kind]++;updated++;suites+=cap.total;
  if(!kind){homes++;flats+=cap.total;}
  for(let i=1;i<=cap.perFloor;i++){
   const info=suiteInfo(d,1,1,i);
   if(!kind){
    decors.add(info.decor.id);
    plans.add(info.plan.id);
    const top=suiteInfo(d,1,levels,i);
    assert.equal(info.plan,top.plan);assert.equal(info.mirror,top.mirror);
   }
  }
 }
 console.log(region,JSON.stringify({footprints:footprints.length,shells,roofs,styles:[...styles],entries:entries.length,updated,homes,suites,flats,all,profiles:[...profiles],kindCounts,rejected,plans:[...plans],decors:decors.size}));
 assert.ok(roofs&&shells&&updated);assert.equal(styles.size,6);
 assert.equal(plans.size,homeTypes.length);assert.equal(decors.size,12);
}
