import assert from 'node:assert/strict';
import {readCareer,transact} from '../src/gameplay/city-contracts.js';
for(const cash of [0,12,1876])assert.equal(readCareer(JSON.stringify({cash})).cash,cash);
let s=readCareer(null);
assert.equal(s.cash,1000);
const apply=(kind,id)=>transact(s,{kind:'toy-'+kind,id});
assert.equal(apply('buy','bogus'),null);
assert.equal(transact({...s,cash:0},{kind:'toy-buy',id:'flare'}),null);
for(const id of ['flare','rabbit','panda','bus']){
 const old=s,backup=JSON.stringify(s);s=apply('buy',id);
 assert.equal(backup,JSON.stringify(old));assert.equal(apply('buy',id),null);
 if(id!=='bus')s=apply('display',id);
}
assert.equal(apply('display','bus'),null);
assert.equal(apply('transform','rabbit'),null);
s=apply('carry','panda');s=apply('display','bus');
assert.equal(s.cash,927);
assert.deepEqual(readCareer(JSON.stringify(s)).toys,s.toys);
console.log('New/old balances, prices, duplicates, slots and restore OK');
