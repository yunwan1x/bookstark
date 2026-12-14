// node qa-auto/south-metro-dispatch.mjs after building. Line 5 is reached by transfer, not a B1 door.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {oldTownMetroStops,botanicMetroStops,nanyanMetro,qingyuanMetro} from '../release/scenes.js';
import {nanyanNorthMetro} from '../release/nanyan-access.js';
import {swanMetroStops} from '../release/swan-lake.js';
import {line4Colors} from '../release/metro-ride.js';
import {metroInfillStops,metroInfillTimings,metroConcourseTransfer} from '../release/drive-metro.js';
const game=readFileSync(new URL('../release/game.js',import.meta.url),'utf8');
function between(start,end){
  const a=game.indexOf(start),b=game.indexOf(end,a);
  assert(a>=0&&b>a,'Missing release anchor: '+start+' … '+end);
  return game.slice(a,b);
}
const Pge=runInNewContext(between('var Tb=[{name:',',Ob=-13,kb=-7')+';Pge',{
  oldTownMetroStops,botanicMetroStops,swanMetroStops,line4Colors,nanyanNorthMetro,
  nanyanMetro,qingyuanMetro,metroInfillStops,metroInfillTimings,
},{timeout:500});
const dispatch=between('function __mzEnterSouthMetro(','function __mzLeaveSouthTransfer(');
const name='合肥南站',key='southRailMetro';
function probe(line,fromRail,routes=Pge,poses={[key]:[0,0,0]}){
  const steps=[],place={},noop=()=>{};
  const context={Pge:routes,oldTownMetroStops,swanMetroStops,line,fromRail,
    qbt:()=>steps.push('close'),__mzBusExit:()=>steps.push('move'),e9:poses,
    H:()=>place,D9:noop,N9:{},m9:{clear:noop},w9:'B1',
    __mzGame:{showToast:(_,detail)=>{context.detail=detail}},
    E9:{enter:(i,k,l)=>steps.push([i,k,l,routes[l].stops[i]?.name])}};
  runInNewContext(dispatch+'\n__mzEnterSouthMetro(line,fromRail)',context,{timeout:500});
  return {steps,place:place.value,key:context.w9,detail:context.detail};
}
const indices={};
for(const line of [1,4,5]){
  const {stops,times}=Pge[line],i=stops.findIndex(stop=>stop.name===name);
  assert(i>=0&&stops[i].surface===key);
  assert.equal(stops.filter(stop=>stop.surface===key).length,1);
  assert.equal(times.length,stops.length-1);
  assert(times.every(t=>Number.isFinite(t)&&t>0));
  indices[line]=i;
}
const entered=[];
for(const line of [1,4]){
  assert.equal(metroConcourseTransfer(Pge,name,line,'5'),'5');
  for(const fromRail of [true,false]){
    const got=probe(line,fromRail);
    entered.push(got.steps);
    assert.equal(got.place,key);assert.equal(got.key,key);
    assert.equal(got.detail.includes('国铁到达'),fromRail);
  }
}
assert.deepEqual(entered,[1,1,4,4].map(line=>['close','move',[indices[line],key,line,name]]));
const wrong={4:{stops:[{name:'别站',surface:key},{name,surface:'southSquareMetro'}]}};
for(const [line,routes,poses] of [[5,Pge],['5',Pge],[6,Pge],['01',Pge],[1,{}],[4,wrong],[1,Pge,{}],[4,Pge,{[key]:[0,0]}],[1,Pge,{[key]:[0,NaN,0]}]]){
  const got=probe(line,false,routes,poses);
  assert.deepEqual(got.steps,[]);assert.equal(got.key,'B1');assert.equal(got.place,undefined);
}
console.log('合肥南站：B1 分派 1、4 号线；站厅可换乘 5 号线。',indices);
