import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const start=source.indexOf('var Lf=[-1015,-496.1],'),end=source.indexOf('var Yf=',start);
assert(start>=0&&end>start);
const candidate=source.slice(start,end),before='p(0,.19,.16,10261378)',after='p(0,.47,.16,10261378)';
assert.equal(candidate.split(after).length,2);
const original=candidate.replace(after,before);
const selected=new Set();
for(let segment=0;segment<20;segment++)for(const offset of [24,60])for(let row=0;row<18;row++)selected.add(segment*96+offset+row);
assert.equal(selected.size,720);
function sample(text,ground,seed){
 const saved=Math.random;let random=seed,draws=0;
 Math.random=()=>{draws++;random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296;};
 try{
  const root=new T.Group(),material=new T.MeshStandardMaterial({vertexColors:true}),map=[],floor=[],deck=[],rails=[],ownerPositions=new Map(),finish=[];
  const api=new Function('P','_r','F','I','It','R','B','z',text+';return {Lle,Hf,zf};')(
   T.Color,T.BufferGeometry,T.Float32BufferAttribute,T.Mesh,T.MathUtils,(...a)=>map.push(a),
   (...a)=>{finish.push(a);return material;},(m,tag)=>{assert.equal(m,material);finish.push(tag);return m;});
  api.Lle(root,(...a)=>floor.push(a),ground,(...a)=>{
   const checks=[];for(let i=0;i<=8;i++)for(const side of [-2.5,-1,0,1,2.5]){
    const point=api.Hf(api.zf*i/8,side);checks.push(a[5](...point));
   }
   deck.push([...a.slice(0,5),checks]);
  },{add:(...a)=>rails.push(a)},ownerPositions);
  assert.equal(root.children.length,1);
  const mesh=root.children[0],g=mesh.geometry;g.computeBoundingBox();
  const state={map,floor,deck,rails,finish,anchor:ownerPositions.get(mesh),name:mesh.name,mesh:mesh.uuid,geometry:g.uuid,material:material.uuid,
   matrix:mesh.matrix.toArray(),cast:mesh.castShadow,receive:mesh.receiveShadow,bounds:[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()],draws,next:Math.random()};
  const attrs=Object.fromEntries(Object.entries(g.attributes).map(([key,a])=>[key,a.array.slice()]));
  g.dispose();material.dispose();return {state,attrs};
 }finally{Math.random=saved;}
}
test('Wuhu bridge changes only the existing lower band crest, not the upper beam or collision registration recipe',()=>{
 assert.equal(source.split(after).length,2);assert.equal(original.split(before).length,2);
 assert(candidate.includes('p(.71,.86,.125,11905688),i.add(f(t,r,a),f(n,l,o),.29,.88)'));
 assert(source.includes('Lle(U,X,K,Pl,G7,W)'));
});
for(const [groundID,ground] of [['flat',()=>0],['graded',(x,z)=>(x+1015)*.035+(z+496.1)*.02+Math.sin((x+z)*.2)*.1]])for(const seed of [41226,18763]){
 test('actual bridge owner geometry recipe '+groundID+' seed '+seed,()=>{
  const a=sample(original,ground,seed),b=sample(candidate,ground,seed);assert.deepEqual(a.state,b.state);
  assert.equal(a.state.deck.length,20);assert.equal(a.state.rails.length,53);assert.equal(a.state.floor.length,3);
  assert.deepEqual(a.attrs.color,b.attrs.color);assert.equal(b.attrs.position.length,3276*3);
  assert.equal(Object.values(b.attrs).reduce((sum,array)=>sum+array.byteLength,0),117936);
  let changed=0;
  for(let v=0;v<3276;v++)for(let k=0;k<3;k++){
   const at=v*3+k,x=a.attrs.position[at],y=b.attrs.position[at];
   if(!selected.has(v)||k!==1)assert.equal(x,y);
   if(x!==y){assert(selected.has(v)&&k===1);assert(Math.abs(y-x-.28)<2e-6);changed++;}
   if(!selected.has(v))assert.equal(a.attrs.normal[at],b.attrs.normal[at]);
  }
  assert.equal(changed,480);
 });
}
