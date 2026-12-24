// The original interactive and street cabinet shapes remain different.
// Compare whole production cabinet emission order, exact doors and handles,
// original interactive states and physical slots, not a city-wide count.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {binBodyAndLid,reflectiveBollard,landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';
import {parcelDoorGrid,parcelLockers} from '../src/gameplay/parcel-lockers.js';
import {fixture} from '../src/roads/street-detail-art.js';
import {climate,quarter,heldPlot,roll,precinct,installDistricts} from '../src/world/district-mods.js';
import {sizes} from '../src/roads/street-detail-plan.js';
const wd=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const rev=process.env.MZ_PARCEL_BASE;
const old=f=>rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:wd,encoding:'utf8'}):read(f);
const street='src/roads/street-detail-art.js',courtyard='src/gameplay/parcel-lockers.js';
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const oldStreetGrid=`  for(let i=-2;i<=2;i++){
   const n=part&&i?(part===2?6:Math.abs(i)===2?3:4):5,step=1.86/n;
   for(let j=0;j<n;j++){
    const screen=i===0&&j===2,h=.162+(j+.5)*step;
    box(i*.375,h,.274,.35,step-.021,.032,screen?steel:j%2?chalk:style?.trim??'#efb653');
    if(near)box(i*.375+.12,h,.298,.032,.065,.016,steel);
   }
  }
`;
const oldCourtyardGrid=`  for(let col=0;col<6;col++)for(let row=0;row<4;row++){
    const x=-1.45+col*.574,y=.59+row*.358;
    if(col===3&&row===2){
      hinge.position.x=x-.269;hinge.position.y=level+y;
      parcel.position.set(x,level+y-.035,.397);
      moving(hinge,.27,0,.128,.54,.333,.043,door);
      moving(hinge,.47,.043,.158,.045,.035,.018,ink);
    }else if(col===2&&row>=1&&row<=2)continue;
    else {box(x,y,.354,.542,.334,.038,(row+col)%4?door:'#b1beb0');box(x+.196,y+.034,.381,.052,.037,.014,ink);}
  }
`;
const cityGrid=(src)=>cut(src,"  parcelDoorGrid(box,'street'","  light(0,1.12,.296");
const homeGrid=(src)=>cut(src,"  parcelDoorGrid(box,'courtyard'","  box(-.30,1.13");
const streetA=rev?old(street):read(street).replace(cityGrid(read(street)),oldStreetGrid);
const courtyardA=rev?old(courtyard):read(courtyard).replace(homeGrid(read(courtyard)),oldCourtyardGrid);
const oldFixture=new Function('climate','quarter','heldPlot','roll','precinct','binBodyAndLid','reflectiveBollard','parcelDoorGrid',
 streetA.replace(/^import[^\n]*\n/gm,'').replace(/^export /gm,'')+';return fixture;')(climate,quarter,heldPlot,roll,precinct,binBodyAndLid,reflectiveBollard,parcelDoorGrid);
const oldParcel=new Function('printBoard','parcelDoorGrid',
 courtyardA.replace(/^import[^\n]*\n/gm,'').replace(/^export /gm,'')+';return parcelLockers;')(printBoard,parcelDoorGrid);
