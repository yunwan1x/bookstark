import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {expandMap} from '../src/world/map-paths.js';
import {parkingRow,climate,quarters,roll,installDistricts,occasion,householdAt,household,heldPlot,seasonUniform} from '../src/world/district-mods.js';
import {shiftFor,neighborhoodBehavior,routine} from '../src/characters/behavior-mods.js';
import {families,sectors,brandsByType,retailRecipe,goods,basket} from '../src/commerce/tenants.js';
import {streetRegion,regionalBed,regionalEvent} from '../src/audio/regional-audio.js';
import {gardenMix} from '../src/world/regional-park.js';
import {parkingOptions} from '../src/transit/trip-legs.js';
import {sizes} from '../src/roads/street-detail-plan.js';
const asset=f=>readFileSync('release/assets/'+f);
const map=JSON.parse(asset('district.json'));
const {districts,outer,regional}=expandMap(map,asset(map.pathFile)).infill;
installDistricts(districts);
assert.equal(sectors.length,72);
const shapes=new Set(),stock=new Set();
for(let i=0;i<sectors.length;i++){
 const list=brandsByType[i];
 assert.equal(list.length,9);
 assert.ok(list.every(name=>name.length>2));
 for(let j=0;j<9;j++){
  const t=retailRecipe(i*9+j);
  assert.equal(t.name,list[j]);assert.equal(t.category,sectors[i]);
  assert.ok(t.hours.every(x=>x>=0&&x<1440));
  shapes.add(t.front);
  assert.equal(new Set(t.items).size,3);
  for(const item of t.items){
   assert.equal(item,goods.get(item.id));assert.ok(item.price>0);
   assert.ok(families.get(sectors[i]).items.includes(item));stock.add(item.id);
  }
 }
}
assert.equal(shapes.size,6);assert.equal(goods.size,360);
const bag=Object.fromEntries([...goods.keys()].map(key=>[key,1]));
assert.deepEqual(basket(bag),bag);
const roles=new Set(),actions=new Set(),events={},labels=new Set();
for(let i=0;i<4;i++){
 climate.sync({days:i*7,minute:420});assert.equal(seasonUniform.value,i);
 climate.override=(i+1)%4;assert.equal(climate.index,(i+1)%4);climate.override=-1;
}
for(const zone of Object.keys(quarters))for(let j=0;j<27;j++){
 const seed=roll(zone,'check'+j,10000),x=seed*2-10000,z=j*521-7200;
 for(const rain of [true,false])for(const minute of [125,465,650,932,1020,1340]){
  const days=j%7,h=Math.floor(minute/60);
  const e=occasion(x,z,zone,days,minute,rain);
  assert.deepEqual(e,occasion(x,z,zone,days,minute,rain));
  if(h<7||h>=21||h>13&&h<16)assert.equal(e.kind,'normal');
  events[e.kind]=(events[e.kind]??0)+1;
  climate.sync({days,minute});
  for(const kind of Object.keys(sizes)){
   const script=routine(kind);if(!script)continue;
   const p={seed,kind,zone,x,z,behavior:{script}};
   const role=shiftFor(p,minute,days,rain,e.kind);
   roles.add(role.role);
   for(const t of [0,4.137,7,12.123,74,800]){
    const a=neighborhoodBehavior(p,t,rain);
    assert.ok(a.along>=-3.801&&a.along<=.001&&a.f>=0&&a.f<=1);
    assert.equal(a.role,role.role);if(!rain)assert.ok(!a.umbrella);
    actions.add(a.key);
   }
  }
 }
 const a=household(seed);assert.deepEqual(a,household(seed));labels.add(a.label);
 assert.equal(householdAt(a,0,1).guest,false);
 assert.equal(householdAt(a,700,5).guest,a.size>1);
}
assert.equal(labels.size,6);assert.equal(Object.keys(events).length,6);
assert.ok(roles.size>=8&&actions.size>=16);
const parks={};
for(const p of regional.parks){
 const [x,z]=p.center,r=p.r,d={...p,x,z};
 const mix=gardenMix(d);
 if(heldPlot(x-r,z-r,x+r,z+r)||p.kind==='theme')assert.equal(mix,undefined);
 assert.deepEqual(mix,gardenMix(d));const id=mix?.name??'原有布局';
 parks[id]=(parks[id]||0)+1;
}
assert.ok(Object.keys(parks).length>=5);
const lots=districts.bays.concat(outer.bays),modes=[0,0,0];
const {bays}=parkingOptions(lots,[],null,null);
let n=0,ev=0,kept=0,total=0;
for(const [x,z,yaw,count] of lots){
 const row=parkingRow(x,z,yaw,count);modes[row.shape]++;total+=count;
 if(row.fixed){kept++;assert.equal(row.shape,0);assert.equal(row.count,count);}
 if(row.ev>=0&&row.ev<row.count)ev++;
 const {angle,pitch}=row;
 const width=Math.cos(angle)*2.19+Math.sin(angle)*4.58,depth=Math.cos(angle)*4.58+Math.sin(angle)*2.19;
 assert.ok(width<=pitch&&depth<5.2);
 for(let i=0;i<row.count;i++){
  const b=bays[n++],off=(i+.5-row.count/2)*pitch;
  assert.ok(Math.hypot(x+Math.cos(yaw)*off-b.x,z-Math.sin(yaw)*off-b.z)<1e-6);
  assert.equal(yaw+angle,b.yaw);
 }
}
assert.equal(n,bays.length);assert.ok(modes.every(v=>v));
assert.equal(streetRegion('airport','lake',{kind:'move',distance:12}),'airport');
let notes=0;
for(const kind of Object.keys(events)){
 if(kind==='normal')continue;
 const r=streetRegion('street','business',{kind,distance:12});
 const sounds=[];
 regionalEvent(r,0,false,(...a)=>sounds.push(a));assert.ok(sounds.length);
 notes+=sounds.length;
 assert.ok(regionalBed(r,10,kind==='rain',false,0).every(v=>Number.isFinite(v)&&v>0));
}
console.log(JSON.stringify({families:sectors.length,goods:goods.size,stock:stock.size,signs:shapes.size,roles:[...roles],actions:[...actions],sampleEvents:events,hobbies:[...labels],notes,parks,parking:{lots:lots.length,old:total,now:n,modes,ev,kept}}));
