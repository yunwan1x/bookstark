import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {airportPlan} from '../src/airport/airport-plan.js';
import {insideHall} from '../src/airport/terminal-plan.js';
import {luogangTransit} from '../src/landmarks/luogang/luogang-transit.js';
import {configureLuogangGround,inLuogangPark,luogangShore,shuttleTrails} from '../src/landmarks/luogang/luogang-terrain.js';
import {insideRing} from '../src/landmarks/parks/qingyuan-terrain.js';
import {streetNavigation} from '../src/roads/street-navigation.js';

const map=JSON.parse(readFileSync(new URL('../src/assets/luogang-map.json',import.meta.url)));
const {axis,slots,wall,center}=airportPlan(map.runway);
const {course,stops,scale}=luogangTransit(map);
const halfWidth=1.19*scale,halfLength=4.35*scale;
const trails=shuttleTrails(map);
configureLuogangGround(map);

test('Luogang: preserve the five platforms, sequence and approach headings',()=>{
  const expected=[
    ['北草坪',0,6789.155,-635.695,.78089],
    ['航站楼停机坪',1029.338,7516.176,93.010,.78494],
    ['南入口',2409.517,8335.185,1089.500,-.83472],
    ['黄河路步道',3064.219,7838.210,1066.723,3.05217],
    ['全向信标台',3812.822,7363.594,598.451,-2.33351],
  ];
  assert.deepEqual(stops.map(p=>p.name),expected.map(row=>row[0]));
  for(const [i,{d,px,pz,yaw}] of stops.entries()){
    const [name,distance,x,z,heading]=expected[i];
    assert.ok(Math.hypot(d-distance,px-x,pz-z)<.01&&Math.abs(yaw-heading)<.0001,name);
  }
  assert.equal(map.trails.parkCut,undefined);
  assert.ok(course.total>6100&&course.total<6250);
});

test('Luogang: stay outside the T2 shell and parked aircraft, including B02',()=>{
  // A hull-only check missed the first detour. This is the obstructed
  // centreline position from that run, not a proxy for a terminal door.
  const jet=slots.find(s=>s.gate==='B02');
  const [along,across]=axis.locate(7131,375);
  assert.ok(Math.hypot(across-jet.x,along-jet.z)<3);
  for(let d=0;d<course.total;d+=.25){
    const {x,z}=course.at(d),[a,b]=axis.locate(x,z);
    const busRadius=Math.hypot(halfWidth,halfLength);
    assert.ok(!insideHall(center-a,b-wall,-busRadius-1.13),'hall at '+d);
    for(const s of slots){
      const diagonal=.5*Math.hypot(s.length,s.span);
      assert.ok(Math.hypot(s.x-b,s.z-a)>diagonal+busRadius,s.gate+' at '+d);
    }
  }
});

test('Luogang: sweep the revised return against the same paved network drawn by the park',()=>{
  const roads=[],widths={};
  for(const [id,[width,type,path]] of Object.entries(trails))if(type==='service'&&width>=4.1){
    roads.push(['road',id,'接驳道',type,0,path]);
    widths[id]={width};
  }
  const nav=streetNavigation(roads,widths);
  const join=course.points.find(p=>Math.hypot(p.x-6566.1,p.z+304.5)<1.4);
  assert.ok(join);
  let rejoined=false,usedConnector=false;
  for(let d=stops.at(-1).d;d<course.total;d+=.125){
    const p=course.at(d),c=Math.cos(p.heading),s=Math.sin(p.heading);
    for(const u of [0,-halfWidth,halfWidth])for(const v of [0,-halfLength,halfLength]){
      const x=p.x+c*u+s*v,z=p.z-s*u+c*v;
      const near=nav.nearby({x,z}).find(r=>r.gap<=widths[r.s.way].width/2);
      assert.ok(near,'curb at '+d);
      usedConnector||=near.s.way==='parkCut';
      assert.ok(inLuogangPark(x,z)&&luogangShore(x,z)>0&&!map.lawn.some(r=>insideRing(r,x,z)),'terrain at '+d);
    }
    if(Math.hypot(p.x-join.x,p.z-join.z)<.1){rejoined=true;break;}
  }
  assert.ok(usedConnector&&rejoined);
});
