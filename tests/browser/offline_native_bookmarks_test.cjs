'use strict';
// Node + fake-indexeddb. Real BM methods and form handlers, synthetic controls.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const test=require('node:test');
const {IDBFactory,IDBKeyRange}=require('fake-indexeddb');
const wait=async fn=>{
  for(let i=0;i<150;i++) {
    if(fn()) return;
    await new Promise(done=>setTimeout(done,4));
  }
  assert.fail('page did not update');
};
function fixture(t, mode='shell') {
  const win=new EventTarget(),doc=new EventTarget(),nodes={},warnings=[],calls=[];
  const noop=()=>{};
  function node(id) {
    return nodes[id] ||= {style:{},value:'',textContent:'',innerHTML:'',listeners:{},dataset:{},
        setAttribute:noop,getAttribute:noop,replaceChildren(){this.innerHTML='';},
        addEventListener(k,cb){this.listeners[k]=cb;},querySelector:()=>null,querySelectorAll:()=>[],
        focus:noop,select:noop,classList:{toggle:noop,add:noop,remove:noop}};
  }
  const body=node('body');
  body.hasAttribute=k=>(mode==='shell'||mode==='raw') && k==='data-bookmarks-shell';
  Object.assign(doc,{getElementById:node,body,querySelectorAll:()=>[],querySelector:()=>null,readyState:'loading'});
  const env={indexedDB:new IDBFactory(),IDBKeyRange,crypto,URL,URLSearchParams,TextEncoder,AbortController,
    navigator:{onLine:mode!=='shell'},location:{origin:'https://example.test',pathname:mode==='raw'?'/pwa/shell/bookmarks':'/bookmarks',search:''},document:doc,
    owner:{member_id:7,epoch:'A'},setTimeout,clearTimeout,requestIdleCallback:noop,CustomEvent:class extends Event {},
    addEventListener:win.addEventListener.bind(win),removeEventListener:win.removeEventListener.bind(win),
    dispatchEvent:win.dispatchEvent.bind(win),BSDialog:{toast:msg=>warnings.push(msg)},
    BookStarkLocal:{ready:Promise.resolve(7),active:async()=>env.owner,read:async()=>env.owner},
    csrfFetch:async url=>{calls.push(url); throw Error('unexpected legacy write');},
    fetch:async url=>{
      calls.push(url);
      if(url.startsWith('/api/bookmarks?')) {
        return Response.json({code:0,total:1,data:[{member_id:55,title:'other-owner',bookmark_id:31,labels:[],url:'https://example.org/other'}]});
      }
      return Response.json({code:401},{status:401});
    },BM_MEMBER_ID:mode==='native'?7:0,BM_IS_LOGGED_IN:mode!=='guest',BM_LABELS:[],
    escHtml:String,escAttr:String,escJs:String,__:String,innerWidth:420,debounce:cb=>cb,
    localStorage:{getItem:()=>null,setItem:noop},bookmarkFaviconFallback:()=>'<span></span>',
    renderPagination:noop,TagInput:class {constructor(){this.labels=[];} getTags(){return this.labels.join(',');} setTags(tags){this.labels=tags;}}};
  env.window=env;
  const scripts=['offline-task-domain','offline-bookmark-domain','offline-resource-store','offline-items-prepare','bookmarks'];
  for(const file of scripts) vm.runInNewContext(fs.readFileSync(require.resolve('../../static/js/'+file+'.js'),'utf8'),env,{filename:file+'.js'});
  t.after(()=>win.dispatchEvent(new Event('pagehide')));
  doc.dispatchEvent(new Event('DOMContentLoaded'));
  return {node,body,env,calls,win,warnings};
}
test('original bookmark editor/search/pin work offline; duplicate and mismatched owner remain fenced',async t=>{
  const {node,body,env,calls,win,warnings}=fixture(t);
  await wait(()=>body.dataset.localState==='ready');
  const list=node('bm-list');
  env.BM.showBookmarkDialog();
  node('bm-b-title').value='A-name';
  node('bm-b-url').value='https://example.test/alink';
  await node('bm-form-ok').onclick();
  await wait(()=>list.innerHTML.includes('A-name'));
  assert.ok(list.innerHTML.includes('data-id="-1"'));
  env.BM.editBookmark(-1);
  node('bm-b-title').value='B-name';
  node('bm-b-desc').value='B-description';
  await node('bm-form-ok').onclick();
  await wait(()=>list.innerHTML.includes('B-name') && list.innerHTML.includes('B-description'));
  env.BM.toggleBookmarkPin(-1);
  await wait(()=>list.innerHTML.includes('bookmark.badge.pin'));
  env.BM.showBookmarkDialog();
  await node('bm-form-ok').onclick();
  assert.match(node('bm-b-url-err').textContent,/已经存在/);
  assert.equal((await env.BookStarkOfflineItems.summary()).bookmarks.pending,1);
  node('bm-search').value='no match';
  env.BM.doSearch();
  assert.ok(!list.innerHTML.includes('B-name'));
  node('bm-search').value='B-description';
  env.BM.doSearch();
  assert.ok(list.innerHTML.includes('B-name'));
  assert.deepEqual(calls,[]);
  assert.deepEqual(warnings,[]);
  env.owner={member_id:9,epoch:'B'};
  win.dispatchEvent(new Event('bs:local-change'));
  await wait(()=>body.dataset.localState==='locked');
  assert.equal(node('bm-layout').innerHTML,'');
  assert.equal(env.BM_MEMBER_ID,0);
});
test('normal signed-in list rejects a delayed response with other-owner private rows',async t=>{
  const {node,calls}=fixture(t,'native');
  await wait(()=>calls.some(url=>url.startsWith('/api/bookmarks?')));
  await new Promise(done=>setTimeout(done,20));
  assert.equal(node('bm-list').innerHTML.includes('other-owner'),false);
});
test('guest list never opens the private resource store',async t=>{
  const {node,calls}=fixture(t,'guest');
  await wait(()=>node('bm-list').innerHTML.includes('other-owner'));
  assert.equal(calls.length,1);
  assert.match(calls[0],/scope=public/);
});

test('direct public shell URL never paints the last account',async t=>{
  const {body,env,calls}=fixture(t,'raw');
  await wait(()=>body.dataset.localState==='locked');
  assert.equal(env.BM_MEMBER_ID,0);
  assert.equal(calls.length,0);
});

test('BFCache restore checks epoch before revealing the previous screen',async t=>{
  const {body,env,win}=fixture(t);
  await wait(()=>body.dataset.localState==='ready');
  win.dispatchEvent(Object.assign(new Event('pagehide'),{persisted:true}));
  assert.equal(body.style.visibility,'hidden');
  env.owner={member_id:7,epoch:'rotated'};
  win.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
  await wait(()=>body.dataset.localState==='locked');
  assert.equal(env.BM_MEMBER_ID,0);
});
