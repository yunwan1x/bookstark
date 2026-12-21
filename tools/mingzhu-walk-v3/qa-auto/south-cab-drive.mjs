import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {coachDoor,coachSpacing,railRidePhase,southCabDrive,southTrack} from '../src/landmarks/south/south-rail.js';
import {southConcourse} from '../src/landmarks/south/south-concourse.js';

const map=JSON.parse(readFileSync(new URL('../src/assets/hefei-south-map.json',import.meta.url)));
const track=southTrack(map,x=>5.65*Math.min(1,Math.max(.57,(x-4790)*.0017),Math.max(.65,(7370-x)*.0021)));
const limit=track.limit,auto=t=>railRidePhase(t,limit),noop=()=>{};
const physical=({run,speed,door,arrived})=>[run,speed,door,arrived];
function until(pred,step,n=4600){
  for(let i=0;i<n;i++){if(pred())return i;step(i);}
  assert.ok(pred(),'condition not reached after '+n+' frames');
}

test('only the direction-facing cab can take a true endpoint and an integer door phase',()=>{
  const cab=southCabDrive(limit);
  assert.equal(cab.ride,null);
  for(const phase of [26.4,47.3,52,102,117.4]){
    assert.equal(cab.take(1,auto(phase),phase),false);
    assert.equal(cab.take(-1,auto(phase),phase),false);
  }
  assert.equal(cab.take(-1,auto(36),36),false);
  assert.equal(cab.take(1,auto(83),83),false);
  for(const [side,t] of [[1,36],[1,49],[-1,83],[1,121],[1,117]]){
    assert.ok(cab.take(side,auto(t),t));
    assert.deepEqual(physical(cab.ride),physical(auto(t)));
    const before=physical(cab.ride),next=cab.release();
    assert.notEqual(next,null);
    assert.deepEqual(physical(auto(next)),before);
  }
});

test('12A door/traction interlock, interruption, brake priority, and fresh inputs do not depend on a high display rate',()=>{
  const cab=southCabDrive(limit);
  cab.take(1,auto(34),34);
  cab.input('pointer:7','power');
  for(let i=0;i<9;i++)cab.step(.049);
  assert.ok(cab.ride.door>.1&&cab.ride.door<.9);assert.equal(cab.ride.run,0);
  assert.equal(cab.release(),null);assert.equal(cab.stationDoor(),false);
  cab.pause(); // canceled finger: closure may finish, but the old power cannot run
  for(let i=0;i<150;i++)cab.step(.05);
  assert.deepEqual(physical(cab.ride),[0,0,0,false]);
  assert.ok(cab.stationDoor());until(()=>cab.ride.door===1,()=>cab.step(.033),90);
  cab.input('actual-second-press','power');
  until(()=>cab.ride.speed>8,()=>cab.step(.048));
  assert.ok(cab.ride.run>0&&cab.ride.door===0);
  assert.equal(cab.release(),null);assert.equal(cab.stand(),false);assert.equal(cab.stationDoor(),false);
  const before=physical(cab.ride);
  cab.input('actual-other-finger','brake');
  for(let i=0;i<12;i++)cab.step(.042);
  assert.ok(cab.ride.speed<before[1]&&cab.ride.run>before[0]);
  cab.input('actual-other-finger');
  cab.step(.05,false); // window blur while still moving
  assert.equal(cab.status.interrupted,true);
  cab.input('stale','power');
  until(()=>cab.ride.speed===0,()=>cab.step(.041));
  const stopped=cab.ride.run;
  for(let i=0;i<135;i++)cab.step(.037,true);
  assert.equal(cab.ride.run,stopped);
  cab.input('fresh','power');for(let i=0;i<15;i++)cab.step(.033);
  assert.ok(cab.ride.run>stopped&&cab.ride.speed>0);
});

