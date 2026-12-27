import {venueScene,venueWalker,venueMap} from '../landmarks/venues/venue-walk.js';
import {printBoard} from '../landmarks/landmark-kit.js';
import {interiorFinish,interiorLight,interiorContact} from '../buildings/interior-finishes.js';
import {producePacks} from './fresh-market.js';
import {randomStream,seedOf} from '../core/city-simulation.js';
import {roomClear,walkingBody} from '../roads/road-clearance.js';

// This has no world position, real door, outside screenshot, brand or travel hook.
const layoutId='huilin/2f/simulated/v1';
export const marketPrototypeLabel='室内模拟布局 · 非真实平面';
export const defaultMarketVariant='community';
const bounds=Object.freeze([-9,-11,9,11]), ceiling=3.44;
const spawn=Object.freeze([0,9,Math.PI,0,-.04]);
const racks=Object.freeze([
 {id:'green',x:-3.55,z:3.25,w:1.10,d:3.50,h:1.23,kind:0,tone:'#637865',levels:[.28,.60,.94]},
 {id:'dry',x:3.55,z:3.25,w:1.10,d:3.50,h:1.48,kind:1,tone:'#7d7965',levels:[.32,.69,1.05]},
 {id:'grain',x:-3.55,z:-3.45,w:1.10,d:4.50,h:1.67,kind:2,tone:'#636d69',levels:[.31,.71,1.12]},
 {id:'daily',x:3.55,z:-3.45,w:1.10,d:4.50,h:1.84,kind:3,tone:'#6a7178',levels:[.31,.70,1.12,1.53]},
].map(row=>Object.freeze({...row,levels:Object.freeze(row.levels)})));
const island={x:-6.35,z:6.05,w:2.05,d:1.24,h:.91},
      counter={x:6.68,z:6.70,w:1.38,d:1.36,h:.96},
      cold={x:0,z:-9.79,w:8.25,d:1.16,h:2.01};
const fixtures=[...racks,island,counter,cold];
const blocks=Object.freeze(fixtures.map(({x,z,w,d})=>Object.freeze([x,z,w*.5,d*.5])));
const hover=Object.freeze([
 {id:'leaf',text:'查看果蔬示意',item:'叶菜（示意）',x:-1.95,z:3.25,r:.77},
 {id:'grocery',text:'查看粮油示意',item:'谷物（示意）',x:1.95,z:-3.25,r:.77},
 {id:'checkout',text:'查看试玩清单',x:5.18,z:6.70,r:.72},
 {id:'return',text:'退出室内模拟',x:0,z:9.18,r:.82},
].map(Object.freeze));
const colors=[
 ['#a98863','#d2ae67','#777b45','#9b633b','#adbd72'],
 ['#b78262','#e2cc93','#82a3a0','#a98f72','#b9ad83'],
 ['#dabf83','#a77b57','#8d9d71','#b6aaa0','#c1b27b'],
 ['#d5c5a9','#83a2aa','#c28e75','#a59eaf','#b0a275'],
];
const colorAt=(a,r)=>a[Math.floor(r()*a.length)];
const inventoryName=Object.freeze({leaf:'叶菜（示意）',grocery:'谷物（示意）'});
export function marketPrototypeLayout(variant=defaultMarketVariant){
 const label=marketPrototypeLabel,stock=[];
 for(const rack of racks){
  for(const [tier,y] of rack.levels.entries()){
   for(const side of [-1,1]){
    const key=layoutId+'/'+variant+'/'+rack.id+'/'+tier+'/'+side,rnd=randomStream(key);
    const slots=tier===0?3:4,gap=(rack.d-.53)/slots;
    const filled=2+(tier>0&&(tier+rack.kind+side+1)%3===0?1:0), start=Math.floor(rnd()*slots);
    for(let slot=0;slot<slots;slot++){
     if((slot+slots-start)%slots>=filled)continue;
     const kind=rack.kind===0?(tier===2?'leaf':'crate'):rack.kind===3&&tier!==0?'bottle':'box';
     const w=kind==='leaf'?.261:.245+rnd()*.049,
           d=kind==='bottle'?Math.min(.41,gap*.64):Math.min(.62,gap*.78),
           h=kind==='leaf'?.064:kind==='crate'?.112:.15+rnd()*.142;
     const support=y+.033;
     stock.push({rack:rack.id,tier,side,slot,slots,kind,
      x:rack.x+.271*side,y:support+h/2,z:rack.z+(slot+.5-slots*.5)*gap+(rnd()-.5)*.083,
      w,h,d,support,color:colorAt(colors[rack.kind],rnd)});
    }
   }
  }
 }
 return {label,key:layoutId,seed:seedOf(layoutId+'/'+variant),bounds,spawn,ceiling,blocks,racks,stock,hover,
  route:[[0,9],[0,0],[6.15,0],[6.15,-7.2],[-6.15,-7.2],[-6.15,0],[0,0],[0,9]]};
}

