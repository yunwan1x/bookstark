// Headless regression: actual Three scene and walker, Canvas API recorder.
// Run from any directory; optional MZ_HECHAI_SCENES points at a built scenes.js.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {createCharacterFactory} from '../src/characters/characters.js';

function recorder(canvas){
  const arcs=[],text=[];
  const noop=()=>{},gradient=()=>({addColorStop:noop});
  return new Proxy({canvas,arcs,text,fillStyle:'',
    arc(x,y,r){arcs.push([x,y,r,this.fillStyle]);},
    fillText(value){text.push(value);},
    measureText(value){return {width:String(value).length*9};},
    createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})},
    {get:(o,key)=>key in o?o[key]:noop});
}
globalThis.document={createElement(tag){
  assert.equal(tag,'canvas');
  return {width:32,height:32,getContext(){return this.context??=recorder(this);}};
}};
globalThis.Image=class{naturalWidth=128;naturalHeight=128;decode(){return new Promise(()=>{});}};
globalThis.Path2D=class{moveTo(){}lineTo(){}arcTo(){}quadTo(){}quadraticCurveTo(){}bezierCurveTo(){}closePath(){}};
const moduleId=process.env.MZ_HECHAI_SCENES
  ?pathToFileURL(resolve(process.env.MZ_HECHAI_SCENES)):new URL('../src/landmarks/hechai-exhibitions.js',import.meta.url);
const {hechaiExhibition}=await import(moduleId);
const expectedGuide=process.env.MZ_HECHAI_EXPECT_GUIDE!=='0';
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const unit=new T.BoxGeometry(),round=new T.CylinderGeometry(),ball=new T.SphereGeometry(),panel=new T.PlaneGeometry();
const materials={unit,round,ball,panel,shape:new T.MeshStandardMaterial()};

function create(art){
  const entry=art?{key:'visit-hechaiArt',name:'合肥当代美术馆'}:{key:'visit-hechaiAppliances',name:'合肥家电故事馆'};
  const scans=[],notifications=[];
  const room=hechaiExhibition(T,materials,entry,createCharacterFactory(T),
    {playGateScan(){scans.push(true);}});
  let lastScene;
  const renderer={render(scene){lastScene=scene;}};
  const tick=(key='',dt=0)=>room.frame(renderer,1.6,new Set(key?[key]:[]),dt);
  const pressF=()=>room.use((title,body)=>notifications.push([title,body]));
  const map=()=>{
    const g=recorder(null);room.drawMap(g);
    return {arcs:g.arcs,text:g.text};
  };
  function walk(axis,to){
    const i=axis==='x'?0:1,current=()=>room.position[i];
    const key=axis==='x'?(to>current()?'KeyD':'KeyA'):(to>current()?'KeyS':'KeyW');
    for(let n=0;Math.abs(to-current())>1e-8&&n<850;n++){
      const before=current(), dt=Math.min(.045,Math.abs(to-before)/3.55);
      tick(key,dt);
      assert.ok(Math.abs(to-current())<Math.abs(to-before),'walker blocked on '+axis+' to '+to+' at '+JSON.stringify(room.position));
    }
    assert.ok(Math.abs(to-current())<1e-8,JSON.stringify(room.position));
  }
  tick();
  const nodes=[],meshParts=[];lastScene.traverse(o=>{
    nodes.push([o.type,o.name,o.position.toArray(),o.scale.toArray()]);
    if(o.isInstancedMesh)meshParts.push([o.name,o.count]);
  });
  const clear=[];
  for(let z=-26;z<=35;z+=.5)for(let x=-17;x<=17;x+=.5)clear.push(room.clear(x,z));
  const identity={nodes:nodes.length,parts:meshParts.length,meshHash:digest(meshParts),sceneHash:digest(nodes),clearHash:digest(clear)};
  return {room,tick,pressF,map,walk,scans,notifications,identity,lastScene};
}

