// Native source coverage of a local virtual cosmetic finish. Not a campus survey,
// real building engineering assessment, browser renderer benchmark, or normal F visit.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {ringMesh} from '../src/landmarks/swan/swan-lake.js';
const T={...Three,triangulate(flat,holes=[]){
 const points=Array.from({length:flat.length/2},(_,i)=>new Three.Vector2(flat[i*2],flat[i*2+1]));
 const indices=[0,...holes,points.length],rings=indices.slice(1).map((v,i)=>points.slice(indices[i],v));
 return Three.ShapeUtils.triangulateShape(rings[0],rings.slice(1)).flat();
}};
const source=readFileSync(new URL('../src/landmarks/parks/qingyuan-campus.js',import.meta.url),'utf8');
const atlas=JSON.parse(readFileSync(new URL('../src/assets/qingyuan-map.json',import.meta.url),'utf8'));
const start='\n// Local surface finish from the photographed southwest view.',end='\n// Atlas edges on the east curtain and the original west octagon.';
const invocation='\n  if(gym)gymSouthWestJoints(k,ring,y,height);';
function between(text,a,b){const i=text.indexOf(a),j=text.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,`source block ${a}`);return text.slice(i,j);}
let portable=source.replace(between(source,start,end),'').replace(invocation,'');
const actualParent=process.env.MZ_QINGYUAN_GYM_BASELINE?readFileSync(process.env.MZ_QINGYUAN_GYM_BASELINE,'utf8'):null;
const parent=actualParent??portable;
const plain=v=>JSON.parse(JSON.stringify(v));
function actualFunction(text){return vm.runInNewContext([
 between(text,'\nfunction groundMesh(','\nfunction walks('),between(text,'\nfunction shell(',end),'shell'
 ].join('\n'),{Math,Number,T,ringMesh,length:(a,b)=>Math.hypot(...b.map((v,i)=>v-a[i]))});}