export function marketPrototypeClear(x,z,radius=walkingBody.walkRadius){
 const pad=radius+.12;
 return x>=bounds[0]+pad&&x<=bounds[2]-pad&&z>=bounds[1]+pad&&z<=bounds[3]-pad&&roomClear(blocks,x,z,radius);
}

// Only the two taller fictional shelving sets borrow the existing millwork finish.
function finishMarketShelfMillwork(T,root,unit,steel,powder,panels){
 const rows=[],batches=[];
 const same=(array,start,expected)=>expected.every((n,j)=>Object.is(array[start+j],n));
 for(const [material,count,selected] of [[steel,22,7],[powder,78,6]]){
  const matches=root.children.filter(o=>o.isInstancedMesh&&o.geometry===unit&&o.material===material);
  const old=matches[0],parts=panels.filter(p=>p[0]===material);
  if(matches.length!==1||parts.length!==selected||old.count!==count||
     old.instanceMatrix.count!==count||old.instanceColor?.count!==count||
     old.instanceMatrix.itemSize!==16||old.instanceColor.itemSize!==3||
     old.instanceMatrix.normalized||old.instanceColor.normalized||
     !(old.instanceMatrix.array instanceof Float32Array)||!(old.instanceColor.array instanceof Float32Array)||
     !old.boundingSphere||old.castShadow||!old.receiveShadow)return;
  const indices=new Set(),a=old.instanceMatrix.array,c=old.instanceColor.array;
  for(const [mat,[x,y,z,w,h,d,color]] of parts){
   const matrix=new Float32Array([w,0,0,0,0,h,0,0,0,0,d,0,x,y,z,1]),
         tint=new Float32Array(new T.Color(color).toArray()),found=[];
   for(let i=0;i<count;i++)if(same(a,i*16,matrix)&&same(c,i*3,tint))found.push(i);
   if(found.length!==1||indices.has(found[0]))return;
   const i=found[0];indices.add(i);rows.push(a.slice(i*16,i*16+16));
  }
  batches.push({old,indices});
 }
 if(panels.length!==13||rows.length!==13)return;
 const [first,second]=batches.map(b=>b.old);
 const meshFlags=['visible','castShadow','receiveShadow','frustumCulled','renderOrder','customDepthMaterial','customDistanceMaterial'];
 if(meshFlags.some(k=>first[k]!==second[k])||first.layers.mask!==second.layers.mask)return;
 const wood=interiorFinish(T,'mallMillwork');
 const depthFlags=['side','shadowSide','transparent','opacity','alphaTest','alphaHash','alphaToCoverage',
  'depthTest','depthWrite','depthFunc','colorWrite','polygonOffset','polygonOffsetFactor','polygonOffsetUnits',
  'clippingPlanes','clipIntersection','clipShadows','displacementMap','displacementScale','displacementBias',
  'blending','stencilWrite','stencilFunc','stencilRef','stencilFuncMask','stencilWriteMask','stencilFail','stencilZFail','stencilZPass'];
 if(depthFlags.some(k=>wood[k]!==steel[k]||wood[k]!==powder[k]))return;
 const mesh=new T.InstancedMesh(unit,wood,rows.length),matrix=new T.Matrix4(),tint=new T.Color('#f1e4d2');
 rows.forEach((row,i)=>{mesh.setMatrixAt(i,matrix.fromArray(row));mesh.setColorAt(i,tint);});
 for(const k of meshFlags)mesh[k]=first[k];
 mesh.layers.mask=first.layers.mask;mesh.computeBoundingSphere();
 // The old batches have not been rendered yet. Keep their buffers, inactive
 // tail, conservative bounds and all remaining rows in their original order.
 for(const {old,indices} of batches){
  const a=old.instanceMatrix.array,c=old.instanceColor.array;let write=0;
  for(let i=0;i<old.count;i++)if(!indices.has(i)){
   if(write!==i){a.copyWithin(write*16,i*16,i*16+16);c.copyWithin(write*3,i*3,i*3+3);}
   write++;
  }
  old.count=write;
 }
 root.add(mesh); // venueScene owns the instance; the finish and unit stay shared.
}

