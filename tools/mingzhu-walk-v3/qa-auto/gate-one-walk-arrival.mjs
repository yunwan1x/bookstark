import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const builder=process.env.C11_BUILDER??new URL('../build_v3.py',import.meta.url);
const source=fs.readFileSync(builder,'utf8');
const match=source.match(/"""(if\(e==='mallGateOne'&&arrivalReason===void 0&&h9.*?\n    \})""" \+ anchor\)/s);
assert.ok(match,'find the one native Gate 1 walking-arrival guard in the builder');
const guard=new vm.Script(match[1]);
const yaw=.8477722806560051-Math.PI;
const open=r=>({
  e:'mallGateOne',arrivalReason:undefined,h9:true,d9:false,f9:false,a9:0,o9:0,s9:14.59,c9:yaw+Math.PI,
  Hbt:[{number:1,yaw,local:(x,z)=>[x,z],at:z=>[0,z]}],
  __mzWrap:a=>Math.atan2(Math.sin(a),Math.cos(a)),
  __mzTerrain:()=>({cost:2}),__mzAtlas:{waterAt:()=>false},__mzLandingClear:()=>true,...r
});
const main=(overrides={})=>{
  const state=open(overrides);
  const oldCar=[77.50994,-328.28501,yaw];
  state.F9={position:[...oldCar],direction:yaw};
  guard.runInNewContext(state);
  assert.deepEqual(state.F9.position,oldCar);
  assert.equal(state.c9,overrides.c9??yaw+Math.PI);
  return state;
};
test('direct normal walking spawn is on the old axis and still needs a step to the original gate trigger',()=>{
  const seen=[];
  const result=main({__mzLandingClear:(x,z)=>{seen.push([x,z]);return true;}});
  assert.equal(result.o9,0);
  assert.equal(result.s9,8.6);
  assert.equal(seen.length,15);
  assert(8.6>7.6 && 8.6-7.6===1);
  assert(seen.some(([_,z])=>z<7.6) && seen.some(([x])=>Math.abs(x)>.18));
});
test('wrong selection, other arrival modes and restored positions retain the original arrival',()=>{
  for(const fields of [{e:'mallFurongOne'},{arrivalReason:'door'},{arrivalReason:'resume-walk'},{arrivalReason:'bus-report'},
    {arrivalReason:'rail-exit'},{h9:false},{d9:true},{f9:true},{a9:.55},{o9:1.2},{s9:18},{c9:yaw+1}]){
    const result=main(fields);
    assert.equal(result.s9,fields.s9??14.59,JSON.stringify(fields));
    assert.equal(result.o9,fields.o9??0,JSON.stringify(fields));
  }
});
test('any road, water or blocked side of the new walking strip falls back without touching the car',()=>{
  for(const guard of [
    {__mzTerrain:(_,z)=>({cost:z===8.25?1:2})},
    {__mzAtlas:{waterAt:(_,z)=>z===8.6}},
    {__mzLandingClear:(x,z)=>Math.abs(z-7.55)>.3||Math.abs(x)<.1},
  ]){
    const result=main(guard);assert.equal(result.s9,14.59);
  }
});
