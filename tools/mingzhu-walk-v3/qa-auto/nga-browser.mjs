// Verify the actual WebDAV edition as an opaque game frame. Cross-check
// every byte against the local masters without sending a cookie or referer.
import {chromium} from 'playwright';
import {catalog,imageURL} from '../src/landmarks/venues/museum-art.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const expected=new Map(JSON.parse(readFileSync('../mingzhu-interiors-31360/collection.json')).map(item=>[item.id,item]));
assert.equal(expected.size,catalog.length);
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 await page.route('https://home.test/',r=>r.fulfill({body:'<body></body>',headers:{'Content-Security-Policy':"sandbox allow-scripts; connect-src https://cloud.vs2010wy.top"},contentType:'text/html'}));
 await page.goto('https://home.test/');
 const failures=[];
 let bytes=0,fetches=0;
 async function check(work){
  const r=await page.evaluate(async url=>{
   try{
    const res=await fetch(url,{signal:AbortSignal.timeout(5500),mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
    if(!res.ok)return {status:res.status};
    const data=await res.blob(),b=await createImageBitmap(data);
    const ctx=document.createElement('canvas').getContext('2d');
    ctx.drawImage(b,0,0,128,128);
    const sample=ctx.getImageData(0,0,64,64);
    const sum=await crypto.subtle.digest('SHA-256',await data.arrayBuffer());
    const sha256=Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
    const out={width:b.width,height:b.height,size:data.size,type:data.type,rgba:sample.data[3],sha256};b.close();return out;
   }catch(e){return {error:e.message};}
  },imageURL(work));
  const e=expected.get(work.id);
  if(!(r.rgba===255&&r.width===e.width&&r.height===e.height&&r.size===e.bytes&&r.type==='image/jpeg'&&r.sha256===e.sha256)){
   failures.push(work.id);console.log('failed',work.id,r);
  }else bytes+=r.size;
  if(++fetches%50===0)console.log('verified',fetches,bytes);
 }
 for(let i=0;i<catalog.length;i+=5){
  await Promise.all(catalog.slice(i,i+5).map(check));
  assert.ok(failures.length<8,'Cannot verify WebDAV from a sandboxed frame');
  await page.waitForTimeout(100);
 }
 console.log({tested:catalog.length,bytes,failures});assert.deepEqual(failures,[]);
}finally{await browser.close();}