function native(text,ring,K,gym=true,height=19.4){
 const oldRandom=Math.random;let seed=1718,randoms=0;Math.random=()=>{randoms++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
 const root=new T.Group(),unit=new T.BoxGeometry(),shape=new T.MeshStandardMaterial({roughness:.71,metalness:.09}),materials={unit,shape};
 const solids=[],boxes=[];const k=landmarkKit(T,materials,root,()=>0,(...a)=>solids.push(a));const box=k.box;k.box=(...a)=>{boxes.push(a);return box(...a)};
 try{
  actualFunction(text)({T,materials},root,k,ring,K,height,gym);
  k.finish();assert.equal(root.children.length,2);const [roof,body]=root.children;
  assert.ok(roof.isMesh&&body.isInstancedMesh);assert.equal(body.geometry,unit);assert.equal(body.material,shape);assert.equal(body.count,boxes.length);assert.equal(body.castShadow,true);assert.equal(body.receiveShadow,true);
  const roofData={attr:Object.fromEntries(Object.entries(roof.geometry.attributes).map(([key,a])=>[key,Array.from(a.array)])),index:Array.from(roof.geometry.index.array),material:[roof.material.color.getHex(),roof.material.roughness,roof.material.side,roof.material.depthTest,roof.material.depthWrite]};
  return {boxes:plain(boxes),solids:plain(solids),roof:roofData,count:body.count,matrices:Array.from(body.instanceMatrix.array),colors:Array.from(body.instanceColor.array),bytes:body.instanceMatrix.array.byteLength+body.instanceColor.array.byteLength,triangles:body.geometry.index.count/3*body.count+roof.geometry.index.count/3,randoms,meshCount:root.children.length,shapeFlags:[shape.color.getHex(),shape.roughness,shape.metalness,shape.depthWrite,shape.depthTest,shape.side]};
 }finally{root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});Math.random=oldRandom;}
}
const near=(a,b,epsilon=1e-8)=>assert.ok(Math.abs(a-b)<=epsilon,`${a} != ${b}`);
const K0=()=>0,K1=(x,z)=>.019*(x+3900)+.013*(z-450);
test('only the local two-face appearance helper and its single gym call differ from the actual parent when supplied',()=>{
 assert.equal(portable,parent,'removing the exact new helper and call restores the unchanged parent');
 assert.equal(source.split(invocation).length,2);assert.equal(source.match(/shell\(ctx,root,exterior,atlas\.gym,K,19\.4,true\)/g)?.length,1);assert.ok(parent.includes('shell(ctx,root,exterior,atlas.gym,K,19.4,true)'));
 assert.ok(!between(source,start,end).includes('solid('));assert.ok(!between(source,start,end).includes('mapFill('));assert.ok(!between(source,start,end).includes('new T.'));
});
for(const [mode,K] of [['flat',K0],['grade',K1]]){
 const A=native(parent,atlas.gym,K),B=native(source,atlas.gym,K);
 test(`${mode}: original 498 calls, matrices, colors, roof, material, shadows, RNG and collision are preserved exactly`,()=>{
  assert.equal(A.count,498);assert.equal(B.count,522);assert.equal(A.meshCount,2);assert.equal(B.meshCount,2);
  assert.equal(A.triangles,5984);assert.equal(B.triangles,6272);assert.equal(B.bytes-A.bytes,1824);
  for(const key of ['roof','solids','shapeFlags','randoms'])assert.deepEqual(B[key],A[key],key);assert.deepEqual(A.solids,[]);
  assert.deepEqual(B.boxes.slice(0,A.count),A.boxes);assert.deepEqual(B.matrices.slice(0,A.matrices.length),A.matrices);assert.deepEqual(B.colors.slice(0,A.colors.length),A.colors);
 });
 test(`${mode}: four complete thin joints in actual uninterrupted opaque strips per level, original panes and rails untouched`,()=>{
  const points=atlas.gym,centre=points.slice(0,-1).reduce(([x,z],[a,b])=>[x+a/10,z+b/10],[0,0]);const y=K(...centre),story=(19.4-2.12)/3;const rows=B.boxes.slice(498);assert.equal(rows.length,24);
  let index=0;
  for(const i of [7,8]){
   const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),normal=[dz/l,-dx/l],yaw=Math.atan2(a[0]-b[0],a[1]-b[1])+Math.PI/2;
   assert.ok(normal[0]>-.92&&normal[0]<-.82&&normal[1]>.42&&normal[1]<.58);
   const along=(x,z)=>((x-a[0])*dx+(z-a[1])*dz)/l;
   const cx=(a[0]+b[0])*.5,cz=(a[1]+b[1])*.5;
   const oldFace=A.boxes.filter(v=>v[0]===cx&&v[2]===cz&&v[7]===yaw);
   const rails=oldFace.filter(v=>v[4]===.095&&v[5]===.50);assert.equal(rails.length,3);
   const plinth=oldFace.find(v=>v[4]===1.18&&v[5]===.54),rim=oldFace.find(v=>v[4]===.43&&v[5]===.62);
   assert.ok(plinth&&rim);
   for(let level=0;level<3;level++){
    const floor=y+1.15+story*(level+.5);
    const panes=A.boxes.filter(v=>v[6]==='#839d9f'&&v[7]===yaw&&Math.abs(v[1]-floor)<1e-9);
    assert.equal(panes.length,i===7?4:9);
    const frames=A.boxes.filter(v=>v[6]==='#c1c1ab'&&v[7]===yaw&&Math.abs(v[1]-(floor+.06))<1e-9);assert.equal(frames.length,panes.length);
    const all=[...panes,...frames],paneBottom=Math.min(...all.map(v=>v[1]-v[4]/2)),paneTop=Math.max(...all.map(v=>v[1]+v[4]/2));
    const lower=Math.max(rails[level][1]+rails[level][4]/2,plinth[1]+plinth[4]/2);
    const upper=Math.min((level<2?rails[level+1][1]:rails[level][1]+story)-rails[level][4]/2,rim[1]-rim[4]/2);
    const levels=[1,2].map(k=>lower+(paneBottom-lower)*k/3).concat([1,2].map(k=>paneTop+(upper-paneTop)*k/3));
    for(const expectedY of levels){
      const [X,h,Z,w,thick,d,color,angle]=rows[index];near(along(X,Z),l/2);near(w,l-.12);near(h,expectedY);near(angle,yaw);assert.equal(thick,.035);assert.equal(d,.442);assert.equal(color,'#a5ada8');
      const clear=Math.min(...[lower,paneBottom,paneTop,upper].map(v=>Math.abs(h-v)))-thick/2;assert.ok(clear>=.6066666666);
      assert.ok(h+thick*.5<paneBottom||h-thick*.5>paneTop);
      assert.ok(d>.42&&d<.49&&d<.54&&d<.62&&( .49-d)/2>=.024-.000001);assert.ok(h-thick/2>plinth[1]+plinth[4]/2&&h+thick/2<rim[1]-rim[4]/2);
      for(const rail of rails)assert.ok(Math.abs(h-rail[1])>(rail[4]+thick)/2);
      const m=new T.Matrix4().fromArray(B.matrices.slice((498+index)*16,(499+index)*16));
      for(const u of [-.5,.5])for(const v of [-.5,.5])for(const n of [-.5,.5]){
       const q=new T.Vector3(u,v,n).applyMatrix4(m),a=along(q.x,q.z),depth=(q.x-X)*normal[0]+(q.z-Z)*normal[1];
       assert.ok(a>=.06-.0005&&a<=l-.06+.0005);assert.ok(Math.abs(depth)<=.2215&&Math.abs(depth)<.245);assert.ok(Math.abs(q.y-h)<=.018);
       assert.ok(q.y<paneBottom||q.y>paneTop);
      }
      index++;
    }
   }
  }
  assert.equal(index,24);
  if(mode==='flat'&&process.env.MZ_QINGYUAN_GYM_MATRIX_EVIDENCE==='1')console.log('R3_ACTUAL_SOURCE_MATRICES '+JSON.stringify({oldCount:A.count,newCount:rows.length,rows,matrices:B.matrices.slice(498*16),colors:B.colors.slice(498*3)}));
 });
}
test('wrong winding, reoriented polygon, changed owner height and non-gym use do not receive the cosmetic joints',()=>{
 const reverse=atlas.gym.slice().reverse(),rotate=atlas.gym.map(([x,z])=>[-x,-z]);
 for(const [r,isGym,height] of [[reverse,true,19.4],[rotate,true,19.4],[atlas.gym,true,18],[atlas.gym,false,19.4]]){
  assert.deepEqual(native(source,r,K0,isGym,height),native(parent,r,K0,isGym,height));
 }
});
