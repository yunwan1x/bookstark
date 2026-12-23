import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {geologySouthProfile} from '../src/landmarks/culture-park.js';

const source=readFileSync(new URL('../src/landmarks/culture-park.js',import.meta.url),'utf8');
const entry=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const pin=process.env.MZ_GEOLOGY_OLD_SOURCE;
const before=pin?readFileSync(pin,'utf8'):source;
const data=JSON.parse(readFileSync(new URL('../src/assets/culture-park.json',import.meta.url)));
const base=6.7333333333333, name='安徽省地质博物馆 · 石纹坡顶';
const expected=[[-596,-2683,2.4,15],[-560,-2683,2.1,18],[-537,-2684,5.7,20],
 [-520,-2684,12,21.4],[-502,-2684.5,12,23],[-494,-2684.5,2.4,23.7],[-462,-2685,4.6,26.5]];
const T={...Three,triangulate:flat=>Three.ShapeUtils.triangulateShape(
 Array.from({length:flat.length/2},(_,i)=>new Three.Vector2(flat[2*i],flat[2*i+1])),[]).flat()};
const V=(...a)=>new T.Vector3(...a);
const mat=name=>new T.MeshStandardMaterial({name,side:T.DoubleSide});
const mats=Object.fromEntries(['stone','glass','strata','metal','bronze'].map(k=>[k,mat(k)]));
const ground=(x,z)=>base+((x+522)*.002+(z+2720)*.004);
const get=(s,a,b)=>{const x=s.indexOf(a),y=s.indexOf(b,x+a.length);assert.ok(x>=0&&y>x);return s.slice(x,y);};
const near=(a,b,e=.00040)=>Math.abs(a-b)<e;
const plain=x=>JSON.parse(JSON.stringify(x));

function construct(code,intact,atlas=data){
 const scope=new T.Group(),draw=[];
 const consts=get(code,'const historyId','function texture(').replace('export const geologySouthProfile','const geologySouthProfile');
 const sheets=get(code,'function surfaces(','function pavementPaths(');
 const build=get(code,code.includes('function geologySouthFront(')?'function geologySouthFront(':'function museumExteriors(','\nexport function culturePark');
 const mock={printBoard:x=>x};
 const useFixture=code===source&&!intact;
 const produce=vm.runInNewContext(consts+sheets+build+
   (useFixture?'\ngeologySouthFront=()=>null;':'')+'\n(museumExteriors)',mock);
 produce({T},scope,atlas,new Proxy({},{get(_,id){return (...a)=>draw.push([id,...plain(a)]);}}),ground,mats);
 scope.updateMatrixWorld(true);
 const mesh=scope.children.filter(m=>m.name===name);
 const other=scope.children.filter(m=>m.name!==name).map(m=>[m.name,m.material.name,
   [...m.geometry.attributes.position.array],[...m.geometry.attributes.uv.array]]);
 const triangles=mesh.flatMap(m=>{
   const a=m.geometry.attributes.position,u=m.geometry.attributes.uv,d=[];
   for(let i=0;i<a.count;i+=3){
     const p=[],uv=[];
     for(let j=0;j<3;j++){p.push(V().fromBufferAttribute(a,i+j));uv.push([u.getX(i+j),u.getY(i+j)]);}
     d.push({p,uv,mat:m.material.name});
   }
   return d;
 });
 return {mesh,triangles,other,draw};
}
const A=construct(before,false),B=construct(source,true);
const originalRing=data.buildings['318703617'];
const tkey=t=>JSON.stringify([t.mat,t.p.map(p=>p.toArray()),t.uv]);
const oldKeys=new Set(A.triangles.map(tkey));
const newOnly=B.triangles.filter(t=>!oldKeys.has(tkey(t)));
function fits(p,a,b,e=.00032){
 const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
 const along=((p.x-a[0])*dx+(p.z-a[1])*dz)/len;
 const away=Math.abs((p.x-a[0])*dz-(p.z-a[1])*dx)/len;
 return away<e&&along>=-e&&along<=len+e;
}
const on=(m,i)=>m.triangles.filter(t=>t.p.every(p=>fits(p,originalRing[i],originalRing[i+1]))).map(tkey);
const facade=originalRing.slice(8,13);
function front(x){
 const i=Math.max(1,facade.findIndex(p=>p[0]>=x)),[a,z]=facade[i-1],[b,Z]=facade[i];
 return z+(Z-z)*(x-a)/(b-a);
}
function crest(x,z){return base+Math.max(13.3,Math.min(25.5,22.8-(z+2720)*.105+(x+523)*.033));}
function rayAt(px,py,model){
 // Actual A renderer size, head position and matrices (r6 baseline #01).
 const c=new T.PerspectiveCamera();
 c.matrixWorld.fromArray([.9750497122423387,0,.22198661819157564,0,-.030976704111793422,.9902159962126371,.13606147377926261,0,
   -.21981470027844538,-.1395431146442366,.9655098221648927,0,-504.5,7.8566666666666665,-2631.2,1]);
 c.projectionMatrix.fromArray([1.1275298470446398,0,0,0,0,1.8040477552714238,0,0,0,0,-1.0000581412250356,-1,0,0,-.500014535306259,0]);
 c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
 const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(px/1021*2-1,1-py/638*2),c);
 return ray.intersectObjects(model.mesh)[0];
}

