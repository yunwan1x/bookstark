// Reusable offline entrance approach and body-clearance acceptance.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {outerFootprints} from '../src/world/flight-city.js';
import {areaAtlas} from '../src/world/area-atlas.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {roadsideWidths} from '../src/core/city-kit.js';
import {footprint,beyondWall,walkingBody} from '../src/roads/road-clearance.js';

export async function auditMetroSurface(entries,stations,additional=()=>{}){
const asset=name=>read(new URL('../release/assets/'+name,import.meta.url));
const raw=JSON.parse(asset('district.json'));
const {infill,features,roadDetails,luogangMap}=expandMap(raw,asset(raw.pathFile));
const {roads,tags}=infill.outer;
const layout=roadLayout(features.concat(roads),{...roadDetails,...tags,...infill.transport.access});
const water=[...infill.water,...infill.regional.water.map(w=>w[2]),...Object.values(luogangMap.water)];
const atlas=areaAtlas(features.filter(row=>row[0]==='water').concat(water.map((ring,i)=>['water',i,'','lake',0,ring])));
// Read the same exterior building rings as the game, without a web server.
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
let minimum=Infinity;
for(const [key,name,street,[x,z,yaw]] of entries){
 const [osm,,,cx,cz,id,radius=45]=stations[name];
 const offset=Math.hypot(x-cx,z-cz);
 assert(offset<radius,name+' displaced from station node '+osm);
 additional(name,x,z,layout);
 const sn=Math.sin(yaw),cs=Math.cos(yaw);
 const at=(d,u)=>[x+sn*d+cs*u,z+cs*d-sn*u];
 const road=layout.ways.find(r=>r.id===id);
 assert(road&&Number(road.tags.width)>0,key+' missing mapped width');
 assert.equal(road.name||'站旁支路',street);
 const {verge,cycle,walk}=roadsideWidths(road);
 const walkCentre=road.width/2+verge+.57+cycle+walk/2;
 const gap=(a,b)=>Math.min(...road.segments.map(s=>layout.distance(s,a,b)));
 for(const side of [-5,0,5])
  assert(Math.abs(gap(...at(-7.01,side))-walkCentre)<.05,key+' misses footway');
 const walls=rings.filter(ring=>!ring.every(([u])=>u<x-15)&&!ring.every(([u])=>u>x+15)&&
   !ring.every(([,v])=>v<z-15)&&!ring.every(([,v])=>v>z+15));
 // Same 83 × 27 body samples as metro-binhu-surface: approach and canopy.
 let clearance=Infinity;
 for(let i=0;i<=82;i++)for(let j=0;j<=26;j++){
  const [u,v]=at(-7.02+i*.22,(j-13)*.24);
  const body=footprint(u,v,yaw,walkingBody);
  assert(!atlas.waterAt(u,v)&&!walls.some(ring=>beyondWall(body,ring)),key+' obstructed at '+i+','+j);
  for(const s of layout.around(u,v))if(s.road)
   clearance=Math.min(clearance,layout.distance(s,u,v)-s.road.width/2);
 }
 assert(clearance>5&&Number.isFinite(clearance),key+' lane clearance '+clearance);
 minimum=Math.min(minimum,clearance);
 console.log(name,street,'station offset',offset.toFixed(2),'m; lane clearance',clearance.toFixed(2),'m');
}
console.log(entries.length,'surface portals;',entries.length*83*27,'samples; min lane clearance',minimum.toFixed(2),'m');
return {count:entries.length,minimum};
}
