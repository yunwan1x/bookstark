// Run from the game directory after packing the map, before bundling.
// Only intersections with directed connections on the *same* surface graph qualify.
import fs from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {roadSigns,roadNames} from '../src/roads/street-locations.js';
import {junctionSites,surveyLights} from '../src/roads/junction-sites.js';
import {feicuiJunctions} from '../src/landmarks/parks/feicui-streets.js';
import {nanyanJunctions} from '../src/landmarks/parks/nanyan-streets.js';
import {southJunctions} from '../src/landmarks/south/south-mobility.js';
import {leijieJunctions} from '../src/landmarks/leijie.js';
import {stadiumJunction} from '../src/landmarks/venues/stadium-approach.js';
import {communitySites} from '../src/world/community-sites.js';
import {joinStreets} from '../src/world/infill.js';
import {laneSplit,roadLanes} from '../src/roads/street-navigation.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';

const a=JSON.parse(fs.readFileSync('release/assets/district.json'));const d=expandMap(a,fs.readFileSync('release/assets/'+a.pathFile)),f=d.infill;
const rows=junctionSites.map(l=>l.map(r=>[...r.slice(0,7),roadNames[r[7]],r[8]])).concat(feicuiJunctions,d.swanMap.street.junctions,nanyanJunctions,southJunctions,leijieJunctions,d.dashuMap.junctions,d.botanicMap.junctions,d.botanicMap.pool.signals,d.oldTownMap.junctions,[stadiumJunction],f.districts.signals,f.outer?.signals??[]);

