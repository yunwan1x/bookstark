// Exercise the real browser canvas/bitmap and fetch/abort paths in isolation.
// Only the last test contacts the museum. All other responses are fixtures.
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 const site='https://home.test/';
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route(site+'**',r=>{
  const path=r.request().url().slice(site.length);
  if(!path)return r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
  if(!['landmarks/venues/museum-art.js','landmarks/venues/museum-catalog.js','core/city-kit.js','world/district-mods.js','world/community-sites.js','buildings/precinct-kits.js'].includes(path))return r.fulfill({status:404});
  return r.fulfill({contentType:'text/javascript',body:readFileSync('src/'+path)});
 });
 let mode,requests=0;
 await page.route('https://cloud.vs2010wy.top/dav-public/admin/games/mingzhu-walk/paintings/**',async r=>{
  requests++;
  const headers={'access-control-allow-origin':'*'};
  switch(mode){
   case 'error':return r.fulfill({status:503,headers});
   case 'html':return r.fulfill({contentType:'text/html',headers,body:'<b>login</b>'});
   case 'corrupt':return r.fulfill({contentType:'image/jpeg',headers,body:'corrupt'});
   case 'cors':return r.fulfill({contentType:'image/jpeg',body:'no access'});
   case 'timeout':case 'exit':return;
   case 'live':return r.continue();
   default:return r.abort();
  }
 });
 await page.goto(site);
 await page.evaluate(async()=>{
  const {roomGallery}=await import('/landmarks/venues/museum-art.js');
  const sleep=n=>new Promise(resolve=>setTimeout(resolve,n));
  const nativeFetch=window.fetch;
  window.exercise=async mode=>{
   let n=0,stopped=false,finished=false;
   window.fetch=async (url,init)=>{
    init.signal.addEventListener('abort',()=>{stopped=true;});
    try{return await nativeFetch(url,init);}finally{finished=true;}
   };
   if(mode==='offline')Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
   const original=document.createElement('canvas');
   original.width=640;original.height=401;
   const g=original.getContext('2d');
   g.fillStyle='#328';g.fillRect(0,0,640,401);
   const before=original.toDataURL();
   const room=roomGallery('home/3/105');
   room.register('sofa',false,paint=>{n++;paint(g,640,401);});
   if(mode==='unseen')room.dispose();
   for(let i=0;i<30;i++)room.show();
   if(mode==='exit'){await sleep(100);room.dispose();}
   if(mode!=='unseen'&&mode!=='offline'){
    for(let j=0;j<320&&!(mode==='live'?n:finished);j++)await sleep(20);
   }
   await sleep(140);
   const value={n,stopped,finished,unchanged:before===original.toDataURL()};
   room.dispose();delete navigator.onLine;
   return value;
  };
 });
 for(mode of ['unseen','offline','html','error','corrupt','cors','exit','timeout','live']){
  requests=0;
  const result=await page.evaluate(mode=>window.exercise(mode),mode);
  console.log(mode,{requests,...result});
  const skip=['unseen','offline'].includes(mode);
  assert.equal(requests,skip?0:1);assert.equal(result.finished,!skip);
  assert.equal(result.stopped,['exit','timeout'].includes(mode));
  assert.equal(result.n,mode==='live'?1:0);
  assert.equal(result.unchanged,mode!=='live');
 }
 assert.deepEqual(errors,[]);
 console.log('Gallery fallback and live replacement OK');
}finally{await browser.close();}
