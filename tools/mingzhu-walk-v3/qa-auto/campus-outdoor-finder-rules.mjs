import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const clean=source=>source.replace(/^import .+\n/gm,'').replace(/^export /gm,'');
const mapSource=process.env.MZ_OUTDOOR_MAP_OVERRIDE
 ?readFileSync(process.env.MZ_OUTDOOR_MAP_OVERRIDE,'utf8'):read('ui/drive-map.js');
const catalog=JSON.parse(read('venue-catalog.json')).map(([id,label,title])=>({id,label,title}));
const types=Object.fromEntries(catalog.map(t=>[t.id,t]));
const anchorGroups=[
 [
  ['cuaJingkaiPlaza','安徽城市管理职业学院经开校区 · 南入口广场'],
  ['cuaJingkaiEast','安徽城市管理职业学院经开校区 · 田径场南侧园路'],
  ['maoyiCourts','安徽城市管理职业学院经开校区 · 西侧球场'],
 ],
 [
  ['feixiMainEntry','肥西经开区中心学校本部 · 照山路侧'],
  ['feixiMainYard','肥西经开区中心学校本部 · 楼间广场'],
  ['feixiEastEntry','肥西经开区中心学校 · 东侧广场'],
  ['feixiEastCourts','肥西经开区中心学校 · 东校区球场'],
 ],
 [
  ['universityEastAxis','大学城体育中心 · 东广场'],
  ['universityCentreCourts','大学城体育中心 · 中广场篮球场'],
 ],
 [
  ['furongMedicalCourts','安徽第二医学院芙蓉路校区 · 南侧球场群'],
  ['oval-353374576','安徽第二医学院芙蓉路校区 · 田径场'],
 ],
 [['wenfengGarden','文峰中心 · 圆形广场与游园']],
];
const anchors=anchorGroups.flat();
const existing=[
 ['zhongruiEastCourt','合肥中锐学校 · 小篮球场与广场'],
 ['zhongruiEastBasketball','合肥中锐学校 · 东排篮球场'],
 ['universityYouthPlaza','大学城 · 青年广场'],
 ['mingzhuPrimaryHallPreview','明珠小学 · 教学楼示例'],
 ['visit-stadiumGate','奥体中心主体育场 · 步行入口'],
 ['visit-stadiumGateNW','奥体中心主体育场西北入口 · 步行入口','西北检票口'],
 ['visit-publishingLibraryArcade','新闻出版学院图书馆 · 步行入口'],
];

class Element {
 dataset={};children=[];attributes={};textContent='';value='';offsetHeight=0;open=false;
 style={setProperty(){}};
 classList={contains(){return false},toggle(){},add(){},remove(){}};
 setAttribute(key,value){this.attributes[key]=value}
 removeAttribute(key){delete this.attributes[key]}
 addEventListener(){} focus(){} blur(){}
 showModal(){this.open=true} close(){this.open=false}
 click(){this.onclick?.()}
 append(...children){for(const child of children){if(child instanceof Element)child.parentElement=this;this.children.push(child)}}
 replaceChildren(){this.children=[]}
 querySelector(selector){return ['aside','header'].includes(selector)?new Element():null}
 querySelectorAll(selector){return selector==='button'||selector==='[data-key]'?this.children:[]}
 get options(){return this.children.flatMap(child=>child.value?[child]:child.options)}
}
function open(missing=''){
 const nodes=new Map(), el=id=>{
  if(!nodes.has(id))nodes.set(id,new Element());
  return nodes.get(id);
 };
 const document={getElementById:el,createElement:()=>new Element()};
 const place=new Element(),coords={};
 for(const [[key,title,alias],i] of [...anchors,...existing].map((entry,i)=>[entry,i])){
  const option=new Element();option.value=key;option.textContent=title;
  if(alias)option.dataset.alias=alias;
  place.append(option);
  // Distinct in-memory positions test identity through the UI, not real-world routing.
  if(key!==missing)coords[key]=[40-i,i*.25,.1*i,0];
 }
 const localStorage={
  value:JSON.stringify({favorites:['feixiMainEntry'],recent:[]}),
  getItem(){return this.value},setItem(_,value){this.value=value},
 };
 for(const mode of ['all','venues','saved']){
  const b=new Element();b.dataset.mode=mode;el('drive-quick').append(b);
 }
 let pick,lastPins,selection,destination,planned;
 const canvas={pins(rows){lastPins=rows},show(){},select(){},close(){}};
 const [areaAtlas,placeFinder,driveMap]=vm.runInNewContext(
  clean(read('world/area-atlas.js'))+'\n'+clean(mapSource)+'\n[areaAtlas,placeFinder,driveMap]',{
   document,localStorage,catalog,types,featured:[],iconFor:()=>['','#000',''],
   driveCanvas:(_,__,select)=>{pick=select;return canvas},
   matchMedia:()=>({matches:false}),ResizeObserver:class{observe(){}},requestAnimationFrame(){},cancelAnimationFrame(){},
   metroNetwork:()=>({lines:new Map()}),metroEntries(){},metroPins:()=>new Map(),metroColors:{},
   streetStyles:{},heldPlot:()=>false,precinct:()=>({name:'测试街区',cue:''})
  });
 const atlas=areaAtlas([]);atlas.index(place,coords);
 const places=placeFinder(place,atlas,el('go'),()=>{},()=>{});
 const map=driveMap({nav:{publicStreets:()=>[]},auto:{preview(_,item){planned=item;return {distance:100,away:0}}},
  places,buildings:()=>null,prepare:()=>({x:0,z:0,mode:'foot'}),go:item=>{destination=item},
  select:(item,action)=>{selection={item,action};if(action==='place-star'){place.value=item.key;el('place-star').click()}},
 });
 map.show();
 const row=key=>el('drive-list').children.find(b=>b.dataset.key===key);
 const category=id=>el('drive-venues').children.find(b=>b.dataset.venue===id);
 return {el,map,places,localStorage,coords,row,category,planning:()=>planned,selection:()=>selection,destination:()=>destination,
  keys:()=>el('drive-list').children.map(b=>b.dataset.key).filter(Boolean),
  mode:id=>el('drive-quick').children.find(b=>b.dataset.mode===id).click(),
  search:q=>{el('drive-search').value=q;el('drive-search').oninput()},
  chooseMapPins:keys=>pick(lastPins.filter(p=>keys.includes(p.key)))
 };
}