const flat=()=>4.12,grade=(x,z)=>.61*Math.sin(x*.07)-.012*z;
const sha=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const materials={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),shape:new T.MeshStandardMaterial(),panel:new T.PlaneGeometry()};
const lamp=new T.MeshBasicMaterial({color:0x969696});
function snapshot(root){
 root.updateMatrixWorld(true);const nodes=[];
 root.traverse(n=>{
   const data={name:n.name,type:n.type,visible:n.visible,world:n.matrixWorld.toArray()};
   if(n.isMesh)Object.assign(data,{geom:n.geometry.type,position:sha(n.geometry.attributes.position.array),index:sha(n.geometry.index.array),
    material:{type:n.material.type,stock:n.material===materials.shape,lamp:n.material===lamp,color:n.material.color.toArray(),roughness:n.material.roughness,
     texture:n.material.map?.image?.record??null},shadow:[n.castShadow,n.receiveShadow]});
   if(n.isInstancedMesh)Object.assign(data,{count:n.count,matrix:sha(n.instanceMatrix.array),color:sha(n.instanceColor.array),
    bounds:[...n.boundingSphere.center.toArray(),n.boundingSphere.radius],triangles:n.count*n.geometry.index.count/3,
    bytes:n.instanceMatrix.array.byteLength+n.instanceColor.array.byteLength});
   nodes.push(data);
 });return nodes;
}
function fixtureRows(draw,p,ground,near){
 const calls=[],samples=[],k=new Proxy({},{get:(_,name)=>(...a)=>{calls.push([name,...a.map(v=>v===lamp?'lamp':v)]);}});
 draw(k,p,(...a)=>(samples.push(a),ground(...a)),lamp,near,(...a)=>calls.push(['sign',...a.slice(1)]));
 return {calls,samples};
}
function native(rows){
 const root=new T.Group(),k=landmarkKit(T,materials,root,()=>0);
 for(const [f,...a] of rows){
  if(f==='box'||f==='cyl')k[f](...a);
  if(f==='finishBox')k.finishBox(lamp,...a.slice(1));
 }
 k.finish();return snapshot(root);
}
const zones=['home','dense','hospital','industry','works','lake','park','mixed','old','village','school','business'];
function install(protectedSite){
 const holds=[];if(protectedSite)for(const row of [66,67])holds[row]=[71,75];
 installDistricts({tile:160,tiles:[],palette:[],context:{origin:[-500,-500],step:10,n:160,holds}});
 assert.equal(heldPlot(224.5,163.9,228.5,167.9),protectedSite);
}
test('whole urban locker fixtures preserve original three layouts, near/far handles, signs, packaging, light and complete emission order on grades',()=>{
 let n=0,matrices=0;const observed=new Set();
 for(const held of [false,true]){
  install(held);const style=precinct(226.5,165.9),seeds=[0,1,2].map(part=>Array.from({length:128},(_,i)=>i).find(seed=>roll(seed,'furniture/'+style.id,3)===part));
  assert(seeds.every(Number.isInteger));
  for(const zone of zones)for(const yaw of [-1.11,0,1.47])for(const seed of seeds)for(const floor of [flat,grade])for(const near of [false,true]){
   const p={x:226.5,z:165.9,yaw,zone,seed,kind:'locker',width:sizes.locker[0],length:sizes.locker[1]};
   const a=fixtureRows(oldFixture,p,floor,near),b=fixtureRows(fixture,p,floor,near);assert.deepEqual(b,a);
   assert.deepEqual(b.samples,[[p.x,p.z]]);
   const part=held?0:roll(seed,'furniture/'+style.id,3),count=[25,19,29][part];observed.add(part);
   const doors=b.calls.filter(r=>r[0]==='box'&&r[4]===.35&&r[6]===.032),handles=b.calls.filter(r=>r[0]==='box'&&r[4]===.032&&r[5]===.065&&r[6]===.016);
   assert.equal(doors.length,count);assert.equal(handles.length,near?count:0);
   assert.equal(b.calls.filter(r=>r[0]==='finishBox').length,1);
   if(zone==='park'){assert.deepEqual(native(b.calls),native(a.calls));matrices++;}
   n++;
  }
 }
 assert.deepEqual([...observed].sort(),[0,1,2]);assert.equal(n,864);assert.equal(matrices,72);
});
test('shared grid still visits every reserved interactive slot in original order; only 21 static doors, 21 handles and one active hinge callback',()=>{
 const calls=[],reserved=[],k=(...a)=>calls.push(a);
 parcelDoorGrid(k,'courtyard',(c,r)=>(r+c)%4?'#94aa9c':'#b1beb0','#425f59',{reserved(c,r,x,y){
  if(c===3&&r===2||c===2&&r>=1&&r<=2){reserved.push([c,r,x,y]);return true;}
  return false;
 }});
 assert.deepEqual(reserved,[[2,1,-1.45+2*.574,.59+.358],[2,2,-1.45+2*.574,.59+2*.358],[3,2,-1.45+3*.574,.59+2*.358]]);
 assert.equal(calls.length,42);assert.equal(calls.filter(r=>r[2]===.354).length,21);assert.equal(calls.filter(r=>r[2]===.381).length,21);
});

