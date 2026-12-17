// Physical in-game entrances: geographic station references are not door locations.
// © OpenStreetMap contributors (ODbL); WGS84 station nodes projected to UTM 50N.
// https://api.openstreetmap.org/api/0.6/nodes.json?nodes=3473112207,3634890892,3634991775,9295585087,14399205531,14399458578,14399458574,14399458564
import assert from 'node:assert/strict';
import {auditMetroSurface} from './metro-surface-shared.mjs';
import {metroReference,metroInfillPortals,metroInfillStops,metroInfillTimings,metroInfillSurface,
 metroConcourseTransfer,metroPortalOrder} from '../src/metro/drive-metro.js';
const stations={
 国防科技大学:[3473112207,117.2257438,31.8428986,356.38,-6881.69,"fill-512471705-1628",45],
 西七里塘:[3634890892,117.2254075,31.8542739,321.94,-8142.47,"fill-522163109-1738",45],
 南新庄:[3634991775,117.2251939,31.8637073,299.57,-9188.03,"fill-303058157-550",45],
 合肥西站:[9295585087,117.2314327,31.8733986,887.44,-10263.46,"fill-303058157-550",45],
 省中医院西区:[14399205531,117.2361626,31.8651332,1336.81,-9348.28,"fill-24568374-2",45],
 庐州公园:[14399458578,117.2176298,31.8922042,-422.3,-12345.18,"rim-804839780-2986",45],
 大杨:[14399458574,117.206967,31.92201,-1436.94,-15646.92,"rim-1582378706-10024",45],
 岗集:[14399458564,117.1844379,31.9459923,-3571.27,-18301.31,"rim-480022316-1644",70],
};
const westName='合肥西站';
const routes={3:{stops:metroInfillStops(3)},S1:{stops:metroInfillStops('S1')}};
assert.deepEqual(routes[3].stops.map(x=>x.name).slice(1,6),metroReference[3].slice(17,22));
assert.deepEqual(routes.S1.stops.map(x=>x.name),metroReference.S1.slice(0,5));
assert.deepEqual(metroPortalOrder(routes),[3,'S1']);
assert.equal(metroInfillTimings('S1').slice(1).length,routes.S1.stops.length-1);
assert.equal(metroInfillPortals[3].find(row=>row[1]===westName),metroInfillPortals.S1[1],westName+' uses one portal');
assert.equal(metroConcourseTransfer(routes,westName,3),'S1');
assert.equal(metroConcourseTransfer(routes,westName,'S1'),'3');
assert.equal(metroConcourseTransfer(routes,'西七里塘',3),0,'Still require an actual Line 2 stop before transfer');
const entries=metroInfillSurface().filter(row=>Object.hasOwn(stations,row[1]));
assert.deepEqual(entries.map(row=>row[1]).sort(),Object.keys(stations).sort());
await auditMetroSurface(entries,stations);
