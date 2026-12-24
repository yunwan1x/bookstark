import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {worldFinish} from '../src/rendering/world-finish.js';

// The real production owner and shader hooks are extracted and run with native
// Three geometries/materials. The canvas fixture records draw instructions,
// not rendered pixels; the normal browser screenshot is a separate gate.
const plain=x=>JSON.parse(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const Btext=process.env.MZ_CHIMNEY_GAME?readFileSync(process.env.MZ_CHIMNEY_GAME,'utf8'):source;
const marker='\n    // Photo-backed warm uplight on the existing brick shaft only, not a new';
function extract(text,a,b){const i=text.indexOf(a),j=text.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return text.slice(i,j);}
const patch=extract(source,marker,'function g(t,n)');
const Atext=process.env.MZ_CHIMNEY_OLD_ZIP?
 execFileSync('unzip',['-p',process.env.MZ_CHIMNEY_OLD_ZIP,'game.js'],{encoding:'utf8',maxBuffer:20*1024*1024}):
 process.env.MZ_CHIMNEY_OLD_SOURCE_REF?
 execFileSync('git',['show',process.env.MZ_CHIMNEY_OLD_SOURCE_REF+':tools/mingzhu-walk-v3/src/core/game.js.in'],{encoding:'utf8',maxBuffer:20*1024*1024}):
 source.replace(patch,'');
const section=t=>extract(t,'var DK=158/380','var IK=-Math.atan2(.1,1)');
assert.equal(section(Btext).replace(patch,''),section(Atext),'entire old chimney owner is unchanged outside local material hook');
const wire='dQe(U,X,q,Z,J7,G,W,Fl,Y,K)';
const recordedCanvas=records=>({createElement(tag){
  assert.equal(tag,'canvas');const calls=[],ctx={fillRect(...a){calls.push(['fillRect',this.fillStyle,...a]);},fillText(...a){calls.push(['fillText',this.fillStyle,this.font,this.textAlign,this.textBaseline,this.shadowColor,this.shadowBlur,...a]);}};
  const canvas={width:0,height:0,getContext(kind){assert.equal(kind,'2d');return ctx;}};
  records.push({canvas,calls});return canvas;
}});
function geometry(mesh){
 const g=mesh.geometry;
 const attrs=Object.fromEntries(Object.entries(g.attributes).map(([name,a])=>[name,{size:a.itemSize,count:a.count,sha:hash(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength))}]));
 return {type:g.type,attrs,index:g.index&&hash(Buffer.from(g.index.array.buffer,g.index.array.byteOffset,g.index.array.byteLength)),
  pos:mesh.position.toArray(),rotation:mesh.rotation.toArray(),scale:mesh.scale.toArray(),matrix:mesh.matrix.toArray(),
  instance:mesh.isInstancedMesh?{count:mesh.count,matrices:hash(Buffer.from(mesh.instanceMatrix.array.buffer)),colors:hash(Buffer.from(mesh.instanceColor.array.buffer))}:null,
  shadow:[mesh.castShadow,mesh.receiveShadow,mesh.material.shadowSide],owner:plain(mesh.userData)};
}
function material(m){return {
 type:m.type,color:m.color.toArray(),emissive:m.emissive?.toArray(),emissiveIntensity:m.emissiveIntensity,
 opaque:!m.transparent,depthWrite:m.depthWrite,depthTest:m.depthTest,alphaTest:m.alphaTest,side:m.side,
 toneMapped:m.toneMapped,opacity:m.opacity,defines:m.defines??null,vertexColors:m.vertexColors,
 map:m.map&&{type:m.map.type,colorSpace:m.map.colorSpace,wrapS:m.map.wrapS,wrapT:m.map.wrapT,
   flipY:m.map.flipY,anisotropy:m.map.anisotropy,shape:[m.map.image.width,m.map.image.height]}
};}
function build(text,K){
 const oldRandom=Math.random;let seed=62532,rng=0;
 Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{
  const U=new T.Group(),W=new Map(),Al=new Map(),M7=new Map(),O7=new T.BoxGeometry(1,1,1),j7=new T.Object3D();
  const {x:S7,z:C7}=vm.runInNewContext(extract(text,'var Uz=62.6-127.9','var Jz=')+
    '\nconst s=qz(145,-206);({x:s[0],z:s[1]})',{Math});
  const Z=[],J7=new Map(),G=[],floors=[],qargs=[],canvases=[],__mzU={dark:{value:0}};
  const ctx={U,W,Al,M7,O7,j7,K,S7,C7,__mzU,Math,P:T.Color,ri:T.InstancedMesh,Oa:T.MeshLambertMaterial,
    yi:T.CanvasTexture,Ke:T.SRGBColorSpace,t:T.RepeatWrapping,M:T.Vector2,pa:T.LatheGeometry,I:T.Mesh,ma:T.PlaneGeometry,
    Dr:T.MeshBasicMaterial,document:recordedCanvas(canvases),oufengCArch:{},Dbt:{},Wd:{},__mzTHREE:T};
  const f=vm.runInNewContext([extract(text,'function Rs(','function aae('),
    extract(text,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','var R7=713'),
    extract(text,'function Nl(','function qoe('),extract(text,'function Y(','function H7('),
    extract(text,'function _K(','function WZe('),section(text),
    '({dQe,Fl,Y,q,kbt,AK,jK,NK,PK,iQe,aQe})'
  ].join('\n'),ctx);
  const q=(...args)=>{qargs.push(plain(args));f.q(...args);};
  f.dQe(U,(...a)=>floors.push(plain(a)),q,Z,J7,G,W,f.Fl,f.Y,K);
  assert.equal(U.children.length,4,'original three lathe and one word plane');
  assert.equal(M7.size,1,'original five ground fixtures share a batch');
  f.kbt();U.updateMatrixWorld(true);
  const children=U.children,collisions=plain(Z),heights=[...J7].map(([a,b])=>[plain(a),b]);
  const pathBins=[...Al].map(([key,rows])=>[key,rows.map(r=>({a:plain(r.a),b:plain(r.b),width:r.width,squareEnds:r.squareEnds,
   contains:Array.from({length:15},(_,j)=>{const x=f.AK+(j-7)*1.25;return Array.from({length:15},(_,k)=>r.contains(x,f.jK+(k-7)*1.25));})}))]);
  const shapes=children.map(geometry),materials=children.map(m=>material(m.material)),anchors=children.map(m=>plain(W.get(m)));
  const pictures=canvases.map(({canvas,calls})=>({size:[canvas.width,canvas.height],calls:hash(JSON.stringify(calls)),writes:calls.length,text:calls.filter(c=>c[0]==='fillText')}));
  assert.equal(children.length,5);assert.equal(children[4].count,5,'old five fixtures remain real native instances');
  assert.equal(collisions.length,1);assert.equal(heights[0][1],30);
  assert.equal(floors.filter(a=>a[4]==='hechai-chimney-tread').length,3);
  assert.equal(pictures.length,2);assert.deepEqual(pictures.map(p=>p.size),[[256,1536],[128,768]]);
  assert.equal(pictures[1].text.map(a=>a[7]).join(''),'合柴1972');
  return {children,shapes,materials,anchors,collisions,heights,pathBins:plain(pathBins),floors,qargs,pictures,rng,
    dark:__mzU.dark,pos:[f.AK,f.jK],normalL:plain([f.iQe,f.aQe]),cap:f.PK};
 }finally{Math.random=oldRandom;}
}
test('old L and original gameplay wiring plus sole material-only source/compiled change',()=>{
 assert.ok(Atext.includes(wire)&&Btext.includes(wire));
 assert.ok(Atext.includes('hechaiChimney:iQe')&&Btext.includes('hechaiChimney:iQe'));
 if(process.env.MZ_CHIMNEY_OLD_SOURCE_REF||process.env.MZ_CHIMNEY_OLD_ZIP)
  assert.equal(Btext.replace(patch,''),Atext,'actual source or compiled game identical outside one material hook');
 const integration=readFileSync(new URL('../src/core/integration.js',import.meta.url),'utf8');
 assert.ok(integration.includes("__mzU.dark.value = key === 'night' ? 1 : key === 'rain' ? .69 : key === 'dusk' ? .50 : 0;"));
});
for(const [grade,K] of [()=>0,(x,z)=>.025*(x-1517.23)+.01*(z+2190.06)+13.2].entries()){
 const A=build(Atext,K),B=build(Btext,K);
 test(`native exact 3 lathe + word plane + five fixtures, original texture instructions, ground/step collisions, owner and RNG grade ${grade}`,()=>{
  for(const k of ['shapes','materials','anchors','collisions','heights','pathBins','floors','qargs','pictures','rng','pos','normalL','cap'])
   assert.deepEqual(B[k],A[k],k);
  assert.ok(A.children[0].geometry.isLatheGeometry||A.children[0].geometry.type==='LatheGeometry');
  assert.equal(B.children.filter(m=>m.material.customProgramCacheKey().includes('hechai-chimney-uplight-v1')).length,1);
  assert.ok(B.children[0].material.customProgramCacheKey().endsWith('|hechai-chimney-uplight-v1'));
  assert.deepEqual(B.children.map(m=>m.material.map?.image&&[m.material.map.image.width,m.material.map.image.height]||null),
   A.children.map(m=>m.material.map?.image&&[m.material.map.image.width,m.material.map.image.height]||null));
  console.log('native unchanged shaft metrics',JSON.stringify({grade,draws:[A.children.length,B.children.length],shaftVertices:A.children[0].geometry.attributes.position.count,
   shaftIndices:A.children[0].geometry.index.count,materialMaps:A.pictures.map(p=>p.size),collisionPolygons:A.collisions.length,
   stepCalls:A.floors.filter(a=>a[4]==='hechai-chimney-tread').length,stepBins:A.pathBins.length,groundCalls:A.floors.length,rng:[A.rng,B.rng]}));
 });
}
function compile(mesh){const m=mesh.material,lib=T.ShaderLib[m.isMeshBasicMaterial?'basic':'lambert'];
 const s={vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader,uniforms:T.UniformsUtils.clone(lib.uniforms)};
 m.onBeforeCompile(s,{});worldFinish(s,m);return s;
}
const vPrefix='varying float vMzChimneyY;\n',fPrefix='uniform float mzChimneyDark; varying float vMzChimneyY;\n';
const vAddition='\n        vMzChimneyY=position.y;';
const fAddition=extract(patch,'\n        if(mzChimneyDark>.22){','`);');
test('native ShaderLib Lambert hook composes with actual worldFinish and shared lighting; only unique shaft variant',()=>{
 const A=build(Atext,()=>0),B=build(Btext,()=>0),a=compile(A.children[0]),b=compile(B.children[0]);
 assert.equal(b.vertexShader.replace(vPrefix,'').replace(vAddition,''),a.vertexShader,'original vertex/shadow path retained');
 assert.equal(b.fragmentShader.replace(fPrefix,'').replace(fAddition,''),a.fragmentShader,'original map, normals, shared lighting, shadow, tone mapping and fog retained');
 assert.deepEqual(Object.keys(b.uniforms).filter(k=>k!=='mzChimneyDark').sort(),Object.keys(a.uniforms).sort());
 assert.equal(b.uniforms.mzChimneyDark,B.dark,'same mutable weather object rather than a new event/update');
 assert.deepEqual([0,.5,1,.69,0].map(v=>{B.dark.value=v;return b.uniforms.mzChimneyDark.value}),[0,.5,1,.69,0]);
 assert.ok(b.fragmentShader.indexOf('#include <map_fragment>')<b.fragmentShader.indexOf('shaftWash'));
 assert.ok(b.fragmentShader.indexOf('shaftWash')<b.fragmentShader.indexOf('vec3 outgoingLight'));
 assert.equal((b.fragmentShader.match(/uniform float mzChimneyDark/g)||[]).length,1);
 assert.ok(b.fragmentShader.includes('mzStreetLight(districtSurfacePosition')&&b.fragmentShader.includes('#include <tonemapping_fragment>'));
 for(let i=1;i<B.children.length;i++){
  const x=compile(A.children[i]),y=compile(B.children[i]);
  assert.equal(B.children[i].material.customProgramCacheKey(),A.children[i].material.customProgramCacheKey());
  assert.equal(y.vertexShader,x.vertexShader);assert.equal(y.fragmentShader,x.fragmentShader);
  assert.deepEqual(Object.keys(y.uniforms).sort(),Object.keys(x.uniforms).sort());
 }
 assert.notEqual(B.children[0].material.customProgramCacheKey(),A.children[0].material.customProgramCacheKey());
 assert.equal(compile(B.children[0]).fragmentShader,b.fragmentShader,'repeat hook deterministic');
});
test('actual GLSL constants, smooth bottom-to-top amber gradient, sunny off, preserve original brick-colour contribution',()=>{
 const B=build(Btext,()=>0),s=compile(B.children[0]),g=s.fragmentShader;
 const m=g.match(/if\(mzChimneyDark>([.\d]+)\)\{\s*float shaftWash=smoothstep\(([.\d]+),([.\d]+),mzChimneyDark\)\s*\*smoothstep\(([.\d]+),([.\d]+),vMzChimneyY\)\*exp\(-([.\d]+)\*max\(0\.,vMzChimneyY-([.\d]+)\)\);\s*totalEmissiveRadiance\+=diffuseColor\.rgb\*vec3\(([.\d]+),([.\d]+),([.\d]+)\)\*shaftWash;/);
 assert.ok(m,'read actual installed GLSL coefficients');
 const [gate,lo,hi,start,end,decay,origin,r,gc,b]=m.slice(1).map(Number);
 const sm=(a,b,v)=>{const x=Math.min(1,Math.max(0,(v-a)/(b-a)));return x*x*(3-2*x);};
 const wash=(dark,y)=>dark>gate?sm(lo,hi,dark)*sm(start,end,y)*Math.exp(-decay*Math.max(0,y-origin)):0;
 const pos=B.children[0].geometry.attributes.position;
 const ys=[...new Set(Array.from({length:pos.count},(_,i)=>pos.getY(i)))].sort((a,b)=>a-b);
 assert.ok(ys[0]>.1&&ys.at(-1)<30);
 assert.ok(ys.every(y=>wash(0,y)===0&&Number.isFinite(wash(1,y))));
 assert.equal(wash(1,ys[0]),0,'original low plinth remains dark');
 assert.ok(wash(1,1)>.96&&wash(.5,1)>0&&wash(.5,1)<wash(.69,1)&&wash(.69,1)<wash(1,1));
 for(let i=0;i<291;i++){const y=1+i*.1;assert.ok(wash(1,y+.1)<wash(1,y));}
 assert.ok(wash(1,13)<.23&&wash(1,29)<.03);
 const brick=new T.Color('#a16c56').multiply(B.children[0].material.color);const joint=new T.Color('#9b7b6b').multiply(B.children[0].material.color);
 const out=(color,y)=>color.toArray().map((v,i)=>v*[r,gc,b][i]*wash(1,y));
 const peak=out(brick,1),mortar=out(joint,1);
 assert.ok(peak[0]>peak[1]&&peak[1]>peak[2]&&peak[1]>.1&&peak[0]<1);
 assert.notDeepEqual(peak,mortar,'source brick and mortar texture retain separate contribution');
 console.log('shader algebra (not measured framebuffer)',JSON.stringify({ys,night:[.15,.9,1,5.5,13,22.2,29.57].map(y=>[y,wash(1,y)]),peak,mortar,day:0,newHookPrograms:1}));
});