const random=Math.random;
let rng=609115,draws=0;
Math.random=()=>{draws++;rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/2**32;};
try{
  const home=create(false),{room,walk,map,pressF,tick}=home;
  assert.deepEqual(room.position,[0,32.35,Math.PI,0]);
  const initial=map();
  assert.equal(initial.arcs.length,1);
  assert.equal(initial.arcs[0][3],'#d7bf88');
  walk('x',-9.75);walk('z',31.13);
  assert.equal(room.prompt,'询问参观路线');
  assert.equal(pressF(),true);
  const open=map();
  assert.deepEqual(open.text,initial.text);
  assert.deepEqual(open.arcs.slice(0,1),initial.arcs);
  assert.equal(open.arcs.length,expectedGuide?4:1);
  assert.equal(home.scans.length,0,'original route advice has no gate scan');
  if(expectedGuide){
    assert.equal(room.prompt,'关闭参观导览');
    assert.equal(home.notifications.at(-1)[0],'参观导览已开启');
    assert.match(home.notifications.at(-1)[1],/小地图.*老电视.*维修铺.*装配线.*上完灯带台阶/);
    const scale=147/61;
    const actual=open.arcs.slice(1);
    for(const [i,[x,z]] of [[-12.9,5.51],[8.91,10.55],[0,-8.24]].entries()){
      const [mx,mz,r,tint]=actual[i];
      assert.ok(Math.abs(mx-(98+x*scale))<1e-8);
      assert.ok(Math.abs(mz-(108+(z-4.5)*scale))<1e-8);
      assert.equal(r,3);assert.equal(tint,'#89f0df');
    }
  }else assert.equal(home.notifications.at(-1)[0],'询问参观路线');
  pressF();
  const closed=map();
  assert.deepEqual(closed,initial);
  assert.equal(room.prompt,'询问参观路线');
  if(expectedGuide)assert.equal(home.notifications.at(-1)[0],'参观导览已关闭');
  pressF();
  const enabled=map();
  walk('x',0);walk('z',15.5);walk('x',-12.9);walk('z',5.51);
  assert.equal(room.prompt,'打开老电视');
  for(const name of ['晚间天气','厂区纪事','老电视已关闭']){
    assert.equal(pressF(),true);
    assert.equal(home.notifications.at(-1)[0],name);
  }
  walk('z',15.5);walk('x',8.91);walk('z',10.55);
  assert.equal(room.prompt,'查看维修铺');pressF();assert.equal(home.notifications.at(-1)[0],'查看维修铺');
  walk('z',15.5);walk('x',0);walk('z',-8.24);
  assert.equal(room.prompt,'启动装配线演示');
  const trays=()=>{const x=[];home.lastScene.traverse(o=>{if(o.name==='输送线 · 装配托盘')x.push(o.position.x);});return x;};
  assert.equal(trays().length,6);
  const atRest=trays();pressF();assert.equal(room.prompt,'暂停装配线演示');
  tick('',.25);assert.notDeepEqual(trays(),atRest);
  pressF();const stopped=trays();tick('',.25);assert.deepEqual(trays(),stopped);
  assert.equal(home.scans.length,5);
  assert.deepEqual(map(),enabled);
  walk('z',33.96);assert.equal(room.prompt,'返回合柴步道');assert.equal(pressF(),false);
  room.dispose();
  const revisited=create(false);assert.deepEqual(revisited.map(),initial);revisited.room.dispose();

  const art=create(true),artMap=art.map();
  art.walk('x',-7.7);art.walk('z',25.01);
  assert.equal(art.room.prompt,'查看参观导览');assert.equal(art.pressF(),true);
  assert.equal(art.notifications.at(-1)[0],'查看参观导览');
  assert.deepEqual(art.map(),artMap);
  art.walk('z',26.35);art.walk('x',0);art.walk('z',27.96);
  assert.equal(art.pressF(),false);art.room.dispose();
  console.log(JSON.stringify({mode:expectedGuide?'guide':'original',marks:[initial.arcs.length,open.arcs.length,closed.arcs.length,revisited.map().arcs.length],
    deskPath:10.97,controls:'TV channels, repair, belt start/pause, both exits, new visit, original Art guide',
    home:home.identity,art:art.identity,rngDraws:draws}));
}finally{Math.random=random;}
