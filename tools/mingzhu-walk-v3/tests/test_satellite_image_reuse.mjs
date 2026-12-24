// Real production hosts; only browser image delivery and Canvas2D are controlled.
// An independent process per ordering avoids adding a cache reset to game code.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {satelliteImage,textureImage} from '../src/rendering/texture-image.js';
import {prepareAerial,outerFootprints,flightCity} from '../src/world/flight-city.js';
import {regionalSystem} from '../src/transit/regional-system.js';
import {driveCanvas} from '../src/ui/drive-map-canvas.js';

const scenarios=['FRM','FMR','RFM','RMF','MFR','MRF','hot-F','hot-R','hot-M','fail-retry','cancel-reopen','closed-fail'];
const run=process.argv[2];
if(!run){for(const scenario of scenarios)test('same satellite source: '+scenario,()=>{
 const receipt=execFileSync(process.execPath,[fileURLToPath(import.meta.url),scenario],{encoding:'utf8'});
 assert.match(receipt,/verified satellite hosts/);
});}else{
 const nop=()=>{},images=[],requests=[];
 class ImageFixture extends EventTarget{
  constructor(){super();this.complete=false;this.width=this.height=this.naturalWidth=this.naturalHeight=0;this.listeners=new Map();images.push(this);}
  set src(v){assert.equal(this.crossOrigin,'anonymous');this.url=v;requests.push(v);}
  get src(){return this.url;}
  addEventListener(type,fn,...args){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);super.addEventListener(type,fn,...args);}
  removeEventListener(type,fn,...args){this.listeners.get(type)?.delete(fn);super.removeEventListener(type,fn,...args);}
  count(){return [...this.listeners.values()].reduce((n,s)=>n+s.size,0);}
  finish(ok){assert(!this.complete);this.complete=true;this.width=this.height=this.naturalWidth=this.naturalHeight=ok?3000:0;this.dispatchEvent(new Event(ok?'load':'error'));}
 }
 const frames=[],elements=new Map(),sourceLabel={hidden:true},mapDraw=[],flightDraw=[];
 const context=log=>new Proxy({createLinearGradient:()=>({addColorStop:nop}),measureText:s=>({width:String(s).length*7}),drawImage:(...a)=>log.push(a)},{get:(o,k)=>k in o?o[k]:nop});
 const element=id=>{if(!elements.has(id))elements.set(id,{hidden:false,offsetWidth:100,offsetHeight:24,offsetTop:10,setAttribute(k,v){this[k]=v;},click(){this.onclick();}});return elements.get(id);};
 const canvas={clientWidth:420,clientHeight:264,width:420,height:264,classList:{toggle:nop},parentElement:{querySelector:()=>sourceLabel},getContext:()=>context(mapDraw),setPointerCapture:nop,getBoundingClientRect:()=>({left:0,top:0,width:420,height:264})};
 globalThis.document={createElement:n=>{assert.equal(n,'canvas');return {getContext:()=>context(flightDraw)};},getElementById:element};
 Object.assign(globalThis,{Image:ImageFixture,Path2D:class{moveTo(){}lineTo(){}},devicePixelRatio:1,requestAnimationFrame(fn){frames.push(fn);return frames.length;},ResizeObserver:class{observe(){}}});
 globalThis.fetch=async url=>{assert.match(String(url),/hefei-air[.]bin$/);const b=new Uint8Array(12);b.set([77,90,48,51]);return new Response(b);};
 let cover=0;const transport={rivers:[],rail:[],decks:[],access:{}},ground=()=>0;
 const city={zones:[],transport,ground,cover:{update:nop,ready:Promise.resolve(),paint:()=>cover++,paintMap:nop},transit:{update:nop},streets:()=>({world:new T.Group(),details:new Map(),batches:[],trees:{update:nop},extra:[],pending:[],solids:[],heights:new Map()})};
 const tick=async()=>{await Promise.resolve();await Promise.resolve();frames.splice(0).forEach(fn=>fn());};
 const flights=[],regions=[];let map;
 async function launchF(){
  await outerFootprints();const scene=new T.Scene(),v={T,scene,key:{position:{x:1,y:4,z:3}},texture:i=>new T.Texture(i),material:p=>new T.MeshStandardMaterial(p),releaseGeometry:g=>g.dispose(),geometry:(pos,idx,uv)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);return g;},mesh:(parent,g,m,n)=>{const o=new T.Mesh(g,m);o.name=n;parent.add(o);return o;}};
  const stage=flightCity(v,{city,lawn:[],trails:{},runway:[]},{locate:()=>[0,2000],length:3500});flights.push(stage);return stage;
 }
 function launchR(){const world=new T.Group(),s=regionalSystem({T},world,ground,{stations:[],water:[],piers:[],islands:[],docks:[],parks:[]},transport,()=>false);
  s.update(6800,7100,0,false);const mesh=world.getObjectByName('外围站区 · 地表').children[0];regions.push(mesh);return mesh;}
 function openMap(){map.show({x:100,z:200,mode:'own'});}
 function toggleMap(){element('drive-layer').click();}
 function launchM(){map=driveCanvas(canvas,city,nop,{lines:new Map()});openMap();toggleMap();return map;}
 const mount=async k=>{if(k==='F')return launchF();if(k==='R')return launchR();if(k==='M')return launchM();throw Error(k);};
 const verify=async image=>{await tick();assert(flightDraw.some(row=>row[0]===image&&row.slice(-2).every(v=>v===3072)));assert(mapDraw.some(row=>row[0]===image));assert(regions.at(-1).material.map.image===image);assert.equal(regions.at(-1).material.map.colorSpace,T.SRGBColorSpace);assert.equal(regions.at(-1).material.color.getHex(),0xbfbfbf);assert.equal(image.count(),0);assert.equal(element('drive-layer')['aria-pressed'],'true');};
 if(/^[FRM]{3}$/.test(run)||run.startsWith('hot-')){
  const order=run.startsWith('hot-')?run.slice(-1)+[...'FRM'].filter(k=>k!==run.slice(-1)).join(''):run;
  for(const [i,k] of [...order].entries()){await mount(k);if(i===0&&run.startsWith('hot-')){images[0].finish(true);await tick();}}
  assert.equal(images.length,1);assert.equal(requests.length,1);assert.equal(prepareAerial(),images[0]);assert.equal(satelliteImage(),images[0]);
  if(!images[0].complete)images[0].finish(true);await verify(images[0]);
 }else if(run==='fail-retry'){
  await launchF();launchR();launchM();const bad=images[0];assert.equal(requests.length,1);
  bad.finish(false);await tick();assert.equal(bad.count(),0);assert.equal(element('drive-layer')['aria-pressed'],'false');assert.equal(sourceLabel.hidden,true);assert.equal(regions[0].material.map,null);assert.equal(regions[0].material.color.getHex(),0x859472);assert(cover>0);assert.equal(flightDraw.length,0);assert.equal(mapDraw.length,0);
  flights[0].dispose();toggleMap();await launchF();launchR();const good=images[1];assert.equal(requests.length,2);assert.equal(requests[0],requests[1]);good.finish(true);await verify(good);assert.equal(regions[0].material.map,null);
 }else if(run==='closed-fail'){
  await launchF();launchR();launchM();const bad=images[0],watchers=bad.count();map.close();assert.equal(bad.count(),watchers-2);bad.finish(false);await tick();assert.equal(bad.count(),0);openMap();await tick();assert.equal(element('drive-layer')['aria-pressed'],'false');assert.equal(requests.length,1);assert.equal(mapDraw.length,0);
  flights[0].dispose();toggleMap();await launchF();launchR();assert.equal(requests.length,2);images[1].finish(true);await verify(images[1]);
 }else{
  await launchF();launchR();launchM();const image=images[0],watchers=image.count();
  for(let i=0;i<8;i++){toggleMap();assert.equal(image.count(),watchers-2);toggleMap();assert.equal(image.count(),watchers);}
  map.close();assert.equal(image.count(),watchers-2);openMap();assert.equal(image.count(),watchers);
  map.close();flights[0].dispose();assert.equal(image.count(),watchers-4);
  image.finish(true);await tick();assert.equal(image.count(),0);assert.equal(mapDraw.length,0);assert.equal(flightDraw.length,0);
  openMap();await launchF();await verify(image);assert.equal(requests.length,1);
 }
 for(const f of flights)f.dispose();map.close();
 assert.equal(images.at(-1).count(),0);assert(requests.every(s=>s.endsWith('/assets/hefei-sentinel.webp')));
 // General image factory stays independent (e.g. dynamic/failed original photos).
 assert.notEqual(textureImage(),textureImage());
 console.log('verified satellite hosts',run,requests.length);
}
