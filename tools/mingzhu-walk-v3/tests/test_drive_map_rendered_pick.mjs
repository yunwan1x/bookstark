// Exercise the production driveCanvas event handlers with a controllable RAF
// and ResizeObserver host. Draw calls record the transform actually painted.
// Optional original revision replay reproduces the old bug, not a fake map picker.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {test} from 'node:test';
const loadEntry=entry=>import(pathToFileURL(entry).href);
const {driveCanvas}=process.env.MZ_MAP_PACKAGE?(await loadEntry(process.env.MZ_MAP_PACKAGE)):(await import('../src/ui/drive-map-canvas.js'));
const oldRev=process.env.MZ_MAP_RACE_BASE;
const prior=process.env.MZ_MAP_PACKAGE_BASE?(await loadEntry(process.env.MZ_MAP_PACKAGE_BASE)).driveCanvas:oldRev?(await import('data:text/javascript;base64,'+Buffer.from(execFileSync('git',['show',oldRev+':tools/mingzhu-walk-v3/src/ui/drive-map-canvas.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'}).replace(/from '([.][^']+)'/g,(_,path)=>'from '+JSON.stringify(new URL(path,new URL('../src/ui/drive-map-canvas.js',import.meta.url)).href))).toString('base64'))).driveCanvas:null;
const origin={x:5032.235643481711,z:4551.688742917395,mode:'own'},tap=[207.98899241801394,218.84849794313266];
const near=(a,b,tol=1e-8)=>assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<tol,JSON.stringify({actual:a,expected:b}));
const empty=()=>{};
function host(factory=driveCanvas,{dpr=1,cssWidth=563,cssHeight=463,auto=true,network={lines:new Map()}}={}){
 const els=new Map(),frames=[],calls=[],imgs=[];let callbacks=0,observer,paint=null,transform=[1,0,0,1,0,0],stack=[];
 class Path{constructor(svg){this.svg=svg;}moveTo(){}lineTo(){}}
 const rect={left:313.921875,top:76.59375,width:cssWidth,height:cssHeight};
 const context=new Proxy({
  setTransform(a,b,c,d,e,f){transform=[a,b,c,d,e,f];},save(){stack.push(transform.slice());},restore(){transform=stack.pop();},
  translate(x,y){transform[4]+=transform[0]*x+transform[2]*y;transform[5]+=transform[1]*x+transform[3]*y;},
  scale(x,y){transform[0]*=x;transform[1]*=x;transform[2]*=y;transform[3]*=y;},
  measureText(s){return {width:String(s).length*8};},
  stroke(path){if(path instanceof Path&&!path.svg&&Math.abs(transform[4])>100&&Math.abs(transform[5])>100)paint={t:transform.slice(),pw:canvas.width,ph:canvas.height};}
 },{get(o,k){return k in o?o[k]:empty;}});
 const canvas={id:'drive-canvas',clientWidth:563,clientHeight:463,width:563,height:463,
  classList:{toggle:empty},parentElement:{querySelector:()=>({hidden:true})},getContext:()=>context,setPointerCapture:empty,getBoundingClientRect:()=>({...rect})};
 const element=id=>{if(!els.has(id))els.set(id,{offsetWidth:100,offsetHeight:30,offsetTop:20,hidden:false,setAttribute:empty});return els.get(id);};
 Object.assign(globalThis,{document:{getElementById:element},Path2D:Path,devicePixelRatio:dpr,
   requestAnimationFrame(fn){frames.push(fn);return ++callbacks;},ResizeObserver:class{constructor(fn){observer=fn;}observe(){}},
   Image:class extends EventTarget{constructor(){super();this.naturalWidth=0;this.complete=false;imgs.push(this);}ready(){this.naturalWidth=1200;this.complete=true;this.dispatchEvent(new Event('load'));this.onload?.();}}});
 const city={zones:[['road','real-directed-segment','长沙路','tertiary',0,[[4815.1,4538.7],[4999.3,4543.4]]]],streets:()=>({extra:[]}),transport:{rail:[],rivers:[],decks:[]}};
 const map=factory(canvas,city,(rows,p)=>calls.push({keys:rows.map(r=>r.key),point:p}),network);
 const btn=name=>element('drive-'+name).onclick();
 const flush=()=>{let a=frames.splice(0);a.forEach(fn=>fn());};
 const event=(x,y,id=1)=>({pointerId:id,clientX:rect.left+x,clientY:rect.top+y});
 const down=(x,y,id=1)=>canvas.onpointerdown(event(x,y,id)),up=(x,y,id=1)=>canvas.onpointerup(event(x,y,id)),move=(x,y,id=1)=>canvas.onpointermove(event(x,y,id));
 const click=(x=tap[0],y=tap[1])=>{down(x,y);up(x,y);};
 const drag=(x,y,X,Y)=>{down(x,y);move(X,Y);up(X,Y);};
 const resize=(w,h,cw=w,ch=h)=>{if(w!=null){canvas.clientWidth=w;canvas.clientHeight=h;rect.width=cw;rect.height=ch;}observer();};
 const world=(x,y)=>[(x*paint.pw/rect.width-paint.t[4])/paint.t[0],(y*paint.ph/rect.height-paint.t[5])/paint.t[3]];
 const screen=(x,z)=>[(paint.t[0]*x+paint.t[4])*rect.width/paint.pw,(paint.t[3]*z+paint.t[5])*rect.height/paint.ph];
 const open=(p=origin)=>map.show(p);
 const start=()=>{open();map.select(null,null);btn('locate');for(let i=0;i<3;i++)btn('plus');};
 if(auto){start();btn('road');flush();}
 return {map,btn,flush,click,drag,down,up,move,resize,canvas,world,screen,open,start,rect,calls,imgs,
   pending:()=>frames.length,paint:()=>paint&&{...paint,t:paint.t.slice()},cancel:id=>canvas.onpointercancel({pointerId:id}),wheel:(x,y,delta)=>canvas.onwheel({...event(x,y),deltaY:delta,preventDefault:empty})};
}
const modes=['normal','same-size-observer-before','same-size-observer-after','real-resize-after','zoom-after','zoom-before','pan-after','pan-before'];
function sequence(h,mode){
 if(mode==='same-size-observer-before')h.resize();
 if(mode==='same-size-observer-after'){h.resize();h.flush();}
 if(mode==='real-resize-after'){h.resize(643,403);h.flush();}
 if(mode==='zoom-after'){h.btn('plus');h.flush();}
 if(mode==='zoom-before')h.btn('plus');
 if(mode==='pan-before'||mode==='pan-after'){h.drag(300,220,340,200);assert.equal(h.calls.length,0);if(mode==='pan-after')h.flush();}
}
for(const mode of modes)test('original '+mode+' clicks the visible raster, not pending map transform',()=>{
 const h=host();const paint=h.paint();
 sequence(h,mode);const expected=h.world(...tap);h.click();assert.equal(h.calls.length,1);
 near([h.calls[0].point.x,h.calls[0].point.z],expected);assert.deepEqual(h.calls[0].keys,[]);
 if(mode.startsWith('same-size-observer')){assert.equal(h.pending(),0);assert.deepEqual(h.paint(),paint);}
 if(mode==='real-resize-after')assert.equal(h.paint().t[0],paint.t[0]);
});
if(prior)test('actual original source yields the previously reported resize/zoom/pan misprojection, normal cases unchanged',()=>{
 const report={};
 for(const mode of modes){
  const h=host(prior);sequence(h,mode);const onDraw=h.world(...tap);h.click();const p=h.calls[0].point;
  report[mode]=Math.hypot(p.x-onDraw[0],p.z-onDraw[1]);
 }
 for(const mode of modes)assert.equal(report[mode]>.01,mode.endsWith('-before'));
 assert.ok(report['same-size-observer-before']>734&&report['same-size-observer-before']<735);
 console.log('Original source misprojection (game metres)',JSON.stringify(report));
});
test('true CSS resize before RAF, fractional DPR, and full redraw keep same visual anchor; resize is not a new fit',()=>{
 for(const dpr of [1,1.375,2.625]){
  const h=host(driveCanvas,{dpr,cssWidth:563.15625,cssHeight:462.796875}),old=h.paint(),world=h.world(...tap);
  const css=[tap[0]*641/563.15625,tap[1]*405/462.796875];
  h.resize(643,403,641,405);h.click(...css);near([h.calls[0].point.x,h.calls[0].point.z],world);
  assert.deepEqual(h.paint(),old);assert.equal(h.pending(),1);
  h.flush();assert.equal(h.paint().t[0],old.t[0]);const expected=h.world(...tap);h.click(...tap);
  near([h.calls[1].point.x,h.calls[1].point.z],expected);
 }
});
test('same-size DPR change redraws only the bitmap and never refits the manually positioned map',()=>{
 const h=host(),old=h.world(...tap),before=h.paint();
 globalThis.devicePixelRatio=2;h.resize();assert.equal(h.pending(),1);h.resize();assert.equal(h.pending(),1);
 h.click();near([h.calls[0].point.x,h.calls[0].point.z],old);
 h.flush();assert.equal(h.paint().t[0],2*before.t[0]);assert.equal(h.paint().pw,2*before.pw);
 near(h.world(...tap),old);h.click();near([h.calls[1].point.x,h.calls[1].point.z],old);
});
test('click begun on the displayed map keeps that frame even when zoom is painted before release; fit remains explicit',()=>{
 const h=host(),old=h.world(...tap),scale=h.paint().t[0];h.down(...tap);h.btn('plus');h.flush();h.up(...tap);
 near([h.calls[0].point.x,h.calls[0].point.z],old);assert.ok(h.paint().t[0]>scale);
 const now=h.world(...tap);h.btn('fit');h.click(...tap);near([h.calls[1].point.x,h.calls[1].point.z],now);
 h.flush();assert.ok(h.paint().t[0]<.12);
 // Explicit fit now remains automatic when the actual map layout changes.
 h.resize(643,403);h.flush();assert.equal(h.paint().t[0],Math.max(.053,Math.min(643/5100,403/4800)));
});
test('initial hidden/undrawn map, close/reopen or cancelled pointer never chooses an old view',()=>{
 const h=host(driveCanvas,{auto:false});h.open();h.click();assert.equal(h.calls.length,0);
 h.flush();const expect=h.world(...tap);h.click();near([h.calls[0].point.x,h.calls[0].point.z],expect);
 h.down(...tap);h.cancel(1);h.up(...tap);assert.equal(h.calls.length,1);
 h.map.close();h.click();assert.equal(h.calls.length,1);
 h.open({x:150,z:-70,mode:'foot'});h.click();assert.equal(h.calls.length,1);
 h.flush();const anew=h.world(...tap);h.click();near([h.calls[1].point.x,h.calls[1].point.z],anew);
});
test('real POI hit uses drawn label and overlapping entries, not replacement result rows from a pending query',()=>{
 const h=host(driveCanvas,{auto:false});h.start();
 const a={key:'old-a',text:'原门甲',kind:'school',coords:[origin.x-65,origin.z+59]};
 const b={key:'old-b',text:'原门乙',kind:'school',coords:[origin.x-64.2,origin.z+59.2]};
 h.map.pins([a,b],false,'');h.flush();
 const where=h.screen(...a.coords);
 h.map.pins([{...a,key:'new',text:'新筛选结果'}],false,'');assert.equal(h.pending(),1);
 h.click(...where);assert.deepEqual(h.calls[0].keys,['old-a','old-b']);
 h.flush();h.click(...where);assert.deepEqual(h.calls[1].keys,['new']);
 // An explicit road-mode click ignores still-painted landmark pins.
 h.btn('road');const w=h.world(...where);h.click(...where);assert.deepEqual(h.calls[2].keys,[]);
 near([h.calls[2].point.x,h.calls[2].point.z],w);h.flush();
});
test('old metro pin hit stays on its painted coordinates during pending zoom; mode changes cannot use previous-mode frame',()=>{
 const station={coords:[origin.x-800,origin.z+650],keys:['station-a'],name:'原站',title:'原站',lines:['1']};
 const item={station,key:'station-a',coords:station.coords,kind:'rail',text:'原站A'};
 const h=host(driveCanvas,{auto:false,network:{lines:new Map([['1',[station]]])}});h.start();
 h.flush();h.map.pins([item],true,'1');h.map.select(null,null);
 // A stale non-metro frame must not pick a metro entry.
 h.click();assert.equal(h.calls.length,0);
 h.flush();const pos=h.screen(...station.coords);h.btn('plus');h.click(...pos);assert.deepEqual(h.calls[0].keys,['station-a']);
 h.flush();h.click(...h.screen(...station.coords));assert.deepEqual(h.calls[1].keys,['station-a']);
 h.map.pins([],false,'');h.click();assert.equal(h.calls.length,2);h.flush();
 const p=h.world(...tap);h.click();near([h.calls[2].point.x,h.calls[2].point.z],p);
});
test('drag, pinch and wheel keep normal pan/zoom accumulation; no extra draw and no tap from gesture',()=>{
 const h=host(),before=h.paint().t[0];h.down(180,200,1);h.down(220,200,2);h.move(260,200,2);h.up(260,200,2);h.up(180,200,1);
 assert.equal(h.calls.length,0);assert.equal(h.pending(),1);h.flush();assert.ok(h.paint().t[0]>before);
 h.drag(220,220,248,230);assert.equal(h.calls.length,0);h.flush();
 h.wheel(...tap,-120);h.wheel(...tap,-120);assert.equal(h.pending(),1);h.flush();
 const w=h.world(...tap);h.click();near([h.calls[0].point.x,h.calls[0].point.z],w);
});
test('normal selected route fit and satellite paint retain original selectable positions',()=>{
 const h=host(),dest={key:'d',coords:[origin.x+1700,origin.z+500],text:'原路线终点',kind:'market'};
 h.map.select(dest,{points:[{x:origin.x,z:origin.z},{x:dest.coords[0],z:dest.coords[1]}],away:0});
 h.flush();assert.ok(h.paint().t[0]<.4);
 h.resize(643,403);h.flush();const old=h.paint();h.btn('layer');h.imgs[0].ready();
 h.flush();const expected=h.world(...tap);h.click();near([h.calls[0].point.x,h.calls[0].point.z],expected);
 // The satellite switch is only a layer; it does not change the map transform.
 near([h.paint().t[0],h.paint().t[4]],[old.t[0],old.t[4]]);
});
