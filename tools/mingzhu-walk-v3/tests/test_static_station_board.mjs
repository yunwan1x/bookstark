// Exercise actual Three r185 resources and the original station setup, without a browser.
// Canvas records all ordered paint operations and state. It is not a GPU or browser pixel test.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';

const data={tag:'车站服务',title:'紧急呼叫',sub:'SOS',color:'#845040'};
const mat={panel:new T.PlaneGeometry(),unit:new T.BoxGeometry(),shape:new T.MeshStandardMaterial()};
const canvasList=[];
let fail=false;
globalThis.document={createElement(tag){
  assert.equal(tag,'canvas');
  if(fail){fail=false;throw Error('canvas unavailable');}
  const events=[];
  const ctx=new Proxy({},{
    get:(_,p)=>(...args)=>events.push([p,...args]),
    set:(_,p,v)=>(events.push(['set',p,v]),true),
  });
  const canvas={width:0,height:0,events,getContext:k=>{assert.equal(k,'2d');return ctx;}};
  canvasList.push(canvas);
  return canvas;
}};
function setup(){
  const root=new T.Group(),solid=[],hall=landmarkKit(T,mat,root,()=>-7,(...box)=>solid.push(box));
  return {root,solid,hall};
}
const image=p=>p.material.map.image;
const draw=(h,x,w=.39,H=.36,s=data,lit=true,res=128)=>h.staticBoard(x,1.72,6,w,H,s,0,lit,res);

