// The urban planner retains its own three-post placement, while old location
// kits opt into the same two-cylinder reflector profile. Compare exact call
// order and actual Three buffers, not a guessed count of citywide instances.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {binBodyAndLid,landmarkKit,printBoard,printMarquee,reflectiveBollard} from '../src/landmarks/landmark-kit.js';
import {fixture} from '../src/roads/street-detail-art.js';
import {climate,quarter,heldPlot,roll,precinct,installDistricts} from '../src/world/district-mods.js';
import {sizes} from '../src/roads/street-detail-plan.js';

const wd=fileURLToPath(new URL('../',import.meta.url)),read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const rev=process.env.MZ_BOLLARD_BASE;
const old=file=>rev&&execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+file],{cwd:wd,encoding:'utf8'});
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const profile=(s,name)=>s.match(new RegExp('const '+name+'=.*;'))?.[0]??'';
const sha=a=>createHash('sha256').update(a).digest('hex');
const flat=()=>4.12,grade=(x,z)=>Math.sin(x*.07)*.61-.012*z;
const unit=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,12),shape=new T.MeshStandardMaterial(),panel=new T.PlaneGeometry();
const material={unit,round,shape,panel};
const canvas=new Proxy({},{get:()=>()=>{},set:()=>true});
globalThis.document={createElement:()=>({getContext:()=>canvas})};
const floorMaterials=new Map();
const finish=(_T,name)=>{if(!floorMaterials.has(name))floorMaterials.set(name,new T.MeshStandardMaterial());return floorMaterials.get(name);};

function native(rows,floor){
 const root=new T.Group(),k=landmarkKit(T,material,root,floor);
 for(const [method,...args] of rows)if(method==='cyl'||method==='box')k[method](...args);
 k.finish();
 return root.children.map(mesh=>({count:mesh.count,geometry:mesh.geometry.type,shadow:[mesh.castShadow,mesh.receiveShadow],
   matrix:sha(Buffer.from(mesh.instanceMatrix.array.buffer)),color:sha(Buffer.from(mesh.instanceColor.array.buffer)),
   index:sha(Buffer.from(mesh.geometry.index.array.buffer)),position:sha(Buffer.from(mesh.geometry.attributes.position.array.buffer)),
   bounds:[...mesh.boundingSphere.center.toArray(),mesh.boundingSphere.radius]}));
}
const runFixture=(draw,p,floor,near)=>{
 const calls=[],samples=[],proxy=new Proxy({},{get:(_,method)=>(...v)=>calls.push([method,...v])});
 draw(proxy,p,(...v)=>(samples.push(v),floor(...v)),'lamp',near,(...v)=>calls.push(['sign',...v.slice(1)]));
 return {calls,samples};
};
const street='src/roads/street-detail-art.js',cityOld=old(street);
const oldFixture=cityOld&&new Function('climate','quarter','heldPlot','roll','precinct','binBodyAndLid','reflectiveBollard',
 cityOld.replace(/^import[^\n]*\n/gm,'').replace(/^export /gm,'')+';return fixture;')(climate,quarter,heldPlot,roll,precinct,binBodyAndLid,reflectiveBollard);
const zones=['home','dense','hospital','industry','works','lake','park','mixed','old','village','school','business'];
test('actual city planner bollard variant preserves all call order, near/far and original quarter style/ground samples',()=>{
 let n=0;
 for(const protectedSite of [false,true]){
  const holds=[];if(protectedSite)for(const row of [66,67])holds[row]=[71,75];
  installDistricts({tile:160,tiles:[],palette:[],context:{origin:[-500,-500],step:10,n:160,holds}});
  assert.equal(heldPlot(224.5,163.9,228.5,167.9),protectedSite);
  assert.notEqual(precinct(226.5,165.9).ink,'#485863');
 for(const zone of zones)for(const yaw of [-1.11,0,1.47])for(const seed of [0,7,487])for(const floor of [flat,grade])for(const near of [false,true]){
  const p={x:226.5,z:165.9,yaw,zone,seed,kind:'bollards',width:sizes.bollards[0],length:sizes.bollards[1]},q=runFixture(fixture,p,floor,near);
  assert.deepEqual(q.samples,[[p.x,p.z]]);
  const rows=q.calls.filter(c=>c[0]==='cyl');assert.equal(rows.length,6);
  const style=!heldPlot(p.x-2,p.z-2,p.x+2,p.z+2)?precinct(p.x,p.z):null;
  const expected=[];
  for(const u of [-1.13,0,1.13])for(const [y,w,h,col] of [[.59,.14,.93,style?.ink??'#485863'],[.91,.15,.15,'#ecd778']]){
    // Match the original street coordinate convention, which samples the
    // grade at the fixture centre once and applies that height to all posts.
    expected.push(['cyl',p.x+Math.cos(yaw)*u+Math.sin(yaw)*0,floor(p.x,p.z)+y,p.z-Math.sin(yaw)*u+Math.cos(yaw)*0,w,h,w,col,yaw]);
  }
  assert.deepEqual(rows,expected);
  if(oldFixture){const before=runFixture(oldFixture,p,floor,near);assert.deepEqual(q,before);
    if(seed===487&&zone==='park')assert.deepEqual(native(q.calls,()=>0),native(before.calls,()=>0));
  }
  // All six target cylinders still use one stock geometry and material batch.
  assert.equal(native(rows,()=>0)[0].count,6);
  n++;
 }
 }
 assert.equal(n,864);
});