export function createMarketPrototype(T,materials,{variant=defaultMarketVariant}={}){
 const plan=marketPrototypeLayout(variant);
 const v=venueScene(T,materials,{id:layoutId,name:'二层社区超市 · 模拟',simulated:true},'#d7d2c3');
 v.sky.color.set('#fff1d6');v.sky.groundColor.set('#748080');v.sky.intensity=1.65;
 v.key.color.set('#fff2d9');v.key.position.set(-4.5,8.4,6.1);v.key.intensity=1.38;
 const k=v.kit(), b=k.box;
 const powder=interiorFinish(T,'powderCoat'), steel=interiorFinish(T,'steel'),floor=interiorFinish(T,'ceramics'),
       wall=interiorFinish(T,'paintedWall'),shadow=interiorContact(T),lamp=interiorLight(T), glass=v.glass(0xb9d5d2);
 const shelfPanels=[];
 const shelfPanel=(material,selected,...args)=>{
  k.finishBox(material,...args);
  if(selected)shelfPanels.push([material,args]);
 };
 const pb=(...args)=>k.finishBox(powder,...args),sb=(...args)=>k.finishBox(steel,...args),
       lit=(...args)=>k.finishBox(lamp,...args),wb=(...args)=>k.finishBox(wall,...args),
       contact=(x,z,w,d)=>k.plant(shadow,x,.012,z,w,d,1,'#fff',0,-Math.PI/2);
 k.finishBox(floor,0,-.105,0,18,.21,22,'#bdbbb0');
 wb(0,ceiling+.045,0,18,.09,22,'#ebe9df');
 for(const side of [-1,1]){
  wb(0,ceiling*.5,side*10.99,18,ceiling,.17,'#e2dfd3');wb(side*8.98,ceiling*.5,0,.18,ceiling,22,'#e2dfd3');
  pb(0,.105,side*10.885,17.72,.21,.058,'#858984');pb(side*8.86,.105,0,.059,.21,21.68,'#858984');
 }
 // Match the existing ceramics shopLights reflection; housings touch the ceiling.
 for(const x of [-1.88,1.88])for(const z of [-4.15,-.65,2.85]){
  pb(x,3.32,z,2.32,.24,.33,'#a8aaa3');
  lit(x,3.19,z,2.12,.02,.20,'#fff7eb');
 }
 k.face(0,2.97,-10.88,3.08,.76,printBoard({
  tag:'室内模拟 · 不作导航',title:'模拟布局',sub:'陈列和通道均为游戏示意',color:'#3e5750',accent:'#e3d1a1',
 }),0,true,256);
 for(const r of racks){
  contact(r.x,r.z,r.w+.21,r.d+.21);
  pb(r.x,.14,r.z,r.w-.07,.24,r.d-.075,'#5f6260');
  for(const sx of [-1,1])for(const sz of [-1,1])
   pb(r.x+sx*.505,r.h*.50,r.z+sz*(r.d/2-.042),.072,r.h,.066,r.tone);
  for(const [n,y] of r.levels.entries()){
   shelfPanel(steel,r.kind>=2,r.x,y,r.z,r.w-.062,.066,r.d-.11,r.kind===0?'#b7b9a5':'#adb1ad');
   if(r.kind>=2)pb(r.x,y+.011,r.z,r.w-.117,.046,.058,r.tone);
   if(n===r.levels.length-1||n===0)for(const sx of [-1,1])
    pb(r.x+sx*.526,y+.009,r.z,.032,.045,r.d-.094,n===0?'#d8d3c2':r.tone);
  }
  // Differing heights, rear panels and shorter, non-contiguous label carriers read as shelves rather than solid blocks.
  if(r.kind===3||r.kind===2)shelfPanel(powder,true,r.x,r.h*.60,r.z,.044,r.h*.75,r.d-.19,'#a5a8a1');
  for(const end of [-1,1]){
   if(end===1||r.kind>=2)shelfPanel(powder,r.kind>=2,r.x,.47,r.z+end*(r.d-.06)*.5,.66,.51,.045,r.tone);
   if(end===1)b(r.x,.79,r.z+end*(r.d-.035)*.5,.52,.061,.029,'#e4dfcc');
  }
 }
 // Reuse the 128² leaf atlas and retain ownership of only the resources produced by that factory.
 const packageRoot=new T.Group();packageRoot.name='室内模拟 · 净菜包装';v.root.add(packageRoot);
 const packs=producePacks(T,packageRoot);
 for(const p of plan.stock){
  if(p.kind==='leaf')packs.add(p.x,p.y,p.z,p.w,p.h,p.d);
  else if(p.kind==='bottle'){
   k.cyl(p.x,p.y,p.z,p.w*.79,p.h,p.w*.79,p.color);
   if(p.tier===1&&p.slot%2===0){
    const h=.026;
    b(p.x,p.support+p.h+h*.5,p.z,p.w*.40,h,p.w*.40,'#f1e5cc');
   }
  }else{
   b(p.x,p.y,p.z,p.w,p.h,p.d,p.color);
   if(p.kind==='box'&&p.side===-1&&p.slot===1&&(p.tier===0||p.tier===1)){
    b(p.x+p.side*(p.w*.5+.002),p.y,p.z,.004,p.h*.57,p.d*.68,p.tier%2?'#dddbc4':'#eee8d0');
   }
  }
 }
 // A near low island gives depth and recognizable crates; slices rest flush on the shared top.
 contact(island.x,island.z,island.w+.35,island.d+.26);
 pb(island.x,.43,island.z,island.w-.13,.83,island.d-.12,'#526752');
 sb(island.x,.864,island.z,island.w,.075,island.d,'#888e83');
 const rnd=randomStream(layoutId+'/'+variant+'/island');
 for(let i=0;i<3;i++){
  const x=island.x+(i-1)*.63;
  pb(x,.92,island.z,.574,.036,.89,'#5c7154');
  for(const s of [-1,1])pb(x,.962,island.z+.40*s,.576,.087,.038,'#6c7b61');
  for(let j=0;j<4;j++){
   const H=.119+rnd()*.038;
   k.ball(x+(j%2-.5)*.235,.938+H*.5,island.z+(Math.floor(j/2)-.8)*.23,
    .162+rnd()*.033,H,.158+rnd()*.031,colorAt(i%2?colors[0]:['#c6823d','#d39a4c','#9ca947'],rnd),0,0,(rnd()-.5)*.11);
  }
 }
 const {x,z,w,d,h}=cold;
 contact(x,z,w+.25,d+.29);
 pb(x,.46,z,w,.88,d,'#707a78');pb(x,1.43,z-.478,w,.95,.162,'#738487');
 sb(x,.923,z,w,.061,d,'#aeb7b3');sb(x,h-.105,z,w,.21,d,'#a7afae');
 for(let j=0;j<=4;j++){
  const p=-w*.5+j*w/4;
  sb(p,1.406,z+.485,.070,1.06,.107,'#d3d8d1');
  if(j<4){
   const mid=p+w/8;
   pb(mid,1.22,z+.031,w/4-.15,.045,.754,'#8d9993');
   lit(mid,1.766,z+.381,w/4-.159,.024,.026,'#eff8e6');
   for(let slot=0;slot<j%2+2;slot++)b(mid-.54+slot*.35,1.342,z+.16,
    .294,.195,.337,colors[1][(slot+j)%colors[1].length]);
  }
 }
 // Three enclosing steel edges and a single restrained face, no mirror or render target.
 k.finishBox(glass,x,1.414,z+.469,w-.059,.954,.024,'#cde3dc');
 contact(counter.x,counter.z,counter.w+.18,counter.d+.28);
 pb(counter.x,.452,counter.z,counter.w-.09,.904,counter.d-.12,'#706c59');
 sb(counter.x,.938,counter.z,counter.w,.055,counter.d,'#b1b0a5');
 b(counter.x+.283,1.10,counter.z-.24,.112,.315,.103,'#525452');
 b(counter.x+.283,1.257,counter.z-.24,.369,.274,.052,'#393f3f',-.17);
 b(counter.x+.283,1.259,counter.z-.209,.32,.218,.012,'#7f957e',-.17);
 packs.finish();v.finish();
 finishMarketShelfMillwork(T,v.root,materials.unit,steel,powder,shelfPanels);
 const ownPacks=new Set();
 packageRoot.traverse(o=>{if(o.isMesh){ownPacks.add(o.geometry);ownPacks.add(o.material);ownPacks.add(o.material.map);}});
 const walker=venueWalker(v,plan.spawn,(X,Z)=>marketPrototypeClear(X,Z)?0:null);
 let disposed=false;const basket=new Set(),pending={exit:false};
 const position=()=>walker.position;
 const inRange=(p,t)=>Math.hypot(p.x-t.x,p.z-t.z)<t.r;
 function target(){return !disposed&&!pending.exit&&hover.find(a=>inRange(walker.p,a));}
 function use(desk){
  const t=target();
  if(!t)return {ok:false};
  if(t.id==='return'){pending.exit=true;basket.clear();return {ok:true,exit:true,label:marketPrototypeLabel};}
  if(t.id==='checkout'){
   const items=[...basket].map(i=>inventoryName[i]);
   return {ok:true,title:'试玩清单 · 不付款',items};
  }
  if(desk!==undefined&&desk!=='view')return {ok:false};
  basket.add(t.id);return {ok:true,title:'商品示意',item:t.item,count:basket.size};
 }
 return {
  mode:marketPrototypeLabel,simulated:true,plan,scene:v.scene,root:v.root,camera:v.camera,
  position,step(keys,dt){if(!disposed&&!pending.exit)walker.step(keys,Math.min(.05,Math.max(0,dt)));},
  aim(dx,dy){if(!disposed&&!pending.exit)walker.orbit(dx,dy,false);},
  prompt:()=>target()?.text??'',use,
  subtitle:'陈列与平面为游戏模拟，非真实导航',
  render(renderer,aspect,dt){if(!disposed&&!pending.exit)walker.look(renderer,aspect,dt);},
  minimap(g){
   if(disposed)return;
   venueMap(g,walker.p,[],bounds,marketPrototypeLabel,hover.map(({x,z})=>[x,z,'#ded2a7']));
  },
  dispose(){
   if(disposed)return;
   disposed=true;basket.clear();v.dispose();
   for(const item of ownPacks)item?.dispose();
   packageRoot.clear();ownPacks.clear();
  },
 };
}

