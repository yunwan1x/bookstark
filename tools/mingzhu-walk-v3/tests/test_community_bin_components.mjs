// Actual Three scene geometry and owner registration for all surveyed community scenes.
// Canvas is an operation recorder; a placeholder bike group isolates the unchanged GLB loader.
// MZ_COMMUNITY_BIN_BASE additionally compares the exact accepted source, if available.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {communitySites} from '../src/world/community-sites.js';
import {furnishStreet} from '../src/world/community-street.js';

const hash=value=>createHash('sha256').update(value).digest('hex');
const bytes=({array:a})=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const noop=()=>{};
globalThis.document={createElement(){
  const ops=[],ctx=new Proxy({createLinearGradient:(...a)=>(ops.push(['linear',...a]),{addColorStop:(...v)=>ops.push(['stop',...v])}),
    createRadialGradient:(...a)=>(ops.push(['radial',...a]),{addColorStop:(...v)=>ops.push(['stop',...v])}),
    measureText:s=>({width:25*String(s).length})},{get:(o,k)=>o[k]??((...a)=>ops.push([k,...a])),set:(o,k,v)=>(ops.push([k,v]),o[k]=v,true)});
  return {ops,getContext:()=>ctx};
}};
globalThis.matchMedia=()=>({matches:false});
globalThis.Image=class {};
globalThis.Path2D=class {constructor(d){this.d=d;}};
const tool=fileURLToPath(new URL('../',import.meta.url));
const rev=process.env.MZ_COMMUNITY_BIN_BASE;
const data=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64');
const load=(src,url,overrides={})=>import(data(src.replace(/from '([.][^']+)'/g,(_,s)=>'from '+JSON.stringify(overrides[s]??new URL(s,url).href))));
const ownerFile='src/world/neighborhoods.js',ownerURL=new URL('../'+ownerFile,import.meta.url);
const ownerSrc=readFileSync(ownerURL,'utf8');
// Vehicle GLB functions are not used for owner registration. The decoder is generated during release.
const notLoaded=data('const stop=()=>{throw Error("unexpected vehicle model load")};export const carPlateMounts={},finishVehicleMaterial=stop,fitBody=stop,releaseBody=stop;');
const {createNeighborhoods}=await load(ownerSrc,ownerURL,{'../core/models.js':notLoaded});
const asset=new T.Group(),bike=new T.Group();bike.name='prop_bike';asset.add(bike);
const grade=(x,z)=>x*.002-z*.0013,flat=()=>0;
function fixture(ground){
  const hits=[],calls=[],scene=new T.Scene(),loadModel=async key=>{calls.push(key);return asset;};
  const world=createNeighborhoods({T,scene,ground,register:(...a)=>hits.push(a),loadModel,
    makePerson:()=>{throw Error('unexpected actor load');},makePlate:noop,glow:new T.Texture(),treeCover:{add(){}},
    touchesWalker:()=>false,touchesCar:()=>false,blockedByTraffic:()=>false,roaming:{},roadHeight:()=>0});
  return {world,hits,loadModel,calls};
}
function snap(f){
  const out=[];
  f.group.traverse(o=>{
    const row={type:o.type,name:o.name,position:o.position.toArray(),rotation:o.rotation.toArray(),scale:o.scale.toArray(),visible:o.visible,
      cast:o.castShadow,receive:o.receiveShadow,order:o.renderOrder};
    if(o.geometry){const g=o.geometry;row.geometry=[g.type,g.index&&hash(bytes(g.index)),Object.entries(g.attributes).map(([k,a])=>[k,hash(bytes(a))])];}
    if(o.material){const m=o.material;row.material=[m.type,m.color.toArray(),m.roughness,m.metalness,m.transparent,m.opacity,m.depthWrite,m.alphaTest,
      m.map&&[m.map.colorSpace,m.map.image?.width,m.map.image?.height,m.map.image?.ops&&hash(JSON.stringify(m.map.image.ops))]];}
    if(o.isInstancedMesh){row.count=o.count;row.instances=[hash(bytes(o.instanceMatrix)),hash(bytes(o.instanceColor))];}
    out.push(row);
  });
  return [f.seatX,f.seatZ,f.carX,f.lamp,out];
}
const near=(a,b)=>Math.abs(a-b)<1e-5;
function binMatrices(f,s,materials){
  const m=f.group.children.find(o=>o.isInstancedMesh&&o.geometry===materials.unit&&o.material===materials.shape);
  assert.ok(m);const result=new T.Matrix4(),c=new T.Color(),p=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3();
  const x=-s.width/2-3.32,z=(s.index%2?5.45:6.25)+1.76,g=s.ground(x,z)-s.ground(0,0),matches=[];
  for(let i=0;i<m.count;i++){
    m.getMatrixAt(i,result);result.decompose(p,q,scale);m.getColorAt(i,c);
    if(near(p.x,x)&&near(p.z,z)&&[.62,.994].some(y=>near(p.y,g+y)))
      matches.push([i,p.toArray(),scale.toArray(),c.toArray()]);
  }
  assert.equal(matches.length,2);assert.equal(matches[1][0],matches[0][0]+1);
  for(const [i,[h,w,H,d,paint]] of [[.62,.46,.78,.47,'#404b48'],[.994,.52,.08,.52,'#74786b']].entries()){
    const [idx,pos,size,col]=matches[i];
    assert.ok(pos.every((v,k)=>near(v,[x,h+g,z][k])));assert.ok(size.every((v,k)=>near(v,[w,H,d][k])));
    assert.ok(col.every((v,k)=>near(v,new T.Color(paint).toArray()[k])));
    if(i===1){ // Six original wood trims and the independent mouth follow the shared lid.
      const frame=m.instanceMatrix.array.slice((idx+1)*16,(idx+8)*16);
      assert.equal(frame.length,7*16);
      for(let j=0;j<6;j++){
        m.getMatrixAt(idx+1+j,result);result.decompose(p,q,scale);
        assert.ok(near(p.x,x+.234)&&near(p.z,z-.20+j*.08));
        assert.ok(near(scale.x,.023)&&near(scale.y,.58)&&near(scale.z,.048));
      }
      m.getMatrixAt(idx+7,result);result.decompose(p,q,scale);
      assert.ok(near(p.x,x+.241)&&near(p.z,z)&&near(scale.x,.03)&&near(scale.y,.12)&&near(scale.z,.27));
    }
  }
}
function verifyOwner(f){
  assert.equal(f.world.sites.length,65);assert.equal(f.world.sites.filter(s=>s.signal).length,9);
  assert.equal(Object.keys(f.world.spots).length,65);
  for(const [i,s] of f.world.sites.entries()){
    assert.deepEqual([s.name,s.x,s.z,s.yaw,s.width,s.signal],communitySites[i].slice(0,6));
    const [x,z]=s.world(-s.width/2-3.32,(i%2?5.45:6.25)+1.76);
    assert.equal(f.hits.filter(r=>r[0]===x&&r[1]===z&&r[2]===.25&&r[3]===.25&&r[4]===.91&&r[5]===0&&r[6]===s.yaw).length,1);
    assert.deepEqual(f.world.spots['community'+i],[...s.world(-s.width/2-1.62,-10.7),s.yaw+.32]);
  }
}
const accepted=rev&&execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/src/world/community-street.js'],{cwd:tool,encoding:'utf8'});
const old=accepted&&(await load(accepted,new URL('../src/world/community-street.js',import.meta.url))).furnishStreet;
if(rev)assert.equal(execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+ownerFile],{cwd:tool,encoding:'utf8'}),ownerSrc);
const reference={flat:'f20954a7d70cfb7ce4cf601698dd4b2bb4b46925cbbad982a395c2dc86657619',
  grade:'87b70e0657d2aafa4d2d497d4729ca91c905008b36d001be6c0ac85bbd9b8a2c'};
