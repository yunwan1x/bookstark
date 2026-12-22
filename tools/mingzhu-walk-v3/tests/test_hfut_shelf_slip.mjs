// Native business regression: real scene, walker and interactions; no browser/real library.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {createCharacterFactory} from '../src/characters/characters.js';

function recorder(canvas){
  const arcs=[],text=[],nothing=()=>{},gradient=()=>({addColorStop:nothing});
  return new Proxy({canvas,arcs,text,fillStyle:'',
    arc(x,y,r){arcs.push([x,y,r,this.fillStyle]);},fillText(t){text.push(t);},
    measureText:t=>({width:String(t).length*9}),
    createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})},
    {get:(o,k)=>k in o?o[k]:nothing});
}
globalThis.document={createElement(tag){
  assert.equal(tag,'canvas');
  return {width:32,height:32,getContext(){return this.context??=recorder(this);}};
}};
globalThis.Image=class{naturalWidth=128;naturalHeight=128;decode(){return new Promise(()=>{});}};
globalThis.Path2D=class{moveTo(){}lineTo(){}arcTo(){}quadTo(){}quadraticCurveTo(){}bezierCurveTo(){}closePath(){}};
const moduleId=process.env.MZ_HFUT_SCENES
  ?pathToFileURL(resolve(process.env.MZ_HFUT_SCENES)):new URL('../src/landmarks/venues/reading-room.js',import.meta.url);
const {readingRoom}=await import(moduleId);
const candidate=process.env.MZ_HFUT_EXPECT_SLIP!=='0';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const materials={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(),ball:new T.SphereGeometry(),panel:new T.PlaneGeometry(),
  shape:new T.MeshStandardMaterial(),plant:new T.MeshStandardMaterial(),grass:new T.MeshStandardMaterial()};
const names={
  'visit-campusLibrary':'合工大翡翠湖校区图书馆',
  'visit-qingyuanWendiange':'安徽大学图书馆 · 文典阁',
  'visit-nanyanLibrary':'南艳湖 · 悦·书房'
};
const usualDetail='沿导视前往书架与阅览长桌。',slipPrompt='领取游戏索书条';
const bookNames=['看懂一座桥','材料与日常','城市步行记录'];
const front=[7.51,9.67],catalog=[4.68,9.67];
const shelf=[-1.60,-5.70,-9.94];

function create(key){
  const notices=[],audio=[],trace=[];
  const room=readingRoom(T,materials,{key,name:names[key]},createCharacterFactory(T),{playGateScan(){audio.push('scan');}});
  let scene;const renderer={render(s){scene=s;}};
  const tick=(code='',dt=0)=>room.frame(renderer,1.6,new Set(code?[code]:[]),dt);
  function axis(i,to){
    const from=room.position[i],dir=i===0?(to>from?'KeyD':'KeyA'):(to>from?'KeyS':'KeyW');
    for(let n=0;Math.abs(room.position[i]-to)>1e-8&&n<850;n++){
      const d=Math.abs(room.position[i]-to),dt=Math.min(.045,d/3.55);
      tick(dir,dt);
      assert.ok(Math.abs(room.position[i]-to)<d,'walk stuck '+JSON.stringify({key,dir,to,pos:room.position}));
    }
    assert.ok(Math.abs(room.position[i]-to)<1e-8);
    trace.push({dir,metres:Math.abs(to-from)});
  }
  const x=v=>axis(0,v),z=v=>axis(1,v);
  function press(title){
    const i=notices.length,ok=room.use((name,body)=>notices.push([name,body])),toast=notices[i];
    assert.equal(toast?.[0],title);
    return {ok,toast};
  }
  const map=()=>{const g=recorder(null);room.drawMap(g);return {arcs:g.arcs,text:g.text};};
  tick();
  const nodes=[],parts=[];
  scene.traverse(o=>{
    nodes.push([o.type,o.name,o.position.toArray(),o.scale.toArray()]);
    if(o.isInstancedMesh)parts.push([o.name,o.count]);
  });
  const routeGrid=[];
  for(let j=-16.5;j<=16.5;j+=.5)for(let i=-13;i<=13;i+=.5)routeGrid.push(room.clear(i,j));
  const identity={nodes:nodes.length,mapHash:hash(map()),nodeHash:hash(nodes),partHash:hash(parts),collisionHash:hash(routeGrid)};
  return {room,x,z,press,map,trace,audio,identity};
}

