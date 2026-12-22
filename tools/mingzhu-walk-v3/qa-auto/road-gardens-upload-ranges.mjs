// This exercises the real garden module and the game's vendored Three r185
// WebGLAttributes upload code, with a deterministic typed-array WebGL sink.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {test} from 'node:test';
import {pathToFileURL} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {laneReservations,walkingBody,defaultCarBody} from '../src/roads/road-clearance.js';

const sourceURL=new URL('../src/roads/road-gardens.js',import.meta.url);
const moduleURL=(p,f)=>pathToFileURL(resolve(p,f));
const ARelease=process.env.MZ_ROAD_GARDENS_RELEASE_A;
const BRelease=process.env.MZ_ROAD_GARDENS_RELEASE_B;
const oldSource=process.env.MZ_ROAD_GARDENS_ORIGINAL;
assert.equal(Boolean(ARelease),Boolean(BRelease),'supply both package trees together');
const b=(await import(BRelease?moduleURL(BRelease,'scenes.js'):sourceURL)).roadGardens;
async function originalModule(path){
  // Keep the original module body verbatim except for resolving paths from
  // its official source directory. This lets QA run against a saved old blob.
  const source=readFileSync(path,'utf8')
    .replace(/from '(\.[^']+)'/g,(_,relative)=>'from '+JSON.stringify(new URL(relative,sourceURL).href))
    .replaceAll('import.meta.url',JSON.stringify(sourceURL.href));
  return (await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).roadGardens;
}
const a=ARelease?(await import(moduleURL(ARelease,'scenes.js'))).roadGardens:oldSource?await originalModule(oldSource):b;
const emulateOld=!ARelease&&!oldSource;
const core=readFileSync(BRelease?moduleURL(BRelease,'game.js'):new URL('../src/core/game.js.in',import.meta.url),'utf8');
const start=core.indexOf('function Nne(e)'),end=core.indexOf('var fo={alphahash_fragment:',start);
assert.ok(start>=0&&end>start);
assert.equal(T.REVISION,'185');
const createAttributes=Function('return ('+core.slice(start,end)+')')();
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}})})};
globalThis.Image=class{};

