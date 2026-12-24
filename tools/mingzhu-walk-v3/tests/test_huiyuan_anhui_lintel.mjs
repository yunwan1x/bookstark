import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {streetMaterials} from '../src/world/community-street.js';

// Actual production facade recipe and kit. The optional real Canvas pass
// requires the existing test-machine native binding, never a new product
// dependency. Production texture is still the same single CanvasTexture.
const source=readFileSync(new URL('../src/landmarks/landmarks.js',import.meta.url),'utf8');
const actualPath=process.env.MZ_HUIYUAN_ANHUI_COMPILED;
function between(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i);return s.slice(i,j);}
const body=s=>between(s,'function anhuiWall(','export const huiyuanAnhuiSite');
const patch=between(source,'  // Stone courses of the existing decorative right door head.','  g.clearRect(393,289,214,91);');
const before=body(source).replace(patch,'');
const oldPack=process.env.MZ_HUIYUAN_ANHUI_OLD_ZIP;
const packedBody=s=>between(s,'function Xv(','var Zv=');
const Atext=oldPack?packedBody(execFileSync('unzip',['-p',oldPack,'scenes.js'],{encoding:'utf8',maxBuffer:8*1024*1024})):before;
const Btext=actualPath?packedBody(readFileSync(actualPath,'utf8')):body(source);
const Afn=oldPack?'Xv':'anhuiWall',Bfn=actualPath?'Xv':'anhuiWall';
const plain=v=>JSON.parse(JSON.stringify(v));
const hash=v=>createHash('sha256').update(Buffer.from(v.buffer,v.byteOffset,v.byteLength)).digest('hex');

function build(text,name,realCanvas){
 const save=globalThis.document;
 let recorder=0,canvasList=[];
 const createCanvas=realCanvas?createRequire(import.meta.url)('@napi-rs/canvas').createCanvas:null;
 globalThis.document={createElement(type){
   assert.equal(type,'canvas');if(createCanvas){const c=createCanvas(1,1);canvasList.push(c);return c;}
   const c={width:0,height:0};const g=new Proxy({canvas:c,fillStyle:'',createLinearGradient:()=>({addColorStop(){}})},{get(o,k){return k in o?o[k]:(...a)=>{recorder++;};}});
   c.getContext=()=>g;canvasList.push(c);return c;
 }};
 try{
  const materials=streetMaterials(T,null),root=new T.Group(),solids=[],calls=[];
  const floor=()=>0;
  const kit=landmarkKit(T,materials,root,floor,(...a)=>solids.push(plain(a)));
  const wrap={...kit};
  for(const key of ['box','solid','plant','part'])wrap[key]=(...a)=>{
   calls.push({key,args:plain(key==='plant'?a.slice(1):key==='part'?a.slice(2):a)});
   return kit[key](...a);
  };
  const fn=vm.runInNewContext(text+'\n'+name,{document:globalThis.document});
  fn(wrap,{T,root,materials,floor});
  kit.finish();root.updateMatrixWorld(true);
  const meshes=[],canvases=[];let triangles=0;
  for(const o of root.children){
    assert.ok(o.isMesh);
    const g=o.geometry,m=o.material,attrs=Object.fromEntries(Object.entries(g.attributes).map(([k,v])=>[k,{count:v.count,size:v.itemSize,sha:hash(v.array)}]));
    const index=g.index?hash(g.index.array):null;triangles+=(g.index?.count??g.attributes.position.count)/3*o.count;
    const descriptor={count:o.count,attrs,index,matrix:plain(o.matrixWorld.elements),instances:hash(o.instanceMatrix.array),colors:hash(o.instanceColor.array),
      cast:o.castShadow,receive:o.receiveShadow,mat:[m.type,m.color?.getHex(),m.roughness,m.metalness,m.transparent,m.alphaTest,m.side,m.depthWrite,m.depthTest]};
    if(m.map?.isCanvasTexture){
      const c=m.map.image;descriptor.texture=[c.width,c.height,m.map.colorSpace,m.map.anisotropy,m.map.wrapS,m.map.wrapT,m.map.minFilter,m.map.magFilter,m.map.flipY];
      if(realCanvas)canvases.push(c.getContext('2d').getImageData(0,0,c.width,c.height).data);
    }
    meshes.push(descriptor);
  }
  return {meshes,solids,calls,canvases,triangles,canvasCount:canvasList.length,recorder};
 }finally{if(save===undefined)delete globalThis.document;else globalThis.document=save;}
}

test('only one local Canvas paint insertion, no changes to original entrance or high-hole collider',()=>{
 assert.ok(before.includes("g.clearRect(393,289,214,91);"));
 assert.ok(before.includes("box(x,y,.45,w,h,.03,'#668395')"));
 assert.ok(before.includes('k.solid(0,-.17,20,.17,14.8)'));
 assert.equal(body(source).replace(patch,''),before);
 assert.ok(!/\b(?:clearRect|fillText|strokeText|k\.|new\s+T\.)/.test(patch));
});
function sameGeometry(A,B){
 for(const key of ['meshes','solids','calls','triangles','canvasCount'])assert.deepEqual(A[key],B[key],key);
 assert.equal(B.calls.filter(c=>c.key==='box').length,64);
 assert.equal(B.calls.filter(c=>c.key==='solid').length,6);
 assert.equal(B.calls.filter(c=>c.key==='part').length,1);
 assert.equal(B.calls.filter(c=>c.key==='plant').length,1);
 assert.equal(B.meshes.length,3);assert.equal(B.triangles,772);
}
test('real Three production kit, all original geometry, registration and material descriptors identical',()=>{
 const A=build(Atext,Afn,false),B=build(Btext,Bfn,false);sameGeometry(A,B);
});
test('actual native 1000×380 RGBA, every alpha and every pixel outside 125×58 decorative lintel identical',
 {skip:process.env.MZ_HUIYUAN_ANHUI_REAL_CANVAS!=='1'},()=>{
  const A=build(Atext,Afn,true),B=build(Btext,Bfn,true);sameGeometry(A,B);
  assert.equal(A.canvases.length,1);assert.equal(B.canvases.length,1);
  const a=A.canvases[0],b=B.canvases[0];assert.equal(a.length,1000*380*4);assert.equal(a.length,b.length);
  let outside=0,alpha=0,changed=0,transparent=0,opaque=0;
  for(let y=0;y<380;y++)for(let x=0;x<1000;x++){
    const i=(y*1000+x)*4,inside=x>=698&&x<823&&y>=153&&y<211;
    if(a[i+3]!==b[i+3])alpha++;if(a[i+3]===0)transparent++;
    if(inside&&a[i+3]===255&&b[i+3]===255)opaque++;
    if([0,1,2,3].some(k=>a[i+k]!==b[i+k]))inside?changed++:outside++;
  }
  assert.equal(alpha,0);assert.equal(outside,0);assert.equal(transparent,214*91);assert.equal(opaque,125*58);assert.ok(changed>=7200);
  console.log(JSON.stringify({canvasRGBA:[hash(a),hash(b)],changed,changedOutside:outside,alphaChanged:alpha,transparent,opaqueROI:opaque,draws:B.meshes.length,triangles:B.triangles}));
});