let seed=4891727,draws=0;
const real=Math.random;
Math.random=()=>{draws++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
try{
  const a=create('visit-campusLibrary'),{room,x,z,press,map}=a;const normalMap=map();
  assert.ok(Math.abs(room.position[1]-15.43)<1e-8&&room.position[2]===Math.PI);
  assert.equal(room.prompt,'出门');assert.equal(room.detail,usualDetail);
  z(front[1]);x(front[0]);
  const studiedFirst=Number(a.trace.reduce((n,row)=>n+row.metres,0).toFixed(2));
  assert.equal(studiedFirst,13.27);
  assert.ok(room.clear(...front));assert.equal(room.prompt,candidate?slipPrompt:'');
  const empty=press(candidate?'先查阅馆藏':undefined);
  if(candidate)assert.match(empty.toast[1],/馆藏索引/);
  assert.equal(room.detail,usualDetail);

  x(6.10);assert.equal(room.prompt,'');
  x(catalog[0]);assert.equal(room.prompt,'查阅馆藏');press(bookNames[0]);
  x(front[0]);assert.equal(room.prompt,candidate?slipPrompt:'');
  const own=press(candidate?'已领取游戏索书条':undefined);
  if(candidate){
    assert.match(own.toast[1],/看懂一座桥.*U · 交通工程.*左侧第1排书架/);
    assert.equal(room.detail,'找书 · '+own.toast[1]);
  }else assert.equal(room.detail,usualDetail);
  x(8.50);assert.equal(room.prompt,candidate?slipPrompt:'');
  x(8.60);assert.equal(room.prompt,'');
  z(7.60);x(front[0]);assert.equal(room.prompt,'');press();
  x(8.60);z(front[1]);x(0);
  assert.deepEqual(map(),normalMap);

  // A different book, then returning it, must not delete the first locator.
  z(shelf[1]);x(-7.20);assert.equal(room.prompt,'取阅《材料与日常》');
  press('取阅《材料与日常》');assert.equal(room.detail,'取阅中 · 材料与日常');
  press('已放回书架');assert.equal(room.detail,candidate?'找书 · '+own.toast[1]:usualDetail);
  x(0);z(shelf[0]);x(-7.20);
  assert.equal(room.prompt,'取阅《看懂一座桥》');press('取阅《看懂一座桥》');
  assert.equal(room.detail,'取阅中 · 看懂一座桥');

  // The original reading, page turn, stand and return keep their identities.
  x(0);z(1.27);x(5.00);assert.equal(room.prompt,'在长桌入座');
  press(bookNames[0]);assert.equal(room.prompt,'翻到下一页');
  const firstPage=room.detail;assert.equal(firstPage,'F 翻页或合书 · W 起身');
  press(bookNames[0]);assert.equal(room.prompt,'起身');press();
  x(0);z(8.93);x(-6.28);assert.equal(room.prompt,'归还图书');press('已还书');
  assert.equal(a.audio.length,1);
  assert.equal(room.detail,usualDetail,'matching pickup consumed the locator before the return');

  // An explicit new print request while holding that book stays non-misleading.
  x(0);z(shelf[0]);x(-7.20);press('取阅《看懂一座桥》');
  x(0);z(front[1]);x(front[0]);
  press(candidate?'这本书已取阅':undefined);
  x(0);z(8.93);x(-6.28);press('已还书');assert.equal(a.audio.length,2);
  assert.equal(room.detail,usualDetail);

  // Subsequent lookups select their own old shelf index, not a stale first entry.
  x(0);z(catalog[1]);x(catalog[0]);press(bookNames[1]);
  x(front[0]);const second=press(candidate?'已领取游戏索书条':undefined);
  if(candidate)assert.match(second.toast[1],/材料与日常.*TB · 工程技术.*左侧第2排书架/);
  x(catalog[0]);press(bookNames[2]);
  x(front[0]);const third=press(candidate?'已领取游戏索书条':undefined);
  if(candidate)assert.match(third.toast[1],/城市步行记录.*TU · 城乡规划.*左侧第3排书架/);
  x(0);z(15.56);assert.equal(room.prompt,'出门');assert.equal(press().ok,false);
  room.dispose();

  const renewed=create('visit-campusLibrary');assert.equal(renewed.room.detail,usualDetail);
  renewed.z(front[1]);renewed.x(front[0]);renewed.press(candidate?'先查阅馆藏':undefined);
  assert.equal(renewed.room.detail,usualDetail);renewed.room.dispose();
  const otherRooms={};
  for(const [id,title] of [['visit-qingyuanWendiange','江淮书院小记'],['visit-nanyanLibrary','湖边的故事']]){
    const r=create(id);
    r.z(catalog[1]);r.x(catalog[0]);assert.equal(r.room.prompt,'查阅馆藏');r.press(title);
    r.x(front[0]);assert.equal(r.room.prompt,'');r.press();
    assert.equal(r.room.detail,usualDetail);
    otherRooms[id]=r.identity;
    r.room.dispose();
  }
  console.log(JSON.stringify({mode:candidate?'slip':'original',firstPrinterWalkMetres:studiedFirst,
    campus:a.identity,otherRooms,rngDraws:draws,source:moduleId.protocol,
    controls:['uncatalogued printer','separate front radius and backside','three exact book matches',
      'wrong shelf retains slip','correct book consumes slip','old reading and return','exit and fresh visit','other two libraries']}));
}finally{Math.random=real;}
