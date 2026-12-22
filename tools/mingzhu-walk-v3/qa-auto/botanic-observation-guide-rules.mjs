import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {areaAtlas,placeFinder} from '../src/world/area-atlas.js';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';
import {autoTravel} from '../src/vehicles/auto-travel.js';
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
function fixture(start,run,garden=botanicGarden){
  const values=new Map(start===undefined?[]:[[key,JSON.stringify(start)]]),notices=[],written=[],chimes=[],barriers=[];
  const scene=new T.Scene(),nodes=new Map(),actors=[];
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
    const area=garden({T:THREE,materials,seated:()=>{
      const person={group:new T.Group(),pose(){}};actors.push(person.group);return person;
    }},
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
    run({area,finder,notices,written,chimes,barriers,scene,materials,actors});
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

// Run the same constructor without the one decoration entry point. The formal
// previous file is also accepted here for source/bundle acceptance comparisons.
const eastPondHook='  eastPondLotus(k,map,ground);\n';
const parkBefore=process.env.MZ_BOTANIC_LOTUS_BASE?readFileSync(process.env.MZ_BOTANIC_LOTUS_BASE,'utf8'):
  readFileSync(script,'utf8').replace(eastPondHook,'');
const baseModule=parkBefore.replace(/from '(\.[^']+)'/g,(_,path)=>"from '"+new URL(path,script).href+"'");
const priorGarden=(await import('data:text/javascript;base64,'+Buffer.from(baseModule).toString('base64'))).botanicGarden;

function materialBatches(scene,materials){
  const turf=scene.children.find(g=>g.name==='合肥植物园 · 展区绿化与设施');
  return Object.fromEntries(turf.children.filter(n=>n.isInstancedMesh&&n.material===materials.shape).map(n=>
    [n.geometry.type,{bounds:[...n.boundingSphere.center.toArray(),n.boundingSphere.radius],count:n.count,
      transforms:Array.from(n.instanceMatrix.array),colours:Array.from(n.instanceColor.array)}]));
}
function measure(garden){
  const original=Math.random;
  let calls=0,state=0x72616e64,result;
  Math.random=()=>{calls++;state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  try{
    fixture(undefined,({area,scene,materials,actors,barriers,notices,written})=>{
      const view=area.views.botanicEast.pose,approach=pathLine(map.walks['835707270'][2]);
      const start=approach.locate(...view.slice(0,2),.1),bridge=pathLine(map.walks['835707271'][2]);
      const inner=pathLine(map.walks['93411994'][2]);
      assert.ok(start!==null,'the east entry is on the old exterior pavement');
      assert.ok(Math.abs(start-30.724)<.025);
      assert.deepEqual(approach.at(0).slice(0,2),bridge.at(bridge.length).slice(0,2));
      assert.ok(inner.locate(...bridge.at(0).slice(0,2),.11)!==null,'the original bridge reaches inner paving');
      for(const [path,a,b] of [[approach,0,start],[bridge,0,bridge.length]])for(const sign of [-1,1]){
        for(let d=0;d<=b-a+.25;d+=.25){
          const s=sign>0?Math.min(b,a+d):Math.max(a,b-d),[x,z,yaw]=path.at(s);
          for(const shoulder of [-.85,0,.85]){
            const xSafe=x+Math.cos(yaw)*shoulder,zSafe=z-Math.sin(yaw)*shoulder;
            assert.equal(area.blocked(xSafe,zSafe,0,false),false,'original east approach/deck stays dry');
            assert.ok(barriers.every(([X,Z,w,l,_h,_base,rot=0])=>{
              const dx=xSafe-X,dz=zSafe-Z,c=Math.cos(rot),s=Math.sin(rot);
              return Math.abs(dx*c-dz*s)>w+.19||Math.abs(dx*s+dz*c)>l+.19;
            }),'walkers stay clear of all garden solids');
          }
        }
      }
      assert.equal(area.prompt(player(view)),null,'no new east entrance F action');
      assert.equal(area.prompt(player(area.views.botanicSouth.pose)).text,guide);
      const actorPoses=[];
      for(const [s,t,fast] of [[bridge.length,7,true],[bridge.length/2,18,false],[0,49,true]]){
        area.update(player(bridge.at(s)),t,false,false,fast);
        actorPoses.push(actors.map(g=>[g.name,g.visible,...g.position.toArray(),g.rotation.y]));
      }
      result={batches:materialBatches(scene,materials),calls,barriers,actorPoses,notices,written,
        places:area.views,sites:area.sites,routeLength:start+bridge.length};
    },garden);
    return result;
  }finally{Math.random=original;}
}

test('the east-water-garden bed uses only the old shape batches and preserves the original route, actors and RNG',()=>{
  const A=measure(priorGarden),B=measure(botanicGarden);
  for(const key of ['calls','barriers','actorPoses','notices','written','places','sites','routeLength']){
    assert.deepEqual(B[key],A[key],key);
  }
  assert.equal(B.actorPoses[0].length,38);
  const names=Object.keys(A.batches);assert.deepEqual(Object.keys(B.batches),names);
  const trail=pathLine(map.walks['835707271'][2]),[level]=map.ponds['95475353'];
  const M=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3(),newParts={};
  const stemColours=new Set(['#617859','#70804b'].map(c=>new T.Color(c).toArray().map(Math.fround).join(',')));
  for(const name of names){
    const A1=A.batches[name],B1=B.batches[name];
    assert.deepEqual(B1.bounds,A1.bounds,'shared batch frustum bounds '+name);
    assert.deepEqual(B1.transforms.slice(0,16*A1.count),A1.transforms,`original ${name} matrices`);
    assert.deepEqual(B1.colours.slice(0,3*A1.count),A1.colours,`original ${name} paints`);
    newParts[name]=B1.count-A1.count;
    for(let i=A1.count;i<B1.count;i++){
      M.fromArray(B1.transforms,i*16).decompose(p,q,scale);
      assert.ok([p.x,p.y,p.z,scale.x,scale.y,scale.z].every(Number.isFinite));
      assert.ok(p.y>level&&p.y<level+1.1,'whole pond feature is near the old water surface');
      for(const x of [-.38,0,.38])for(const z of [-.38,0,.38]){
        assert.equal(botanicWaterAt(p.x+x,p.z+z),true,'plant footprint never leaves the pond');
        assert.ok(trail.locate(p.x+x,p.z+z,5.7)===null,'plant footprint never reaches the walking strip');
      }
      if(name==='CylinderGeometry'&&stemColours.has(B1.colours.slice(i*3,i*3+3).join(','))){
        assert.ok(Math.abs(p.y-scale.y*.5-level)<.00001,'each stem rises continuously from the real water');
      }
      assert.ok(bridgeNorth(p.x,p.z)>0,'the whole patch is on the south side of the east bridge');
    }
  }
  assert.deepEqual(newParts,{BoxGeometry:0,CylinderGeometry:96,SphereGeometry:40});
  assert.ok(Math.abs(B.routeLength-46.761)<.025);
  console.log('East pond vegetation: old geometry / actor hashes and random calls unchanged',
    {rng:A.calls,count:newParts,eastApproachAndBridge:B.routeLength});
  function bridgeNorth(x,z){
    const [[a,b],[X,Z]]=map.walks['835707271'][2];
    return (X-a)*(z-b)-(Z-b)*(x-a);
  }
});

const southGarden='botanicSouth',magnoliaGarden='botanic-magnolia';
const oldPaths=['305870540','266506988'].map(id=>pathLine(map.walks[id][2]));
function travelFixture(f){
  const {area,barriers}=f,events=[],hud=[],arrivals=[],networks=[];
  const option=(key)=>({key,coords:area.views[key].pose,text:area.views[key].label});
  const start=(key)=>({...player(area.views[key].pose),level:0,speed:0,bodyYaw:area.views[key].pose[2]});
  const clear=(a,b,limit=Infinity)=>{
    const dx=b.x-a.x,dz=b.z-a.z,total=Math.hypot(dx,dz),len=Math.min(total,limit);
    const count=Math.max(1,Math.ceil(len/.175));
    for(let i=1;i<=count;i++){
      const d=len*i/count,f=total?d/total:0,x=a.x+dx*f,z=a.z+dz*f;
      if(botanicWaterAt(x,z)||!oldPaths.some(path=>path.locate(x,z,1.05)!==null))return false;
      for(const [X,Z,w,l,_h,_base,rot=0] of barriers){
        const a=x-X,b=z-Z,c=Math.cos(rot),s=Math.sin(rot);
        if(Math.abs(a*c-b*s)<w+.22&&Math.abs(a*s+b*c)<l+.22)return false;
      }
    }
    return true;
  };
  const create=(footSurface=clear)=>autoTravel({network:mode=>{
    networks.push(mode);
    return {route:(p,t)=>[p,{x:p.x+2.5,z:p.z+1},{...t,local:true,way:'existing-graph'}]};
  },footSurface,placeWalk:(p,item,ok)=>area.walkingRoute(p,item,ok),clear,
  arrive:(item,gap,mode)=>arrivals.push([item.key,gap,mode]),notify:(...notes)=>events.push(notes),hud:(...m)=>hud.push(m)});
  function advance(auto,p,ticks){
    for(let j=0;j<ticks&&auto.active;j++){
      const n=auto.tick(p,.035);
      if(!n){p.speed=0;continue;}
      const x=p.x+Math.sin(n.heading)*n.speed*.035,z=p.z+Math.cos(n.heading)*n.speed*.035;
      assert.ok(clear(p,{x,z}),'travel controller stays on original paving even as it turns');
      Object.assign(p,{x,z,bodyYaw:n.heading,speed:n.speed});
    }
  }
  return {create,option,start,advance,clear,events,hud,arrivals,networks};
}

test('both south garden auto-walk directions take the actual connected paving and keep the original interaction',()=>{
  fixture(undefined,f=>{
    const {create,option,start,advance,arrivals,hud,networks}=travelFixture(f),auto=create();
    for(const [from,to] of [[southGarden,magnoliaGarden],[magnoliaGarden,southGarden]]){
      const p=start(from),target=option(to);
      // The map's prepared state has no live heading or camera fields.
      const preview=auto.preview({x:p.x,z:p.z,level:p.level,outside:p.outside,mode:'foot'},target,'foot');
      assert.ok(Math.abs(preview.distance-81.5)<.001);
      assert.equal(preview.away,0);assert.equal(preview.points.length,3);
      assert.ok(preview.points.every(point=>point.local===true));
      assert.ok(auto.start(p,target,'foot'));assert.equal(auto.mode,'foot');
      advance(auto,p,2500);
      assert.equal(auto.active,false);assert.deepEqual(hud.at(-1),[null]);
      const [x,z,yaw]=target.coords;assert.ok(Math.hypot(x-p.x,z-p.z)<.59);
      assert.equal(f.area.prompt({...p,cameraYaw:yaw})?.text,to===magnoliaGarden?'拍摄玉兰':guide);
    }
    assert.deepEqual(arrivals,[[magnoliaGarden,1,'foot'],[southGarden,1,'foot']]);
    assert.deepEqual(networks,[],'the old city graph has no work for the two verified park endpoints');
  });
});

test('park walking obeys the original stop control and falls back outside this verified pair or when blocked',()=>{
  fixture(undefined,f=>{
    const {create,option,start,advance,events,hud,arrivals,networks}=travelFixture(f),auto=create();
    const p=start(southGarden),target=option(magnoliaGarden);
    assert.ok(auto.start(p,target,'foot'));advance(auto,p,80);
    assert.ok(auto.active&&Math.hypot(p.x-target.coords[0],p.z-target.coords[1])>70);
    auto.stop('已停止自动前往');assert.deepEqual(events.at(-1),['已停止自动前往',undefined]);
    assert.deepEqual(hud.at(-1),[null]);assert.equal(auto.tick(p,1),null);assert.deepEqual(arrivals,[]);
    for(const [origin,item,mode] of [[p,option('botanicEast'),'foot'],[p,target,'car'],[p,target,'bike'],
      [p,{...target,task:true},'foot'],[{...p,level:1},target,'foot'],[{...p,x:p.x+3.3},target,'foot']]){
      assert.equal(auto.preview(origin,item,mode).points.some(q=>q.way==='existing-graph'),true);
    }
    assert.equal(create(()=>false).preview(start(southGarden),target,'foot').points.some(q=>q.way==='existing-graph'),true);
    assert.equal(networks.length,7);
  });
});