function runLeg(cab,side,getDt){
  const end=side===1?limit:0;
  let speed=cab.ride.speed,run=cab.ride.run,braking=0,peak=0,elapsed=0;
  cab.input('power','power');
  until(()=>cab.ride.run===end&&cab.ride.speed===0,i=>{
    const dt=getDt(i);cab.step(dt);elapsed+=dt;
    const next=cab.ride;
    assert.ok(next.run>=0&&next.run<=limit);
    assert.ok((next.run-run)*side>=0&&Math.abs(next.run-run)<=26*dt+.00151);
    assert.ok(next.speed>=0&&next.speed<=26);
    if(next.run!==end&&next.run!==0)assert.equal(next.door,0);
    if(next.speed<speed)braking++;
    assert.ok(next.speed-speed<=1.34*dt+1e-7);
    assert.ok(speed-next.speed<=2.12*dt+.151,'no meaningful speed discontinuity at the end marker');
    peak=Math.max(peak,next.speed);run=next.run;speed=next.speed;
  });
  assert.ok(braking>10&&peak>17&&elapsed>20);
  return {elapsed,peak,braking};
}
test('outbound and return are continuously bounded; east can hold and hand back without a position or door jump',t=>{
  const a=southCabDrive(limit);
  assert.ok(a.take(1,auto(41),41));
  const out=runLeg(a,1,i=>[.013,.05,.023,.018][i%4]);
  assert.deepEqual(physical(a.ride),[limit,0,0,false]);
  // Leave wrong-end traction held for 35 real game seconds.
  for(let i=0;i<700;i++)a.step(.05);
  assert.deepEqual(physical(a.ride),[limit,0,0,false]);
  assert.equal(a.stationDoor(),false);
  const eastResume=a.release();assert.equal(eastResume,82);
  assert.deepEqual(physical(auto(eastResume)),[limit,0,0,false]);
  assert.ok(auto(eastResume+3.99).run===limit&&auto(eastResume+4.03).run<limit);
  // A different journey stays manually parked while the player walks through
  // all six cars; the active end must be changed before any return movement.
  const b=southCabDrive(limit);b.take(1,auto(48.7),48.7);runLeg(b,1,()=>.05);
  assert.ok(b.stand());assert.equal(b.take(1,b.ride,82),false);
  for(let i=0;i<750;i++)b.step(.05);
  assert.equal(b.status.waiting,true);assert.equal(b.ride.run,limit);
  assert.ok(b.take(-1,b.ride,82));
  const home=runLeg(b,-1,i=>[.05,.02,.035][i%3]);
  assert.equal(b.ride.arrived,true);b.step(.05);
  assert.ok(b.ride.door>0&&b.ride.door<.2);assert.equal(b.release(),null);
  // Even held traction in the wrong cab must not re-close the returned doors.
  until(()=>b.ride.door===1,()=>b.step(.049),40);
  assert.deepEqual(physical(b.ride),[0,0,1,true]);
  assert.ok(b.stationDoor());
  until(()=>b.ride.door===0,()=>b.step(.05),40);
  assert.equal(b.ride.run,0);
  assert.ok(b.stationDoor());
  until(()=>b.ride.door===1,()=>b.step(.05),40);
  const resume=b.release();assert.deepEqual(physical(auto(resume)),[0,0,1,true]);
  t.diagnostic('Physical game path '+limit.toFixed(3)+' m each way; drivers '+out.elapsed.toFixed(2)+' s out / '+home.elapsed.toFixed(2)+' s back before door movement, '+out.peak.toFixed(2)+' m/s limit.');
});

