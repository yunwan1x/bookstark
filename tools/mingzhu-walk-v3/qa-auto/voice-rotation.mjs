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
assert.equal(heard[0],'kid24');
assert.equal(tick(11000,'bike'),false);
assert.equal(tick(19999,'bike'),false);
assert.ok(tick(20000,'bike'));
for(let i=2;i<630;i++){
  const reload=i%7===0;
  if(reload)tick=thoughtRotation(play);
  const now=i*100000;
  tick(now,'street');
  if(reload)tick(now+8000,'street');
  assert.equal(heard.length,i+1);
  assert.notEqual(heard[i],heard[i-1]);
}
const story=heard.filter(id=>id!=='nickname');
assert.ok(story.length>=400);
for(let i=0;i<400;i++){
  assert.match(story[i],i%2===0?/^kid[23]\d$/:/^kid[01]\d$/);
  if(i%40===0)assert.equal(new Set(story.slice(i,i+40)).size,40);
}
let previous=-1;
for(const [i,id] of heard.entries())if(id==='nickname'){
  if(previous<0)assert.ok(i===1||i===2);
  else assert.ok(i-previous>=3&&i-previous<=5);
  previous=i;
}
assert.ok(previous>=heard.length-5);
console.log('PASS 10 rotations, reload, cooldown, school preference and busy mixer');

for(const [rng,first,gap] of [[0,4000,10000],[.99999,8000,20000]]){
  saved.clear();
  const steady=thoughtRotation(play,()=>rng);
  assert.equal(steady(0,'street'),false);
  assert.equal(steady(first-1,'street'),false);
  assert.ok(steady(first,'street'));
  assert.equal(steady(first+gap-1,'street'),false);
  assert.ok(steady(first+gap,'street'));
}
console.log('PASS first line 4–8s and steady rotation 10–20s');

// A returning player gets the new sayings without losing the old story queue.
saved.set('mingzhu.thoughts',JSON.stringify({remaining:[7],last:2,untilNickname:2}));
const migrated=thoughtRotation(play,()=>0);
migrated(0,'street');
for(const now of [4000,14000,24000])assert.ok(migrated(now,'street'));
assert.deepEqual(heard.slice(-3),['kid20','kid07','nickname']);
console.log('PASS old save, new sayings, existing story and nickname');
