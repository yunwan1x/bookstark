// Source/Native regression only. The WebGL VAO, upload, and fixed-view checks
// run against the actual game package separately. No renderer or DOM is faked.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {cartoonRig,makeCartoonMesh} from '../src/characters/cartoon-mesh.js';
import {residentProfiles,residentFaceVariants,alternateResidentFace,swimmerProfiles} from '../src/characters/cartoon-population.js';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
function cut(source,from,to){
  const start=source.indexOf(from),end=source.indexOf(to,start+from.length);
  assert(start>=0&&end>start,'missing source anchor: '+from);return source.slice(start,end);
}
const engine=read('src/core/game.js.in'),meshSource=read('src/characters/cartoon-mesh.js');
const factory=cut(engine,'function Vle(style,child=false,role){','function ip(');
assert(factory.includes('BufferGeometry:_r,BufferAttribute:or,Float32BufferAttribute:F,Uint16BufferAttribute:sr'));
const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
const T=new Function(prefix+';return {BufferGeometry:_r,BufferAttribute:or,Float32BufferAttribute:F,Uint16BufferAttribute:sr,Color:P,Group:yn,Bone:Jr,SkinnedMesh:Ree,Skeleton:Bee,Vector3:N,MeshBasicMaterial:Dr};')();
const select=new Function(cut(meshSource,'function residentCodeAttribute(','function geometryWriter(')+';return residentCodeAttribute;')();
const legacy={...T,BufferAttribute:undefined},fields=['residentSurface','clothMask','clothWeave','skinIndex'];
const raw=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength),base=process.env.MZ_RESIDENT_BASE_COMMIT;
let reference=(look,model,detail)=>makeCartoonMesh(legacy,look,model,detail);
if(base){
  assert(/^[a-f0-9]{40}$/.test(base));
  const path='tools/mingzhu-walk-v3/src/characters/cartoon-mesh.js';
  const auth=execFileSync('git',['show',base+':'+path],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'});
  const m=await import('data:text/javascript;base64,'+Buffer.from(auth.replace("'./cartoon-faces.js'",JSON.stringify(new URL('../src/characters/cartoon-faces.js',import.meta.url).href))).toString('base64'));
  reference=(look,model,detail)=>m.makeCartoonMesh(T,look,model,detail);
}
function looks(){
  const unique=new Map();
  for(const l of [...residentProfiles.flatMap(x=>Array.from({length:residentFaceVariants},(_,i)=>alternateResidentFace(x,i))),...swimmerProfiles]){
    const key=l===residentProfiles[l.design]||l.cut==='swim'?l.design:l.faceIdentity;
    if(!unique.has(key))unique.set(key,l);
  }
  return unique;
}
function attrMeta(a){return [a.itemSize,a.count,a.normalized,a.gpuType,a.usage,a.name,a.version,a.updateRanges];}

test('unsigned byte selectors retain the float shader contract; non-codes use their original representation',()=>{
  for(const Original of [T.Float32BufferAttribute,T.Uint16BufferAttribute]){
    const ordinary=[0,1,13,255],a=select(T,ordinary,1,Original),old=new Original(ordinary,1);
    assert(a.array instanceof Uint8Array);assert.deepEqual(attrMeta(a),attrMeta(old));
    assert.equal(a.normalized,false);assert.equal(a.getX(3),255);
    const copy=a.clone();assert(copy.array instanceof Uint8Array);assert.deepEqual(Array.from(copy.array),ordinary);
    copy.setX(0,2);assert.equal(a.getX(0),0);assert(a.toJSON().type==='Uint8Array');
    for(const bad of [-0,-1,.25,256,65536,NaN,Infinity,-Infinity]){
      const data=[0,bad,3,0],got=select(T,data,4,Original),before=new Original(data,4);
      assert.equal(got.constructor,Original);assert.deepEqual(attrMeta(got),attrMeta(before));
      assert(raw(before.array).equals(raw(got.array)));
    }
    assert.equal(select(legacy,ordinary,1,Original).constructor,Original);
  }
});

test('complete production face/outfit cache keys at both source LODs retain every logical value and every other geometry byte',t=>{
  let meshes=0,verts=0,scalars=0,before=0,after=0;
  const aSum=createHash('sha256'),bSum=createHash('sha256'),roster=looks();
  for(const [key,look] of roster){
    const model=cartoonRig(look);
    for(const detail of [.59,.88]){
      const a=reference(look,model,detail),b=makeCartoonMesh(T,look,model,detail);
      assert.deepEqual(Object.keys(b.attributes),Object.keys(a.attributes));
      assert.deepEqual(b.drawRange,a.drawRange);assert.deepEqual(b.groups,a.groups);
      assert.deepEqual(b.boundingSphere,a.boundingSphere);assert.deepEqual(b.morphAttributes,a.morphAttributes);
      const tag=JSON.stringify([key,detail]);aSum.update(tag);bSum.update(tag);
      for(const [name,x] of Object.entries({...a.attributes,index:a.index})){
        const y=name==='index'?b.index:b.getAttribute(name);
        assert.deepEqual(attrMeta(y),attrMeta(x));before+=x.array.byteLength;after+=y.array.byteLength;
        if(fields.includes(name)){
          assert.equal(x.array.constructor,name==='skinIndex'?Uint16Array:Float32Array);assert(y.array instanceof Uint8Array);
          const logical=new Uint8Array(x.array.length);
          for(let i=0;i<x.array.length;i++){
            const v=x.array[i];if(!Object.is(v,y.array[i]))assert.fail(name+' numeric mismatch at '+i);logical[i]=v;
          }
          aSum.update(name).update(logical);bSum.update(name).update(y.array);scalars+=y.array.length;
        } else {
          assert.equal(x.array.constructor,y.array.constructor);assert(raw(x.array).equals(raw(y.array)),name);
        }
      }
      meshes++;verts+=b.attributes.position.count;a.dispose();b.dispose();
    }
  }
  assert.equal(meshes,roster.size*2);assert.equal(scalars,verts*7);assert.equal(before-after,verts*13);
  const digest=aSum.digest('hex');assert.equal(digest,bSum.digest('hex'));
  t.diagnostic(JSON.stringify({scope:'enumerated catalog, not simultaneous',geometries:meshes,vertices:verts,values:scalars,before,after,saved:before-after,logical:digest}));
});

test('real r187 skin bind, component-space output, weights and joint order are unchanged for idle, walk and run',t=>{
  const characters=read('src/characters/characters.js');
  const pose=new Function(cut(characters,'const TAU=Math.PI*2;','export function characterReach(').replace(/export /g,'')+';return {run:poseAvatar,names:jointNames,parents};')();
  const bind=new Function('T','group','mesh','model','jointNames','parents',cut(characters,'    const bones=[],rig={','    let poseIdentity=identity;')+'return {rig,bones};');
  const states=[{time:0,stride:0,walk:0,speed:0},{time:.92,stride:.17,walk:.58,speed:1.45},{time:2.7,stride:.58,walk:1,speed:1.65},{time:4.1,stride:.81,walk:.9,speed:3.1},{time:6,stride:.99,walk:1,speed:4.7}];
  let pairs=0;const digest=createHash('sha256');
  for(const look of [residentProfiles[6],residentProfiles[25],swimmerProfiles[1]]){
    const model=cartoonRig(look);
    for(const detail of [.59,.88]){
      const a=reference(look,model,detail),b=makeCartoonMesh(T,look,model,detail);
      const make=g=>{const group=new T.Group(),mesh=new T.SkinnedMesh(g,new T.MeshBasicMaterial());group.add(mesh);
        const obj=bind(T,group,mesh,model,pose.names,pose.parents);return {group,mesh,rig:obj.rig};};
      const before=make(a),after=make(b),v=new T.Vector3();
      assert.deepEqual(after.mesh.skeleton.bones.map(x=>x.name),before.mesh.skeleton.bones.map(x=>x.name));
      assert.deepEqual(after.mesh.bindMatrix.toArray(),before.mesh.bindMatrix.toArray());
      const words=q=>new Float64Array(q);
      for(const [phase,state] of states.entries()){
        const result=[];
        for(const {mesh,rig,group} of [before,after]){
          pose.run(rig,model,look.design*.713,state);group.position.set(.8,-.03,1.9);group.rotation.y=phase*.382;group.updateMatrixWorld(true);mesh.skeleton.update();
          const out=words(mesh.geometry.attributes.position.count*3);
          for(let i=0;i<out.length/3;i++){mesh.getVertexPosition(i,v);v.toArray(out,i*3);}
          result.push(raw(out));
        }
        assert(result[0].equals(result[1]));digest.update(result[0]);pairs+=a.attributes.position.count;
      }
      for(const {mesh} of [before,after]){mesh.skeleton.dispose();mesh.material.dispose();mesh.geometry.dispose();}
    }
  }
  t.diagnostic(JSON.stringify({NativeSkinPositionPairs:pairs,hash:digest.digest('hex')}));
});
