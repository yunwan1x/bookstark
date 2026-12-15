'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {faultProxy}=require('./pwa_network_fault_proxy.cjs');

test('deterministic fault injection preserves real upstream ack distinction', async()=>{
 let writes=0;
 const backend=createServer((req,res)=>{
   if(req.method==='POST') writes++;
   req.resume();req.on('end',()=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({code:0,data:{applied:writes}}));});
 });
 await new Promise(r=>backend.listen(0,'127.0.0.1',r));
 const p=await faultProxy('http://127.0.0.1:'+backend.address().port);
 const push=()=>fetch(p.origin+'/api/offline/v1/notes/push',{method:'POST',body:'{}'});
 try {
   p.set('drop-request'); await assert.rejects(push); assert.equal(writes,0);
   p.set('drop-ack'); await assert.rejects(push); assert.equal(writes,1);
   assert.deepEqual(p.events.at(-1).ack,{applied:1});
   p.set('half-ack');const partial=await push();
   assert.equal(partial.status,200);await assert.rejects(()=>partial.json());assert.equal(writes,2);
   p.set('busy',2);for(let i=0;i<2;i++)assert.equal((await push()).status,429);
   assert.equal((await push()).status,200);assert.equal(writes,3);
   p.set('gateway');assert.equal((await push()).status,503);assert.equal(writes,3);
   p.set('captive');assert.match(await (await push()).text(),/login portal/);assert.equal(writes,3);
   for(const kind of ['slow','jitter']){p.set(kind);assert.equal((await push()).status,200);}
   assert.equal(writes,5);
 } finally {await p.close(); await new Promise(resolve=>backend.close(resolve));}
});
