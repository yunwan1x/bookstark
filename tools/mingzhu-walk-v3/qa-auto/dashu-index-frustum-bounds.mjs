import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';
import * as candidate from '../src/landmarks/parks/dashu-terrain.js';
const mod=new URL('../src/landmarks/parks/dashu-terrain.js',import.meta.url);
const load=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const map=JSON.parse(load('../src/assets/dashu-map.json'));
map.zoo=JSON.parse(load('../src/assets/zoo-map.json'));
const previous=process.env.MZ_DASHU_BOUNDS_BASE;
const baseline=previous&&(await import('data:text/javascript;base64,'+Buffer.from(
  readFileSync(previous,'utf8').replace(/from '([.][^']+)'/g,(_,p)=>"from '"+new URL(p,mod).href+"'")
).toString('base64')));
function terrain(module){
  const trace=[],wrap=new Map();
  const classes=new Set(['PlaneGeometry','Mesh','MeshStandardMaterial','CanvasTexture']);
  const T=new Proxy({...THREE},{get(o,k){
    if(!classes.has(k))return o[k];
    if(!wrap.has(k))wrap.set(k,new Proxy(o[k],{construct(fn,args,self){
      trace.push(k);return Reflect.construct(fn,args,self);
    }}));return wrap.get(k);
  }});
  class Canvas {
    getContext(){return new Proxy({},{get:(o,k)=>o[k]??(()=>{})});}
  }
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{value:{createElement:()=>new Canvas()},configurable:true});
  try{
    module.configureDashuGround(map);
    const ground=(x,z)=>module.dashuGround(x,z,0),scene=new THREE.Scene();
    module.dashuSurvey(T,scene,ground);
    scene.updateMatrixWorld(true);
    return {scene,meshes:scene.children,trace,ground};
  }finally{if(doc)Object.defineProperty(globalThis,'document',doc);else delete globalThis.document;}
}
const {scene,meshes,trace,ground}=terrain(candidate);
const A=baseline&&terrain(baseline);
const matrix=new THREE.Matrix4(),point=new THREE.Vector3();
function camera(x,z,yaw,{far=2.25/.00132,height=1.13,pitch=-.02,near=.25,aspect=700/440}={}){
  const c=new THREE.PerspectiveCamera(58,aspect,near,far);
  c.position.set(x,ground(x,z)+height,z);
  c.lookAt(x+16*Math.sin(yaw),c.position.y+Math.tan(pitch)*16,z+16*Math.cos(yaw));
  c.updateMatrixWorld();return c;
}
const frustum=c=>new THREE.Frustum().setFromProjectionMatrix(matrix.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse),c.coordinateSystem,c.reversedDepth);
const updated=(obj,f)=>obj.intersectsFrustum(f);
function points(mesh){
  const position=mesh.geometry.attributes.position,index=mesh.geometry.index;
  return [...new Set(index.array)].map(i=>new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
}
const used=meshes.map(points);

// The game embeds a Three renderer whose mesh cull hook is called for main and shadow cameras.
// The repository's stock Three math and raycast are enough to exercise the site's same hook here.
const engine=load('../src/core/game.js.in');
assert.ok(engine.includes('intersectsFrustum(e){return e.intersectsObject(this)}'));
assert.ok(engine.includes('e.frustumCulled||e.intersectsFrustum(i)')&&engine.includes('e.boundingSphere===void 0?(i.boundingSphere'));
assert.ok(engine.includes('n.castShadow||n.receiveShadow&&c===3')&&engine.includes('n.frustumCulled||n.intersectsFrustum(r)'));
assert.ok(engine.includes('v7.shadowMap.type=1')&&engine.includes('v7.shadowMap.autoUpdate=!1'));

test('only eight original meshes get a local cull hook; original geometry sort ball and shadow flags are untouched',()=>{
  assert.equal(THREE.REVISION,'185');assert.equal(meshes.length,8);
  for(const m of meshes){
    assert.equal(m.parent,scene);
    assert.equal(Object.hasOwn(m,'intersectsFrustum'),true);
    assert.equal(Object.hasOwn(m,'boundingSphere'),false);
    assert.equal(m.geometry.boundingSphere,null); // native Three still owns its lazy sort / raycast ball
    assert.equal(m.castShadow,false);assert.equal(m.receiveShadow,true);
    assert.equal(m.material.transparent,false);
    assert.equal(m.material.depthTest,true);assert.equal(m.material.depthWrite,true);
    assert.equal(m.material.displacementMap,null);assert.equal(m.renderOrder,-30);
    assert.equal(m.material,meshes[0].material);
    assert.equal(m.geometry.index.count%3,0);
    assert.equal(m.geometry.morphAttributes.position,undefined);
    assert.equal(m.isSkinnedMesh,undefined);
  }
  assert.equal(Object.hasOwn(new THREE.Mesh(),'intersectsFrustum'),false);
  assert.deepEqual(trace,['CanvasTexture','MeshStandardMaterial',...Array.from({length:8},()=>['PlaneGeometry','Mesh']).flat()]);
});

test('indexed spheres include every actual vertex with the promised epsilon, including translated and scaled mesh coordinates',()=>{
  let captured;
  // Do not inspect the closure: observe the ball handed to the actual Frustum method contract.
  const spy={intersectsSphere(s){captured=s.clone();return true;},intersectsObject(){return true;}};
  for(const [i,m] of meshes.entries()){
    assert.ok(updated(m,spy));
    assert.ok(used[i].every(v=>captured.radius-v.distanceTo(captured.center)>=.019999));
    m.position.set(108,60,-22);m.scale.set(1.2,.95,1.45);m.rotation.set(.21,.07,-.04);m.updateMatrixWorld(true);
    assert.ok(updated(m,spy));
    assert.ok(points(m).every(v=>v.distanceTo(captured.center)<captured.radius));
    m.position.set(0,0,0);m.scale.set(1,1,1);m.rotation.set(0,0,0);m.updateMatrixWorld(true);
  }
});

test('native camera, frustum array, orthographic light and far/near terrain seams can reject only unviewable triangles',()=>{
  // Every vertex of every triangle in a rejected strip must lie outside one and the same frustum half-space.
  // This excludes even triangles crossing the field of view with no individual vertex inside it.
  function compare(f){
    let removed=0;
    for(const [i,m] of meshes.entries()){
      const old=f.intersectsObject(m),visible=updated(m,f);
      assert.ok(!visible||old,'never adds something outside the original test');
      if(old&&!visible){
        assert.ok(f.planes.some(plane=>used[i].every(v=>plane.distanceToPoint(v)<0)),`maybe discards a referenced triangle in strip ${i}`);
        removed+=m.geometry.index.count/3;
      }
    }
    return removed;
  }
  const line=pathLine(map.trails['1528058084:0'][3]),branch=pathLine(map.trails['1528058096:0'][3]);
  const samples=[line.at(293),branch.at(4),branch.at(32),line.at(302),map.overlooks[0].concat(1.07),[-3650,-7008,-.10],[-3600,-7007.99,Math.PI/2],[-3550,-6303.99,-.16],[-4010,-5600.01,Math.PI],[-5000,-8239,0],[145,-180,.20]];
  let count=0,removed=0;
  for(const [x,z,yaw]of samples)for(const pitch of [-.42,-.02,.22])for(const h of [1.13,75,380])for(const far of [1500,2.25/.00132,3258,8600]){
    removed+=compare(frustum(camera(x,z,yaw,{pitch,height:h,far,near:h>100?12:.25})));count++;
  }
  assert.ok(removed>0);assert.equal(count,396);
  const c=branch.at(8);
  const left=camera(c[0]-.1,c[1],c[2]),right=camera(c[0]+.1,c[1],c[2]+Math.PI);
  const f0=frustum(left),f1=frustum(right),array=new THREE.FrustumArray().setFromArrayCamera(new THREE.ArrayCamera([left,right]));
  for(const [i,m] of meshes.entries()){
    assert.ok(updated(m,array)||[f0,f1].every(f=>f.planes.some(plane=>used[i].every(v=>plane.distanceToPoint(v)<0))));
    assert.ok(!updated(m,f0)&&!updated(m,f1)||updated(m,array));
  }
  const light=new THREE.OrthographicCamera(-78,78,78,-78,2,360);
  light.position.set(c[0]-62,ground(c[0],c[1])+122,c[1]+84);light.lookAt(c[0],ground(c[0],c[1]),c[1]);light.updateMatrixWorld();
  compare(frustum(light));
  const reflection=camera(c[0],c[1],c[2],{height:-2.5,pitch:.18,far:544});
  compare(frustum(reflection));
  console.log('cull checks',count,'views + native ArrayCamera / light / lower auxiliary camera');
});

test('all seven exact DEM strip edges and 20 mm offsets retain the same positive terrain hits and visibility',()=>{
  const [,z0,step,,depth]=map.heights,rowsPerStrip=Math.ceil((depth-1)/8);
  const seams=Array.from({length:7},(_,i)=>z0+(i+1)*rowsPerStrip*step);
  const ordinaryFov=58;
  assert.equal(seams.length,meshes.length-1);
  let totalViews=0;
  for(const [i,z] of seams.entries()){
    // Use actual vertices referenced by both adjacent strips, not the unused sheet dimensions.
    const shared=used[i].filter(v=>v.z===z).map(v=>v.x).filter(x=>used[i+1].some(v=>v.x===x&&v.z===z)).sort((a,b)=>a-b);
    const joined=shared.filter((x,j)=>shared[j+1]===x+step);
    assert.ok(joined.length>2,`DEM seam ${z} has no common segment`);
    const x=joined[Math.floor(joined.length/2)]+step*.241;
    const sides=new Set();
    for(const dz of [-.02,0,.02]){
      const zView=z+dz,g=ground(x,zView);
      const ray=new THREE.Raycaster(new THREE.Vector3(x,g+2,zView),new THREE.Vector3(0,-1,0),0,5);
      const hits=ray.intersectObjects(meshes,false);
      assert.ok(hits.length>0,`hole at the adjacent strips ${z} offset ${dz}`);
      const at=meshes.indexOf(hits[0].object);
      assert.ok(at===i||at===i+1);
      sides.add(at);
      if(A){
        const old=ray.intersectObjects(A.meshes,false);
        assert.deepEqual(hits.map(h=>[meshes.indexOf(h.object),h.faceIndex,h.distance]),
          old.map(h=>[A.meshes.indexOf(h.object),h.faceIndex,h.distance]));
      }
      for(const yaw of [-.012,0,.012,Math.PI-.012,Math.PI+.012])for(const [near,far]of [[.25,1.73],[.25,2.7],[12,8600]]){
        // Close first-person and high map/overlook projection both use the native cull hook.
        const c=camera(x,zView,yaw,{near,far,height:near===12?380:1.13,pitch:-Math.PI/2+.027});
        assert.equal(c.fov,ordinaryFov);
        const f=frustum(c);totalViews++;
        assert.ok(updated(meshes[i],f)&&updated(meshes[i+1],f),`lost drawing immediately adjacent to seam ${z}`);
      }
    }
    assert.deepEqual([...sides].sort(),[i,i+1],`no positive ground hit on both sides of ${z}`);
  }
  assert.equal(totalViews,315);
  console.log('exact surveyed seams',seams.join(', '),totalViews,'close/high camera checks plus vertical old/new rays');
});

test('ordinary old L poses and original W/S travel line keep the collision height and supply a non-FPS count',()=>{
  const main=pathLine(map.trails['1528058084:0'][3]),east=pathLine(map.trails['1528058096:0'][3]);
  const put=load('../src/core/integration.js');
  assert.ok(put.includes('function __mzCheckDriveStep(')&&put.includes('dashuPark(ctx,U,dashuMap,K,'));
  const published=load('../src/landmarks/parks/dashu-park.js');
  assert.ok(published.includes('dashuShufeng:')&&published.includes("trails.get('1528058084:0').path.at(293)"));
  for(const route of [Array.from({length:26},(_,i)=>main.at(293+i*.225)),Array.from({length:77},(_,i)=>east.at(i*.46))]){
    for(const poses of [route,[...route].reverse()])for(const [x,z] of poses){
      assert.ok(!candidate.dashuPondAt(x,z));assert.ok(Number.isFinite(ground(x,z)));
      if(A){assert.equal(ground(x,z),A.ground(x,z));assert.equal(candidate.dashuUnderlay(x,z,ground(x,z)),baseline.dashuUnderlay(x,z,A.ground(x,z)));}
    }
  }
  function counts(c){const f=frustum(c);return [f.intersectsObject.bind(f),m=>updated(m,f)].map(visible=>meshes.filter(visible).reduce((n,m)=>n+m.geometry.index.count/3,0));}
  const start=counts(camera(...main.at(293))),turn=counts(camera(...east.at(4))),far=counts(camera(145,-180,.20));
  assert.deepEqual(start,[39176,32136]);assert.deepEqual(turn,[39176,30364]);assert.deepEqual(far,[0,0]);
  console.log('terrain triangle submission only',JSON.stringify({start,turn,far}));
});

test('actual old source and new produce bit-identical vertices, colors, indices, ray hits and sort keys',
 {skip:!A&&'set MZ_DASHU_BOUNDS_BASE to the verified original source'},()=>{
  assert.deepEqual(trace,A.trace);
  for(const [i,m] of meshes.entries()){
    const old=A.meshes[i];
    assert.deepEqual(Object.keys(m.geometry.attributes),Object.keys(old.geometry.attributes));
    for(const k of Object.keys(m.geometry.attributes)){
      const next=m.geometry.attributes[k].array,prev=old.geometry.attributes[k].array;
      assert.ok(Buffer.from(next.buffer,next.byteOffset,next.byteLength).equals(Buffer.from(prev.buffer,prev.byteOffset,prev.byteLength)),k);
    }
    assert.deepEqual(m.geometry.index.array,old.geometry.index.array);
    assert.deepEqual(m.geometry.drawRange,old.geometry.drawRange);
    assert.deepEqual(m.geometry.groups,old.geometry.groups);
    m.geometry.computeBoundingSphere();old.geometry.computeBoundingSphere();
    assert.deepEqual(m.geometry.boundingSphere,old.geometry.boundingSphere);
    assert.equal(m.raycast,old.raycast);
    assert.equal(m.frustumCulled,old.frustumCulled);
    assert.equal(m.material.type,old.material.type);
    assert.deepEqual(m.material.defines,old.material.defines);
    assert.deepEqual(m.material.map.image.width,old.material.map.image.width);
    assert.deepEqual(m.material.map.image.height,old.material.map.image.height);
    for(const k of ['visible','opacity','side','alphaTest','transparent','depthTest','depthWrite','depthFunc','roughness','bumpScale'])assert.equal(m.material[k],old.material[k],k);
    assert.equal(m.castShadow,old.castShadow);assert.equal(m.receiveShadow,old.receiveShadow);
    assert.deepEqual(m.matrixWorld.elements,old.matrixWorld.elements);
  }
  const hits=(from,ray)=>ray.intersectObjects(from.meshes,false).map(h=>[h.distance,h.faceIndex,h.face?.normal.toArray(),h.point.toArray()]);
  let positives=0,misses=0;
  for(const [x,z] of [[-3390,-6496],[-3355,-6504],[-3650,-7008],[-3650,-7008.002],[-3650,-7007.998],[-4802,-6617],[-3450,-6304],[-4004,-5600],[-4004,-5600.001],[-4004,-5599.999],[-6080,-7890],[145,-180]]){
    const at=ground(x,z),r=new THREE.Raycaster(new THREE.Vector3(x,at+120,z),new THREE.Vector3(0,-1,0),0,300);
    const o=hits(A,r);assert.deepEqual(hits({meshes},r),o);
    if(o.length)positives++;else misses++;
  }
  assert.ok(positives>=7&&misses>=1);
});
