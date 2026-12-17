import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WALKS} from '../src/world/district.js';
import {runyuanPlot} from '../src/landmarks/runyuan/runyuan-gardens.js';

// The point is the reference centroid from the repository map, not a real entrance.
// Counts describe existing map records to review, not present-day site verification.
const read=url=>JSON.parse(readFileSync(new URL(url,import.meta.url),'utf-8'));
const records=read('../base/assets/site-map.json');
const home=records.find(r=>r.source==='way/846186629');
assert(home?.wgs84?.length===2);
assert.deepEqual(runyuanPlot,home.geometry.coordinates[0],'directory must use existing parcel outline');
const wayfinding=read('../src/assets/runyuan-wayfinding.json');
assert.deepEqual(wayfinding.doors.map(([n])=>n),Array.from({length:27},(_,i)=>i+1).filter(n=>![4,14,24].includes(n)));
const lanes=read('../src/assets/runyuan-lanes.json');
assert.equal(lanes.lanes.length,29);
assert.equal(Object.keys(lanes.cuts).length,3);
const rad=d=>d*Math.PI/180;
function metres([a,b],[x,y]){
  const s=Math.sin(rad(y-b)*.5)**2+Math.cos(rad(b))*Math.cos(rad(y))*Math.sin(rad(x-a)*.5)**2;
  return 12742017.6*Math.asin(Math.sqrt(Math.min(1,s)));
}
const coords=r=>r.wgs84?.length===2&&r.wgs84.every(Number.isFinite);
const local=records.filter(r=>coords(r)&&metres(home.wgs84,r.wgs84)<=3000);
const keys=['huadiReading','huadiWestTower','huadiWestParkingAisle','huadiBeihaiShops','lotusMetroSignals','mallFurongWalk','huadiCentralCourt','huadiEastParking'];
const extracted=keys.map(key=>{
  const r=local.find(e=>e.key===key);assert(r,key);
  return {key:r.key,name:r.name,source:r.source,straightLineM:Math.round(metres(home.wgs84,r.wgs84))};
});
const routes=WALKS.find(r=>r.id==='runyuan-public-beihai-lotus');
assert.deepEqual(routes.stops.map(r=>r[0]),['runyuanGate','runyuanBooks','runyuanWestGate']);
assert(!routes.stops.some(r=>/Crossing|D1|visit-/.test(r[0])));
console.log(JSON.stringify({method:'WGS84 straight-line from project parcel reference; not a walking distance',center:home.wgs84,radiusM:3000,sourceRecords:records.length,mappable:records.filter(coords).length,withinRadius:local.length,selectedExamples:extracted},null,2));
