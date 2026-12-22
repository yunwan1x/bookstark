import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const base=process.env.MZ_STADIUM_MENU_BASELINE;
const read=name=>readFileSync(join(base||root,name),'utf8');
const js=name=>read(name).replace(/^import .+\n/gm,'').replace(/^export /gm,'');
const northwest='visit-stadiumGateNW', southeast='visit-stadiumGate';
const fullName='奥体中心主体育场西北入口', sign='西北检票口';

class Element {
 dataset={};children=[];textContent='';value='';offsetHeight=0;open=false;
 style={setProperty(){}};
 classList={contains(){return false},toggle(){},add(){},remove(){}};
 setAttribute(){} removeAttribute(){} addEventListener(){} focus(){} blur(){}
 showModal(){this.open=true}
 close(){this.open=false}
 append(...children){for(const child of children){if(child instanceof Element)child.parentElement=this;this.children.push(child)}}
 replaceChildren(){this.children=[]}
 querySelector(selector){return ['aside','header'].includes(selector)?new Element():null;}
 querySelectorAll(selector){return selector==='button'||selector==='[data-key]'?this.children:[]}
 get options(){return this.children.flatMap(child=>child.value?[child]:child.options);}
}
class Option extends Element {
 constructor(text,key){super();this.textContent=text;this.value=key;}
}

test('northwest stadium finder uses the existing option and destination without broadening other venue aliases',()=>{
 const nodes=new Map(), el=id=>{
  if(!nodes.has(id))nodes.set(id,new Element());
  return nodes.get(id);
 };
 const document={getElementById:el,createElement:()=>new Element()};
 const place=new Element(), e9={};
 const gates=[
  {key:southeast,name:'奥体中心主体育场',kind:'stadium'},
  {key:northwest,name:fullName,kind:'stadium'},
  {key:'visit-luogangTerminalDoor',name:'骆岗旧航站楼',kind:'airport'},
 ];
 const destinations=new Map(gates.map(({key},index)=>[key,[index+1,index+2,.26,0]]));
 const integration=read('src/core/integration.js');
 const registration=integration.slice(integration.indexOf('  const venuesGroup='),integration.indexOf('  const oldShops='));
 assert.ok(registration.includes('for(const entry of [...__mzDoors.gates,...__mzDoors.examples])'));
 vm.runInNewContext(registration+'\nplace.append(venuesGroup);',{
  document, Option, place, e9, __mzDoors:{gates,examples:[],destinations},luogangPlaces:place
 });
 place.append(new Option('奥体中心综合体育馆','olympicHallInside'));
 e9.olympicHallInside=[10,0,0,0];
 assert.equal(place.options.length,4);
 assert.equal(new Set(place.options.map(option=>option.value)).size,4);
 assert.equal(e9[northwest],destinations.get(northwest));
 assert.equal(e9[southeast],destinations.get(southeast));

 const catalog=JSON.parse(read('src/venue-catalog.json')).map(([id,label,title])=>({id,label,title}));
 const types=Object.fromEntries(catalog.map(t=>[t.id,t]));
 const canvas={pins(){},show(){},select(){},close(){}};
 for(const mode of ['all','venues']){
  const b=new Element();b.dataset.mode=mode;el('drive-quick').append(b);
 }
 const [areaAtlas,placeFinder,driveMap]=vm.runInNewContext(
  js('src/world/area-atlas.js')+'\n'+js('src/ui/drive-map.js')+'\n[areaAtlas,placeFinder,driveMap]',{
   document, localStorage:{getItem(){return null}},
   catalog, types, featured:[], iconFor:()=>['','#000',''], driveCanvas:()=>canvas,
   matchMedia:()=>({matches:false}), ResizeObserver:class{observe(){}},
   requestAnimationFrame(){},cancelAnimationFrame(){},metroNetwork:()=>({lines:new Map()}),
   metroEntries(){},metroPins:()=>new Map(),metroColors:{},
 });
 const atlas=areaAtlas([]);atlas.index(place,e9);
 const places=placeFinder(place,atlas,el('go'),()=>{},()=>{});
 const keys=()=>{
  return el('drive-list').children.map(x=>x.dataset.key).filter(Boolean);
 };
 const search=q=>{el('drive-search').value=q;el('drive-search').oninput();return keys();};
 const mode=name=>el('drive-quick').children.find(b=>b.dataset.mode===name).onclick();
 const category=name=>el('drive-venues').children.find(b=>b.dataset.venue===name).onclick();
 let destination;
 const map=driveMap({nav:{publicStreets:()=>[]},auto:{},places,buildings:()=>null,
  prepare:()=>({x:0,z:0,mode:'preview'}),select:item=>{destination=item;}});
 map.show(fullName);
 assert.deepEqual(keys(),[northwest]);
 assert.deepEqual(search(sign),base?[]:[northwest]);
 mode('venues');category('stadium');
 assert.deepEqual(keys(),base?[southeast,'olympicHallInside']:[southeast,northwest,'olympicHallInside']);
 assert.equal(keys().filter(key=>key===northwest).length,base?0:1);
 assert.deepEqual(search(fullName),base?[]:[northwest]);
 assert.deepEqual(search(sign),base?[]:[northwest]);
 if(!base){
  el('drive-list').children.find(b=>b.dataset.key===northwest).onclick();
  el('drive-go').onclick();
  assert.equal(destination.key,northwest);
  assert.equal(destination.coords,destinations.get(northwest));
  assert.equal(destination.text,fullName+' · 步行入口');
 }
 category('airport');
 assert.deepEqual(search(sign),[]);
 assert.deepEqual(search('骆岗旧航站楼'),['visit-luogangTerminalDoor']);
 assert.deepEqual(search('航空科普馆'),[]); // Keep this existing alias global-only.
 mode('all');
 assert.deepEqual(search('航空科普馆'),['visit-luogangTerminalDoor']);
});