for(const [name,ground] of [['flat',flat],['grade',grade]])test('all 65 community scenes on '+name+': unchanged bin shell, trim, mouth, collision, matrices and lamp/seat/board state',async()=>{
  const f=fixture(ground);verifyOwner(f);
  const digest=createHash('sha256');
  for(const s of f.world.sites){
    const current=furnishStreet(T,s,f.world.materials,f.loadModel);
    await Promise.resolve();
    binMatrices(current,s,f.world.materials);
    const snapshots=[];
    for(const [phase,night] of [[{vehicle:'red',remaining:17,walk:true},false],[{vehicle:'green',remaining:8,walk:false},true]]){
      current.lights(phase,night);snapshots.push(snap(current));
    }
    if(old){
      const before=old(T,s,f.world.materials,f.loadModel);
      await Promise.resolve();
      for(const [i,[phase,night]] of [[{vehicle:'red',remaining:17,walk:true},false],[{vehicle:'green',remaining:8,walk:false},true]].entries()){
        before.lights(phase,night);assert.deepEqual(snap(before),snapshots[i],s.name);
      }
    }
    digest.update(JSON.stringify(snapshots));
  }
  assert.equal(digest.digest('hex'),reference[name]);
  assert.deepEqual(f.calls,Array(33*(old?2:1)).fill('street-props'));
});
