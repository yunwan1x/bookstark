import assert from 'node:assert/strict';
import {hefei,city,cityKit} from '../src/core/city-kit.js';
import {livery} from '../src/vehicles/fleet-art.js';
import {residentSelector} from '../src/characters/cartoon-population.js';
const expanded=cityKit({...hefei,walls:[...hefei.walls,'new']});
const reordered=cityKit({...hefei,walls:[...hefei.walls].reverse(),districts:[...hefei.districts].reverse()});
const reload=cityKit(JSON.parse(JSON.stringify(hefei)));
const other=cityKit({...hefei,id:'test-map'});
const designs=new Set(),lamps=new Set(),combos=new Set(),art=new Set(),staff=residentSelector();
let changed=0,different=0;
for(let seed=0;seed<10000;seed++){
 const x=seed%100*24-1500,z=Math.floor(seed/100)*32-1600,d={seed,x,z,kind:seed%7};
 const facade=city.building(d),room=city.room(d,2),style={staff:room.staff};
 assert.deepEqual(facade,reload.building(d));
 assert.deepEqual(facade,reordered.building(d));
 assert.equal(facade.trim,room.trim);
 assert.equal(staff(style,false,'staff'),staff(style,false,'staff'));
 assert.deepEqual(room,expanded.room(d,2));
 const next=expanded.building(d);
 if(next.wall!==facade.wall){assert.notEqual(d.kind,4);assert.equal(next.wall,'new');changed++;}
 if(d.kind===4)assert.equal(facade.wall,'concrete_wall_004');
 assert.equal(next.tint,facade.tint);
 if(other.building(d).tint!==facade.tint)different++;
 designs.add(JSON.stringify(facade));lamps.add(city.district(x,z).lamp);
 combos.add(JSON.stringify([facade,room.wood,room.tile,city.bed(x,z)]));
 art.add(JSON.stringify(livery(seed)));assert.deepEqual(livery(seed),livery(seed));
}
console.log({samples:10000,facades:designs.size,fixtures:lamps.size,combinations:combos.size,wraps:art.size,changed,different});
assert.equal(lamps.size,3);
assert.ok(changed>1800&&changed<2500&&different>4500&&combos.size>300);
