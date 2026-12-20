import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {streetNavigation,laneShift} from '../src/roads/street-navigation.js';
import {cityGroundFeed,localGroundBudget} from '../src/traffic/city-ground-fleet.js';
import {roamingTraffic} from '../src/traffic/roaming-traffic.js';
const read=name=>JSON.parse(readFileSync(new URL('../'+name,import.meta.url)));
const widths={motorway:11,trunk:10.5,primary:9,secondary:8,tertiary:7,residential:5.5};
function graph(roads,tags){
 const nav=streetNavigation(roads,tags);
 for(const s of nav.segments)s.width=+tags[s.way]?.width||+tags[s.way]?.lanes*3.25||widths[s.type]||4.6;
 return [nav,cityGroundFeed(nav,tags)];
}
test('only motor-permitted real ground streets admit deterministic correctly directed lane slots without near-view refill',()=>{
 const rows=[],tags={};
 function road(id,type,z,detail={},height=0){
  rows.push(['road',id,id,type,0,[[-250,z,height],[250,z,height]]]);tags[id]=detail;
 }
 road('road','primary',0,{oneway:'yes',lanes:'3'});road('backwards','tertiary',14,{oneway:'-1',lanes:'2'});
 road('local','residential',24);road('foot','footway',38);road('hidden','trunk',44,{tunnel:'yes'});
 road('above','trunk',54,{bridge:'viaduct'});road('upper','secondary',58,{},5);
 road('private','primary',69,{access:'private'});road('motor','residential',71,{motorcar:'no'});road('driveway','service',75,{service:'driveway'});
 road('325126419','tertiary',84);road('underground','primary',90,{layer:'-1'});
 const [nav,feed]=graph(rows,tags),observer={x:0,z:20};
 const {sources,rank}=feed.select(observer,true);assert.equal(rank,3);
 assert.deepEqual(new Set(sources.map(s=>s.way)),new Set(['road','backwards','local']));
 assert.equal(new Set(sources.map(s=>s.id)).size,sources.length);assert.deepEqual(feed.select(observer,true).sources,sources);
 for(const p of sources){
  const [snapshot]=nav.nearby(p);const s=snapshot.s,a=nav.nodes[s.a],b=nav.nodes[s.b],along=Math.cos(p.heading-Math.atan2(b.x-a.x,b.z-a.z))>0;
  assert(along?s.forward:s.backward);assert(Math.abs(Math.abs(laneShift(s,along?s.a:s.b,p.fleetLane))-snapshot.gap)<.001);
  const d=Math.hypot(p.x,p.z-20);assert(d>=16&&d<=188);
 }
 const refill=feed.select(observer,false).sources;assert(refill.length);
 for(const p of refill){const dx=-p.x,dz=20-p.z,d=Math.hypot(dx,dz);
  assert(d>=165&&d<=248);assert((Math.sin(p.heading)*dx+Math.cos(p.heading)*dz)/d>=.27);}
});
test('localized budgets keep residential streets quieter, night lighter and the original pilot cap; no all-city resident cache',()=>{
 const [,feed]=graph([['road','a','a','residential',0,[[0,0],[400,0]]]],{});
 assert.equal(feed.select({x:200,z:0},true).rank,1);
 for(const smooth of [false,true])for(const rank of [1,2,3]){
  assert(localGroundBudget(rank,smooth,45)<localGroundBudget(rank,smooth,630));
  if(rank>1)assert(localGroundBudget(rank-1,smooth,630)<localGroundBudget(rank,smooth,630));
 }
 assert.equal(localGroundBudget(3,false,630),22);assert.equal(localGroundBudget(3,true,630),16);
 for(let x=0;x<4500;x+=120)feed.select({x,z:x},true);
 assert.equal(feed.cachedTiles,72);assert.equal(feed.select({x:4500,z:4500},true).rank,0);
});
test('packaged map ground network in each landmark plus the outer grid yields legal continuous trajectories, not decorative points',()=>{
 const names=['base/assets/district.json',...['swan','hefei-south','old-town','luogang','leijie','dashu','feicui','nanyan','botanic'].map(k=>'src/assets/'+k+'-map.json'),'infill/outer.json'];
 // Keep the regional map packages separate to exercise the real per-source tags. The full game
 // joins them beforehand; disconnected package-boundary stubs are rejected by live routes too.
 for(const name of names){
  const d=read(name),roads=d.features??d.roads,tags=d.roadDetails??d.tags??{},[nav,feed]=graph(roads,tags);
  const roaming=roamingTraffic(nav,{width:s=>s.width,bridges:new Set(),inside:()=>true,allowRoad:feed.allows,random:()=>.367});
  let route,spawn,origin;
  for(const s of nav.segments){
   if(feed.allows(s)<2||s.len<28)continue;
   const a=nav.nodes[s.a],b=nav.nodes[s.b];origin={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
   for(const src of feed.select(origin,true).sources.slice(0,50)){if((route=roaming.create(src))){spawn=src;break;}}
   if(route)break;
  }
  assert.ok(route,name+' supplies no traversable traffic');
  const p=route.at(0);assert(Math.hypot(p.x-spawn.x,p.z-spawn.z)<.02,name+': lane starts on its measured coordinate');
  for(let f=0;f<100;f+=2){const x=route.at(f),y=route.at(f+2);assert(Math.hypot(x.x-y.x,x.z-y.z)<2.03,name+': public route continuity');}
 }
});

test('Huizhou Avenue feeder has lawful 3.25m single-direction slots outside the camera bubble; no fabricated two-way escape',()=>{
 const d=read('infill/ground.json'),tags=d.details,[nav,feed]=graph(d.roads,tags);
 const observer={x:5613.114,z:-1209.987},sources=feed.select(observer,true).sources;
 const picks=sources.filter(p=>['fill-763351696-2019','fill-298578945-519'].includes(p.way));
 assert(picks.length>0);
 for(const p of picks){const s=nav.nearby(p)[0].s;assert(s.forward&&!s.backward);assert.equal(s.width,3.25);assert(Math.hypot(p.x-observer.x,p.z-observer.z)>=16);}
 const [testNav,testFeed]=graph([['road','two','two','primary',0,[[0,0],[200,0]]]],{two:{lanes:'1'}});
 assert.equal(testFeed.allows(testNav.segments[0]),0);assert.equal(testFeed.select({x:40,z:5},true).sources.length,0);
});
