// Run from tools/mingzhu-walk-v3 after build_v3.py.
// Deliberately use the real packed local ways, not a synthetic crossing.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {streetNavigation,alignFanhua,laneShift} from '../src/roads/street-navigation.js';
import {fanhuaFrames} from '../src/roads/elevated-signs.js';
const raw=JSON.parse(read('release/assets/district.json'));
const {features,roadDetails:tags}=expandMap(raw,read('release/assets/'+raw.pathFile));
const roads=features.filter(([kind,,,,,pts])=>kind==='road'&&pts.some(([x,z])=>x<350&&x>-850&&z<380&&z>-350));
const tubes=['1209430390','1209430392'];
// Only the engine profile is a fixture here. Geometry/actual chainage require
// the full game. 10.25 m is three model lanes + edge strips, not a survey.
const tunnels=new Map(tubes.map(id=>[id,{site:0,width:10.25,lanes:3,enter:8,exit:16,
 line:[0,8,16,24].map(s=>({s,x:s,z:0,rise:-12}))}]));
const local=['1196930333','1196930335','1429221903'];
const before=local.map(id=>structuredClone(tags[id]));
alignFanhua(tags,tunnels);
assert.deepEqual(local.map(id=>tags[id]),before);
const westbound=[{x:40,z:248,way:'1209430389'},{x:-501.2,z:-182}];
const eastbound=[{x:-508.4,z:-170.9},{x:63.9,z:275.9}];
for(const mode of ['car','foot','bicycle']){
 const nav=streetNavigation(roads,tags,new Set(),mode);
 for(const [index,ends] of [westbound,eastbound].entries()){
  const route=nav.route(...ends);
  assert.ok(route?.length>2,mode+' disconnected');
  const used=new Set(route.map(p=>p.way));
  if(mode==='car'){
   const tube=tubes[index];
   assert(used.has(tube));
   assert(!nav.publicStreets().some(s=>s.way===tube));
   const s=nav.segments.find(s=>s.way===tube);
   assert.equal(s.lanes,3);assert(!s.backward);
   s.width=tags[tube].width;
   for(const seed of [.05,.5,.95])assert(Math.abs(laneShift(s,s.a,seed))+1.1<s.width/2);
   assert.equal(new Set([.05,.5,.95].map(seed=>laneShift(s,s.a,seed))).size,3);
  }else{
   assert(!nav.segments.some(s=>tubes.includes(s.way)));
   assert(used.has(index?'1196930335':'1196930333'));
   if(index)assert(used.has('1429221903'));
  }
 }
}
const parts=[];
assert.equal(fanhuaFrames({box:(...args)=>parts.push(args)},()=>0,tunnels),4);
assert(parts.length&&parts.every(p=>p.slice(0,6).every(Number.isFinite)&&p.slice(3,6).every(n=>n>0)));
assert.equal(fanhuaFrames({},()=>0,new Map()),0);
console.log('Fanhua/Jinzhai: verified 3+3 motor lanes, both surface links in both active travel graphs, no tunnel pickup pins, four portal fixtures.');