test('only the four approved south edges are replaced, preserving the other 13 faces, roof, museum and original canopy/doors',()=>{
 assert.equal(A.mesh.length,3);assert.equal(B.mesh.length,3);
 assert.deepEqual(A.mesh.map(m=>m.geometry.attributes.position.count),[60,60,102]);
 for(const i of [0,1,2,3,4,5,6,7,12,13,14,15,16]){
   assert.ok(on(A,i).length>0);assert.deepEqual(on(B,i),on(A,i),'unchanged side '+i);
 }
 assert.deepEqual(A.other,B.other,'all original roof and history meshes');
 assert.deepEqual(A.draw,B.draw,'old door structure, portal sign, canopy and other kit registrations');
 assert.ok(A.draw.some(([method,x,,z])=>method==='box'&&x===-492&&near(z,-2682.8)));
 assert.ok(A.draw.some(([method,x,,z])=>method==='face'&&x===-492&&near(z,-2684.03)));
 for(const m of B.mesh){
   assert.equal(m.receiveShadow,true);
   assert.equal(m.material.transparent,false);assert.equal(m.material.opacity,1);assert.equal(m.material.depthWrite,true);
   assert.equal(m.material,mats[m.material.name]);
 }
 const changed=plain(data);
 changed.buildings['318703617'][10][1]+=.035;
 assert.deepEqual(construct(source,true,changed).triangles.map(tkey),construct(before,false,changed).triangles.map(tkey),
   'an unrecognized future footprint falls back to the prior complete walls');
});
test('the real NGe keeps its original south profile and all its geometry, not a new or shifted extra building',()=>{
 assert.deepEqual(geologySouthProfile,expected);
 const n=get(entry,'function NGe(','function FGe(');
 assert.match(n,/,S=geologySouthProfile;b\(x/);
 const pin=process.env.MZ_GEOLOGY_OLD_CORE;
 if(pin){
   const previously=get(readFileSync(pin,'utf8'),'function NGe(','function FGe(');
   assert.equal(n.replace('S=geologySouthProfile','S='+JSON.stringify(expected)),previously);
 }
});
test('actual rebuilt south section closes at its old roof and corners, with bounded recess, no degenerate faces and continuous UVs',()=>{
 assert.ok(newOnly.length>45&&newOnly.length<150);
 const pointsByUV=new Map();
 let above=0,low=0,deep=0;
 const pts=newOnly.flatMap(t=>t.p);
 for(const row of newOnly){
   const {p:[a,b,c],uv,mat}=row;
   assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).length()>1e-5,'finite nonzero triangle');
   for(const [i,v] of row.p.entries()){
     assert.ok(v.x>=-594.401&&v.x<=-466.699);
     const z=front(v.x),delta=z-v.z;
     assert.ok(delta>=-.0003&&delta<=1.8003);
     assert.ok(v.y<=crest(v.x,z)+.0003);
     if(v.y<base+2.30-.0001){low++;assert.ok(Math.abs(delta)<.0003,'walking-height face does not recede');}
     if(near(v.y,crest(v.x,z)))above++;
     if(delta>1.77)deep++;
     const k=JSON.stringify([mat,...v.toArray()]);
     if(pointsByUV.has(k))assert.deepEqual(uv[i],pointsByUV.get(k),'coincident material vertices share UV');
     else pointsByUV.set(k,uv[i]);
   }
 }
 assert.ok(above>=20&&low>20&&deep>=10);
 // Shell and soffit can use different subdivision counts. At every soffit
 // vertex along the original exposed lip, the actual Float32 meshes must meet.
 const onFront=p=>near(p.z,front(p.x));
 const onCrest=p=>near(p.y,crest(p.x,front(p.x)));
 const shellRim=newOnly.filter(t=>t.mat==='strata'&&t.p.every(onFront))
   .map(t=>t.p.filter(p=>!onCrest(p))).filter(e=>e.length===2);
 const seam=newOnly.filter(t=>t.mat==='strata'&&!t.p.every(onFront))
   .flatMap(t=>t.p.filter(onFront));
 assert.ok(seam.length>10);
 const maxGap=Math.max(...seam.map(p=>Math.min(...shellRim.map(([a,b])=>{
   const v=b.clone().sub(a);
   return p.distanceTo(a.clone().addScaledVector(v,Math.max(0,Math.min(1,p.clone().sub(a).dot(v)/v.lengthSq()))));
 }))));
 assert.ok(maxGap<.00035,'actual strip joints within one world-coordinate float step: '+maxGap);
 for(const [x,z] of [facade[0],facade.at(-1)]){
   assert.ok(pts.some(p=>near(p.x,x)&&near(p.z,z)&&near(p.y,base-.135)));
   assert.ok(pts.some(p=>near(p.x,x)&&near(p.z,z)&&near(p.y,crest(x,z))));
 }
 console.log(JSON.stringify({oldLocalTriangles:A.triangles.length,newLocalTriangles:B.triangles.length,
   shapedSouthTriangles:newOnly.length,drawMeshes:A.mesh.length,distinctNewUvs:pointsByUV.size,
   topVertices:above,seamSamples:seam.length,maxGap}));
});
test('original measured angle sees the stone rim and recess above the existing portal, not an extra horizontal mask',()=>{
 const old=rayAt(560,292,A),rim=rayAt(560,292,B), pane=rayAt(431,326,B),originalPane=rayAt(431,326,A);
 assert.equal(old.object.material.name,'glass');
 assert.equal(rim.object.material.name,'strata');assert.ok(near(rim.point.y,base+12,.005));
 assert.equal(pane.object.material.name,'glass');assert.ok(originalPane.point.z-pane.point.z>1.76);
 const topA=rayAt(480,243,A),topB=rayAt(480,243,B);
 assert.ok(topA.point.distanceTo(topB.point)<.00027,'original crest-side front plane');
 for(const x of [-580,-548,-525,-507,-492,-480,-475,-473,-467]){
   const r=new T.Raycaster(V(x,base+1.8,-2680),V(0,0,-1));
   const a=r.intersectObjects(A.mesh)[0],b=r.intersectObjects(B.mesh)[0];
   assert.ok(a&&b&&near(a.point.z,b.point.z),'walk-height old exact blocking visual footprint '+x);
 }
});
