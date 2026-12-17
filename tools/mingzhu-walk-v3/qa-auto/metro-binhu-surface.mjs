// Run against the existing release map: node qa-auto/metro-binhu-surface.mjs
// Checks the ground footprint, not the interactive ride or actual exit numbers.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {outerFootprints} from '../src/world/flight-city.js';
import {areaAtlas} from '../src/world/area-atlas.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {roadsideWidths} from '../src/core/city-kit.js';
import {footprint,beyondWall,walkingBody} from '../src/roads/road-clearance.js';
import {metroReference,metroInfillPortals,metroInfillStops,metroInfillTimings,metroInfillSurface} from '../src/metro/drive-metro.js';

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
 省文化和非遗馆:[11164390532,117.3187228,31.7427059,9186.28,4201.57,'rim-549421639-2482'],
 // https://www.openstreetmap.org/relation/5964920 in reverse, toward 张洼.
 // The final optional pair is a mapped entrance used ONLY to check the side
 // of the street (OSM 8481937329, 8481937324, 8481937321 respectively).
 // The expo station's two mapped entrances overlap buildings in this game;
 // shop shells also obstruct the nearer apron. Only this game entrance uses
 // the west pavement of 庐州大道 69.83 m from the centre. Not a surveyed exit.
 滨湖会展中心:[3634890871,117.2971205,31.7565705,7135.94,2670.62,'89905567',null,70],
 高王:[2987302580,117.2858507,31.7749324,6063.29,638.27,'734095322',[6041.58,685.6]],
 骆岗:[2987302581,117.2860048,31.7850886,6074.92,-487.48,'734095322',[6040.62,-457.36]],
 南站南广场:[2987302583,117.2859514,31.7945458,6067.11,-1535.69,'803293767',[6081.83,-1588.42]]
};
for(const [line,start] of [[7,'要素大市场'],[1,'紫庐']]){
 const entries=metroInfillPortals[line],stops=metroInfillStops(line);
 const from=metroReference[line].indexOf(start);
 const idx=entries.findIndex(t=>t[1]===start);
 assert(idx>=0&&from>=0);
 assert.deepEqual(entries.slice(idx,idx+5).map(t=>t[1]),metroReference[line].slice(from,from+5));
 assert.deepEqual(stops.map(stop=>stop.surface),entries.map(t=>t[0]));
 assert.deepEqual(stops.map(stop=>stop.exits[0].key),entries.map(t=>t[0]));
 assert(metroInfillTimings(line).every(t=>t>0));
 assert.equal(new Set(entries.map(t=>t[0])).size,entries.length);
}
const zilu=line=>metroInfillPortals[line].find(t=>t[1]==='紫庐');
assert.deepEqual(zilu(1).slice(0,4),zilu(7).slice(0,4),'紫庐 must share one game entrance');
const entries=metroInfillSurface().filter(t=>Object.hasOwn(stations,t[1]));
assert.deepEqual(entries.map(t=>t[1]).sort(),Object.keys(stations).sort());
const asset=name=>read(new URL('../release/assets/'+name,import.meta.url));
const raw=JSON.parse(asset('district.json'));
const {infill,features,roadDetails,luogangMap}=expandMap(raw,asset(raw.pathFile));
const {roads,tags}=infill.outer;
// Line 1 uses core roads; the five Line 7 portals are in the outer tiles.
const layout=roadLayout(features.concat(roads),{...roadDetails,...tags,...infill.transport.access});
const water=[...infill.water,...infill.regional.water.map(w=>w[2]),...Object.values(luogangMap.water)];
const atlas=areaAtlas(features.filter(row=>row[0]==='water').concat(water.map((ring,i)=>['water',i,'','lake',0,ring])));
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
const rings=houses.concat(infill.houses).map(row=>row[2])
 .concat(features.filter(row=>row[0]==='building').map(row=>row[5]));
for(const [key,name,street,[x,z,yaw]] of entries){
 const [osm,,,cx,cz,id,near,radius=near?60:45]=stations[name];
 assert(Math.hypot(x-cx,z-cz)<radius,name+' displaced from station node '+osm);
 if(near)assert(Math.hypot(x-near[0],z-near[1])<10,key+' on wrong side of street');
 const sn=Math.sin(yaw),cs=Math.cos(yaw);
 const at=(d,u)=>[x+sn*d+cs*u,z+cs*d-sn*u];
 const road=layout.ways.find(r=>r.id===id);
 assert(road&&Number(road.tags.width)>0,key+' missing mapped width');
 assert.equal(road.name||'站旁支路',street);
 const {verge,cycle,walk}=roadsideWidths(road);
 const walkCentre=road.width/2+verge+.57+cycle+walk/2;
 const gap=(a,b)=>Math.min(...road.segments.map(s=>layout.distance(s,a,b)));
 for(const side of [-5,0,5]){
  assert(Math.abs(gap(...at(-7.01,side))-walkCentre)<.05,key+' misses footway');
 }
 const walls=rings.filter(ring=>!ring.every(([u])=>u<x-15)&&!ring.every(([u])=>u>x+15)&&
   !ring.every(([,v])=>v<z-15)&&!ring.every(([,v])=>v>z+15));
 // Enclose both the 7.01 m approach and the longest non-lift canopy.
 let clearance=Infinity;
 for(let i=0;i<=82;i++)for(let j=0;j<=26;j++){
  const [u,v]=at(-7.02+i*.22,(j-13)*.24);
  const body=footprint(u,v,yaw,walkingBody);
  assert(!atlas.waterAt(u,v)&&!walls.some(ring=>beyondWall(body,ring)),key+' obstructed');
  for(const s of layout.around(u,v))if(s.road)
   clearance=Math.min(clearance,layout.distance(s,u,v)-s.road.width/2);
 }
 assert(clearance>5&&Number.isFinite(clearance),key+' lane clearance');
 console.log(name,street,'min lane clearance',clearance.toFixed(2),'m');
}
