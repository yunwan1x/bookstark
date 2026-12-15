'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(require.resolve('../../static/js/notes.js'),'utf8');
const row = (id,text) => ({key:'local-'+id,member_id:7,blog_id:id,blog_content:text,blog_title:text,
  create_time:'2026-01-01T00:00:00Z',time:1,version:1,edit:'token-'+id});
const ok = data => ({ok:true,status:200,json:async()=>({code:0,data,total:data?.length})});
const create = {blog_content:'正文',visibility:0,labels:''};

function deferred() {
  let resolve;
  const promise=new Promise(done=>{resolve=done;});
  return {promise,resolve};
}

function setup({shell=false}={}) {
  const events = {}, requests = [], paints = [], errors = [];
  const owner = {epoch:'a',member_id:7};
  let removed = false;
  const search = {value:''};
  const store = {ready:Promise.resolve(7),active:async()=>({...owner}),rows:[row(1,'cached')],
    read:async()=>({member_id:7,prepared:true,notes:store.rows}),note:async id=>store.rows.find(n=>n.blog_id===id),
    save:async()=>{throw Error('should not save');},sync:async()=>{}};
  const doc = {body:{hasAttribute:()=>shell,dataset:{},replaceChildren(){removed=true;}},
    createElement:()=>({}),querySelector:()=>({dataset:{member:'7'}}),
    getElementById:id=>id==='noteSearchInput'?search:null};
  const context = {__:name=>name,document:doc,AbortController,URLSearchParams,navigator:{onLine:true},clearTimeout,setTimeout,
    addEventListener(name,fn){events[name]=fn;},
    fetchWithCurrentCSRF(url,options){requests.push({url,options});return context.network(url,options);},
    network(url,options){return Promise.resolve(ok(options.method?{}:url.includes('?')?[row(1,'remote')]:row(1,'remote')));}
  };
  context.window=context;
  vm.runInNewContext(source,context);
  const app = Object.create(context.NotesApp.prototype);
  Object.assign(app,{memberID:7,activeTab:'notes',page:1,pageSize:20,
    renderTimeline(list){paints.push(Array.from(list,n=>({...n})));},_renderNotesLoadError(err){errors.push(err);}});
  const view = app._surface = new context.NotesSurface(app,store);
  return {app,view,store,context,events,requests,paints,errors,owner,search,removed:()=>removed};
}

test('normal signed-in page works without IndexedDB open or read; responses are bound to this account', async()=>{
  for (const fail of ['ready','read']) {
    const {app,view,store,requests,paints,removed}=setup();
    if (fail==='ready') store.ready=Promise.reject(Error('IndexedDB unavailable'));
    else store.read=async()=>{throw Error('IndexedDB read unavailable');};
    await app.loadNotes();
    assert.equal(paints.at(-1)[0].blog_content,'remote');
    assert.equal((await view.detail(1)).data.blog_content,'remote');
    await app._writePrivateNote(create);
    app._editNoteId=1;
    await app._writePrivateNote({blog_content:'updated',labels:''},1);
    assert.deepEqual(requests.map(r=>r.options.method||'GET'),['GET','GET','POST','PUT']);
    assert.ok(requests.every(r=>r.options.headers['X-BookStark-Offline-Member']==='7'));
    assert.equal(removed(),false);
  }
});

test('no online retry after uncertain local commit, for stale local edits, or unbound shell',async()=>{
  const {app,store,requests}=setup();
  store.save=async()=>{throw Error('QuotaExceededError');};
  await assert.rejects(app._writePrivateNote(create),/QuotaExceededError/);
  app._editNoteId=1;
  app._localEditingBase=store.rows[0];
  app._localEditingTags='';
  store.read=async()=>{throw Error('storage failed');};
  await assert.rejects(app._writePrivateNote({blog_content:'changed',labels:''},1),/storage failed/);
  assert.equal(requests.length,0);
  const shell=setup({shell:true});
  shell.store.read=store.read;
  await assert.rejects(shell.app._writePrivateNote(create),/storage failed/);
  assert.equal(shell.requests.length,0);
});

