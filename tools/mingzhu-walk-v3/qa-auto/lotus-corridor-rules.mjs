import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pickLotusLanding} from '../src/landmarks.js';
import {WALKS,walkCheckpoint} from '../src/district.js';

const arm={paint:1,width:10,inbound:5,roadName:'繁华大道',at:(u,v)=>[379+u,273+v]};
const site={x:379,z:273,fixture:'lotusMetroSignals',arms:[arm]};
test('lotus landing is selected on an existing painted crossing and faces it',()=>{
 const loc=pickLotusLanding([site],()=>true,()=>0);
 assert.equal(loc?.road,'繁华大道');
 assert(Math.abs(loc.x-379)>5);
 assert(Math.cos(loc.yaw)<.01);
 assert(Math.sin(loc.yaw)>0,'close D1 side should face east toward crossing');
 assert.equal(pickLotusLanding([{...site,arms:[{...arm,paint:0}]}],()=>true,()=>0),null);
});
test('no waypoint is placed if all sidewalk probes are unsafe',()=>{
 assert.equal(pickLotusLanding([site],()=>false,()=>0),null);
 assert.equal(pickLotusLanding([site],()=>true,(x,z)=>z*.70),null);
 assert.equal(pickLotusLanding([{...site,fixture:'other',x:600,z:900}],()=>true,()=>0),null);
});
test('corridor checkpoints are separate from the previous study and season routes',()=>{
 const route=WALKS.find(r=>r.id==='mingzhu-lotus-runyuan');
 assert.deepEqual(route.stops.map(s=>s[0]),['mingzhuD1Guide','lotusWalkCrossing','runyuanGate']);
 assert(!walkCheckpoint(route,1,{}, {x:0,z:0}));
 assert(walkCheckpoint(route,1,{lotusWalkCrossing:[17,20]}, {x:17,z:20}));
});

test('the original D1 crossing endpoints can supply a landing if it is not in the generated table',()=>{
 const surveyed=[{ends:[[349,248],[352.3,299.4]]}];
 const loc=pickLotusLanding([],()=>true,()=>0,surveyed);
 assert(loc && loc.z<248);
 assert(loc.road.includes('莲花路'));
 assert.equal(pickLotusLanding([],()=>false,()=>0,surveyed),null);
});
