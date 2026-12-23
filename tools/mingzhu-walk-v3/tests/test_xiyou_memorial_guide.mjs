import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {districtMarkers,xiyouMemorialGuideAt} from '../src/world/district-markers.js';

const anchor=[2787.809908,-81.600702],sign=[2782.481884,-84.225157];
const front=(p=anchor)=>Math.atan2(sign[0]-p[0],sign[1]-p[1]);
const layout=readFileSync(new URL('../src/core/integration.js',import.meta.url),'utf8');
const choicesSource=layout.slice(layout.indexOf('function __mzStreetChoices(){'),layout.indexOf('function __mzGetStreetChoice(choices){'));
const noz=()=>{};
const title='盛习友纪念馆 · 馆前介绍（游戏）';
const source='https://bio.hfnu.edu.cn/info/2842/28371.htm';

function pureGuide(p=anchor,h=0,angle=front(p)){return xiyouMemorialGuideAt(...p,h,angle);}
function localTown(){
 const t=districtMarkers({},null,null,noz,noz,null,null,null);
 // No landmarks are mounted in this off-map-free unit fixture; it only supplies
 // the current original overview mode to the existing outing/reading state.
 t.update(49999,49999,false,0);return t;
}
function originalChoice({pos=anchor,level=0,yaw=front(pos),walking=true,oldDoor,oldOwn,oldSample,oldGuide,oldTaxi,driving=false,overview=false,inside=false}={}){
 const glance=localTown();
 const door=oldDoor?{key:'ordinary-door',x:pos[0],z:pos[1],name:'原建筑门'}:null;
 const x=oldOwn?pos[0]:600,z=oldOwn?pos[1]:700;
 const fallback={prompt:'原有示例入口',marker:{key:'legacy-sample',x:pos[0],z:pos[1]}};
 const fixture={
  h9:true,d9:driving,f9:overview,C9:inside,o9:pos[0],s9:pos[1],a9:level,__mzCamYaw:yaw,
  E9:null,v9:null,_9:null,__mzGarageActive:false,__mzHitch:false,__mzTaxi:{aboard:false,prompt:()=>oldTaxi?'叫车':''},
  __mzBus:{aboard:false},__mzBike:{nearby:noz,riding:false},__mzBench:false,__mzLandmarks:{prompt:false},Ubt:noz,Wbt:noz,Jbt:noz,Xbt:noz,
  __mzStreetTarget(collect){if(door)collect(door);},
  __mzDoorAction(d){return {door:d,prompt:'原建筑门'};},
  __mzBuildings:{nearby:()=>[]},__mzSections:{},
  K:()=>0,
  F9:{position:{x,y:level,z}},__mzFindStreetCar:noz,__mzMayHail:()=>false,
  __mzTown:{walkGuide:()=>oldGuide?{key:'legacy-guide',prompt:'原街巷资料'}:null,memorialGuide:glance.memorialGuide},
  __mzAccessOnFoot:()=>walking,__mzTimesSampleTarget:()=>oldSample?fallback:null,__mzDispatchPlayer:()=>null,__mzTaxiPlayer:()=>null};
 return vm.runInNewContext(choicesSource+'\n__mzStreetChoices();',fixture);
}

test('existing forecourt introduction is game-labelled, factual and can be read repeatedly',()=>{
 const t=localTown(),text=[];
 assert.equal(t.memorialGuide(...anchor,0,front()).name,title);
 assert.equal(t.memorialGuide(2787.7484,-81.5381,0,front()).key,'xiyouMemorialIntro');
 const p=t.memorialGuide(...anchor,0,front());
 assert.equal(p.kind,'walkGuide');assert(!p.door&&!p.coords&&!p.sourceUrl);
 assert(!t.views.has('xiyouMemorialIntro'));
 t.use(p,(...args)=>text.push(args));t.use(p,(...args)=>text.push(args));
 assert.equal(text[0][0],title);
 assert.match(text[0][1],/真实纪念馆通过照片与文字纪念“爱民模范”盛习友。资料：合肥师范学院。/);
 assert.deepEqual(text[0],text[1]);
 assert(readFileSync(new URL('../src/world/district-markers.js',import.meta.url),'utf8').includes(source));
});

test('same verified original ground radius, front-facing and no exterior prompt at the old venue or car',()=>{
 assert(pureGuide([anchor[0]+1.345,anchor[1]]));
 assert(!pureGuide([anchor[0]+1.355,anchor[1]]));
 assert(!pureGuide([anchor[0],anchor[1]+1.355]));
 assert(!pureGuide([2792.951802,-71.224121]));
 assert(!pureGuide([2767.78,-82.58]));
 assert(!pureGuide(anchor,.49));assert(!pureGuide(anchor,-2));assert(!pureGuide(anchor,NaN));
 assert(pureGuide(anchor,0,front()+.35));
 assert(!pureGuide(anchor,0,front()+Math.PI));
 assert(!pureGuide(anchor,0,Infinity));
 const t=localTown();t.update(49999,49999,true,.1);
 assert(!t.memorialGuide(...anchor,0,front()));
});

test('only the real last-choice F fallback offers the card and every previous option takes priority',()=>{
 const keys=(options)=>Array.from(originalChoice(options),o=>o.key);
 assert.deepEqual(keys({}),['street-xiyouMemorialIntro']);
 assert.deepEqual(keys({oldDoor:true}),['street-ordinary-door']);
 assert.deepEqual(keys({oldOwn:true}),['own']);
 assert.deepEqual(keys({oldSample:true}),['street-legacy-sample']);
 assert.deepEqual(keys({oldTaxi:true}),[]);
 assert.deepEqual(keys({oldTaxi:true,oldSample:true}),[]);
 assert.deepEqual(keys({oldGuide:true}),['street-legacy-guide']);
 assert.deepEqual(keys({oldGuide:true,oldSample:true}),['street-legacy-guide']);
 assert.deepEqual(keys({walking:false}),[]);
 assert.deepEqual(keys({overview:true}),[]);
 assert.deepEqual(keys({inside:true}),[]);
 assert.deepEqual(keys({driving:true}),[]);
 assert.deepEqual(keys({yaw:front()+Math.PI}),[]);
 assert.deepEqual(keys({pos:[anchor[0]+2,anchor[1]]}),[]);
});
