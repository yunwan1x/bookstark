'use strict';
// Node + fake-indexeddb. Drive the real page listeners without a browser/network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const {IDBFactory,IDBKeyRange}=require('fake-indexeddb');
const wait = async fn => {
  for (let i=0;i<100;i++) {
    if (fn()) return;
    await new Promise(done => setTimeout(done,4));
  }
  assert.fail('page did not update');
};
function fixture(t) {
  const win=new EventTarget(), doc=new EventTarget(), nodes={}, warnings=[], calls=[];
  const noop=()=>{};
  function node(id) {
    return nodes[id] ||= {style:{},value:'',textContent:'',innerHTML:'',listeners:{},
      setAttribute:noop,getAttribute:noop,replaceChildren(){this.innerHTML='';},
      addEventListener(k,cb){this.listeners[k]=cb;},
      classList:{toggle:noop,add:noop,remove:noop}};
  }
  Object.assign(doc,{getElementById:node,body:{hasAttribute:k=>k==='data-notes-shell'},querySelectorAll:()=>[]});
  const env = {indexedDB:new IDBFactory(),IDBKeyRange,crypto,URL,URLSearchParams,TextEncoder,AbortController,
    navigator:{onLine:false},location:{origin:'https://example.test',search:'?tab=tasks'},document:doc,
    setTimeout,clearTimeout,requestIdleCallback:noop,CustomEvent:class extends Event {},
    addEventListener:win.addEventListener.bind(win),removeEventListener:win.removeEventListener.bind(win),
    dispatchEvent:win.dispatchEvent.bind(win),BSDialog:{toast:msg=>warnings.push(msg)},
    BookStarkLocal:{ready:Promise.resolve(7),active:async()=>env.owner,read:async()=>env.owner},owner:{member_id:7,epoch:'A'},
    csrfFetch:async url=>{calls.push(url); throw Error('unexpected legacy request');},
    fetch:async url=>{calls.push(url); throw Error('offline');}};
  env.window=env;
  for(const file of ['offline-task-domain','offline-bookmark-domain','offline-resource-store','offline-items-prepare','tasks']) {
    vm.runInNewContext(fs.readFileSync(require.resolve('../../static/js/'+file+'.js'),'utf8'),env);
  }
  t.after(()=>win.dispatchEvent(new Event('pagehide')));
  doc.dispatchEvent(new Event('DOMContentLoaded'));
  assert.equal(node('taskQuickCreate').listeners.submit,undefined);
  env.notesApp={activeTab:'tasks'};
  win.dispatchEvent(new Event('bs:notes-ready'));
  return {node,env,calls,win,warnings};
}

test('real task form, local IDs, toggle, filters and owner lock use one native list', async t=>{
  const {node,env,calls,win,warnings}=fixture(t);
  const form=node('taskQuickCreate'), input=node('taskQuickContent'), list=node('taskList');
  await wait(()=>form.listeners.submit);
  const submit=()=>form.listeners.submit({preventDefault(){}});
  input.textContent='A';
  const saving=submit();
  input.textContent='B'; // the first commit must not clear a newer draft
  await saving;
  assert.equal(input.textContent,'B');
  await submit();
  await wait(()=>list.innerHTML.includes('data-task-id="-2"'));
  assert.equal((await env.BookStarkOfflineItems.summary()).tasks.pending,2);
  assert.equal(input.textContent,'');
  list.listeners.click({target:{closest:q=>({getAttribute:()=>q==='[data-action]'?'toggle-done':'-1'})}});
  await wait(()=>list.innerHTML.includes('task-row done'));
  node('taskKeyword').value='B';
  await node('taskSearchBtn').listeners.click();
  assert.ok(list.innerHTML.includes('data-task-id="-2"'));
  assert.ok(!list.innerHTML.includes('data-task-id="-1"'));
  assert.deepEqual(calls,[]);
  assert.deepEqual(warnings,[]);
  env.owner={member_id:9,epoch:'B'};
  win.dispatchEvent(new Event('bs:local-change'));
  await wait(()=>list.innerHTML==='');
  assert.equal(node('taskKeyword').value,'');
  assert.deepEqual(calls,[]);
});
