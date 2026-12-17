// After building the map: node qa-auto/metro-portal-runtime-shops.mjs
// --baseline prints conflicts as JSON without gating; no exceptions in normal mode.
// Supplements metro-surface-shared (roads/water/buildings); not a live trip test.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {metroInfillPortals,metroInfillSurface} from '../src/metro/drive-metro.js';
import {expandMap} from '../src/world/map-paths.js';
import {installInfill} from '../src/world/infill.js';
import {walkingBody} from '../src/roads/road-clearance.js';

function loadInfill(){
 const asset=file=>readFileSync(new URL('../release/assets/'+file,import.meta.url));
 const raw=JSON.parse(asset('district.json'));
 return expandMap(raw,asset(raw.pathFile)).infill;
}

// Use the production shell grouper, spatial index and walking-body test. Skip
// GPU work and non-shop obstacles; deferring a mesh does not suppress its wall.
export function runtimeShopColliders({districts,outer}=loadInfill()){
 const T={Color:class{},MeshBasicMaterial:class{userData={};customProgramCacheKey(){return 'qa';}}};
 let first,rendered=0;
 const shops=installInfill(T,{},{
  houses:[],extensions:[],water:[],outer:{bounds:outer.bounds},districts:{...districts,bays:[]}
 },()=>0,()=>{},{defer(ring){first??=ring[0];rendered++;return true;}});
 assert(shops.arcadeBodies>0,'missing generated shops');
 assert.equal(shops.arcadeBodies,rendered,'each shop shell needs a collider');
 assert(shops.blocked(...first,0,false,walkingBody,0),'sample shop wall must block a pedestrian');
 return shops;
}

// Pass a candidate set in metroInfillSurface format to preview before editing
// routes. Reuse the same shops instance for repeated checks.
export function auditPortalShops(entries=metroInfillSurface(),shops=runtimeShopColliders()){
 const conflicts=[];
 for(const [key,name,street,pose] of entries){
  assert(pose.length===3&&pose.every(Number.isFinite),key+' invalid pose');
  const [x,z,a]=pose,sn=Math.sin(a),cs=Math.cos(a);
  const blocked=(d,u)=>shops.blocked(x+sn*d+cs*u,z+cs*d-sn*u,0,false,walkingBody,a);
  // The 83 x 27 grid misses the two exact interaction points.
  const spawnBlocked=blocked(0,0),walkEndBlocked=blocked(-7.01,0);
  let centre=0,inner=0,path=0,canopy=0;
  for(let i=0;i<=82;i++)for(let j=-13;j<=13;j++){
   if(!blocked(-7.02+i*.22,j*.24))continue;
   if(i>=34){canopy++;continue;} // d=.46..11.02, behind the entrance
   path++; // d=-7.02..+.24, |u|<=3.12
   if(Math.abs(j)<=4)inner++;
   if(j===0)centre++;
  }
  if(spawnBlocked||walkEndBlocked||path||canopy)
   conflicts.push({key,name,street,pose,spawnBlocked,walkEndBlocked,centre,inner,path,canopy});
 }
 return {tested:entries.length,samples:entries.length*83*27,arcadeBodies:shops.arcadeBodies,conflicts};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const entries=metroInfillSurface(),unique=new Map(entries.map(row=>[row[0],row]));
 assert(entries.length>0&&unique.size===entries.length,'missing or duplicate ground portals');
 // Deduplication must not hide a second entrance pose on another line.
 for(const row of Object.values(metroInfillPortals).flat())
  assert.deepEqual(unique.get(row[0])?.slice(0,4),row.slice(0,4),row[0]+' inconsistent transfer portal');
 const report=auditPortalShops(entries);
 console.log(JSON.stringify(report,null,2));
 if(report.conflicts.length&&!process.argv.slice(2).includes('--baseline'))process.exitCode=1;
}
