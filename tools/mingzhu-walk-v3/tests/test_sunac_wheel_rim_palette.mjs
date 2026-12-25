import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {installDistricts} from '../src/world/district-mods.js';
import {hubFinish,steel,cloud} from '../src/landmarks/hub-kit.js';
import {interiorFinish,interiorContact} from '../src/buildings/interior-finishes.js';

const url=new URL('../src/world/regional-park.js',import.meta.url),source=readFileSync(url,'utf8');
const pairs=[
 ['function wheel(ctx,parent,X,Z,R,at){','function wheel(ctx,parent,X,Z,R,at,rimTint=cloud){'],
 ['k.rod(x,h,side,Math.sin(v)*R,-Math.cos(v)*R,side,.39,cloud);','k.rod(x,h,side,Math.sin(v)*R,-Math.cos(v)*R,side,.39,rimTint);'],
 ['motors.wheel=wheel(ctx,base,-.386*r,-.132*r,.224*r,at);','motors.wheel=wheel(ctx,base,-.386*r,-.132*r,.224*r,at,s.key===\'sunacLand\'?gold:cloud);']
];
let old=source;for(const [a,b] of pairs){assert.equal(old.split(b).length,2);old=old.replace(b,a);}
const sourceURL=s=>'data:text/javascript;base64,'+Buffer.from(s.replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,url).href))).toString('base64');
const A=await import(sourceURL(old)),B=await import(sourceURL(source));
const native=createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.document={createElement(name){assert.equal(name,'canvas');return native.createCanvas(1,1);}};
globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
globalThis.Path2D=native.Path2D;globalThis.matchMedia=()=>({matches:false});
hubFinish(T,'window');hubFinish(T,'glass');interiorContact(T);interiorFinish(T,'rollingEnamel');
installDistricts({tile:160,palette:[],tiles:[],context:{step:10,origin:[-1000,-1000],holds:[],n:200}});
const gold='#efb943',color=c=>Array.from(new Float32Array(new T.Color(c).toArray())),hash=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const stock={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),panel:new T.PlaneGeometry(1,1),shape:new T.MeshStandardMaterial(),plant:new T.MeshStandardMaterial({side:T.DoubleSide}),grass:new T.MeshStandardMaterial({side:T.DoubleSide})};
const equalColor=(a,b)=>a.every((v,i)=>Object.is(v,b[i]));
function run(mod,key,seed){
 let r=seed,draws=0;const save=Math.random;Math.random=()=>{draws++;r=(Math.imul(r,1664525)+1013904223)>>>0;return r/2**32};
 try{
  // Source-only regression uses ordinary fictional coordinates. Native packed
  // integration is verified separately against all three real catalogue owners.
  const ground=(x,z)=>x*.001-z*.002,treeOps=[],treeCover={nearPlant(...v){treeOps.push(['near',...v]);return false},add(...v){treeOps.push(['add',...v])},shrub(...v){treeOps.push(['shrub',...v])}},ctx={T,materials:{...stock,treeCover},makePerson(){throw Error('no actor in wheel-unit control')}};
  const row={id:1,kind:'theme',r:108.9,trees:[],name:'Virtual theme park',center:[0,0],key};
  const root=new T.Group(),site=mod.parkSites(ctx,[row],ground)[0],m=site.build(ctx,root,site,ground);
  const base=root.children[0],wheel=base.children.find(x=>x.name==='摩天轮'),rim=wheel.children.find(x=>x.name==='轮辋'),mesh=rim.children.find(x=>x.isInstancedMesh);
  assert.equal(mesh.count,100);assert.equal(rim.children.filter(x=>x.name==='吊舱').length,20);
  const rows=Array.from({length:100},(_,i)=>Array.from(mesh.instanceColor.array.subarray(i*3,i*3+3)));
  function snapshot(){
   root.updateMatrixWorld(true);const out=[];root.traverse(o=>{
    const item={name:o.name,uuid:o.uuid,world:o.matrixWorld.toArray(),visible:o.visible,shadow:[o.castShadow,o.receiveShadow]};
    if(o.geometry)item.geometry=[o.geometry.uuid,Object.entries(o.geometry.attributes).map(([k,v])=>[k,hash(v.array)]),o.geometry.index&&hash(o.geometry.index.array)];
    if(o.material)item.material=[o.material.uuid,o.material.type,o.material.color?.toArray(),o.material.map&&[o.material.map.uuid,o.material.map.source.uuid]];
    if(o.isInstancedMesh){item.matrix=hash(o.instanceMatrix.array);item.color=o===mesh?'target-rim-colors-separately-compared':hash(o.instanceColor.array);item.count=o.count;}
    out.push(item);
   });return out;
  }
  const phases=[];for(const f of [0,.16,.41,.77]){m.motors.wheel.tick(58*f);phases.push(snapshot());}
  const trip=m.trip('wheel'),tripStates=[];for(const f of [0,.33,1]){const state=trip.at(58*f);tripStates.push([state,snapshot()]);}
  const paused=snapshot();m.motors.wheel.tick(4);assert.deepEqual(snapshot(),paused);trip.end();m.motors.wheel.tick(4);const resumed=snapshot();assert.notDeepEqual(resumed,paused);
  m.dispose();return {rows,phases,tripStates,paused,resumed,treeOps,draws,next:Math.random(),site:[site.name,site.key,site.entries,site.range]};
 }finally{Math.random=save;}
}
test('only the one old wheel factory rim tint is selected by the exact named park key; stock geometry and motor unchanged',()=>{
 assert.equal(old.replace(pairs[0][0],pairs[0][1]).replace(pairs[1][0],pairs[1][1]).replace(pairs[2][0],pairs[2][1]),source);
});
for(const key of ['sunacLand','parkHub1095291618','parkHub41547499','sunacLand-lookalike'])test('real source-wheel exact rows, animation and other owner: '+key,()=>{
 const a=run(A,key,41226),b=run(B,key,41226);assert.equal(a.rows.length,100);
 const roles=[color(cloud),color(steel),color(cloud),color(steel),color('#c74a41')];for(let i=0;i<100;i++){
  assert(equalColor(a.rows[i],roles[i%5]));
  assert(equalColor(b.rows[i],key==='sunacLand'&&(i%5===0||i%5===2)?color(gold):a.rows[i]));
 }
 assert.deepEqual({...a,rows:[]},{...b,rows:[]});
});
