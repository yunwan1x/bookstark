import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {areaAtlas,placeFinder} from '../src/world/area-atlas.js';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';
import {configureBotanicGround,botanicGround,botanicWaterAt} from '../src/landmarks/parks/botanic-terrain.js';

const script=new URL('../src/landmarks/parks/botanic-garden.js',import.meta.url);
const reference=process.env.MZ_BOTANIC_GARDEN_OVERRIDE;
const source=reference?readFileSync(reference,'utf8').replace(/from '(\.[^']+)'/g,
  (_,path)=>"from '"+new URL(path,script).href+"'"):null;
const {botanicGarden}=await import(source?'data:text/javascript;base64,'+Buffer.from(source).toString('base64'):script.href);
const map=JSON.parse(readFileSync(new URL('../src/assets/botanic-map.json',import.meta.url)));
const key='mingzhu.botanic.observations.v1';
const ids=['magnolia','plum','lotus','bonsai','shore'];
const ground=(x,z)=>botanicGround(x,z,0);
const guide='查看植物观察手记';

const THREE={...T,triangulate(flat,holes=[]){
  const end=[...holes,flat.length/2],rings=[0,...holes].map((from,i)=>
    Array.from({length:end[i]-from},(_,n)=>new T.Vector2(flat[(from+n)*2],flat[(from+n)*2+1])));
  return T.ShapeUtils.triangulateShape(rings[0],rings.slice(1)).flat();
}};
class Element {
  dataset={};value='';options=[];
  addEventListener(){}
  setAttribute(){}
  getContext(){
    const image=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
    return new Proxy({canvas:this,createImageData:image,getImageData:(_x,_y,w,h)=>image(w,h),
      createLinearGradient:()=>({addColorStop(){}})},
      {get:(o,k)=>o[k]??(()=>{})});
  }
}
function fixture(start,run){
  const values=new Map(start===undefined?[]:[[key,JSON.stringify(start)]]),notices=[],written=[],chimes=[],barriers=[];
  const scene=new T.Scene(),nodes=new Map();
  const document={getElementById(id){
    if(!nodes.has(id))nodes.set(id,new Element());
    return nodes.get(id);
  },createElement(){return new Element();}};
  const localStorage={getItem:k=>values.get(k)??null,setItem(k,v){values.set(k,v);written.push([k,v]);}};
  const globals={document,localStorage,Image:class {width=448;decode(){return Promise.resolve();}}};
  const previous={};
  for(const [id,value] of Object.entries(globals)){
    previous[id]=Object.getOwnPropertyDescriptor(globalThis,id);
    Object.defineProperty(globalThis,id,{configurable:true,value});
  }
  try{
    configureBotanicGround(map);
    const material=()=>new T.MeshStandardMaterial();
    const materials={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(),ball:new T.SphereGeometry(),
      panel:new T.PlaneGeometry(),shape:material(),plant:material(),grass:material(),treeCover:{add(){}}};
    const area=botanicGarden({T:THREE,materials,seated:()=>({group:new T.Group(),pose(){}})},
      scene,map,ground,{mapFill(){},solid:(...box)=>barriers.push(box),toast:(...copy)=>notices.push(copy),
        audio:()=>({playCheckpoint:()=>chimes.push('checkpoint'),playMissionComplete:()=>chimes.push('complete')}),
        survey:{show(){}}});
    const atlas=areaAtlas([]),select=new Element(),coords={};
    for(const [value,{label,pose}] of Object.entries(area.views)){
      select.options.push({value,textContent:label,dataset:{},parentElement:{label:'合肥植物园与董铺水库'}});
      coords[value]=pose;
    }
    atlas.index(select,coords);
    const finder=placeFinder(select,atlas,document.getElementById('go'),()=>{},()=>{});
    run({area,finder,notices,written,chimes,barriers});
  }finally{
    for(const id of Object.keys(globals))
      if(previous[id])Object.defineProperty(globalThis,id,previous[id]);else delete globalThis[id];
  }
}
const player=(coords,patch={})=>({x:coords[0],z:coords[1],cameraYaw:coords[2],outside:true,
  overview:false,driving:false,cycling:false,...patch});
function useGuide(f){
  const {area,finder,notices}=f;
  const south=finder.match('合肥植物园 · 南门与游览服务');
  assert.equal(south[0].key,'botanicSouth');
  const p=player(south[0].coords);
  assert.equal(area.prompt(p)?.text,guide);
  assert.equal(area.use(p,()=>assert.fail('the gate guide must not take a photo')),true);
  return notices.at(-1);
}
function labelIn(f,copy,id){
  const label=f.area.views['botanic-'+id].label;
  assert.match(copy,/^查找地点搜「.+」，到展签前面向.+拍照$/);
  assert.ok(copy.includes('「'+label+'」'));
  const [match]=f.finder.match(label);
  assert.equal(match.key,'botanic-'+id);
  assert.equal(match.coords,f.area.views['botanic-'+id].pose,'exact existing option coordinates');
}

