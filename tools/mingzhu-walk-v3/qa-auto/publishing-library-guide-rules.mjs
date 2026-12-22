import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {roomClear} from '../src/roads/road-clearance.js';

const stockSource=process.env.MZ_PUBLISHING_GUIDE_BASELINE;
const source=readFileSync(stockSource||new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');
const js=source.replace(/^import .+\n/gm,'').replace(/^export /gm,'');
const wording='沿中间过道往入口走，可走近看两侧书架；靠入口一侧，阅览桌在书架内侧。';

class Node {
 children=[];position={set(){}};rotation={};userData={};
 material={dispose(){}};
 add(...children){this.children.push(...children);}
 lookAt(){} updateProjectionMatrix(){}
}

function library(outside) {
 const boxes=[];
 const [visitRoom,venues]=vm.runInNewContext(js+'\n[visitRoom,venues]',{
  roomClear, shopFloorFinish:()=>'', printBoard:()=>{},
  landmarkKit(T,materials,node){
   return {
    box(...a){boxes.push(a);},
    ball(){},cyl(){},face(){node.add(new Node());},finish(){},
   };
  },
 });
 const [,name,kind,title,subtitle]=venues.find(([key])=>key===outside);
 const actors=Array.from({length:3},()=>({group:new Node(),pose(){}}));
 const T={Scene:Node,Color:Node,PerspectiveCamera:Node,Group:Node,HemisphereLight:Node,DirectionalLight:Node};
 const room=visitRoom(T,{}, {key:'visit-'+outside,name,kind,title,subtitle}, actors);
 const renderer={render(){}};
 const step=key=>{
  const keys=new Set([key]);
  for(let i=0;i<151;i++)room.frame(renderer,1,keys,.05,i*.05);
 };
 return {room,step,boxes};
}

test('the original publishing library index directs the player to existing shelves and tables',()=>{
 const {room,step,boxes}=library('publishingLibraryArcade');
 const show=(...args)=>buffer.push(args), buffer=[];
 const coords=([x,,z])=>[+x.toFixed(3),+z.toFixed(3)];
 const shelves=boxes.filter(([,y,,w,h,d])=>y===.32&&w===4.3&&h===.074&&d===.80).map(coords);
 const tables=boxes.filter(([,y,,w,h,d])=>y===.82&&w===2.35&&h===.10&&d===1.10).map(coords);
 assert.deepEqual(shelves,[[-5.704,-5.85],[-5.704,1.56],[-5.704,8.45],[5.704,-5.85],[5.704,1.56],[5.704,8.45]]);
 assert.deepEqual(tables,[[-3.864,5.33],[3.864,5.33]]);
 assert.equal(room.exits.info.z,-12.02);
 assert.equal(room.exits.exit.z,11.9);
 assert.equal(room.prompt,'出门');
 assert.equal(room.use(show),false);
 step('KeyW');
 assert.equal(room.prompt,'书架索引');
 const where=Array.from(room.position);
 assert.equal(room.use(show),true);
 assert.deepEqual(buffer,[['书架索引',stockSource?'出版阅览室　·　书籍与设计':wording]]);
 assert.deepEqual(Array.from(room.position),where);
 step('KeyS');
 assert.equal(room.prompt,'出门');
 assert.equal(room.use(show),false);
 assert.equal(buffer.length,1);
});

test('the same library layout preserves the other venue’s original F message',()=>{
 const {room,step}=library('museumDFrontage');
 step('KeyW');
 const calls=[];
 assert.equal(room.prompt,'书架索引');
 assert.equal(room.use((...a)=>calls.push(a)),true);
 assert.deepEqual(calls,[['书架索引','城市书房　·　文学与艺术']]);
});