test('ordinary L search, favorites and entry categories keep the original places',()=>{
 const f=open();
 for(const [key,name] of [...anchors,...existing]){
  f.search(name);assert.equal(f.keys()[0],key,name);
 }
 f.search('');f.mode('saved');assert.deepEqual(f.keys(),['feixiMainEntry']);
 f.mode('venues');
 assert.ok(f.keys().includes('visit-stadiumGateNW'));
 assert.ok(!f.keys().some(key=>anchors.some(([id])=>id===key)));
 assert.match(f.el('drive-count').textContent,/30 类场馆.*个入口/);
 f.category('school').click();assert.deepEqual(f.keys(),['mingzhuPrimaryHallPreview']);
 f.category('stadium').click();f.search('西北检票口');assert.deepEqual(f.keys(),['visit-stadiumGateNW']);
 f.category('library').click();assert.deepEqual(f.keys(),['visit-publishingLibraryArcade']);
});

function openOutdoor(missing){
 const f=open(missing);f.mode('venues');
 const button=f.category('campus-outdoors');
 assert.ok(button,'existing L venue strip exposes the outdoor link');
 assert.equal(button.textContent,'校园与游园外景');button.click();
 assert.equal(button.attributes['aria-pressed'],'true');
 return f;
}

test('viewer lists only the 12 allowlisted outdoor points, grouped with clear Feixi campus names',()=>{
 const f=openOutdoor();
 assert.deepEqual([...f.keys()].sort(),anchors.map(([key])=>key).sort());
 let from=0;
 for(const group of anchorGroups){
  const keys=group.map(([key])=>key).sort();
  assert.deepEqual(f.keys().slice(from,from+keys.length).sort(),keys);
  from+=group.length;
 }
 assert.equal(f.el('drive-count').textContent,'12 处游戏外景点 · 按地点分组');
 assert.equal(f.el('drive-search').placeholder,'搜校园、游园或外景点');
 for(const [key,name] of anchors){
  const [,label]=f.row(key).children,[title,note]=label.children;
  assert.equal(title.textContent,name);
  assert.match(note.textContent,/地图外景点 · 直线 /);
  assert.doesNotMatch(note.textContent,/入口|可进入|组合内景/);
  if(key.startsWith('feixiMain'))assert.match(note.textContent,/^本部 · /);
  if(key.startsWith('feixiEast'))assert.match(note.textContent,/^东校区 · /);
  f.search(name);assert.deepEqual(f.keys(),[key],name);f.search('');
 }
 f.chooseMapPins(['feixiEastEntry','feixiEastCourts']);
 assert.equal(f.el('drive-count').textContent,'此处有 2 处外景，选择地图点位');
 f.search('肥西经开区中心学校 东校区');
 assert.deepEqual(f.keys().sort(),['feixiEastCourts','feixiEastEntry']);
 f.search('合肥中锐学校');assert.deepEqual(f.keys(),[]);
 assert.match(f.el('drive-count').textContent,/没有匹配的外景点/);
 f.category('').click();
 assert.equal(f.el('drive-search').placeholder,'搜场馆、用途、路名');
 assert.match(f.el('drive-count').textContent,/个入口/);
 assert.equal(openOutdoor('oval-353374576').keys().length,11,'no new fallback point is registered');
});

test('outdoor selection routes, travels and favorites using the original L object',()=>{
 const f=openOutdoor(),key='feixiEastEntry',name='肥西经开区中心学校 · 东侧广场';
 const original=f.places.items().find(p=>p.key===key);
 f.row(key).click();
 assert.equal(f.el('drive-destination').textContent,name);
 assert.equal(f.planning(),original);
 assert.equal(original.coords,f.coords[key]);
 assert.equal(original.entrance,undefined);
 assert.equal(original.spec,undefined);
 f.el('drive-star').click();assert.deepEqual(f.selection(),{item:original,action:'place-star'});
 assert.deepEqual(JSON.parse(f.localStorage.value).favorites,[key,'feixiMainEntry']);
 f.el('drive-guide').click();assert.deepEqual(f.selection(),{item:original,action:'place-guide'});
 f.map.show(name);f.row(key).click();
 assert.equal(f.el('drive-start').textContent,'自动步行');
 f.el('drive-start').click();assert.equal(f.destination(),original);
 f.map.show(name);f.row(key).click();f.el('drive-go').click();
 assert.deepEqual(f.selection(),{item:original,action:'go'});
});
