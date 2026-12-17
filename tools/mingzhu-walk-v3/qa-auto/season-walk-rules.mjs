import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SEASON_WALKS,WALKS,walkCheckpoint} from '../src/world/district.js';

test('three seasonal routes use distinct IDs and a final photo',()=>{
 const all=[...WALKS,...SEASON_WALKS];
 assert.equal(new Set(all.map(r=>r.id)).size,all.length);
 assert.equal(SEASON_WALKS.length,3);
 for(const r of SEASON_WALKS){
   assert.equal(r.stops.length,3);
   assert.deepEqual(r.stops.map(s=>s[2]),[undefined,undefined,'photo']);
 }
});
test('ordered arrival and photo must happen at their own stop',()=>{
 const route=SEASON_WALKS[0];
 const [one,two,three]=route.stops.map(s=>s[0]);
 const places={[one]:[0,0],[two]:[50,0],[three]:[100,0]};
 const state={x:0,z:0};
 assert(walkCheckpoint(route,0,places,state));
 assert(!walkCheckpoint(route,1,places,state));
 assert(!walkCheckpoint(route,0,places,state,true));
 assert(!walkCheckpoint(route,2,places,{...state,x:100}));
 assert(!walkCheckpoint(route,2,places,{...state,x:0},true));
 assert(walkCheckpoint(route,2,places,{...state,x:100},true));
});
test('vehicles, indoors, overview and exact boundary cannot stamp a route',()=>{
 const route=SEASON_WALKS[0];
 const places={[route.stops[2][0]]:[100,0]};
 for(const flag of ['inside','overview','driving']){
   assert(!walkCheckpoint(route,2,places,{x:100,z:0,[flag]:true},true));
 }
 assert(!walkCheckpoint(route,2,places,{x:100+route.radius,z:0},true));
 assert(!walkCheckpoint(route,3,places,{x:100,z:0},true));
});
