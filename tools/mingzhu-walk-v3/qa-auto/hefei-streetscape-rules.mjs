import assert from 'node:assert/strict';
import {test} from 'node:test';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {installDistricts} from '../src/world/district-mods.js';
import {fitForecourt,forecourtSolids,hefeiProp,onForecourt,sizes} from '../src/roads/street-detail-plan.js';

function world(extra={}){
 installDistricts({tile:160,tiles:[],palette:[],context:{step:10,origin:[-1000,-1000],n:300,holds:{}}});
 const layout=roadLayout([['road','s','繁华大道','secondary',0,[[-80,0],[80,0]]]],{s:{width:10}});
 return {layout,plan:{reserved:()=>false},city:{protectedAt:()=>false},trees:{nearPlant:()=>false},clear:()=>true,water:()=>false,obscures:()=>false,ground:()=>0,...extra};
}
test('a suitable public frontage receives a deterministic open drive-through layout',()=>{
 const d=world();
 const a=fitForecourt([[0,0]],d);
 assert.equal(a?.street,'繁华大道');
 assert.deepEqual(a,fitForecourt([[0,0]],d));
 for(const u of [-7.15,6.65])for(const [cx,cz,w,b] of forecourtSolids)
   assert(Math.abs(u-cx)>w/2+1.25 || cz+b/2< -2.25||cz-b/2>16.25,'vehicle access blocked by fixture');
 const [x,z]=onForecourt(a,0,0);
 assert(d.layout.free(x,z,9));
});
test('rejects protected, flooded, steep and obstructed forecourts',()=>{
 for(const extra of [{city:{protectedAt:()=>true}},{water:()=>true},{clear:()=>false},
  {ground:(x,z)=>z/4},{plan:{reserved:()=>true}},{trees:{nearPlant:()=>true}}])
   assert.equal(fitForecourt([[0,0]],world(extra)),null);
});
test('street kits are seeded and all variants fit a checked footprint',()=>{
 const set=new Set();
 for(const land of ['home','old','school','industry','mixed'])for(let seed=0;seed<300;seed++){
  const name=hefeiProp(land,'bin',seed,true);set.add(name);
  assert.deepEqual(name,hefeiProp(land,'bin',seed,true));
  assert(sizes[name][0]<=1.8&&sizes[name][1]<=.66);
  assert.equal(hefeiProp(land,'bench',seed,true),'bench');
 }
 assert.deepEqual([...set].sort(),['cycleMarker','marketCrates','sortedWaste','utility']);
});
