// Existing perforated waiting-seat variants keep exact old ordered shape
// emission, real Three native batching, seat anchors, collisions and host state.
// The test also reverses the small owner edits to the pinned official father.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,perforatedSeatRow,printBoard} from '../src/landmarks/landmark-kit.js';
import {panel,steel,cloud,charcoal,ocean} from '../src/landmarks/hub-kit.js';
import {regionalSites,transferPose} from '../src/transit/regional-fares.js';
import {rollingCase} from '../src/gameplay/daily-life.js';
import {southGround} from '../src/landmarks/south/south-terrain.js';
const wd=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const rev=process.env.MZ_PERFORATED_SEAT_BASE;
const kitFile='src/landmarks/landmark-kit.js',hub='src/landmarks/hub-interior.js',metro='src/metro/station-details.js',fare='src/transit/regional-fares.js';
const rail='src/transit/regional-rail.js',west='src/transit/rail-landmarks.js';
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const oldHub=` function bench(x,z,angle,tint=color){
  const t=Math.cos(angle);
  k.box(x,y+.298,z,4.15,.11,.27,steel);
  for(let i=-2;i<=2;i++){
   const u=x+.78*i;
   k.finishBox(upholstery,u,y+.446,z,.75,.118,.59,tint);
   k.finishBox(upholstery,u,y+.784,z-t*.28,.745,.678,.095,tint,0,-t*.106);
   k.box(u-.37,y+.64,z,.043,.054,.56,steel);
   seats.push({x:u,z,angle});
  }
  for(const u of [-1.43,1.43])k.box(x+u,y+.174,z,.24,.35,.67,steel);
  block(x,z,4.22,.83);
 }
`;
const oldMetro=`    for(let i=-1;i<=1;i++){
      const sx=x+i*.61;
      platform.finishBox(perforated,sx,.49,0,.54,.072,.46,'#c2cbc6');
      platform.finishBox(perforated,sx,.73,-.21,.54,.42,.066,'#c3cfc7',0,-.09);
    }
    platform.box(x,.37,0,1.85,.08,.10,'#677571');
    for(const d of [-.64,.64])platform.box(x+d,.19,0,.12,.36,.31,'#68756f');
`;
const oldP4=`function p4Seat(k,T,u){
  const chrome=interiorFinish(T,'steel'),seat=interiorFinish(T,'perforatedSeat');
  const x=Math.sign(u)*1.91;
  for(const side of [-1,1]){
    const leg=x+side*.87;
    k.finishBox(chrome,leg,.325,-2.68,.094,.41,.148,'#899499');
    k.finishBox(chrome,leg,.143,-2.68,.133,.047,.436,'#abb6b8');
  }
  k.finishBox(chrome,x,.50,-2.68,2.30,.10,.10,'#697984');
  for(let i=-2;i<=2;i++){
    const a=x+i*.46;
    k.finishBox(seat,a,.59,-2.68,.445,.076,.44,'#c7d1d1');
    k.finishBox(seat,a,.831,-2.868,.445,.447,.063,'#bfced2',0,-.10);
    k.finishBox(chrome,a,.580,-2.464,.442,.035,.024,'#6b858e');
  }
}
`;
function legacySource(f){
 let s=read(f);
 if(f===kitFile)return s.replace(cut(s,'// Perforated public seating:','// Slats only;'),'');
 if(f===hub)return s.replace("import {perforatedSeatRow} from './landmark-kit.js';\n",'').replace(cut(s,' function bench(',' for(let i=0;i<Math.ceil(width/8);i++)'),oldHub);
 if(f===metro)return s.replace(',perforatedSeatRow','').replace("    perforatedSeatRow(platform,{profile:'metro',x,z:0,seat:perforated});\n",oldMetro);
 if(f===fare)return s.replace(',perforatedSeatRow','').replace(cut(s,'function p4Seat(','\nfunction canopy('),oldP4);
 return s;
}
const old=f=>rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:wd,encoding:'utf8'}):legacySource(f);
const shape=new T.MeshStandardMaterial({name:'stock shape'}),unit=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,12),plane=new T.PlaneGeometry();
const finishMaterials=new Map();
const finish=(_,name)=>{
 if(!finishMaterials.has(name))finishMaterials.set(name,new T.MeshStandardMaterial({name:'test finish / '+name}));
 return finishMaterials.get(name);
};
const upholstery=finish(T,'perforatedSeat'),chrome=finish(T,'steel'),shade=finish(T,'contact');
const materials={unit,round,panel:plane,shape,ball:new T.SphereGeometry(.5,8,6),plant:finish(T,'plant'),grass:finish(T,'grass')};
const flat=()=>0,grade=(x,z)=>3+Math.sin(x*.081)*.43-z*.021;
const digest=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const meshSnapshot=root=>root.children.map(m=>({geometry:m.geometry.type,material:m.material.name,count:m.count,
 matrix:digest(m.instanceMatrix.array),color:digest(m.instanceColor.array),attrs:Object.fromEntries(Object.entries(m.geometry.attributes).map(([name,a])=>[name,digest(a.array)])),
 index:digest(m.geometry.index.array),sphere:[...m.boundingSphere.center.toArray(),m.boundingSphere.radius],shadow:[m.castShadow,m.receiveShadow],
 triangles:m.geometry.index.count/3*m.count,bytes:m.instanceMatrix.array.byteLength+m.instanceColor.array.byteLength}));
