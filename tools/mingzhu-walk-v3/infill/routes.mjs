import {readFileSync,writeFileSync} from 'node:fs';
import {streetNavigation} from '../src/roads/street-navigation.js';
import {joinStreets} from '../src/world/infill.js';
import {laneLoop} from '../src/landmarks/swan/swan-mobility.js';
const read=name=>JSON.parse(readFileSync(name));
const original=read((process.env.GIS_DIR??'/tmp/mz3103')+'/district.json'),data=read('infill/ground.json'),tr=read('infill/transport.json');
const roads=joinStreets(original.features.concat(data.roads),data.joins),details={...original.roadDetails,...data.details,...tr.access},bridges=new Set(Object.keys(tr.access));
for(const [key,name,kind,w,h,pts] of tr.decks)if(bridges.has(key))roads.push(['road',key,name,kind,1,pts.map(([x,z])=>[x,z])]);
const nav=streetNavigation(roads,details,bridges);
const core={x:0,z:100};
const ids=new Map(),counts=[];
const all=nav.nodes.map(()=>[]);
for(const s of nav.segments){all[s.a].push(s.b);all[s.b].push(s.a)}
for(let i=0;i<all.length;i++)if(!ids.has(i)){
 let q=[i];ids.set(i,i);
 for(const j of q)for(const k of all[j])if(!ids.has(k)){ids.set(k,i);q.push(k)}
 counts.push([i,q.length]);
}
const first=counts.sort((a,b)=>b[1]-a[1])[0][0];
const fill=nav.segments.filter(s=>s.way.startsWith('fill-'));
console.log('connected',fill.filter(s=>ids.get(s.a)===first).length,fill.length,counts.slice(0,4));
// Isolated access tracks still render and can be explored locally on foot.
const detached=[...new Set(fill.filter(s=>ids.get(s.a)!==first).map(s=>s.way))];
const sites=[],routes=[];
for(const [x,z] of [[1412,-5803],[2800,-5130],[4050,-6150],[3000,-7350],[600,-9150],[3400,-8700],[4580,-4500],[2950,-2320],[3300,-1350],[4380,-770],[100,-5420],[-970,-8150],[2450,-6050],[4900,-8150],[4330,940],[-1600,-2300],[2100,-4320]]){
 const good=s=>s.way.startsWith('fill-')&&s.name!=='支路'&&/^(primary|secondary|tertiary|residential)$/.test(s.type)&&ids.get(s.a)===first;
 const anchors=[];
 for(const [dx,dz] of [[0,0],[470,0],[470,460],[0,460]]){
  const a=nav.nearby({x:x+dx,z:z+dz},good)[0];
  if(a)anchors.push({...a.point,way:a.s.way,name:a.s.name});
 }
 const start=anchors[0];if(!start||anchors.length<2)continue;
 const course=laneLoop(nav,anchors,details,false,bridges);
 if(!course||course.total>5600||course.total<540)continue;
 const route={name:start.name,anchors};
 routes.push(route);
 console.log(start.name,Math.round(start.x),Math.round(start.z),Math.round(course.total),!!nav.route(core,start));
}
for(const [x,z,yaw,name] of data.signs){
 if(sites.some(r=>r[3]===name)||!routes.some(r=>r.name===name)||x< -1450||z> -3400||x>5300)continue;
 const p={x:x+Math.sin(yaw)*3,z:z+Math.cos(yaw)*3};
 if(!nav.route(core,p)||!nav.route(p,core))continue;
 sites.push([+p.x.toFixed(1),+p.z.toFixed(1),yaw,name]);
}
console.log(sites);
writeFileSync('infill/routes.json',JSON.stringify({sites,routes,detached}));
