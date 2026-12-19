import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Execute the release movement code against overlapping scenery and vary
// structural and traffic collisions independently of the renderer.
const game=readFileSync(new URL('../release/game.js',import.meta.url),'utf8');
function source(name){
 const start=game.indexOf('function '+name+'(');
 assert.ok(start>=0,name);
 return game.slice(start,game.indexOf('\n}',start)+2);
}
const no=()=>false,zero=()=>0;
for(const mode of ['walk','car','cycle']){
 const driving=mode==='car',cycling=mode==='cycle';
 const body=cycling?{halfWidth:.35,halfLength:1,height:1.8}:driving?{halfLength:2,halfWidth:1,height:1.6}:{walkRadius:.33};
 let wall=false,traffic=false,water=false;
 const context={
  d9:driving,__mzBike:{riding:cycling},__mzBusDriver:{active:false},
  __mzPlayerBody:()=>body,__mzBusHull:{},cycleBody:cycling?body:{},V9:{radius:.42},Cy:body,a9:0,
  __mzStreetBounds:()=>true,Il:zero,K:zero,__mzSiteBlocked:no,cse:no,ec:no,
  __mzTaxiBlocksPlayer:no,__mzRoadsideBlocksPlayer:no,__mzGateBlocks:no,
  __mzBusBlocksPlayer:no,__mzTraffic:null,__mzLandmarks:null,__mzNeighborhoods:null,
  __mzParkedCarBlocks:no,z9:{blocksWalker:()=>traffic,blocksVehicle:()=>traffic},
  __mzGardenHit:(x,z,h,l,p,throughBeds)=>!cycling||!throughBeds,__mzTrees:()=>{throw Error("Tree renderer queried for collision")},__mzOffRoadSolid:()=>water,
  __mzBodies:new WeakMap(),__mzUpright:{},H9:{Capsule:class{},Cuboid:class{}},
  B9:{intersectionWithShape:()=>wall}
 };
 const move=runInNewContext(source('__mzBodyHit')+'\n'+source('__mzCanMove')+'\n__mzCanMove',context);
 for(let x=-3;x<=3;x+=.25)assert.equal(move(x,0,0,null),0);
 wall=true;assert.equal(move(0,0,0,null),null);
 wall=false;traffic=true;assert.equal(move(0,0,0,null),null);
 if(driving){traffic=false;water=true;assert.equal(move(0,0,0,null),null);}
}
console.log('PASS walking, cycling and car scenery clearance, wall, traffic and vehicle water checks');
