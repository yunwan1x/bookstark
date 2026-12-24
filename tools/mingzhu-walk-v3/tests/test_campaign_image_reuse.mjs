// Exercise the actual advertising and civic atlas painters, on source or on the
// same modules extracted from a standard ZIP (MZ_CAMPAIGN_MODULES). Only Image
// delivery and Canvas2D operations are controlled, not the Three materials.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import test from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const cases=['ad-first','civic-first','late-ad','late-civic','failed-retry','multiple-owners','isolated-sources'];
const scenario=process.argv[2];
if(!scenario){
 for(const c of cases)test('campaign sheet: '+c,()=>{
  assert.match(execFileSync(process.execPath,[fileURLToPath(import.meta.url),c],{encoding:'utf8'}),/verified campaign hosts/);
 });
}else{
 const moduleUrl=rel=>process.env.MZ_CAMPAIGN_MODULES?
  pathToFileURL(resolve(process.env.MZ_CAMPAIGN_MODULES,rel.split('/').at(-1))):
  new URL('../src/'+rel,import.meta.url);
 const {createAdArt,campaigns,adUV}=await import(moduleUrl('rendering/ad-art.js'));
 const {civicArt}=await import(moduleUrl('landmarks/civic-art.js'));
 const loader=await import(moduleUrl('rendering/texture-image.js'));
 const requests=[],byCanvas=new WeakMap(),hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
 class FakeImage extends EventTarget{
  constructor(){super();this.complete=false;this.width=this.height=this.naturalWidth=this.naturalHeight=0;this.listeners=new Map();}
  set src(url){assert.equal(this.crossOrigin,'anonymous');this.url=url;requests.push(this);}
  get src(){return this.url;}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);super.addEventListener(type,fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);super.removeEventListener(type,fn);}
  listenerCount(){return [...this.listeners.values()].reduce((n,s)=>n+s.size,0);}
  settle(ok){assert.equal(this.complete,false);this.complete=true;this.width=this.height=this.naturalWidth=this.naturalHeight=ok?832:0;
   const event=new Event(ok?'load':'error');this.dispatchEvent(event);this['on'+event.type]?.(event);}
 }
 globalThis.Image=FakeImage;
 globalThis.document={createElement(tag){
  assert.equal(tag,'canvas');const ops=[];
  const gradient=(...params)=>(ops.push(['gradient',...params]),{addColorStop:(...args)=>ops.push(['colorStop',...args])});
  const ctx=new Proxy({createLinearGradient:gradient,drawImage:(img,...a)=>{assert(img instanceof FakeImage&&img.complete&&img.naturalWidth===832);
   ops.push(['drawImage',...a]);}},{get:(o,k)=>o[k]??((...a)=>ops.push([k,...a])),set:(o,k,v)=>(ops.push([k,typeof v==='object'?'gradient':v]),o[k]=v,true)});
  const canvas={getContext:(kind)=>{assert.equal(kind,'2d');return ctx;}};byCanvas.set(canvas,ops);return canvas;
 }};
 const make=k=>{const a=k==='ad'?createAdArt(T):civicArt(T),texture=a.material.map,ops=byCanvas.get(texture.image);
  assert.equal(texture.colorSpace,T.SRGBColorSpace);assert.equal(texture.anisotropy,4);
  if(k==='ad'){assert.equal(a.texture,texture);assert.equal(a.material.isMeshBasicMaterial,true);assert.equal(a.material.toneMapped,false);
   assert.equal(a.material.customProgramCacheKey(),'city-advertising-v1');assert.equal(campaigns.length,80);}
  else{assert.equal(a.material.isMeshStandardMaterial,true);assert.equal(a.material.roughness,.71);assert.equal(a.glass.depthWrite,false);}
  return {a,texture,ops,k};};
 // Per-atlas ordered complete drawing transcripts from the accepted 10c02e9
 // standard ZIP. These are paint commands, not a browser pixel or FPS claim.
 const golden={
  ad:['f0b80389de3805c7c7098eba626683525effe6fad86e239207ca0901bd9323da','2e7cbe65059594696cadf3715d0ff97ca182a1826cca8be7b5d3bb7ce24779a2'],
  civic:['605575c89edb34b4fdbf47f09e6fa340d6829ca66dfe1f2a75bfb1309380f7b9','390da0e276331384bb706ed89ebbcac26ab410c998dde5e09730547954dc5ddb']
 };
 const check=(h,loaded)=>{
  const {a,ops,k,texture}=h,dimensions=k==='ad'?[3072,1760]:[1440,1120];
  assert.deepEqual([texture.image.width,texture.image.height],dimensions);
  assert.equal(hash(ops),golden[k][+loaded]);assert.equal(texture.version,loaded?3:2);
  const crops=ops.filter(r=>r[0]==='drawImage');assert.equal(crops.length,loaded?(k==='ad'?96:3):0);
  if(k==='civic'&&loaded){assert.deepEqual(crops.map(r=>r.slice(1)),[[624,208,208,208,12,74,98,65],[416,208,208,208,12,74,98,65],[208,624,208,208,12,74,98,65]]);
   assert.equal(Object.keys(a.uv).length,39);}
  if(k==='ad'){assert.equal(a.sheet.complete&&a.sheet.naturalWidth>0,loaded);assert.equal(adUV(0).length,4);}
 };
 const verifyDifferent=(a,b)=>{assert.notEqual(a.texture,b.texture);assert.notEqual(a.texture.image,b.texture.image);assert.notEqual(a.a.material,b.a.material);};
 const campaignRequests=()=>requests.filter(i=>i.src.endsWith('/assets/street-campaigns.webp'));
 if(scenario==='isolated-sources'){
  const campaign=make('ad'),sat=loader.satelliteImage(),other=loader.textureImage(),fresh=loader.textureImage();
  assert.notEqual(campaign.a.sheet,sat);assert.notEqual(fresh,other);assert.equal(requests.length,2);
  assert(sat.src.endsWith('/assets/hefei-sentinel.webp'));sat.settle(false);
  assert.equal(loader.campaignImage(),campaign.a.sheet);const retry=loader.satelliteImage();assert.notEqual(retry,sat);
  campaign.a.sheet.settle(true);check(campaign,true);assert.equal(campaignRequests().length,1);
 }else if(scenario==='failed-retry'){
  const a=make('ad'),c=make('civic'),bad=a.a.sheet;assert.equal(campaignRequests().length,1);
  bad.settle(false);check(a,false);check(c,false);assert.equal(bad.listenerCount(),0);
  const retry=make('civic'),a2=make('ad'),good=a2.a.sheet;assert.notEqual(good,bad);assert.equal(good.src,bad.src);
  good.settle(true);check(retry,true);check(a2,true);check(a,false);check(c,false);
  assert.equal(campaignRequests().length,2);assert.equal(good.listenerCount(),0);
 }else if(scenario==='multiple-owners'){
  const aa=Array.from({length:3},()=>make('ad')),cc=Array.from({length:3},()=>make('civic'));
  verifyDifferent(aa[0],aa[1]);verifyDifferent(cc[0],cc[1]);verifyDifferent(aa[0],cc[0]);
  assert.equal(requests.length,1);assert(aa.every(h=>h.a.sheet===requests[0]));
  requests[0].settle(true);for(const h of [...aa,...cc])check(h,true);assert.equal(requests[0].listenerCount(),0);
 }else{
  const first=(scenario==='ad-first'||scenario==='late-civic')?'ad':'civic',other=first==='ad'?'civic':'ad';
  const a=make(first);check(a,false);const image=requests[0];assert.equal(campaignRequests().length,1);
  if(scenario.startsWith('late-')){image.settle(true);check(a,true);}
  const b=make(other);verifyDifferent(a,b);if(!image.complete){check(b,false);image.settle(true);}
  check(a,true);check(b,true);assert.equal(requests.length,1);assert.equal(image.listenerCount(),0);
 }
 console.log('verified campaign hosts',scenario);
}
