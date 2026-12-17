import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {streetNavigation} from '../src/roads/street-navigation.js';
import {autoTravel} from '../src/vehicles/auto-travel.js';
const {origin:[x,z],destinations,nodes,edges}=JSON.parse(readFileSync('/tmp/mz3103/reach.json'));
const rows=[],details={};
for(const [a,b,name,id,type,f,r,inside] of edges){
 if(!inside)continue;
 rows.push(['road',id,name,type,0,[nodes[a],nodes[b]]]);
 if(!f||!r)details[id]={oneway:!f?'-1':'yes'};
}
const net=streetNavigation(rows,details);
const travel=autoTravel({network:()=>net});
function* indexed(p){
 const index=yield* net.carIndex(p,()=>true);
 return destinations.map(([key,text,...coords])=>travel.preview(p,{key,text,coords},'car',index));
}
const start={x,z},gen=indexed(start);
console.time('index');let step;do{step=gen.next()}while(!step.done);
console.timeEnd('index');console.log('planned',step.value.filter(r=>!r.error).length);
const diff=[];
for(const [i,[key,text,...coords]] of destinations.entries()){
 const actual=step.value[i],other=travel.preview(start,{key,text,coords},'car');
 if(actual.error!==other.error||Math.abs(actual.distance-other.distance)>.1||Math.abs(actual.away-other.away)>.1)
  diff.push([key,actual.distance,other.distance,actual.away,other.away]);
}
console.log('differences',diff.length,diff.slice(0,3));
assert.equal(diff.length,0);