test('local body is rendered during a stall; late list cannot replace pending content',async()=>{
  const {app,store,context,view,paints,requests}=setup();
  store.rows[0].pending=true;
  const held=deferred();
  context.network=()=>held.promise;
  const first=app.loadNotes();
  await new Promise(r=>setImmediate(r));
  assert.equal(paints.at(-1)[0].content_preview,'cached');
  assert.equal((await view.detail(1)).data.blog_content,'cached');
  assert.equal(requests.length,1);
  held.resolve(ok([{...row(1,'old'),content_preview:'old'}]));
  await first;
  assert.equal(paints.at(-1)[0].content_preview,'cached');
});

test('unsynced create remains editable with the same card before and after its ACK',async()=>{
  const {app,view,context,store,requests,paints}=setup({shell:true});
  context.navigator.onLine=false;
  const draft={...row(undefined,'draft'),pending:true};
  store.rows=[draft];
  await app.loadNotes();
  const id=paints.at(-1)[0].blog_id;
  assert.ok(id<0);
  app._editNoteId=id;
  app._localEditingBase=(await view.detail(id)).base;
  app._localEditingTags='';
  store.save=async(text,base)=>{assert.equal(base.key,draft.key);draft.blog_content=text;return draft;};
  const result=await app._writePrivateNote({blog_content:'later',labels:''},id);
  assert.equal(result.localCommitted,true);
  draft.blog_id=42;
  draft.pending=false;
  assert.equal((await view.detail(id)).data.blog_content,'later');
  await app.loadNotes();
  assert.equal(paints.at(-1)[0].blog_id,42);
  assert.equal(requests.length,0);
});

test('stale search, changed login and guest-filter results never leak prior contents',async()=>{
  const {app,view,context,owner,search,paints,errors,removed}=setup();
  const held=deferred();
  context.network=()=>held.promise;
  const one=app.loadNotes();
  context.navigator.onLine=false;
  search.value='nothing';
  await app.loadNotes();
  held.resolve(ok([{...row(2,'stale'),content_preview:'stale'}]));
  await one;
  assert.equal(paints.at(-1).length,0);
  app.filterVis='public';
  search.value='';
  await app.loadNotes();
  assert.match(errors.at(-1),/联网查询/);
  owner.epoch='b';
  await assert.rejects(view.detail(1),/account-changed/);
  assert.equal(removed(),true);
  assert.equal(view.rows.length,0);
});

test('only an actual conflict expands a comparison in place and rechecks the epoch before choosing',async()=>{
  const {app,view,store,owner,context}=setup();
  const nodes={noteSyncIssue:{},noteCompare:{},noteCompareBody:{},noteRecovery:{}};
  context.document.getElementById=id=>nodes[id];
  let options,calls=0,viewer;
  context.BookStarkConflict={render(_host,o){options=o;}};
  app.loadNotes=()=>{};
  app.openNoteViewer=id=>viewer=id;
  view.rows=[row(9,'server')];
  view.showConflicts();
  assert.equal(nodes.noteSyncIssue.hidden,true);
  const copy={...row(10,'changed'),issue:'copied',original_id:9};
  view.rows.push(copy);
  view.showConflicts();
  assert.equal(nodes.noteSyncIssue.hidden,false);
  assert.equal(nodes.noteRecovery.hidden,true);
  assert.equal(options,undefined);
  nodes.noteCompare.open=true;
  nodes.noteCompare.ontoggle();
  assert.equal(options.copy,copy);
  store.resolveConflict=async(c,o,decision)=>{calls++;assert.equal(decision,'original');return o;};
  await options.choose('original');
  assert.equal(calls,1);
  assert.equal(viewer,9);
  owner.epoch='changed';
  await assert.rejects(options.choose('copy'),/account-changed/);
  assert.equal(calls,1);
});
