'use strict';

// Test-only deterministic network fault injection. Both ends are loopback.
// Never import into BookStark at runtime or point at a real account/server.
const {createServer, request} = require('node:http');
const assert = require('node:assert/strict');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function faultProxy(upstream) {
 const target = new URL(upstream);
 assert.equal(target.protocol, 'http:');
 assert.equal(target.hostname, '127.0.0.1');
 assert(target.port);
 let mode = 'online', remaining = 0;
 const events = [];
 const paths = p => /^\/api\/offline\/v1\/(?:notes|tasks|bookmarks)\/(push|pull)(\?|$)/.test(p);
 const server = createServer(async (req, res) => {
   const path = req.url;
   if (!path?.startsWith('/') || path.startsWith('//')) { res.writeHead(400); res.end(); return; }
   const endpoint = new URL(path,target);
   if (endpoint.origin!==target.origin) { res.writeHead(400); res.end(); return; }
   const isSync = paths(path), push = req.method === 'POST' && /^\/api\/offline\/v1\/(?:notes|tasks|bookmarks)\/push$/.test(path);
   let imposed = isSync ? mode : 'online';
   if (mode === 'no-network') imposed = mode;
   if (mode === 'stall-navigation' && req.method==='GET' && path === '/notes') {
     events.push({action:mode,path,forwarded:false}); return; // connection accepted; headers never arrive
   }
   if (mode === 'captive-navigation' && req.method==='GET' && ['/notes','/bookmarks'].includes(endpoint.pathname)) {
     res.writeHead(200, {'Content-Type':'text/html','Cache-Control':'no-store'});
     res.end('<html><h1>Synthetic Wi-Fi sign-in page</h1></html>');
     events.push({action:mode,path,forwarded:false,status:200});return;
   }
   if (mode === 'stall-legacy-read' && req.method==='GET' && endpoint.pathname === '/api/blogs') {
     events.push({action:mode,path,forwarded:false});return;
   }
   if (imposed === 'no-network' || imposed === 'drop-request') {
     events.push({action:imposed,path,forwarded:false}); req.socket.destroy();return;
   }
   if (imposed === 'captive') {
     res.writeHead(200, {'Content-Type':'text/html','Cache-Control':'no-store'});res.end('<html>Offline test login portal</html>');
     events.push({action:imposed,path,forwarded:false});return;
   }
   if (['busy','gateway'].includes(imposed) && remaining > 0) {
     --remaining;const status=imposed==='busy'?429:503;
     res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store','Retry-After':'1'});
     res.end(JSON.stringify({code:status}));
     events.push({action:imposed,path,forwarded:false,status});return;
   }
   if (imposed === 'slow' || imposed === 'jitter') await sleep(imposed === 'slow'?1100: [25,260,730,125][events.length%4]);
   if (res.destroyed) return;
   const proxy = request(endpoint, {method:req.method,headers:{...req.headers,host:target.host}}, async (up) => {
     const status = up.statusCode;
     if (['drop-ack','half-ack'].includes(imposed) && push && remaining > 0 && status === 200) {
       --remaining;
       const chunks=[];
       for await (const c of up) chunks.push(c);
       // The real application already committed and returned an acknowledgement.
       const whole=Buffer.concat(chunks);
       events.push({action:imposed,path,forwarded:true,status,ack:JSON.parse(whole.toString()).data});
       if (imposed==='half-ack') {
         res.writeHead(200,{'Content-Type':'application/json','Content-Length':whole.length});
         res.write(whole.subarray(0,Math.ceil(whole.length/2)));
         await sleep(50);
       }
       res.socket?.destroy();return;
     }
     events.push({action:imposed,path,forwarded:true,status});
     if(res.destroyed){up.resume();return}
     res.writeHead(status,up.headers);
     if(imposed==='slow'||imposed==='jitter') {
       for await(const c of up) { if(res.destroyed) return;res.write(c); await sleep(imposed==='slow'?180:35); }
       res.end(); return;
     }
     up.pipe(res);
   });
   proxy.on('error', e=>{ if(!res.destroyed&&!res.headersSent){res.writeHead(502);res.end();}else res.destroy(e);});
   req.on('aborted',()=>proxy.destroy());
   req.pipe(proxy);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject); server.listen(0,'127.0.0.1',resolve);});
 return {origin:'http://127.0.0.1:'+server.address().port,events,
   set(next, count=1) { assert(['online','no-network','drop-request','drop-ack','half-ack','stall-navigation','captive-navigation','stall-legacy-read','slow','jitter','busy','gateway','captive'].includes(next));mode=next;remaining=count; },
   close() {server.closeAllConnections();return new Promise(resolve=>server.close(resolve));}
 };
}
module.exports={faultProxy};
