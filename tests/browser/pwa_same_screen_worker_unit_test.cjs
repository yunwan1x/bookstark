'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const source = readFileSync(require.resolve('../../static/sw.js'),'utf8');
const html = `<script src="/static/js/notes.js?v=abc"></script>
<script src='/static/js/local-first.js?v=xyz'></script>
<link href="/static/css/components.css?v=222" rel="stylesheet">
<link rel=preload href="/static/webfonts/fa-solid-900.woff2">
<link href="https://outside.invalid/static/js/avoid.js">
<script src="/static/js/../../profile"></script>
<img src="/static/usermedia/hidden.png">
<a href="/static/js/not-a-dependency.js">ignored</a>`;
function fixture({invalidShell, slowAsset = false, navigationResponse}={}) {
  const origin = 'https://bookstark.test';
  const calls = [], items = new Map(), registrations = {};
  const shellPath = '/pwa/shell/notes';
  const cache = {put:async (k, v) => items.set(k, v), match:async k => items.get(k)?.clone()};
  const vm = { URL, Response, AbortController, setTimeout, clearTimeout, location:{origin},
    self:{addEventListener:(type,fn) => {registrations[type]=fn;}},
    caches:{open:async () => cache},
    fetch:async (path, options) => {
      calls.push([path, options]);
      if (typeof path === 'object') {
        if (!navigationResponse) throw Error('network unreachable');
        return navigationResponse(path);
      }
      if (path === shellPath) {
        return new Response(html, {headers:{'Content-Type':'text/html; charset=utf-8',
          'Cache-Control':'public, max-age=0, must-revalidate','X-BookStark-Shell':'notes-v1',...invalidShell}});
      }
      const type = path.includes('.css') ? 'text/css' : path.includes('.woff2') ? 'font/woff2' : 'application/javascript';
      return new Response('synthetic asset',{status:slowAsset && type === 'text/css' ? 503 : 200,headers:{'Content-Type':type}});
    }
  };
  const api = runInNewContext(source + '\nmatchCachedHTML=async()=>undefined; matchOfflinePage=async()=>new Response("generic fallback"); dropVariant=async()=>{}; ({shell:SAME_SCREEN_SHELLS["/notes"],cacheSameScreenShell,matchSameScreenShell})',vm);
  return {origin,calls,items,cache,api,registrations,shellPath};
}
test('only anonymous empty shell and strict assets warmed; deduplicated readiness requires entire shell',async () => {
  const f = fixture();
  await Promise.all([f.api.cacheSameScreenShell(f.cache,f.api.shell), f.api.cacheSameScreenShell(f.cache,f.api.shell)]);
  assert.deepEqual(f.calls.map(([url]) => url).sort(), ['/pwa/shell/notes','/static/css/components.css?v=222','/static/js/local-first.js?v=xyz','/static/js/notes.js?v=abc','/static/webfonts/fa-solid-900.woff2'].sort());
  for (const [, opts] of f.calls) {
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'error');
  }
  assert.equal(await (await f.api.matchSameScreenShell(f.api.shell)).text(),html);
  assert(!f.items.has('/notes') && !f.items.has('/home'));
});

for (const bad of [{'Cache-Control':'public, no-store'},{'Cache-Control':'private'}, {'Vary':'Origin, Cookie'}, {'Vary':'Authorization'}, {'X-BookStark-Shell':'no'}, {'Content-Type':'text/plain'}]) {
  test('rejects non-anonymous or invalid shell '+JSON.stringify(bad), async () => {
    const f = fixture({invalidShell:bad});
    await assert.rejects(f.api.cacheSameScreenShell(f.cache,f.api.shell));
    assert.equal(f.items.size,0);
    assert.equal(await f.api.matchSameScreenShell(f.api.shell),undefined);
  });
}
test('partial asset readiness never makes broken layout available', async () => {
  const f = fixture({slowAsset:true});
  await assert.rejects(f.api.cacheSameScreenShell(f.cache,f.api.shell));
  assert(!f.items.has(f.shellPath));
});