test('the official south gate marker already exposes the guide; old route and exhibit anchors are dry',()=>{
  fixture(undefined,({area,finder,barriers})=>{
    const south=finder.match('合肥植物园 · 南门与游览服务')[0];
    assert.equal(south.key,'botanicSouth');
    assert.deepEqual(south.coords,area.views.botanicSouth.pose);
    assert.equal(area.prompt(player(south.coords)).text,guide);
    assert.equal(area.prompt(player(south.coords,{overview:true})),null);
    assert.equal(area.prompt(player(south.coords,{outside:false})),null);
    assert.equal(area.prompt(player(area.views.botanicEast.pose)),null);
    const path=id=>pathLine(map.walks[id][2]);
    const outside=path('305870540'),inside=path('266506988');
    const start=outside.locate(...south.coords.slice(0,2),.1);
    assert.ok(start!==null);
    assert.deepEqual(outside.at(outside.length).slice(0,2),inside.at(0).slice(0,2));
    const magnolia=area.sites.find(s=>s.id==='magnolia');
    assert.ok(Math.abs(inside.locate(magnolia.x,magnolia.z,.1)-magnolia.run)<1e-6);
    assert.ok(Math.abs(outside.length-start+magnolia.run-81.5)<.001);
    const check=(x,z)=>{
      assert.equal(botanicWaterAt(x,z),false);
      assert.equal(area.blocked(x,z,0,false),false);
      for(const [X,Z,w,d,_h,_base,yaw=0] of barriers){
        const dx=x-X,dz=z-Z,c=Math.cos(yaw),s=Math.sin(yaw);
        assert.ok(Math.abs(dx*c-dz*s)>w+.25||Math.abs(dx*s+dz*c)>d+.25,'not in a garden solid');
      }
    };
    for(const [trail,a,b] of [[outside,start,outside.length],[inside,0,magnolia.run]]){
      for(let s=a;s<=b;s+=.25)check(...trail.at(s));
    }
    for(const {way,run,x,z,id,label} of area.sites){
      assert.equal(finder.match(label)[0].key,'botanic-'+id);
      assert.ok(Math.abs(path(way).locate(x,z,.1)-run)<.0001);
      assert.equal(area.blocked(x,z,0,false),false);
    }
  });
});

test('board tells a new visitor the actual search name, without taking or storing a photo',()=>{
  fixture(undefined,f=>{
    const [title,copy]=useGuide(f);
    assert.equal(title,'植物观察手记 · 0/5');
    labelIn(f,copy,'magnolia');
    assert.match(copy,/面向玉兰拍照$/);
    assert.deepEqual(f.written,[]);
    assert.deepEqual(f.chimes,[]);
    assert.deepEqual(f.area.progress(),{count:0,total:5,observations:[]});
  });
});

test('walk-up exhibit label, aiming, collection, stored keys and next unrecorded exhibit remain coherent',()=>{
  fixture(['plum'],f=>{
    const {area,notices,written,chimes}=f;
    const magnolia=area.views['botanic-magnolia'].pose,front=player(magnolia),away=player(magnolia,{cameraYaw:magnolia[2]+Math.PI});
    assert.equal(area.prompt(away).text,'查看玉兰展签');
    area.use(away,()=>assert.fail('no photo until facing the plant'));
    assert.match(notices.at(-1)[1],/面向展区拍照收录$/);
    assert.equal(area.photograph(away),false);
    assert.equal(area.prompt(front).text,'拍摄玉兰');
    let requested=0;area.use(front,()=>requested++);
    assert.equal(requested,1);
    assert.deepEqual(written,[],'capture is still explicit');
    assert.equal(area.photograph(front),true);
    assert.deepEqual(written,[[key,JSON.stringify(['plum','magnolia'])]]);
    assert.deepEqual(chimes,['checkpoint']);
    assert.equal(area.photograph(front),false,'no double count');
    assert.equal(area.prompt(front).text,'查看玉兰展签');
    const [title,copy]=useGuide(f);
    assert.equal(title,'植物观察手记 · 2/5');
    labelIn(f,copy,'lotus');
    assert.match(copy,/面向荷花拍照$/);
    assert.equal(written.length,1);
  });
});

test('reopen archived progress, finish the last unchanged photo, and keep the completed message',()=>{
  fixture(ids.slice(0,4),f=>{
    const {area,written,chimes}=f, [title,copy]=useGuide(f);
    assert.equal(title,'植物观察手记 · 4/5');
    labelIn(f,copy,'shore');
    assert.equal(area.photograph(player(area.views['botanic-shore'].pose)),true);
    assert.deepEqual(chimes,['complete']);
    assert.deepEqual(written,[[key,JSON.stringify(ids)]]);
    assert.deepEqual(useGuide(f),['植物观察手记 · 5/5','五种植物已全部收录']);
    assert.deepEqual(area.progress(),{count:5,total:5,observations:ids});
  });
});
