import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {venueDoors} from '../src/landmarks/venues/venue-doors.js';
import {createJournal} from '../src/ui/journal.js';
import {WALKS,walkCheckpoint} from '../src/world/district.js';

const route=WALKS.find(r=>r.id==='qingyuan-library-east-walk');
const square='qingyuanLibrarySquare', eastDoor='visit-qingyuanWendiange';
const oldPlaces={
  [square]:[-4094.6,1358.6,-Math.PI/2],
  qingyuanWendiange:[-4128.1,1358.8,-Math.PI/2],
};
const goal=[-4128.9,1358.8,-Math.PI/2,0];
const position=(x,z,mode={})=>({x,z,elevation:0,...mode});

test('the separate ground walk ends at the original door interaction, not the tour waypoint',()=>{
  assert.deepEqual(route.stops.map(([key])=>key),[square,eastDoor]);
  assert.equal(route.groundOnly,true);
  assert.equal(route.radius,1);
  assert.deepEqual(WALKS.find(r=>r.id==='qingyuan-campus').stops.map(([key])=>key),[
    'qingyuanExit3','qingyuanSouth','qingyuanWendiange','qingyuanMingqing','qingyuanGeese','qingyuanRun',
  ]);
  // Reconstruct the observed exact F entry with the normal venue registry.
  // This fixture does not stand in for the separately walked collision/mesh check.
  const originalDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
  const paint=new Proxy({},{get:()=>()=>{}});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>paint})}});
  try{
    const mats={unit:new THREE.BoxGeometry(),panel:new THREE.PlaneGeometry(),shape:new THREE.MeshBasicMaterial()};
    const doors=venueDoors(THREE,new THREE.Scene(),oldPlaces,[],()=>0,mats,()=>true,()=>true);
    const entry=doors.gates.find(g=>g.key===eastDoor),registered=doors.destinations.get(eastDoor);
    assert.ok(entry&&registered);
    assert.ok(Math.abs(entry.x+4130.2)<1e-9);
    assert.ok(registered.every((n,i)=>Math.abs(n-goal[i])<1e-9),registered);
    const places={...oldPlaces,[eastDoor]:registered};
    assert.ok(walkCheckpoint(route,0,places,position(...oldPlaces[square].slice(0,2))));
    assert.equal(walkCheckpoint(route,1,oldPlaces,position(goal[0],goal[1])),false);
    assert.equal(walkCheckpoint(route,1,places,position(goal[0]+1.005,goal[1])),false);
    for(let i=0;i<64;i++){
      const x=goal[0]+.999*Math.cos(i*Math.PI/32),z=goal[1]+.999*Math.sin(i*Math.PI/32);
      assert.ok(walkCheckpoint(route,1,places,position(x,z)));
      assert.equal(doors.local(x,z,0)?.key,eastDoor);
    }
    for(const mode of [{inside:true},{overview:true},{driving:true},{ridingTransit:true},{elevation:1},{elevation:undefined}]){
      assert.equal(walkCheckpoint(route,1,places,position(goal[0],goal[1],mode)),false);
    }
  }finally{
    if(originalDocument)Object.defineProperty(globalThis,'document',originalDocument);else delete globalThis.document;
  }
});

test('the normal journal card is optional and records outdoor walking only',()=>{
  class Element{
    children=[];actions={};dataset={};style={};hidden=false;
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=children;}
    addEventListener(event,fn){this.actions[event]=fn;}
    click(){this.actions.click?.();}
    setAttribute(){}
    focus(){}
    querySelector(){return this;}
    querySelectorAll(){return this.children;}
  }
  const nodes=new Map(),element=id=>{
    if(!nodes.has(id))nodes.set(id,new Element());
    return nodes.get(id);
  };
  const names=['document','localStorage'],before=names.map(n=>Object.getOwnPropertyDescriptor(globalThis,n));
  const tab=new Element();tab.dataset.tab='walks';element('journal-tabs').append(tab);
  let saved=JSON.stringify({walks:['qingyuan-campus']}),time=0,finished=0;
  const places={...oldPlaces},toasts=[];
  Object.defineProperties(globalThis,{
    document:{configurable:true,value:{getElementById:element,createElement:()=>new Element()}},
    localStorage:{configurable:true,value:{getItem:()=>saved,setItem:(_,s)=>{saved=s;}}},
  });
  try{
    const journal=createJournal({
      THREE,scene:new THREE.Scene(),sites:[],places,ground:()=>0,glowTexture:null,onOpen(){},
      audio:{playMissionStart(){},playCheckpoint(){},playMissionComplete(){finished++;}},
      toast:(...row)=>toasts.push(row),
    });
    const update=(x,z,mode)=>journal.update({...position(x,z,mode),time:time+=.25,camYaw:-Math.PI/2});
    const card=()=>element('journal-list').children.find(e=>e.children[0].textContent===route.name);
    update(goal[0],goal[1]);
    element('journalBtn').click();tab.click();
    assert.equal(card(),undefined);
    places[eastDoor]=goal;tab.click();
    assert.equal(card().children.at(-1).textContent,'开始步行');
    card().children.at(-1).click();
    assert.equal(element('walk-distance').textContent,'1/2 · 34 m');
    assert.equal(finished,0);
    update(...oldPlaces[square].slice(0,2));update(-4108,1358.6);
    assert.match(element('walk-distance').textContent,/^2\/2/);
    update(goal[0]+1.1,goal[1]);update(goal[0],goal[1],{ridingTransit:true});
    assert.equal(finished,0);
    update(-4128.31,1358.6);
    assert.equal(finished,1);
    assert.equal(element('walk-hud').hidden,true);
    assert.deepEqual(JSON.parse(saved).walks,['qingyuan-campus',route.id]);
    assert.deepEqual(JSON.parse(saved).exhibits,[]);
    assert.equal(toasts.at(-1)[0],'步行完成');
    assert.match(toasts.at(-1)[1],/已到东门外。按 F 进馆.*馆藏索引.*阅览席/);
  }finally{
    names.forEach((n,i)=>before[i]?Object.defineProperty(globalThis,n,before[i]):delete globalThis[n]);
  }
});