const park='src/landmarks/parks/nanyan-access.js',zoo='src/landmarks/parks/zoo-parking.js',arena='src/landmarks/venues/olympic-hall.js';
function parkRows(src){
 const fragment=profile(src,'parkGateBollard')+'\n'+cut(src,'for(const z of [926.1,931.9]){','const lightSites=[];');
 const rows=[],k={cyl:(...v)=>rows.push(['cyl',...v])};
 new Function('kit','reflectiveBollard',fragment)(k,reflectiveBollard);return rows;
}
function zooRows(src){
 const lots=new Function(cut(src,'const lots=[','const paints=')+';return lots;')();
 const fragment=profile(src,'parkingBollard')+'\n'+cut(src,'for(let i=0;i<3;i++){\n      const x=bx-2.37','k.finish();');
 return lots.map(({board:[bx,bz,yaw]})=>{
  const rows=[],k={cyl:(...v)=>rows.push(['cyl',...v])},solid=(...v)=>rows.push(['solid',...v]);
  new Function('k','bx','bz','yaw','solid','reflectiveBollard',fragment)(k,bx,bz,yaw,solid,reflectiveBollard);
  return rows;
 });
}
test('two Nanyan north entrance posts preserve original physical geometry, with original non-solid decoration and untouched path/lights',()=>{
 const src=read(park),rows=parkRows(src),expected=[];
 for(const z of [926.1,931.9])expected.push(['cyl',2607.3,.51,z,.14,.94,.14,'#a8b2a2'],['cyl',2607.3,.85,z,.15,.062,.15,'#ded1a4']);
 assert.deepEqual(rows,expected);
 if(rev){
  const base=old(park),before=parkRows(base);assert.deepEqual(before,rows);
  for(const terrain of [flat,grade])assert.deepEqual(native(rows,terrain),native(before,terrain));
  assert.equal(src.replace(',reflectiveBollard','').replace('\n'+profile(src,'parkGateBollard'),'').replace("reflectiveBollard(kit.cyl,2607.3,z,'#a8b2a2','#ded1a4',parkGateBollard);","kit.cyl(2607.3,.51,z,.14,.94,.14,'#a8b2a2');kit.cyl(2607.3,.85,z,.15,.062,.15,'#ded1a4');"),base);
 }
 assert.equal(native(rows,grade)[0].count,4);
});
test('both zoo parking lots retain exactly six posts, same body/band order and the original six small solid footprints',()=>{
 const src=read(zoo),rows=zooRows(src);
 assert.deepEqual(rows.map(r=>r.length),[9,9]);
 for(const lot of rows){
  for(let i=0;i<lot.length;i+=3){
   const [a,b,c]=lot.slice(i,i+3),x=a[1],z=a[3];
   assert.deepEqual(a,['cyl',x,.47,z,.112,.87,.112,'#7f8a80']);
   assert.deepEqual(b,['cyl',x,.837,z,.117,.068,.117,'#c9ab65']);
   assert.deepEqual(c,['solid',x,z,.066,.066,.91]);
  }
  const b=native(lot,grade);assert.equal(b[0].count,6);
 }
 if(rev){
  const base=old(zoo),before=zooRows(base);assert.deepEqual(rows,before);
  for(const terrain of [flat,grade])for(let k=0;k<2;k++)assert.deepEqual(native(rows[k],terrain),native(before[k],terrain));
  assert.equal(src.replace(',reflectiveBollard','').replace('\n'+profile(src,'parkingBollard'),'').replace("reflectiveBollard(k.cyl,x,z,'#7f8a80','#c9ab65',parkingBollard);","k.cyl(x,.47,z,.112,.87,.112,'#7f8a80');k.cyl(x,.837,z,.117,.068,.117,'#c9ab65');"),base);
 }
});

