'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const { test }=require('node:test');
// Run with: node --experimental-vm-modules --test tools/nav-notes/tests/editor_save_state.cjs
// The isolated author suite can supply the separate persistence author's exact records module via NAV_NOTES_RECORDS.
const root=path.resolve(process.env.NAV_NOTES_WEB || path.join(__dirname,'../web'));
const oldText='- [ ] 准备评审\n旧备注';
const typedText=oldText+'\n草稿补充：带上三份方案';
const newTaskText=oldText.replace('[ ]','[x]');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function memStore(start={}) {
  const map=new Map(Object.entries(start));
  return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
}
function event(type,extra={}) {
  return {type,preventDefault(){this.defaultPrevented=true;},stopPropagation(){},...extra};
}
function fixtureDOM() {
  const nodes=new Map(), toasts=[];
  const cls=()=>({add(){},remove(){},toggle(){},contains:()=>false});
  function node(id) {
    const props=new Map(), sub=new Map(), listeners=new Map();
    const el={id,dataset:{},style:{},classList:cls(),hidden:false,value:'',children:[],lastChild:{textContent:''},selectionStart:0,selectionEnd:0,
      addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);},
      dispatchEvent(e){e.target??=this; for(const cb of listeners.get(e.type)||[])cb(e); this['on'+e.type]?.(e); return !e.defaultPrevented;},
      setAttribute:(k,v)=>props.set(k,v),getAttribute:k=>props.get(k)??null,removeAttribute(k){if(k==='data-inline')delete this.dataset.inline;props.delete(k);},
      setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;},
      append(child){this.children.push(child);},
      querySelector(s){if(!sub.has(s))sub.set(s,node(s));return sub.get(s);},
      querySelectorAll(){return [];},
      requestSubmit(){this.dispatchEvent(event('submit'));},
      click(){this.dispatchEvent(event('click'));},
      focus(){},scrollIntoView(){},collapse(){},blur(){},after(){},insertAdjacentHTML(){},close(){this.open=false;},showModal(){this.open=true;},hidePopover(){},
      closest(s){return s==='#memoGrid' && this.inFeed ? get('memoGrid') : null;},
      contains(){return false;}
    };
    let content='';
    Object.defineProperty(el,'textContent',{get:()=>content,set:v=>{content=String(v);el.children.length=0;if(id==='toast'||id==='syncStatus')toasts.push({id,text:content});}});
    let html='';
    Object.defineProperty(el,'innerHTML',{get:()=>html,set:v=>{html=String(v);el.children.length=0;if(id==='tagRailList')el.children.push(node('tag0'),node('tag1'),node('tag2'));}});
    return el;
  }
  function get(id){if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id);}
  const body=get('body');
  const form=get('editNoteForm'), grid=get('memoGrid');
  get('noteDialog').append=el=>{el.inFeed=false;};
  get('editNoteText').form=form;
  get('noteInput').form=get('noteComposer');
  let cachedHtml='',cards=[];
  grid.querySelectorAll=sel=>{
    if(sel!=='article')return [];
    if(cachedHtml!==grid.innerHTML){
      cachedHtml=grid.innerHTML;
      cards=Array.from(cachedHtml.matchAll(/<article[^>]*data-note-id="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g),m=>{
        const card=node('article');card.dataset.noteId=m[1];card.html=m[2];
        card.after=f=>{f.inFeed=true;f.previousElementSibling=card;};
        return card;
      });
    }
    return cards;
  };
  const doc={body,getElementById:get,createElement:node,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},dispatchEvent(){}};
  return {doc,get,form,grid,toasts};
}
async function boot({mode='local',base=oldText,backing,ls,many=false,gates=[],initialMeta={}}={}){
  const d=fixtureDOM();
  const now=1_780_000_000_000;
  const seedNotes=[{id:'note-a',content:base,pinned:false,archived:false,createdAt:now,updatedAt:now,...initialMeta}];
  if(many)seedNotes.push({id:'note-b',content:'另一条原文',pinned:false,archived:false,createdAt:now-1,updatedAt:now-1});
  const seedLinks=['a','b','c'].map(i=>({id:'link-'+i,title:'网站'+i,defaultUrl:'https://example.test/'+i}));
  const settings={schema:1,envs:[{id:'public',name:'公网'},{id:'lan',name:'内网'}],defaultEnv:'public'};
  const memory=ls||memStore({bookstark_nav_notes_v1:JSON.stringify({...settings,links:seedLinks,notes:seedNotes,trash:[]}),
    bookstark_nav_notes_view_prefs_v1:JSON.stringify({showNav:true,showNotes:true,lastView:'notes',defaultView:'notes'})});
  const storeRows=backing||new Map([['settings',[{bucket:'settings',id:'workspace',version:1,value:settings}]],
    ['notes',seedNotes.map((n,i)=>({bucket:'notes',id:n.id,version:1,value:{rank:i,item:n}}))],['drafts',[]],['trash',[]],['links',seedLinks.map((item,i)=>({bucket:'links',id:item.id,version:1,value:{rank:i,item}}))]]);
  const primaryWrites=[];
  function bookDB(space) {return {
    async snapshot(bucket){const names=space==='nav-drafts'?['drafts']:bucket?[bucket]:['settings','notes','trash','links'];
      return {rows:structuredClone(names.flatMap(k=>storeRows.get(k)||[]))};},
    async batch(payload) {
      let response;
      if(space==='nav-notes'){
        const index=primaryWrites.length;
        primaryWrites.push(structuredClone(payload));
        if(gates[index])response=await gates[index].promise;
      }
      for(const request of payload) {
        const rows=storeRows.get(request.bucket)||[], i=rows.findIndex(x=>x.id===request.id);
        if((rows[i]?.version||0)!==request.version)throw Error('record_conflict');
        const row={...request,version:request.version+1};if(i<0)rows.push(row);else rows[i]=row;
        storeRows.set(request.bucket,rows);
      }
      return {rows:payload.map(x=>({...x,version:x.version+1})),offlineQueued:!!response?.offlineQueued};
    }
  };}
  const win={BookStark:mode==='host'?{db:{open:bookDB}}:undefined,addEventListener(){},getSelection:()=>({isCollapsed:true})};
  class UIEvent{constructor(type,init){return event(type,init);}}
  const ctx=vm.createContext({window:win,document:d.doc,localStorage:memory,sessionStorage:memStore(),Event:UIEvent,CustomEvent:UIEvent,
    setTimeout:()=>0,clearTimeout(){},Blob,URL,structuredClone,console,crypto:crypto.webcrypto,IntersectionObserver:class{observe(){} unobserve(){} disconnect(){}}});
  let notebookExports;
  const stubs={
    'features/notes/live-markdown.js':{focusText(el){el.focus();}},
    'features/notes/insert.js':{insertTools:'',bindInsertTools(){}},
    'ui/edit-mode.js':{setEditing(){},bindItemEditing(){}},
    'ui/sheet.js':{refresh(){notebookExports.renderMemoGrid();},options(){return '';},sheet(){},button(){}},
    'ui/confirm-delete.js':{confirmDelete:async()=>true},
    'features/settings/trash.js':{recycle(){throw Error('not the trash regression');}},
    'features/navigation/board.js':{renderUrlGrid(){}},
    'features/navigation/link-editor.js':{openLinkDialog(){}},
    'vendor/codemirror.js':{WidgetType:class{}},
    'features/notes/highlight.js':{highlight:()=>({lang:null,tokens:[]}),codeHTML:s=>s},
    'platform/clipboard.js':{copyText(){throw Error('no clipboard read');}},
    'platform/icons.js':{TONES:['blue']},
  };
  const cache=new Map();
  function load(name) {
    if(cache.has(name))return cache.get(name);
    let mod;const stub=stubs[name];
    if(stub)mod=new vm.SyntheticModule(Object.keys(stub),function(){for(const [k,v] of Object.entries(stub))this.setExport(k,v);},{context:ctx,identifier:name});
    else {
      const source=fs.readFileSync(name==='platform/records.js' && process.env.NAV_NOTES_RECORDS || path.join(root,name),'utf8');
      mod=new vm.SourceTextModule(source,{context:ctx,identifier:name});
    }
    cache.set(name,mod);
    return mod;
  }
  const resolver=(specifier,ref)=>load(path.posix.normalize(path.posix.join(path.posix.dirname(ref.identifier),specifier)));
  async function module(name) {
    const m=load(name);
    if(m.status==='unlinked')await m.link(resolver);
    if(m.status==='linked')await m.evaluate();
    return m.namespace;
  }
  notebookExports=await module('features/notes/notebook.js');
  const drafts=cache.get('features/notes/drafts.js').namespace;
  const actualStore=cache.get('app/store.js').namespace;
  const records=cache.get('platform/records.js').namespace;
  await drafts.initDrafts();
  notebookExports.bindNotebook();
  notebookExports.renderMemoGrid();
  const field=d.get('editNoteText');
  const card=id=>d.grid.querySelectorAll('article').find(c=>c.dataset.noteId===id);
  async function clickBody(id) {
    const c=card(id);assert.ok(c,'expected card '+id);
    await d.grid.onclick(event('click',{target:{dataset:{},matches:()=>false,closest:s=>s==='article'?c:null}}));
    return {text:field.value,status:d.get('editStatus').textContent};
  }
  function type(text){field.value=text;field.dispatchEvent(event('input'));}
  function escape(){d.form.dispatchEvent(event('keydown',{key:'Escape',isComposing:false}));}
  function cancel(){d.form.querySelector('[data-cancel-edit]').click();}
  function save(){return d.form.onsubmit(event('submit'));}
  async function toggle(id,checked,index=0){
    const c=card(id);assert.ok(c);
    const taskLine=[...c.html.matchAll(/data-task-line="(\d+)"/g)][index]?.[1];assert.notEqual(taskLine,undefined);
    await d.grid.onclick(event('click',{target:{dataset:{taskLine},checked,matches:s=>s==='[data-task-line]',closest:s=>s==='article'?c:null}}));
  }
  async function menu(id,act){
    const c=card(id);assert.ok(c);
    await d.grid.onclick(event('click',{target:{dataset:{act},matches:()=>false,closest:s=>s==='article'?c:null}}));
  }
  async function composer(){
    (await module('features/notes/composer.js')).bindComposer();
    const input=d.get('noteInput'), cf=d.get('noteComposer');
    return { input, type(text){input.value=text;input.dispatchEvent(event('input'));},
      save(){cf.requestSubmit();} };
  }
  return {...d,memory,storeRows,drafts,records,actualStore,primaryWrites,
    card,menu,composer,
    view(key){actualStore.state.activeTag=key;notebookExports.renderMemoGrid();},
    record:id=>actualStore.data.notes.find(n=>n.id===id),
    clickBody,type,escape,cancel,save,toggle,note:id=>actualStore.data.notes.find(n=>n.id===id).content};
}


