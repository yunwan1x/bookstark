import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const clip=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i);return s.slice(i,j);};
const extra=';let grid=(v,y,hh,w)=>{let X=u+.268*Math.cos(.86)+v*Math.sin(.86),Z=d-.268*Math.sin(.86)+v*Math.cos(.86);t(X,y+a-n(X,Z),Z,.040,hh,w,o,.86)};for(let v of[-.33,.33])grid(v,29.55,11.10,.045);for(let j=1;j<=7;j++)grid(0,24.00+j*1.38,.048,1.84)';
const section=clip(source,'_H={pool:','var OH='),old=section.replace(extra,'');
assert.equal(section.split(extra).length,2);
const q=clip(source,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','function kbt()');
const data=JSON.parse(readFileSync(new URL('../base/assets/district.json',import.meta.url),'utf8'));
const rows=data.features.filter(r=>r[0]==='building'&&r[1]==='324750777');assert.equal(rows.length,1);
const flat=a=>a.map(v=>v?.isBufferGeometry?'stock box':v);
function run(code,K,seed){
 const saved=Math.random;let random=seed,draws=0;Math.random=()=>{draws++;random=(Math.imul(random,1664525)+1013904223)>>>0;return random/2**32};
 try{
  const O7=new T.BoxGeometry(),oufengCArch=new T.BoxGeometry(),M7=new Map(),j7=new T.Object3D(),calls=[],polygons=[];
  const owners=new Function('K','O7','oufengCArch','M7','j7','P','var '+code+';'+q+';return {uKe,dKe,q,yH};')(K,O7,oufengCArch,M7,j7,T.Color);
  owners.dKe(rows[0][5],'test-existing-library',(...a)=>polygons.push(a),(...a)=>{calls.push(flat(a));owners.q(...a)},O7,K);
  const batches=[...M7.values()].map(g=>({detail:g.detail,center:[g.gx,g.gz],geometry:g.g.uuid,rows:g.items.map(([m,c])=>({matrix:Float32Array.from(m.toArray()),color:Float32Array.from(c.toArray())}))}));
  O7.dispose();oufengCArch.dispose();return {calls,polygons,batches,draws,next:Math.random(),ground:K(...owners.yH)};
 }finally{Math.random=saved}
}
test('only existing upper pane receives prescribed nine original q bars; old lower tower, shell and other owner untouched',()=>{
 assert(section.includes('t(u,29.6+f,d,.5,11.5,1.98,7505546,.86)'));
 assert(old.includes('e(DH,.115,.115,12432805,`fozhang-campus-paving`,[],0,!0)}'));
 assert.equal(source.split(extra).length,2);
 assert.equal(old.slice(old.indexOf('function dKe(')),section.slice(section.indexOf('function dKe(')));
});
for(const [name,K]of [['flat',()=>0],['graded',(x,z)=>Math.sin(x*.3)*.025+Math.cos(z*.2)*.017+.001*x]])for(const seed of [41226,18763]){
 test('full original library dKe actual q group matrices and nine contained bars: '+name+' '+seed,()=>{
  const a=run(old,K,seed),b=run(section,K,seed);
  assert.equal(a.calls.length,173);assert.equal(b.calls.length,182);
  assert.deepEqual(b.calls.slice(0,45),a.calls.slice(0,45));assert.deepEqual(b.calls.slice(54),a.calls.slice(45));
  assert.deepEqual(a.polygons,b.polygons);assert.equal(a.draws,b.draws);assert.equal(a.next,b.next);
  assert.deepEqual(a.batches.map(g=>g.rows.length),[137,35,1]);assert.deepEqual(b.batches.map(g=>g.rows.length),[139,42,1]);
  const bay=a.calls.find(x=>x[3]===.5&&x[4]===11.5&&x[5]===1.98&&x[6]===7505546);assert.ok(bay);
  const c=Math.cos(.86),s=Math.sin(.86);
  for(let j=0;j<a.batches.length;j++){
   const x=a.batches[j],y=b.batches[j],start=[10,35,0][j],n=[2,7,0][j],added=y.rows.slice(start,start+n);
   assert.deepEqual({...x,rows:[]},{...y,rows:[]});
   assert.deepEqual(y.rows.slice(0,start).concat(y.rows.slice(start+n)),x.rows,'old instances bit-exact in original order');
   for(const row of added){
    const m=new T.Matrix4().fromArray(row.matrix);
    for(const X of[-.5,.5])for(const Y of[-.5,.5])for(const Z of[-.5,.5]){
     const p=new T.Vector3(X,Y,Z).applyMatrix4(m),dx=p.x-bay[0],dz=p.z-bay[2];
     const lx=dx*c-dz*s,lz=dx*s+dz*c,ly=p.y-a.ground-29.6;
     assert(lx>.247&&lx<.289&&Math.abs(lz)<.99&&Math.abs(ly)<5.75);
    }
    const color=Float32Array.from(new T.Color(5401968).toArray());assert.deepEqual(row.color,color);
   }
  }
 });
}
