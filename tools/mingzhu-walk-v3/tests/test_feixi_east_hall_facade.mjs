import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {asphaltWeather} from '../src/environment/atmosphere.js';

const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const oldOwner='function BUe(e,t,n,r,i){let a=e.points,o=e.heightEstimate,s=i(...a[0]);t(a,o,0,13287343,Math.floor(a[0][0]/360)+`,`+Math.floor(a[0][1]/360),[],0,!1,!1,4,0,s),n.push(a),t(a,o+.07,o+.07,14670281,`campus-hall-roof`,[],0,!1,!1,0,0,s);for(let[e,t]of[[[587,536],[624,496]],[[603,550],[642,508]],[[612,561],[655,517]]]){let[n,a]=zB([e[0]-8,e[1]-9]),[c,l]=zB([t[0]-8,t[1]-9]),u=(n+c)/2,d=(a+l)/2;r(u,s-i(u,d)+o+.15,d,.14,.16,Math.hypot(c-n,l-a),12039337,Math.atan2(c-n,l-a))}}';
const Atext=process.env.MZ_FEIXI_OLD_ZIP?
 execFileSync('unzip',['-p',process.env.MZ_FEIXI_OLD_ZIP,'game.js'],{encoding:'utf8',maxBuffer:20*1024*1024}):
 source.replace(/function BUe\([\s\S]*?(?=var BB=)/,oldOwner).replace('BUe(r,X,Z,q,K,U,W);','BUe(r,X,Z,q,K);');
const Btext=process.env.MZ_FEIXI_GAME?readFileSync(process.env.MZ_FEIXI_GAME,'utf8'):source;
function extract(text,first,last){
 const a=text.indexOf(first),b=text.indexOf(last,a+first.length);
 assert.ok(a>=0&&b>a,`missing actual code section ${first}`);
 return text.slice(a,b);
}
const section=t=>extract(t,'function BUe(','var BB=');
assert.ok(section(Atext).startsWith('function BUe(e,t,n,r,i){'));
assert.ok(section(Btext).startsWith('function BUe(e,t,n,r,i,scene,owners){'));
const actualKeys=['feixiEastGarden:[-419.47,1180.34,1.55]','feixiEastEntry:[-346.78,1240.41,-.67]'];
for(const key of actualKeys)assert.ok(Atext.includes(key)&&Btext.includes(key),key);
assert.ok(Atext.includes('BUe(r,X,Z,q,K);'));
assert.ok(Btext.includes('BUe(r,X,Z,q,K,U,W);'));
const footprint=JSON.parse(readFileSync(new URL('../base/assets/footprints.json',import.meta.url),'utf8'));
const row=footprint.find(x=>x.id==='feixi-east-courtyard-hall');
assert.equal(row.points.length,10);assert.equal(row.heightEstimate,11);
const ring=row.points.slice(0,-1);
const neighbour=footprint.find(x=>x.id==='94fa056b-cb07-4ec1-8dad-37b0cb4c9a5c');
assert.ok(neighbour);
const plain=x=>JSON.parse(JSON.stringify(x)),hash=b=>createHash('sha256').update(b).digest('hex');
const arrayHash=a=>hash(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
const signature=g=>Object.fromEntries(Object.entries(g.attributes).sort(([x],[y])=>x.localeCompare(y)).map(([k,v])=>[k,arrayHash(v.array)]));
function build(txt,ground){
 const realRandom=Math.random;
 let c=0,rng=84973;Math.random=()=>{c++;rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};
 try{
  const root=new T.Group(),owners=new Map(),Z=[],q7=new Map(),M7=new Map(),J7=new WeakMap(),Y7=new WeakMap(),observed=[];
  const K=ground,O7=new T.BoxGeometry(1,1,1),oufengCArch=new T.BufferGeometry(),j7=new T.Object3D();
  // Original production polygon/box machinery, with controlled terrain and
  // a registrar observer. Actual native Three arrays/materials are created.
  const ctx={T,Math,root,owners,Z,J7,Y7,q7, M7,j7,O7,oufengCArch,K,
    __mzRetail:null,surveyPhase:2, R:(...v)=>observed.push(plain(v)),
    __mzFanhuaVisibleRimParts:new WeakSet(),nearGrade:()=>false,
    M:T.Vector2,P:T.Color,_r:T.BufferGeometry,F:T.Float32BufferAttribute,or:T.Float32BufferAttribute,ca:T.ShapeUtils,
    I:T.Mesh,L:T.MeshStandardMaterial,Ea:T.MeshPhysicalMaterial,Yr:T.DataTexture,
    t:T.RepeatWrapping,l:T.LinearMipmapLinearFilter,s:T.LinearFilter,asphaltWeather};
  const segments=[
    extract(txt,'var Ds=128,Os=','function aae(renderer,scene,sky)'),
    extract(txt,'function B(e,t,n=!1,r=!1)','function oae(e)'),
    extract(txt,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','function kbt()'),
    extract(txt,'function X(e,t,n,r,i,a=[]','var X7=new Set'),
    extract(txt,'var zB=','function zUe(e)'),
    section(txt)
  ];
  const f=vm.runInNewContext(segments.join('\n')+'\n({BUe,X,q,iae,zs,Is})',ctx);
  // The glass PBR tile has many prior production users. Warm exactly the
  // existing DataTexture in both cases; verify R1 borrows the same owner.
  const cached=f.iae('glass'),cacheSize=f.Is.size,baseRng=c;
  f.BUe(row,f.X,Z,f.q,K,root,owners);
  const afterRng=c,polygons=[...q7.values()].flatMap(([color,geometries,key])=>geometries.map(g=>[color,key,signature(g),g.attributes.position.count]));
  const rods=[...M7.values()].flatMap(v=>v.items.map(([m,color])=>[m.toArray(),color.toArray(),v.detail,v.g===O7]));
  const sites=plain(Z),baseRegistrations=plain(observed),roofHeight=J7.get(row.points);
  // An unchanged adjacent original shell, constructed immediately after
  // the new optional decoration; check actual arrays/registration not UUID text.
  const {points}=neighbour;f.X(points,8.1,0,13287343,'-1,3',[],0,false,false,4,0,K(...points[0]));
  const negative=[...q7.values()].flatMap(([col,g,key])=>g.map(x=>[col,key,signature(x),x.attributes.position.count]));
  const datum=K(...row.points[0]),endRng=c;
  let ownerFacts=null,metrics=null;
  if(root.children.length){
   assert.equal(root.children.length,1);
   const mesh=root.children[0],g=mesh.geometry,[glass,trim]=mesh.material;
   assert.ok(mesh.isMesh&&g.isBufferGeometry&&glass.isMeshPhysicalMaterial&&trim.isMeshStandardMaterial);
   assert.equal(glass.userData.pbrTile,'glass');assert.equal(f.Is.size,cacheSize);
   const shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
   glass.onBeforeCompile(shader,null);
   assert.equal(shader.uniforms.tileSurface.value,cached);
   assert.equal(f.iae('glass'),cached);
   assert.match(shader.vertexShader,/tileWorld/);assert.match(shader.fragmentShader,/tileSurface/);
   assert.ok(trim.vertexColors&&!glass.vertexColors);
   for(const m of mesh.material){
    assert.equal(m.transparent,false);assert.equal(m.opacity,1);
    assert.equal(m.depthWrite,true);assert.equal(m.depthTest,true);
    assert.equal(m.polygonOffset,true);assert.equal(m.polygonOffsetFactor,-1);assert.equal(m.polygonOffsetUnits,-4);
   }
   assert.equal(g.groups.length,2);assert.equal(g.groups[0].start,0);
   assert.equal(g.groups[1].start,g.groups[0].count);
   const pos=g.attributes.position,normals=g.attributes.normal,colors=g.attributes.color;
   assert.equal(pos.count,g.groups[0].count+g.groups[1].count);
   assert.equal(colors.count,pos.count);assert.equal(normals.count,pos.count);
   assert.ok(g.groups.every((v,i)=>v.count>0&&v.materialIndex===i&&v.count%3===0));
   const centre=ring.reduce((u,v)=>[u[0]+v[0]/ring.length,u[1]+v[1]/ring.length],[0,0]);
   assert.deepEqual(plain(owners.get(mesh)),centre);assert.equal(owners.size,1);
   const va=new T.Vector3(),vb=new T.Vector3(),vc=new T.Vector3(),n=new T.Vector3();
   const edges=ring.map((p,i)=>[p,row.points[i+1]]);
   const lengths=edges.map(([a,b])=>Math.hypot(b[0]-a[0],b[1]-a[1]));
   const areaByEdge=lengths.map(()=>[0,0]),topology=new Map(),rowCoverage=edges.map(()=>new Map());
   function distance(p,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],u=((p.x-a[0])*dx+(p.z-a[1])*dz)/(dx*dx+dz*dz);
    return Math.hypot(p.x-a[0]-Math.max(0,Math.min(1,u))*dx,p.z-a[1]-Math.max(0,Math.min(1,u))*dz);}
   let area=0,lo=Infinity,hi=-Infinity,maxOff=0;
   for(let i=0;i<pos.count;i+=3){
    va.fromBufferAttribute(pos,i);vb.fromBufferAttribute(pos,i+1);vc.fromBufferAttribute(pos,i+2);
    const d=edges.map(([a,b])=>Math.max(...[va,vb,vc].map(p=>distance(p,a,b))));
    const err=Math.min(...d),edge=d.indexOf(err);maxOff=Math.max(maxOff,err);
    assert.ok(err<.00012,'every actual triangle lies on the original wall edge');
    const l=Math.min(va.y,vb.y,vc.y)-datum,h=Math.max(va.y,vb.y,vc.y)-datum;
    assert.ok(l>=3.4-.0001&&h<=row.heightEstimate+.0001);
    lo=Math.min(lo,l);hi=Math.max(hi,h);
    const tri=new T.Triangle(va,vb,vc),a=tri.getArea();assert.ok(a>1e-8);
    n.fromBufferAttribute(normals,i);const mid=tri.getMidpoint(new T.Vector3());
    assert.ok(n.x*(mid.x-centre[0])+n.z*(mid.z-centre[1])>0,'exterior winding');
    areaByEdge[edge][i<g.groups[1].start?0:1]+=a;area+=a;
    topology.set(edge,(topology.get(edge)||0)+1);
    // The actual emitted rectangle is two adjacent triangles, six vertices.
    // Recover its intervals from native Float32 coordinates (not source
    // inputs). Verify exact projected partition across every row and edge.
    if(i%6===0){
     const [v,w]=edges[edge],dx=w[0]-v[0],dz=w[1]-v[1],norm=dx*dx+dz*dz;
     const points=Array.from({length:6},(_,m)=>new T.Vector3().fromBufferAttribute(pos,i+m));
     const u=points.map(p=>((p.x-v[0])*dx+(p.z-v[1])*dz)/norm);
     const y=points.map(p=>p.y-datum);
     assert.ok(points.every(p=>distance(p,v,w)<.00012));
     const x0=Math.min(...u),x1=Math.max(...u),y0=Math.min(...y),y1=Math.max(...y);
     assert.ok(x1>x0&&y1>y0);
     assert.ok(u.every(t=>Math.min(Math.abs(t-x0),Math.abs(t-x1))<.0001));
     assert.ok(y.every(t=>Math.min(Math.abs(t-y0),Math.abs(t-y1))<.0001));
     const id=[Math.round(y0*1e4),Math.round(y1*1e4)].join(':');
     const row=rowCoverage[edge].get(id)??{y0,y1,parts:[]};
     row.parts.push([x0,x1]);rowCoverage[edge].set(id,row);
    }
   }
   for(let i=0;i<lengths.length;i++){
    assert.ok(areaByEdge[i][0]>0&&areaByEdge[i][1]>0);
    assert.ok(Math.abs(areaByEdge[i][0]+areaByEdge[i][1]-lengths[i]*(11-3.4))<.004);
    const rows=[...rowCoverage[i].values()].sort((a,b)=>a.y0-b.y0);
    assert.equal(rows.length,9);
    let cursor=3.4;
    for(const row of rows){
     assert.ok(Math.abs(row.y0-cursor)<.0001,'complete vertical partition');
     cursor=row.y1;let col=0;
     for(const [start,end] of row.parts.sort((a,b)=>a[0]-b[0])){
      assert.ok(Math.abs(start-col)<.0001,'complete horizontal partition with no gap/overlap');
      col=end;
     }
     assert.ok(Math.abs(col-1)<.0001);
    }
    assert.ok(Math.abs(cursor-11)<.0001);
   }
   // Check actual group areas: blue panes dominate the connected upper
   // ring. Trim is thin, not another closed building or new floor.
   const [blueArea,trimArea]=areaByEdge.reduce(([a,b],[g,t])=>[a+g,b+t],[0,0]);
   assert.ok(blueArea/area>.82&&blueArea/area<.94);
   assert.ok(topology.size===edges.length);
   const initialG=mesh.geometry,initialM=mesh.material,initialTile=shader.uniforms.tileSurface.value;
   root.visible=false;root.visible=true;
   assert.equal(mesh.geometry,initialG);assert.equal(mesh.material,initialM);assert.equal(f.iae('glass'),initialTile);
   ownerFacts={groups:plain(g.groups),attributes:signature(g),texture:arrayHash(cached.image.data),anchor:centre};
   metrics={triangles:pos.count/3,bytes:Object.values(g.attributes).reduce((s,x)=>s+x.array.byteLength,0),draws:g.groups.length,blueArea,trimArea,area,lo,hi,maxOff,edges:edges.length};
  }else assert.equal(owners.size,0);
  return {polygons,rods,sites,baseRegistrations,roofHeight,negative,observed,allexts:plain(Z),ownerFacts,metrics,nativeRng:afterRng-baseRng,remainingRng:endRng-afterRng,cacheSize,cacheSame:f.Is.size===cacheSize};
 }finally{Math.random=realRandom;}
}
for(const [grade,K] of [()=>0,(x,z)=>.035*(x+410)+.018*(z-1180)].entries()){
 const A=build(Atext,K),B=build(Btext,K);
 test(`real Three original shell, old roof/3 rods, footprint, lower wall attributes, adjacent shell and registry unchanged, grade ${grade}`,()=>{
  for(const key of ['polygons','rods','sites','baseRegistrations','roofHeight','negative','observed','allexts','remainingRng','cacheSize','cacheSame'])assert.deepEqual(B[key],A[key],key);
  assert.equal(A.polygons.length,2);assert.equal(A.rods.length,3);assert.deepEqual(A.sites,[row.points]);
  assert.ok(A.cacheSame&&B.cacheSame);assert.equal(A.ownerFacts,null);
  assert.equal(B.nativeRng-A.nativeRng,16,'actual added geometry, two materials and mesh UUID allocations');
 });
 test(`actual opaque native glass tile and stone trim, exact original ring, no collision extension, local owner 2 draws, grade ${grade}`,()=>{
  assert.ok(B.ownerFacts&&B.metrics);
  assert.equal(B.metrics.draws,2);assert.equal(B.metrics.edges,9);
  assert.ok(B.metrics.triangles<2500);assert.ok(B.metrics.bytes<340000);
  assert.ok(Math.abs(B.metrics.lo-3.4)<.0001&&Math.abs(B.metrics.hi-11)<.0001);
  console.log('actual local skin',JSON.stringify(B.metrics),'native RNG old/new',A.nativeRng,B.nativeRng,'glass source',B.ownerFacts.texture);
 });
}
