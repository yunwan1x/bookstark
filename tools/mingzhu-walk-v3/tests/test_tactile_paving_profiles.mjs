// Exact legacy tactile bricks and frontage strips share shape recipes without
// changing the original path, surface heights, colours, warnings or ownership.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {tactileTile,tactileStrip} from '../src/transit/transit-frontage.js';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';
import {lotusLanding} from '../src/landmarks/landmarks.js';

const wd=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const rev=process.env.MZ_TACTILE_BASE;
const old=f=>rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:wd,encoding:'utf8'}):read(f);
const transit='src/transit/transit-frontage.js',landmarks='src/landmarks/landmarks.js';
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const flat=()=>.7,grade=(x,z)=>.7+Math.sin(x*.019)*.44+.003*z;
const materials={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),shape:new T.MeshStandardMaterial()};
const hash=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
function snapshot(root){
 root.updateMatrixWorld(true);const states=[];
 root.traverse(n=>{
  const row={name:n.name,type:n.type,visible:n.visible,world:n.matrixWorld.toArray()};
  if(n.isInstancedMesh)Object.assign(row,{count:n.count,geometry:n.geometry.type,
   matrix:hash(n.instanceMatrix.array),color:hash(n.instanceColor.array),index:hash(n.geometry.index.array),
   position:hash(n.geometry.attributes.position.array),bounds:[...n.boundingSphere.center.toArray(),n.boundingSphere.radius],
   triangles:n.count*n.geometry.index.count/3,bytes:n.instanceMatrix.array.byteLength+n.instanceColor.array.byteLength,
   shadow:[n.castShadow,n.receiveShadow],stockMaterial:n.material===materials.shape});
  states.push(row);
 });return states;
}
function draw(fn,ground=flat){
 const root=new T.Group(),samples=[],solids=[],calls=[],kit=landmarkKit(T,materials,root,(...a)=>(samples.push(a),ground(...a)),(...a)=>solids.push(a));
 for(const key of ['box','cyl']){const f=kit[key];kit[key]=(...a)=>{calls.push([key,...a]);return f(...a);};}
 fn(kit);kit.finish();return {calls,samples,solids,nodes:snapshot(root)};
}
// Pin original recipes for all builds, including shallow builds without the old Git object.
function oldTile(k,x,z,yaw,kind='bar'){
 const cs=Math.cos(yaw),sn=Math.sin(yaw);
 k.box(x,.218,z,.34,.024,.34,'#aa8d4d',yaw);
 if(kind==='dot'){
  for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)k.cyl(x+cs*u*.084+sn*v*.084,.239,z-sn*u*.084+cs*v*.084,.034,.021,.034,'#c6ac66',yaw);
 }else for(const u of [-.089,0,.089])k.box(x+cs*u,.237,z-sn*u,.023,.017,.267,'#c1a762',yaw);
}
function oldStrip(kit,points,elevation,warning=true){
 const path=pathLine(points),base='#ae8d50',top='#c9a65c',width=.39;
 for(let d=0;d<path.length;d+=.35){
  const span=Math.min(.35,path.length-d),[x,z,yaw]=path.at(d+span*.5);
  kit.box(x,elevation,z,width,.022,Math.max(.012,span-.005),base,yaw);
  for(const offset of [-.114,-.039,.039,.114])kit.box(x+Math.cos(yaw)*offset,elevation+.015,z-Math.sin(yaw)*offset,.031,.013,Math.max(.010,span-.025),top,yaw);
 }
 if(!warning)return;
 const [x,z,yaw]=path.at(path.length),c=Math.cos(yaw),s=Math.sin(yaw);
 kit.box(x+s*.26,elevation,z+c*.26,1.16,.023,.50,base,yaw);
 for(let i=-4;i<=4;i++)for(let j=1;j<5;j++)kit.cyl(x+c*i*.107+s*j*.10,elevation+.016,z-s*i*.107+c*j*.10,.044,.015,.044,top);
}
const A=rev?{
 tile:new Function(cut(old(landmarks),'function tactileTile(','export function d1Corner(')+';return tactileTile;')(),
 strip:new Function('pathLine',cut(old(transit),'export function tactileStrip(','// Each route turns').replace('export ','')+';return tactileStrip;')(pathLine)
}:{tile:oldTile,strip:oldStrip};
test('both original small brick types preserve exact colour, dimensions, part order and Three matrix/geometry on slopes',()=>{
 let count=0;
 for(const ground of [flat,grade])for(const [x,z] of [[0,0],[-6.36,3.13],[316.2,249.3],[-3972.28,-8027.22]])for(const yaw of [-Math.PI,-.71,0,Math.PI/2,2.12])for(const kind of ['bar','dot']){
  const a=draw(k=>A.tile(k,x,z,yaw,kind),ground),b=draw(k=>tactileTile(k,x,z,yaw,kind),ground);
  assert.deepEqual(b,a);assert.equal(b.calls.length,kind==='dot'?10:4);assert.equal(b.solids.length,0);count++;
 }
 assert.equal(count,80);
});
test('existing strip and warning pad formulas preserve exact outputs at straight bends, reverse, short partial span and disabled warnings',()=>{
 let count=0;
 for(const points of [[[2.5,1.4],[2.5,1.414]],[[0,0],[0,.35]],[[0,0],[0,.731]],[[1,2],[4,5],[6,2]],[[6,2],[4,5],[1,2]],[[1000,-1000],[1035,-997]]])
  for(const ground of [flat,grade])for(const warning of [false,true])for(const y of [.029,.152,.234]){
   const a=draw(k=>A.strip(k,points,y,warning),ground),b=draw(k=>tactileStrip(k,points,y,warning),ground);
   assert.deepEqual(b,a);assert.equal(b.solids.length,0);
   assert.equal(b.calls.filter(c=>c[0]==='cyl').length,warning?36:0);count++;
  }
 assert.equal(count,72);
 // A sub-centimetre line was already rejected by the original path sampler.
 for(const strip of [A.strip,tactileStrip])assert.throws(()=>draw(k=>strip(k,[[2.5,1.4],[2.5,1.404]],.152,true)),/start/);
});
function squareSites(src,drawTile){
 const gate=cut(src,'  for(let i=0;i<7;i++)tactileTile(k,-6.36','  for(const v of [2.77');
 const d1=cut(src,'  for(let i=0;i<7;i++)tactileTile(k,-.14','  // A small stainless inset');
 const landing=cut(src,'  for(const u of [-.35,0,.35])tactileTile','  // Do not infer an accessible ramp');
 return [gate,d1,landing].map(block=>draw(k=>new Function('k','tactileTile',block)(k,drawTile),grade));
}
test('actual original 19 landmark tiles exactly remain across three host snippets: 14 bar and five dot, no resource increase',()=>{
 const a=squareSites(old(landmarks),A.tile),b=squareSites(read(landmarks),tactileTile);
 assert.deepEqual(b,a);assert.deepEqual(b.map(p=>p.calls.length),[34,34,38]);
 const total=b.flatMap(r=>r.calls),nodes=b.flatMap(r=>r.nodes);
 assert.equal(total.filter(c=>c[0]==='box').length,61);
 assert.equal(total.filter(c=>c[0]==='cyl').length,45);
 assert.equal(nodes.reduce((n,m)=>n+(m.triangles??0),0),2892);
 assert.equal(nodes.reduce((n,m)=>n+(m.bytes??0),0),8056);
 assert(b.every(r=>r.solids.length===0));
});