const road=(id,kind,points,title)=>['road',id,title,kind,0,points];
const lines=[
  road('a','primary',[[-270,-5.7],[310,-5.7]],'繁华大道'),
  road('b','primary',[[310,5.7],[-270,5.7]],'繁华大道'),
  road('c','secondary',[[96,-160],[96,170]],'交叉辅路'),
  road('g','secondary',[[-185,-35],[305,-35]],'公园边支路'),
  road('d','service',[[174,-80],[174,80]],'小区口'),
  road('e','footway',[[-62,-35],[-62,35]],'步行连接'),
];
const tags={a:{oneway:'yes',width:8},b:{oneway:'yes',width:8},c:{width:9},g:{width:6.5},d:{width:4.2}};
const river=(x,z)=>z<-100&&x<11;
const ground=(x,z)=>.03*Math.sin(x*.2)+.18*Math.cos(z*.014);
function makeFixture(make,trees=false){
  const layout=roadLayout(lines,tags),walk=laneReservations();
  walk.line(-70,16,60,16,1.5);
  const scene=new T.Scene(),dark={value:0};
  const garden=make(T,scene,layout,lines,[[105,0],[-115,-22]],river,ground,{
    onRoad:()=>!trees,nearPlant:()=>false,streetPlant:()=>[new T.ConeGeometry(1,1,6),new T.MeshBasicMaterial()],
  },dark,walk);
  let target,traffic=[];
  const gl={
    FLOAT:5126,
    createBuffer:()=>({}),bindBuffer:(_target,buffer)=>{target=buffer;},
    bufferData:(_target,array)=>{target.data=new array.constructor(array);traffic.push({kind:'initial',bytes:array.byteLength});},
    bufferSubData:(_target,offset,array,start=0,count=array.length)=>{
      assert.ok(start>=0&&count>0&&start+count<=array.length&&offset+count*array.BYTES_PER_ELEMENT<=target.data.byteLength);
      target.data.set(array.subarray(start,start+count),offset/array.BYTES_PER_ELEMENT);
      traffic.push({kind:'delta',offset,start,count,bytes:count*array.BYTES_PER_ELEMENT});
    },
  };
  return {garden,dark,group:scene.children[0],attributes:createAttributes(gl),take(){const result=traffic;traffic=[];return result;}};
}
const attrs=(mesh)=>[mesh.instanceMatrix,mesh.instanceColor].filter(Boolean);
const bytes=(calls,kind)=>calls.filter(x=>x.kind===kind).reduce((n,x)=>n+x.bytes,0);
function draw(f,render,original){
  let initial=0,expectedDelta=0,count=0,triangles=0,deltaCalls=0;
  if(f.group.visible)for(const m of f.group.children){
    if(!m.visible||!m.count)continue;
    count+=m.count;
    triangles+=m.count*(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
    if(!render)continue;
    for(const attr of attrs(m)){
      const attrBefore=f.attributes.get(attr),count=m.count*attr.itemSize,oldVersion=attrBefore?.version;
      if(oldVersion===undefined)initial+=attr.array.byteLength;
      else if(oldVersion<attr.version){
        expectedDelta+=original?attr.array.byteLength:count*attr.array.BYTES_PER_ELEMENT;deltaCalls++;
      }
      if(original&&emulateOld)attr.clearUpdateRanges();
      f.attributes.update(attr,34962);
      assert.deepEqual(f.attributes.get(attr).buffer.data.subarray(0,count),attr.array.subarray(0,count),m.name);
      if(!original&&oldVersion!==undefined&&oldVersion<attr.version)assert.deepEqual(attr.updateRanges,[]);
    }
  }
  const calls=f.take(),deltas=calls.filter(x=>x.kind==='delta');
  assert.equal(bytes(calls,'initial'),initial);
  assert.equal(bytes(calls,'delta'),expectedDelta);
  assert.equal(deltas.length,deltaCalls);
  for(const call of deltas){assert.equal(call.offset,0);assert.equal(call.start,0);}
  return {initial,delta:expectedDelta,count,triangles,deltaCalls};
}
function compare(A,B,[label,x,z,overview,smooth,render]){
  A.dark.value=B.dark.value=label==='steady'?.73:.15;
  const prev=new Map(B.group.children.map(m=>[m.name,{count:m.count,versions:attrs(m).map(a=>a.version)}]));
  A.garden.update(x,z,overview,smooth);B.garden.update(x,z,overview,smooth);
  assert.equal(B.group.visible,A.group.visible);
  assert.deepEqual(B.garden.stats,A.garden.stats);
  assert.equal(B.group.children.length,A.group.children.length);
  let grow=0,shrink=0;
  for(const [i,old] of A.group.children.entries()){
    const mesh=B.group.children[i],v=prev.get(mesh.name);
    assert.deepEqual([mesh.name,mesh.visible,mesh.count,mesh.frustumCulled,mesh.receiveShadow],
      [old.name,old.visible,old.count,old.frustumCulled,old.receiveShadow]);
    assert.deepEqual(attrs(mesh).map(t=>t.version),attrs(old).map(t=>t.version));
    assert.deepEqual(mesh.instanceMatrix.array,old.instanceMatrix.array);
    assert.deepEqual(mesh.instanceColor?.array,old.instanceColor?.array);
    assert.deepEqual(mesh.geometry.index?.array,old.geometry.index?.array);
    for(const name of Object.keys(mesh.geometry.attributes))assert.deepEqual(mesh.geometry.attributes[name].array,old.geometry.attributes[name].array);
    assert.equal(mesh.material.color.getHex(),old.material.color.getHex());
    if(v?.count>0&&mesh.count>0){grow+=Number(mesh.count>v.count);shrink+=Number(mesh.count<v.count);}
    for(const [j,attribute] of attrs(mesh).entries()){
      if(!mesh.visible||overview){if(v?.versions[j]!==undefined)assert.equal(attribute.version,v.versions[j]);}
      else if(attribute.version!==(v?.versions[j]??0)){
        assert.deepEqual(attribute.updateRanges,[{start:0,count:mesh.count*attribute.itemSize}],label+' '+mesh.name);
      }
    }
  }
  for(const [X,Z] of [[0,.03],[1,-9.79],[25,-11.5],[109,-10.3],[68,1],[102,-24],[198,11],[-94,-13]]){
    const walker={x:X,z:Z,heading:.2,...walkingBody},car={x:X,z:Z,heading:-.6,...defaultCarBody};
    assert.equal(B.garden.planted(walker,0),A.garden.planted(walker,0));
    for(const body of [walker,car])assert.equal(B.garden.blocks(body,0),A.garden.blocks(body,0));
  }
  const old=draw(A,render,true),now=draw(B,render,false);
  assert.equal(now.initial,old.initial);
  assert.equal(now.triangles,old.triangles);
  assert.equal(now.count,old.count);
  assert.equal(now.deltaCalls,old.deltaCalls);
  assert.ok(now.delta<=old.delta);
  return {label,count:now.count,triangles:now.triangles,grow,shrink,firstBytes:now.initial,oldSubBytes:old.delta,newSubBytes:now.delta,subCalls:now.deltaCalls};
}
test('same CPU geometry, matrices, colors, collision and submitted triangles; only contiguous active bytes after initial upload',t=>{
  const A=makeFixture(a),B=makeFixture(b);
  const rows=[
    ['first',8,1,false,true,true],['steady',13,3,false,true,true],['new 20m cell',25,1,false,true,true],
    ['another cell',44,1,false,true,true],['same cell',45,1,false,true,true],['higher detail',45,1,false,false,true],
    ['new detail cell',64,2,false,false,true],['overview',64,2,true,false,true],
    ['deferred tile A',154,4,false,true,false],['deferred tile B',176,4,false,true,false],
    ['visible again',198,4,false,true,true],['empty',1234,999,false,true,true],
    ['return old tile',8,1,false,true,true],['shrink',-94,8,false,true,true],
  ].map(args=>compare(A,B,args));
  assert.ok(rows[0].firstBytes>0);assert.equal(rows[0].subCalls,0);
  for(const row of rows.filter(x=>['steady','same cell','overview','deferred tile A','deferred tile B','empty'].includes(x.label))){
    assert.equal(row.firstBytes+row.oldSubBytes+row.newSubBytes+row.subCalls,0);
  }
  assert.equal(rows.find(x=>x.label==='empty').count,0);
  assert.ok(rows.some(x=>x.grow>0));assert.ok(rows.some(x=>x.shrink>0));
  assert.ok(rows.filter(x=>x.newSubBytes>0&&x.newSubBytes<x.oldSubBytes).length>=4);
  const old=rows.reduce((n,x)=>n+x.oldSubBytes,0),next=rows.reduce((n,x)=>n+x.newSubBytes,0);
  for(const row of rows)t.diagnostic(JSON.stringify(row));
  t.diagnostic(JSON.stringify({comparison:BRelease?'A/B production packages':oldSource?'A/B real source':'full-range comparison reference',oldSubBytes:old,newSubBytes:next,ratioSaved:1-next/old,footprintChecks:rows.length*24}));
});
test('newly visible pools after multiple deferred rebuilds still receive a whole first bufferData; real street tree pools included',t=>{
  const A=makeFixture(a,true),B=makeFixture(b,true);
  const stages=[
    ['all offscreen',1234,999,false,true,false],
    ['warm tile but no draw',8,1,false,true,false],
    ['second tile but no draw',45,1,false,false,false],
    ['third tile and first draw',64,2,false,false,true],
    ['shrunken active prefix',-94,8,false,true,true],
  ].map(args=>compare(A,B,args));
  assert.ok(A.garden.stats.trees>0);
  assert.deepEqual(stages.slice(0,3).map(k=>[k.firstBytes,k.oldSubBytes,k.newSubBytes]),Array(3).fill([0,0,0]));
  assert.ok(stages[3].firstBytes>0);assert.equal(stages[3].subCalls,0);
  assert.ok(stages[4].newSubBytes>0&&stages[4].newSubBytes<stages[4].oldSubBytes);
  assert.ok(stages[4].shrink>0);
  for(const row of stages)t.diagnostic(JSON.stringify(row));
});
