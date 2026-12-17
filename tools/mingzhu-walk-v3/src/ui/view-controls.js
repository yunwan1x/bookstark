import { installAnlanPreview } from '../landmarks/anlan-preview.js';
import { installMarketSimulation } from '../commerce/market-simulation.js';
// Shared input for the world canvas only. The joystick, map and TV own their
// own pointers. Offset angles are temporary and never feed the walking basis.
let __mzTurning=false;
const __mzLook=(()=>{
 const guide=H('view-guide'),glance=H('touch-glance'),canvas=W9;
 const fingers=new Map(),storage='mz-look-v1';
 const tabs=[...guide.querySelectorAll('nav button')];
 const defaults={speed:100,invert:false,return:true,lock:true};
 const settings={...defaults};
 try{
  const old=JSON.parse(localStorage.getItem(storage));
  for(const key in defaults)if(typeof old?.[key]===typeof defaults[key])settings[key]=old[key];
  settings.speed=It.clamp(settings.speed,40,200);
 }catch{}
 function configure(save){
  for(const key in defaults){
   const control=H('look-'+key);
   if(key==='speed'){control.value=settings.speed;H('look-value').textContent=settings.speed+'%';}
   else control.checked=settings[key];
   control.oninput=()=>{settings[key]=key==='speed'?+control.value:control.checked;configure(true);};
  }
  if(save)try{localStorage.setItem(storage,JSON.stringify(settings));}catch{}
 }
 configure(false);
 H('look-defaults').onclick=()=>{Object.assign(settings,defaults);configure(true);};
 function chapter(tab){
  for(const item of tabs){
   const selected=item===tab;
   item.setAttribute('aria-pressed',String(selected));H(item.getAttribute('aria-controls')).hidden=!selected;
  }
  H('guide-body').scrollTop=0;
 }
 for(const tab of tabs)tab.onclick=()=>chapter(tab);
 const locked=()=>document.pointerLockElement===canvas;
 const busy=()=>!!(document.querySelector('dialog[open],.dock.open,#journal:not([hidden]),#photo-preview:not([hidden]),#entry-lift:not([hidden])')||__mzGame?.photoMode||S9?.shopping);
 const room=()=>__mzGarageActive?__mzGarage:C9?S9:E9?.active?E9:_9?.active?_9:v9?.active?v9:null;
 const driver=()=>d9||__mzBike.riding;
 const rider=()=>__mzTaxi.aboard||__mzBus.aboard||!!__mzHitch;
 const walking=()=>!f9&&!S9?.flying&&!S9?.transportView&&(__mzGarageActive?!__mzGarage.pose().driving:
   __mzInsideView()||(!driver()&&!rider()&&!__mzBench));
 const first=()=>__mzInsideView()?__mzIndoorFirst:__mzDrivingCar()?__mzCabinOn:__mzStreetFirst();
 const MAX=85*Math.PI/180;
 let zoom=1,target=1,pan=0,nod=0,pinned=false,right=false,mouse=null,pinch=0,tap=null;
 let previous,mouseTip=false,returnDelay=0;
 function hold(v){
  pinned=v;glance.setAttribute('aria-pressed',String(v));
 }
 function release(){
  hold(false);right=false;pan=nod=0;
 }
 function cancel(){
  release();mouse=tap=null;fingers.clear();pinch=0;
 }
 function unlock(){
  cancel();
  if(locked())document.exitPointerLock();
 }
 function center(){
  release();target=1;__mzDragTimer=returnDelay=0;
  const local=room();
  if(local){local.orbit(0,0,true);return;}
  l9=0;Q=d9?.03:0;
  __mzWalkYaw=__mzTaxi.aboard?__mzTaxiLook:__mzBus.aboard?__mzBusLook:c9;
  __mzCamYaw=c9;__mzCamPitch=Q;
 }
 let plan,marketSimulation;
 const planKeys=new Set(),marketKeys=new Set();
 function mountPlan(){
  if(!h9||!__mzLandmarks?.createAnlanPlan)return;
  const toggle=H('menu-toggle');
  plan=installAnlanPreview({T:__mzTHREE,renderer:v7,anchor:H('siteMap'),
   create:(scene,ground)=>__mzLandmarks.createAnlanPlan(scene,ground),
   before(){
    if(document.querySelector('dialog[open]'))return false;
    const p=__mzDispatchPlayer();
    if(!p.outside||p.driving||p.cycling||p.overview||p.photo||__mzAuto?.active||__mzLeg||__mzLiftRide){
     __mzGame.showToast('请先回到户外，停止导航后步行查看');return false;
    }
    unlock();m9.clear();__mzCloseDock('menu');return true;
   },
   after(){m9.clear();toggle.focus({preventScroll:true});}
  });
  toggle.removeEventListener('click',mountPlan);
  window.addEventListener('keyup',e=>planKeys.delete(e.code),true);
  window.addEventListener('blur',()=>planKeys.clear());
 }
 function mountMarket(){
  if(!h9||!__mzNeighborhoods?.materials||!__mzDispatch)return;
  const toggle=H('menu-toggle');
  marketSimulation=installMarketSimulation({
   T:__mzTHREE,renderer:v7,materials:()=>__mzNeighborhoods.materials,anchor:H('siteMap'),
   before(){
    if(!h9||!H('menu-dock').classList.contains('open')||document.querySelector('dialog[open]'))return false;
    const p=__mzDispatchPlayer(),race=__mzDispatch.raceSnapshot().phase;
    if(!p.outside||p.driving||p.cycling||p.overview||p.photo||__mzAuto?.active||
       __mzLeg||__mzLiftRide||__mzDispatch.active||['countdown','running'].includes(race)||__mzLandmarks.inside){
     __mzGame.showToast('请先回到户外并结束当前行程，再打开室内模拟');return false;
    }
    // Keep the exterior look offsets; only release active input capture.
    if(locked())document.exitPointerLock();
    m9.clear();__mzCloseDock('menu');return true;
   },
   after(){m9.clear();toggle.focus({preventScroll:true});},
   notify:text=>__mzGame.showToast(text),
   cameraLook:(dx,dy)=>[dx*settings.speed/100,dy*settings.speed/100*(settings.invert?-1:1)],
  });
  toggle.removeEventListener('click',mountMarket);
  window.addEventListener('keyup',e=>{
   const held=marketKeys.delete(e.code);
   if(marketSimulation.open){e.stopImmediatePropagation();marketSimulation.key(e);}
   else if(held)e.stopImmediatePropagation();
  },true);
  window.addEventListener('blur',()=>marketKeys.clear());
 }
 H('menu-toggle').addEventListener('click',mountPlan);
 H('menu-toggle').addEventListener('click',mountMarket);
 function help(){
  if(guide.open||document.querySelector('dialog[open]'))return;
  unlock();m9.clear();
  const menu=H('menu-dock');
  if(menu.classList.contains('open'))H('menu-toggle').click();
  chapter(tabs[+matchMedia('(pointer: coarse)').matches]);
  guide.showModal();
 }
 H('guide-open').onclick=help;
 H('guide-close').onclick=()=>guide.close();
 guide.addEventListener('close',()=>{m9.clear();H('menu-toggle').focus({preventScroll:true});});
 guide.addEventListener('keydown',e=>e.stopPropagation());
 glance.onclick=()=>hold(!pinned);
 const ownsKeys=e=>e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea,[contenteditable=true]');
 window.addEventListener('keydown',e=>{
  if(marketSimulation?.open){
   e.stopImmediatePropagation();
   if(e.key!=='Tab')marketKeys.add(e.code);
   marketSimulation.key(e);return;
  }
  if(plan?.open){
   e.stopImmediatePropagation();
   planKeys.add(e.code);
   if(e.key==='Escape'){e.preventDefault();plan.close();}
   return;
  }
  if(e.repeat&&(planKeys.has(e.code)||marketKeys.has(e.code))){e.preventDefault();e.stopImmediatePropagation();return;}
  if(!h9||ownsKeys(e))return;
  if(guide.open)return;
  if(locked()&&e.code==='Escape'){
   e.preventDefault();e.stopImmediatePropagation();unlock();return;
  }
  if(e.key==='?'||e.code==='Slash'&&e.shiftKey){
   if(!busy()||H('menu-dock').classList.contains('open')){
    e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)help();
   }
   return;
  }
  if(busy()&&!__mzGame?.photoMode)return;
  if(e.code==='Home'||e.code==='KeyR'&&!S9?.flying){
   e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)center();
  }else if(e.code==='PageUp'||e.code==='PageDown'){
   e.preventDefault();e.stopImmediatePropagation();m9.add(e.code);
  }
 },true);
 function orbit(dx,dy,keyboard=false){
  if(!keyboard){
   const scale=settings.speed/100;
   dx*=scale;dy*=settings.invert?-scale:scale;
  }
  if((right||pinned)&&walking()){
   pan=__mzWrap(pan-dx*.0052);
   const base=room()?0:Q;
   nod=It.clamp(nod-dy*.0032,-MAX-base,MAX-base);
   return;
  }
  const local=room();
  if(local){
   if(__mzGarageActive){returnDelay=2;local.orbit(dx,dy,false,__mzCabinOn);return;}
   local.orbit(dx,dy);return;
  }
  const delta=dx*.0052;
  if(driver()){
   const car=__mzDrivingCar()&&__mzCabinOn;
   l9=car?It.clamp(l9-delta,-1.92,1.92):__mzWrap(l9-delta);
   Q=It.clamp(Q-dy*.0032,car?-1.12:-MAX,car?.98:MAX);
   __mzDragTimer=2;
  }else{
   const bounded=__mzStreetFirst()&&(__mzTaxi.aboard||__mzHitch&&!__mzHitch.bus&&!__mzHitch.openSeat);
   const base=__mzTaxi.aboard?__mzTaxiLook:c9;
   __mzWalkYaw=bounded?base+It.clamp(__mzWrap(__mzWalkYaw-base)-delta,-2.356,2.356):__mzWrap(__mzWalkYaw-delta);
   l9=__mzWrap(__mzWalkYaw-c9);
   Q=It.clamp(Q-dy*.0032,-MAX,MAX);
  }
 }
 function magnify(factor){
  const transport=S9?.transportView;
  const external=S9?.flying?S9.flightCamera?.chase:transport?transport.external&&!transport.forward:!first();
  if(f9||!external)return;
  target=It.clamp(target*factor,.55,1.75);
 }
 function distance(){
  const [a,b]=fingers.values();return Math.max(4,Math.hypot(a.x-b.x,a.y-b.y));
 }
 function lockTip(){
  if(!locked())__mzGame?.showToast('可按住拖动画面','当前窗口不支持锁定鼠标');
 }
 function requestLock(){
  if(!settings.lock||busy()||locked())return;
  if(!canvas.requestPointerLock)return lockTip();
  try{canvas.requestPointerLock()?.catch(()=>{});}catch{lockTip();}
 }
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey||!h9||busy())return;
  e.preventDefault();magnify(Math.exp(It.clamp(e.deltaY*(e.deltaMode?.04:.0014),-.42,.42)));
 },{passive:false});
 canvas.addEventListener('pointerdown',e=>{
  if(!h9||guide.open||(e.button!==0&&e.button!==2))return;
  const p={x:e.clientX,y:e.clientY,start:performance.now(),travel:0,id:e.pointerId};
  if(!locked())canvas.setPointerCapture(e.pointerId);
  if(e.pointerType==='touch'){
   fingers.set(e.pointerId,p);
   if(fingers.size>1){
    tap=null;pinch=distance();
    for(const f of fingers.values())f.multiple=true;
   }
  }else{mouse=p;right=e.button===2;}
 });
 canvas.addEventListener('pointermove',e=>{
  if(locked())return;
  const touch=e.pointerType==='touch',p=touch?fingers.get(e.pointerId):mouse;
  if(!p||p.id!==e.pointerId)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  p.x=e.clientX;p.y=e.clientY;p.travel+=Math.hypot(dx,dy);
  if(touch&&fingers.size>=2){
   const span=distance();magnify(pinch/span);pinch=span;return;
  }
  if(!p.multiple)orbit(dx,dy);
 });
 document.addEventListener('mousemove',e=>{
  if(!locked())return;
  if(busy()){unlock();return;}
  right=!!(e.buttons&2);orbit(e.movementX,e.movementY);
 });
 function finish(e){
  const ok=e.type==='pointerup',now=performance.now();
  if(e.pointerType==='touch'){
   const p=fingers.get(e.pointerId);if(!p)return;
   fingers.delete(e.pointerId);
   if(fingers.size>=2)pinch=distance();
   if(ok&&!p.multiple&&p.travel<10&&now-p.start<320){
    if(tap&&now-tap.time<340&&Math.hypot(p.x-tap.x,p.y-tap.y)<38){center();tap=null;}
    else tap={time:now,x:p.x,y:p.y};
   }else tap=null;
  }else if(mouse?.id===e.pointerId){
   const click=ok&&!right&&mouse.travel<4&&now-mouse.start<380;
   mouse=null;right=false;
   if(click)requestLock();
  }
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,finish);
 canvas.addEventListener('dblclick',center);
 document.addEventListener('pointerlockerror',lockTip);
 document.addEventListener('pointerlockchange',()=>{
  cancel();
  if(locked()&&!mouseTip){__mzGame?.showToast('鼠标已锁定','Esc 释放鼠标 · 按住右键环视');mouseTip=true;}
 });
 window.addEventListener('blur',unlock);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)unlock();});
 function frame(dt){
  if(locked()&&busy())unlock();
  if(mouse||fingers.size){
   if(__mzGarageActive)returnDelay=2;
   else if(driver())__mzDragTimer=2;
  }
  const here=room()||__mzHitch||(__mzTaxi.aboard?'taxi':__mzBus.aboard?'bus':d9?'car':__mzBike.riding?'bike':__mzBench?'bench':'walk');
  if(previous!==here){if(previous!==undefined)cancel();previous=here;}
  const foot=walking();
  if(!foot&&pinned)release();
  if(glance.hidden===foot)glance.hidden=!foot;
  const vertical=Number(m9.has('PageDown'))-Number(m9.has('PageUp'));
  const arrow=!room()&&!driver()&&!__mzAuto?.active;
  const horizontal=Number(m9.has('KeyE')||arrow&&m9.has('ArrowRight'))-Number(m9.has('KeyQ')||arrow&&m9.has('ArrowLeft'));
  const turn=!room()||__mzGarageActive&&__mzDrivingCar()||S9?.transportView?.external;
  if(vertical||turn&&horizontal)orbit(turn?horizontal*dt*356:0,vertical*dt*457,true);
  if(__mzGarageActive&&__mzDrivingCar()&&settings.return&&!__mzGarage.assisting&&Math.abs(__mzGarage.pose().speed)>.5){
   if(returnDelay>0)returnDelay-=dt;else if(!mouse&&!fingers.size)__mzGarage.recover(dt);
  }
  if(!right&&!pinned){
   pan=It.damp(pan,0,14,dt);nod=It.damp(nod,0,14,dt);
   if(Math.abs(pan)+Math.abs(nod)<.0005)pan=nod=0;
  }
  zoom=It.damp(zoom,target,15,dt);
  if(Math.abs(zoom-target)<.0005)zoom=target;
  if(S9?.transportView)S9.transportView.zoom=zoom;
  if(S9?.flightCamera)S9.flightCamera.zoom=zoom;
 }
 return {frame,center,release,orbit,help,marketFrame(dt){
   if(!marketSimulation?.open)return false;
   marketSimulation.frame(dt);return true;
  },get planOpen(){return !!plan?.open;},get zoom(){return zoom;},get pan(){return pan;},get nod(){return nod;},
  get free(){return right||pinned||!!pan||!!nod;},
  get follow(){return settings.return&&!mouse&&!fingers.size&&!right;},
  get pitch(){return It.clamp(Q+nod,-MAX,MAX);}};
})();
