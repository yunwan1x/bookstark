// All four former static park lamp families retain the original stock parts,
// ground samples and virtual light anchors. The dynamic lighting allocator is
// not replaced: feed the exact authored sites through it and compare budgets.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,pathLamp,pathLampSite} from '../src/landmarks/landmark-kit.js';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';
import {nanyanShore,configureNanyanGround} from '../src/landmarks/parks/nanyan-terrain.js';
import {insideRing} from '../src/landmarks/parks/qingyuan-terrain.js';
import {greenwayIds} from '../src/landmarks/parks/nanyan-greenway.js';
import {danxiaCycleLane} from '../src/landmarks/parks/feicui-streets.js';
import {streetLighting,lightUniforms} from '../src/rendering/street-lighting.js';

const wd=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const rev=process.env.MZ_PATH_LAMP_BASE;
const old=f=>rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:wd,encoding:'utf8'}):legacySource(f);
const feicui='src/landmarks/parks/feicui-lake.js',nanyan='src/landmarks/parks/nanyan-lake.js',access='src/landmarks/parks/nanyan-access.js',airport='src/landmarks/luogang/luogang-airport.js',kitFile='src/landmarks/landmark-kit.js';
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const originalFeicui=`function light(kit,x,z) {
  kit.cyl(x,1.73,z,.087,3.45,.087,'#4c6054');
  kit.box(x,3.56,z,.44,.11,.33,'#4e6155');
  kit.box(x,3.46,z,.31,.066,.23,'#ead9ab');
}
`;
const originalNanyan=`function lamppost(kit,x,z){
  kit.cyl(x,1.94,z,.092,3.86,.092,'#536962');
  kit.cyl(x,.13,z,.265,.26,.265,'#9ea496');
  kit.box(x,3.88,z,.207,.13,.42,'#68807a');
  kit.box(x,3.807,z,.176,.024,.33,'#e9dfa9');
}
`;
const originalAccess=`    kit.cyl(x,2.23,z,.092,4.4,.092,'#627478');kit.box(x,4.407,z-.18,.23,.10,.55,'#61757a');
    kit.box(x,4.347,z-.27,.156,.021,.35,'#f1e4b9');lightSites.push({x,z:z-.27,y:ground(x,z)+4.35,kind:'path'});
`;
const originalAirport=`    k.cyl(x+8.8,1.94,Z+side*.49,.093,3.87,.093,'#556962');
    const LX=x+8.8,LZ=Z+side*.49;
    k.box(LX,3.86,LZ,.46,.11,.27,'#667975');
    k.box(LX,3.81,LZ,.39,.022,.21,'#e9dcb6');
    lightSites.push({x:LX,z:LZ,y:ground(LX,LZ)+3.81,kind:'path'});
`;
function legacySource(f){
 let s=read(f).replace(',pathLamp,pathLampSite','');
 if(f===feicui)return s.replace('function boards(',originalFeicui+'function boards(')
  .replace("pathLamp(kit,lx,lz,'feicui')",'light(kit,lx,lz)').replace("pathLamp(kit,x-1.5,z+side*11.1,'feicui')",'light(kit,x-1.5,z+side*11.1)')
  .replace("pathLamp(kit,x,z,'feicui')",'light(kit,x,z)').replace("lamps.map(([x,z])=>pathLampSite(x,z,ground,'feicui'))","lamps.map(([x,z])=>({x,z,y:ground(x,z)+3.46,kind:'path'}))");
 if(f===nanyan)return s.replace('function parkTree(',originalNanyan+'function parkTree(')
  .replace("pathLamp(kit,x,z,'nanyan')",'lamppost(kit,x,z)').replace("pathLamp(kit,x+.76,z-.81,'nanyan')",'lamppost(kit,x+.76,z-.81)')
  .replace("lights.map(([x,z])=>pathLampSite(x,z,ground,'nanyan'))","lights.map(([x,z])=>({x,z,y:ground(x,z)+3.807,kind:'path'}))");
 if(f===access)return s.replace("    pathLamp(kit,x,z,'northAccess');lightSites.push(pathLampSite(x,z,ground,'northAccess'));\n",originalAccess);
 if(f===airport)return s.replace("    const LX=x+8.8,LZ=Z+side*.49;\n    pathLamp(k,LX,LZ,'luogang');lightSites.push(pathLampSite(LX,LZ,ground,'luogang'));\n",originalAirport);
 if(f===kitFile)return s.replace(cut(s,'// Original static park lamp silhouettes.','// Slats only;'),'');
 return s;
}
const flat=()=>4.12,grade=(x,z)=>.61*Math.sin(x*.07)-.012*z;
const materials={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),shape:new T.MeshStandardMaterial()};
const sha=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
function native(rows,ground){
 const root=new T.Group(),samples=[],solids=[],k=landmarkKit(T,materials,root,(...a)=>(samples.push(a),ground(...a)),(...a)=>solids.push(a));
 for(const [name,...args] of rows)if(['box','cyl','rod'].includes(name))k[name](...args);
 k.finish();
 return {samples,solids,nodes:root.children.map(m=>({geom:m.geometry.type,stock:m.material===materials.shape,count:m.count,
  matrix:sha(m.instanceMatrix.array),color:sha(m.instanceColor.array),index:sha(m.geometry.index.array),position:sha(m.geometry.attributes.position.array),
  bounds:[...m.boundingSphere.center.toArray(),m.boundingSphere.radius],shadow:[m.castShadow,m.receiveShadow],triangles:m.count*m.geometry.index.count/3,
  bytes:m.instanceMatrix.array.byteLength+m.instanceColor.array.byteLength}))};
}
function owner(ground){
 const calls=[],samples=[],solids=[],kit=new Proxy({},{get:(_,name)=>(...v)=>calls.push([name,...v])});
 return {kit,calls,samples,solids,ground:(...a)=>(samples.push(a),ground(...a)),solid:(...a)=>solids.push(a)};
}
const feicuiA=new Function(cut(old(feicui),'function light(','function boards(')+'return light;')();
const nanyanA=new Function(cut(old(nanyan),'function lamppost(','function parkTree(')+'return lamppost;')();
const data=JSON.parse(read('src/assets/nanyan-map.json'));
configureNanyanGround(data);
const airportMap=JSON.parse(read('src/assets/luogang-map.json'));
// Capture the exact old/new light-site mapping without the host's unrelated return fields.
const feicuiLights=s=>s.match(/lightSites:(lamps\.map\(.*\)),/)[1];
const nanyanLights=s=>s.match(/lightSites:(lights\.map\(.*\))\.concat\(access\.lightSites,parkRun\.lightSites\),/)[1];
function buildFeicui(s,ground){
 const o=owner(ground),{kit,solid}=o;
 const [x,z,yaw]=danxiaCycleLane.loop,c=Math.cos(yaw),sn=Math.sin(yaw),at=(v,u)=>[x+sn*v+c*u,z+c*v-sn*u];
 // Source order: sculpture lamps, wayside lamp with its own original solid, eight benches.
 const sculpture=cut(s,'  for(const side of [-1,1]) {\n    kit.bench(x+4.5','  for(let i=-6;i<=6;i++){');
 new Function('kit','light','pathLamp','x','z',sculpture)(kit,feicuiA,pathLamp,-3071,1036);
 const wayside=new Function('kit','solid','light','pathLamp','at',cut(s,'  const [lx,lz]=at(1.85,-5.47);','  const [sx,sz]=at(14.15,-3.06);')+'return {lamp:[lx,lz]};')(kit,solid,feicuiA,pathLamp,at);
 const tail=cut(s,'  const benches=[[-3038,906]','  kit.finish();');
 const benches=new Function('kit','light','pathLamp',tail+'return benches;')(kit,feicuiA,pathLamp);
 const lamps=new Function('benches','wayside',cut(s,'  const lamps=benches.concat','  const [cx,cz]=data.campusGate;')+'return lamps;')(benches,wayside);
 const lightSites=new Function('lamps','ground','pathLampSite','return '+feicuiLights(s))(lamps,o.ground,pathLampSite);
 return {calls:o.calls,samples:o.samples,solids:o.solids,sites:lightSites};
}
function buildNanyan(s,ground){
 const o=owner(ground),{kit}=o,paths=new Map(Object.entries(data.trails).map(([id,[w,coords]])=>[id,pathLine(coords)])),greenways=new Set(greenwayIds);
 const point=new Function(s.split('\n').find(l=>l.startsWith('const point='))+'return point;')();
 const rand=new Function(s.split('\n').find(l=>l.startsWith('const rand='))+'return rand;')();
 const parkRoad=data.features.find(r=>r[1]==='nanyan-road-1305650558-0')[5];
 const road=cut(s,'  const approach=pathLine(parkRoad)','  const shoreline=pathLine(data.outer)');
 const shore=cut(s,'  let lakesideLamps=0;','  for(const [x,z,yaw,title,sub] of [');
 const plantTree=(...a)=>o.calls.push(['plantTree',...a]),run=new Function(
  'pathLine','parkRoad','point','pathStrip','T','root','ground','stone','kit','lamppost','pathLamp','plantTree','greenways','paths','data','nanyanShore','insideRing','rand','pathLampSite',
  road+'const roads=lights.length;'+shore+'return {roads,sites:'+nanyanLights(s)+'};');
 const result=run(pathLine,parkRoad,point,()=>{},T,{},o.ground,{},kit,nanyanA,pathLamp,plantTree,greenways,paths,data,nanyanShore,insideRing,rand,pathLampSite);
 assert.equal(result.roads,43);assert.equal(result.sites.length,168);
 return {calls:o.calls,samples:o.samples,solids:o.solids,sites:result.sites};
}
function buildAccess(s,ground){
 const o=owner(ground);
 const body=cut(s,'  const lightSites=[];','  kit.finish();');
 const sites=new Function('kit','ground','pathLamp','pathLampSite',body+'return lightSites;')(o.kit,o.ground,pathLamp,pathLampSite);
 return {calls:o.calls,samples:o.samples,solids:o.solids,sites};
}
function buildAirport(s,ground){
 const o=owner(ground),[x,z]=airportMap.airportGate;
 const body=cut(s,'  const lightSites=[];','  k.box(x,3.75,z');
 const sites=new Function('k','x','z','ground','solid','pathLamp','pathLampSite',body+'return lightSites;')(o.kit,x,z,o.ground,o.solid,pathLamp,pathLampSite);
 return {calls:o.calls,samples:o.samples,solids:o.solids,sites};
}
const hosts=[[feicui,buildFeicui,11],[nanyan,buildNanyan,168],[access,buildAccess,9],[airport,buildAirport,2]];
const paints=new Set(['#4c6054','#4e6155','#ead9ab','#536962','#9ea496','#68807a','#e9dfa9','#627478','#61757a','#f1e4b9','#556962','#667975','#e9dcb6']);
const lampParts=rows=>rows.filter(r=>['box','cyl'].includes(r[0])&&paints.has(r[7]));
test('all 190 authored original lamp fixtures and matching virtual light anchors retain exact emission, colours, grades and native Three resources',()=>{
 for(const ground of [flat,grade]){
  const combined=[];
  for(const [file,build,count] of hosts){
   const a=build(old(file),ground),b=build(read(file),ground);
   assert.deepEqual(b,a,file);assert.equal(b.sites.length,count);
   assert(b.sites.every(s=>s.kind==='path'&&!('housing'in s)));
   assert.deepEqual(native(b.calls,ground),native(a.calls,ground));
   const rows=lampParts(b.calls);
   assert.equal(rows.length,count*(file===nanyan?4:3),file);combined.push(...rows);
   if(file===feicui)assert.equal(b.solids.length,1);
   if(file===nanyan||file===access)assert.equal(b.solids.length,0);
   if(file===airport)assert.equal(b.solids.length,2); // original gate posts only
  }
  assert.equal(combined.length,738);
  const m=native(combined,ground);
  assert.equal(m.nodes.reduce((n,x)=>n+x.triangles,0),21744);
  assert.equal(m.nodes.reduce((n,x)=>n+x.bytes,0),56088);
  assert.deepEqual(m.nodes.map(n=>n.shadow),[[true,true],[true,true]]);
 }
});
test('north approach preserves old offset virtual light and samples shaft ground not lens; all four profile anchors stay passive',()=>{
 const hits=[],ground=(...a)=>(hits.push(a),a[1]*.3+a[0]*.1);
 const x=2229.5,z=917;
 assert.deepEqual(pathLampSite(x,z,ground,'northAccess'),{x,z:z-.27,y:ground(x,z)+4.35,kind:'path'});
 assert.deepEqual(hits,[[x,z],[x,z]]);
 assert.notEqual(pathLampSite(x,z,ground,'northAccess').y,ground(x,z-.27)+4.35);
 for(const [style,h] of [['feicui',3.46],['nanyan',3.807],['luogang',3.81]])assert.deepEqual(pathLampSite(x,z,flat,style),{x,z,y:flat()+h,kind:'path'});
});