test('actual opposing SOS placements: same old paint, independent poses and unchanged station fixtures',()=>{
  const src=readFileSync(new URL('../src/metro/station-details.js',import.meta.url),'utf8');
  const start=src.indexOf('for(const [x,z] of [[-26.4,6.8],[23.5,-6.8]])');
  const end=src.indexOf('for(const x of [-41,-15,11,37])',start);
  assert.ok(start>=0&&end>start);
  const build=new Function('hall','printBoard','accessible',src.slice(start,end));
  assert.equal((src.match(/\.staticBoard\(/g)||[]).length,1,'only the fixed SOS call site opts in');
  const base=setup(),now=setup(),A=[],B=[];
  const legacy={...base.hall,staticBoard(x,y,z,w,h,s,yaw,lit,res){
    return base.hall.face(x,y,z,w,h,printBoard(s),yaw,lit,res);
  }};
  const startCanvases=canvasList.length;
  build(legacy,printBoard,A);
  const countA=canvasList.length-startCanvases;
  build(now.hall,printBoard,B);
  const countB=canvasList.length-startCanvases-countA;
  base.hall.finish();now.hall.finish();
  assert.deepEqual([countA,countB],[4,3]); // two SOS + two separately repaintable lift signs
  assert.deepEqual(now.solid,base.solid);
  assert.deepEqual(now.solid,[[-26.4,6.8,.24,.21,2.22],[23.5,-6.8,.24,.21,2.22]]);
  assert.equal(now.root.children.length,base.root.children.length);
  const normalize=p=>[p.position.toArray(),p.rotation.toArray(),p.scale.toArray(),p.visible,p.layers.mask,
    p.geometry===mat.panel,p.isInstancedMesh?p.count:null,
    p.isInstancedMesh?Array.from(p.instanceMatrix.array):null,p.isInstancedMesh?Array.from(p.instanceColor.array):null];
  assert.deepEqual(now.root.children.map(normalize),base.root.children.map(normalize));
  const [a,buttonA,b,buttonB]=now.root.children;
  assert.notEqual(a,b);assert.equal(a.material,b.material);
  assert.equal(a.material.map,b.material.map);assert.equal(image(a),image(b));
  assert.equal(a.geometry,b.geometry);assert.equal(a.geometry,mat.panel);
  assert.equal(a.material.isMeshBasicMaterial,true);assert.equal(a.material.toneMapped,false);
  assert.equal(a.material.map.colorSpace,T.SRGBColorSpace);assert.equal(a.material.map.anisotropy,4);
  assert.deepEqual([image(a).width,image(a).height],[128,128]);
  const old=base.root.children;
  assert.notEqual(old[0].material,old[2].material);assert.notEqual(image(old[0]),image(old[2]));
  assert.deepEqual(image(a).events,image(old[0]).events);
  assert.deepEqual(image(b).events,image(old[2]).events);
  assert.ok(image(a).events.some(op=>op.includes('紧急呼叫')));
  assert.ok(image(a).events.some(op=>op.includes('SOS')));
  assert.notEqual(buttonA.material,buttonB.material);
  assert.notEqual(buttonA.material,a.material);
  const versions=()=>[a,b,buttonA,buttonB].map(p=>p.material.map.version);
  const saved=versions();B[0](printBoard({tag:'7 号线 · B1',title:'改版导引',sub:'动态内容'}));
  assert.deepEqual(versions(),[saved[0],saved[1],saved[2]+1,saved[3]]);
  a.visible=false;assert.equal(b.visible,true);
  now.root.visible=false;now.root.visible=true;
  assert.equal(b.material.map.image,image(a));assert.deepEqual(image(b).events,image(old[2]).events);
});

test('content/pixel size/light mode, and both orderings, define which material can be shared',()=>{
  for(const first of [true,false]){
    const {root,hall}=setup();
    draw(hall,0,.39,.36,data,first);draw(hall,1,.39,.36,data,!first);
    draw(hall,2,.39,.36,{...data},first);draw(hall,3,.39,.36,{...data},!first);
    draw(hall,4,.39,.36,{...data,title:'其他站牌'},first);
    draw(hall,5,.39,.36,{...data,color:'#456456'},first);
    draw(hall,6,.39,.36,data,first,256);draw(hall,7,.39,.93,data,first);
    draw(hall,8,.39,.36,{...data,accent:'#f0a321'},first);
    draw(hall,9,.39,.36,{...data,tag:'不同类别'},first);
    draw(hall,10,.39,.36,{...data,sub:'Different words'},first);
    const m=root.children.map(p=>p.material);
    assert.equal(m[0],m[2]);assert.equal(m[1],m[3]);
    assert.equal(new Set(m).size,9);
    assert.equal(m[Number(first)].roughness,.76);assert.equal(m[Number(!first)].toneMapped,false);
    assert.notDeepEqual(image(root.children[4]).events,image(root.children[0]).events);
    assert.equal(image(root.children[6]).width,256);assert.ok(image(root.children[7]).height>128);
    assert.throws(()=>draw(hall,11,.39,.36,{...data,art:()=>{}},first),TypeError);
    assert.throws(()=>draw(hall,11,.39,.36,{...data,color:{}},first),TypeError);
  }
});

test('failed canvas creation does not publish a cache entry, separate kit/finished batch never retains another owner',()=>{
  const a=setup(),b=setup();fail=true;
  assert.throws(()=>draw(a.hall,1),/unavailable/);assert.equal(a.root.children.length,0);
  draw(a.hall,1);draw(a.hall,2);a.hall.finish();
  draw(b.hall,3);draw(b.hall,4);b.hall.finish();
  const [p,q]=a.root.children,[r,s]=b.root.children;
  assert.equal(p.material,q.material);assert.equal(r.material,s.material);assert.notEqual(p.material,r.material);
  a.root.remove(p);assert.equal(q.parent,a.root);assert.notEqual(image(q),image(r));assert.equal(q.material.map,p.material.map);
  const before=image(r).events.slice();
  for(const m of new Set([p.material,q.material])){m.map.dispose();m.dispose();}
  assert.deepEqual(image(s).events,before);assert.ok(s.parent===b.root);
  draw(a.hall,5);assert.notEqual(a.root.children.at(-1).material,p.material);
});

test('legacy dynamic face still gives two independent canvases, materials and repaint functions even for the same painter',()=>{
  const {root,hall}=setup(),paint=printBoard(data);
  const f=hall.face(0,1,0,.39,.36,paint,0,true,128);
  const g=hall.face(1,1,0,.39,.36,paint,0,true,128);
  const [a,b]=root.children,ver=()=>[a,b].map(p=>p.material.map.version);
  assert.notEqual(a.material,b.material);assert.notEqual(image(a),image(b));assert.deepEqual(ver(),[1,1]);
  f(printBoard({...data,title:'独立 A'}));assert.deepEqual(ver(),[2,1]);assert.deepEqual(image(b).events,image(a).events.slice(0,image(b).events.length));
  g(printBoard({...data,title:'独立 B'}));assert.deepEqual(ver(),[2,2]);assert.notDeepEqual(image(a).events,image(b).events);
});
