// Validate catalogs against the actual packed doors and generated room plans.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {goods,families,shopUnit,plazaTenant} from '../src/commerce/tenants.js';
import {buildingCapacity,corridorPlan,suitePlan} from '../src/buildings/building-plan.js';
import {transact,readCareer} from '../src/gameplay/city-contracts.js';
import {installDistricts,zoneAt} from '../src/world/district-mods.js';
const json=path=>JSON.parse(readFileSync(path)),data=json('infill/blocks.json');
installDistricts(data);
for(const [key,i] of data.tiles){
 const x=Math.floor((key+5000)/10000),z=key-x*10000;
 assert.equal(zoneAt((x+.5)*data.tile,(z+.5)*data.tile),data.palette[i]);
}
let storefronts=0,malls=0,suites=0;
const types=new Set(),seen=new Set();
for(const [seed,,,yaw,kind,levels,size,,,,spec,,,code] of json('release/assets/blocks.json')){
 if(!code||code>0&&spec!=='mall')continue;
 assert.equal(kind,1);
 const d={seed,size,kind,levels,spec,commercial:true,zone:data.palette[Math.abs(code)-1]};
 if(spec==='mall')malls++;else storefronts++;
 const {perFloor}=buildingCapacity(d);
 for(let f=1;f<=levels;f++){
  const {doors}=corridorPlan(d,1,f);
  assert.equal(doors.length,perFloor);
  for(const door of doors){
   const {tenant:t}=door;
   assert.deepEqual(t,shopUnit(d,f,door.index));
   assert.ok(!seen.has(t.id));seen.add(t.id);types.add(t.category);
   assert.equal(new Set(t.items.map(i=>i.id)).size,3);
   assert.equal(suitePlan(d,door).zones.filter(z=>z.type==='shop').length,2);
   suites++;
  }
 }
}
assert.ok(storefronts>100&&malls>0);
for(let level=0;level<6;level++)assert.notEqual(plazaTenant(level,-1).id,plazaTenant(level,1).id);
const buy=(s,item)=>transact(s,{kind:'building',service:'purchase',item});
for(const [id,item] of goods){
 const initial=readCareer(null);initial.cash=item.price;
 const paid=buy(initial,id);
 assert.equal(paid.cash,0);assert.equal(paid.cityLife.bag[id],1);
 assert.equal(initial.cityLife.bag[id],undefined);
 assert.equal(buy(paid,id),null);
 assert.equal(readCareer(JSON.stringify(paid)).cityLife.bag[id],1);
 paid.cityLife.bag[id]=99;paid.cash=1000;
 assert.equal(buy(paid,id),null);
}
assert.equal(buy(readCareer(null),'invalid'),null);
console.log({storefronts,malls,suites,plaza:12,categories:types.size,families:families.size,products:goods.size});
