import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {dashuPark} from '../src/landmarks/parks/dashu-park.js';
import {configureDashuGround,dashuGround} from '../src/landmarks/parks/dashu-terrain.js';

const parkURL=new URL('../src/landmarks/parks/dashu-park.js',import.meta.url);
const reference=process.env.MZ_DASHU_HIKE_BASE;
const previousPark=reference&&(await import('data:text/javascript;base64,'+Buffer.from(
  readFileSync(reference,'utf8').replace(/from '(\.[^']+)'/g,(_,ref)=>"from '"+new URL(ref,parkURL).href+"'")
).toString('base64'))).dashuPark;
const read=rel=>readFileSync(new URL(rel,import.meta.url),'utf8');
const map=JSON.parse(read('../src/assets/dashu-map.json'));
map.zoo=JSON.parse(read('../src/assets/zoo-map.json'));
const metro=JSON.parse(read('../src/assets/botanic-map.json')).stations.dashu[1].find(([, ,label])=>label==='C');
const ground=(x,z)=>dashuGround(x,z,0);
const sceneDoc=read('../src/core/integration.js');
const readingPrompt=sceneDoc.match(/^ {2}if\(reading\)return \{reading,prompt:[^\n]+$/m)?.[0];
const readingAction=sceneDoc.match(/^ {2}if\(target\.reading\)\{\n[\s\S]*?^ {2}\}/m)?.[0];
assert.ok(readingPrompt&&readingAction,'use the actual prompt and interaction branches');
const choose=new Function('__mzDashu','reading',readingPrompt);
const use=new Function('__mzDashu','target','vxt','H','__mzGame',readingAction);

class Canvas {
  getContext(){
    const gradient={addColorStop(){}};
    return new Proxy({canvas:this,createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
      measureText:s=>({width:s.length*10}),getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>o[k]??(()=>{})});
  }
}
function fixture(fn,build=dashuPark){
  const constructors=[],actors=[],barriers=[],cover=[],messages=[],storage=[];
  const count=new Set(['Group','BufferGeometry','CanvasTexture','Mesh','InstancedMesh','MeshStandardMaterial','MeshBasicMaterial']);
  const wrapped=new Map();
  const T=new Proxy({...THREE,triangulate(flat,holes=[]){
    const end=[...holes,flat.length/2];
    const rings=[0,...holes].map((from,i)=>Array.from({length:end[i]-from},(_,n)=>new THREE.Vector2(flat[(from+n)*2],flat[(from+n)*2+1])));
    return THREE.ShapeUtils.triangulateShape(rings[0],rings.slice(1)).flat();
  }},{get(o,k){
    const v=o[k];
    if(!count.has(k))return v;
    if(!wrapped.has(k))wrapped.set(k,new Proxy(v,{construct(target,args,self){
      constructors.push(k);return Reflect.construct(target,args,self);
    }}));
    return wrapped.get(k);
  }});
  const material=()=>new T.MeshStandardMaterial();
  const mats={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(),ball:new T.SphereGeometry(),
    panel:new T.PlaneGeometry(),shape:material(),plant:material(),grass:material(),
    treeCover:{add:(...a)=>cover.push(['tree',...a]),shrub:(...a)=>cover.push(['shrub',...a])}};
  const root=new T.Scene(),safety={createElement:()=>new Canvas()};
  const globals={document:safety,Image:class {decode(){return Promise.resolve();}},
    localStorage:{getItem:k=>{storage.push(['get',k]);return null;},setItem:(...a)=>storage.push(['set',...a])}};
  const saved=new Map(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for(const [k,v] of Object.entries(globals))Object.defineProperty(globalThis,k,{configurable:true,value:v});
  try{
    configureDashuGround(map);
    const area=build({T,materials:mats,seated(style,child,role){
      const group=new T.Group(),rig={};
      for(const name of ['torso','head','thighL','thighR','shinL','shinR','footL','footR','armL','armR','forearmL','forearmR'])
        rig[name]=new T.Object3D();
      group.add(rig.torso);
      const rec={style,child,role,group,rig,pose(){}};
      actors.push(rec);return rec;
    }},root,map,ground,{mapFill(){},solid:(...a)=>barriers.push(a),toast:(...a)=>messages.push(a),features:map.features,metro});
    const marker=root.getObjectByName('大蜀山 · 徒步路标');
    const player=([x,z,yaw],extra={})=>({x,z,yaw,outside:true,overview:false,driving:false,cycling:false,...extra});
    const tick=(pose,t,extra)=>area.update(player(pose,extra),t,false,false,true);
    const rows=()=>{
      const out=[];
      root.traverse(o=>out.push([o.type,o.name,o.parent?.name,o.visible,...o.position.toArray(),
        o.geometry?.attributes.position?.count??0,o.geometry?.index?.count??0,o.count??0]));
      return out;
    };
    fn({area,tick,marker,rows,constructors,actors,barriers,cover,messages,storage});
  }finally{
    for(const [k,v] of saved)if(v)Object.defineProperty(globalThis,k,v);else delete globalThis[k];
  }
}

test('old east gate F visibly starts, absorbs a repeated input and cancels only a displayed action, then starts fresh',()=>{
  fixture(({area,tick,marker,messages,storage,constructors})=>{
    const east=area.views.dashuEast.pose,sign=area.read(...east.slice(0,2));
    assert.equal(sign.hike,true);
    assert.ok(Math.hypot(east[0]-sign.x,east[1]-sign.z)<3.0);
    const shown={textContent:'开始东线徒步 F',hidden:false};
    const actual=()=>choose(area,sign);
    const click=t=>use(area,actual(),1000*t,id=>{assert.equal(id,'indoor-prompt');return shown;},{showToast:(...a)=>messages.push(a)});
    const fixed=constructors.length;
    assert.equal(actual().prompt,'开始东线徒步');assert.equal(click(35),true);
    tick(east,35.06);assert.equal(marker.visible,true);
    assert.equal(actual().prompt,'取消东线徒步');
    shown.textContent='取消东线徒步 F';
    click(35.30);assert.equal(messages.length,1,'even with the new label, the same double tap does not cancel');
    shown.textContent='开始东线徒步 F';
    click(36);assert.equal(messages.length,1,'stale start label cannot cancel even after debounce');
    shown.textContent='取消东线徒步 F';
    shown.hidden=true;
    click(37);assert.equal(messages.length,1,'hidden control is not an announced cancellation');
    shown.hidden=false;
    click(38);assert.equal(marker.visible,false);
    assert.equal(actual().prompt,'开始东线徒步');
    assert.deepEqual(messages.map(a=>a[0]),['东线徒步开始','已取消东线徒步']);
    tick(area.checkpoints[0].at,40);
    assert.equal(messages.length,2,'abandoned passing checkpoint must not record a completion');
    assert.equal(marker.visible,false);
    click(41);assert.equal(messages.length,2,'stale cancel label cannot start again');
    shown.textContent='开始东线徒步 F';
    click(44);assert.match(messages.at(-1)[1],/下一站 林间歇脚点/);
    for(const [i,{at}] of area.checkpoints.entries())tick(at,52+i*16);
    assert.deepEqual(messages.slice(-4).map(a=>a[0]),['到达林间歇脚点','到达蜀山二环路','到达石阶中段','东线徒步完成']);
    assert.match(messages.at(-1)[1],/^56 秒/,'timing starts from the second, not the abandoned run');
    assert.equal(marker.visible,false);assert.equal(area.hikePrompt,'开始东线徒步');
    assert.equal(constructors.length,fixed,'no new scenery, materials or renderer resources from the interaction');
    assert.deepEqual(storage,[],'the new control did not read/write historical progress');
  });
});

test('inactive and neighbouring reading controls keep their original actions/wording',()=>{
  fixture(({area,messages})=>{
    const ordinary={title:'半边街游客服务',sub:'原看牌内容'};
    const target=choose(area,ordinary);
    assert.equal(target.prompt,'查看半边街游客服务铭牌');
    assert.equal(use(area,target,125,H=>{assert.fail('ordinary sign must not use hike UI guard '+H);},
      {showToast:(...a)=>messages.push(a)}),true);
    assert.deepEqual(messages,[[ordinary.title,ordinary.sub]]);
    assert.equal(area.hikePrompt,'开始东线徒步');
  });
});

test('same initial renderer allocations, walkers, routes and unchanged check-point outcome as old official source',()=>{
  if(!previousPark){
    fixture(({area})=>{
      assert.ok(area.views.dashuEast);
      assert.equal(area.checkpoints.length,4);
      assert.ok(Math.abs(area.main.length-718.80871449)<1e-6);
    });
    return;
  }
  const compare=build=>{
    let signature;
    fixture(({area,tick,rows,actors,barriers,cover,constructors,messages})=>{
      const init=rows();
      const maker=constructors.slice();
      const ancestry=actors.map(x=>[x.style,x.child,x.role,x.group.name,x.group.parent?.name]);
      area.start(110);
      const samples=[];
      for(const [i,{at}] of area.checkpoints.entries()){
        tick(at,120+i*21);
        samples.push(actors.map(x=>[x.group.visible,...x.group.position.toArray(),x.group.rotation.y]));
      }
      signature={init,maker,ancestry,samples,barriers,cover,checkpoint:area.checkpoints,views:area.views,messages};
    },build);
    return signature;
  };
  assert.deepEqual(compare(dashuPark),compare(previousPark));
});