function runLighting(sites){
 const scene=new T.Scene(),glow=new T.Texture(),cam=new T.PerspectiveCamera(62,1,.07,300);
 const lighting=streetLighting(T,scene,[],{},()=>6.3,grade,()=>0,()=>false,glow,sites,[]);
 const {mzLightPose:pose,mzLightData:info,mzLightCount:count,mzLightNight:night}=lightUniforms;
 pose.value.fill(0);info.value.fill(0);night.value=0;count.value=0;
 const frames=[];
 for(const [i,[x,z,dark,wet,overview,smooth]] of [
  [0,[-3072.5,1024.9,0,0,false,false]],
  [1,[-3072.5,1047.1,1,.4,false,false]],
  [2,[3380.2,1857.7,1,.2,false,false]],
  [3,[3380.2,1857.7,1,.2,false,true]],
  [4,[2604.5,925.2,1,.4,false,false]],
  [5,[7031.3,-704.2,1,.3,false,true]],
  [6,[7031.3,-704.2,1,0,true,false]],
  [7,[3380.2,1857.7,1,1,false,false]]
 ]){
  const y=grade(x,z)+1.7;cam.position.set(x,y,z);cam.lookAt(x+8,y,z+5);
  const player=i===2?{x,y,z,heading:.17,halfLength:2.4,player:true}:null;
  const used=lighting.update(.9,cam,x,y,z,dark,wet,overview,smooth,player,[],[],[]);
  const group=scene.children[0],meshes=group.children;
  assert(meshes.slice(0,4).every(m=>m.count===0),'existing park lamps must not gain dynamic hardware');
  assert(used<=(smooth?11:16));
  const frame={used,night:night.value,emitters:[...lighting.emitters],visible:group.visible,
   poses:Array.from(pose.value),data:Array.from(info.value),counts:meshes.map(m=>m.count),
   halo:sha(meshes[4].instanceMatrix.array.subarray(0,meshes[4].count*16))};
  frames.push(frame);
 }
 assert(frames.some(f=>f.used>0&&f.counts[4]>0));assert.equal(frames[6].used,0);
 return frames;
}
test('actual unchanged dynamic streetLighting allocator consumes the identical 190 light anchors, day/night/overview and existing smooth/full budget',()=>{
 const a=hosts.flatMap(([file,build])=>build(old(file),grade).sites),b=hosts.flatMap(([file,build])=>build(read(file),grade).sites);
 assert.equal(a.length,190);assert.deepEqual(b,a);
 const before=runLighting(a),after=runLighting(b);assert.deepEqual(after,before);
 console.log('Controlled original 190-light subset: used light samples / halo instances',after.map(f=>[f.used,f.counts[4]]));
});
test('no random consumption by lamp placement and unchanged native UUID stream; controlled crowded lighting also saturates old 16/11 limits',()=>{
 function counted(fn){
  const save=Math.random;let seed=3817,count=0;
  Math.random=()=>{count++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  try{return {result:fn(),count};}finally{Math.random=save;}
 }
 const a=counted(()=>hosts.map(([file,build])=>build(old(file),grade))),b=counted(()=>hosts.map(([file,build])=>build(read(file),grade)));
 assert.deepEqual(b,a);assert.equal(b.count,0);
 assert.deepEqual(counted(()=>native(a.result.flatMap(v=>v.calls),grade)),counted(()=>native(b.result.flatMap(v=>v.calls),grade)));
 // Synthetic extra neighbours are only a saturation stress test, not real
 // map lamps or a change to any production registration.
 const extras=[[3380.2,1857.7],[2604.5,925.2]].flatMap(([x,z])=>Array.from({length:30},(_,i)=>{
  const X=x+1.2*i,Z=z-4;return {x:X,z:Z,y:grade(X,Z)+4,kind:'path'};
 }));
 const A=runLighting(a.result.flatMap(v=>v.sites).concat(extras)),B=runLighting(b.result.flatMap(v=>v.sites).concat(extras));
 assert.deepEqual(B,A);assert.equal(B[2].used,16);assert.equal(B[3].used,11);assert.equal(B[4].used,16);
 console.log('Controlled saturation (synthetic neighbours): full/smooth/full',B[2].used,B[3].used,B[4].used);
});
test('only the lamp definitions, old host calls and source anchors move; old lighting/rendering, collision and route source otherwise unchanged',()=>{
 if(!rev)return;
 for(const f of [kitFile,...hosts.map(([f])=>f)])assert.equal(legacySource(f),old(f));
 for(const f of ['src/rendering/street-lighting.js','src/environment/bridge-weather.js','src/core/integration.js','src/landmarks/luogang/luogang-park.js'])assert.equal(read(f),old(f));
});