function native(rows,ground){
 const root=new T.Group(),solids=[],samples=[],k=landmarkKit(T,materials,root,(...a)=>(samples.push(a),ground(...a)),(...a)=>solids.push(a));
 for(const [method,...args]of rows)if(['box','finishBox','plant','solid'].includes(method))k[method](...args);
 k.finish();return {samples,solids,draws:meshSnapshot(root)};
}
function art(draw){
 const events=[],canvas=new Proxy({},{get:(_,k)=>(...v)=>events.push([k,...v]),set:(_,k,v)=>(events.push(['set',k,v]),true)});
 draw(canvas,768,320);return events;
}
function recorder(){
 const calls=[];
 const k=Object.fromEntries(['box','finishBox','plant','cyl','rod','ball','solid','bench','planter','finish','face'].map(method=>[method,(...args)=>{
  calls.push([method,...args.map(v=>typeof v==='function'?art(v):v)]);
  if(method==='face')return draw=>calls.push(['repaint',art(draw)]);
 }]));
 return {calls,k};
}
const buildHub=s=>new Function('interiorFinish','hubFinish','panel','steel','cloud','charcoal','ocean','perforatedSeatRow',
 cut(s,'export function concourse(','export function hallPeople(').replace('export function','function')+'return concourse;')
 (finish,finish,panel,steel,cloud,charcoal,ocean,perforatedSeatRow);
