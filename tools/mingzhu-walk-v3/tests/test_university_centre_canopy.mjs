import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

// Local photo-based appearance only. Actual QSe, q, kbt and Three instance
// transforms, not an independent reimplementation of the roof.
const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const oldSlats='for(let[e,t,r]of[[148,141,149],[149,140,151],[150,139,153],[151,139,155],[152,138.5,156],[153,138,157],[154,138.4,158],[155,138.6,157.8],[156,138.7,157.6],[157,138.9,157.2],[158,139,157],[159,140,156],[160,141,155],[161,142,154],[162,145,150]])n(TC([t,e]),TC([r,e]),3.76,.065,.13,14079684);';
const mark='// Open louvres and crossed white accents fitted to the existing convex rim.';
const end='for(let n of[[143,149],[155,154],[144,160]])';
function extract(text,a,b){const i=text.indexOf(a),j=text.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return text.slice(i,j);}
const candidateBlock=extract(source,mark,end);
const Btext=process.env.MZ_CENTRE_GAME?readFileSync(process.env.MZ_CENTRE_GAME,'utf8'):source;
const Atext=process.env.MZ_CENTRE_OLD_ZIP?
 execFileSync('unzip',['-p',process.env.MZ_CENTRE_OLD_ZIP,'game.js'],{encoding:'utf8',maxBuffer:20*1024*1024}):source.replace(candidateBlock,oldSlats);
const section=t=>extract(t,'var TC=','var AC=');
assert.ok(section(Atext).includes(oldSlats));
assert.equal(section(Btext).replace(candidateBlock,oldSlats),section(Atext),'all surrounding owner code exactly unchanged');
const plain=v=>JSON.parse(JSON.stringify(v));
const changed=a=>a[1]===3.76&&(a[6]===14079684||a[6]===14276807&&a[4]<.12);

