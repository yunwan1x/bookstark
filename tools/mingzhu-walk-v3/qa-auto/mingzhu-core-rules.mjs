import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WALKS,walkCheckpoint} from '../src/world/district.js';
import {metroGroundExit} from '../src/metro/metro-ride.js';

test('walking to B overrides only ordinary, non-lift, still-default D1 in Line 7 Mingzhu',()=>{
  const station={name:'明珠广场',line:7,exit:'metro',viaLift:false,aboard:false};
  assert.equal(metroGroundExit(station,'metroB',true),'metroB');
  assert.equal(metroGroundExit({...station,exit:'metroD1'},'metroB',true),'metroB');
  assert.equal(metroGroundExit(station,null,true),null);
  assert.equal(metroGroundExit(station,'metroA',true),'metro');
  assert.equal(metroGroundExit(station,'metroB',false),'metro');
  assert.equal(metroGroundExit({...station,exit:'metroC'},'metroB',false),'metroC');
  for (const override of [{viaLift:true},{aboard:true},{line:3},{name:'南艳湖北'}]) {
    assert.equal(metroGroundExit({...station,...override},'metroB',true),'metro');
  }
  assert.equal(metroGroundExit({...station,exit:null},'metroD1',false),'metro');
});

test('existing D1 route is retained and west-crossing guide requires pedestrian checkpoints',()=>{
  const existing=WALKS.find(w=>w.id==='d1-oufeng');
  assert.deepEqual(existing.stops.map(s=>s[0]),['mingzhuD1Guide','oufengDTower']);
  const route=WALKS.find(w=>w.id==='oufeng-zhengda-crossing');
  assert.match(route.name,/游戏步行线/);
  assert.deepEqual(route.stops.map(s=>s[0]),['oufengWestLink','oufengMallFront']);
  const places={oufengWestLink:[0,0,0],oufengMallFront:[0,22,0]};
  assert(walkCheckpoint(route,0,places,{x:0,z:0,elevation:0}));
  assert(!walkCheckpoint(route,1,places,{x:0,z:0,elevation:0}));
  assert(walkCheckpoint(route,1,places,{x:0,z:22,elevation:0}));
  for (const override of [{inside:true},{driving:true},{overview:true},{elevation:6.7},{ridingTransit:true}]) {
    assert(!walkCheckpoint(route,1,places,{x:0,z:22,elevation:0,...override}));
  }
});

test('Zhengda entrance walk is a separate ground route with a shared-link warning',()=>{
  const route=WALKS.find(w=>w.id==='zhengda-front-walk');
  assert.match(route.name,/游戏步行线/);
  assert.deepEqual(route.stops.map(s=>s[0]),['oufengMallFront','zhengdaSouthPaving','zhengdaGateOneApron']);
  assert.match(route.stops[1][1],/留意辅路来车/);
  assert.match(route.stops[2][1],/门内走即到一层/);
  const places={oufengMallFront:[0,0,0],zhengdaSouthPaving:[0,13,0],zhengdaGateOneApron:[65,13,0]};
  const state={x:65,z:13,elevation:0};
  assert(walkCheckpoint(route,2,places,state));
  assert(!walkCheckpoint(route,1,places,state));
  assert(!walkCheckpoint(route,2,{...places,zhengdaGateOneApron:null},state));
  assert(!walkCheckpoint(route,2,places,{...state,x:63.5}));
  for(const override of [{driving:true},{inside:true},{ridingTransit:true},{overview:true},{elevation:2}]){
    assert(!walkCheckpoint(route,2,places,{...state,...override}));
  }
});

test('the combined Euro Street walk connects the original paths and stops outside the mall',()=>{
  const crossing=WALKS.find(w=>w.id==='oufeng-zhengda-crossing');
  const front=WALKS.find(w=>w.id==='zhengda-front-walk');
  const route=WALKS.find(w=>w.id==='oufeng-zhengda-door');
  assert.deepEqual(route.stops,[...crossing.stops,...front.stops.slice(1)]);
  assert.match(route.name,/游戏步行线/);
  assert.match(route.finishHint,/已到一号门外.*走入一层.*B1 扶梯/);
  const places=Object.fromEntries(route.stops.map(([key],i)=>[key,[0,i*19,0]]));
  const ground={elevation:0,x:0,z:0};
  assert(walkCheckpoint(route,0,places,{...ground,x:2}));
  assert(!walkCheckpoint(route,0,places,{...ground,x:2.25}));
  assert(walkCheckpoint(crossing,1,places,{...ground,x:2,z:19}));
  assert(!walkCheckpoint(route,1,places,{...ground,x:2,z:19}));
  assert(walkCheckpoint(route,1,places,{...ground,x:1,z:19}));
  assert(!walkCheckpoint(route,2,places,{...ground,x:1.25,z:38}));
  assert(walkCheckpoint(route,3,places,{...ground,x:1,z:57}));
  assert(!walkCheckpoint(route,3,{...places,zhengdaGateOneApron:null},{...ground,z:57}));
  assert(!walkCheckpoint(route,3,places,ground));
  for(const override of [{inside:true},{overview:true},{driving:true},{ridingTransit:true},{elevation:5.8},{elevation:undefined}]){
    assert(!walkCheckpoint(route,3,places,{...ground,z:57,...override}));
  }
});
