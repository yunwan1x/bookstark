import {readFileSync,writeFileSync} from 'node:fs';
import {streetNavigation} from '../src/roads/street-navigation.js';
const {origin:[x,z,key,mode],destinations,nodes,edges}=JSON.parse(readFileSync('/tmp/mz3103/reach.json'));
console.log('start',x,z,key,mode,destinations.length);
const rows=[],details={};
for(const [a,b,name,id,type,f,r,inside] of edges){
 if(!inside)continue;
 rows.push(['road',id,name,type,0,[nodes[a],nodes[b]]]);
 if(!f||!r)details[id]={oneway:!f?'-1':'yes'};
}
const nav=streetNavigation(rows,details);
const result=[];
for(const [id,name,X,Z] of destinations){
 if(!Number.isFinite(X+Z))continue;
 const path=nav.route({x,z},{x:X,z:Z})??nav.route({x,z},{x:X,z:Z},null,45);
 if(!path||path.length<2){result.push([id,name,X,Z,null]);continue;}
 if(path.length>2&&path.at(-1).way==null&&Math.hypot(path.at(-2).x-X,path.at(-2).z-Z)>3)path.pop();
 const last=path.at(-1);
 const gap=Math.hypot(last.x-X,last.z-Z);
 let length=0;
 for(let j=1;j<path.length;j++) length+=Math.hypot(path[j].x-path[j-1].x,path[j].z-path[j-1].z);
 result.push([id,name,X,Z,Math.round(gap),Math.round(length),last.name,path.map(p=>[Math.round(p.x),Math.round(p.z)])]);
}
console.log('planned',result.filter(i=>i[4]!=null).length);
writeFileSync('/tmp/mz3103/plans.json',JSON.stringify({x,z,result}));
