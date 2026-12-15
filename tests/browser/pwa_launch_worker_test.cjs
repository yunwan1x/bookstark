'use strict';
// Production worker code in a deterministic VM. No authenticated documents are available.
// Browser companion exercises actual timeouts, session handling and controls.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const path=require('node:path');
const dir=process.env.BOOKSTARK_TEST_ROOT||path.resolve(__dirname,'../..');
const source=readFileSync(path.join(dir,'static/sw.js'),'utf8');
const manifest=JSON.parse(readFileSync(path.join(dir,'static/manifest.json'),'utf8'));
test('launcher keeps its identity and advertises normal pages, not alternate workspace',()=>{
  assert.deepEqual([manifest.id,manifest.start_url,manifest.scope,manifest.display],['/','/','/','standalone']);
  assert.deepEqual(manifest.shortcuts.map(s=>s.url),['/search','/books','/notes','/bookmarks']);
});
async function launch(location,mode) {
  const origin='http://127.0.0.1:8080',handlers={},shells={'/':'home','/home':'home','/notes':'notes','/bookmarks':'bookmarks'};
  const cache={match:async key=>{
    if(typeof key!=='string'||!key.startsWith('/pwa/shell/'))return;
    const name=key.split('/').at(-1);
    return new Response(name+' shell',{headers:{'Content-Type':'text/html','Cache-Control':'public, max-age=0, must-revalidate','X-BookStark-Shell':name+'-v1'}});
  }};
  let result;
  const env={URL,Response,AbortController,location:{origin},self:{addEventListener:(type,fn)=>{handlers[type]=fn;}},
    caches:{open:async()=>cache},setTimeout:(fn,ms)=>setTimeout(fn,ms/100),clearTimeout,
    fetch:async req=>{
      if(typeof req!=='object')throw Error('static network unavailable');
      if(mode==='offline')throw Error('offline');
      if(mode==='stall')await new Promise(resolve=>setTimeout(resolve,26));
      const marker=mode==='guest'?'public-feed-v1':mode==='portal'?'':shells[location]+'-v1';
      return new Response(mode,{status:mode==='401'?401:200,headers:{'X-BookStark-View':marker,'Content-Type':'text/html','Cache-Control':'private, no-store'}});
    }};
  runInNewContext(source+'\nmatchCachedHTML=async()=>undefined; matchStaticAssetOffline=async()=>new Response("legacy workspace"); matchOfflinePage=async()=>new Response("offline notice"); dropVariant=async()=>{};',env);
  handlers.fetch({request:{mode:'navigate',method:'GET',url:origin+location,headers:new Headers()},
    respondWith(r){result=r;},waitUntil(p){p.catch(()=>{});}});
  return (await result).text();
}
for(const [route,screen] of Object.entries({'/':'home','/home':'home','/notes':'notes','/bookmarks':'bookmarks'})){
  for(const fault of ['offline','stall'])test(route+' '+fault+' → native '+screen+' shell, no private cache',async()=>{
    assert.equal(await launch(route,fault),screen+' shell');
  });
}
for(const mode of ['authenticated','guest','401','portal'])test('root '+mode+' classification',async()=>{
  assert.equal(await launch('/',mode),mode==='portal'?'home shell':mode);
});
