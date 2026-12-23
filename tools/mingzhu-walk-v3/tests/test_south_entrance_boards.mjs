// Isolate the actual station exterior: no traffic or WebGL context. The optional
// native Canvas2D path also compares exact RGBA and requires no new game dependency.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';

const file='src/landmarks/south/hefei-south.js',rel='tools/mingzhu-walk-v3/'+file;
const wd=fileURLToPath(new URL('../',import.meta.url)),source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
const rev=process.env.MZ_SOUTH_BOARD_BASE,base=rev?execFileSync('git',['show',rev+':'+rel],{cwd:wd,encoding:'utf8'}):source;
const map=JSON.parse(readFileSync(new URL('../src/assets/hefei-south-map.json',import.meta.url),'utf8'));
const cut=(s,first,end)=>{const i=s.indexOf(first),j=s.indexOf(end,i+first.length);assert.ok(i>=0&&j>i,first);return s.slice(i,j);};
const hash=x=>createHash('sha256').update(x).digest('hex');
const makeFrame=new Function(cut(source,'function placeFrame(','function tileTexture(')+';return placeFrame;')();
const frame=makeFrame(...map.station.slice(0,2));
const panel=new T.PlaneGeometry(),unit=new T.BoxGeometry(),round=new T.CylinderGeometry(),shape=new T.MeshStandardMaterial();
const materials={panel,unit,round,shape},glass=new T.MeshStandardMaterial();
const native=process.env.MZ_STATION_CANVAS?createRequire(import.meta.url)(process.env.MZ_STATION_CANVAS):null;
if(native)for(const weight of ['Regular','Bold']){
  native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-'+weight+'.ttc','Noto Sans CJK SC');
}
let canvasCount=0;
globalThis.document={createElement(tag){assert.equal(tag,'canvas');canvasCount++;
  if(native)return native.createCanvas(1,1);
  const ops=[],ctx=new Proxy({},{get:(_,method)=>(...v)=>ops.push([method,...v]),set:(_,k,v)=>(ops.push([k,v]),true)});
  return {width:1,height:1,getContext:()=>ctx,ops};
}};
function paint(mesh){
  const canvas=mesh.material.map.image;
  const rgba=native?Buffer.from(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data):null;
  return {wh:[canvas.width,canvas.height],hash:hash(rgba??JSON.stringify(canvas.ops)),rgba};
}
function make(src,legacy=false){
  canvasCount=0;const parent=new T.Group(),owners=[],barriers=[],shell=[];
  const kit=(T,mat,root,floor)=>{
    const k=landmarkKit(T,mat,root,floor,(...v)=>barriers.push(v));owners.push(k);
    return legacy?{...k,staticBoard(x,y,z,w,h,data,a,lit,res){return k.face(x,y,z,w,h,printBoard(data),a,lit,res);}}:k;
  };
  // The independent roof mesh and roof-shell builder are out of scope; record their
  // calls. The original exterior loop still creates its real instancing and all 8 signs.
  const build=new Function('landmarkKit','cityFinish','southShell','surface','distance','hubFinish','stone','printBoard',
    cut(src,'const sign=','function placeFrame(')+cut(src,'function facadeName(','function plaza(')+';return terminal;')
    (kit,x=>x,(_t,_k,d)=>shell.push(['shell',d]),(_t,_r,ring,y,mat,name)=>shell.push(['roof',ring,y(0,0),mat.type,name]),
      Math.hypot,()=>glass,'#b6b6ab',printBoard);
  const model=build({T,materials},parent,()=>3.19,map,frame);assert.equal(owners.length,1);
  model.root.updateMatrixWorld(true);
  const planes=model.root.children.filter(x=>x.geometry===panel&&!x.isInstancedMesh),signs=planes.filter(x=>x.scale.x===1.84),other=planes.filter(x=>x.scale.x!==1.84);
  assert.equal(planes.length,8);assert.equal(signs.length,4);assert.equal(other.length,4);
  return {model,signs,other,barriers,shell,count:canvasCount,
    batches:model.root.children.filter(x=>x.isInstancedMesh).map(x=>[x.count,hash(Buffer.from(x.instanceMatrix.array.buffer)),hash(Buffer.from(x.instanceColor.array.buffer))])};
}
const old=make(base,!rev),now=make(source);
const tally=signs=>[new Set(signs).size,new Set(signs.map(p=>p.geometry)).size,new Set(signs.map(p=>p.material)).size,
 new Set(signs.map(p=>p.material.map)).size,new Set(signs.map(p=>p.material.map.image)).size];

test('4 separately positioned ENTRANCE meshes share only their static canvas, texture and material in one terminal',()=>{
  assert.deepEqual(tally(old.signs),[4,1,4,4,4]);assert.deepEqual(tally(now.signs),[4,1,1,1,1]);assert.equal(old.count,8);assert.equal(now.count,5);
  assert.equal(now.model.south,old.model.south);assert.equal(old.model.root.name,'合肥南站 · 开卷形站房');
  const c=new T.Vector3();for(const [i,mesh] of now.signs.entries()){
    const side=i<2?-1:1,u=i%2?11.6:-11.6,v=(side<0?0:now.model.south)+side*.71,angle=side<0?Math.PI:0;
    assert.deepEqual(mesh.position.toArray(),[u,2.33,v]);assert.deepEqual(mesh.scale.toArray(),[1.84,.92,1]);assert.equal(mesh.rotation.y,angle);
    assert.deepEqual(mesh.matrixWorld.toArray(),old.signs[i].matrixWorld.toArray());assert.equal(mesh.geometry,panel);
    mesh.getWorldPosition(c);const xz=frame.at(u,v);assert.ok(Math.hypot(c.x-xz[0],c.z-xz[1])<1e-7);
    assert.equal(mesh.material.type,'MeshBasicMaterial');assert.equal(mesh.material.toneMapped,false);
    assert.equal(mesh.material.map.colorSpace,T.SRGBColorSpace);assert.equal(mesh.material.map.anisotropy,4);
    const before=paint(old.signs[i]),after=paint(mesh);assert.deepEqual(after.wh,[384,192]);assert.deepEqual(after,before);
    assert.equal(after.hash,paint(now.signs[0]).hash);
  }
});
test('directional north/south, big station name and neighbour meshes keep their old lighting, alpha, image and pose',()=>{
  assert.deepEqual(now.barriers,old.barriers);assert.deepEqual(now.shell,old.shell);assert.deepEqual(now.batches,old.batches);
  assert.deepEqual(tally(now.other),[4,1,4,4,4]);
  for(const [i,p] of now.other.entries()){
    const a=old.other[i];assert.notEqual(p.material,now.signs[0].material);assert.equal(p.material.alphaTest,i%2?0:.32);assert.equal(p.material.alphaTest,a.material.alphaTest);
    assert.deepEqual(p.matrixWorld.toArray(),a.matrixWorld.toArray());assert.deepEqual(paint(p),paint(a));
  }
  assert.notEqual(paint(now.other[1]).hash,paint(now.other[3]).hash); // 北进站口 vs 南进站口
  assert.equal(now.signs[0].material.alphaTest,0);
});
test('terminal visibility and individual panels are independent; separate north/south terminal builds never share material owners',()=>{
  const again=make(source),north=now.signs[0],peer=now.signs[1],tex=peer.material.map,version=tex.version;
  assert.notEqual(again.signs[0].material,peer.material);
  north.visible=false;assert.ok(peer.visible);now.model.root.visible=false;now.model.root.visible=true;
  north.visible=true;assert.equal(peer.material.map,tex);assert.equal(tex.version,version);assert.equal(paint(north).hash,paint(peer).hash);
});
