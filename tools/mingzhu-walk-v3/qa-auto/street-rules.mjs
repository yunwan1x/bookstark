import assert from 'node:assert/strict';
import {streetProfile} from '../src/core/city-kit.js';
import {streetNavigation} from '../src/roads/street-navigation.js';
import {junctionExits} from '../src/roads/junction-surface.js';

const pool=Array.from({length:200},(_,i)=>streetProfile({type:i%2?'primary':'secondary',name:'测试路'+i}));
for(const [field,n] of Object.entries({tree:5,cycle:4,lamps:5,median:5,leaf:4})){
 const total=new Set(pool.map(x=>x[field].id??x[field])).size;
 assert.equal(total,n);console.log(field,total);
}
assert.deepEqual(streetProfile({name:'繁华大道',type:'primary',id:12}),streetProfile({name:'繁华大道',type:'primary',id:17}));
const net=streetNavigation([
 ['road','surface','ground','primary',0,[[-10,0],[0,0],[10,0]]],
 ['road','deck-A','deck','primary',1,[[0,-10,8],[0,0,8],[0,10,8]]]
],{},new Set(['deck-A']));
assert.equal(net.route({x:-8,z:0,way:'surface'},{x:0,z:9,way:'deck-A'}),null);
assert.equal(net.nearby({x:0,z:0,level:0}).some(e=>e.s.way==='deck-A'),false);
const arm={yaw:0},exit=yaw=>({yaw,width:7,inbound:3.5,at:()=>[0,0]});
const tee={arms:[arm,exit(Math.PI/2),exit(-Math.PI/2)]};
assert.deepEqual([...junctionExits(tee,arm,(_x,_z,yaw)=>yaw>0).keys()],['right']);
console.log('street layout checks passed');
