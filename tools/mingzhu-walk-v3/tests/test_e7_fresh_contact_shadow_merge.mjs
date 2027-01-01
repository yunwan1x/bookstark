// Native regression on actual existing merge helper and real embedded Three classes.
// Fixtures are synthetic local decorations, not any city layout or browser/GPU scene.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const sha=b=>createHash('sha256').update(b).digest('hex');
const game=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
function extract(s,name){
  const i=s.indexOf('function '+name+'(');assert(i>=0);
  const a=s.indexOf('{',i);let d=1,j=a+1,q=null,esc=false;
  for(;j<s.length&&d;j++){
    const c=s[j];
    if(q){if(esc)esc=false;else if(c==='\\')esc=true;else if(c===q)q=null;}
    else if(c==='\x22'||c==="'"||c===String.fromCharCode(96))q=c;
    else if(c==='{')d++;else if(c==='}')d--;
  }
  assert.equal(d,0);return s.slice(i,j);
}
const ws=extract(game,'ws'),es=extract(game,'Es'),oae=extract(game,'oae');
const start=game.indexOf('var e='+String.fromCharCode(96)+'attached'+String.fromCharCode(96)+',t=1e3');
const end=game.indexOf('function R(e,t,n){Object.hasOwn(us,e)',start);assert(start>=0&&end>start);
const engine=game.slice(start,end);
const guardStart=ws.indexOf('let h,skipOldAttrCopy=false;');
const guardEnd=ws.indexOf(':e.clone();',guardStart)+':e.clone();'.length;
assert(guardStart>=0&&guardEnd>guardStart);
const modification=ws.slice(guardStart,guardEnd);
const oldWs=ws.replace('function ws(e,t=1e-4,freshContactShadow=false){','function ws(e,t=1e-4){').replace(modification,'let h=e.clone();');
const oldOae=oae.replace('ws(t,1e-7,!0)','ws(t,1e-7)');

