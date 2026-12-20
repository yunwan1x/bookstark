// Directed lanes on real raised geometry. Test physical heights rather than a generic “bridge=5”.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {elevatedFleet} from '../src/roads/elevated-fleet.js';
import {elevatedPlan} from '../src/roads/elevated-guide.js';
import {streetNavigation} from '../src/roads/street-navigation.js';
const make=(id,name,type,width,pts)=>[id,name,type,width,1,pts];
function network(decks,access,street=[],ground=()=>0){
  const rows=decks.map(([id,n,t,,,p])=>['road',id,n,t,1,p]).concat(street);
  const nav=streetNavigation(rows,access,new Set(Object.keys(access)));let unique;
  const {plans}=elevatedPlan(nav,rows,access,{decks,access},ground,new Map(),{},null,null,null,r=>{unique=r;});
  return {fleet:elevatedFleet(unique,nav,ground),plans,roads:unique};
}
const ramp=make('off','东匝道','trunk_link',4.8,[[0,0,7],[0,45,7],[16,80,4.5],[48,121,0]]);
const branches=[
  make('main','示例高架','trunk',9,[[0,-480,7],[0,0,7],[0,420,7]]),ramp,
  make('return','对向高架','trunk',9,[[12,420,7],[12,0,7],[12,-480,7]]),
  make('over','上层高架','trunk',9,[[-460,0,15],[0,0,15],[460,0,15]]),
  make('scenic','背景道路','trunk',9,[[42,-490,7],[42,490,7]])];
const access=Object.fromEntries(branches.slice(0,4).map(([id])=>[id,{oneway:'yes',lanes:id==='off'?'1':'2'}]));
const ground=(x,z)=>2+.001*z;
const {fleet}=network(branches,access,[['road','surface','地面支路','primary',0,[[48,121],[322,465]]]],ground);
assert.equal(fleet.ways,4);assert.ok(fleet.nearby({x:0,z:0}));assert.equal(fleet.nearby({x:800,z:800}),false);
const selected=fleet.sources({x:0,z:-77},true);assert.ok(selected.length>16);
assert.ok(selected.some(s=>s.way==='main'&&Math.abs(s.heading)<.001));
assert.ok(selected.some(s=>s.way==='return'&&Math.abs(Math.abs(s.heading)-Math.PI)<.001));
assert.ok(selected.some(s=>s.way==='over'&&s.deckY>16));
const later=fleet.sources({x:0,z:0},false);assert.ok(later.length>5);
assert.ok(later.every(s=>Math.hypot(s.x,s.z)>=166&&Math.hypot(s.x,s.z)<=253));
for(const s of selected.filter(s=>s.way==='main')){
  const c=fleet.create(s);if(!c)continue;
  for(let d=0;d<80;d+=2){
    const p=c.at(d);assert.ok(Math.abs(p.deckY-ground(p.x,p.z)-7)<.045);
    assert.notEqual(p.way,'over');
    assert.ok(Number.isFinite(p.pitch));
  }
}
const nearRamp=fleet.sources({x:12,z:45},true).find(s=>s.way==='off'&&s.deckHeight<6);
assert.ok(nearRamp);
let join;const course=fleet.create(nearRamp,s=>{
  join=s;return {at:d=>({x:s.x+d*.623,z:s.z+d*.782,heading:.674,way:'surface'})};
});
assert.ok(course&&join,'physical ground handoff at the real ramp toe');assert.equal(join.way,'surface');
let prev=course.at(0),onGround=false,sloped=false;
for(let i=1;i<=135;i++){
 const p=course.at(i);assert.ok(Math.hypot(p.x-prev.x,p.z-prev.z)<1.7);
 sloped||=p.pitch<-.05;
 if(p.way==='surface'){onGround=true;assert.equal(p.deckY,undefined);}else assert.ok(p.deckRise>=0&&p.deckRise<=7);
 prev=p;
}
assert.ok(sloped&&onGround);
const fork=make('branch','','trunk_link',5,[[0,-390,4],[45,-90,7],[0,0,7]]),{plans}=network([branches[0],fork],{main:access.main,branch:{oneway:'yes'}});
assert.ok(plans.some(p=>p.kind==='mergeAhead'&&p.guide==='示例高架'));
assert.ok(plans.every(p=>!p.limits?.length));
const inp=JSON.parse(readFileSync('infill/transport.json')),outer=JSON.parse(readFileSync('infill/outer.json'));
for(const row of inp.decks)row[5]=outer.profiles[row[0]]??row[5];
inp.decks.push(...outer.extra);Object.assign(inp.access,outer.access);
const actual=network(inp.decks,inp.access),north={x:6742,z:-15451};
const native=actual.fleet.sources(north,true);assert.ok(native.some(s=>s.way==='deck-1344405642-1184'));
assert.ok(actual.fleet.ways>300&&actual.fleet.slots>1000);
assert.ok(actual.plans.some(p=>p.kind==='mergeAhead')&&actual.plans.some(p=>p.kind==='bendAhead')&&actual.plans.some(p=>p.kind==='rampAhead'));
console.log('Directed decks, ramps, true grade, two-layer crossings, signed joins and city source:',actual.fleet.ways,'ways,',actual.fleet.slots,'slots');
