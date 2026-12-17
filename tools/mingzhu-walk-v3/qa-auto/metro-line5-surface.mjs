// node qa-auto/metro-line5-surface.mjs — no server, rebuild or GPU needed.
// Geometry only: the interactive journey and dynamic obstacles need a game run.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {metroInfillPortals,metroInfillStops,metroReference} from '../src/metro/drive-metro.js';
import {expandMap} from '../src/world/map-paths.js';
import {outerFootprints} from '../src/world/flight-city.js';
import {areaAtlas} from '../src/world/area-atlas.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {roadsideWidths} from '../src/core/city-kit.js';
import {roadsidePlan} from '../src/roads/road-gardens.js';
import {streetSections} from '../src/roads/street-sections.js';
import {footprint,beyondWall,walkingBody,laneReservations} from '../src/roads/road-clearance.js';

// OpenStreetMap contributors, railway=station, NOT exit numbers. See stop_areas
// 15038644, 15038645, 15038646, 12395456 and northbound relation 12385669.
// https://www.openstreetmap.org/relation/12385669
// https://ditu.amap.com/ssr/subway/hefei-3401 (operating order, reversed here)
// Station node, WGS84 lon/lat, local UTM 50N x/z, supporting road, max offset.
// 市第三医院 uses a clear apron ~62 m from the centre. At 休宁路, the old
// 25 m pocket collided with shops; follow the same road to ~40.27 m.
// 凌大塘 uses an unnamed service carriageway, NOT 南二环主路.
const stations={
 市第三医院:[9938215095,117.2652005,31.8306564,4092.95,-5533.21,'fill-116854913-90',65],
 休宁路:[9938306034,117.2634461,31.8204665,3929.67,-4403.35,'fill-320617476-769',42],
 凌大塘:[9938306033,117.2712511,31.8161673,4669.52,-3928.65,'fill-926487365-2282',45],
 望湖城西:[8478652624,117.2830962,31.8110768,5792.05,-3367.28,'512283960',30]
};
const names=Object.keys(stations);
const entries=metroInfillPortals[5].filter(row=>names.includes(row[1]));
assert.deepEqual(entries.map(row=>row[1]),names);
assert.equal(new Set(entries.map(row=>row[0])).size,names.length);
const south=metroReference[5].indexOf('合肥南站');
assert.deepEqual(metroReference[5].slice(south-names.length,south),names);
const stops=metroInfillStops(5);
for(const [key,name] of entries){
 const stop=stops.find(s=>s.name===name);
 assert.equal(stop.surface,key);
 assert.equal(stop.exits[0].key,key);
 assert.match(stop.exits[0].label,/示意/);
}

const asset=name=>read(new URL('../release/assets/'+name,import.meta.url));
const raw=JSON.parse(asset('district.json'));
const {features,roadDetails,infill:f,southMap,oldTownMap,luogangMap}=expandMap(raw,asset(raw.pathFile));
const rows=features.concat(f.outer.roads);
const layout=roadLayout(rows,{...roadDetails,...f.outer.tags,...f.transport.access});
const waterRings=[...f.water,...f.regional.water.map(r=>r[2]),...southMap.ponds,
 ...oldTownMap.water.map(r=>r[3]),...Object.values(luogangMap.water)];
const atlas=areaAtlas(features.filter(r=>r[0]==='water').concat(waterRings.map((ring,i)=>['water',i,'','lake',0,ring])));
const water=(x,z)=>atlas.waterAt(x,z);
const original=globalThis.fetch;
let outer;
try{
 globalThis.fetch=async url=>{
  assert.equal(url.pathname.split('/').at(-1),'hefei-air.bin');
  return new Response(asset('hefei-air.bin'));
 };
 outer=await outerFootprints();
}finally{globalThis.fetch=original;}
assert.equal(outer.length,f.outer.entrance.length);
const walls=outer.concat(f.houses).map(r=>r[2]).concat(features.filter(r=>r[0]==='building').map(r=>r[5]));
const [left,top,right,bottom]=f.outer.bounds;

// Run the real strip placement and query its walk/cycle bands. The no-op
// render objects intentionally don't upload vertex buffers or create a canvas.
const T={
 Group:class{add(){}},Color:class{set(){}},Mesh:class{userData={}},
 MeshStandardMaterial:class{userData={}},Float32BufferAttribute:class{},
 BufferGeometry:class{setAttribute(){}addGroup(){}setIndex(){}computeVertexNormals(){}}
};
const plan=roadsidePlan(layout,rows,entries.map(r=>r[3]),water,laneReservations());
for(const [key,name,street,[x,z,a]] of entries){
 const [id,,,cx,cz,way,limit]=stations[name];
 assert(Math.hypot(x-cx,z-cz)<limit,name+' too far from OSM node '+id);
 const road=layout.ways.find(r=>r.id===way);
 assert(road&&Number(road.tags.width)>0,key+' missing road');
 assert.equal(road.name||(name==='凌大塘'?'南二环路辅路':''),street);
 const {verge,cycle,walk}=roadsideWidths(road);
 const centre=road.width/2+verge+.57+cycle+walk/2;
 const at=(d,u)=>[x+Math.sin(a)*d+Math.cos(a)*u,z+Math.cos(a)*d-Math.sin(a)*u];
 const sections=streetSections(T,new T.Group(),()=>0,layout,plan,water,{nearPlant:()=>false},
  laneReservations(),[],f.districts.walks.concat(f.outer.walks));
 for(let tick=0;tick<60;tick++){
  sections.update(x,z,false);
  if(sections.ready)break;
 }
 assert(sections.ready,key+' tile loading');
 for(const side of [-.8,0,.8]){
  const p=at(-7.01,side);
  const gap=Math.min(...road.segments.map(s=>layout.distance(s,...p)));
  assert(Math.abs(gap-centre)<.05,key+' misses mapped walk centre');
  assert.equal(sections.surface(...p),'walk',key+' on cycle lane or missing pavement');
 }
 const local=walls.filter(ring=>!ring.every(([u])=>u<x-15)&&!ring.every(([u])=>u>x+15)&&
   !ring.every(([,v])=>v<z-15)&&!ring.every(([,v])=>v>z+15));
 let clearance=Infinity;
 for(let i=0;i<=82;i++)for(let j=-13;j<=13;j++){
  const [u,v]=at(-7.02+i*.22,j*.24);
  assert(u>left+.48&&u<right-.48&&v>top+.48&&v<bottom-.48,key+' beyond map');
  const body=footprint(u,v,a,walkingBody);
  assert(!water(u,v)&&!local.some(ring=>beyondWall(body,ring)),key+' blocked');
  for(const s of layout.around(u,v))if(s.road)clearance=Math.min(clearance,layout.distance(s,u,v)-s.road.width/2);
 }
 assert(Number.isFinite(clearance)&&clearance>5,key+' lane clearance');
 console.log(name,street,'walk; lane clearance',clearance.toFixed(2),'m');
}
