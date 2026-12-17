// Run from tools/mingzhu-walk-v3 after building. This checks the mapped
// shoreline and static geometry; live walking also needs trees and station props.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tvLookout} from '../src/landmarks/swan/swan-lake.js';
import {expandMap} from '../src/world/map-paths.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {walkingBody} from '../src/roads/road-clearance.js';
import {runtimeShopColliders} from './metro-portal-runtime-shops.mjs';

const asset=name=>readFileSync('release/assets/'+name);
const raw=JSON.parse(asset('district.json'));
const {features,roadDetails,swanMap:lake,infill}=expandMap(raw,asset(raw.pathFile));
const layout=roadLayout(features,roadDetails),shops=runtimeShopColliders(infill);
const [key,,x,z,tx,tz]=tvLookout.sight;
assert.equal(key,'swanTVView');
for(const id of ['776678659','308690228'])assert(lake.parts[id]);
const tower=lake.parts['776678659'].points;
const inside=([a,b],ring)=>{
  let hit=false;
  for(let i=1;i<ring.length;i++){
    const [u,v]=ring[i-1],[U,V]=ring[i];
    if((v>b)!==(V>b)&&a<(U-u)*(b-v)/(V-v)+u)hit=!hit;
  }
  return hit;
};
assert(inside([tx,tz],tower),'look at the provincial tower, not the municipal studio');
const dry=lake.outer.slice(103,119).map(([u,v],i)=>[u,v+15.5+2.3*Math.sin(i*.64)]);
const wood=dry.concat(dry.map(([u,v])=>[u,v+5.4]).reverse(),[dry[0]]);
const yaw=Math.atan2(tx-x,tz-z),s=Math.sin(yaw),c=Math.cos(yaw);
const move=([u,v])=>[x+u,z+v];
const bench=(u,v)=>move([u*c+v*s,v*c-u*s]);
const fixtures=[[x,z],move(tvLookout.sign),move(tvLookout.lamp)];
for(const u of [-4.79,-2.61])for(const v of [-1.09,-.51])fixtures.push(bench(u,v));
for(const p of fixtures){
  assert(inside(p,wood),'outside wooden boardwalk: '+p);
  assert(layout.free(...p,.5));
}
const a=lake.stations.swanA;
const path=features.find(r=>r[1]==='991382700')[5];
// Preserve each mapped bend. Skirt the A canopy and a small obstacle on the
// way to the boardwalk instead of relaxing either collision test.
const route=[[a[0],a[1]+3.28],[53.35,-3301.92],[53.35,-3310.5],
  ...path.slice(81,101).reverse(),[-178.5,-3317.5],...path.slice(75,81).reverse(),[x,z]];
assert.deepEqual(route[3],[48.2,-3319.2]);
assert.deepEqual(route.at(-2),[-231.4,-3334.6]);
let distance=0,samples=0;
for(let i=1;i<route.length;i++){
  const [u,v]=route[i-1],[U,V]=route[i],d=Math.hypot(U-u,V-v),n=Math.ceil(d/.25);
  distance+=d;
  for(let j=0;j<=n;j++){
    const X=u+(U-u)*j/n,Z=v+(V-v)*j/n;
    assert(!inside([X,Z],lake.outer)&&layout.free(X,Z,.5));
    assert(!shops.blocked(X,Z,0,false,walkingBody,0));
    samples++;
  }
}
console.log(JSON.stringify({fixtures:fixtures.length,distance,samples,shops:shops.arcadeBodies}));
