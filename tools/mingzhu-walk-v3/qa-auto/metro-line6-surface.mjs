// node qa-auto/metro-line6-surface.mjs
// Offline ground-clearance check against the existing release; not a ride test.
import assert from 'node:assert/strict';
import {auditMetroSurface} from './metro-surface-shared.mjs';
import {metroReference,metroInfillPortals,metroInfillStops,metroInfillTimings,
 metroInfillSurface,metroConcourseTransfer} from '../src/metro/drive-metro.js';

// © OpenStreetMap contributors (ODbL). railway=station, station=subway;
// node, WGS84 lon/lat, x/z from UTM 50N (flight-city.js origin), road ID.
// https://api.openstreetmap.org/api/0.6/nodes.json?nodes=3473112205,3473112206,9938215098,9938215099,9938215100,9328010168,3637175272,3637176414,3637175285,8570567805
// Stations are references, NOT surveyed entrances. At 市政务中心 the mapped
// entrance 8570567805 is used only to check the side of 潜山路. 玉兰大道's
// approach needs more room to clear the turning lanes near the junction.
const stations={
 市政务中心:[3473112205,117.2263983,31.8236772,422.75,-4751.32,'swan-road-290517740-0',60],
 洪岗:[3473112206,117.2259810,31.8342389,380.82,-5921.90,'fill-303057544-549'],
 松荫桥:[9938215098,117.2166789,31.8354729,-499.67,-6056.88,'fill-536212406-1809'],
 梦城:[9938215099,117.1973587,31.8346877,-2327.66,-5966.37,'dashu-road-107378452-1'],
 开福寺:[9938215100,117.1793492,31.8336857,-4031.62,-5852.35,'512320975'],
 北雁湖:[9328010168,117.1521809,31.8228455,-6600.75,-4646.90,'rim-474872997-1579'],
 玉兰大道:[3637175272,117.1702435,31.8226406,-4891.33,-4626.73,'rim-474872997-1579',55],
 金桂:[3637176414,117.1822116,31.8181845,-3757.88,-4134.65,'dashu-road-474872998-1'],
 柳树塘:[3637175285,117.1928435,31.8136472,-2750.77,-3633.48,'474872997']
};

// The game runs line 4 towards 图书馆, opposite to metroReference's order.
const routes={};
for(const [line,expected] of [
 [3,['市政务中心','洪岗']],
 [4,['北雁湖','玉兰大道','金桂','柳树塘']],
 [6,['北雁湖','开福寺','梦城','松荫桥','洪岗']]
]){
 const rows=metroInfillPortals[line],stops=metroInfillStops(line),times=metroInfillTimings(line);
 const start=rows.findIndex(row=>row[1]===expected[0]);
 assert(start>=0,'missing infill on line '+line);
 const actual=rows.slice(start,start+expected.length);
 assert.deepEqual(actual.map(row=>row[1]),expected);
 const ref=metroReference[line],from=ref.indexOf(expected[0]);
 assert.deepEqual(expected,expected.map((_,i)=>ref[from+(line===4?-i:i)]));
 for(const [i,[key,name]] of actual.entries()){
  const stop=stops[start+i];
  assert.equal(stop.name,name);
  assert.equal(stop.surface,key);
  assert.equal(stop.exits[0].key,key);
  assert(Number.isFinite(times[start+i])&&times[start+i]>0,name+' travel time');
 }
 routes[line]={stops};
}
for(const [name,a,b] of [['洪岗',3,6],['北雁湖',4,6]]){
 const pose=line=>metroInfillPortals[line].find(row=>row[1]===name).slice(0,4);
 assert.deepEqual(pose(a),pose(b),name+' must share one game entrance');
 for(const [from,to] of [[a,b],[b,a]])
  assert.equal(Number(metroConcourseTransfer(routes,name,from,to)),to,name+' transfer');
}
const entries=metroInfillSurface().filter(row=>Object.hasOwn(stations,row[1]));
assert.deepEqual(entries.map(row=>row[1]).sort(),Object.keys(stations).sort());


await auditMetroSurface(entries,stations,(name,x,z)=>{
 if(name==='市政务中心')assert(Math.hypot(x-448.48,z+4704.39)<10,name+' wrong side of 潜山路');
});
