import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {museumRoom} from '../src/landmarks/venues/museum-room.js';
import {WalkKeys} from '../src/ui/touch.js';

const geo='visit-cultureGeology',history='visit-cultureHistory',desk='查看地质研学卡';
const sheet='museum-study';
const painting=new Proxy({createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};}},{
  get:(target,key)=>target[key]??(()=>{}),
});

function withDocument(run){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  const doc={getElementById:id=>doc.body.find(n=>n.id===id),
    querySelector:selector=>selector==='dialog[open]'?doc.body.find(n=>n.tag==='dialog'&&n.open):null,
    createElement:tag=>new Element(tag),exitPointerLock(){doc.pointerLockElement=null;doc.released++;},released:0};
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this.dataset={};this.textContent='';this.open=false;}
    append(...nodes){for(const n of nodes){this.children.push(n);n.parent=this;}}
    get isConnected(){return this===doc.body||!!this.parent?.isConnected;}
    getContext(){return painting;}
    setAttribute(key,value){this.attrs[key]=value;}
    focus(){doc.activeElement=this;}
    addEventListener(event,fn){this.events[event]=fn;}
    click(){this.onclick?.();}
    find(fn){if(fn(this))return this;for(const n of this.children){const found=n.find(fn);if(found)return found;}}
    showModal(){assert.equal(doc.querySelector('dialog[open]'),undefined);this.open=true;}
    close(){this.open=false;this.events.close?.();}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}
  }
  doc.body=doc.createElement('body');doc.activeElement=doc.body;
  Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
  try{run(doc);}finally{
    if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document;
  }
}

function makeRoom(key=geo){
  const materials={unit:new T.BoxGeometry(),panel:new T.PlaneGeometry(),round:new T.CylinderGeometry(.5,.5,1,8),
    ball:new T.SphereGeometry(.5,8,6),shape:new T.MeshStandardMaterial()};
  const guests=[],marks=[],texts=[],keys=new WalkKeys();
  const room=museumRoom(T,materials,{key,name:'馆内测试入口'},(style,child,role)=>{
    const a={style,child,role,group:new T.Group(),pose(gait){a.gait=gait;}};guests.push(a);return a;
  },{playDoorChime(){}},{stampExhibit(id){marks.push(id);return {fresh:true,count:marks.length,total:6};}});
  const nodes=[];
  const frame=(time=40)=>{
    nodes.length=0;
    room.frame({render(scene){scene.traverse(node=>nodes.push(node.id));}},1.6,keys,1/60,time);
  };
  const place=(x,z,y=0)=>room.positionAt(x,z,Math.PI,0,y);
  return {room,guests,marks,texts,keys,nodes,frame,place,press:()=>room.use((...s)=>texts.push(s)),
    dispose(){room.dispose();for(const mat of Object.values(materials))mat.dispose();}};
}

test('only the original geology cabinet front offers a ground-level optional card',()=>withDocument(doc=>{
  const g=makeRoom();
  try{
    for(const [x,z] of [[-18,24.1],[-17.39,24.15],[-16.55,24.2],[-16.91,25.13],[-16.81286,25.10816]]){
      assert.equal(g.room.support(x,z,0),0);
      g.place(x,z);assert.equal(g.room.prompt,desk);
    }
    // Back, slab edge, opposite side of room and the upstairs gallery do not trigger it.
    for(const [x,z,y] of [[-17.39,22.85,0],[-17.39,22.90,0],[-17.39,21.65,0],[-19.2,24.15,0],[-17.39,24.15,4.95]]){
      g.place(x,z,y);assert.notEqual(g.room.prompt,desk);g.press();assert.equal(doc.getElementById(sheet),undefined);
    }
    g.place(0,2.87);assert.match(g.room.prompt,/蜥脚类复原骨架/);assert.equal(g.press(),true);
    assert.deepEqual(g.marks,['sauropod']);
    g.place(0,24.4);assert.equal(g.room.prompt,'走出展馆');assert.equal(g.press(),false);
    assert.equal(g.guests.length,6);
  }finally{g.dispose();}

  const h=makeRoom(history);
  try{
    h.place(-17.39,24.15);assert.notEqual(h.room.prompt,desk);
    h.place(-13.8,15.76);assert.equal(h.room.prompt,'查看参观路线');h.press();
    assert.match(h.texts[0][1],/电梯/);
    assert.equal(doc.getElementById(sheet),undefined);
  }finally{h.dispose();}
}));

test('native dialog chooses either topic, freezes only visitor input, and closes/reopens without rewards',()=>withDocument(doc=>{
  const g=makeRoom(),trigger=doc.createElement('button');doc.body.append(trigger);trigger.focus();
  try{
    g.place(-17.39,24.15);g.frame();const unchanged=g.room.position.slice();
    const originalNodes=g.nodes.slice(),oldVisitors=g.guests.map(a=>[...a.group.position.toArray()]);
    const other=doc.createElement('dialog');doc.body.append(other);other.showModal();g.press();
    assert.equal(doc.getElementById(sheet),undefined);other.close();other.remove();
    g.keys.add('KeyW');g.keys.touch.add('KeyD');g.keys.forward=1;doc.pointerLockElement=trigger;
    assert.equal(g.press(),true);
    const panel=doc.getElementById(sheet),land=panel.find(n=>n.textContent==='蜥脚类恐龙'),sea=panel.find(n=>n.textContent==='巢湖鱼龙');
    const result=panel.find(n=>n.className==='study-result');
    assert.ok(panel.open&&result.hidden&&doc.activeElement===land&&doc.released===1);
    assert.ok(!g.keys.has('KeyW')&&!g.keys.has('KeyD')&&!g.keys.forward);
    assert.equal(g.room.prompt,'');
    g.keys.add('KeyW');g.room.orbit(100,100);g.frame(41.2);
    assert.deepEqual(g.room.position,unchanged);
    assert.notDeepEqual(g.guests.map(a=>a.group.position.toArray()),oldVisitors);
    assert.deepEqual(g.nodes,originalNodes);
    assert.equal(g.press(),true);assert.equal(doc.getElementById(sheet),panel);
    land.click();assert.match(result.children[1].textContent,/黄山地区的中侏罗世地层/);
    assert.equal(land.attrs['aria-pressed'],'true');
    sea.click();assert.match(result.children[1].textContent,/海生爬行动物，不是恐龙/);
    assert.match(result.children[1].textContent,/早三叠世/);
    assert.equal(land.attrs['aria-pressed'],'false');assert.equal(sea.attrs['aria-pressed'],'true');
    let stopped=false,prevented=false;
    panel.events.keydown({key:'Escape',stopPropagation(){stopped=true;},preventDefault(){prevented=true;}});
    assert.ok(stopped&&prevented&&!panel.open&&doc.activeElement===trigger&&!g.keys.has('KeyW'));
    g.keys.add('KeyW');g.frame(41.25);g.keys.clear();assert.notDeepEqual(g.room.position,unchanged);
    g.press();assert.ok(panel.open&&result.hidden);
    panel.find(n=>n.textContent==='返回展厅').click();
    assert.ok(!panel.open&&doc.activeElement===trigger);
    g.press();assert.ok(panel.open);
    assert.deepEqual(g.marks,[]);
    assert.deepEqual(g.texts,[]);
    assert.equal(g.guests.length,6);
  }finally{g.dispose();}
  assert.equal(doc.getElementById(sheet),undefined);
  assert.equal(doc.activeElement,trigger);
}));
