// No GPU required. Test graph semantics separately from the game photographs.
import assert from 'node:assert/strict';
import {streetNavigation} from '../src/roads/street-navigation.js';
import {elevatedPlan,roadLimits} from '../src/roads/elevated-guide.js';
function plan({sign=1,reverse=false,cut=false,roof=false,length=1300,closed=false}={}){
 const deck=(id,name,type,points)=>[id,name,type,type==='trunk'?11:6,1,points];
 const main=[[0,length,7],[0,0,7],[0,-400,7]];
 const link=[[0,0,cut?14:7],[.5*sign,-15,7],[70*sign,-180,0]];
 const decks=[deck('a','示例高架','trunk',reverse?main.reverse():main),
   deck('b','','trunk_link',link),deck('c','平行高架','trunk',[[1300,1100,8],[1300,0,8]])];
 if(roof)decks.push(deck('roof','横跨高架','trunk',[[-500,55,13],[500,55,13]]));
 const access={a:{oneway:reverse?'-1':'yes'},b:{oneway:closed?'-1':'yes'}};
 const rows=decks.map(([id,n,t,,,pts])=>['road',id,n,t,1,pts]);
 rows.push(['road','ordinary','出口路','primary',0,[[70*sign,-180],[70*sign,-390]]]);
 const nav=streetNavigation(rows,access,new Set(Object.keys(access)));
 return elevatedPlan(nav,rows,access,{access,decks},()=>0,new Map());
}
const normal=plan();
assert.deepEqual(normal,plan());
for(const sign of [-1,1])for(const reverse of [false,true]){
 const {plans,forks}=plan({sign,reverse});
 assert.equal(forks.length,1);
 const boards=plans.filter(p=>p.fork!=null).sort((a,b)=>b.z-a.z);
 assert.deepEqual(boards.map(b=>b.distance),[1000,500,55]);
 assert.ok(boards.every(p=>Math.abs(p.z-p.distance)<.001&&p.dz===-1&&p.exits[sign>0?1:0].side===sign));
 assert.equal(plans.find(p=>p.kind==='confirm').dest.name,'出口路');
 assert.ok(plans.filter(p=>p.way==='c').every(p=>p.kind==='identity'&&p.both));
}
for(const opts of [{cut:true},{closed:true}])assert.equal(plan(opts).forks.length,0);
const short=plan({length:265});assert.deepEqual(short.plans.filter(p=>p.kind==='advance').map(p=>p.distance),[200]);
const covered=plan({roof:true});assert.ok(covered.plans.some(p=>p.kind==='fork'&&Math.abs(p.z-55)>6));
assert.deepEqual(roadLimits({}),[]);
assert.deepEqual(roadLimits({maxspeed:'80',maxheight:'4.5',hgv:'no'}),['80','4.5m','禁货']);
assert.deepEqual(roadLimits({maxspeed:'unknown',maxheight:'none'}),[]);
console.log('Directional, reverse, detached, stacked, constrained, deterministic and restriction checks passed');

import {readFileSync} from 'node:fs';
import {guideProfile,plazaPhysics,plazaTrack,toWorld} from '../src/roads/expressway-kit.js';
const region=JSON.parse(readFileSync('infill/guide-data.json'));
assert.equal(guideProfile('motorway',{},region.samples).lanes,4);
assert.equal(guideProfile('trunk',{},region.samples).speed,80);
assert.equal(guideProfile('motorway',{maxspeed:60},region.samples).speed,60);
function station(reverse=false,blocked){
 const rows=[['road','ab','合肥绕城高速','motorway',0,[[300,450],[300,-500]]],
   ['road','r','','motorway_link',0,reverse?[[0,-400],[0,400]]:[[0,400],[0,-400]]]];
 const tags={ab:{oneway:'yes'},r:{oneway:reverse?'-1':'yes'}};
 const nav=streetNavigation(rows,tags);
 const data={tags:{ab:{toll:'yes',ref:'G4001'}},tolls:[['10',0,0,'集贤路','in'],['11',300,0,'路段','out'],['12',30,100,'无匹配','in']]};
 return elevatedPlan(nav,rows,tags,{access:{},decks:[]},()=>0,new Map(),data,undefined,undefined,blocked);
}
assert.deepEqual(station(),station());
for(const rev of [true,false]){
 const {plans,plazas}=station(rev);
 assert.equal(plazas.length,1);
 const [p]=plazas,physics=plazaPhysics(plazas,()=>0);
 assert.equal(p.layout.lanes.length,8);
 assert.ok(plans.some(board=>board.kind==='tollAhead'&&board.distance===board.z));
 assert.ok(plans.some(board=>board.kind==='main'&&board.motorway));
 assert.ok(plazaTrack(p,0).right-plazaTrack(p,0).left>45);
 for(const end of [-1,1]){
   const r=plazaTrack(p,p.layout.extent*end);
   assert.equal(r.right-r.left,p.width);
 }
 const laneSeeds=new Set();
 for(const [i,l] of p.layout.lanes.entries()){
   const seed=(i+.5)/p.layout.lanes.length;
   const q=physics.distribute({x:0,z:0,way:'r'},seed);
   laneSeeds.add(q.x);
   assert.ok(Math.abs(q.x-l.x)<.0001);
   assert.ok(l.w>=(l.label.includes('人工')?3.2:3.5));
   for(let v=-p.layout.extent;v<=p.layout.extent;v++){
     const point=physics.distribute({x:0,z:v,way:'r'},seed);
     const r=plazaTrack(p,v);
     assert.ok(point.x>r.left+1&&point.x<r.right-1);
     assert.ok(!physics.blocked(point.x,point.z,0,true));
     assert.equal(physics.level(point.x,point.z,0,1),0);
   }
 }
 assert.equal(laneSeeds.size,p.layout.lanes.length);
 for(const x of p.layout.islands)assert.ok(physics.blocked(...toWorld(p,x,0),0,true));
 const track=physics.route([{x:0,z:130},{x:0,z:0,way:'r'},{x:0,z:-130,way:'r'}]);
 assert.ok(track.some(pt=>pt.z===0)&&track.every(pt=>!physics.blocked(pt.x,pt.z,0,true)));
 assert.equal(physics.pace(0,0,9),Infinity);
 assert.ok(physics.pace(0,0,0)<6);
}
const squeezed=station(false,(x,z)=>x>10||x< -19).plazas[0].layout;
assert.ok(squeezed.lanes.length>=3&&squeezed.lanes.length<8&&squeezed.left>=-20&&squeezed.right<=11);
console.log('Verified toll anchoring, full-width ETC lanes, shoulders, physical islands, NPC routes, terrain and speed zones');
