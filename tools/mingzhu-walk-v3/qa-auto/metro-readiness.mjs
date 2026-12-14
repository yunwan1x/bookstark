import assert from 'node:assert/strict';
import {metroDistrictReadiness,metroNetwork,metroStationReadiness} from '../src/drive-metro.js';
const a={name:'合肥南站'},b={name:'高王'},c={name:'淝南'},d={name:'徽园'};
const network=metroNetwork({1:{stops:[b,a]},4:{stops:[a,c]},7:{stops:[d]}},[
 {key:'has-gate',name:a.name,x:0,z:0},{key:'other',name:b.name,x:20,z:0},{key:'park',name:d.name,x:40,z:0}
]);
const tally=metroDistrictReadiness(network);
assert.equal(tally.stations.length,204);
assert.equal(tally.playable,3);
assert.equal(tally.referenceOnly,201);
assert.equal(tally.partialTransfers,1);
assert.deepEqual(metroStationReadiness(network,a.name).missing,['5']);
assert.deepEqual(metroStationReadiness(network,c.name).lines,[]);
assert.equal(metroStationReadiness(network,'wrong fictional place'),null);
for(const row of tally.lines){
 assert.equal(row.operating,row.playable+row.pending.length);
 assert.deepEqual(row.gaps.flat(),row.pending);
}
assert(tally.lines.find(row=>row.id==='7').pending.includes('要素大市场'));
console.log('All 204 operating station records audited: entrances, partial interchanges and ordered build gaps.');
