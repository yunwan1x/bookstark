import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {finishChapel} from '../src/landmarks/chapel.js';
import {WALKS,oufengApproach,fountainApproach,walkCheckpoint} from '../src/world/district.js';
import {createJournal} from '../src/ui/journal.js';

test('D1 to D tower follows the shared start and crosses the existing west arm of 北海路',()=>{
  const route=WALKS.find(r=>r.id==='d1-oufeng');
  assert.deepEqual(route.stops.map(s=>s[0]),['mingzhuD1Guide','oufengDTower']);
  const next=WALKS.find(r=>r.id==='oufeng-zhengda-door');
  assert.equal(next.stops[0][0],'oufengWestLink');
  assert.match(route.finishHint,/欧风北街西口等候区/);
  assert(route.finishHint.includes(next.name.split('（')[0]));
  assert.equal(route.radius,3.5);

  assert.deepEqual(WALKS.find(r=>r.id==='arcade').stops.map(s=>s[0]),['oufengWestPlaza','oufengCLink','chapelNorth']);
  assert.equal(oufengApproach(70.6,89.4),null);
  const places={mingzhuD1Guide:[316.8,253.2],oufengDTower:[229.64,-37.34]};
  let [x,z]=places.mingzhuD1Guide,south=0,north=0;
  const labels=new Set();
  for(let i=0;i<1300;i++){
    const turn=oufengApproach(x,z);
    if(z>144)assert.deepEqual(turn,fountainApproach(x,z));
    if(turn)labels.add(turn[2]);
    const [u,v]=turn??places.oufengDTower,d=Math.hypot(u-x,v-z);
    if(d<.38)break;
    x+=.378*(u-x)/d;z+=.378*(v-z)/d;
    if(x>218.1&&x<238.1&&z>235){
      assert(Math.abs(z-243.7+(x-218.1)*.027)<1.2);
      south++;
    }
    // West arm at the north junction: 7 m roadway, 3.34 m painted band.
    const dx=x-257.543,dz=z+22.323;
    if(Math.abs(dz*.99878-dx*.04938)<3.8){
      assert(Math.abs(dx*.99878+dz*.04938)<1.2);
      north++;
    }
  }
  assert(south>45&&north>18&&labels.has('观察来车，过北海路'));
  assert(walkCheckpoint(route,1,places,{x,z}));
});

test('packed chapel uses separate wall, roof, window and trim finishes without changing the meshes',()=>{
  const file=readFileSync(new URL('../prebuilt/assets/chapel.glb',import.meta.url));
  const gltf=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
  function makeMaterial(name){
    return {name,color:{setHex(hex){this.value=hex;}},clone(){return makeMaterial(this.name);}};
  }
  const materials=gltf.materials.map(m=>makeMaterial(m.name)),parts=new Map();
  for(const {name,mesh} of gltf.nodes){
    const material=materials[gltf.meshes[mesh].primitives[0].material];
    const part={isMesh:true,userData:{name},material};
    finishChapel(part);
    const first=part.material;
    finishChapel(part);
    assert.equal(part.material,first,'no cloning on repeated calls');
    parts.set(name,part.material);
  }
  for(const [key,mat] of parts)assert.equal(mat.name,key);
  assert.equal(parts.get('Dusty rose render').color.value,0xcd988a);
  assert.equal(parts.get('Carved limestone').color.value,0xf2e1c5);
  assert.notEqual(parts.get('Lead glass').color.value,parts.get('Aged cornice').color.value);
  const spire=parts.get('Spire tile').color.value;
  assert((spire>>16)>(spire&255)*2);
});

