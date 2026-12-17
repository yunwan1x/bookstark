// Road-facing demo entrance clearances, not surveyed station doors.
// © OpenStreetMap contributors (ODbL); center nodes WGS84 -> game UTM 50N.
import assert from 'node:assert/strict';
import {auditMetroSurface} from './metro-surface-shared.mjs';
import {metroReference,metroInfillPortals,metroInfillStops,metroInfillSurface,
 metroConcourseTransfer} from '../src/metro/drive-metro.js';
const stations={
 杏花村:[3634991777,117.2406379,31.8830233,1755.75,-11332.16,"rim-303057720-512",35],
 四泉桥:[3634991778,117.2513911,31.8886114,2771.3,-11953.86,"rim-378675073-1148",35],
 郑河:[3634991779,117.2627214,31.8887712,3842.76,-11974.11,"rim-303058816-514",35],
 海棠:[3634991780,117.2729012,31.8889595,4805.41,-11997.36,"rim-512340963-1911",35],
 一里井:[3634991781,117.2817269,31.8890468,5640.02,-12009.17,"rim-512421282-1956",80],
 中国科大东区:[9938306035,117.2675397,31.8438331,4310.7,-6994.26,"fill-512262930-1558"],
 稻香楼:[9938306036,117.2684299,31.851382,4392.86,-7831.19,"fill-305826738-611"],
 三孝口:[3634890888,117.2698517,31.8631591,4524.13,-9136.9,"fill-325354956-819",60],
 杏花公园:[9938306037,117.2730653,31.8730505,4825.37,-10234.03,"fill-526597705-1773"],
 白水坝:[9938306038,117.2729431,31.881566,4811.43,-11177.87,"rim-536514413-2424"],
 北五里井:[9938306039,117.2700751,31.899516,4535.23,-13166.78,"rim-305824520-575"],
 菱湖公园:[9938306042,117.2661599,31.9189745,4159.72,-15322.68,"rim-512331051-1889"],
 汲桥路:[9938306044,117.258289,31.9429963,3409.27,-17983.49,"rim-1344405648-5773"],
 杏林:[11163093621,117.2785101,31.9054197,5331.15,-13823.18,"rim-512326906-1883",45],
 庐阳经开区:[11163093623,117.274557,31.9251966,4951.82,-16014.32,"rim-512421303-1958",45],
 六中菱湖校区:[12437515539,117.2658341,31.9321804,4125.33,-16786.36,"rim-196817527-164",65],
};
const routes=Object.fromEntries([3,5,8].map(id=>[id,{stops:metroInfillStops(id)}]));
assert.deepEqual(routes[3].stops.slice(-5).map(x=>x.name),metroReference[3].slice(22,27));
assert.deepEqual(routes[5].stops.map(x=>x.name),metroReference[5].slice(0,14));
assert.deepEqual(routes[8].stops.map(x=>x.name),metroReference[8].slice(0,4));
for(const [name,a,b] of [['海棠',3,5],['一里井',3,8],['六中菱湖校区',5,8]]){
 assert.equal(metroInfillPortals[a].find(row=>row[1]===name),metroInfillPortals[b].find(row=>row[1]===name));
 assert.equal(metroConcourseTransfer(routes,name,a),String(b));
 assert.equal(metroConcourseTransfer(routes,name,b),String(a));
}
assert.equal(metroConcourseTransfer(routes,'三孝口',5),0);
const entries=metroInfillSurface().filter(row=>Object.hasOwn(stations,row[1]));
assert.deepEqual(entries.map(row=>row[1]).sort(),Object.keys(stations).sort());
await auditMetroSurface(entries,stations);