function canvas(t){
  const saved={document:globalThis.document,Image:globalThis.Image};
  globalThis.Image=class {width=448;decode(){return Promise.resolve();}};
  globalThis.document={createElement(type){
    assert.equal(type,'canvas');
    const element={},pixels=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
    const ctx=new Proxy({canvas:element,createImageData:pixels,getImageData:(_x,_y,w,h)=>pixels(w,h),
      createRadialGradient:()=>({addColorStop:noop}),createLinearGradient:()=>({addColorStop:noop})},
      {get:(a,k)=>Object.hasOwn(a,k)?a[k]:noop});
    element.getContext=()=>ctx;return element;
  }};
  t.after(()=>Object.assign(globalThis,saved));
}
function fixture(t){
  const unit=new T.BoxGeometry(1,1,1),panel=new T.PlaneGeometry(1,1),round=new T.CylinderGeometry(.5,.5,1,12);
  const ball=new T.SphereGeometry(.5,8,6),shape=new T.MeshStandardMaterial({vertexColors:true});
  const plant=new T.MeshBasicMaterial({vertexColors:true,transparent:true});
  let clock=0,room,camera,eye,allowed=true;
  const renderer={autoClear:true,clear:noop,clearDepth:noop,render(s,c){room=s;camera=c;}};
  const outside={limit,pose:track.at,controlsAllowed:()=>allowed,reset:noop,
    render(_r,c,run,_t,door,anchor){eye={local:c.position.clone(),run,door,anchor};}};
  const notices=[];
  const inside=southConcourse(T,{unit,panel,round,ball,shape,plant,grass:plant},
    {key:'visit-southRailNorthDoor',name:'合肥南站北进站口',kind:'rail'},
    ()=>({group:new T.Group(),rig:{thighL:new T.Object3D(),forearmR:new T.Object3D(),head:new T.Object3D()},pose:noop}),
    {playDoorChime:noop,playGateScan:noop},()=>'10:35',noop,noop,outside);
  t.after(()=>{inside.dispose();for(const a of [unit,panel,round,ball,shape,plant])a.dispose();});
  const frame=(dt=.05,key)=>inside.frame(renderer,1.6,new Set(key?[key]:[]),dt,clock+=dt);
  function move(x,z){
    let m=0;
    for(let i=0;i<1400;i++){
      const [X,Z,yaw]=inside.position,dist=Math.hypot(x-X,z-Z);
      if(dist<.012)return m;
      inside.orbit((yaw-Math.atan2(x-X,z-Z))/.005,0,true);
      frame(Math.min(.05,dist/3.55),'KeyW');
      const [a,b]=inside.position,d=Math.hypot(a-X,b-Z);
      assert.ok(d>1e-6,JSON.stringify({wanted:[x,z],at:inside.position,prompt:inside.prompt}));
      m+=d;
    }
    assert.fail(JSON.stringify({wanted:[x,z],at:inside.position,prompt:inside.prompt}));
  }
  function use(expected){
    assert.match(inside.prompt,expected);
    return inside.use((title,message)=>notices.push([title,message]));
  }
  function board(){
    // Same coordinates established by the independent G2 stand-alone browser
    // test. Use the actual north entrance initialization, physical walker,
    // gate and boarding methods; no positionAt or phase hook.
    move(0,22.14);use(/安检/);assert.equal(inside.status.screened,true);
    for(const p of [[10.86,22.14],[10.86,6.26],[14.45,6.26],[14.45,-29.65]])move(...p);
    assert.ok(inside.position[3]>4);
    until(()=>inside.status.shift.door>.92&&inside.status.shift.t<32,()=>frame(),2360);
    use(/12A.*站台/);assert.equal(inside.status.surface,'platform');
    for(const p of [[21.6,-56.51],[8.7,-56.51],[8.7,-65.35]])move(...p);
    until(()=>inside.prompt==='登上 01 车'&&inside.status.shift.t>=32&&inside.status.shift.t<38,()=>frame(),2360);
    use(/^登上 01 车$/);frame();assert.equal(inside.status.surface,'coach');
  }
  const step=(key='')=>frame(.05,key);
  const doors=()=>{const found=[];room.traverse(o=>{if(o.name==='动车 · 车门')found.push(o.position.z);});return found;};
  const status=()=>inside.status.ride;
  return {inside,board,use,notices,frame,step,move,doors,status,get camera(){return camera;},get eye(){return eye;},
    get room(){return room;},set focus(value){allowed=value;}};
}

test('ordinary north gate and 12A trip still exercise the original automatic phase at every frame',t=>{
  canvas(t);const f=fixture(t);
  f.board();let doorOpen=false,going=false,turn=false,returning=false;
  until(()=>f.status().time>120,()=>{
    f.step();
    const {time,...ride}=f.status();
    const ref=auto(time);
    assert.deepEqual(ride,{seat:null,car:0,coaches:6,...ref});
    doorOpen||=ride.door===1&&ride.run===0&&!ride.arrived;
    going||=ride.phase==='驶向站场东侧';
    turn||=ride.run===limit&&ride.speed===0;
    returning||=ride.phase==='返回合肥南站';
    assert.equal(f.inside.southCab,null);
  });
  assert.ok(doorOpen&&going&&turn&&returning);
  const actors=[];f.room.traverse(o=>{if(o.name.includes('端模拟驾驶室'))actors.push(o.name);});
  assert.deepEqual(actors,[],'no new cab geometry, GPU objects or RNG calls until ordinary passenger explicitly opens one');
});

