import test from 'node:test';
import assert from 'node:assert/strict';
import {venueWalker} from '../src/landmarks/venues/venue-walk.js';
import {lifts} from '../src/airport/terminal-fitout.js';
import {createTerminalTransfer} from '../src/airport/terminal-transfer.js';

const t=createTerminalTransfer(null,lifts);
const key=new Set(['KeyW']),no=()=>assert.fail('unexpected lift, toast or chime'),ok=()=>{};
test('T2: walk from each B1 lift to B2, through the platform and back',()=>{
 for(const shaft of lifts){
  const [x,z]=t.landing(shaft),a=x===11?17:x,w=venueWalker({},[x,z,0,t.b1.y],t.free),p=w.p;
  const go=([X,Z])=>{
   const l=Math.hypot(X-p.x,Z-p.z),n=Math.ceil(l/.17);
   p.yaw=Math.atan2(X-p.x,Z-p.z);
   for(let i=0;i<n;i++)w.step(key,l/n/3.55);
   assert.ok(Math.hypot(X-p.x,Z-p.z)<.001);
  };
  const route=[[x,z],[a,z],[a,-116],[11,-116],[11,-81.21]];
  route.slice(1).forEach(go);
  assert.ok(t.use(w,no,ok,ok));assert.equal(p.y,-13);assert.equal(p.yaw,Math.PI);
  go([11,-134]);assert.ok(t.use(w,no,no,no));go([11,-81.21]);
  assert.ok(t.use(w,no,ok,ok));assert.equal(p.y,-7);
  route.reverse().slice(1).forEach(go);
  assert.equal(t.here(p)[2],shaft);
  let chosen;
  t.use(w,v=>chosen=v,no,no);assert.equal(chosen,shaft);
 }
});
test('T2: underground edges, furniture and shafts block motion on their own floor',()=>{
 for(const {y,bounds:[l,n,r,s]} of [t.b1,t.b2]){
  for(const [x,z] of [[l+.3,-120],[r-.3,-120],[11,n+.3],[11,s-.3],[11,-77]])assert.equal(t.free(x,z,y),null);
 }
 for(const [x,z] of [...lifts,[-55,-111],[-44,-119]])assert.equal(t.free(x,z,-7),null);
 for(const [x,z] of [[5,-100],[16.25,-111]])assert.equal(t.free(x,z,-13),null);
 assert.equal(t.free(11,-132,-13),-13);
 assert.equal(t.free(11,-109,-14),null);
});
test('T2: F on an empty deck is handled without a door or an upstairs prompt',()=>{
 for(const [x,z,y] of [[0,-106.7,-7],[70,-106.7,-7],[16,-119.68,-7],[16,-119.68,-13],[11,-136.21,-13]]){
  const w=venueWalker({},[x,z,0,y],t.free),before=w.position;
  assert.equal(t.free(x,z,y),y);
  assert.equal(t.here(w.p),undefined);
  assert.equal(t.use(w,no,no,no),true);
  assert.deepEqual(w.position,before);
 }
});