test('existing merge hash/quantization, compact attribute copier and all untouched callers stay exact',()=>{
  assert.equal(sha(oldWs),'953fd746762e417782d67fa5f69ae53aa393a016a5fcfa4d6d7645fa618ca5db');
  assert.equal(sha(es),'0dcac566860bf32148cc12252bc266d1c6531a85e192cbeead2164394d38fb79');
  assert.equal(sha(oldOae),'f9a007973d7175ba2a6408c599bb7cedde6f8a22a6118829945fece5547e37d2');
  assert.equal((game.match(/(?<![\w$])ws\(/g)||[]).length,3);
  assert.equal((game.match(/ws\(t,1e-7,!0\)/g)||[]).length,1);
  // Optional independent concrete parent for exact whole-file source inverse.
  const ref=process.env.MZ_E7_FRESH_BASE_COMMIT;
  if(ref){
    assert(/^[a-f0-9]{40}$/.test(ref));
    const original=execFileSync('git',['show',ref+':tools/mingzhu-walk-v3/src/core/game.js.in'],
      {cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8',maxBuffer:16*1024*1024});
    assert.equal(game.replace(ws,oldWs).replace(oae,oldOae),original);
  }
});

function actualAPI(code,useOldWall=false){
  return new Function('Rs',engine+'\n'+es+'\n'+code+'\n'+(useOldWall?oldOae:oae)+
    '\nreturn {Geometry:_r,F,Base:or,Scene:Dn,ws,oae};')(()=>true);
}
function seeded(seed){
  let x=seed>>>0,n=0;
  const f=()=>{n++;x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
  f.count=()=>n;return f;
}
const hashArray=a=>sha(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
const attr=a=>({hash:hashArray(a.array),constructor:a.constructor.name,arrayType:a.array.constructor.name,
  itemSize:a.itemSize,count:a.count,normalized:a.normalized,name:a.name,usage:a.usage,gpuType:a.gpuType,version:a.version});
function geometry(g){
  return {id:g.id,uuid:g.uuid,name:g.name,type:g.type,index:g.index?attr(g.index):null,
    attributes:Object.fromEntries(Object.entries(g.attributes).map(([k,v])=>[k,attr(v)])),
    morph:Object.fromEntries(Object.entries(g.morphAttributes).map(([k,x])=>[k,x.map(attr)])),
    relative:g.morphTargetsRelative,groups:g.groups,
    bbox:g.boundingBox?{min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()}:null,
    bsphere:g.boundingSphere?{center:g.boundingSphere.center.toArray(),radius:g.boundingSphere.radius}:null,
    drawRange:[g.drawRange.start,String(g.drawRange.count)],userData:g.userData,_transformed:g._transformed};
}
const cases=['fresh','nonfinite-signedzero','default-unopted','index','groups','morph','userData','null-userData',
  'named','bounds','normalized','base-attribute','extra-uv','reversed-attributes','instance-clone',
  'instance-attr-clone','typed-subclass','own-constructor','modified-attr-metadata','empty','relative-morph',
  'changed-count','indirect-offset','transformed','clone-throws','attribute-clone-throws'];
const accepts=new Set(['fresh','nonfinite-signedzero']);

function single(code,kind,useOld){
  const prior=Math.random,rand=seeded(34567);Math.random=rand;
  try{
    const T=actualAPI(code,useOld),g=new T.Geometry(),realAttrClone=T.F.prototype.clone;
    let clones=0,cloneBytes=0,customCalls=0;
    T.F.prototype.clone=function(...args){
      clones++;cloneBytes+=this.array.byteLength;return realAttrClone.apply(this,args);
    };
    let pos=[0,0,0,1,0,0,0,1,0,0,0,0,0,1,0,1,0,0],color=Array.from({length:6},()=>[.1,.2,.3,.4]).flat();
    if(kind==='nonfinite-signedzero'){
      pos=[NaN,-0,0,Infinity,-Infinity,1e-40,0,0,0,NaN,-0,0,Infinity,-Infinity,1e-40,0,-0,0];
      color[1]=NaN;color[3]=-0;
    }
    if(kind==='empty'){pos=[];color=[];}
    const p=kind==='base-attribute'?new T.Base(new Float32Array(pos),3):new T.F(pos,3,kind==='normalized');
    const c=new T.F(color,4);
    if(kind==='reversed-attributes'){g.setAttribute('color',c);g.setAttribute('position',p);}
    else{g.setAttribute('position',p);g.setAttribute('color',c);}
    if(kind==='index')g.setIndex([0,1,2,3,4,5]);
    if(kind==='groups')g.addGroup(0,3,0);
    if(kind==='morph')g.morphAttributes.position=[new T.F(pos,3)];
    if(kind==='userData')g.userData={synthetic:true};
    if(kind==='null-userData')g.userData=null;
    if(kind==='named')g.name='synthetic-guard-negative';
    if(kind==='bounds')g.computeBoundingBox();
    if(kind==='extra-uv')g.setAttribute('uv',new T.F(new Float32Array(p.count*2),2));
    if(kind==='instance-clone'){const real=g.clone;g.clone=function(){customCalls++;return real.call(this);};}
    if(kind==='instance-attr-clone'){const real=p.clone;p.clone=function(...args){customCalls++;return real.apply(this,args);};}
    if(kind==='typed-subclass'){const CustomFloat32=class extends Float32Array{};p.array=new CustomFloat32(p.array);}
    if(kind==='own-constructor')Object.defineProperty(g,'constructor',{value:T.Geometry,configurable:true});
    if(kind==='modified-attr-metadata'){p.name='synthetic-metadata';p.setUsage(35048);}
    if(kind==='relative-morph')g.morphTargetsRelative=true;
    if(kind==='changed-count')p.count=Math.max(0,p.count-1);
    if(kind==='indirect-offset')g.indirectOffset=1;
    if(kind==='transformed')g._transformed=true;
    if(kind==='clone-throws')g.clone=function(){customCalls++;throw new RangeError('synthetic old clone exception');};
    if(kind==='attribute-clone-throws')p.clone=function(){customCalls++;throw new RangeError('synthetic old attribute exception');};
    const before=rand.count();
    let out,err=null;
    try{out=T.ws(g,1e-7,kind!=='default-unopted');}
    catch(e){err=e.name;}
    return {snap:out?geometry(out):null,err,sameUserData:out?out.userData===g.userData:null,
      rngDelta:rand.count()-before,totalRng:rand.count(),clones,cloneBytes,customCalls};
  }finally{Math.random=prior;}
}

test('strict fresh opt-in omits only discarded attr clones, including exact special Float32 values',()=>{
  for(const kind of cases){
    const a=single(oldWs,kind,true),b=single(ws,kind,false);
    assert.deepEqual(b.snap,a.snap,kind);assert.equal(b.err,a.err,kind);
    assert.equal(b.sameUserData,a.sameUserData,kind);
    assert.equal(b.rngDelta,a.rngDelta,kind);assert.equal(b.totalRng,a.totalRng,kind);
    assert.equal(b.customCalls,a.customCalls,kind);
    if(accepts.has(kind)){
      assert.equal(a.clones,2,kind);assert.equal(b.clones,0,kind);assert.equal(b.cloneBytes,0,kind);
    }else{
      assert.equal(b.clones,a.clones,kind);assert.equal(b.cloneBytes,a.cloneBytes,kind);
    }
  }
});

function mockWalls(){
  const rnd=seeded(987654321),walls=[];
  for(let i=0;i<180;i++){
    const x=(rnd()-.5)*1800,z=(rnd()-.5)*1800,length=.1+rnd()*30,yaw=rnd()*Math.PI*2;
    walls.push([[x,z],[x+length*Math.cos(yaw),z+length*Math.sin(yaw)]]);
  }
  walls.push([[-360.01,-360.01],[-344,-342]],[[0,0],[0,-0]],[[358.5,-20],[360.5,-20]]);
  return walls;
}
function wallBuild(code,useOld){
  const prior=Math.random,rand=seeded(1234567);Math.random=rand;
  try{
    const T=actualAPI(code,useOld),realClone=T.F.prototype.clone,realDispose=T.Geometry.prototype.dispose;
    let clones=0,cloneBytes=0;const disposed=[];
    T.F.prototype.clone=function(...args){
      clones++;cloneBytes+=this.array.byteLength;return realClone.apply(this,args);
    };
    T.Geometry.prototype.dispose=function(...args){
      disposed.push(this.uuid);return realDispose.apply(this,args);
    };
    const ground=(x,z)=>Math.sin(x*.021)*.6+Math.cos(z*.017)*.45,system=T.oae(ground),scene=new T.Scene(),anchors=new Map();
    for(const [a,b] of mockWalls())system.wall(a,b);
    const before=rand.count();system.build(scene,anchors);
    const after=rand.count();
    const views=scene.children.map(m=>({uuid:m.uuid,id:m.id,name:m.name,renderOrder:m.renderOrder,visible:m.visible,
      geometry:geometry(m.geometry),material:{uuid:m.material.uuid,id:m.material.id,type:m.material.type,
        vertexColors:m.material.vertexColors,transparent:m.material.transparent,depthWrite:m.material.depthWrite,
        side:m.material.side,forceSinglePass:m.material.forceSinglePass,toneMapped:m.material.toneMapped,
        polygonOffset:m.material.polygonOffset,polygonOffsetFactor:m.material.polygonOffsetFactor,
        polygonOffsetUnits:m.material.polygonOffsetUnits},anchor:anchors.get(m)}));
    const tempDisposalOrder=[...disposed],materials=new Set();
    for(const m of scene.children){m.geometry.dispose();materials.add(m.material);}
    for(const m of materials)m.dispose();
    return {views,tempDisposalOrder,allGeometryDisposalOrder:disposed,buildRng:after-before,
      totalRng:rand.count(),clones,cloneBytes};
  }finally{Math.random=prior;}
}

test('whole original E7 generic shadow build retains geometry/material/order, RNG, and original/final dispose sequence',()=>{
  const a=wallBuild(oldWs,true),b=wallBuild(ws,false);
  assert(a.views.length>0);
  assert.deepEqual(b.views,a.views);
  assert.deepEqual(b.tempDisposalOrder,a.tempDisposalOrder);
  assert.deepEqual(b.allGeometryDisposalOrder,a.allGeometryDisposalOrder);
  assert.equal(b.buildRng,a.buildRng);
  assert.equal(b.totalRng,a.totalRng);
  assert(a.clones>0&&a.cloneBytes>0);
  assert.equal(b.clones,0);assert.equal(b.cloneBytes,0);
});