test('real 12A venue flow enters and takes each cab, walks its corridor, exits 02 and reboards normally',t=>{
  canvas(t);const f=fixture(t);
  const {inside,use,move,status,notices}=f;
  f.board();
  move(0,coachDoor);move(0,1.39);
  for(let i=0;i<12;i++)f.step('KeyW');
  assert.ok(inside.position[1]<1.66,'unopened opaque cab door blocks the real player');
  const closedFrame=f.camera.position.z;
  use(/^打开驾驶室门$/);move(0,2.72);
  assert.ok(f.camera.position.z>closedFrame+1.04&&status().car===0);
  use(/^接管 01 端$/);assert.equal(status().manual.owner,1);
  assert.ok(inside.southCab&&inside.mode.startsWith('01'));
  f.step('KeyW');assert.equal(status().run,0,'walking W alone is not the held-control event');
  inside.southCab.input('keydown:W','power');
  until(()=>status().speed>4,()=>f.step());
  assert.equal(inside.southCab.stationDoor(),false);
  assert.equal(inside.southCab.handover(),false);
  use(/^查看驾驶状态$/);
  assert.match(notices.at(-1)[0],/请停稳/);
  // An actual activity guard (scoped to the South cab) interrupted during
  // movement stops and resumes only with a new independent input.
  f.focus=false;f.step();f.focus=true;
  until(()=>status().speed===0,()=>f.step());const parked=status().run;
  for(let i=0;i<32;i++)f.step();assert.equal(status().run,parked);
  inside.southCab.input('fresh-W','power');until(()=>status().run===limit,()=>f.step());
  for(let i=0;i<650;i++)f.step();assert.equal(status().run,limit);
  assert.equal(status().door,0);
  use(/^起身离开驾驶座$/);
  assert.equal(inside.southCab,null);assert.ok(status().manual.waiting);
  const start=inside.position[1];
  let travelled=move(0,1.39);
  travelled+=move(0,-5*coachSpacing-17.30);
  use(/^打开驾驶室门$/);travelled+=move(0,-5*coachSpacing-19.04);
  assert.ok(travelled>138&&inside.position[1]<start-137);
  assert.equal(status().run,limit);
  use(/^接管 06 端$/);assert.equal(status().manual.owner,-1);
  f.step();
  const pose=track.at(limit-5*coachSpacing);
  assert.ok(Math.abs(Math.atan2(Math.sin(inside.compassYaw-pose.yaw-Math.PI),Math.cos(inside.compassYaw-pose.yaw-Math.PI)))<1e-8);
  assert.ok(f.eye.anchor&&f.eye.local.z<-136);
  // Switch through the normal exterior view and back; no stale power.
  inside.transportView.toggle();f.step();assert.equal(f.eye.anchor,undefined);
  inside.transportView.toggle();f.step();inside.transportView.toggle();f.step();
  assert.ok(inside.southCab);inside.southCab.input('return-W','power');
  until(()=>status().arrived&&status().door===1,()=>f.step());
  assert.deepEqual(physical(status()),[0,0,1,true]);
  assert.equal(f.doors().length,24);
  for(const [i,z] of f.doors().entries()){
    const car=Math.floor(i/4),d=Math.abs(z-(coachDoor-car*coachSpacing));
    assert.ok(Math.abs(d-(car<2&&i%4<2?.979:.319))<1e-8,[i,z,d]);
  }
  const was=physical(status());assert.ok(inside.southCab.handover());
  assert.deepEqual(physical(status()),was);
  use(/^退出驾驶座$/);
  move(0,-5*coachSpacing-17.1);move(0,coachDoor-coachSpacing);move(-.57,coachDoor-coachSpacing);
  use(/^下车到 12A 站台$/);assert.ok(inside.status.surface==='platform');
  use(/^登上 02 车$/);f.step();
  assert.equal(status().car,1);assert.equal(status().manual,undefined);
  assert.deepEqual(physical(status()),[0,0,1,false]);
  t.diagnostic('Real station and cabin walkers: north gate, 12A, 01 desk, '+travelled.toFixed(2)+' m to the rear desk, ordinary 02 alight and reboard.');
});