test('the D1 HUD distinguishes its old turn distance from its checkpoint without completing early',()=>{
  class Element {
    constructor(){this.children=[];this.actions={};this.dataset={};this.style={};}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=children;}
    addEventListener(key,fn){this.actions[key]=fn;}
    click(){this.actions.click?.();}
    setAttribute(){}
    focus(){}
    querySelector(){return this;}
    querySelectorAll(){return this.children;}
  }
  const nodes=new Map();
  const element=id=>{
    if(!nodes.has(id))nodes.set(id,new Element());
    return nodes.get(id);
  };
  const tabWalks=new Element();tabWalks.dataset.tab='walks';element('journal-tabs').append(tabWalks);
  const places={
    mingzhuD1Guide:[316.8,253.2],oufengDTower:[229.64,-37.34],
    oufengWestLink:[-.02,-263.825],oufengMallFront:[11.35,-283.60],
    // The unvisited stops only make the existing card available in this fixture.
    zhengdaSouthPaving:[24,-290],zhengdaGateOneApron:[84,-323],
  };
  const toasts=[];
  let local=null;
  const oldDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
  const oldStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperties(globalThis,{
    document:{value:{getElementById:element,createElement:()=>new Element()},configurable:true},
    localStorage:{value:{getItem:()=>local,setItem:(_,value)=>{local=value;}},configurable:true},
  });
  try{
    const journal=createJournal({
      THREE:{Mesh:class{position={set(){}};scale={setScalar(){}};},
        PlaneGeometry:class{rotateX(){return this;}},MeshBasicMaterial:class{}},
      scene:{add(){}},sites:[],places,ground:()=>0,onOpen(){},
      audio:{playMissionStart(){},playCheckpoint(){},playMissionComplete(){}},
      toast:(title,body)=>toasts.push([title,body]),
    });
    let time=0;
    const update=([x,z])=>journal.update({x,z,time:++time,camYaw:0,elevation:0,inside:false,overview:false,driving:false});
    const begin=name=>{
      element('journalBtn').click();tabWalks.click();
      const card=element('journal-list').children.find(c=>c.children[0].textContent===name);
      assert.ok(card,name);card.children.at(-1).click();
    };
    const distance=()=>element('walk-distance').textContent;
    const title=()=>element('walk-title').textContent;
    const d1=places.mingzhuD1Guide,tower=places.oufengDTower;
    update([d1[0],d1[1]+13]);
    begin('从 D1 走到欧风街');
    assert.equal(distance(),'1/2 · 13 m');
    update(d1);update(d1);
    assert.equal(title(),'沿站口向西');
    assert.equal(distance(),'下一提示点 6 m');
    assert.equal(element('walk-arrow').style.transform,'rotate(85deg)');
    assert.equal(local,null);
    assert.equal(toasts.some(([title])=>title==='步行完成'),false);
    const off=[281.4,53.7];
    assert.equal(oufengApproach(...off),null);
    update(off);
    assert.equal(title(),'欧风街 · D 区红顶圆塔');
    assert.equal(distance(),`终点直线 ${Math.round(Math.hypot(tower[0]-off[0],tower[1]-off[1]))} m`);
    assert.equal(local,null);
    update([239.5,73]);
    assert.match(distance(),/^下一提示点 \d+ m$/);
    update(tower);
    assert.deepEqual(JSON.parse(local).walks,['d1-oufeng']);
    assert.equal(element('walk-hud').hidden,true);
    assert.match(toasts.at(-1)[1],/欧风北街西口等候区/);

    // Selecting the next original route is still explicit and non-D1 distances are unchanged.
    update(places.oufengWestLink);
    begin('欧风街西口走到正大一号门（游戏步行线）');
    update(places.oufengWestLink);
    assert.equal(title(),'观察来车，沿斑马线过街 · 正大南侧前坪');
    assert.equal(distance(),'2/4 · 23 m');
    assert.deepEqual(JSON.parse(local).walks,['d1-oufeng']);
  }finally{
    if(oldDocument)Object.defineProperty(globalThis,'document',oldDocument);else delete globalThis.document;
    if(oldStorage)Object.defineProperty(globalThis,'localStorage',oldStorage);else delete globalThis.localStorage;
  }
});