// The cached finish canvases decode asynchronously. Observe only this open
// room's pending finish textures; the existing dirty frame owns all rendering.
function marketPendingFinishes(root){
 const pending=new Map();
 root.traverseVisible(o=>{
  if(!o.isMesh||!o.material?.userData.finish)return;
  for(const texture of [o.material.map,o.material.roughnessMap,o.material.bumpMap]){
   if(texture&&texture.userData.decoded!==true)pending.set(texture,texture.version);
  }
 });
 return pending;
}

// Explicit menu-only simulation. The world loop owns timing and the sole canvas;
// never enter a venue through the map or replace the player's world pose.
export function installMarketSimulation({T,renderer,materials,anchor,before,after,notify,cameraLook}){
 const make=(tag,text='',parent)=>{
  const node=document.createElement(tag);node.textContent=text;
  if(tag==='button')node.type='button';
  parent?.append(node);return node;
 };
 const dialog=make('dialog');dialog.id='market-simulation';
 const enter=make('button','汇林园二楼 · 室内模拟');
 enter.setAttribute('aria-haspopup','dialog');enter.setAttribute('aria-controls',dialog.id);anchor.after(enter);
 const surface=make('div','',dialog);surface.className='market-view';surface.setAttribute('aria-hidden','true');
 const info=make('section','',dialog);info.className='market-info';
 const title=make('strong',marketPrototypeLabel,info);title.id='market-title';
 const note=make('p','汇林园二楼社区超市样舱。平面、入口和陈列未核实。',info);note.id='market-note';
 dialog.setAttribute('aria-labelledby',title.id);dialog.setAttribute('aria-describedby',note.id);
 make('small','WASD / 方向键移动与转向 · 拖动观察 · F 互动 · Esc 返回',info);
 const actions=make('div','',info);actions.className='market-actions';
 const use=make('button','查看示意物件',actions);use.disabled=true;
 const close=make('button','退出并回到原位置',actions);close.autofocus=true;
 const feedback=make('output','',info);feedback.setAttribute('role','status');
 const pad=make('div','',dialog);pad.className='market-touch';pad.setAttribute('role','group');pad.setAttribute('aria-label','触屏移动');
 const keys=new Set(),held=new Map();
 let current,drag,dirty=true,width=0,height=0;
 let pendingFinishes=new Map();
 const size=new T.Vector2();
 const movement=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft']);
 function dirtyFrame(){dirty=true;}
 function releaseInputs(){
  keys.clear();
  for(const [id,{button}] of held)if(button.hasPointerCapture(id))button.releasePointerCapture(id);
  held.clear();
  if(drag&&surface.hasPointerCapture(drag[0]))surface.releasePointerCapture(drag[0]);
  drag=null;
 }
 function stop(){
  if(!current)return;
  const room=current;current=null;pendingFinishes.clear();releaseInputs();
  try{room.dispose();}finally{
   document.body.classList.remove('market-simulation-open');
   if(dialog.open)dialog.close();
   after();
  }
 }
 function interact(){
  const choice=current?.use();
  if(!choice?.ok)return;
  if(choice.exit){stop();return;}
  feedback.textContent=choice.items?choice.title+'：'+(choice.items.join('、')||'还未选取示意商品'):
   choice.title+'：'+choice.item+'，清单 '+choice.count+' 项。';
 }
 for(const [key,symbol,label] of [
  ['KeyW','↑','前进'],['KeyA','←','左移'],['KeyS','↓','后退'],['KeyD','→','右移'],
 ]){
  const button=make('button',symbol,pad);button.setAttribute('aria-label',label);
  button.addEventListener('pointerdown',e=>{
   if(!current||e.button!==0)return;
   e.preventDefault();button.setPointerCapture(e.pointerId);held.set(e.pointerId,{key,button});
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])
   button.addEventListener(event,e=>held.delete(e.pointerId));
  // Keyboard and assistive-technology activation also moves one small step.
  button.onclick=e=>{if(e.detail===0&&current){current.step(new Set([key]),.05);dirtyFrame();}};
 }
 surface.addEventListener('pointerdown',e=>{
  if(!current||drag||e.button!==0)return;
  surface.setPointerCapture(e.pointerId);drag=[e.pointerId,e.clientX,e.clientY];
 });
 surface.addEventListener('pointermove',e=>{
  if(!current||drag?.[0]!==e.pointerId)return;
  const [dx,dy]=cameraLook(e.clientX-drag[1],e.clientY-drag[2]);
  current.aim(dx,dy);drag=[e.pointerId,e.clientX,e.clientY];dirtyFrame();
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])
  surface.addEventListener(event,e=>{if(drag?.[0]===e.pointerId)drag=null;});
 close.onclick=stop;use.onclick=interact;
 dialog.addEventListener('cancel',e=>{e.preventDefault();stop();});
 dialog.addEventListener('close',()=>{if(!dialog.open)stop();});
 window.addEventListener('blur',releaseInputs);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInputs();else dirtyFrame();});
 document.body.append(dialog);
 enter.onclick=()=>{
  if(current||!before())return;
  try{
   if(renderer.getRenderTarget()||renderer.getContext().isContextLost())throw Error('Renderer unavailable');
   current=createMarketPrototype(T,materials());
   pendingFinishes=marketPendingFinishes(current.root);
   dirtyFrame();feedback.textContent='原街景已暂停。';
   use.disabled=true;dialog.showModal();document.body.classList.add('market-simulation-open');
   close.focus({preventScroll:true});
  }catch{
   if(current)stop();else after();
   notify('暂时无法打开室内模拟，请稍后再试。');
  }
 };
 return {
  get open(){return !!current;},
  key(e){
   // Preserve native tab/click semantics of modal buttons; page hotkeys are blocked by the caller.
   if(e.type==='keydown'&&(e.key==='Tab'||(e.key==='Enter'||e.key===' ')&&dialog.contains(e.target)))return;
   e.preventDefault();
   if(e.type==='keyup'){keys.delete(e.code);return;}
   if(e.code==='Escape'&&!e.repeat){stop();return;}
   if(e.code==='KeyF'&&!e.repeat){interact();return;}
   if(movement.has(e.code))keys.add(e.code);
  },
  frame(dt){
   if(!current||document.hidden)return;
   try{
    for(const [texture,version] of pendingFinishes)if(texture.userData.decoded===true&&texture.version!==version){
     pendingFinishes.delete(texture);dirtyFrame();
    }
    const input=held.size?new Set([...keys,...Array.from(held.values(),item=>item.key)]):keys;
    if(input.size){current.step(input,dt);dirtyFrame();}
    renderer.getSize(size);
    if(dirty||width!==size.x||height!==size.y){
     if(renderer.getRenderTarget()||renderer.getContext().isContextLost())throw Error('Renderer unavailable');
     width=size.x;height=size.y;
     current.render(renderer,width/Math.max(1,height),dt);dirty=false;
    }
    const prompt=current.prompt(),text=prompt||'查看示意物件';
    if(use.textContent!==text)use.textContent=text;
    // Do not strand keyboard focus on a control that became disabled.
    if(!prompt&&document.activeElement===use)close.focus({preventScroll:true});
    use.disabled=!prompt;
   }catch{stop();notify('室内模拟无法继续，已返回原位置。');}
  },
 };
}
