// Run the actual arrival function with a small UI/car fixture. The native
// package and browser tests separately cover terrain, rendering and controls.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const source=readFileSync(process.env.MZ_HUBING_ARRIVAL??new URL('../src/world/arrival.js',import.meta.url),'utf8');
const view=readFileSync(new URL('../src/ui/player-view.js',import.meta.url),'utf8');
const statusHelper=view.match(/^function __mzSyncCarFootStatus\([^\n]*\)\{[\s\S]*?^\}/m)?.[0];
assert(statusHelper,'the same pure status writer used by the normal car toggle must be available');
const drivingStatus='驾驶中 · F 下车 · H 鸣笛 · V 切视角';
const previousWalkStatus='可探索 · 明珠街区';
const shoreStatus='步行 · 可探索';
const key='hfutHubingPond';
const pose=[6668.38,-6897.33,Math.atan2(5.62,26.33)];
const yexiKey='ustcYexiLake',yexiPose=[2632.6,-6704.6,Math.atan2(2634-2632.6,-6730+6704.6)];
const hall=[6602.67,-6917.33,1.5963];
const arcade=[1450,215.9,1.63];
function arrive(destination,driving){
 const visits=[],view=[],park=[],position=[148,2,-199],orientation={y:.21};
 const hud={place:{value:destination},railStatus:{textContent:'ride'},status:{textContent:driving?drivingStatus:previousWalkStatus}};
 const unused={};
 const lists='Gbt zI Bmt Kmt OA rY aN Z4 Jz PZ RZ VZ UZ JZ XZ s$ X9e Fbt Pbt px bx ix Cx Ox Ux Rx Qx tS iS lS uf xf ku Up Rp uN hN bN TN I5e AN FN v_ Wg Sye Oye Vye zbe Wbe qbe Zbe axe uxe fxe gxe kxe Mxe YD iD aye Kve XJ'.split(' ');
 const fixtures=Object.fromEntries(lists.map(s=>[s,unused]));
 for(const name of ['Taxi','BusDriver','Nanyan','Qingyuan','Luogang','Dashu','Bike','Dispatch','Bus','Swan','Neighborhoods','Landmarks','Cycles'])fixtures['__mz'+name]=undefined;
 const noop=()=>{};
 for(const s of ['__mzStopLift','__mzStopAuto','__mzGarageReset','__mzParkStreetCar','Zbt','T9','x9','qbt','__mzSyncCamBtn'])fixtures[s]=noop;
 Object.assign(fixtures,{H:name=>hud[name]??(hud[name]={}),__mzMediaViews:{},
   __mzPlaces:{visited:k=>visits.push(k)},
   __mzResetView:(yaw,pitch)=>view.push([yaw,pitch]),z9:{reset:noop},J9:[],Y9:-1,
   __mzAtlas:{all:new Map([[key,{scenicView:true}],[yexiKey,{scenicView:true}]])},
   e9:{[key]:pose,[yexiKey]:yexiPose,publishingLibraryArcade:arcade,'block-3689952002':hall,northFreightView:[120,-330,.42]},
   h9:false,C9:false,d9:driving,V9:{radius:driving?1.15:.42},H9:{Ball:class{constructor(radius){this.radius=radius;}}},
   __mzHitch:false,F9:{position:{set(...xyz){park.push(xyz);position.splice(0,3,...xyz);}},rotation:orientation},K:()=>0});
 vm.runInNewContext([statusHelper,source,'O9();'].join('\n'),fixtures);
 const {o9,s9,c9,Q,g9,d9,V9,w9}=fixtures;
 return {pose:[o9,s9,c9],pitch:Q,first:g9,driving:d9,radius:V9.radius,position,orientation:orientation.y,park,visits,view,last:w9,status:hud.status.textContent};
}
for(const [location,expected] of [[key,pose],[yexiKey,yexiPose]]){
 for(const driving of [false,true])test(`${location} uses walk-only arrival (started ${driving?'driving':'on foot'})`,()=>{
  const result=arrive(location,driving);
  assert.deepEqual(result.pose,expected);assert.equal(result.pitch,-.055);
  assert.equal(result.first,true);assert.equal(result.driving,false);assert.equal(result.radius,.42);
  assert.deepEqual(result.position,[148,2,-199]);assert.equal(result.orientation,.21);assert.deepEqual(result.park,[]);
  assert.equal(result.status,shoreStatus);
  assert.deepEqual(result.visits,[location]);assert.deepEqual(result.view,[[expected[2],-.055]]);assert.equal(result.last,location);
 });
}
test('existing walking bookmark still leaves the owned car at its old location',()=>{
 const a=arrive('publishingLibraryArcade',false);
 assert.deepEqual(a.pose,arcade);assert.equal(a.first,true);assert.equal(a.pitch,.09);
 assert.deepEqual(a.park,[]);assert.deepEqual(a.position,[148,2,-199]);
});
test('old hall destination retains its original arrival and vehicle rules',()=>{
 const a=arrive('block-3689952002',false);
 assert.deepEqual(a.pose,hall);assert.equal(a.last,'block-3689952002');assert.equal(a.first,false);assert.equal(a.pitch,.14);
 assert.equal(a.park.length,1);
 assert.deepEqual(a.position,[hall[0]+3.4*Math.cos(hall[2]),.1,hall[1]-3.4*Math.sin(hall[2])]);
 assert.equal(a.orientation,hall[2]);
});

test('normal F status text is unchanged, and other walk-only destinations are outside this scoped fix',()=>{
 const cell={textContent:''};
 for(const [d9,expected] of [[true,drivingStatus],[false,'车已停好 · F 上车']]){
  vm.runInNewContext(statusHelper+'\n__mzSyncCarFootStatus();',{d9,H:id=>{assert.equal(id,'status');return cell;}});
  assert.equal(cell.textContent,expected);
 }
 const other=arrive('northFreightView',true);
 assert.equal(other.driving,false);assert.equal(other.status,drivingStatus);
 assert.equal(arrive('block-3689952002',false).status,previousWalkStatus);
});

test('the real atlas and travel handler do not turn the viewpoint into an unverified route',async()=>{
 const [{areaAtlas},{autoTravel}]=await Promise.all([import('../src/world/area-atlas.js'),import('../src/vehicles/auto-travel.js')]);
 const atlas=areaAtlas([]),ordinary='adjacentMappedWalk';
 const option=(value,data={})=>({value,dataset:data,textContent:value});
 atlas.index({options:[option(key,{scenicView:'1'}),option(yexiKey,{scenicView:'1'}),option(ordinary)]},
  {[key]:pose,[yexiKey]:yexiPose,[ordinary]:[6604,-6916,0]});
 const normal=atlas.all.get(ordinary),reports=[];
 assert(!Object.hasOwn(normal,'scenicView'));
 const origin={x:hall[0],z:hall[1],level:0};
 const transport=autoTravel({network(){throw Error('the unconnected viewpoint must not request route search');},hud(){},notify(...args){reports.push(args);}});
 for(const [location,expected] of [[key,pose],[yexiKey,yexiPose]]){
  const item=atlas.all.get(location);
  assert.equal(item.scenicView,true);assert.deepEqual(item.coords,expected);
  for(const mode of ['foot','car','bike','home','preview']){
   const plan=transport.preview(origin,item,mode);
   assert.equal(plan.error,'仅观景定位');assert(!plan.points);
   assert.equal(transport.start(origin,item,mode),false);assert.equal(transport.active,false);
  }
 }
 assert.equal(reports.length,10);
 assert(transport.preview(origin,normal,'foot').points.length>0,'ordinary immediate walking is unchanged');
});
