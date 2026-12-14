// Check both ground and flight footprints using the renderer shipped in the ZIP.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {roofProfile} from '../release/roof-profile.js';
import {iconFor} from '../release/drive-map-canvas.js';

const counts={ground:{total:0,eligible:0},flight:{total:0,eligible:0}};
function check(rows,ring,height,type){
 rows.total++;
 const profile=roofProfile(ring,height,type);
 if(!profile)return;
 rows.eligible++;
 assert.ok(profile.base>0&&profile.base<height);
 assert.deepEqual(profile.plan[0],profile.plan[4]);
 for(const [x,z] of profile.plan){
  let sign=0;
  for(let i=0;i<4;i++){
   const [a,b]=ring[i],[c,d]=ring[(i+1)%4];
   const cross=(x-a)*(d-b)-(z-b)*(c-a);
   assert.ok(cross*sign>=0&&Math.abs(cross)>1e-5);
   sign=cross;
  }
 }
}
for(const [h,family,ring] of JSON.parse(readFileSync('infill/ground.json')).houses)check(counts.ground,ring,h,family);
const air=readFileSync('release/assets/hefei-air.bin');
let offset=12;
for(let i=0;i<air.readUInt32LE(4);i++)offset+=3+4*air.readUInt16LE(offset+1);
for(let i=0;i<air.readUInt32LE(8);i++){
 const h=air.readUInt16LE(offset)*.5,family=air[offset+2],n=air[offset+3];
 offset+=4;
 const ring=[];
 for(let k=0;k<n;k++,offset+=4)ring.push([air.readUInt16LE(offset)*.5-14003,air.readUInt16LE(offset+2)*.5-18838]);
 check(counts.flight,ring,h,family);
}
assert.equal(offset,air.length);
assert.ok(counts.ground.eligible>0&&counts.flight.eligible>0);
const items=['合肥南站','骆岗机场 T2','派河港码头','市医院','华地润园','明珠广场','绿光派对','合肥工业大学','天鹅湖'];
assert.equal(new Set(items.map(text=>iconFor({text})[2])).size,items.length);
console.log('Visual checks passed',counts);
writeFileSync('qa-auto/visual-roofs.json',JSON.stringify(counts,null,2));
