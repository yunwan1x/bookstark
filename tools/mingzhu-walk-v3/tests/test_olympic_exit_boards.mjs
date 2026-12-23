// Compare actual hall construction and playable shot/return logic. Audio/media,
// spectators' poses and material atlases are isolated; no WebGL or network.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printBoard,printMarquee} from '../src/landmarks/landmark-kit.js';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const file='src/landmarks/venues/olympic-hall.js',source=read(file),rev=process.env.MZ_OLYMPIC_BOARD_BASE;
const base=rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+file],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'}):source;
const native=process.env.MZ_OLYMPIC_CANVAS?createRequire(import.meta.url)(process.env.MZ_OLYMPIC_CANVAS):null;
if(native)for(const w of ['Regular','Bold'])native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-'+w+'.ttc','Noto Sans CJK SC');
globalThis.document={createElement(tag){assert.equal(tag,'canvas');if(native)return native.createCanvas(1,1);
 const ops=[];const ctx=new Proxy({},{get:(_,k)=>(...v)=>ops.push([k,...v]),set:(_,k,v)=>(ops.push([k,v]),true)});
 return {width:1,height:1,getContext:()=>ctx,ops};}};
const hash=x=>createHash('sha256').update(x).digest('hex');
function image(mesh){
 const c=mesh.material.map.image,rgba=native?Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data):Buffer.from(JSON.stringify(c.ops));
 return {size:[c.width,c.height],digest:hash(rgba),rgba};
}
const materialBank=new Map(),finish=(_T,key)=>{if(!materialBank.has(key))materialBank.set(key,new T.MeshStandardMaterial());return materialBank.get(key);};
const light=T=>finish(T,'light');
const deps={interiorFinish:finish,interiorLight:light,printBoard,printMarquee};
const strips=s=>s.replace(/^import[^\n]*\n/gm,'').replace(/^export /gm,'');
const stands=new Function(...Object.keys(deps),strips(read('src/landmarks/venues/arena-stands.js'))+';return {arenaEntry,arenaExitAt,arenaStands,drawArenaMap,standsFloor,standSeat};')(...Object.values(deps));
const panel=new T.PlaneGeometry(),unit=new T.BoxGeometry(),round=new T.CylinderGeometry(),ball=new T.SphereGeometry(),shape=new T.MeshStandardMaterial();
const materials={panel,unit,round,ball,shape};
const tally=signs=>[new Set(signs).size,new Set(signs.map(p=>p.geometry)).size,new Set(signs.map(p=>p.material)).size,new Set(signs.map(p=>p.material.map)).size,new Set(signs.map(p=>p.material.map.image)).size];
function build(src,legacy=false){
 const kit=(a,b,c,d)=>{const k=landmarkKit(a,b,c,d);return legacy?{...k,staticBoard(x,y,z,w,h,data,yaw,lit,res){return k.face(x,y,z,w,h,printBoard(data),yaw,lit,res);}}:k;};
 const bindings={...deps,...stands,landmarkKit:kit,
  arenaAudience:()=>({occupied:()=>false,update(){}}),basketballDrill:()=>({update(){}}),
  basketball:(a,parent)=>{const m=new T.Mesh(ball,shape);parent.add(m);return m;},matchFrame:()=>'practice'};
 const hall=new Function(...Object.keys(bindings),strips(src)+';return olympicHall;')(...Object.values(bindings));
 const media=[],audio=[],toast=[],view={};
 const game=hall(T,materials,()=>assert.fail('actor isolation'),{playCheckpoint(){audio.push('hit');},cheer(...a){audio.push(a);}},
   {indoor:(_root,...v)=>media.push(v)});
 const renderer={render(scene,camera){scene.updateMatrixWorld(true);view.scene=scene;view.camera=camera;}};
 const step=(keys=[],dt=.05,t=1)=>game.frame(renderer,1.6,new Set(keys),dt,t,(...v)=>toast.push(v));
 step([],0,0);
 const root=view.scene.children.find(c=>c.isGroup),signs=root.children.filter(m=>m.geometry===panel&&m.scale.x===1.39&&m.scale.y===.34);
 assert.equal(signs.length,4);
 const others=root.children.filter(m=>m.geometry===panel&&m.material.map&&!signs.includes(m));
 const score=others.find(m=>m.scale.x===6.82);assert.ok(score);
 const batch=root.children.filter(m=>m.isInstancedMesh).map(m=>[m.count,hash(Buffer.from(m.instanceMatrix.array.buffer)),hash(Buffer.from(m.instanceColor.array.buffer))]);
 return {game,root,view,step,signs,others,score,batch,media,audio,toast};
}

