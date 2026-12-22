import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const script=new URL('../src/landmarks/campus-track.js',import.meta.url);
const {stadiumScene}=await import(script.href);
const y=8.5,lineY=y+.226,h=.014,width=.05;
const near=(a,b,e=.00055)=>assert.ok(Math.abs(a-b)<=e,a+' != '+b);
const lineCount=6*2*20;
const colour=new T.Color('#d4e9e1').toArray();
function isPaint(box){
  const m=box.matrix;
  return Math.abs(m[13]-lineY)<.00001&&Math.abs(m[5]-h)<.000001&&
    Math.abs(Math.hypot(m[8],m[10])-width)<.000001;
}
function venue(create){
  const originalDocument=Object.getOwnPropertyDescriptor(globalThis,'document'),originalRandom=Math.random;
  let randomCalls=0,seed=7131;
  globalThis.document={createElement(){
    const image=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
    const canvas={getContext:()=>new Proxy({createImageData:image},{get:(o,k)=>o[k]??(()=>{})})};
    return canvas;
  }};
  // Isolated asset-construction audit. Do not alter the app's RNG or actors.
  Math.random=()=>{randomCalls++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  try{
    const scene=new T.Scene(),calls=[],barriers=[];
    const materials={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(),
      panel:new T.PlaneGeometry(),shape:new T.MeshStandardMaterial()};
    const track=create({T,materials,seated(style){calls.push(style);return {group:new T.Group(),pose(){}};}},
      scene,()=>y,(...args)=>barriers.push(args));
    const summarize=mesh=>{
      const m=new T.Matrix4(),c=new T.Color();
      return Array.from({length:mesh.count},(_,i)=>{
        mesh.getMatrixAt(i,m);mesh.getColorAt(i,c);
        return {matrix:m.toArray(),color:c.toArray()};
      });
    };
    const batches=track.root.children.filter(m=>m.isInstancedMesh);
    const boxes=summarize(batches.find(m=>m.geometry===materials.unit&&m.material===materials.shape));
    return {boxes,round:summarize(batches.find(m=>m.geometry===materials.round)),calls,barriers,
      parts:track.root.children.map(o=>[o.type,o.name,o.geometry?.type,o.material?.type]),start:track.start,randomCalls};
  }finally{
    Math.random=originalRandom;
    if(originalDocument)Object.defineProperty(globalThis,'document',originalDocument);else delete globalThis.document;
  }
}
const fixed=venue(stadiumScene);
const paint=fixed.boxes.filter(isPaint);
function corners(box){
  const m=box.matrix,len=Math.hypot(m[0],m[2]),t=(len-.012)/(2*len);
  return [[m[12]-m[0]*t,m[14]-m[2]*t],[m[12]+m[0]*t,m[14]+m[2]*t]];
}

test('all twelve half courts have a connected pair of corner lines and 18 arc segments',()=>{
  assert.equal(paint.length,lineCount);
  for(let n=0;n<12;n++){
    const x=-3943.93,z=590+Math.floor(n/2)*34.5,side=n%2?1:-1,back=z+side*14.02;
    const group=paint.slice(n*20,(n+1)*20),segments=group.map(corners);
    const local=([X,Z])=>[X-x,(back-Z)*side];
    let former;
    for(let i=0;i<18;i++){
      const [a,b]=segments[i].map(local);
      if(former)near(Math.hypot(a[0]-former[0],a[1]-former[1]),0);
      for(const [u,v] of [a,b])near(Math.hypot(u,v-.97),6.725);
      assert.ok(b[0]>a[0]);
      former=b;
    }
    for(const [i,sign] of [-1,1].entries()){
      const [start,finish]=segments[18+i].map(local),outer=segments[i===0?0:17][i];
      near(start[0],sign*6.5575);near(start[1],.030);
      near(Math.hypot(finish[0]-local(outer)[0],finish[1]-local(outer)[1]),0);
    }
    for(const box of group){
      for(let i=0;i<3;i++)near(box.color[i],colour[i],1e-6);
      const m=box.matrix;
      // Every painted face, including its joins, stays inside the existing
      // playing strip and within the original marking height envelope.
      for(const along of [-.5,.5])for(const across of [-.5,.5]){
        const X=m[12]+m[0]*along+m[8]*across,Z=m[14]+m[2]*along+m[10]*across;
        assert.ok(Math.abs(X-x)<7.4825&&Math.abs(Z-z)<14.02);
      }
      assert.ok(m[13]-m[5]*.5>y+.1925&&m[13]+m[5]*.5<=y+.2365);
    }
  }
});

const reference=process.env.MZ_COURT_TRACK_REFERENCE;
test('keeps the old shapes, geometry batches, actor creation and global RNG draw sequence',{
  skip:!reference&&'Provide the verified pre-change campus-track.js through MZ_COURT_TRACK_REFERENCE',
},async()=>{
  const source=readFileSync(reference,'utf8').replace(/from '(\.[^']+)'/g,
    (_,path)=>"from '"+new URL(path,script).href+"'");
  const {stadiumScene:old}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const base=venue(old);
  assert.equal(base.boxes.filter(isPaint).length,0);
  assert.deepEqual(fixed.boxes.filter(box=>!isPaint(box)),base.boxes);
  assert.deepEqual(fixed.round,base.round);
  assert.deepEqual(fixed.parts,base.parts);
  assert.deepEqual(fixed.barriers,base.barriers);
  assert.deepEqual(fixed.calls,base.calls);
  assert.deepEqual(fixed.start,base.start);
  assert.equal(fixed.randomCalls,base.randomCalls);
  console.log('Preexisting geometry, batch allocation, actor construction and seeded Math.random calls:',base.randomCalls);
});