const frame=f.districts.context;
function held(x,z){
  const i=Math.floor((x-frame.origin[0])/frame.step),j=Math.floor((z-frame.origin[1])/frame.step);
  if(i<0||j<0||i>=frame.n||j>=frame.n)return true;
  const h=frame.holds[j]||[];
  for(let k=0;k<h.length;k+=2)if(i>=h[k]&&i<h[k+1])return true;
  return false;
}
const base=JSON.parse(fs.readFileSync('release/assets/site-map.json'));
const survey=expandMap(base,fs.readFileSync('release/assets/'+base.pathFile));
const protectedPoints=survey.filter(s=>s.geometry?.type==='Point'&&/信号|交口|路口|待行|交通设施/.test(s.kind+s.name)).map(s=>s.geometry.coordinates);
const reserved=rows.flat().map(([x,z])=>[x,z]).concat(communitySites.map(([,x,z])=>[x,z]),protectedPoints,Object.values(surveyLights));
const observed=JSON.parse(fs.readFileSync('infill/traffic-signals.json'));
const roads=joinStreets(joinStreets(d.features,f.joins).concat(f.outer?.roads??[]),f.outer?.joins??{});
const tags={...d.roadDetails,...f.outer?.tags};
const layout=roadLayout(roads,tags);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),round=n=>Math.round(n*100)/100;
const nodes=new Map(),signs=[],signals=[],stats={existing:rows.length,anchors:protectedPoints.length,nodes:observed.length};
const hit=k=>stats[k]=(stats[k]??0)+1;
function node([x,z]){
 const id=x+','+z;
 if(!nodes.has(id))nodes.set(id,{x,z,legs:[]});
 return nodes.get(id);
}
for(const [kind,id,name,type,layer,path] of roads){
 if(kind!=='road'||layer!==0||!name||!['trunk','primary','secondary','tertiary','unclassified','residential','living_street'].includes(type))continue;
 const t=tags[id]||{},w=+t.width;
 if(!(w>3.8)||t.bridge==='yes'||t.tunnel==='yes'||+t.layer||['no','private'].includes(t.access)||t.motor_vehicle==='no'||t.junction==='roundabout'||t.frontage)continue;
 const n=roadLanes(t,w),split=laneSplit(t,n),one=!!(t.oneway&&t.oneway!=='no');
 for(let i=1;i<path.length;i++){
   const p=node(path[i-1]),q=node(path[i]);
   if(dist(p,q)<.12)continue;
   for(const [from,to,inc] of [[p,q,n-split],[q,p,split]]){
     const shared=n===1&&!one;
     from.legs.push({from,to,id,name,type,t,w,one,inc:shared?1:inc,out:shared?1:n-inc,n,yaw:Math.atan2(to.x-from.x,to.z-from.z)});
   }
 }
}
const junction=p=>p.legs.length>=3&&new Set(p.legs.map(e=>e.name)).size===2;
const major=e=>['primary','trunk','secondary'].includes(e.type);
const near=(x,z,list,reach)=>list.some(([a,b])=>Math.abs(a-x)<reach&&Math.abs(b-z)<reach&&(a-x)**2+(b-z)**2<reach**2);
// Trace a short connector to the opposite carriageway, never merge by distance alone.
function trace(start,distance,inside=false){
 let e=start,sum=0,chain=[];
 for(let j=0;j<30;j++){
   const len=dist(e.from,e.to);chain.push(e);
   if(sum+len>=distance||e.to.legs.length!==2)break;
   const next=e.to.legs.find(a=>a.to!==e.from);
   if(!next||next.name!==e.name||Math.cos(next.yaw-start.yaw)<(inside?.84:.94)||!!next.inc!==!!e.inc||!!next.out!==!!e.out)break;
   sum+=len;e=next;
 }
 return {end:e.to,chain,len:sum+dist(e.from,e.to),point:d=>{
   for(const a of chain){
     const len=dist(a.from,a.to);
     if(d<=len)return [a.from.x+Math.sin(a.yaw)*d,a.from.z+Math.cos(a.yaw)*d,a];
     d-=len;
   }
 }};
}
const links=new Map(),clusters=[],visited=new Set();
for(const p of nodes.values()){
 if(!junction(p)||visited.has(p))continue;
 const names=new Set(p.legs.map(e=>e.name)),group=new Set([p]),internal=new Set();
 for(const v of group){
   if(group.size>4)break;
   for(const e of v.legs){
     if(!e.t.divided&&!v.legs.some(l=>l.t.divided))continue;
     const {end,chain,len}=trace(e,44,true);
     if(len>44||visited.has(end)||!junction(end)||!end.legs.every(l=>names.has(l.name))||!end.legs.some(l=>l.t.divided))continue;
     if(!v.legs.some(l=>l.name!==e.name&&l.one)||!end.legs.some(l=>l.name!==e.name&&l.one))continue;
     group.add(end);internal.add(e);
     if(e.out) {if(!links.has(v))links.set(v,new Set());links.get(v).add(end);}
     internal.add(end.legs.find(l=>l.to===chain.at(-1).from));
   }
 }
 for(const v of group)visited.add(v);
 if(group.size>4)continue;
 const g=[...group],x=g.reduce((s,v)=>s+v.x,0)/g.length,z=g.reduce((s,v)=>s+v.z,0)/g.length;
 const legs=g.flatMap(v=>v.legs.filter(e=>!internal.has(e)));
 const mapped=near(x,z,observed,24),importance=legs.filter(major).length;
 clusters.push({x,z,legs,g,mapped,importance});
}
clusters.sort((a,b)=>b.mapped-a.mapped||b.importance-a.importance||a.x-b.x||a.z-b.z);
const occupied=[],fields=[];
const plates=roadSigns.map(([x,z])=>[x,z]).concat(f.signs,f.outer?.signs??[]);
const announcements=[];
function addSign(p,kind,value,reach){
   const [x,z,road]=p;
   const side=kind===1?-1:1,yaw=road.yaw+(side<0?Math.PI:0);
   const px=x+Math.cos(yaw)*(road.w*.5+1.58),pz=z-Math.sin(yaw)*(road.w*.5+1.58);
   if(held(px,pz)||near(px,pz,plates,reach)||near(px,pz,fields,25)||near(px,pz,reserved,30)||!layout.free(px,pz,.85))return false;
   const count=signs.push([round(px),round(pz),round(yaw),kind,road.name,value]);
   fields.push([px,pz]);return !!count;
}
for(const {x,z,legs,g,mapped,importance} of clusters){
 if(g.some(v=>held(v.x,v.z)||near(v.x,v.z,reserved,53))||near(x,z,occupied,65)){hit('reserved');continue;}
 const axis=legs.find(major)?.name??legs[0].name,ins=legs.filter(e=>e.inc),outs=legs.filter(e=>e.out);
 if(legs.some(e=>e.t.divided&&!legs.some(b=>b!==e&&b.name===e.name&&Math.cos(b.yaw-e.yaw)<-.78&&!!b.inc!==!!e.inc)))continue;
 if(ins.length<2||ins.length>4||outs.length<2||new Set(ins.map(e=>e.name)).size<2)continue;
 if(ins.some(e=>ins.some(b=>b!==e&&Math.cos(b.yaw-e.yaw)>.73)))continue;
 if(legs.some(e=>e.name!==axis&&legs.some(o=>o.name===axis&&Math.abs(Math.sin(o.yaw-e.yaw))<.68)))continue;
 const through=legs.some(e=>e.name!==axis&&['secondary','tertiary','primary','trunk'].includes(e.type));
 if(!mapped&&(!importance&&!legs.every(e=>e.w>=7)||importance&& !through&&legs.some(e=>e.name!==axis&&e.w<7))){
   // Minor roads must yield to the main carriageway. Never signal a driveway.
   if(importance)for(const e of ins.filter(e=>e.name!==axis&&!major(e))){
     const d=Math.max(...legs.filter(l=>l.name===axis).map(l=>l.w))*.5+7;
     const pt=trace(e,d+2).point(d);if(!pt)continue;
     const [X,Z,l]=pt,px=X+Math.cos(l.yaw)*(l.w*.5+1.26),pz=Z-Math.sin(l.yaw)*(l.w*.5+1.26);
     if(!held(px,pz)&&layout.free(px,pz,.68)&&!near(px,pz,fields,36)){
       signs.push([round(px),round(pz),round(l.yaw),8,l.name,
         [round(X+Math.cos(l.yaw)*l.w*(1-l.inc/l.n)/2),round(Z-Math.sin(l.yaw)*l.w*(1-l.inc/l.n)/2),
          round(l.w*l.inc/l.n),round(x),round(z)]]);fields.push([px,pz]);
     }
   }
   continue;
 }
 const arms=[];
 for(const e of ins){
   const cross=legs.filter(l=>l.name!==e.name);
   const d=Math.max(...cross.map(l=>l.w))*.5/Math.min(...cross.map(l=>Math.abs(Math.sin(l.yaw-e.yaw))))+8;
   const branch=trace(e,d+15);
   if(branch.len<d+10)break;
   const [X,Z,l]=branch.point(d);
   const u=Math.cos(l.yaw),v=-Math.sin(l.yaw),w=l.w,inbound=w*l.inc/l.n,off=(w-inbound)/2;
   const sx=X+u*off,sz=Z+v*off,reach=inbound/2+1.02;
   const pole=r=>[sx+u*r+v*5.5,sz+v*r-u*5.5];
   if(inbound/l.inc<2.2||held(sx,sz)||[reach,inbound/2-w-.72].some(r=>{
      const [px,pz]=pole(r);return held(px,pz)||!layout.free(px,pz,.22);
   }))break;
   const reachable=new Set([e.from]);
   for(const node of reachable)for(const v of links.get(node)??[])reachable.add(v);
   const turns=outs.filter(a=>reachable.has(a.from)&&a!==e&&Math.cos(a.yaw-e.yaw)<.58);
   if(!turns.length)break;
   const mask=turns.reduce((m,a)=>m|(a.name===e.name?2:Math.sin(a.yaw-e.yaw)<0?1:4),0);
   arms.push([round(sx),round(sz),Math.round(l.yaw*1e5)/1e5,round(w),round(inbound),round(reach),Number(e.name!==axis),l.name,3,mask]);
 }
 if(arms.length!==ins.length){hit('clearance');continue;}
 occupied.push([x,z]);signals.push([mapped?1:0,g.length,arms]);
 for(const e of legs)announcements.push({e,cross:legs.find(a=>a.name!==e.name).name});
 hit(mapped?'observed':'inferred');
 if(g.length>1)hit('divided');
 if(legs.some(e=>e.name!==axis&&Math.abs(Math.cos(e.yaw-legs.find(o=>o.name===axis).yaw))>.28))hit('skew');
}
// One approach, decision and exit chain. Follow bends and never advertise
// across another named junction. Speed plates only use an explicit tag.
for(const {e,cross} of announcements){
 const v=Number(e.t.maxspeed),speed=v>0?v:major(e)?55:35;
 const target=Math.round(speed/3.6*(4+Math.min(e.inc,4)*.76))+15;
 const run=trace(e,target+35);
 if(e.inc&&major(e)){
   for(const d of [target,target-20,56]){
     if(d>run.len-12)continue;
     if(addSign(run.point(d),0,cross,42)){hit('advance');break;}
   }
 }
 if(e.out){
   const offset=Math.min(45,run.len-16);
   if(offset>=27&&addSign(run.point(offset),1,null,54))hit('confirm');
 }
 if(e.inc&&v>=20&&v<=100&&v%10===0&&run.len>100){
   const target=run.point(run.len-15);
   if(target&&Number(target[2].t.maxspeed)===v&&!near(target[0],target[1],fields,58)&&addSign(target,9,v,42))hit('speed');
 }
}
Object.assign(stats,{added:signals.length,arms:signals.reduce((s,r)=>s+r[2].length,0),yield:signs.filter(s=>s[3]===8).length});
console.error('street controls',JSON.stringify(stats));
const labels=JSON.parse(fs.readFileSync('infill/road-labels.json'));
const used=new Set([...roadNames,...rows.flat().map(r=>r[7]),...signals.flatMap(s=>s[2].map(r=>r[7])),...signs.map(r=>r[4]),...f.signs.map(r=>r[3]),...(f.outer?.signs??[]).map(r=>r[3])]);
const value=JSON.stringify({signals,signs,labels:Object.fromEntries(Object.entries(labels).filter(([name])=>used.has(name)))});
if(process.argv.includes('--pack')){
 const name='release/assets/district.json',raw=fs.readFileSync(name,'utf8');
 // Insert into the infill object without re-serialising quantised path references.
 const marker='"infill":{';
 if(raw.split(marker).length!==2)throw Error('Missing unique infill map');
 fs.writeFileSync(name,raw.replace(marker,marker+'"controls":'+value+','));
}
if(process.env.MZ_CONTROLS)fs.writeFileSync(process.env.MZ_CONTROLS,JSON.stringify({stats,signals,signs}));
