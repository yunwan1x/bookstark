// Exercise the actual outdoor loop with the existing dinosaur and landmark kit.
// The recording Canvas checks paint commands; the author/independent packed
// owner checks separately use real Canvas pixels and the actual game terrain.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {test} from 'node:test';
import {dinosaur} from '../src/landmarks/venues/museum-models.js';
import {landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const file='src/landmarks/culture-park.js',src=read(file),map=JSON.parse(read('src/assets/culture-park.json'));
const changes=[['const scale=i?1.04:1.12;','const scale=i?.50:1.12;'],['small:!!i,bronze:true','small:false,bronze:true'],["title:i?'兽脚类恐龙':'长颈恐龙'","title:'长颈恐龙'"]];
let prior=src;for(const [a,b] of changes){assert.equal(prior.split(b).length,2);prior=prior.replace(b,a);}
if(process.env.MZ_CULTURE_DINOSAUR_BASE)assert.equal(prior,execFileSync('git',['show',process.env.MZ_CULTURE_DINOSAUR_BASE+':tools/mingzhu-walk-v3/'+file],{cwd:new URL('../',import.meta.url),encoding:'utf8'}));
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const loop=s=>new Function('data','yard','dinosaur','printBoard',cut(s,'  for(const [i,[x,z]] of data.sculptures.entries())','  const benches='));
const engine=read('src/core/game.js.in'),integration=read('src/core/integration.js');
const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
const ns=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
const T=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return __mzTHREE;')(()=>{throw Error('No renderer in Native test');});
const m={shape:new T.MeshStandardMaterial({roughness:.71,metalness:.09}),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),panel:new T.PlaneGeometry(1,1)};
const oldDoc=globalThis.document;
function build(s,ground){
 let seed=8947,n=0;const random=Math.random;Math.random=()=>{n++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 globalThis.document={createElement(name){
  assert.equal(name,'canvas');const ops=[],ctx={save(){ops.push(['save'])},restore(){ops.push(['restore'])},scale(...a){ops.push(['scale',...a])},fillRect(...a){ops.push(['rect',this.fillStyle,...a])},fillText(...a){ops.push(['text',this.font,this.fillStyle,...a])}};
  return {width:0,height:0,ops,getContext:()=>ctx};
 }};
 try{
  const group=new T.Group(),solids=[],k=landmarkKit(T,m,group,ground,(...a)=>solids.push(a));
  loop(s)(map,k,dinosaur,printBoard);k.finish();
  const boxes=group.children.filter(o=>o.isInstancedMesh),labels=group.children.filter(o=>!o.isInstancedMesh);
  const sphere=boxes.find(o=>o.geometry===m.ball),round=boxes.find(o=>o.geometry===m.round);
  assert.equal(labels.length,2);assert.equal(boxes.length,2);
  return {group,sphere,round,labels,solids,n,next:Math.random(),uuids:group.children.map(o=>[o.uuid,o.geometry.uuid,o.material.uuid,o.material.map?.uuid??null])};
 }finally{Math.random=random;globalThis.document=oldDoc;}
}
function actualRows(mesh,first,end){const matrix=mesh.instanceMatrix.array,color=mesh.instanceColor.array;return Array.from({length:end-first},(_,j)=>{const i=first+j;return [...matrix.subarray(i*16,i*16+16),...color.subarray(i*3,i*3+3)];});}
function bounds(p){const box=new T.Box3(),v=new T.Vector3(),matrix=new T.Matrix4();
 for(const [mesh,start] of [[p.sphere,53],[p.round,67]]){const a=mesh.geometry.attributes.position;
  for(let i=start;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);for(let j=0;j<a.count;j++)box.expandByPoint(v.fromBufferAttribute(a,j).applyMatrix4(matrix));}}
 return box;
}
test('real outdoor loop keeps adult, both bases and plaque style/ownership, correcting only juvenile to existing long-neck stock',()=>{
 for(const ground of [()=>0,(x,z)=>.15*Math.sin(x*.17)+.22*Math.cos(z*.11)]){
  const A=build(prior,ground),B=build(src,ground);
  assert.deepEqual(A.solids,B.solids);assert.equal(B.solids.length,0);
  assert.deepEqual([B.n,B.next,B.uuids],[A.n,A.next,A.uuids]);
  assert.deepEqual([A.sphere.count,A.round.count,B.sphere.count,B.round.count],[102,124,106,132]);
  assert.deepEqual(actualRows(A.sphere,0,53),actualRows(B.sphere,0,53));
  // Adult pedestal and rods, then original second pedestal at index 66.
  assert.deepEqual(actualRows(A.round,0,67),actualRows(B.round,0,67));
  for(let i=0;i<2;i++){
   const a=A.labels[i],b=B.labels[i],ca=a.material.map.image,cb=b.material.map.image;
   assert.deepEqual([a.position.toArray(),a.scale.toArray(),a.quaternion.toArray(),ca.width,ca.height],[b.position.toArray(),b.scale.toArray(),b.quaternion.toArray(),cb.width,cb.height]);
   assert.deepEqual([ca.width,ca.height],[224,128]);
   assert.deepEqual(i?ca.ops.map(op=>op[0]==='text'&&op[3]==='兽脚类恐龙'?op.map((v,j)=>j===3?'长颈恐龙':v):op):ca.ops,cb.ops);
   assert(a.material!==b.material&&a.material.map!==b.material.map);
  }
  const a=bounds(A),b=bounds(B);
  for(const k of ['x','z'])assert(b.min[k]>=a.min[k]&&b.max[k]<=a.max[k],k+' original horizontal envelope');
  // Exact existing stock factory, with the original second anchor, yaw, and
  // fixed half-size. No replacement geometry/material/collider.
  const witness=new T.Group(),k=landmarkKit(T,m,witness,ground);
  const [x,z]=map.sculptures[1];dinosaur(k,{x,y:.35,z,scale:.50,yaw:-.42,small:false,bronze:true});k.finish();
  assert.deepEqual(actualRows(B.sphere,53,B.sphere.count),actualRows(witness.children.find(o=>o.geometry===m.ball),0,53));
  assert.deepEqual(actualRows(B.round,67,B.round.count),actualRows(witness.children.find(o=>o.geometry===m.round),0,65));
  const delta=(B.sphere.count-A.sphere.count)*(m.ball.index.count/3)+(B.round.count-A.round.count)*(m.round.index.count/3);
  assert.equal(delta,784);
  assert.equal((B.sphere.count+B.round.count-A.sphere.count-A.round.count)*76,912);
  for(const p of [A,B]){for(const o of p.group.children){if(o.isInstancedMesh)o.dispose();else{o.material.map.dispose();o.material.dispose();}}}
  for(const o of witness.children)o.dispose();
 }
});
