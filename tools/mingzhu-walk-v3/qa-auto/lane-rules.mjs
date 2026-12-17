// Check the lane compiler's output on the decoded release and on edge cases.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {expandMap} from '../src/world/map-paths.js';
import {driveLanePath,lanePeriod,laneShift,streetNavigation,roadLanes,laneSplit,directionLanes} from '../src/roads/street-navigation.js';
import {citySimulation} from '../src/core/city-simulation.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {laneDirections} from '../src/roads/junction-surface.js';
const ver=JSON.parse(readFileSync('release/tool.json')).version;
const extract=(v,name)=>execFileSync('unzip',['-p','bookstark-mingzhu-walk-'+v+'.zip','assets/'+name],{maxBuffer:25000000});
function map(v){
 const raw=JSON.parse(extract(v,'district.json'));
 return expandMap(raw,extract(v,raw.pathFile));
}
const data=map(ver),previous=map('3.126.0');
const outerInput=JSON.parse(readFileSync('infill/outer.json'));
const observed={
 core:{...map('3.102.0').roadDetails,...JSON.parse(readFileSync('infill/ground.json')).details},
 outer:outerInput.tags,
 deck:{...JSON.parse(readFileSync('infill/transport.json')).access,...outerInput.access},
};
const campus=v=>JSON.parse(extract(v,'campus.json'));
const prev=campus('3.126.0'),next=campus(ver);
assert.deepEqual(next.graph.filter(r=>r[0]==='runyuan'),prev.graph.filter(r=>r[0]==='runyuan'));
assert.deepEqual(next.graph.map(r=>r.slice(0,2)),prev.graph.map(r=>r.slice(0,2)));
for(const name of ['footprints.json','site-map.json','site-map-paths.bin','footprints-paths.bin','blocks.json','hefei-air.bin']){
 assert.ok(extract(ver,name).equals(extract('3.126.0',name)),name);
}
const groups=[
 ['core',data.features,data.roadDetails,previous.features,previous.roadDetails],
 ['outer',data.infill.outer.roads,data.infill.outer.tags,previous.infill.outer.roads,previous.infill.outer.tags],
 ['deck',data.infill.transport.decks,data.infill.transport.access,previous.infill.transport.decks,previous.infill.transport.access]
];
const summary={version:ver,roads:{},policies:{},yard:next.graph.length,changedYards:next.graph.filter((r,i)=>JSON.stringify(r)!==JSON.stringify(prev.graph[i])).length};
const add=(o,k)=>o[k]=(o[k]??0)+1;
const classes=/^(primary|secondary|tertiary|trunk|motorway)(_link)?$|^(residential|service|unclassified|living_street)$/;
for(const [key,roads,tags,old,prior] of groups){
 assert.deepEqual(roads,old);
 const seen=new Set();
 const totals=summary.roads[key]={count:0,oneWay:{},twoWay:{},protectedCounts:0,paired:0,frontage:0,policy:{},turns:0,reassigned:0,firstCount:0};
 for(const row of roads){
  const deck=key==='deck',id=deck?row[0]:row[1],name=deck?row[1]:row[2],t=tags[id];
  if(deck?!t:row[0]!=='road'||!classes.test(row[3])||t?.area==='yes'||!row[5].length)continue;
  if(seen.has(id))continue;
  seen.add(id);totals.count++;
  assert.ok(t&&+t.lanes>=1&&+t.lanes<=12,id);
  const src=observed[key][id];
  if(+src?.lanes){assert.equal(+t.lanes,+src.lanes,id);totals.protectedCounts++;}
  if(!+prior[id]?.lanes)totals.firstCount++;
  else if(+prior[id].lanes!==+t.lanes)totals.reassigned++;
  if(!deck&&!/^(rim|fill)-/.test(id)&&+src?.width)assert.equal(+t.width,+src.width,id);
  for(const k of ['oneway','access','motor_vehicle','bridge','tunnel','junction'])assert.equal(t[k],prior[id]?.[k],id+' '+k);
  const n=roadLanes(t,0),one=['yes','1','true','-1'].includes(t.oneway)||t.junction==='roundabout';
  const split=laneSplit(t,n);
  if(one)assert.equal(split,t.oneway==='-1'?0:n);
  else if(n>1)assert.ok(split>=1&&split<n);
  add(one?totals.oneWay:totals.twoWay,n);
  if(t.divided)totals.paired++;
  if(t.frontage)totals.frontage++;
  if(Object.keys(t).some(k=>k.startsWith('turn:lanes')))totals.turns++;
  if(t.priority||t.tidal){
   const policy=t.priority?'bus':'tidal';
   add(totals.policy,policy);add(summary.policies[policy]??={},name);
   if(t.tidal)assert.ok(n===5&&!one&&t.width>=16.25);
   if(t.priority)assert.ok(one&&n>=3);
  }
 }
}
const line=(id,w=0)=>['road',id,'测试路','primary',0,[[w,0],[w,120]]];
const tags={in:{width:16.25,lanes:'5',tidal:1},main:{width:13,lanes:'4',oneway:'yes',priority:1},reverse:{width:9.75,lanes:'3',oneway:'-1',priority:1}};
const nav=streetNavigation([line('in'),line('main',45),line('reverse',65)],tags);
const sim=citySimulation(data.infill.districts,nav,tags,s=>tags[s.way].width);
const [t,b,r]=nav.segments;
for(const [minute,days,count] of [[419,0,2],[420,0,3],[539,0,3],[540,0,2],[1020,0,2],[1140,0,2],[480,5,2]]){
 sim.advance({days,minute,stage:1,time:minute,match:false},false,false);
 assert.equal(directionLanes(t,t.a),count);
 assert.equal(directionLanes(t,t.b),minute===1020?3:2);
 assert.ok(laneShift(t,t.a,0)+laneShift(t,t.b,0)>3);
 assert.equal(tags.in.activeFlow||0,lanePeriod(minute,days>=5));
}
for(const [s,from] of [[b,b.a],[r,r.b]]){
 const bus=laneShift(s,from,0,false,true);
 for(let i=0;i<11;i++)for(const alt of [false,true])assert.ok(laneShift(s,from,i/10,alt)<bus-3);
}
assert.equal(laneShift(b,b.a,1),1.625);
const marked={...b,policy:{'turn:lanes':'through|left|through|right'}};
assert.equal(laneShift(marked,b.a,.49,false,false,'left'),-1.625);
assert.equal(laneShift(marked,b.a,.49,false,false,'right'),4.875);
const route=driveLanePath([{x:45,z:0},{x:45,z:120,segment:b,from:b.a}]);
assert.equal(route.length,4);assert.equal(route[1].x,46.625);
assert.equal(route.at(-1).z,120);
const layout=roadLayout([line('a')],{a:{width:16,lanes:'5','lanes:forward':3,'lanes:backward':2}});
const approach=layout.roadway.approach;
assert.equal(approach(-3.2,16,0,-1,'测试路').count,3);
assert.equal(approach(4.8,85,0,1,'测试路').count,2);
assert.equal(approach(0,25,1,0,'测试路'),undefined);
const arm={laneCount:3,inbound:10,exits:new Map([['left',1],['right',1],['straight',1]])};
assert.deepEqual(laneDirections({},arm),['left','straight','right']);
arm.turns=['left;through','through','right'];
assert.deepEqual(laneDirections({},arm),['straightLeft','straight','right']);
arm.exits.delete('right');assert.equal(laneDirections({},arm)[2],null);
console.log('PASS',JSON.stringify(summary));
if(process.env.REPORT)writeFileSync(process.env.REPORT,JSON.stringify(summary,null,2));