function callAt(src,needle,after=0){
 const i=src.indexOf(needle,after),open=src.indexOf('(',i);assert(i>=0&&open>=0,needle);
 let depth=0,quote='';
 for(let j=open;j<src.length;j++){
  const c=src[j];if(quote){if(c==='\\')j++;else if(c===quote)quote='';continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if(c==='(')depth++;if(c===')'&&--depth===0)return src.slice(i,j+1);
 }
 throw Error(needle);
}
const frame=(x,z,a)=>(u,v)=>[x+Math.cos(a)*u+Math.sin(a)*v,z-Math.sin(a)*u+Math.cos(a)*v];
const path=pathLine([[2244.1,915],[2245.8,916],[2253.2,914.8]]),start=.68,end=path.length-.91;
const side=d=>{const [x,z,y]=path.at(d);return [x+Math.cos(y)*.28,z-Math.sin(y)*.28];};
const sites=[
 ['src/traffic/pedestrian-links.js','tactileStrip(kit,[side', {path,start,end,side}],
 ['src/landmarks/south/hefei-south.js','tactileStrip(k,[at(11.6', {at:frame(6341,-2200,-.16)}],
 ['src/landmarks/south/hefei-south.js','tactileStrip(k,[at(-6.7', {at:frame(6341,-2200,-.16),south:123}],
 ['src/landmarks/sams-north-plaza.js','tactileStrip(k,north.slice', {north:[[1199.9,-13.5],[1199.9,-.4],[1199.9,13.5]]}],
 ['src/landmarks/venues/aquatics-room.js','tactileStrip(k,[point', {point:frame(252.4,-72.3,1.19)}],
 ['src/landmarks/parks/nanyan-access.js','tactileStrip(k,[[x-Math', {x:2523.6,z:939,yaw:.28,dir:1}],
 ['src/landmarks/luogang/luogang-terminal.js','tactileStrip(entryKit,', {}],
 ['src/landmarks/parks/zoo-entry.js','tactileStrip(k,[area.at', {area:{at:frame(-1000,-2000,2.4)}}],
 ['src/landmarks/luogang/luogang-park.js','tactileStrip(waiting,', {}],
 ['src/landmarks/venues/stadium-approach.js','tactileStrip(k,[at(.16', {at:frame(523,193,-.76)}],
 ['src/landmarks/parks/dashu-frontage.js','tactileStrip(k,[turn,', {turn:[-3951.4,-8027.5],crossing:[-3962.3,-8027.3]}],
 ['src/landmarks/parks/dashu-frontage.js','tactileStrip(k,[[-3973.15', {other:[-3972.28,-8027.22]}],
];
test('all twelve existing frontage call expressions at their actual fixed inputs or controlled transformed anchors keep the original rendering',()=>{
 assert.equal(new Set(sites.map(r=>r[0])).size,10);assert.equal(sites.length,12);
 for(const [file,needle,params] of sites){
  const src=read(file),code=callAt(src,needle);if(rev)assert.equal(src,old(file));
  const invoke=fn=>draw(k=>new Function('tactileStrip','k','kit','entryKit','waiting',...Object.keys(params),code)(fn,k,k,k,k,...Object.values(params)),grade);
  assert.deepEqual(invoke(A.strip),invoke(tactileStrip),file);
 }
});

function oldLanding(src,drawTile){
 return new Function('landmarkKit','tactileTile',
  cut(src,'function corridorPaving(','function tactileTile(')+cut(src,'export function pickLotusLanding(','// North edge').replace(/export /g,'')+';return lotusLanding;')
  (landmarkKit,drawTile);
}
const chooseOld=rev?oldLanding(old(landmarks),A.tile):new Function('landmarkKit','tactileTile',
 cut(read(landmarks),'function corridorPaving(','export function d1Corner(')+cut(read(landmarks),'export function pickLotusLanding(','// North edge').replace(/export /g,'')+';return lotusLanding;')(landmarkKit,A.tile);
test('entire actual Lotus crossing landing retains dry-clear fallback, original spawn and 96 m visibility boundaries',()=>{
 for(const ground of [flat,grade])for(const actualArms of [false,true]){
  const run=create=>{
   const scene=new T.Scene(),clear=(x,z)=>Math.abs(x-316.2)<20&&Math.abs(z-249.3)<20;
   const arms=actualArms?[{x:379,z:273,fixture:'lotusMetroSignals',arms:[{paint:1,width:8,inbound:8,roadName:'莲花路',at:frame(316.2,252.44,0)}]}]:[];
   const survey=[{ends:[[316.2,251],[325,252]]}];
   const land=create(T,materials,scene,ground,arms,clear,survey);assert(land);
   const states=[];for(const [dx,overview] of [[0,false],[95.99,false],[96,false],[0,true],[0,false]]){
    land.update(land.x+dx,land.z,overview);states.push(snapshot(scene));
   }
   return {loc:{x:land.x,z:land.z,yaw:land.yaw,spawn:land.spawn,road:land.road},states};
  };
  const a=run(chooseOld),b=run(lotusLanding);assert.deepEqual(b,a);
  assert.deepEqual(b.states.map(s=>s[1].visible),[true,true,false,false,true]);
 }
});
test('only tactile geometry definitions move; host collision, F, routes, old signals/paving and all other business source unchanged',()=>{
 if(!rev)return;
 const t=read(transit),l=read(landmarks);
 assert.equal(t.replace(cut(t,'// Raised tactile paving uses','// Each route turns'),cut(old(transit),'export function tactileStrip(','// Each route turns')),old(transit));
 assert.equal(l.replace("import {tactileTile} from '../transit/transit-frontage.js';\n",'').replace('export function d1Corner(',cut(old(landmarks),'function tactileTile(','export function d1Corner(')+'export function d1Corner('),old(landmarks));
});
