import assert from 'node:assert/strict';
import {thoughtRotation} from '../src/audio/audio.js';
const saved=new Map(),heard=[];
globalThis.localStorage={getItem:key=>saved.get(key),setItem:(k,v)=>saved.set(k,v)};
let busy=true;
function play(id){
  if(busy)return false;
  heard.push(id);return true;
}
let tick=thoughtRotation(play,()=>0);
assert.equal(tick(0,'street'),false);
assert.equal(tick(4000,'school'),false);
assert.equal(tick(8000,'school'),false);
assert.equal(saved.size,0);
busy=false;
assert.ok(tick(10000,'school'));
assert.equal(heard[0],'kid02');
assert.equal(tick(11000,'bike'),false);
assert.equal(tick(39999,'bike'),false);
assert.ok(tick(40000,'bike'));
for(let i=2;i<310;i++){
  if(i%7===0)tick=thoughtRotation(play);
  const now=i*100000;
  tick(now,'street');
  tick(now+25000,'street');
  assert.equal(heard.length,i+1);
  assert.notEqual(heard[i],heard[i-1]);
}
const story=heard.filter(id=>id!=='nickname');
assert.ok(story.length>=200);
for(let i=0;i<200;i+=20)assert.equal(new Set(story.slice(i,i+20)).size,20);
let previous=-1;
for(const [i,id] of heard.entries())if(id==='nickname'){
  if(previous<0)assert.ok(i===1||i===2);
  else assert.ok(i-previous>=3&&i-previous<=5);
  previous=i;
}
assert.ok(previous>=heard.length-5);
console.log('PASS 10 rotations, reload, cooldown, school preference and busy mixer');
