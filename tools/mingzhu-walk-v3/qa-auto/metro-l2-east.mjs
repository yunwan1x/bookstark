// Run after building the release map: node qa-auto/metro-l2-east.mjs
// OpenStreetMap contributors (ODbL), station centres, NOT street exit numbers.
// https://api.openstreetmap.org/api/0.6/nodes.json?nodes=3634890888,3634890889,3634890890,3634890891,3634890892
// https://amap.com/ssr/subway/hefei-3401 (operating station order)
import assert from 'node:assert/strict';
import {auditMetroSurface} from './metro-surface-shared.mjs';
import {botanicMetroStops} from '../src/landmarks/parks/botanic-transit.js';
import {metroReference,metroInfillPortals,metroInfillStops,metroInfillSurface,
 metroInfillTimings,metroConcourseTransfer} from '../src/metro/drive-metro.js';
import {streetSections} from '../src/roads/street-sections.js';
import {roadsidePlan} from '../src/roads/road-gardens.js';
import {laneReservations,walkingBody} from '../src/roads/road-clearance.js';
import {readFileSync} from 'node:fs';
import {installInfill} from '../src/world/infill.js';
import {expandMap} from '../src/world/map-paths.js';

// WGS84 longitude, latitude; local UTM 50N x,z; approach road id; max offset.
const stations={
 西七里塘:[3634890892,117.2254075,31.8542739,321.94,-8142.47,'fill-522163109-1738',45],
 五里墩:[3634890891,117.2355608,31.8529118,1282.82,-7993.53,'fill-918962692-2248',45],
 // Avoid shop shells between the station centres and the game entrances.
 三里庵:[3634890890,117.2505061,31.8567465,2695.76,-8421.74,'fill-197107465-136',65],
 安农大:[3634890889,117.2597638,31.860161,3570.65,-8802.26,'fill-305869156-620',80],
 三孝口:[3634890888,117.2698517,31.8631591,4524.13,-9136.9,'fill-325354956-819',60]
};
const routes=Object.fromEntries([2,3,5].map(id=>[id,{stops:metroInfillStops(id)}]));
const stops=[...botanicMetroStops,...routes[2].stops];
const from=metroReference[2].indexOf(stops[0].name);
assert.deepEqual(stops.map(s=>s.name),metroReference[2].slice(from,from+stops.length));
assert.deepEqual(routes[2].stops.slice(0,5).map(s=>s.name),Object.keys(stations));
assert.equal(metroInfillTimings(2).length,stops.length-botanicMetroStops.length);
assert(metroInfillTimings(2).every(t=>t>0));
for(const [name,id] of [['西七里塘',3],['三孝口',5]]){
 const portal=line=>metroInfillPortals[line].find(row=>row[1]===name);
 assert.equal(portal(2),portal(id),name+' must reuse its original surface entrance');
 assert.equal(metroConcourseTransfer(routes,name,2),String(id));
 assert.equal(metroConcourseTransfer(routes,name,id),'2');
 assert.equal(metroConcourseTransfer({[id]:routes[id]},name,id),0);
}
const entries=metroInfillSurface().filter(row=>Object.hasOwn(stations,row[1]));
assert.deepEqual(entries.map(row=>row[1]).sort(),Object.keys(stations).sort());
for(const stop of routes[2].stops.slice(0,5)){
 assert.equal(stop.exits[0].key,stop.surface);
 assert.match(stop.exits[0].label,/示意/);
}

// Verify the narrow Huoshan Road exception using the real tile/strip builder.
// No GPU required. The live game checks the populated street in qa_metro_district.
const T={
 Group:class{add(){}},Color:class{set(){}},Mesh:class{userData={}},
 MeshStandardMaterial:class{userData={}},Float32BufferAttribute:class{},
 MeshBasicMaterial:class{userData={};customProgramCacheKey(){return 'qa';}},
 BufferGeometry:class{setAttribute(){}addGroup(){}setIndex(){}computeVertexNormals(){}}
};
// Retail arcades are generated after the base building survey. An entrance
// that clears OSM walls can still collide with a generated shop at runtime.
const asset=file=>readFileSync(new URL('../release/assets/'+file,import.meta.url));
const raw=JSON.parse(asset('district.json'));
const {arcades}=expandMap(raw,asset(raw.pathFile)).infill.districts;
const shops=installInfill(T,{},{
 houses:[],extensions:[],water:[],districts:{tile:160,tiles:[],arcades}
},()=>0,()=>{},{defer:()=>true});
assert(shops.arcadeBodies>0);
for(const [key,,,[x,z,a]] of entries){
 const sn=Math.sin(a),cs=Math.cos(a);
 for(let i=0;i<=82;i++)for(let j=-13;j<=13;j++){
  const d=-7.02+i*.22,u=j*.24;
  assert(!shops.blocked(x+sn*d+cs*u,z+cs*d-sn*u,0,false,walkingBody,a),key+' shop collision');
 }
}
await auditMetroSurface(entries,stations,(name,x,z,layout)=>{
 if(name!=='安农大')return;
 const angle=entries.find(row=>row[1]===name)[3][2];
 const [sn,cs]=[Math.sin(angle),Math.cos(angle)];
 const road=layout.ways.find(r=>r.id===stations[name][5]);
 const dry=()=>false,plan=roadsidePlan(layout,[],entries.map(row=>row[3]),dry,laneReservations());
 assert.equal(road.width,3.25);
 assert(!plan.eligible(road),'do not enable general narrow-road generation');
 const section=streetSections(T,new T.Group(),()=>0,layout,plan,dry,{nearPlant:dry},laneReservations(),[]);
 for(let i=0;i<20;i++){
  section.update(x,z,false);
  if(section.ready)break;
 }
 assert(section.ready,'street sections built');
 const strip=(u,d=0)=>section.surface(x+cs*u+sn*(d-7.01),z-sn*u+cs*(d-7.01));
 for(let u=-5;u<=5;u++)for(const d of [-.8,0,.8])assert.equal(strip(u,d),'walk');
 for(const u of [-10,15])assert.equal(strip(u),undefined,'bounded game landing');
 assert.equal(strip(0,-2),undefined,'no new cycle lane');
});
