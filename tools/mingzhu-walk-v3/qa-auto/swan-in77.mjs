// From tools/mingzhu-walk-v3 after a build: node qa-auto/swan-in77.mjs
// Static geometry + instantiated shop colliders. No browser or gameplay claims.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {auditPortalShops,runtimeShopColliders} from './metro-portal-runtime-shops.mjs';
const src=JSON.parse(readFileSync('src/assets/swan-map.json'));
const raw=JSON.parse(readFileSync('release/assets/district.json'));
const game=expandMap(raw,readFileSync('release/assets/'+raw.pathFile));
const outer=src.features.find(r=>r[1]==='916230736')[5];
const parts=[['776715368',6,19.5],['332629242',50,240.2],['332629237',24,78],['331960873',24,78]];
assert(!game.features.some(r=>r[1]==='916230736'));
assert(!('916230736' in game.buildingLevels));
const rings=parts.map(([id,floors,height])=>{
 const rows=game.features.filter(r=>r[1]===id);
 assert.equal(rows.length,1,id);
 const [kind,,name,type,h,ring]=rows[0];
 assert.equal(kind,'building');assert.equal(type,'commercial');
 assert.equal(h,height);assert.equal(game.buildingLevels[id],floors);
 if(floors===6)assert.equal(name,'合肥银泰in77');
 assert.deepEqual(ring[0],ring.at(-1));
 return ring;
});
// All exterior edges survive exactly once; internal edges cancel in pairs.
// Integer decimetres avoid float cancellation. Check each part separately.
function geometry(rows){
 const boundary=new Set(),areas=[];
 let shared=0;
 for(const ring of rows){
  let area=0;
  for(let i=1;i<ring.length;i++){
   const [x,z]=ring[i-1].map(n=>Math.round(10*n)),[X,Z]=ring[i].map(n=>Math.round(10*n));
   const a=[x,z]+'>'+[X,Z],b=[X,Z]+'>'+[x,z];
   assert.notEqual(a,b);assert(!boundary.has(a));
   if(boundary.delete(b))shared++;else boundary.add(a);
   area+=x*Z-z*X;
  }
  areas.push(area);
 }
 return {boundary,shared,areas};
}
const before=geometry([outer]),after=geometry(rings);
assert.deepEqual(after.boundary,before.boundary);
assert.equal(after.shared,6);
assert.deepEqual(after.areas,[3425770,384375,311047,273768]);
assert.equal(after.areas.reduce((a,b)=>a+b),before.areas[0]);
// Same building containment path as swanStreets: a grid across the lot plus
// both sides of all boundaries and party walls, including sub-step seams.
const layout=paths=>roadLayout(paths.map((r,i)=>['building',String(i),'','commercial',0,r]),{});
const a=layout([outer]),b=layout(rings);
let checks=0;
function check(x,z){
 checks++;
 if(a.free(x,z)!==b.free(x,z))assert.fail('ground occupancy changed at '+[x,z]);
}
for(let i=0;i<=500;i++)for(let j=0;j<=322;j++)check(168.125+.5*i,-3255.125+.5*j);
for(const ring of rings)for(let i=1;i<ring.length;i++){
 const [x,z]=ring[i-1],[X,Z]=ring[i],dx=X-x,dz=Z-z,n=Math.hypot(dx,dz);
 for(let j=0;j<=100;j++)for(const offset of [-.43,-.01,.01,.43])
  check(x+dx*j/100+offset*dz/n,z+dz*j/100-offset*dx/n);
}
const yaw=Math.atan2(28.7,198.2),pose=[305.7-Math.sin(yaw)*20,-3238.05-Math.cos(yaw)*20,yaw];
const layoutAll=roadLayout(game.features,game.roadDetails);
const probe=auditPortalShops([['swanIn77','合肥银泰in77','祁门路',pose]],runtimeShopColliders(game.infill));
assert.deepEqual(probe.conflicts,[]);
for(let i=0;i<=82;i++)for(let j=-13;j<=13;j++){
 const d=i*.22-7.02,u=j*.24;
 assert(layoutAll.free(pose[0]+Math.sin(yaw)*d+Math.cos(yaw)*u,pose[1]+Math.cos(yaw)*d-Math.sin(yaw)*u,.45));
}
console.log(JSON.stringify({checks,area:before.areas[0]/200,edges:after.boundary.size,shared:after.shared,pose,probe}));
