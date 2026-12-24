import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printMarquee} from '../src/landmarks/landmark-kit.js';
import {streetMaterials} from '../src/world/community-street.js';
import {cityFinish} from '../src/rendering/city-surfaces.js';
import {eastHall} from '../src/airport/airfield.js';

const source=readFileSync(new URL('../src/landmarks/luogang/luogang-park.js',import.meta.url),'utf8');
const apron=source.match(/const apron=\{[^}]+\};/)[0];
const rootAt=source.slice(source.indexOf('  const rootAt='),source.indexOf("  const tower=rootAt("));
const transform=source.slice(source.indexOf('  const yaw=apron.yaw'),source.indexOf('  const terminal=new T.Group()'));
const start=source.indexOf("  const plaza=rootAt('航站楼 · 门廊与停机坪'");
const finish=source.indexOf('eastHall(T,entrance);entrance.finish();',start)+'eastHall(T,entrance);entrance.finish();'.length;
assert(start>=0&&finish>start);
const recipe=source.slice(start,finish);
const first=recipe.indexOf("    // Public park-era lettering,");
const last=recipe.indexOf('  },0,false,384);',first);
assert(first>=0&&last>first);
const oldPaint="    g.fillStyle='#d3d0bd';g.fillRect(0,0,w,h);g.font=`bold ${Math.round(h*.85)}px sans-serif`;\n    g.fillStyle='#52605f';g.textAlign='center';g.textBaseline='middle';g.fillText('合　肥',w/2,h*.51,w*.365);\n";
const oldRecipe=recipe.slice(0,first)+oldPaint+recipe.slice(last);
const digest=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const json=a=>JSON.parse(JSON.stringify(a));
function build(text){
 const oldDoc=globalThis.document;
 globalThis.document={createElement(type){
  assert.equal(type,'canvas');const rows=[],c={width:0,height:0,rows};
  const g=new Proxy({canvas:c,fillStyle:'',font:'',textAlign:'',textBaseline:'',createLinearGradient:()=>({addColorStop(){}})},
   {get(o,key){return key in o?o[key]:(...p)=>rows.push([key,...p,o.fillStyle,o.font,o.textAlign]);}});
  c.getContext=()=>g;return c;
 }};
 try{
  const scene=new T.Scene(),materials=streetMaterials(T,null),solidRows=[];
  const fn=vm.runInNewContext(`({T,materials,scene,ground,solid,landmarkKit,printMarquee,cityFinish,eastHall})=>{${apron}${rootAt}${transform}const masonry=cityFinish(materials.shape.clone(),'concrete');${text}\nreturn plaza;}`);
  const root=fn({T,materials,scene,ground:()=>0,solid:(...a)=>solidRows.push(a),landmarkKit,printMarquee,cityFinish,eastHall});
  root.updateMatrixWorld(true);
  const meshes=root.children.filter(o=>o.isMesh).map(o=>{
   const m=o.material,g=o.geometry;
   return {type:o.type,count:o.count??1,matrix:o.matrixWorld.elements,
    attrs:Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,digest(a.array)])),
    index:g.index?digest(g.index.array):null,instanceMatrix:o.instanceMatrix?digest(o.instanceMatrix.array):null,instanceColor:o.instanceColor?digest(o.instanceColor.array):null,
    material:[m.type,m.color?.getHex(),m.roughness,m.metalness,m.toneMapped,m.depthWrite,m.depthTest,m.transparent,m.side,m.defines,m.map?[m.map.image.width,m.map.image.height,m.map.colorSpace,m.map.anisotropy,m.map.flipY]:null],cast:o.castShadow,receive:o.receiveShadow};
  });
  const signs=root.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&o.material.map?.isCanvasTexture).map(o=>{
   const c=o.material.map.image;return {size:[c.width,c.height],physical:o.scale.toArray(),paint:c.rows};
  });
  return json({meshes,solidRows,signs,owner:root.matrixWorld.elements});
 }finally{if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;}
}
test('old actual door canopy, glazed hall, solid columns and two original wayfinding panels stay unchanged',()=>{
 const a=build(oldRecipe),b=build(recipe);
 for(const k of ['meshes','solidRows','owner'])assert.deepEqual(a[k],b[k],k);
 assert.equal(b.solidRows.length,4);
 assert.equal(b.signs.length,3);
 assert.deepEqual(a.signs.slice(1),b.signs.slice(1));
 assert.deepEqual(a.signs[0].physical,b.signs[0].physical);
 assert.deepEqual(b.signs[0].size,[384,128]);
 assert.deepEqual(b.signs[0].physical,[15.2,2.18,1]);
});
test('only historic lettering is corrected, original opaque background and natural glyph proportions are retained',()=>{
 const a=build(oldRecipe),b=build(recipe),paint=b.signs[0].paint;
 assert.deepEqual(a.signs[0].paint.filter(r=>r[0]==='fillText').map(r=>r[1]),['合　肥']);
 const ink=paint.filter(r=>r[0]==='fillText');
 assert.deepEqual(ink.map(r=>r[1]),['合','肥','HEFEI']);
 assert(ink.every(r=>r[4]==='#52605f'&&r[6]==='center'));
 assert(ink[0][2]<0&&ink[1][2]>0&&ink[2][2]===0);
 assert(ink[0][5].includes('102px')&&ink[2][5].includes('77px')&&ink[2][5].includes('serif'));
 const transform=paint.filter(r=>r[0]==='scale');
 assert.equal(transform.length,1);assert.ok(Math.abs(transform[0][1]*(15.2/2.18)/(384/128)-1)<1e-12);assert.equal(transform[0][2],1);
 assert.deepEqual(paint.filter(r=>r[0]==='fillRect'),a.signs[0].paint.filter(r=>r[0]==='fillRect'));
 for(const op of ['save','restore'])assert.equal(paint.filter(r=>r[0]===op).length,1);
});
