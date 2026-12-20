import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {streetNavigation,laneShift} from '../src/roads/street-navigation.js';
import {corridorRange,corridorBudget,jingkaiFeed,distantCommuters} from '../src/traffic/jingkai-fleet.js';
import {roamingTraffic} from '../src/traffic/roaming-traffic.js';

const D=JSON.parse(readFileSync(new URL('../base/assets/district.json',import.meta.url)));
const built=D.features.map(f=>f[0]==='road'&&f[1]==='1209430387'?[...f.slice(0,2),'欧风北街',...f.slice(3)]:f);
const nav=streetNavigation(built,D.roadDetails);
// Match the renderer's public street-width convention for untagged roads.
const widths={motorway:11,trunk:10.5,primary:9,secondary:8,tertiary:7,residential:5.5};
for(const s of nav.segments){const tags=D.roadDetails[s.way]??{};s.width=+tags.width||+tags.lanes*3.25||widths[s.type]||4.5;s.block={zone:'business'};}
const feed=jingkaiFeed(nav,D.roadDetails);
const d1={x:316.8,z:253.2}, gate={x:84.4,z:-322.2};
test('D1 and Gate 1 reach real surface lanes; no seeds outside this pilot or inside tunnels',()=>{
  assert(corridorRange(d1.x,d1.z));assert(corridorRange(gate.x,gate.z,60));
  assert.equal(feed.sources({x:4200,z:-3400},true).length,0);
  const first=feed.sources(d1,true),last=feed.sources(gate,true);
  assert(first.length>25&&last.length>=6);
  assert.equal(new Set(first.map(s=>s.id)).size,first.length);
  assert(first.filter(s=>s.name==='繁华大道').length>first.filter(s=>s.name==='欧风东街').length);
  assert(first.some(s=>s.name==='欧风东街'));
  for(const p of [...first,...last]){
    assert(!D.roadDetails[p.way]?.tunnel&&!D.roadDetails[p.way]?.bridge);
    assert(!['325126419','114279905'].includes(p.way));
    const segments=nav.nearby(p).filter(s=>s.s.way===p.way);
    assert(segments.some(({s,gap})=>{
      const a=nav.nodes[s.a],b=nav.nodes[s.b],heading=Math.atan2(b.x-a.x,b.z-a.z);
      const direction=Math.cos(heading-p.heading)>0;
      return (direction?s.forward:s.backward)&&Math.abs(Math.sin(heading-p.heading))<1e-6&&
        Math.abs(gap-Math.abs(laneShift(s,direction?s.a:s.b,p.fleetLane)))<.005;
    }),JSON.stringify(p));
  }
  assert.deepEqual(feed.sources(d1,true),first);
});
test('refill is distant, approaching, deterministic and bounded; night is a softer refill target',()=>{
  const refill=feed.sources(d1,false);assert(refill.length>=4);
  for(const p of refill){
    const dx=d1.x-p.x,dz=d1.z-p.z,d=Math.hypot(dx,dz);assert(d>=165&&d<=248);
    assert((dx*Math.sin(p.heading)+dz*Math.cos(p.heading))/d>=.27);
  }
  assert.equal(corridorBudget(true,630),16);assert.equal(corridorBudget(false,630),22);
  assert(corridorBudget(false,250)<corridorBudget(false,630));
});
test('private commuter stream keeps original lane on a ground route and cannot join a rejected road',()=>{
  const src=feed.sources(d1,true).find(p=>p.name==='繁华大道');
  const args={width:s=>s.width,bridges:new Set(),inside:()=>true,random:()=>.34};
  assert.equal(roamingTraffic(nav,{...args,allowRoad:()=>false}).create(src),undefined);
  const route=roamingTraffic(nav,{...args,allowRoad:s=>!D.roadDetails[s.way]?.tunnel&&!D.roadDetails[s.way]?.bridge}).create(src);
  assert(route);const a=route.at(0);assert(Math.hypot(a.x-src.x,a.z-src.z)<1e-5);
  for(let d=0;d<140;d+=.5){
    const p=route.at(d),q=route.at(d+.5);assert(Math.hypot(p.x-q.x,p.z-q.z)<.52);
    assert(!D.roadDetails[p.way]?.tunnel);
  }
});
test('distant passenger fleet uses exactly two shared draws, per-car paint / night and brake input, and vanishes indoors',()=>{
  const scene=new T.Scene(),group=distantCommuters(T,scene);const objs=scene.children[0].children;
  assert.equal(objs.length,2);assert(objs.every(m=>m.isInstancedMesh));assert.equal(group.count,0);
  const car={pose:{x:316,y:2,z:256,heading:.4},suv:false,colour:'#abcdef',braking:true};
  group.begin();group.add(car,false);group.add({...car,braking:false},true);group.end();
  assert.equal(group.count,2);assert.deepEqual(objs.map(m=>m.count),[2,2]);
  const lights=objs[1].geometry.getAttribute('commuterLights');assert.equal(lights.getX(0),0);assert.equal(lights.getY(0),1);
  assert.equal(lights.getX(1),1);assert(Math.abs(lights.getY(1)-.36)<1e-6);
  const matrix=new T.Matrix4();objs[0].getMatrixAt(0,matrix);
  assert(Math.abs(matrix.elements[13]-2.093)<1e-6);assert.equal(matrix.elements[12],316);
  for(const m of objs){const g=m.geometry;assert([...g.getAttribute('normal').array].every(Number.isFinite));}
  group.begin();group.end();assert.equal(group.count,0);assert.equal(scene.children[0].visible,false);
});
