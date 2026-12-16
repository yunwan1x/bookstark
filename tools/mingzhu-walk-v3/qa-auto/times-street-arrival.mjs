import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../build_v3.py',import.meta.url),'utf8');
const match=source.match(/"""(if\(e==='timesStreet'&&arrivalReason===void 0&&h9.*?\n    \})""" \+ anchor/s);
assert.ok(match,'one narrow guard for the Times Street front-court arrival');
const guard=new vm.Script(match[1]);
const yaw=Math.atan2(38,-65);
function run(fields={}){
  const world={
    e:'timesStreet',arrivalReason:undefined,h9:true,d9:false,f9:false,a9:0,o9:459,s9:228,c9:yaw,
    __mzDoorClear:()=>false,__mzTerrain:()=>({cost:2}),__mzAtlas:{waterAt:()=>false},__mzLandingClear:()=>true,
    e9:{timesStreet:[459,228,yaw],metroA:[445.68,253,2.04]},F9:{position:{x:462.2,z:233.1}},...fields
  };
  guard.runInNewContext(world);
  assert.deepEqual(world.e9,{timesStreet:[459,228,yaw],metroA:[445.68,253,2.04]});
  assert.deepEqual(world.F9.position,{x:462.2,z:233.1});
  assert.equal(world.c9,fields.c9??yaw);
  return [world.o9,world.s9];
}
test('colliding native front-court arrival steps one game metre west and checks the first forward stride',()=>{
  const probes=[];
  assert.deepEqual(run({__mzLandingClear:(x,z)=>{probes.push([x,z]);return true;}}),[458,228]);
  assert.equal(probes.length,6);
  assert.deepEqual(probes.slice(0,3),[[457.68,228],[458.32,228],[458,228]]);
  assert(probes.some(([x,z])=>z<227&&x>458.5),'the initial forward direction stays usable');
});
test('A exit, other arrivals, driving, restored state and an originally clear marker are not relocated',()=>{
  for(const f of [{e:'metroA'},{e:'timesStreetNorth'},{arrivalReason:'rail-exit'},{arrivalReason:'resume-walk'},
    {arrivalReason:'door'},{d9:true},{f9:true},{h9:false},{a9:.2},{o9:461},{s9:229},{__mzDoorClear:()=>true}]){
    assert.deepEqual(run(f),[f.o9??459,f.s9??228]);
  }
});
test('occupied, blocked and water/non-paving candidates cannot relocate into another obstruction',()=>{
  assert.deepEqual(run({__mzLandingClear:x=>x<458.2}),[457.5,228]);
  assert.deepEqual(run({__mzAtlas:{waterAt:(x,z)=>z<229}}),[457.5,230.5]);
  assert.deepEqual(run({__mzTerrain:()=>({cost:1})}),[459,228]);
  assert.deepEqual(run({__mzLandingClear:()=>false}),[459,228]);
});
