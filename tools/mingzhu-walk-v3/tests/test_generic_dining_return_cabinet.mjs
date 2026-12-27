import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {city} from '../src/core/city-kit.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';

const rel='src/landmarks/venues/venue-room.js',dir=fileURLToPath(new URL('../',import.meta.url));
const source=readFileSync(new URL('../'+rel,import.meta.url),'utf8');
const marker='// Existing display profile, wholly inside its old cabinet footprint.';
const anchor='export function visitRoom(T,materials,entry,actors,media,foodAccess,streetView){';
const helper=source.slice(source.indexOf(marker),source.indexOf(anchor));
assert(helper.startsWith(marker)&&helper.endsWith('}\n\n'));
const {genericReturnCabinet,returnCabinetProfile}=new Function('city',helper+'return {genericReturnCabinet,returnCabinetProfile};')(city);
function once(s,a,b){assert.equal(s.split(a).length,2);return s.replace(a,b)}
const inner=helper.split('function returnCabinetProfile(textured,cyl,wood,lamp,shelfX,seed,grillWood){\n')[1].slice(0,-3);
const oldRows='  if(grillFit){\n'+inner.split('\n').map(line=>line?'  '+line:line).join('\n');
const call="  if(returnFit){\n   returnCabinetProfile(textured,cyl,wood,lamp,shelfX,seed,grillWood??'#66746a');\n";
const old=once(once(once(once(source,helper,'')," const returnFit=grillFit||genericReturnCabinet(bay,kind,kitchen,grillFit);\n",''),call,oldRows),'  if(returnFit){\n   // Reuse the one panel','  if(grillFit){\n   // Reuse the one panel');
const verifyOriginal=process.env.MZ_RETURN_CABINET_BASE;
test('exact whole original inverse: the old menu, tables, plinth, actors, paths, light and disposal code is unchanged',()=>{
 if(verifyOriginal){
  const git=f=>execFileSync('git',['show',verifyOriginal+':tools/mingzhu-walk-v3/'+f],{cwd:dir,encoding:'utf8'});
  assert.equal(old,git(rel));
  for(const f of ['src/commerce/meal-service.js','src/commerce/food-menu.js','src/commerce/food-orders.js','src/commerce/shop-layout.js','src/landmarks/landmark-kit.js','src/buildings/interior-finishes.js','tests/test_food_pay_transaction.mjs','tests/test_shop_dish_search.mjs'])assert.equal(readFileSync(new URL('../'+f,import.meta.url),'utf8'),git(f),f);
 }
 assert(source.includes("plinth(shelfX,3.56,.64,1.31,.89,grillWood??'#66746a');"));
 assert.equal(source.match(/new T\.(?:Point|Directional|Hemisphere)Light\(/g).length,old.match(/new T\.(?:Point|Directional|Hemisphere)Light\(/g).length);
 assert.equal(source.match(/const returnInk=/g).length,1);
});
test('generic bounds and strict negative controls, old dedicated preset always excluded',()=>{
 const bay={type:'infill',surveyedBay:true};
 for(const kind of ['dining','cafe'])assert(genericReturnCabinet(bay,kind,{},false));
 for(const [b,k,v,g] of [
  [bay,'food',{},false],[bay,'books',{},false],[bay,'dining',null,false],[bay,'cafe',{},true],
  [null,'cafe',{},false],[{...bay,type:'european'},'cafe',{},false],[{...bay,type:'mall'},'dining',{},false],
  [{...bay,surveyedBay:1},'dining',{},false],[{...bay,surveyedBay:false},'cafe',{},false],
  [{...bay,district:'other'},'cafe',{},false],[{...bay,surveyedTheme:0},'dining',{},false],
  [{...bay,publicRoom:'other'},'cafe',{},false]])assert(!genericReturnCabinet(b,k,v,g));
});
const originalProfile=new Function('city','textured','cyl','wood','lamp','shelfX','seed','grillWood',inner);
test('existing exact original ordered profile, all three cup rows inside old cabinet',()=>{
 const oldRun=(fn,seed,color)=>{
  const parts=[];fn((...r)=>parts.push(['box',...r]),(...r)=>parts.push(['cyl',...r]),'wood','lamp',3.55,seed,color);return parts;
 };
 const rows=oldRun(returnCabinetProfile,3694228599,'#906549');
 const oldRows=oldRun((...a)=>originalProfile(city,...a),3694228599,'#906549');
 assert.deepEqual(rows,oldRows);
 for(const seed of [0,1,3694228599,3189937670,4088808660,0xffffffff]){
  const a=oldRun(returnCabinetProfile,seed,'#66746a');
  assert.deepEqual(a,oldRun((...r)=>originalProfile(city,...r),seed,'#66746a'));
  assert.equal(a.length,46);assert.equal(a.filter(r=>r[0]==='box'&&r[1]==='wood').length,7);
  assert.equal(a.filter(r=>r[0]==='box'&&r[1]==='lamp').length,3);
  assert.equal(a.filter(r=>r[0]==='cyl').length,36);
  for(const r of a){
   const [x,y,z,w,h,d]=r[0]==='box'?r.slice(2,8):r.slice(1,7);
   assert(x-w*.5>=3.55-.32&&x+w*.5<=3.55+.32);
   assert(z-d*.5>=3.56-.655&&z+d*.5<=3.56+.655);
   assert(y-h*.5>=.875-1e-9&&y+h*.5<=2.225);
   for(const v of [x,y,z,w,h,d])assert(Number.isFinite(v));
  }
 }
});
test('real stock r185 geometry, exact profile order, no new material or geometry; count/bytes accounting',()=>{
 const materials={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),shape:new T.MeshStandardMaterial(),lamp:new T.MeshBasicMaterial(),wood:new T.MeshStandardMaterial()};
 const root=new T.Group(),k=landmarkKit(T,materials,root,()=>0);
 returnCabinetProfile((m,...a)=>k.finishBox(m,...a),k.cyl,materials.wood,materials.lamp,3.55,3694228599,'#66746a');k.finish();
 assert.equal(root.children.length,3);
 const wood=root.children.find(o=>o.material===materials.wood),lamp=root.children.find(o=>o.material===materials.lamp),round=root.children.find(o=>o.material===materials.shape);
 for(const [m,g,n,cast]of [[wood,materials.unit,7,false],[lamp,materials.unit,3,false],[round,materials.round,36,true]]){
  assert.equal(m.geometry,g);assert.equal(m.count,n);assert.equal(m.castShadow,cast);assert(m.receiveShadow);
  assert.equal(m.instanceMatrix.array.byteLength+m.instanceColor.array.byteLength,76*n);
 }
 assert.equal((36-6)*materials.round.index.count/3+10*materials.unit.index.count/3,1560);
 assert.equal((36-6+10)*76,3040);
});
