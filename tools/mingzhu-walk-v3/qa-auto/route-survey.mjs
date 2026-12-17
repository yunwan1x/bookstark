import {readFileSync} from 'node:fs';
import {streetNavigation} from '../src/roads/street-navigation.js';
import {roamingTraffic} from '../src/traffic/roaming-traffic.js';
const d=JSON.parse(readFileSync('/tmp/mz-roadnet.json'));
const details={},width={},bridges=new Set(),outside=new Set(d.nodes.filter(n=>!n[2]).map(n=>n.slice(0,2).join(',')));
const net=streetNavigation(d.segments.map(s=>{
 details[s.way]={oneway:s.forward?(s.backward?'no':'yes'):'-1'};
 width[s.way]=s.width;
 if(s.bridge)bridges.add(s.way);
 return ['road',s.way,s.name,s.type,0,[d.nodes[s.a],d.nodes[s.b]]];
}),details);
const city=roamingTraffic(net,{width:s=>width[s.way],bridges,inside:(x,z)=>!outside.has(x+','+z)});
for(const [family,cars] of [['main',d.main.map(row=>row[1])],['region',d.region],['lane',d.lane]]){
 const missed=[],short=[],names=new Set();let km=0;
 const before=performance.now();
 for(const [i,p] of cars.entries()){
  const course=city.create(p);if(!course){missed.push(i);continue;}
  const pos=course.at(0);
  let max=0,last=pos;
  for(let j=10;j<3010;j+=10){
    const q=course.at(j);if(!Number.isFinite(q.x+q.z+q.heading)||Math.hypot(q.x-last.x,q.z-last.z)>10.01)throw Error('gap');
    max=Math.max(max,Math.hypot(p.x-q.x,p.z-q.z));last=q;names.add(q.name);km+=.01;
  }
  if(max<400)short.push(i);
 }
 console.log({family,ms:performance.now()-before,km:Math.round(km),count:cars.length,missed,short,streets:names.size});
}
