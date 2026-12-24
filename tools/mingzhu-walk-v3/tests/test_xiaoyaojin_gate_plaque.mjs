import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printMarquee} from '../src/landmarks/landmark-kit.js';
import {streetMaterials} from '../src/world/community-street.js';

const source=readFileSync(new URL('../src/landmarks/old-town.js',import.meta.url),'utf8');
const start=source.indexOf('function frame('),end=source.indexOf('function temple(',start);
assert.ok(start>=0&&end>start);
const recipe=source.slice(start,end);
const blockStart=recipe.indexOf('  // Keep the original gate plaque frame'),blockEnd=recipe.indexOf('  for(const u of [-5.31,5.31])',blockStart);
assert.ok(blockStart>=0&&blockEnd>blockStart);
const oldRecipe=recipe.slice(0,blockStart)+"  plaque(k,'古逍遥津','公园南门',.835,4.60,5.80,.73,'#333731');\n"+recipe.slice(blockEnd);
const digest=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const bytes=a=>JSON.parse(JSON.stringify(a));
const config={landmarkKit,printMarquee,cos:Math.cos,sin:Math.sin,PI:Math.PI,tile:'#4f5351',trim:'#b58d50',stone:'#a4a495'};
function build(text) {
 const oldDoc=globalThis.document,canvasRows=[];
 globalThis.document={createElement(type){
  assert.equal(type,'canvas');const rows=[],c={width:0,height:0,rows};
  const g=new Proxy({canvas:c,fillStyle:'',font:'',textAlign:'',textBaseline:'',createLinearGradient:()=>({addColorStop(){}})},
   {get(o,key){return key in o?o[key]:(...v)=>rows.push([key,...v,o.fillStyle,o.font,o.textAlign]);}});
  c.getContext=()=>g;canvasRows.push(c);return c;
 }};
 try{
  const root=new T.Group(),materials=streetMaterials(T,null),solids=[];
  const owner=vm.runInNewContext(text+'\nparkGate',config)({T,materials},root,()=>0,(...args)=>solids.push(args));
  root.updateMatrixWorld(true);
  const result=group=>group.children.map(o=>{
   const m=o.material,g=o.geometry;
   return {type:o.type,count:o.count??1,matrix:o.matrixWorld.elements,attrs:Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,digest(a.array)])),
    index:g.index?digest(g.index.array):null,instanceMatrix:o.instanceMatrix?digest(o.instanceMatrix.array):null,instanceColor:o.instanceColor?digest(o.instanceColor.array):null,
    material:[m.type,m.color?.getHex(),m.roughness,m.metalness,m.toneMapped,m.depthWrite,m.depthTest,m.transparent,m.side,m.map?[m.map.image.width,m.map.image.height,m.map.colorSpace,m.map.anisotropy,m.map.flipY]:null],
    cast:o.castShadow,receive:o.receiveShadow};
  });
  const helper=vm.runInNewContext(text+'\nplaque',config);
  const controls=[['明教寺','古教弩台',1.87,5.11,4.18,.79],['古教弩台','淮河路',3.25,1.14,6.44,.49,'#615c52'],['李府','李鸿章故居',1.20,3.56,3.16,.64]].map(spec=>{
   const g=new T.Group(),k=landmarkKit(T,materials,g,()=>0);helper(k,...spec);k.finish();g.updateMatrixWorld(true);
   return {geometry:result(g),paint:g.children.find(o=>o.material.map?.isCanvasTexture).material.map.image.rows};
  });
  const c=owner.root.children.find(o=>o.material.map?.isCanvasTexture).material.map.image;
  return bytes({geometry:result(owner.root),solids,pose:owner.pose(0,8.3),control:controls,canvas:[c.width,c.height],paint:c.rows});
 }finally{if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;}
}
test('original gate/wall geometry, four barriers, public arrival and three unrelated plaques unchanged',()=>{
 const a=build(oldRecipe),b=build(recipe);
 for(const k of ['geometry','solids','pose','control','canvas'])assert.deepEqual(a[k],b[k],k);
 assert.equal(b.solids.length,4);assert.equal(b.geometry.length,4);assert.deepEqual(b.canvas,[768,128]);
});
test('only original opaque plaque paint changes to four ordinary historic-reading gold glyphs, no invented side text',()=>{
 const a=build(oldRecipe),b=build(recipe);
 assert.deepEqual(a.paint.filter(row=>row[0]==='fillText').map(row=>row[1]),['古逍遥津','公园南门','庐阳老城']);
 const ink=b.paint.filter(row=>row[0]==='fillText');
 assert.deepEqual(ink.map(row=>row[1]),['津','遙','逍','古']);
 assert(ink.every(row=>row[4]==='#e2bd72'&&row[5].includes('Noto Serif CJK SC')&&row[6]==='center'));
 assert(ink.every((row,i)=>i===0||row[2]>ink[i-1][2]));
 const backing=b.paint.filter(row=>row[0]==='fillRect');
 assert.equal(backing.length,1);assert.equal(backing[0][5],'#252723');
 assert.equal(backing[0][1],0);assert.equal(backing[0][2],0);assert.equal(backing[0][4],120);
 assert.equal(b.paint.filter(row=>row[0]==='save').length,1);
 assert.equal(b.paint.filter(row=>row[0]==='restore').length,1);
});
