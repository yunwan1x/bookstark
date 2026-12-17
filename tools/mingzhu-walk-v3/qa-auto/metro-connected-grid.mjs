// OSM station centres, not surveyed game doors. WGS84 projected to UTM 50N.
// https://api.openstreetmap.org/api/0.6/nodes.json?nodes=9938215097,9938215096
import assert from 'node:assert/strict';
import {auditMetroSurface} from './metro-surface-shared.mjs';
import {metroReference,metroInfillPortals,metroInfillStops,metroInfillSurface,
 metroConcourseTransfer} from '../src/metro/drive-metro.js';
const stations={
 陆军兵种大学:[9938215097,117.2407171,31.8326929,1775.61,-5753.54,'fill-290342563-470'],
 // The closer south-side approach passes static geometry but lands on a
 // gap beside a shifted cycle lane. Check the north stretch in MZ_PORTAL_SHOPS.
 南七里:[9938215096,117.2524082,31.8320412,2882.07,-5683.81,'fill-513242313-1691']
};
const routes=Object.fromEntries([2,3,5,6].map(id=>[id,{stops:metroInfillStops(id)}]));
assert.deepEqual(routes[6].stops.map(x=>x.name).slice(4),metroReference[6].slice(8,12));
assert.equal(routes[2].stops[0].name,'西七里塘');
for(const [name,a,b] of [['西七里塘',2,3],['市第三医院',5,6]]){
 assert.equal(metroInfillPortals[a].find(row=>row[1]===name),metroInfillPortals[b].find(row=>row[1]===name));
 assert.equal(metroConcourseTransfer(routes,name,a),String(b));
 assert.equal(metroConcourseTransfer(routes,name,b),String(a));
}
const entries=metroInfillSurface().filter(row=>Object.hasOwn(stations,row[1]));
assert.deepEqual(entries.map(row=>row[1]).sort(),Object.keys(stations).sort());
await auditMetroSurface(entries,stations);
