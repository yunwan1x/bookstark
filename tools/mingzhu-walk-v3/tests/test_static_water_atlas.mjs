import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {areaAtlas} from '../src/world/area-atlas.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const map=p=>JSON.parse(read('src/assets/'+p+'-map.json'));
const zone=(ring,key='water')=>['water',key,'','pond',0,ring];
const packedBase=JSON.parse(read('base/assets/district.json'));
const ground=JSON.parse(read('infill/ground.json'));
const swan=map('swan'),feicui=map('feicui'),nanyan=map('nanyan'),luogang=map('luogang'),south=map('hefei-south'),dashu=map('dashu'),botanic=map('botanic');
const features=[...packedBase.features,...[swan,feicui,nanyan,luogang,south,dashu,botanic,map('qingyuan'),map('leijie'),map('old-town')].flatMap(m=>m.features??[])];
const water=features.filter(r=>r[0]==='water').concat(ground.water.map(r=>zone(r)),[swan.outer,swan.theatrePond,feicui.outer,nanyan.outer,botanic.reservoir,...Object.values(luogang.water),...south.ponds,...Object.values(dashu.ponds).map(([,r])=>r),...Object.values(botanic.ponds).map(([,r])=>r)].map(r=>zone(r)));
const step=(x,z)=>[Math.floor(x/160)*160,Math.floor(z/160)*160];
let queryCount=0;
function same(A,B,x,z){assert.equal(B.waterAt(x,z),A.waterAt(x,z));queryCount++;}

test('actual tracked survey water outlines match every vertex, sampled edge and signed cell boundary',()=>{
 const raw=JSON.stringify(water);const A=areaAtlas(water),B=areaAtlas(water,true);
 assert(water.length>=90);let count=0;
 for(const [,,,,,ring] of water)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [x,z]=ring[i],[a,b]=ring[j],row=step(x,z)[1];
  for(const [u,v] of [[x,z],[(x+a)/2,(z+b)/2],[x,row],[x,row-1e-6],[x,row+1e-6]]){same(A,B,u,v);count++;}
 }
 assert(count>20000);assert.equal(JSON.stringify(water),raw);assert(water.every(r=>!Object.isFrozen(r[5])));
});

test('horizontal, closing, reversed, self-crossing and multiple competing rings keep original exact tests',()=>{
 const rings=[[[0,0],[19,0],[19,160],[0,160]], [[-10,-160],[10,-160],[10,0],[-10,0],[-10,-160]], [[-2,-2],[9,9],[9,-2],[-2,9]], [[4,3],[4,20],[14,20],[14,3]], [[0,0],[-0,0],[0,-0],[0,0]]];
 const input=rings.concat(rings.map(r=>r.slice().reverse())).map(r=>zone(r));
 const A=areaAtlas(input),B=areaAtlas(input,true);
 for(const x of [-20,-10,-2,-0,0,1,4,9,10,19,20,NaN,Infinity,'4',null])for(const z of [-161,-160,-159.999,-2,-0,0,1,3,9,20,159.999,160,160.001,NaN,Infinity,'3',null])same(A,B,x,z);
});

test('generic calls preserve observed mutations; nonordinary static candidates use the old loop',()=>{
 const ring=[[0,0],[4,0],[4,4],[0,4]],input=[zone(ring)],A=areaAtlas(input);
 assert.equal(A.waterAt(2,2),true);ring[2][0]=.5;ring[2][1]=.5;ring[3][0]=.5;ring[3][1]=.5;assert.equal(A.waterAt(2,2),false);
 // An own accessor is not a surveyed data coordinate. It must not be indexed.
 let value=4;const point=[4,4];Object.defineProperty(point,1,{get:()=>value});const exotic=[zone([[0,0],[4,0],point,[0,0]])],old=areaAtlas(exotic),opt=areaAtlas(exotic,true);
 same(old,opt,2,1);value=.1;same(old,opt,2,1);assert.equal(opt.waterAt(2,1),false);
 // Sparse/non-finite rings are left to the old atlas, not partially indexed.
 const sparse=[[0,0],,[4,4],[0,0]],nonfinite=[[0,0],[4,NaN],[4,4],[0,0]];
 for(const bad of [sparse,nonfinite]){const a=areaAtlas([zone(bad)]),b=areaAtlas([zone(bad)],true);for(const point of [[0,0],[2,2],[NaN,0],[0,Infinity]])same(a,b,...point);}
 // Long edge fallback and non-plain arrays still read their original entries.
 class Ring extends Array {}const long=[[-1,0],[1,0],[1,11000],[-1,11000]],special=Ring.from([[0,0],[4,0],[4,4],[0,4]]);
 for(const bad of [long,special]){const a=areaAtlas([zone(bad)]),b=areaAtlas([zone(bad)],true);for(const x of [-2,0,2])for(const z of [-1,0,1,160,10999,11000])same(a,b,x,z);}
});

test('ordinary area/road/place index results and map object ownership are unchanged',()=>{
 const road=['road','r','普通测试道路','residential',0,[[-300,0],[300,0]]],park=['park','park','测试公园','park',0,[[-50,-50],[50,-50],[50,50],[-50,50]]],input=[road,park,zone([[5,5],[40,5],[40,40],[5,40]])];
 const A=areaAtlas(input),B=areaAtlas(input,true),coords={p:[2,3,1,0],q:[85,-2,0,0]};const select={options:[{value:'p',textContent:'测试公园',dataset:{}},{value:'q',textContent:'测试观景',dataset:{scenicView:'1'}}]};A.index(select,coords);B.index(select,coords);assert.deepEqual([...B.all],[...A.all]);assert.equal(B.all.get('p').coords,coords.p);assert.deepEqual(Object.keys(B),Object.keys(A));
 for(const x of [-240,-160,-80,-10,0,10,40,80,160,240])for(const z of [-160,-60,0,10,40,60,160]){assert.deepEqual(B.at(x,z,0),A.at(x,z,0));same(A,B,x,z);}
 const integration=read('src/core/integration.js');assert.equal((integration.match(/\bareaAtlas\(zones,true\)/g)||[]).length,1);assert.equal((integration.match(/\bareaAtlas\(zones\)/g)||[]).length,0);
});
