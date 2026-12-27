// Only ordinary fictional flower beds and plant tables. Reuse the original
// stock index per piece (no weld), preserve all emitted triangle attributes.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {civicCatalog} from '../src/landmarks/civic-catalog.js';
import {civicSites} from '../src/landmarks/civic-sites.js';
import {civicGeometry} from '../src/landmarks/civic-models.js';
const url=new URL('../src/landmarks/civic-models.js',import.meta.url),current=readFileSync(url,'utf8');
const block0="\n // These two models use the original stock index within each transformed\n // piece. Never weld across pieces, and keep each original triangle order.\n const indexed=key==='flowers'||key==='nursery';\n if(indexed){solid.i=[];glass.i=[];}";
const block1="  const seen=indexed?new Map():null;\n  for(let j=0;j<(idx?.count??a.position.count);j++){const i=idx?idx.getX(j):j;\n   if(seen){\n    let row=seen.get(i);\n    if(row!==undefined){bag.i.push(row);continue;}\n    row=bag.p.length/3;seen.set(i,row);bag.i.push(row);\n   }";
const block2="if(indexed)g.setIndex(bag.i);";
for(const x of [block0,block1,block2])assert.equal(current.split(x).length,2);
const previous=(await import('data:text/javascript;base64,'+Buffer.from(current.replace(block0,'').replace(block1,"  for(let j=0;j<(idx?.count??a.position.count);j++){const i=idx?idx.getX(j):j;").replace(block2,'').replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,url).href))).toString('base64'))).civicGeometry;
const life=readFileSync(new URL('../src/landmarks/civic-life.js',import.meta.url),'utf8'),helper=life.slice(life.indexOf('function shareGardenSkinBacking('),life.indexOf('const cellSize=120;'));
assert(helper.startsWith('function shareGardenSkinBacking('));
const {shareGardenSkinBacking:share}=await import('data:text/javascript;base64,'+Buffer.from(helper+'\nexport {shareGardenSkinBacking};').toString('base64'));
const keys=[...civicCatalog.map(r=>r[0]),'map','paper0','paper1','paper2','dial','panel','postal','bookmark','route','water','glass','empty','railcode','bolt'],height=Math.ceil(keys.length/6)*160,uv=Object.fromEntries(keys.map((k,i)=>{const x=i%6*240,y=Math.floor(i/6)*160;return [k,[(x+2)/1440,1-(y+160-2)/height,(x+240-2)/1440,1-(y+2)/height]]}));
const shapes=()=>({box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(.5,.5,1,10),ball:new T.SphereGeometry(.5,8,6),panel:new T.PlaneGeometry(1,1)});
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength),names=['position','normal','uv'],all=[...names,'color'];
const total=g=>Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0)+(g.index?.array.byteLength??0);
function run(factory,seed,stock){const saved=Math.random;let n=0,r=seed;Math.random=()=>{n++;r=(Math.imul(r,1664525)+1013904223)>>>0;return r/2**32};try{return {parts:civicCatalog.flatMap((_,kind)=>[0,1].map(skin=>({kind,skin,geo:factory(T,stock,{uv},kind,skin)}))),n,next:Math.random()}}finally{Math.random=saved}}
function sameDraw(old,g){
 assert.equal(old.uuid,g.uuid);assert.deepEqual(old.groups,g.groups);assert.deepEqual(old.drawRange,g.drawRange);assert.equal(old.boundingBox,g.boundingBox);assert.deepEqual(old.boundingSphere.center.toArray(),g.boundingSphere.center.toArray());assert.equal(old.boundingSphere.radius,g.boundingSphere.radius);
 for(const n of Object.keys(old.attributes)){
  const a=old.getAttribute(n),b=g.getAttribute(n);assert.equal(a.itemSize,b.itemSize);assert.equal(a.normalized,b.normalized);
  if(!g.index)assert.deepEqual(bytes(a),bytes(b));
  else{const q=new Float32Array(a.array.length);assert.equal(g.index.count,a.count);for(let i=0;i<g.index.count;i++)q.set(b.array.subarray(g.index.getX(i)*b.itemSize,(g.index.getX(i)+1)*b.itemSize),i*b.itemSize);assert.deepEqual(Buffer.from(q.buffer),bytes(a));}
 }
}
test('stock indices preserve the full original triangle stream, all 54 template parts, and exact target allocation',()=>{
 const stock=shapes();
 assert.equal(civicSites.filter(x=>x[3]===9||x[3]===20).length,109);
 for(const seed of [37961,821703]){
  const a=run(previous,seed,stock),b=run(civicGeometry,seed,stock);assert.equal(a.n,b.n);assert.equal(a.next,b.next);let unchanged=0,target=0,totalOld=0,totalNew=0,idxBytes=0;
  a.parts.forEach((x,i)=>{const y=b.parts[i];assert.equal(x.kind,y.kind);assert.equal(x.skin,y.skin);const selected=x.kind===9||x.kind===20;
   x.geo.forEach((g,j)=>{const q=y.geo[j];if(!g){assert.equal(q,g);return;}assert.equal(g.index,null);sameDraw(g,q);
    if(selected){target++;assert(q.index.array instanceof Uint16Array);assert.equal(q.index.constructor,stock.ball.index.constructor);assert.equal(q.index.itemSize,1);assert.equal(q.index.count,g.attributes.position.count);assert(q.index.array.every(i=>i<q.attributes.position.count));assert.equal(new Set(q.index.array).size,q.attributes.position.count);assert.equal(q.attributes.position.count,x.kind===9?6453:7893);totalOld+=total(g);totalNew+=total(q);idxBytes+=q.index.array.byteLength;}
    else{unchanged++;assert.equal(q.index,null);}g.dispose();q.dispose();
   });
  });assert.deepEqual([unchanged,target,totalOld,totalNew,idxBytes],[50,4,4682304,1475280,212832]);
 }
 Object.values(stock).forEach(g=>g.dispose());
});
function buildPair(kind,stock){return [0,1].map(skin=>civicGeometry(T,stock,{uv},kind,skin))}
function control(a,b,stockIndex,good){
 const attrs=all.map(k=>a[0].getAttribute(k)),idx=a[0].index,oldArrays=attrs.map(q=>q.array),raw=attrs.map(bytes).map(q=>Buffer.from(q)),rawIdx=Buffer.from(bytes(idx));
 share(T,a,b,stockIndex);
 all.forEach((k,i)=>{const x=a[0].getAttribute(k),y=b[0].getAttribute(k);assert.equal(x,attrs[i]);assert.notEqual(x,y);assert.deepEqual(bytes(x),raw[i]);if(good&&k!=='color')assert.equal(x.array,y.array);else assert.equal(x.array,oldArrays[i]);});
 assert.equal(a[0].index,idx);assert.deepEqual(bytes(idx),rawIdx);
 if(good){assert.notEqual(a[0].index,b[0].index);assert.notEqual(a[0].index.array,b[0].index.array);assert.notEqual(a[0].index.array.buffer,b[0].index.array.buffer);}
}
test('both gardening skin orders retain old shared streams but keep independent indices, including detached clone and disposal',()=>{
 const stock=shapes();let cpu=0,logical=0;
 for(const kind of [9,20]){
  const pair=buildPair(kind,stock);
  control(pair[0],pair[1],stock.ball.index,true);
  const [a,b]=pair.map(p=>p[0]); const seen=new Set();
  for(const g of [a,b])for(const at of [...Object.values(g.attributes),g.index]){logical+=at.array.byteLength;if(!seen.has(at.array.buffer)){seen.add(at.array.buffer);cpu+=at.array.buffer.byteLength;}}
  const pos=b.getAttribute('position'),before=Buffer.from(bytes(pos)),idx=b.index,raw=Buffer.from(bytes(idx)),c=b.clone();
  assert.notEqual(c.index,idx);assert.notEqual(c.index.array,idx.array);assert.notEqual(c.getAttribute('position').array,pos.array);
  c.index.array[0]^=1;c.getAttribute('position').setX(0,10);
  assert.deepEqual(bytes(idx),raw);assert.deepEqual(bytes(pos),before);
  let peer=0;b.addEventListener('dispose',()=>peer++);a.dispose();assert.equal(peer,0);assert.deepEqual(bytes(idx),raw);b.dispose();c.dispose();
  const reverse=buildPair(kind,stock);control(reverse[1],reverse[0],stock.ball.index,true);reverse.forEach(p=>p[0].dispose());
 }
 assert.equal(cpu,1016208);assert.equal(logical,1475280);Object.values(stock).forEach(g=>g.dispose());
});
test('index mismatch fails closed before any of the three sharing streams change',()=>{
 const stock=shapes(),index=stock.ball.index,mutations=[
 (a,b)=>b[0].index.array[0]^=1,
 (a,b)=>{const i=b[0].index;i.needsUpdate=true},
 (a,b)=>b[0].index.addUpdateRange(0,1),
 (a,b)=>b[0].index.setUsage(T.DynamicDrawUsage),
 (a,b)=>{b[0].index.normalized=true},
 (a,b)=>{b[0].index.name='different'},
 (a,b)=>{b[0].index.gpuType=T.IntType},
 (a,b)=>{b[0].index.onUploadCallback=()=>{}},
 (a,b)=>{b[0].setIndex(null)},
 (a,b)=>{b[0].setIndex(new T.Uint32BufferAttribute(b[0].index.array,1))},
 (a,b)=>{b[0].index.count-=3},
 (a,b)=>{const i=b[0].index,z=new Uint16Array(i.array.length+1);z.set(i.array,1);i.array=z.subarray(1)},
 (a,b)=>{a[0].index.array[0]=b[0].index.array[0]=65535},
 (a,b)=>{b[0].index=a[0].index},
 (a,b)=>{b[0].index.array=a[0].index.array},
 (a,b)=>{new Uint32Array(b[0].getAttribute('normal').array.buffer)[1]^=1},
 ];
 for(const mutate of mutations){const [a,b]=buildPair(9,stock);mutate(a,b);control(a,b,index,false);a[0].dispose();b[0].dispose();}
 const [a,b]=buildPair(20,stock);control(a,b,undefined,false);a[0].dispose();b[0].dispose();Object.values(stock).forEach(g=>g.dispose());
});
