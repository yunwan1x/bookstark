import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cityWalkIndex,cityCurbRuns,streetBeat,localStreetBeats} from '../src/traffic/city-footfall.js';
import {pilotFootfall,footfallPose} from '../src/traffic/footfall-pilot.js';
const flat=()=>0,yes=()=>true,no=()=>false;
const line=(id,type,z=0,level=0,x=0)=>['road',id,id,type,level,[[x,z],[x+32,z]]];
const direct=(s,open=yes,walk=yes,gates=yes,used=[],zone='mixed')=>streetBeat(s,open,flat,walk,zone,gates,used);
test('city-wide index is grounded: public ground footways, concave paved plazas and actual entrance links only',()=>{
 const data=[line('a','footway'),line('car','primary'),line('cycle','cycleway'),line('stair','steps'),
  line('deck','pedestrian',1,1),line('water-tube','footway'),line('private','pedestrian'),line('cross','footway'),
  line('cycling','path'),line('thin','path'),line('outer','path',1200,0,4590),
  ['paved-area','l','public plaza','',0,[[0,15],[24,15],[24,20],[6,20],[6,31],[0,31]]]];
 const idx=cityWalkIndex(data,{'private':{access:'private'},'cross':{footway:'crossing'},
  'water-tube':{tunnel:'yes'},cycling:{bicycle:'designated'},thin:{width:'1.2'}},[]);
 assert.equal(idx.near(4590,1200,20)[0].width,2,'use rendered default width not the coarser terrain mask');
 assert.equal(idx.bySource.path,4);assert.equal(idx.bySource.plaza,1);
 assert.deepEqual(idx.near(4590,1200,20).map(s=>s.name),['outer','outer']);
 const local=idx.near(0,0,60);assert.deepEqual(new Set(local.map(s=>s.name)),new Set(['a','public plaza']));
 const plaza=local.find(s=>s.ring);const r=direct(plaza);
 // A concave footprint cannot be filled by connecting corners through empty land.
 if(r){for(let t=0;t<r.perimeter;t+=.1){
   const p=footfallPose(r,0,t/r.speed);assert.ok(p.x<=6||p.z<=20);
 }}
 assert.equal(direct(local[0],yes,no),null);
 const landing=cityWalkIndex([],{},[{key:'g',name:'gate',kind:'transit',half:.91,points:[[0,0],[17,0]]}]);
 assert.ok(direct(landing.near(0,0,45)[0],yes,no),'verified existing access strip carries its own paving');
});
test('curb route centres come from drawn slabs; do not bridge sidewalk gaps/cycle tracks/bends',()=>{
 const slab=(i,over={})=>({x:5*i,z:4,a:1,b:0,half:2.5,radius:.925,slope:0,walk:{key:'street/s',index:i,name:'路口'},...over});
 assert.deepEqual(cityCurbRuns([slab(0),slab(2)]),[]);
 assert.deepEqual(cityCurbRuns([slab(0),slab(1,{radius:.7})]),[]);
 assert.deepEqual(cityCurbRuns([slab(0),slab(1,{z:5})]),[]);
 const s=cityCurbRuns([slab(0),slab(1),slab(2),slab(3)])[0];
 assert.deepEqual(s.a,[-2.5,4]);assert.deepEqual(s.b,[17.5,4]);
 const r=direct(s,(x,z)=>x<=5||x>=8.5,(x,z)=>Math.abs(z-4)<=.925);
 assert.ok(r&&r.x>8.5);
 assert.equal(direct(s,yes,yes,()=>false),null);
 assert.equal(direct(s,yes,yes,yes,[direct(s)]),null);
 for(let t=0;t<r.perimeter;t+=.12){
  const {x,z}=footfallPose(r,0,t/r.speed);
  assert.ok(x>8.5&&Math.abs(z-4)<=.421,'whole two-lane loop still on paved strip');
 }
});
test('zone intensity and a finite shared actor pool; no hidden planning, no full-map frame scan, preserve pilot actors',()=>{
 const fs=[line('res','footway',1200,0,7700),line('hub','pedestrian',1400,0,9100),line('pilot-near','pedestrian',245,0,289)];
 const protectedSpec={id:'other',a:[0,0],b:[24,0],source:'path'};
 assert.ok(direct(protectedSpec,yes,yes,yes,[],'home').count<direct(protectedSpec,yes,yes,yes,[],'business').count);
 const local=localStreetBeats({features:fs,walkSurface:yes,zoneAt:()=> 'home',roadDetails:{},places:{},sites:[]},yes,flat,[]);
 assert.deepEqual(local.update(7705,1200,false),[]);assert.equal(local.stats.tested,0);
 const ids=()=>local.update(7705,1200).map(r=>r.id);
 for(let i=0;i<4;i++)ids();const tests=local.stats.tested;assert.ok(tests>0);assert.ok(ids().every(id=>id.includes('res')));assert.equal(tests,local.stats.tested);
 assert.deepEqual(local.update(20000,20000),[]);
 assert.equal(local.index.bySource.path,6);
 const water=localStreetBeats({features:[],roadDetails:{},links:[{key:'wet',name:'gate',kind:'transit',half:.91,
  points:[[2,4],[22,4]]}],walkSurface:yes,waterAt:()=>true},yes,flat,[]);
 for(let i=0;i<3;i++)assert.deepEqual(water.update(4,4),[],'landing cannot bypass regional water');
 assert.ok(water.stats.tested>0);
 const gate=localStreetBeats({features:[],roadDetails:{},links:[{key:'dry',name:'dry',kind:'transit',half:.91,points:[[2,4],[22,4]]}],
  walkSurface:no,clearStreet:no},yes,flat,[]);
 assert.ok(gate.update(2,4).length,'scenery placement reservations must not block their own walk link');
 const south=JSON.parse(readFileSync(new URL('../src/assets/hefei-south-map.json',import.meta.url)));
 const pavedSites=Object.entries(south.squares).map(([id,ring])=>({id:'south-station-'+id,ring,category:'transit',name:id}));
 let station=localStreetBeats({features:[],walkSurface:no,pavedSites,clearStreet:(x,z)=>Math.abs(x-5936)>2},yes,flat,[]);
 for(let i=0;i<30;i++)station.update(5936.77,-2468.59);
 const stationRows=station.update(5936.77,-2468.59);
 assert.ok(stationRows.length&&stationRows.some(r=>r.street==='north'&&r.group==='公共交通'));
 for(const r of stationRows)for(let t=0;t<r.perimeter;t+=.25)
   assert.ok(Math.abs(footfallPose(r,0,t/r.speed).x-5936)>1.4,'public plaza does not waive lane clearance');
 const emptyStation=localStreetBeats({features:[],walkSurface:no,pavedSites,clearStreet:no},yes,flat,[]);
 for(let i=0;i<15;i++)assert.deepEqual(emptyStation.update(5936.77,-2468.59),[]);
 class Group{constructor(){this.children=[];this.visible=true;this.userData={};this.position={set:(...p)=>this.p=p};}add(a){this.children.push(a);}}
 const ctx={T:{Group},camera:{},streetActor(){const a=new Group;a.userData.face=()=>{};return a;}};
 const p={metro:[316.8,253.2,-2.99]},base=pilotFootfall(ctx,new Group(),p,yes,flat);
 const cand=pilotFootfall(ctx,new Group(),p,yes,flat,{features:fs,walkSurface:yes,sections:null});
 const idsAt=(sim,x,z,t,hidden=false,smooth=true)=>{sim.update(x,z,t,hidden,smooth);return sim.root.children.filter(a=>a.visible).map(a=>a.userData.footfallId).sort();};
 assert.deepEqual(idsAt(base,305,245,17),idsAt(cand,305,245,17));
 for(let i=0;i<7;i++)idsAt(cand,7705,1200,i);
 assert.ok(cand.stats.cityVisible>0&&cand.stats.visible<=10);
 const n=cand.stats.city.tested;assert.deepEqual(idsAt(cand,9100,1400,23,true),[]);assert.equal(cand.stats.city.tested,n);
 assert.deepEqual(idsAt(base,305,245,24),idsAt(cand,305,245,24));assert.ok(cand.root.children.length<=16);
});
test('real source coverage: inner map and infill use measured ground paths, outer street sections come from draws rather than fake paths',()=>{
 const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
 const core=read('base/assets/district.json'),infill=read('infill/ground.json'),outer=read('infill/outer.json');
 const packed=cityWalkIndex([...core.features,...infill.roads,...outer.roads],{...core.roadDetails,...infill.details,...outer.tags});
 assert.ok(packed.cells>3300&&packed.bySource.path>9000);
 for(const c of [core.features,infill.roads]){const f=c.find(row=>row[0]==='road'&&row[3]==='footway'&&row[4]===0&&span(row[5][0],row[5][1])>15);
  assert.ok(packed.near(...f[5][0],40).length);}
 assert.equal(cityWalkIndex(outer.roads,outer.tags).bySource.path,0);
 function span(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1]);}
});
