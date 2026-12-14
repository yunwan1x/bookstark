import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {airportPlan} from '../src/airport-plan.js';
import {front,doors,levels,terminalFloors,curbs,curbDoors,insideDoorAt,outsideDoorAt,insideHall} from '../src/terminal-plan.js';
import {upperEdge} from '../src/terminal-shell.js';
import {venueWalker} from '../src/venue-walk.js';
const {runway}=JSON.parse(readFileSync(new URL('../src/assets/luogang-map.json',import.meta.url)));
const plan=airportPlan(runway),rows=curbDoors(plan);
const hasWall=(x,z,y)=>insideHall(x,z,1.07)&&(y!==levels[2]||Math.hypot(x,z)<=upperEdge(Math.atan2(x,z))-.52)?y:null;
test('T2: only playable curb levels expose street doors; all legacy places keep their layer',()=>{
 assert.equal(rows.length,doors.length*curbs.length);
 assert.equal(rows.length,new Set(rows.map(d=>d.key)).size);
 assert.deepEqual(levels,terminalFloors.map(f=>f.y));
 assert.deepEqual(curbs.map(c=>c.y),[levels[0],levels[2]]);
 assert.equal(rows.find(r=>r.key==='airportT2').curb,14.18);
 for(const index of [0,1,3,4])assert.equal(rows.find(r=>r.key==='airportT2Door'+index).curb,0);
});
test('T2: at all door axes, 2F cannot enter or leave through the facade',()=>{
 for(const d of rows){
  assert.equal(outsideDoorAt(rows,d.x,d.z,levels[1]),undefined);
  assert.equal(insideDoorAt(rows,{x:doors[d.index],z:front+2.4,y:levels[1]}),undefined);
  assert.equal(insideDoorAt(rows,{x:doors[d.index],z:front+7,y:d.y}),undefined);
 }
});
test('T2: walk in and back; each simulated door resolves the same deck and world anchor',()=>{
 for(const d of rows){
  assert.equal(outsideDoorAt(rows,d.x,d.z,d.curb),d);
  const [along,u]=plan.axis.locate(d.x,d.z),x=doors[d.index];
  assert.ok(Math.abs(plan.center-along-x)<1e-5);
  assert.equal(insideHall(plan.center-along,u-plan.wall,-.36),false);
  const walk=venueWalker({},[x,front+4,0,d.y],hasWall);
  assert.equal(insideDoorAt(rows,walk.p),d);
  const go=new Set(['KeyW']),back=new Set(['KeyS']);
  for(let i=0;i<26;i++)walk.step(go,.05);
  assert.equal(insideDoorAt(rows,walk.p),undefined);
  for(let i=0;i<26;i++)walk.step(back,.05);
  const e=insideDoorAt(rows,walk.p);
  assert.equal(e,d);
  assert.equal(outsideDoorAt(rows,e.x,e.z,e.curb),e);
 }
});