globalThis.document={createElement:()=>{
 const record=[],g=new Proxy({},{get:(_,key)=>(...args)=>record.push([key,...args]),set:(_,key,value)=>(record.push([key,value]),true)});
 return {width:0,height:0,record,getContext:()=>g};
}};
function interactive(create,ground){
 const root=new T.Group(),samples=[],solids=[],calls=[],toast=[],travel=[];
 const floor=(...p)=>(samples.push(p),ground(...p));
 const kit=landmarkKit(T,materials,root,floor,(...a)=>solids.push(a));
 for(const key of ['box','face']){const call=kit[key];kit[key]=(...a)=>{calls.push([key,...a.map(v=>typeof v==='function'?'painter':v)]);return call(...a);};}
 const actor=create(kit,{T,root,materials,floor});kit.finish();
 const hinge=root.getObjectByName('开启的快递格门'),parcel=root.getObjectByName('牛皮纸包裹');
 const update=(dt,x,z)=>actor.update(4,dt,0,'sunny',x,z);
 const check=()=>travel.push([actor.state,actor.label(),parcel.visible,hinge.rotation.y,snapshot(root)]);
 const use=()=>actor.use((...a)=>toast.push(a));
 assert.deepEqual(solids,[[0,0,1.80,.34,2.3]]);
 assert.equal(calls.filter(r=>r[0]==='box'&&r[4]===.542&&r[5]===.334&&r[6]===.038).length,21);
 assert.equal(calls.filter(r=>r[0]==='box'&&r[4]===.052&&r[5]===.037&&r[6]===.014).length,21);
 assert.equal(hinge.children.length,2);assert.equal(parcel.children.length,1);
 assert.deepEqual([actor.near(0,1),actor.near(1.8,1),actor.near(0,.48),actor.near(0,2.45)],[true,false,false,false]);
 check();use();update(.2,0,1);check();update(1,0,1);check();
 use();check();use();update(.2,0,1);check();update(1,0,1);check();
 update(.1,4,0);check();use();update(.15,0,1);check();
 update(.1,4,0);check();update(1,4,0);check();
 return {calls,samples,solids,toast,travel};
}
test('entire original interactive courtyard locker retains geometry, F open/take/close and leaving/reset behavior, both ground profiles',()=>{
 for(const ground of [flat,grade]){
  const a=interactive(oldParcel,ground),b=interactive(parcelLockers,ground);assert.deepEqual(b,a);
  assert.deepEqual(b.travel.map(r=>r[0]),['ready','open','open','collected','closed','closed','ready','open','closed','ready']);
  assert.deepEqual(b.travel.map(r=>r[2]),[true,true,true,false,false,false,true,true,true,true]);
  assert.equal(b.travel[2][3],-1.56);assert.equal(b.travel[5][3],-0);assert.equal(b.travel[9][3],-0);
  assert.deepEqual(b.toast.map(t=>t[0]),['取件柜已打开','已取出包裹','柜门已关闭','取件柜已打开']);
 }
});
test('old native object UUID/random stream consumption remains identical, with no random draw in pure street recipe',()=>{
 function counted(fn){
  const random=Math.random;let calls=0,seed=15261;
  Math.random=()=>{calls++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  try{return {result:fn(),calls};}finally{Math.random=random;}
 }
 install(false);
 const p={x:226.5,z:165.9,yaw:1.47,zone:'home',seed:487,kind:'locker',width:sizes.locker[0],length:sizes.locker[1]};
 const a=counted(()=>fixtureRows(oldFixture,p,grade,true)),b=counted(()=>fixtureRows(fixture,p,grade,true));
 assert.deepEqual(b,a);assert.equal(b.calls,0);
 assert.deepEqual(counted(()=>native(a.result.calls)),counted(()=>native(b.result.calls)));
 const A=counted(()=>interactive(oldParcel,grade)),B=counted(()=>interactive(parcelLockers,grade));
 assert.deepEqual(B,A);assert(B.calls>0);
});
test('unchanged city planner, collision, old grid bodies, signs, textures, parcel state functions and caller source outside the two narrow insertions',()=>{
 if(!rev)return;
 const s=read(street),p=read(courtyard);
 assert.equal(s.replace("import {parcelDoorGrid} from '../gameplay/parcel-lockers.js';\n",'').replace(cityGrid(s),cut(old(street),'  for(let i=-2;i<=2;i++){\n   const n=part&&i?','  light(0,1.12,.296')),old(street));
 assert.equal(p.replace(cut(p,'// Fixed parcel locker compartments','export function parcelLockers'),'').replace(homeGrid(p),cut(old(courtyard),'  for(let col=0;col<6;col++)','  box(-.30,1.13')),old(courtyard));
 for(const f of ['src/roads/street-detail-plan.js','src/roads/street-details.js','src/landmarks/landmarks.js','src/characters/behavior-mods.js'])assert.equal(read(f),old(f));
});