function navigate(f,path){
  let result;
  f.registrations.fetch({
    request:{method:'GET', mode:'navigate', headers:new Headers(),url:f.origin+path},
    respondWith(response){result=response;}, waitUntil(p){p.catch(()=>{});}
  });
  return result;
}
test('cold request for existing route keeps semantic query; public route is not replaced',async () => {
  const f = fixture();
  await f.api.cacheSameScreenShell(f.cache,f.api.shell);
  assert.equal(await (await navigate(f, '/notes?tab=tasks')).text(),html);
  assert.equal(f.calls.at(-1)[0].url,f.origin+'/notes?tab=tasks');
  assert.equal(await (await navigate(f, '/notes/public')).text(),'generic fallback');
});
for (const [status, mark, expected] of [
  [200,undefined,html], [200,'notes-v1','origin response'],
  [401,undefined,'origin response'], [403,undefined,'origin response'],
  [408,undefined,html], [429,undefined,html], [503,undefined,html],
]) {
  test(`notes navigation ${status} marker=${mark}`,async () => {
    const f = fixture({navigationResponse:() => new Response('origin response',{
      status, headers:{'Content-Type':'text/html','Cache-Control':'private, no-store',...(mark?{'X-BookStark-View':mark}:{})}
    })});
    await f.api.cacheSameScreenShell(f.cache,f.api.shell);
    assert.equal(await (await navigate(f, '/notes?tab=tasks')).text(),expected);
    assert(!f.items.has('/notes?tab=tasks'),'never cache the actual rendered response');
  });
}

test('installed root and home never use old workspace or legacy dynamic pages when offline',async()=>{
  const f=fixture();
  const home=()=>new Response('empty layout',{headers:{'Content-Type':'text/html','X-BookStark-Shell':'home-v1','Cache-Control':'public,max-age=0,must-revalidate'}});
  f.items.set('/static/workspace.html',new Response('legacy'));
  f.items.set('/shares',new Response('public'));
  f.items.set('/home',new Response('previous'));
  for(const path of ['/','/home']) {
    assert.equal(await (await navigate(f,path)).text(),'generic fallback');
    f.items.set('/pwa/shell/home',home());
    assert.equal(await (await navigate(f,path)).text(),'empty layout');
    f.items.delete('/pwa/shell/home');
  }
});
for (const [route,status,mark,expected] of [
  ['/',200,'public-feed-v1','origin'],['/',200,'home-v1','origin'],
  ['/',200,undefined,'home'],['/home',200,'home-v1','origin'],
  ['/home',200,undefined,'home'],['/home',401,undefined,'origin'],
  ['/home',403,undefined,'origin'],['/',503,undefined,'home'],
]) {
  test('home navigation '+route+' '+status+' '+mark,async()=>{
    const f=fixture({navigationResponse:()=>new Response('origin',{status,headers:{
      'Cache-Control':'private, no-store','Content-Type':'text/html',...(mark?{'X-BookStark-View':mark}:{})
    }})});
    f.items.set('/pwa/shell/home',new Response('home',{headers:{'Content-Type':'text/html','X-BookStark-Shell':'home-v1','Cache-Control':'public,max-age=0,must-revalidate'}}));
    assert.equal(await (await navigate(f,route)).text(),expected);
    assert(!f.items.has(route));
  });
}
test('stalled installed root falls back to the same home within its bounded deadline',async()=>{
  const f=fixture({navigationResponse:()=>new Promise(()=>{})});
  f.items.set('/pwa/shell/home',new Response('home',{headers:{'Content-Type':'text/html','X-BookStark-Shell':'home-v1','Cache-Control':'public,max-age=0,must-revalidate'}}));
  const began=performance.now();
  assert.equal(await (await navigate(f,'/')).text(),'home');
  assert(performance.now()-began<3500);
});
