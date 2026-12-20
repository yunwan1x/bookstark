// Standalone local geometry regression. Browser acceptance still has to walk
// from the normal menu; this test does not claim to simulate the whole world.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';
import {huaihePublicWalk,huaiheBoardFootprint} from '../src/landmarks/old-town.js';
import {walkingBody} from '../src/roads/road-clearance.js';
import {transitBoard} from '../src/transit/transit-frontage.js';

const map=JSON.parse(readFileSync(new URL('../src/assets/old-town-map.json',import.meta.url)));
const axis=pathLine(map.lanes['89922674']);
assert(Math.abs(axis.length-912.56495)<.01,'check the audited pedestrian-street axis');
assert(map.walks.some(([width,points])=>width===22&&JSON.stringify(points)===JSON.stringify(map.lanes['89922674'])));
const scenario=huaihePublicWalk(axis),distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const withinWalk=(x,z,span=0)=>axis.locate(x,z,11-span)!==null;

// Both formerly blocking posts are from the existing outdoor venues; keep
// link origins, arrival direction, and the old public cut-through separate.
const eastLink=[6608.42681900138,-9493.752570179926,4.520819625797506];
const eastApproach=[eastLink[0]-Math.sin(eastLink[2])*2.2,eastLink[1]-Math.cos(eastLink[2])*2.2];
const old=[
  ['visit-oldTownLi','李鸿章故居','淮河路步行街',[[6019.16312,-9464.23508],[6018.77392,-9468.97622]],[6020.97217,-9466.64258],-1.487],
  ['oldTownStreet','淮河路步行街','飞骑桥巷',[eastLink.slice(0,2),eastApproach,[6627.362427943777,-9492.92023572092]],[6620.32568,-9491.09277],3.11695],
];
const solidBoxes=[],report=[];
function hits(x,z,[a,b,w,d,h,,yaw]){
  assert(h>1.4);
  const X=x-a,Z=z-b,localX=Math.cos(yaw)*X-Math.sin(yaw)*Z,localZ=Math.sin(yaw)*X+Math.cos(yaw)*Z;
  return Math.hypot(Math.max(0,Math.abs(localX)-w),Math.max(0,Math.abs(localZ)-d))<=walkingBody.walkRadius;
}
for(const [key,label,targetName,points,oldPost,oldYaw] of old){
  const path=pathLine(points),run=axis.locate(...oldPost,3),link={key,name:label,pose:points[0],path,target:{segment:{name:targetName}}};
  assert(run!==null,'formerly blocking post is still on the mapped axis');
  const board=scenario.board(link,withinWalk);
  assert(board,'the new board must not silently disappear');
  assert(distance([board.x,board.z],oldPost)>4.9);
  assert.equal(scenario.board({...link,key:'visit-oldTownMingjiao'},withinWalk),undefined);
  assert.equal(scenario.board({...link,pose:[0,0]},withinWalk),undefined);
  assert.equal(scenario.board(link,()=>false),undefined);
  const footprint=huaiheBoardFootprint(board);
  assert.equal(footprint.length,6);
  for(const point of footprint){
    assert(withinWalk(...point,.5));
    assert.equal(axis.locate(...point,4.5),null,'whole board beyond the walking corridor');
  }
  const denied=footprint[0];
  const next=scenario.board(link,(x,z,margin)=>withinWalk(x,z,margin)&&distance([x,z],denied)>.03);
  assert(next&&distance([next.x,next.z],[board.x,board.z])>1,'check the full outline before using a candidate');

  const collisions=[],boxes=[],ink=[],root={children:[]},kit={
    solid:(...spec)=>collisions.push(spec),
    box:(...spec)=>boxes.push(spec),
    face(x,y,z,width,height,paint){
      root.children.push({material:{}});
      paint({fillRect(){},fillText(s){ink.push(s);}},384,256);
    },
  };
  const face=board.yaw-board.side*Math.PI*.5,right=[Math.cos(face),-Math.sin(face)];
  const offsets=[points[0],points.at(-1)].map(([x,z])=>(x-board.x)*right[0]+(z-board.z)*right[1]);
  const expected=key==='oldTownStreet'?['←','→']:['←','←'];
  assert(offsets.every((v,i)=>Math.abs(v)>3&&Math.sign(v)===(expected[i]==='←'?-1:1)),
    'the real pavement ends determine the arrows from the visible side');
  const rows=scenario.guideRows(link,board);
  assert.deepEqual(rows,[[expected[0],label],[expected[1],targetName]]);
  assert.deepEqual(scenario.guideRows(link,{...board,side:-board.side}).map(row=>row[0]),
    expected.map(arrow=>arrow==='←'?'→':'←'),'a reversed face cannot keep the same arrows');
  transitBoard(kit,root,board.x,board.z,face,{
    title:'步行导视',rows,width:1.34,height:.86,level:1.26,
  });
  assert.deepEqual(ink,['步行导视',expected[0],label,expected[1],targetName]);
  assert.equal(root.children.length,1);
  assert.equal(boxes.length,5,'both uprights, both feet and the panel remain');
  assert.equal(collisions.length,2,'both solid posts remain');
  for(const [x,z,w,d,h] of collisions){
    assert.deepEqual([w,d,h],[.085,.10,1.26*1.12]);
    assert(withinWalk(x,z,walkingBody.walkRadius),'posts are on the original paved street');
  }
  for(const backwards of [false,true]){
    let historical=0,samples=0;
    for(let i=0;i<=64;i++){
      const [x,z,h]=axis.at(run+(backwards?1:-1)*(8-i*.25));
      for(const side of [-.6,0,.6]){
        const a=x+Math.cos(h)*side,b=z-Math.sin(h)*side;
        historical+=Number(hits(a,b,[...oldPost,.085,.10,1.26*1.12,0,oldYaw]));
        assert(!collisions.some(box=>hits(a,b,box)),key+' route clearance at '+i);
        samples++;
      }
    }
    assert(historical>0,'reproduce the original collision using the same body');
    assert.equal(samples,195);
  }
  solidBoxes.push(...collisions);
  report.push({key,run:Number(run.toFixed(2)),board:[board.x,board.z].map(s=>Number(s.toFixed(2))),posts:collisions.length,arrows:expected});
}
for(let at=7.45;at<=axis.length-6.2;at+=.25){
  const [x,z,yaw]=axis.at(at);
  for(const side of [-.6,0,.6]){
    const X=x+Math.cos(yaw)*side,Z=z-Math.sin(yaw)*side;
    assert(!solidBoxes.some(box=>hits(X,Z,box)),'new posts cannot obstruct the full old axis '+at);
  }
}
const gates=scenario.entries(withinWalk);
assert.deepEqual(Object.keys(gates),['oldTownHuaiheWest','oldTownHuaiheEast']);
for(const [key,landed,yaw] of [
  ['oldTownHuaiheWest',[5863.507,-9494.161],1.374],
  ['oldTownHuaiheEast',[6746.508,-9484.144],-1.58],
]){
  const {pose,label}=gates[key],heading=pose[2];
  assert(label.includes(key.endsWith('West')?'宿州路':'环城东路'));
  assert(distance(pose,landed)<.07,'menu arrival close to the verified walking point');
  assert(Math.abs(Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw)))<.06,'face into the pedestrian street');
  assert(!Object.hasOwn(scenario.entries((x,z)=>withinWalk(x,z,0)&&distance([x,z],landed)>.12),key),
    'do not expose an unsafe landing');
}
console.log(JSON.stringify({axisLength:axis.length,boards:report,arrivals:gates}));