function build(text,K){
 const nativeRandom=Math.random;let seed=17403,randoms=0;
 Math.random=()=>{randoms++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try {
  const O7=new T.BoxGeometry(1,1,1),j7=new T.Object3D(),M7=new Map(),U=new T.Group(),W=new Map();
  const {x:S7,z:C7}=vm.runInNewContext(extract(text,'var Uz=62.6-127.9','var Jz=')+
    '\nconst s=qz(145,-206);({x:s[0],z:s[1]})',{Math});
  const args=[],collisions=[],floor=[],courtMarks=[],courtType=[];
  const ctx={Math,O7,j7,M7,K,U,W,S7,C7,P:T.Color,ri:T.InstancedMesh,Oa:T.MeshLambertMaterial,
   oufengCArch:{},Dbt:{},Wd:{},__mzTHREE:T};
  const f=vm.runInNewContext([
    extract(text,'function Rs(','function aae('),
    extract(text,'function Zg(','function npe('),
    extract(text,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','var R7=713'),
    section(text),
    '({QSe,YSe,JSe,qSe,q,kbt,ZSe,USe,rim:EC(ZSe),XSe})'
   ].join('\n'),ctx);
  const q=(...a)=>{args.push(a);f.q(...a);};
  // Same original call order and basketball hardware. Court/path producers
  // are invoked to compare real arguments independently of their rasterizer.
  f.qSe((...a)=>floor.push(plain(a)));
  f.JSe((...a)=>floor.push(plain(a)),(...a)=>courtMarks.push(plain(a)),(...[type,points])=>courtType.push(plain([type,points])));
  f.YSe(q,collisions);f.QSe(q,collisions);
  const batchInfo=[...M7.values()].map(b=>({anchor:[b.x,b.z],detail:b.detail,tile:[b.gx,b.gz],count:b.items.length,geometry:b.g===O7}));
  assert.equal(batchInfo.length,1,'existing production same tile and geometry batch');
  const before=randoms;f.kbt();
  assert.equal(M7.size,0);assert.equal(U.children.length,1);assert.equal(W.size,1);
  const mesh=U.children[0];
  assert.ok(mesh.isInstancedMesh&&mesh.geometry===O7&&mesh.material.isMeshLambertMaterial);
  assert.equal(mesh.count,args.length);assert.ok(mesh.instanceColor);
  assert.equal(mesh.material.transparent,false);assert.equal(mesh.material.depthWrite,true);
  assert.equal(mesh.material.depthTest,true);
  assert.equal(mesh.matrixAutoUpdate,false);
  assert.equal(mesh.userData.facadeDetail,false);
  const observed=[],trim=[],v=new T.Vector3(),m=new T.Matrix4(),c=new T.Color();
  let minInside=Infinity,roofArea=0;
  const rim=plain(f.rim),ringArea=Math.abs(rim.slice(1).reduce((sum,[x,z],i)=>sum+rim[i][0]*z-rim[i][1]*x,0))/2;
  for(let i=0;i<mesh.count;i++){
   const a=args[i];mesh.getMatrixAt(i,m);mesh.getColorAt(i,c);
   const entry={matrix:m.toArray(),color:c.toArray()};
   const [x,y,z,length,height,width,colour,angle=0]=a;
   if(!changed(a)){observed.push(entry);continue;}
   const top=mesh.geometry.attributes.position;
   for(let k=0;k<top.count;k++){
    v.fromBufferAttribute(top,k).applyMatrix4(m);
    if(text===Btext){
     for(let j=1;j<rim.length;j++){
      const [px,pz]=rim[j-1],ex=rim[j][0]-px,ez=rim[j][1]-pz;
      const distance=(ex*(v.z-pz)-ez*(v.x-px))/Math.hypot(ex,ez);
      minInside=Math.min(minInside,distance);
      assert.ok(distance>=-.0002,'every actual Float32 transformed slat/rib vertex remains in original convex rim');
     }
     assert.ok(v.y-K(x,z)>=3.70-.0002&&v.y-K(x,z)<=3.82+.0002,'native original roof vertical band relative to original ground convention');
    }
   }
   roofArea+=length*width;
   // Actual instanced matrix chord centre line in the XZ plane.
   const p=new T.Vector3(-.5,0,0).applyMatrix4(m),q=new T.Vector3(.5,0,0).applyMatrix4(m);
   trim.push({line:[[p.x,p.z],[q.x,q.z]],length,height,width,colour,angle});
  }
  return {observed,trim,collisions:plain(collisions),floor,courtMarks,courtType,rim,anchor:plain(W.get(mesh)),batchInfo,
    player:plain(f.USe),fence:plain(f.XSe),count:mesh.count,draws:U.children.length,instanceBytes:mesh.instanceMatrix.array.byteLength+mesh.instanceColor.array.byteLength,
    material:{type:mesh.material.type,color:mesh.material.color.toArray(),side:mesh.material.side,castShadow:mesh.castShadow,receiveShadow:mesh.receiveShadow},
    randoms,batchRng:randoms-before,minInside,roofArea,ringArea};
 }finally{Math.random=nativeRandom;}
}
function intersects(a,b){
 const [p,q]=a,[r,s]=b,d=[q[0]-p[0],q[1]-p[1]],e=[s[0]-r[0],s[1]-r[1]];
 const x=r[0]-p[0],z=r[1]-p[1],det=d[0]*e[1]-d[1]*e[0];if(Math.abs(det)<1e-7)return false;
 const u=(x*e[1]-z*e[0])/det,v=(x*d[1]-z*d[0])/det;
 return u>=0&&u<=1&&v>=0&&v<=1;
}
for(const [grade,K] of [()=>0,(x,z)=>.018*(x+2115)+.007*(z-170)].entries()){
 const A=build(Atext,K),B=build(Btext,K);
 test(`Native Three preserved exact old frame, fences, posts, rims, basketball hardware, collision and floor/mark calls grade ${grade}`,()=>{
  for(const key of ['observed','collisions','floor','courtMarks','courtType','rim','fence','anchor','player','material','randoms','batchRng','draws'])
    assert.deepEqual(B[key],A[key],key);
  assert.equal(B.collisions.length,12,'4 basketball, 5 fence, 3 canopy column original registrations');
  assert.equal(A.rim.length,12);assert.equal(B.draws,1);assert.equal(A.batchInfo[0].detail,false);
  assert.deepEqual({...B.batchInfo[0],count:0},{...A.batchInfo[0],count:0});
 });
 test(`Actual packed instance louvres open and crossed, full transformed vertex clip, same old batch grade ${grade}`,()=>{
  const bars=B.trim.filter(v=>v.colour===14079684),ribs=B.trim.filter(v=>v.colour===14276807);
  assert.equal(A.trim.length,15);
  assert.ok(bars.length>=30&&bars.length<=50);
  assert.equal(ribs.length,3);
  assert.ok(ribs.every(r=>bars.filter(s=>intersects(r.line,s.line)).length>=8),'actual thicker lines cross multiple actual slats');
  assert.ok(B.minInside>=-.0002);assert.ok(B.roofArea/B.ringArea<.55,'open roof remains predominantly gaps even before subtracting crossings');
  assert.equal(B.count-A.count,B.trim.length-A.trim.length);
  assert.equal(B.instanceBytes-A.instanceBytes,76*(B.trim.length-A.trim.length),'only native matrix/color instance data increases');
  console.log('actual canopy metrics',JSON.stringify({grade,oldSlats:A.trim.length,newSlats:bars.length,ribs:ribs.length,
    counts:[A.count,B.count],draws:[A.draws,B.draws],instanceBytes:[A.instanceBytes,B.instanceBytes],
    trianglesDelta:12*(B.count-A.count),minInside:B.minInside,planAreaUpperBound:B.roofArea/B.ringArea,
    rng:[A.randoms,B.randoms],collisions:B.collisions.length}));
 });
}
test('unchanged original normal L, whole gameplay call order and stable owner hash outside local strip block',()=>{
 const wire='qSe(X),YSe(q,G),QSe(q,G),V(kC,[-2103,153],q,U,K,J,W)';
 for(const text of [Atext,Btext])assert.ok(text.includes(wire)&&text.includes('universityCentreCourts:USe'));
 if(process.env.MZ_CENTRE_GAME&&process.env.MZ_CENTRE_OLD_ZIP)
  assert.equal(Btext.replace(candidateBlock,oldSlats),Atext,'compiled game bytes identical outside roof strip code');
});
