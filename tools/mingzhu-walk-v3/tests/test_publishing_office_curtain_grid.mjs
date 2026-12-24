import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const start=source.indexOf('var Nut={roofs:'),end=source.indexOf('var qut=e=>',start);
assert.ok(start>=0&&end>start);
const entry=source.slice(start,end);
const before='for(let e=0;e<=6;e++)r(a3-h/2+e*h/6,30.42/2,36.219,e===0||e===6?.2:.064,19.23,.064,l3);for(let e=0;e<=12;e++)r(a3,m+e*19.18/12,36.231,10.540000000000001,.063,.071,l3);';
const changed=/\/\/ Campus photo works 51 and 31[\s\S]*?for\(let e=0;e<=12;e\+\+\)r\(a3,m\+e\*19\.18\/12,36\.231,10\.540000000000001,\.20,\.10,l3\);\n  /;
assert.ok(changed.test(entry));
const old=entry.replace(changed,before);
const normalize=v=>JSON.parse(JSON.stringify(v));
const almost=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<=eps,`${a} vs ${b}`);
function canvas(){
 const o={width:0,height:0,words:[]};
 const ctx={createLinearGradient:()=>({addColorStop(){}}),fillRect(){},beginPath(){},moveTo(){},lineTo(){},fill(){},fillText(text,x,y){o.words.push([text,x,y,this.font,this.fillStyle]);}};
 o.getContext=()=>ctx;return o;
}
// Use real Three geometries and a plain concatenation of the original tubes
// for observation; stock shared box registration, not a new renderer.
function merge(geometries){
 const g=new T.BufferGeometry();
 for(const k of Object.keys(geometries[0].attributes)){
  const size=geometries[0].attributes[k].itemSize,flat=geometries.flatMap(o=>Array.from(o.attributes[k].array));
  g.setAttribute(k,new T.Float32BufferAttribute(flat,size));
 }
 let off=0,indices=[];
 for(const o of geometries){indices.push(...Array.from(o.index.array,v=>v+off));off+=o.attributes.position.count;}
 g.setIndex(indices);return g;
}
const ground=(x,z)=>.019*(x-1505.8)+.028*(z-36.18);
function build(src){
 const calls={slots:[],pavement:[],marks:[],shape:[],walls:[],barriers:[],levels:[],trees:[],poses:null};
 const root=new T.Group();
 const owner=vm.runInNewContext(src+';({Kut,Iut,Lut,a3})',{yn:T.Group,Pi:T.CatmullRomCurve3,N:T.Vector3,ya:T.TubeGeometry,Ss:merge,
   vn:T.Object3D,ri:T.InstancedMesh,yi:T.CanvasTexture,Ke:T.SRGBColorSpace,ma:T.PlaneGeometry,L:T.MeshStandardMaterial,Dr:T.MeshBasicMaterial,I:T.Mesh,
   document:{createElement:canvas},R:(...v)=>calls.slots.push(v)});
 calls.trees=owner.Kut(root,(...v)=>calls.pavement.push(v),(...v)=>calls.marks.push(v),(...v)=>calls.shape.push(v),calls.walls,calls.barriers,(...v)=>calls.levels.push(v),ground);
 calls.poses=[owner.Iut,owner.Lut];
 return {root,calls:normalize(calls)};
}
const a=build(old),b=build(entry);
const center=1505.8,span=10.4,low=5.62,rows=12,columns=6;
function registered(result,axis){return result.calls.shape.filter(o=>o[2]===axis);}
const av=registered(a,36.219),bv=registered(b,36.219),ah=registered(a,36.231),bh=registered(b,36.231);
const outside=c=>c.shape.filter(o=>o[2]!==36.219&&o[2]!==36.231);
test('the original six pane positions keep exactly three primary bays with fine intermediate lines in the old q box batch',()=>{
 assert.equal(av.length,7);assert.equal(bv.length,7);
 assert.equal(b.calls.shape.length,a.calls.shape.length,'no extra static registrations or draw calls assumed');
 assert.deepEqual(bv.map(o=>o[3]),[.2,.064,.32,.064,.32,.064,.2]);
 assert.deepEqual(bv.map(o=>o[5]),[.064,.064,.09,.064,.09,.064,.064]);
 for(let i=0;i<=columns;i++){
  for(const k of [0,1,2,4,6])assert.equal(bv[i][k],av[i][k]);
  almost(bv[i][0],center-span/2+i*span/columns);
  if(i===2||i===4)assert.ok(bv[i][3]/av[i][3]===5&&bv[i][3]/(span/3)<.10);
  else assert.deepEqual(bv[i],av[i]);
 }
 assert.deepEqual(bh.length,13);assert.deepEqual(ah.length,13);
 for(let i=0;i<=rows;i++){
  for(const k of [0,1,2,3,6])assert.equal(bh[i][k],ah[i][k]);
  almost(bh[i][1],low+i*19.18/12);
  assert.equal(bh[i][4],.20);assert.equal(bh[i][5],.10);
  assert.ok(bh[i][4]/(19.18/12)<.13,'not a solid wall obscuring the glazed row');
 }
});
test('actual stock glass matrices, old notice and arch geometry, court steps, doors, trees, barriers and route levels stay exact',()=>{
 assert.deepEqual(outside(b.calls),outside(a.calls));
 for(const k of ['slots','pavement','marks','walls','barriers','levels','trees','poses'])assert.deepEqual(b.calls[k],a.calls[k]);
 assert.deepEqual(b.calls.poses,[[1505.7,86,Math.PI],[1505.7,62.5,Math.PI]]);
 const meshes=a.root.children[0].children;
 assert.deepEqual(b.root.children[0].children.map(o=>o.name),meshes.map(o=>o.name));
 function facts(o){
  return {name:o.name,position:o.position.toArray(),scale:o.scale.toArray(),rotation:o.rotation.toArray(),count:o.count,
    matrix:o.instanceMatrix&&Array.from(o.instanceMatrix.array),index:Array.from(o.geometry.index?.array??[]),
    attributes:Object.fromEntries(Object.entries(o.geometry.attributes).map(([k,v])=>[k,Array.from(v.array)])),
    map:o.material.map?.image?.words??null,color:o.material.color.toArray()};
 }
 for(let i=0;i<meshes.length;i++)assert.deepEqual(facts(b.root.children[0].children[i]),facts(meshes[i]));
 const glass=b.root.children[0].children.find(o=>o.name==='办公楼 · 绿玻璃幕墙');
 const sign=b.root.children[0].children.find(o=>o.name==='办公楼 · 幕墙竖字');
 assert.ok(glass.isInstancedMesh);
 assert.deepEqual(sign.material.map.image.words.map(v=>v[0]),['办','办','公','公','楼','楼']);
 const actual=[];const matrix=new T.Matrix4(),pos=new T.Vector3();
 for(let i=0;i<glass.count;i++){glass.getMatrixAt(i,matrix);pos.setFromMatrixPosition(matrix);if(Math.abs(pos.z-36.18)<1e-4)actual.push(pos.clone());}
 assert.equal(actual.length,72);
 // Instanced matrices are float32 in large game-world coordinates. Use
 // integer cell axes plus a tolerance for their actual stored precision,
 // not decimal rounding across borderline half-thousandths.
 const cells=new Set();
 for(const p of actual){
  const col=Math.round((p.x-(center-span/2))/(span/columns)-.5);
  const row=Math.round((p.y-ground(p.x,36.18)-low)/(19.18/12)-.5);
  assert.ok(col>=0&&col<6&&row>=0&&row<12);
  almost(p.x,center-span/2+(col+.5)*span/columns,.00012);
  almost(p.y-ground(p.x,36.18),low+(row+.5)*19.18/12,.00012);
  cells.add(col+':'+row);
 }
 assert.equal(cells.size,72);
 // The broad new beams occupy the existing visible gaps, with both sides of
 // the unchanged gold lettering clear and no projection beyond its plane.
 const signWidth=sign.geometry.parameters.width;
 for(const i of [2,4]){
  const [x,,z,w,,d]=bv[i];assert.ok(Math.abs(x-center)-w/2>signWidth/2);assert.ok(z+d/2<sign.position.z);
 }
 for(const [,,z,,,d] of bh)assert.ok(z+d/2<sign.position.z);
 const venues=readFileSync(new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');
 assert.match(venues,/\['publishingLibraryArcade','新闻出版学院图书馆'/);assert.doesNotMatch(venues,/\['publishingOffice'/);
});