test('production HUD binds fresh keyboard / captured finger separately and drops input on cancel, blur and focus yielding',()=>{
  class EventTarget {
    constructor(){this.handlers={};this.classList={values:new Set(),contains(s){return this.values.has(s);},add(s){this.values.add(s);},remove(s){this.values.delete(s);}};
      this.hidden=true;this.textContent='';this.disabled=false;this.tagName='BUTTON';this.dataset={};}
    addEventListener(k,handler){(this.handlers[k]??=[]).push(handler);}
    dispatch(k,event={}){event.target??=this;event.preventDefault??=noop;event.stopImmediatePropagation??=noop;
      for(const f of this.handlers[k]??[])f(event);}
    querySelectorAll(){return this.children;}
    closest(){return null;}
    setPointerCapture(id){this.capture=id;}
  }
  const document=new EventTarget(),window=new EventTarget(),nodes={};
  const H=id=>nodes[id]??=new EventTarget();
  document.hidden=false;document.hasFocus=()=>true;document.querySelector=()=>false;
  document.activeElement=new EventTarget();document.activeElement.tagName='BODY';
  const power=new EventTarget(),brake=new EventTarget();power.dataset.southDrive='power';brake.dataset.southDrive='brake';
  power.closest=()=>power;brake.closest=()=>brake;H('south-cab').children=[power,brake];
  const traces=[],controls={speed:18,ending:'12A 站台',remaining:81,phase:'正在前行',canDoor:false,canGiveBack:false,door:0,
    input(...args){traces.push(args);},interrupt(){traces.push(['cancel']);},stationDoor:noop,handover:()=>false};
  const input=readFileSync(new URL('../src/core/integration.js',import.meta.url),'utf8').split('let __mzSyncSouthCab=()=>{};')[1]
    .split('function __mzTouchAndJournalInside')[0];
  const init=new Function('H','window','document','S9','C9','__mzGame','__mzJournal','__mzDispatch','__mzTaxi','gxt','m9',
    'let __mzSyncSouthCab=()=>{};'+input+';__mzSetupSouthCab();return __mzSyncSouthCab;');
  const sync=init(H,window,document,{southCab:controls},true,{},null,null,null,noop,new Set());sync();
  assert.equal(H('south-cab').hidden,false);assert.match(H('south-cab-metrics').textContent,/18 km\/h.*81 m/);
  assert.ok(H('south-cab-auto').disabled&&H('south-cab-doors').disabled);
  window.dispatch('keydown',{target:document.activeElement,code:'KeyW',repeat:true});assert.equal(traces.length,0);
  window.dispatch('keydown',{target:document.activeElement,code:'KeyW',repeat:false});assert.deepEqual(traces.at(-1),['key:KeyW','power']);
  power.dispatch('pointerdown',{button:0,pointerId:31});assert.equal(power.capture,31);
  brake.dispatch('pointerdown',{button:0,pointerId:32});assert.equal(brake.capture,32);
  power.dispatch('pointerup',{pointerId:31});assert.deepEqual(traces.at(-1),['pointer:31']);
  power.dispatch('lostpointercapture',{pointerId:31});assert.deepEqual(traces.at(-1),['pointer:31']);
  brake.dispatch('pointercancel',{pointerId:32});assert.deepEqual(traces.at(-1),['cancel']);
  assert.ok(!power.classList.contains('held')&&!brake.classList.contains('held'));
  window.dispatch('keyup',{code:'KeyW'});assert.deepEqual(traces.at(-1),['key:KeyW']);
  window.dispatch('blur');assert.deepEqual(traces.at(-1),['cancel']);
  document.hidden=true;document.dispatch('visibilitychange');assert.deepEqual(traces.at(-1),['cancel']);
  sync();assert.equal(H('south-cab').hidden,true);
});
