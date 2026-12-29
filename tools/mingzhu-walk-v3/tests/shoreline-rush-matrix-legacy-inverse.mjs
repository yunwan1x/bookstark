// Strict reversal of this one legal source increment, for portable historical tests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const H=s=>createHash('sha256').update(s).digest('hex');
function restore(raw,after,before,pairs){
  assert.equal(H(raw),after,'unexpected post-rush source; review before adapting old tests');
  for(const [oldText,newText] of [...pairs].reverse()){
    assert.equal(raw.split(newText).length,2,'exact unique inverse anchor');
    raw=raw.replace(newText,oldText);
  }
  assert.equal(H(raw),before,'old whole source raw hash');return raw;
}
const shorePairs=[
  [
    "import {atmosphere} from './atmosphere.js';",
    "import {atmosphere} from './atmosphere.js';\nimport {landmarkMatrixStaging} from '../landmarks/landmark-kit.js';\n\n// Owner-local retained rows. Same Float32 conversion as the original renderer\n// setter, but the ordinary x/z bounds and culling remain full JS Numbers.\nconst rushMatrixPageRows=256,rushMatrixRowLimit=(1<<24)/16;\nfunction retainRushMatrix(store,matrix){\n  if(!store||store.blocked||store.count>=rushMatrixRowLimit)return -1;\n  const values=matrix.elements;\n  if(!Array.isArray(values)||Object.getPrototypeOf(values)!==Array.prototype||values.length!==16)return -1;\n  for(let i=0;i<16;i++){\n    if(!Object.hasOwn(values,i)||typeof values[i]!=='number'||!Number.isFinite(values[i])||!Number.isFinite(Math.fround(values[i])))return -1;\n  }\n  const index=store.count,pageIndex=Math.floor(index/rushMatrixPageRows),offset=(index%rushMatrixPageRows)*16;\n  let page=store.pages[pageIndex];\n  if(!page){\n    try{page=new Float32Array(rushMatrixPageRows*16);}\n    catch(error){\n      if(!(error instanceof RangeError))throw error;\n      store.blocked=true;return -1;\n    }\n    store.pages.push(page);\n  }\n  page.set(values,offset);store.count++;return index;\n}"
  ],
  [
    "export function shoreline(T,scene,features,ground,inViewBounds){",
    "export function shoreline(T,scene,features,ground,inViewBounds,{reuseRetainedRushMatrices=false}={}){"
  ],
  [
    "  let total=0;",
    "  let total=0;\n  const retained=reuseRetainedRushMatrices===true&&landmarkMatrixStaging(T,pose)&&\n    pose.matrix.constructor===T.Matrix4&&typeof pose.matrix.fromArray==='function'&&\n    pose.matrix.fromArray===T.Matrix4?.prototype?.fromArray&&typeof pose.matrix.toArray==='function'&&\n    pose.matrix.toArray===T.Matrix4?.prototype?.toArray?{pages:[],count:0,blocked:false}:null;"
  ],
  [
    "    bin.push({x,z,matrix:pose.matrix.clone()});bins.set(key,bin);total++;",
    "    const staged=retainRushMatrix(retained,pose.matrix);\n    if(staged<0)bin.push({x,z,matrix:pose.matrix.clone()});\n    else bin.push({x,z,staged});\n    bins.set(key,bin);total++;"
  ],
  [
    "  let cx=Infinity,cz=Infinity,oldRadius=-1;",
    "  let cx=Infinity,cz=Infinity,oldRadius=-1,scratch=null;"
  ],
  [
    "          if((p.x-x)**2+(p.z-z)**2<limit)mesh.setMatrixAt(count++,p.matrix);",
    "          if((p.x-x)**2+(p.z-z)**2<limit){\n            if(p.staged===undefined)mesh.setMatrixAt(count++,p.matrix);\n            else{\n              const page=retained.pages[Math.floor(p.staged/rushMatrixPageRows)];\n              (scratch??=new T.Matrix4()).fromArray(page,(p.staged%rushMatrixPageRows)*16);\n              mesh.setMatrixAt(count++,scratch);\n            }\n          }"
  ]
];
const integrationPairs=[
  [
    "  __mzShore=shoreline(__mzTHREE,U,zones,K,(x,z)=>cityBounds(x,z,-145));",
    "  __mzShore=shoreline(__mzTHREE,U,zones,K,(x,z)=>cityBounds(x,z,-145),{reuseRetainedRushMatrices:true});"
  ]
];
export const beforeRushMatrixBacking=raw=>restore(raw,'952e1e7d00d005672cef3b86a2c2e69265b676c0ea5c7d1e7ab225a2b988583b','5172e9c395e09011886efbc35aae3bc050885beb1af04f6b6e09c23e78464889',shorePairs);
export const beforeRushMatrixIntegration=raw=>restore(raw,'83be34144a97b0897208b9ad1c34f1463d21f5f91bce7b5f4f13471ad9bedda2','14994492ba63647fbacef3acac7ec113b74d4cd1abde26ced631e8439cdae47a',integrationPairs);