function portal(src,floor){
 const root=new T.Group(),hits=[],calls=[],k=landmarkKit(T,material,root,floor,(...v)=>hits.push(v)),triggered=[];
 for(const method of ['cyl','box','finishBox','face','solid']){
  const op=k[method];k[method]=(...v)=>{calls.push([method,...v.map(a=>typeof a==='function'?'paint':a?.isMaterial?a.uuid:a)]);return op(...v);};
 }
 const create=new Function('reflectiveBollard','printBoard','printMarquee','interiorFinish','interiorLight',
 profile(src,'arenaBollard')+'\n'+cut(src,'export function arenaPortal(','function courtTexture(').replace('export ','')+';return arenaPortal;')
 (reflectiveBollard,printBoard,printMarquee,finish,T=>finish(T,'light'));
 const actor=create(k,{T,root,materials:material,enterArena:()=>triggered.push('F')});k.finish();
 const sliders=root.children.filter(g=>g.isGroup),history=[];
 for(const [x,z,dt] of [[0,0,.08],[0,0,.12],[0,0,1],[5,0,.16],[5,0,2],[0,0,.07]]){
  history.push([actor.near(x,z),actor.label(),actor.update(0,dt,false,false,x,z),sliders.map(g=>g.position.toArray())]);
 }
 actor.use();
 const batches=root.children.filter(m=>m.isInstancedMesh).map(mesh=>({
  geom:mesh.geometry.type,count:mesh.count,mat:mesh.material.id,matrix:sha(Buffer.from(mesh.instanceMatrix.array.buffer)),color:sha(Buffer.from(mesh.instanceColor.array.buffer))}));
 return {calls,hits,batches,history,triggered};
}
test('arena portal old two reflectors, original door motion, F, solids and all batch buffers unchanged',()=>{
 const src=read(arena),base=old(arena);
 for(const floor of [flat,grade]){
  const result=portal(src,floor),target=result.calls.filter(r=>r[0]==='cyl');
  const expected=[];
  for(const x of [-1.74,1.74])expected.push(['cyl',x,.67,.85,.13,1.08,.13,'#7d8d85'],['cyl',x,1.05,.85,.14,.07,.14,'#d4ca94']);
  assert.deepEqual(target,expected);
  assert.deepEqual(result.hits,[[-2.03,0,.105,.16,2.72],[2.03,0,.105,.16,2.72]]);
  assert.deepEqual(result.triggered,['F']);assert.deepEqual(result.history.map(r=>r[0]),[true,true,true,false,false,true]);
  assert.equal(result.history[2][3][0][0],-1.92);assert.equal(result.history[4][3][0][0],-.71);
  if(base)assert.deepEqual(result,portal(base,floor));
 }
 if(base)assert.equal(src.replace(',reflectiveBollard','').replace(profile(src,'arenaBollard')+'\n\n','').replace("for(const x of [-1.74,1.74])reflectiveBollard(k.cyl,x,.85,'#7d8d85','#d4ca94',arenaBollard);","for(const x of [-1.74,1.74]){k.cyl(x,.67,.85,.13,1.08,.13,'#7d8d85');k.cyl(x,1.05,.85,.14,.07,.14,'#d4ca94');}"),base);
});

test('city physical barriers still individually follow original three solids and leave actual gaps',()=>{
 const file='src/roads/street-details.js',src=read(file),base=old(file);if(base)assert.equal(src,base);
 const code=cut(src,"    if(p.kind==='bollards'){","    if(p.kind==='kiosk'){");
 const add=new Function('p','barriers',code);
 for(const yaw of [-.62,0,1.42]){
  const rows=[],p={x:41,z:-86,yaw,kind:'bollards'};
  add(p,{add:s=>rows.push(s)});
  assert.deepEqual(rows,[-1.13,0,1.13].map(a=>({x:p.x+Math.cos(yaw)*a,z:p.z-Math.sin(yaw)*a,heading:yaw,width:.14,length:.14})));
 }
});