function gate(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
const id='note-a';
const metadataWarning=/归档、置顶或关联网址有变化/;
const success=/^(已记下来|速记已保存|已保存到归档)$/;
const offline=/本机待同步队列/;
const failed=/保存未完成/;
const toastTexts=f=>f.toasts.filter(t=>t.id==='toast').map(t=>t.text);
const pressed=(f,id)=>f.get(id).getAttribute('aria-pressed')==='true';
function chooseLink(f,id){const input=f.get('noteLink');input.value=id;input.dispatchEvent(event('change'));}
async function editFold(f,text){await f.clickBody(id);f.type(text);f.escape();await tick();}

for (const mode of ['local','host']) {
  test(mode+': text-only drafts preserve a later pin and a later archive',async()=>{
    for(const flag of ['pin','archive']) {
      const f=await boot({mode});
      await editFold(f,typedText);
      await f.menu(id,flag);await f.records.settled();
      if(flag==='archive')f.view('ARCHIVED');
      assert.equal((await f.clickBody(id)).text,typedText);
      assert.equal(pressed(f,flag==='pin'?'pinNote':'archiveNote'),true);
      await f.save();await f.records.settled();
      assert.equal(f.note(id),typedText);
      assert.equal(f.record(id).pinned,flag==='pin');
      assert.equal(f.record(id).archived,flag==='archive');
    }
  });

  test(mode+': explicit draft metadata survives reopen, and merges with a separately saved setting',async()=>{
    const f=await boot({mode,initialMeta:{linkId:'link-a'}});
    await f.clickBody(id);f.type(typedText);chooseLink(f,'link-b');f.escape();
    await f.menu(id,'pin');await f.records.settled();
    assert.equal((await f.clickBody(id)).text,typedText);
    assert.equal(f.get('noteLink').value,'link-b');assert.equal(pressed(f,'pinNote'),true);
    await f.save();await f.records.settled();
    assert.equal(f.record(id).linkId,'link-b');assert.equal(f.record(id).pinned,true);
    await f.clickBody(id);f.get('archiveNote').click();f.escape();
    await f.clickBody(id);assert.equal(pressed(f,'archiveNote'),true);
    await f.save();await f.records.settled();
    assert.equal(f.record(id).archived,true);assert.equal(f.record(id).pinned,false);
  });

  test(mode+': an old draft without metadata marks cannot overwrite newer saved attributes',async()=>{
    const f=await boot({mode,initialMeta:{pinned:true,linkId:'link-a'}});
    f.drafts.writeDraft('edit-'+id,{base:oldText,text:typedText,pinned:false,archived:false,linkId:''});
    await tick();
    const got=await f.clickBody(id);
    assert.equal(got.text,typedText);assert.match(got.status,/沿用已保存/);
    assert.equal(pressed(f,'pinNote'),true);assert.equal(f.get('noteLink').value,'link-a');
    await f.save();await f.records.settled();
    assert.equal(f.record(id).pinned,true);assert.equal(f.record(id).linkId,'link-a');
  });
}

test('competing draft pin and saved archive preserve both until reviewed, then obey an explicit resolution',async()=>{
  const f=await boot();
  await f.clickBody(id);f.type(typedText);f.get('pinNote').click();f.escape();
  await f.menu(id,'archive');f.view('ARCHIVED');
  const opened=await f.clickBody(id);
  assert.equal(opened.text,typedText);assert.match(opened.status,metadataWarning);
  await f.save();
  assert.equal(f.record(id).archived,true);assert.equal(f.note(id),oldText);
  assert.equal(f.drafts.readDraft('edit-'+id).text,typedText);
  f.get('archiveNote').click();
  await f.save();
  assert.equal(f.record(id).archived,true);assert.equal(f.record(id).pinned,false);
  assert.equal(f.note(id),typedText);
});

test('competing association selections cannot silently override the newer saved link',async()=>{
  const f=await boot({initialMeta:{linkId:'link-a'}});
  await f.clickBody(id);f.type(typedText);chooseLink(f,'link-b');f.escape();
  f.actualStore.commitData({notes:[{...f.record(id),linkId:'link-c'}]});
  const opened=await f.clickBody(id);
  assert.equal(opened.text,typedText);assert.match(opened.status,metadataWarning);
  await f.save();assert.equal(f.record(id).linkId,'link-c');assert.equal(f.note(id),oldText);
  chooseLink(f,'link-c');await f.save();
  assert.equal(f.record(id).linkId,'link-c');assert.equal(f.note(id),typedText);
});

for (const type of ['edit','new']) {
  for (const outcome of ['success','offline','reject']) {
    test('host '+type+' waits for '+outcome+' without losing its draft',async()=>{
      const g=gate(),f=await boot({mode:'host',gates:[g]});
      let submit, draftKey, content;
      if(type==='edit') {await f.clickBody(id);f.type(typedText);submit=f.save;draftKey='edit-'+id;content=typedText;}
      else { const c=await f.composer();c.type('一条新速记和图片说明');submit=c.save;draftKey='new';content=c.input.value; }
      await tick();
      f.toasts.length=0;const saving=submit();await tick();
      assert.equal(f.primaryWrites.length,1);
      assert.ok(!toastTexts(f).some(t=>success.test(t)||offline.test(t)));
      assert.match(f.get(type==='edit'?'editStatus':'syncStatus').textContent,/正在保存/);
      assert.equal(f.drafts.readDraft(draftKey).text,content);
      submit();await tick();assert.equal(f.primaryWrites.length,1,'repeat submit must not duplicate the request');
      if(outcome==='reject')g.reject(Error('record_conflict'));
      else g.resolve({offlineQueued:outcome==='offline'});
      await saving;await f.records.settled().catch(()=>{});await tick();
      const notices=toastTexts(f);
      if(outcome==='success') {assert.ok(notices.some(t=>success.test(t)));assert.equal(f.drafts.readDraft(draftKey),null);}
      else if(outcome==='offline') {assert.ok(notices.some(t=>offline.test(t)));assert.ok(!notices.some(t=>success.test(t)));assert.equal(f.drafts.readDraft(draftKey),null);}
      else {assert.ok(notices.some(t=>failed.test(t)));assert.ok(!notices.some(t=>success.test(t)||offline.test(t)));assert.equal(f.drafts.readDraft(draftKey).text,content);}
    });
  }
}

test('host acknowledgement cannot clear later typed composer or existing-note drafts',async()=>{
  for (const type of ['edit','new']) {
    const g=gate(),f=await boot({mode:'host',gates:[g]});
    let typeLater, send, draftKey;
    if(type==='edit'){await f.clickBody(id);f.type(typedText);typeLater=f.type;send=f.save;draftKey='edit-'+id;}
    else {const form=await f.composer();form.type('要提交的第一段');typeLater=form.type;send=form.save;draftKey='new';}
    await tick();const saving=send();await tick();
    const newText='回执前接着写的新内容';
    typeLater(newText);await tick();
    assert.equal(f.drafts.readDraft(draftKey).text,newText);
    g.resolve({offlineQueued:false});
    await saving;await f.records.settled();await tick();
    const newer=f.drafts.readDraft(draftKey);
    assert.equal(newer.text,newText);
    if(type==='edit') {assert.equal(newer.base,typedText);await f.save();assert.equal(f.note(id),newText);}
  }
});

test('host first acknowledgement cannot close or clear a different note still being edited',async()=>{
  const a=gate(),b=gate(),f=await boot({mode:'host',many:true,gates:[a,b]});
  await f.clickBody(id);f.type(typedText);const saveA=f.save();await tick();
  await f.clickBody('note-b');f.type('乙草稿仍在写');await tick();
  const saveB=f.save();await tick();f.toasts.length=0;
  a.resolve({offlineQueued:false});await saveA;await tick();
  assert.ok(f.form.inFeed);
  assert.equal(f.get('editNoteText').value,'乙草稿仍在写');
  assert.equal(f.drafts.readDraft('edit-note-b').text,'乙草稿仍在写');
  assert.match(f.get('editStatus').textContent,/正在保存/);
  assert.ok(!toastTexts(f).some(t=>success.test(t)),'A receipt must not look like B was saved');
  assert.equal(f.primaryWrites.length,2);
  b.resolve({offlineQueued:false});await saveB;await tick();
  assert.equal(f.note('note-b'),'乙草稿仍在写');
  assert.ok(toastTexts(f).some(t=>success.test(t)));
});

test('local storage still saves new and existing notes without an async status',async()=>{
  const f=await boot();
  await f.clickBody(id);f.type(typedText);f.toasts.length=0;f.save();
  assert.equal(f.note(id),typedText);assert.ok(toastTexts(f).includes('速记已保存'));
  const c=await f.composer();c.type('普通本机创建');f.toasts.length=0;c.save();
  assert.equal(f.actualStore.data.notes[0].content,'普通本机创建');
  assert.ok(toastTexts(f).includes('已记下来'));
  assert.equal(f.primaryWrites.length,0);
});