const old=build(base,!rev),now=build(source);
test('all four real opposing exit-door panels retain exact transform, dimensions, paint and original light mode; only their immutable resources are shared',()=>{
 assert.deepEqual(tally(old.signs),[4,1,4,4,4]);assert.deepEqual(tally(now.signs),[4,1,1,1,1]);
 for(const [i,b] of now.signs.entries()){
  const a=old.signs[i],z=i<2?-19.58:19.58,x=i%2?13.48:-13.48;
  assert.deepEqual(b.position.toArray(),[x,3.18,z]);assert.equal(b.rotation.y,i<2?0:Math.PI);
  assert.deepEqual(b.scale.toArray(),[1.39,.34,1]);assert.deepEqual(b.matrixWorld.toArray(),a.matrixWorld.toArray());
  const paint=image(b);assert.deepEqual(paint.size,[768,188]);assert.deepEqual(paint,image(a));assert.equal(paint.digest,image(now.signs[0]).digest);
  assert.equal(b.material.type,'MeshBasicMaterial');assert.equal(b.material.toneMapped,false);
  assert.equal(b.material.map.colorSpace,T.SRGBColorSpace);assert.equal(b.material.map.anisotropy,4);assert.equal(b.material.alphaTest,0);
 }
 if(native)console.log('Original and migrated EXIT RGBA SHA256',image(now.signs[0]).digest);
});
test('nearby stand sections, marquees, doors, court skin, structural batches, and media endpoints are unchanged',()=>{
 assert.deepEqual(now.batch,old.batch);assert.deepEqual(now.media,old.media);
 assert.equal(now.others.length,old.others.length);assert.equal(now.others.length,17);
 for(const [i,b] of now.others.entries()){
  const a=old.others[i];assert.notEqual(b.material,now.signs[0].material);
  assert.deepEqual(b.matrixWorld.toArray(),a.matrixWorld.toArray());assert.equal(b.material.type,a.material.type);
  assert.deepEqual(image(b),image(a));
 }
 assert.deepEqual(now.root.children.map(m=>[m.type,m.geometry?.type,m.name]),old.root.children.map(m=>[m.type,m.geometry?.type,m.name]));
});
test('normal player entry and return stay original, shot updates only the real dynamic score board, and reset does not rebuild static signs',()=>{
 const p=now.signs[0],before=image(p),v=p.material.map.version,score=image(now.score);
 for(const {game,step,score:board,toast,audio} of [old,now]){
  assert.deepEqual(game.position.slice(0,2),[-8.6,10.5]);assert.equal(game.prompt,'返回连桥');assert.equal(game.use(()=>{}),false);
  for(let i=0;i<20;i++)step(['KeyW'],.05,i*.05);assert.equal(game.prompt,'投篮');
  assert.equal(game.use(()=>{}),true);assert.equal(game.score.attempts,1);assert.notEqual(image(board).digest,score.digest);
  const n=image(board).digest;
  for(let j=1;j<100&&game.score.ball;j++)step([],1/60,1+j/60);
  assert.equal(game.score.points,2);assert.equal(game.score.ball,false);assert.notEqual(image(board).digest,n);
  assert.deepEqual(audio,['hit']);assert.match(toast[0][0],/命中/);
  game.reset();assert.equal(game.prompt,'返回连桥');assert.deepEqual(game.position.slice(0,2),[-8.6,10.5]);assert.equal(game.use(()=>{}),false);
  if(native)assert.deepEqual(image(board),score); // mock canvas is an operation recorder, not a pixel surface
 }
 assert.deepEqual(now.game.score,old.game.score);assert.equal(p.material.map.version,v);assert.deepEqual(image(p),before);
});
test('panels keep their own visibility and later hall owners never borrow the first owner’s material',()=>{
 const another=build(source),p=now.signs[0],peer=now.signs[1],map=peer.material.map;
 p.visible=false;assert.ok(peer.visible);now.root.visible=false;now.root.visible=true;p.visible=true;
 assert.equal(peer.material.map,map);assert.notEqual(another.signs[0].material,p.material);assert.deepEqual(image(p),image(peer));
});