const hubGroup=cut(read(rail),' for(const x of [-9.7,9.7]){',' h.board(0,11.8');
const westGroup=cut(read(west),' for(let i=-1;i<=1;i++)for(const side of [-1,1]){','\n}\nexport function southShell');
function hallCase(s,westStation,angleCases=false){
 const o=recorder(),h=buildHub(s)({T,kit:()=>o.k},{width:westStation?154:82,depth:44,y:8.4,rise:westStation?16:11,color:'#225492',title:'原测试站厅',custom:westStation});
 const rows=[],bench=h.bench;
 h.bench=(...a)=>{const i=o.calls.length;bench(...a);rows.push(...o.calls.slice(i));};
 if(westStation)new Function('h','pi',westGroup)(h,Math.PI);
 new Function('h','freight','s','track','color',hubGroup)(h,false,{name:'原测试站厅'},{number:'P1'},'#225492');
 if(angleCases)for(const a of [-.72,1.37])h.bench(6.3,8.2,a,'#647c99'); // controlled non-production angles
 const occupancy=[];
 for(const {x,z,angle}of h.seats)occupancy.push([x,z,angle,h.free(x,z,8.4),h.free(x,z+1.18,8.4),h.free(x,z,7.7)]);
 return {rows,calls:o.calls,bounds:h.bounds,seats:h.seats,occupancy};
}
test('whole actual regional and west hall host calls and 10/46 original rows preserve exact five-seat geometry, anchors, pitch, whole-hall bounds and walking access',()=>{
 let combined=0;
 for(const westStation of [false,true]){
  const a=hallCase(old(hub),westStation),b=hallCase(read(hub),westStation);
  assert.deepEqual(b,a);
  const rows=westStation?46:10;
  assert.equal(b.rows.length,rows*18);
  assert.equal(b.seats.length,rows*5);
  assert(b.occupancy.every(v=>v[3]===false));
  for(const K of [flat,grade]){
   const A=native(a.rows,K),B=native(b.rows,K);assert.deepEqual(B,A);
   assert.equal(B.draws.reduce((n,v)=>n+v.count,0),rows*18);
   assert.equal(B.draws.reduce((n,v)=>n+v.triangles,0),rows*216);
   assert.equal(B.draws.reduce((n,v)=>n+v.bytes,0),rows*1368);
  }
  combined+=rows;
 }
 assert.equal(combined,56);
 assert.deepEqual(hallCase(read(hub),false,true),hallCase(old(hub),false,true));
});
function metroCase(s){
 const o=recorder(),block=cut(s,'  for(const x of [-36,-24,24,39]){','  for(const x of [-22.52,40.48]){');
 new Function('platform','shade','perforated','perforatedSeatRow',block)(o.k,shade,upholstery,perforatedSeatRow);
 return o.calls;
}
test('original four metro rows and twelve cushions retain old contact shadows, four exact collision boxes, all real shape matrices and old material owners',()=>{
 const a=metroCase(old(metro)),b=metroCase(read(metro));assert.deepEqual(b,a);
 assert.equal(b.filter(v=>v[0]==='plant').length,4);assert.equal(b.filter(v=>v[0]==='finishBox').length,24);assert.equal(b.filter(v=>v[0]==='box').length,12);
 assert.deepEqual(b.filter(v=>v[0]==='solid').map(v=>v.slice(1)),[-36,-24,24,39].map(x=>[x,0,.91,.28,.99]));
 for(const K of [()=>-13,grade]){
  const A=native(a,K),B=native(b,K);assert.deepEqual(B,A);
  assert.equal(B.draws.reduce((n,v)=>n+v.triangles,0),440);
  assert.equal(B.draws.reduce((n,v)=>n+v.bytes,0),3040);
  assert.equal(B.draws.find(v=>v.material===shade.name).shadow[0],false);
 }
});
const p4Builder=s=>new Function('interiorFinish','perforatedSeatRow',cut(s,'function p4Seat(','\nfunction canopy(')+'return p4Seat;')(finish,perforatedSeatRow);
function p4Rows(s){const o=recorder();for(const u of [-2.12,1.98])p4Builder(s)(o.k,T,u);return o.calls;}
test('actual P4 two five-seat rows keep separate chrome feet, beam, perforated pans and front lips at their old exact coordinates',()=>{
 const a=p4Rows(old(fare)),b=p4Rows(read(fare));assert.deepEqual(b,a);assert.equal(b.length,40);
 assert.equal(b.filter(r=>r[1]===upholstery).length,20);assert.equal(b.filter(r=>r[1]===chrome).length,20);
 for(const K of [flat,grade]){
  const A=native(a,K),B=native(b,K);assert.deepEqual(B,A);
  assert.equal(B.draws.reduce((n,v)=>n+v.triangles,0),480);
  assert.equal(B.draws.reduce((n,v)=>n+v.bytes,0),3040);
 }
});
function canopyCase(s,site,ground){
 const root=new T.Group(),o=recorder(),registrations=[],modelStates=[],motions=[];
 const actor=(ctx,parent,style)=>{
  const group=new T.Group();group.name='controlled passenger '+style;parent.add(group);
  return {style,group,rig:{thighL:{position:{y:.81}}}};
 };
 const model=(ctx,parent,name,draw)=>{
  const group=new T.Group();group.name=name;parent.add(group);
  draw(o.k);modelStates.push(group);return group;
 };
 const owner=new Function('landmarkKit','interiorFinish','windowGlass','interiorContact','transferPose','regionalSites','printBoard','actor','model','rollingCase','walk','seatActor','perforatedSeatRow',
  cut(s,'function p4Status(','export function regionalWaitingAreas(')+'return canopy;')
  (()=>o.k,finish,()=>finish(T,'windowGlass'),()=>shade,transferPose,regionalSites,printBoard,actor,model,rollingCase,
    (p,...a)=>motions.push(['walk',p.style,...a]),(p,...a)=>motions.push(['sit',p.style,...a]),perforatedSeatRow);
 const tick=owner({T,materials},root,site,ground,(...a)=>registrations.push(a));
 const states=[];
 for(const [t,job]of [[0,null],[23,{mode:'regional',route:'rail-airfield',step:'pickup'}],[24,{mode:'regional',route:'rail-airfield',step:'pickup'}],
 [27,{mode:'regional',route:'rail-airfield',step:'dropoff'}],[29,{mode:'regional',route:'airfield-rail',step:'dropoff'}],[54,null],[76,null]]){
  tick(t,job);states.push(modelStates.map(g=>[g.position.toArray(),g.rotation.toArray()]));
 }
 return {calls:o.calls,registrations,motions,states,transform:[root.children[0].position.toArray(),root.children[0].rotation.toArray()]};
}
test('actual complete P4 and original non-P4 canopy source, registration and status/rolling luggage paths stay equivalent in controlled host; no new F',()=>{
 for(const site of [regionalSites.southP4,regionalSites.luogangGate])for(const K of [flat,(x,z)=>southGround(x,z,0)]){
  const a=canopyCase(old(fare),site,K),b=canopyCase(read(fare),site,K);assert.deepEqual(b,a);
  const seats=b.registrations.filter(r=>r[2]===1.41&&r[3]===.34&&r[4]===1.06);
  assert.equal(seats.length,2);
  if(site===regionalSites.southP4){
   assert.equal(b.calls.filter(v=>v[0]==='repaint').length,4);
   assert(b.motions.some(v=>v[0]==='walk'));assert(b.motions.some(v=>v[0]==='sit'));
  }else{
   assert.equal(b.calls.filter(v=>v[0]==='bench').length,2);
   assert.equal(b.calls.filter(v=>v[0]==='repaint').length,0);
  }
 }
});
test('all old native UUID creation streams and stock seat buffers equal on both old and new grades',()=>{
 function counted(fn){
  const original=Math.random;let seed=28753,calls=0;
  Math.random=()=>{calls++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  try{return {result:fn(),calls};}finally{Math.random=original;}
 }
 const rows=source=>[...hallCase(source(hub),false).rows,...metroCase(source(metro)),...p4Rows(source(fare))];
 const a=counted(()=>rows(old)),b=counted(()=>rows(read));assert.deepEqual(b,a);assert.equal(b.calls,0);
 assert.deepEqual(counted(()=>native(a.result,grade)),counted(()=>native(b.result,grade)));
});
test('only original three perforated row emitters move; complete original owner state/collision/material/pedestrian and unrelated seat source remains unchanged',()=>{
 if(!rev)return;
 for(const f of [kitFile,hub,metro,fare])assert.equal(legacySource(f),old(f),f);
 for(const f of [rail,west,'src/airport/airport-boarding.js','src/airport/terminal-fitout.js','src/landmarks/south/south-concourse.js','src/buildings/interior-finishes.js',
  'src/landmarks/hub-kit.js','src/core/integration.js','src/gameplay/daily-life.js'])assert.equal(read(f),old(f),f);
});
