import assert from 'node:assert/strict';
import {metroDistrictReadiness,metroNetwork,metroStationReadiness,metroConcourseTransfer,metroInfillStops,metroInfillSurface,metroReference,metroPortalOrder} from '../src/metro/drive-metro.js';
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

const z={name:'紫庐'};
assert.equal(metroConcourseTransfer({7:{stops:[z]}},'紫庐',7),0);
assert.equal(metroConcourseTransfer({1:{stops:[z]},7:{stops:[z]}},'紫庐',7),'1');
assert.equal(metroConcourseTransfer({1:{stops:[z]},7:{stops:[z]}},'紫庐',1),'7');

const {stationProfile}=await import('../src/metro/metro-kit.js');
assert.notEqual(stationProfile(6,'开福寺').base,stationProfile(1,'开福寺').base);
assert.equal(stationProfile('S1','大杨').mode,'grid');

const south=metroInfillStops(1).map(x=>x.name);
assert.deepEqual(south,metroReference[1].slice(7,12));
assert.equal(metroInfillSurface().filter(row=>row[0]==='ziluMetro').length,1);

const {metroFleetRegistry}=await import('../src/metro/metro-ride.js');
const builds=[];
const factory=metroFleetRegistry(paint=>{const fleet=[{root:{visible:true}},{root:{visible:true}}];builds.push({paint,fleet});return fleet;},{7:undefined,4:0xe96a24});
const seven=factory.activate(7);
seven[0].root.visible=true;
const four=factory.activate(4);
assert(!seven[0].root.visible);
assert.equal(factory.activate('7'),seven);
assert.equal(factory.get('4'),four);
assert.equal(builds.length,2);
assert.notEqual(factory.activate('S1'),seven);
assert.equal(builds[2].paint,parseInt('855d4c',16));
assert.equal(builds[0].paint,undefined);

assert.deepEqual(metroPortalOrder({7:{},1:{},4:{},5:{},8:{},S1:{}}),[7,4,1,5,8,'S1']);
assert.deepEqual(metroPortalOrder({}),[]);

const southHub={name:'合肥南站'};
const three={1:{stops:[southHub]},4:{stops:[southHub]},5:{stops:[southHub]}};
assert.equal(metroConcourseTransfer(three,'合肥南站',1),'4');
assert.equal(metroConcourseTransfer(three,'合肥南站',1,'5'),'5');
assert.equal(metroConcourseTransfer(three,'合肥南站',1,'S1'),'4');
assert.equal(metroConcourseTransfer(three,'合肥南站',5,'4'),'4');

const {metroLevels}=await import('../src/metro/metro-ride.js');
assert.deepEqual(metroLevels({surface:'southRailMetro'},5),metroLevels({surface:'southRailMetro'},1));
