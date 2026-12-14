// Run against the existing release map: node qa-auto/metro-binhu-surface.mjs
// Checks the ground footprint, not the interactive ride or actual exit numbers.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {expandMap} from '../src/map-paths.js';
import {outerFootprints} from '../src/flight-city.js';
import {areaAtlas} from '../src/area-atlas.js';
import {roadLayout} from '../src/swan-streets.js';
import {roadsideWidths} from '../src/city-kit.js';
import {footprint,beyondWall,walkingBody} from '../src/road-clearance.js';
import {metroReference,metroInfillPortals,metroInfillStops,metroInfillTimings} from '../src/drive-metro.js';

// OpenStreetMap contributors, railway=station, station=subway. lon,lat and
// UTM 50N projected to the origin in flight-city.js, not a geocoded business.
// The old labels 广西路 and 徽富路 describe construction-stage stops.
// https://www.thepaper.cn/newsDetail_forward_9505744 (original sequence)
// https://5b2.cscec.com/xwzx/dtxw/202504/3866672.html (广西路 × 紫云路)
// https://amap.com/ssr/subway/hefei-3401 (operating names and order)
const stations={
 要素大市场:[11164390529,117.2805106,31.7520769,5564.19,3172.86,'rim-89905561-38'],
 滨湖医院:[11164390530,117.2858933,31.7428159,6076.68,4198.01,'rim-512284061-1835'],
 紫庐:[11166738536,117.2971001,31.7427941,7138.17,4197.59,'rim-549421606-2455'],
 嵩山路:[11164390531,117.3095102,31.7428612,8313.62,4186.88,'rim-549421606-2455'],
 省文化和非遗馆:[11164390532,117.3187228,31.7427059,9186.28,4201.57,'rim-549421639-2482']
};
const entries=metroInfillPortals[7];
const stops=metroInfillStops(7);
assert.deepEqual(stops.map(stop=>stop.surface),entries.map(t=>t[0]));
assert.deepEqual(stops.map(stop=>stop.exits[0].key),entries.map(t=>t[0]));
assert(metroInfillTimings(7).every(t=>t>0));
assert.deepEqual(entries.map(t=>t[1]),metroReference[7].slice(-5));
assert.equal(new Set(entries.map(t=>t[0])).size,5);
const asset=name=>read(new URL('../release/assets/'+name,import.meta.url));
const raw=JSON.parse(asset('district.json'));
const {infill}=expandMap(raw,asset(raw.pathFile));
const {roads,tags}=infill.outer;
const layout=roadLayout(roads,tags);
const atlas=areaAtlas([...infill.water,...infill.regional.water.map(w=>w[2])].map((ring,i)=>['water',i,'','lake',0,ring]));
// Load the very same exterior rings used by outer-city.js, without a server.
const fetchBefore=globalThis.fetch;
let houses;
try{
 globalThis.fetch=async url=>{
  assert.equal(url.pathname.split('/').at(-1),'hefei-air.bin');
  return new Response(asset('hefei-air.bin'));
 };
 houses=await outerFootprints();
}finally{globalThis.fetch=fetchBefore;}
assert.equal(houses.length,infill.outer.entrance.length);
for(const [key,name,street,[x,z,yaw]] of entries){
 const [osm,,,cx,cz,id]=stations[name];
 assert(Math.hypot(x-cx,z-cz)<45,name+' displaced from station node '+osm);
 const sn=Math.sin(yaw),cs=Math.cos(yaw);
 const at=(d,u)=>[x+sn*d+cs*u,z+cs*d-sn*u];
 const road=layout.ways.find(r=>r.id===id);
 assert.equal(road.name,street);
 const {verge,cycle,walk}=roadsideWidths(road);
 const walkCentre=road.width/2+verge+.57+cycle+walk/2;
 const gap=(a,b)=>Math.min(...road.segments.map(s=>layout.distance(s,a,b)));
 for(const side of [-5,0,5]){
  assert(Math.abs(gap(...at(-7.01,side))-walkCentre)<.05,key+' misses footway');
 }
 const walls=houses.filter(([,,ring])=>!ring.every(([u])=>u<x-15)&&!ring.every(([u])=>u>x+15)&&
   !ring.every(([,v])=>v<z-15)&&!ring.every(([,v])=>v>z+15));
 // Enclose both the 7.01 m approach and the longest non-lift canopy.
 let clearance=Infinity;
 for(let i=0;i<=82;i++)for(let j=0;j<=26;j++){
  const [u,v]=at(-7.02+i*.22,(j-13)*.24);
  const body=footprint(u,v,yaw,walkingBody);
  assert(!atlas.waterAt(u,v)&&!walls.some(([,,ring])=>beyondWall(body,ring)),key+' obstructed');
  for(const s of layout.around(u,v))if(s.road)
   clearance=Math.min(clearance,layout.distance(s,u,v)-s.road.width/2);
 }
 assert(clearance>5&&Number.isFinite(clearance),key+' lane clearance');
 console.log(name,street,'min lane clearance',clearance.toFixed(2),'m');
}
