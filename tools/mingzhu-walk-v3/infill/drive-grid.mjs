import {readFileSync as read,writeFileSync} from 'node:fs';
import {streetNavigation} from '../src/roads/street-navigation.js';
import {joinStreets} from '../src/world/infill.js';
import {expandMap} from '../src/world/map-paths.js';
// Rebuild the public graph with exactly the cuts and vehicle permissions used in game.
const assets=process.argv[2]??'release/assets';
const raw=JSON.parse(read(assets+'/district.json')),data=expandMap(raw,read(assets+'/'+raw.pathFile));
const {features,infill:f,botanicMap,oldTownMap,roadDetails:details}=data;
const campus=JSON.parse(read(assets+'/campus.json'));
const dashuBounds=(x,z)=>(x>-7040&&x< -3250&&z> -8170&&z< -5380)||(x> -3860&&x< -1480&&z> -6960&&z< -2910);
const bridges=new Set(features.filter(([kind,id,_name,type,level,points])=>
    kind==='road'&&level===1&&!type.startsWith('trunk')&&!type.startsWith('motorway')&&
    points.some(([x,z])=>x>4410||dashuBounds(x,z))&&details[id]?.bridge==='yes').map(row=>row[1]));
for(const id of [...botanicMap.bridges,...oldTownMap.bridgeIds])bridges.add(id);
for(const id of ['290510412','303060429'])if(details[id]?.bridge==='yes')bridges.add(id);
const detached=new Set(f.outer||process.argv[3]?[]:f.detached);
const routed=joinStreets(joinStreets(features,f.joins),campus.cuts).filter(r=>!detached.has(r[1]));
for(const [i,[group,seed,path]] of campus.graph.entries()){
 const id='yard-'+i;details[id]={access:'destination',width:4.6,lanes:'2',maxspeed:15};routed.push(['road',id,group,'service',0,path]);
}
if(f.outer){
 Object.assign(details,f.outer.tags);
 routed.push(...f.outer.roads);
 const cut=joinStreets(routed,f.outer.joins);
 routed.forEach((_,i)=>routed[i]=cut[i]);
}
Object.assign(details,f.transport.access);
for(const [id,name,kind,,,points] of f.transport.decks){
 if(!f.transport.access[id])continue;
 bridges.add(id);routed.push(['road',id,name,kind,1,points]);
}
const nav=streetNavigation(routed,details,bridges);
const {nodes,segments,nearby}=nav;
if(process.argv[3]){
 if(f.outer)throw Error("Seed with the unextended district from a baseline build");
 const eligible=new Set(segments.map(s=>s.way));
 writeFileSync(process.argv[3],JSON.stringify({roads:routed.filter(r=>r[0]==='road'&&eligible.has(r[1])),details}));
}
let anchor=nearby({x:0,z:0},s=>!s.way.startsWith('yard-'))[0];
const reverse=nodes.map(()=>[]),both=nodes.map(()=>[]);
for(const [a,n] of nodes.entries())for(const [b] of n.edges){reverse[b].push(a);both[a].push(b);both[b].push(a)}
function visit(adj){const q=new Set([anchor.s.a]);for(const a of q)for(const b of adj[a])q.add(b);return q}
const forth=visit(nodes.map(v=>v.edges.map(a=>a[0]))),back=visit(reverse),weak=visit(both);
const L=rows=>rows.reduce((s,r)=>s+r.len/1000,0);
const good=s=>forth.has(s.a)&&forth.has(s.b)&&back.has(s.a)&&back.has(s.b);
console.log('Anchor',anchor.s.name,anchor.point,'detached',detached.size,'nodes',nodes.length,'segments',segments.length)
for(const [k,rows] of Object.entries({all:segments,street:segments.filter(s=>!s.way.startsWith('yard-')),yard:segments.filter(s=>s.way.startsWith('yard-'))})){
 const weakRows=rows.filter(s=>weak.has(s.a)),bothWays=rows.filter(good);
 console.log(k,'all km',L(rows),'ignoring direction',L(weakRows),'round trip',L(bothWays),'ratio',L(bothWays)/L(rows));
}
const lengths=new Map(),kinds={},rim=new Map();
const outer=f.outer,nearEdge=n=>Math.min(n.x+14002.63,15997.37-n.x,n.z+18837.09,11162.91-n.z);
for(const s of segments)if(!good(s)){
 const d=s.len/1000; lengths.set(s.name,(lengths.get(s.name)||0)+d);kinds[s.type]=(kinds[s.type]||0)+d;
 if(nearEdge(nodes[s.a])<1||nearEdge(nodes[s.b])<1)rim.set(s.way,s.name);
}
console.log('not reversible km by type',Object.fromEntries(Object.entries(kinds).map(([k,v])=>[k,Math.round(v)])),'rim',rim.size)
console.log('not reversible km by name',[...lengths].sort((a,b)=>b[1]-a[1]).slice(0,25).map(([k,v])=>k+Math.round(v)).join(' '))
if(outer){
 const sites=[];
 for(const [X,Z] of [[-11000,-14500],[3000,-16000],[11900,-10900],[13150,-2500],[1000,9100],[-11400,5500],[-10200,-4500],[6100,-13200]]){
  const s=nav.streetPoint(X,Z,s=>s.len>160&&s.name!=='支路'&&s.way.startsWith('rim-')&&s.type!=='service');
  const r=segments.find(u=>u.way===s.way&&u.len>160&&good(u));
  const a=nodes[r.forward?r.a:r.b],b=nodes[r.forward?r.b:r.a];
  const row=[s.name,a.x,a.z,b.x,b.z,s.way];sites.push(row);
 }
 console.log('sites',JSON.stringify(sites));
}
if(outer){
 const [west,north,east,south]=outer.bounds;
 const cell=(x,z)=>Math.floor((x-west)/1000)+30*Math.floor((z-north)/1000);
 const cells=new Map();
 // Split at exact kilometre boundaries. Corners touching only a vertex do
 // not create a fictitious drivable district.
 for(const s of segments){
  const a=nodes[s.a],b=nodes[s.b],dx=b.x-a.x,dz=b.z-a.z;
  const times=[0,1];
  for(const [u,v,origin] of [[a.x,b.x,west],[a.z,b.z,north]]){
   if(u===v)continue;
   for(let k=Math.floor((Math.min(u,v)-origin)/1000)+1;origin+k*1000<Math.max(u,v);k++)times.push((origin+k*1000-u)/(v-u));
  }
  times.sort((a,b)=>a-b);
  for(let i=1;i<times.length;i++){
   const t=(times[i-1]+times[i])/2,x=a.x+t*dx,z=a.z+t*dz;
   if(x<west||x>=east||z<north||z>=south||times[i]-times[i-1]<1e-6)continue;
   const k=cell(x,z);if(!cells.has(k))cells.set(k,{km:0,round:0,surface:false,stop:false});
   const row=cells.get(k),d=s.len*(times[i]-times[i-1])/1000;
   row.km+=d;
   if(!good(s))continue;
   row.round+=d;
   if(a.elevation||b.elevation||s.way.startsWith('deck-'))continue;
   row.surface=true;
   if(s.len>=3.5&&!s.type.endsWith('_link')&&!/^(motorway|trunk)$/.test(s.type))row.stop=true;
  }
 }
 const stats={totalKm:L(segments),roundTripKm:L(segments.filter(good)),cells:cells.size,round:0,surface:0,stop:0,noReturn:[],empty:[],rim:rim.size};
 for(let i=0;i<900;i++){
  const row=cells.get(i);
  if(!row){stats.empty.push(i);continue;}
  if(row.round)stats.round++;else stats.noReturn.push(i);
  if(row.surface)stats.surface++;if(row.stop)stats.stop++;
 }
 // Independently exclude map-edge vertices, small lanes and low clearances.
 // This second pass catches a route that depends on a point outside the
 // playable inset, even if the unbounded graph regards it as connected.
 const widths={motorway:11,trunk:10.5,primary:9,secondary:8,tertiary:7,residential:5.5};
 const edges=nodes.map(()=>[]),rev=nodes.map(()=>[]);
 for(const s of segments){
  const tags=details[s.way]??{};
  const w=+tags.width||+tags.lanes*3.25||widths[s.type]||4.5;
  if(w<2.36||parseFloat(tags.maxheight)<2.08||Math.min(nearEdge(nodes[s.a]),nearEdge(nodes[s.b]))<=1.15)continue;
  if(s.forward){edges[s.a].push(s.b);rev[s.b].push(s.a);}
  if(s.backward){edges[s.b].push(s.a);rev[s.a].push(s.b);}
 }
 const fwd=visit(edges),ret=visit(rev);
 const driveable=s=>fwd.has(s.a)&&fwd.has(s.b)&&ret.has(s.a)&&ret.has(s.b)&&
    (edges[s.a].includes(s.b)||edges[s.b].includes(s.a));
 const reached=new Set();
 for(const s of segments){
  if(!driveable(s))continue;
  const a=nodes[s.a],b=nodes[s.b],n=Math.ceil(s.len/4);
  if(a.elevation||b.elevation||s.way.startsWith('deck-'))continue;
  for(let j=0;j<=n;j++)reached.add(cell(a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n));
 }
 stats.sedanCells=reached.size;
 stats.excluded=[...cells.keys()].filter(k=>!reached.has(k));
 console.log('2.2 m by 2 m ground reach',stats.sedanCells,stats.excluded);
 const examples=[];
 for(let iz=0;iz<6;iz++)for(let ix=0;ix<6;ix++){
  const x=west+2500+5000*ix,z=north+2500+5000*iz;
  const p=nav.streetPoint(x,z,(s,a,b)=>driveable(s)&&Math.abs(x-a)<2500&&Math.abs(z-b)<2500);
  if(!p)throw Error('missing road in region '+ix+'/'+iz);
  const home={...anchor.point,way:anchor.s.way};
  const to=nav.route(home,p,driveable),back=nav.route(p,home,driveable);
  if(!to||!back)throw Error('no round trip '+JSON.stringify(p));
  examples.push([p.name,Math.round(p.x),Math.round(p.z),to.length,back.length]);
 }
 stats.pairs=examples.length;
 if(stats.round!==stats.cells)throw Error('disconnected road grid cells: '+stats.noReturn);
 console.log('coverage',JSON.stringify(stats));
 if(process.env.REPORT)writeFileSync(process.env.REPORT,JSON.stringify({stats,examples,cells:Object.fromEntries(cells)},null,2));
}
if(process.env.BREAKS){
 const flagged=segments.filter(s=>!good(s));
 const fails=flagged.map(s=>[s.way,s.name,s.type,nodes[s.a].x,nodes[s.a].z,nodes[s.b].x,nodes[s.b].z,weak.has(s.a),forth.has(s.a),back.has(s.a),nodes[s.a].elevation]);
 writeFileSync(process.env.BREAKS,JSON.stringify(fails));
}
