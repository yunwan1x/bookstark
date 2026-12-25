import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printMarquee} from '../src/landmarks/landmark-kit.js';
import {streetMaterials} from '../src/world/community-street.js';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';

const source=readFileSync(new URL('../src/landmarks/parks/botanic-garden.js',import.meta.url),'utf8');
const edits=[
 ["function gateway(k,origin,yaw,name,waypoint,plateColor='#365849'){","function gateway(k,origin,yaw,name,waypoint){"],
 ["sub:waypoint,color:plateColor},7.25/.78)","sub:waypoint,color:'#365849'},7.25/.78)"],
 ["pose:gateway(k,[ex,ez],eastYaw,'合肥植物园','东侧入口  ·  湖滨步道','#5b5447')","pose:gateway(k,[ex,ez],eastYaw,'合肥植物园','东侧入口  ·  湖滨步道')"]
];
const previous=edits.reduce((s,[a,b])=>{assert.equal(s.split(a).length,2);return s.replace(a,b)},source);
const native=process.env.MZ_BOTANIC_NATIVE?createRequire(import.meta.url)(process.env.MZ_BOTANIC_NATIVE):null;
const map=JSON.parse(readFileSync(new URL('../src/assets/botanic-map.json',import.meta.url),'utf8'));
const digest=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const json=x=>JSON.parse(JSON.stringify(x));
function portableCanvas(){
 const c={width:0,height:0,ops:[]};const g=new Proxy({canvas:c,fillStyle:'',font:'',textAlign:'',textBaseline:'',createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
 {get(o,k){return k in o?o[k]:(...args)=>c.ops.push([k,...args,o.fillStyle,o.font,o.textAlign,o.textBaseline]);}});
 c.getContext=()=>g;return c;
}
function construct(code,seed){
 const gate=code.slice(code.indexOf('function gateway('),code.indexOf('// Summer planting'));
 const views=code.slice(code.indexOf('  const views={'),code.indexOf('  const book=memory()'));
 assert(gate.startsWith('function gateway(')&&views.startsWith('  const views={'));
 const south=pathLine(map.walks['305870540'][2]),east=pathLine(map.walks['835707270'][2]);
 const [sx,sz]=map.gates.south,[ex,ez]=map.gates.east,bearing=(x,z,X,Z)=>Math.atan2(X-x,Z-z);
 const southYaw=bearing(sx,sz,...south.at(south.length-13)),eastYaw=bearing(ex,ez,...east.at(east.length-1));
 const oldDoc=globalThis.document,priorRandom=Math.random,paints=[];let randomCalls=0;
 globalThis.document={createElement(type){assert.equal(type,'canvas');return native?native.createCanvas(1,1):portableCanvas();}};
 Math.random=()=>{randomCalls++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{
  const root=new T.Group(),solids=[],k=landmarkKit(T,streetMaterials(T,null),root,()=>0,(...x)=>solids.push(x));
  const out=vm.runInNewContext(gate+'\n'+views+'\nviews',{k,sx,sz,southYaw,ex,ez,eastYaw,printMarquee(spec,aspect){paints.push([json(spec),aspect]);return printMarquee(spec,aspect);}});
  k.finish();root.updateMatrixWorld(true);
  const signs=root.children.filter(m=>m.material?.map?.image?.width===768&&m.material.map.image.height===128);
  assert.equal(signs.length,2);assert.equal(solids.length,6);
  const pixels=signs.map(m=>{const c=m.material.map.image;return native?new Uint8ClampedArray(c.getContext('2d').getImageData(0,0,768,128).data):json(c.ops);});
  const meshes=root.children.map(m=>({type:m.type,uuid:m.uuid,count:m.count??1,world:m.matrixWorld.elements,material:[m.material.type,m.material.uuid,m.material.color?.getHex(),m.material.roughness,m.material.metalness,m.material.depthWrite,m.material.depthTest,m.material.side,m.material.map?[m.material.map.uuid,m.material.map.source.uuid,m.material.map.image.width,m.material.map.image.height,m.material.map.colorSpace,m.material.map.anisotropy]:null],geometry:[m.geometry.uuid,Object.fromEntries(Object.entries(m.geometry.attributes).map(([k,a])=>[k,digest(a.array)])),m.geometry.index?digest(m.geometry.index.array):null],instanceMatrix:m.instanceMatrix?digest(m.instanceMatrix.array):null,instanceColor:m.instanceColor?digest(m.instanceColor.array):null,cast:m.castShadow,receive:m.receiveShadow}));
  return {shape:json({out,solids,meshes,randomCalls,next:Math.random()}),paints,pixels};
 }finally{Math.random=priorRandom;if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;}
}

test('only the original east name-face background opts into muted historic grey-brown; all stock geometry, resources, UUIDs, interaction poses and other-gate paint are unchanged',()=>{
 if(process.env.MZ_BOTANIC_BASE)assert.equal(previous,execFileSync('git',['show',`${process.env.MZ_BOTANIC_BASE}:tools/mingzhu-walk-v3/src/landmarks/parks/botanic-garden.js`],{encoding:'utf8'}));
 for(const seed of [18763,41226]){
  const a=construct(previous,seed),b=construct(source,seed);assert.deepEqual(a.shape,b.shape);
  assert.deepEqual(a.paints[0],b.paints[0]);assert.deepEqual(a.pixels[0],b.pixels[0]);
  assert.equal(a.paints[1][0].color,'#365849');assert.equal(b.paints[1][0].color,'#5b5447');
  assert.deepEqual(a.paints[1],[{...b.paints[1][0],color:'#365849'},b.paints[1][1]]);
  if(native){
   // Stock printMarquee's same foreground painted onto transparent canvas: all opaque ink and accent stay exact.
   const mask=native.createCanvas(768,128),g=mask.getContext('2d');printMarquee({...b.paints[1][0],color:'rgba(0,0,0,0)'},b.paints[1][1])(g,768,128);
   const ink=g.getImageData(0,0,768,128).data;let background=0,foreground=0,changed=0;
   for(let i=0;i<ink.length;i+=4){const old=a.pixels[1].slice(i,i+4),now=b.pixels[1].slice(i,i+4);
    assert.equal(old[3],255);assert.equal(now[3],255);
    if(ink[i+3]===0){assert.deepEqual([...old],[54,88,73,255]);assert.deepEqual([...now],[91,84,71,255]);background++;}
    if(ink[i+3]===255){assert.deepEqual(old,now);foreground++;}
    if(old.some((v,j)=>v!==now[j]))changed++;
   }
   assert(background>40000&&foreground>5000&&changed>=background);
   console.log(JSON.stringify({seed,background,opaqueForeground:foreground,changed,resources:b.shape.meshes.length,randomCalls:b.shape.randomCalls}));
  }else{const expected=json(a.pixels[1]);assert.equal(expected[2][0],'fillRect');
   const change=expected.find(r=>r[0]==='fillRect'&&r.includes('#365849'));assert(change);change[change.indexOf('#365849')]='#5b5447';assert.deepEqual(b.pixels[1],expected);}
 }
});
