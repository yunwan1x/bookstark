'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const { test }=require('node:test');
const {lockFor}=require('./fixtures/local-lock.cjs');
// Run with: node --experimental-vm-modules --test tools/nav-notes/tests/task_draft_recovery.cjs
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
    const el={id,dataset:{},style:{},classList:cls(),hidden:false,value:'',children:[],selectionStart:0,selectionEnd:0,
      addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);},
      dispatchEvent(e){e.target??=this; for(const cb of listeners.get(e.type)||[])cb(e); this['on'+e.type]?.(e); return !e.defaultPrevented;},
      setAttribute:(k,v)=>props.set(k,v),getAttribute:k=>props.get(k)??null,removeAttribute(k){if(k==='data-inline')delete this.dataset.inline;props.delete(k);},
      setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;},
      append(child){this.children.push(child);},
      querySelector(s){if(!sub.has(s))sub.set(s,node(s));return sub.get(s);},
      querySelectorAll(){return [];},
      requestSubmit(){this.dispatchEvent(event('submit'));},
      click(){this.dispatchEvent(event('click'));},
      focus(){},scrollIntoView(){},collapse(){},blur(){},close(){this.open=false;},showModal(){this.open=true;},hidePopover(){},
      closest(s){return s==='#memoGrid' && this.inFeed ? get('memoGrid') : null;},
      contains(){return false;}
    };
    let content='';
    Object.defineProperty(el,'textContent',{get:()=>content,set:v=>{content=String(v);el.children.length=0;if(id==='toast'||id==='syncStatus')toasts.push({id,text:content});}});
    let html='';
    Object.defineProperty(el,'innerHTML',{get:()=>html,set:v=>{html=String(v);el.children.length=0;}});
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
async function boot({mode='local',base=oldText,backing,ls}={}){
  const d=fixtureDOM();
  const now=1_780_000_000_000;
  const seedNotes=[{id:'note-a',content:base,pinned:false,archived:false,createdAt:now,updatedAt:now}];
  const settings={schema:1,envs:[{id:'public',name:'公网'},{id:'lan',name:'内网'}],defaultEnv:'public'};
  const memory=ls||memStore({bookstark_nav_notes_v1:JSON.stringify({...settings,links:[],notes:seedNotes,trash:[]}),
    bookstark_nav_notes_view_prefs_v1:JSON.stringify({showNav:false,showNotes:true,lastView:'notes',defaultView:'notes'})});
  const storeRows=backing||new Map([['settings',[{bucket:'settings',id:'workspace',version:1,value:settings}]],
    ['notes',seedNotes.map((n,i)=>({bucket:'notes',id:n.id,version:1,value:{rank:i,item:n}}))],['drafts',[]],['trash',[]],['links',[]]]);
  function bookDB(space) {return {
    async snapshot(bucket){const names=space==='nav-drafts'?['drafts']:bucket?[bucket]:['settings','notes','trash','links'];
      return {rows:structuredClone(names.flatMap(k=>storeRows.get(k)||[]))};},
    async batch(payload) {
      for(const request of payload) {
        const rows=storeRows.get(request.bucket)||[], i=rows.findIndex(x=>x.id===request.id);
        if((rows[i]?.version||0)!==request.version)throw Error('record_conflict');
        const row={...request,version:request.version+1};if(i<0)rows.push(row);else rows[i]=row;
        storeRows.set(request.bucket,rows);
      }
      return {rows:payload.map(x=>({...x,version:x.version+1})),offlineQueued:false};
    }
  };}
  const win={BookStark:mode==='host'?{db:{open:bookDB}}:undefined,addEventListener(){},getSelection:()=>({isCollapsed:true})};
  class UIEvent{constructor(type,init){return event(type,init);}}
  const ctx=vm.createContext({window:win,document:d.doc,localStorage:memory,sessionStorage:memStore(),
    navigator:{locks:mode==='local'?lockFor(memory):undefined},queueMicrotask,Event:UIEvent,CustomEvent:UIEvent,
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
    'features/navigation/links.js':{resolveLink(){throw Error('no navigation used');},safeUrl:s=>s},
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
      const source=fs.readFileSync(path.join(root,name),'utf8');
      mod=new vm.SourceTextModule(source,{context:ctx,identifier:name});
    }
    cache.set(name,mod);
    return mod;
  }
  const notebook=load('features/notes/notebook.js');
  await notebook.link((specifier,ref)=>load(path.posix.normalize(path.posix.join(path.posix.dirname(ref.identifier),specifier))));
  await notebook.evaluate();
  notebookExports=notebook.namespace;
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
  return {...d,memory,storeRows,drafts,records,actualStore,
    clickBody,type,escape,cancel,save,toggle,note:id=>actualStore.data.notes.find(n=>n.id===id).content};
}

const id='note-a';
const conflictText=/原文已变化.*草稿仍保留/;
async function editAndFold(f,value) {
  await f.clickBody(id);f.type(value);f.escape();await tick();
}

for(const mode of ['local','host']) {
  test(mode+': ordinary draft restore, explicit Cancel, normal check with no draft',async()=>{
    const f=await boot({mode});
    await editAndFold(f,typedText);
    assert.deepEqual(await f.clickBody(id),{text:typedText,status:'草稿已恢复'});
    f.cancel();await tick();
    assert.deepEqual(await f.clickBody(id),{text:oldText,status:''});
    f.escape();await f.toggle(id,true);await f.records.settled();
    assert.deepEqual(await f.clickBody(id),{text:newTaskText,status:''});
  });

  test(mode+': Esc, check, cold-open, save and reopen preserve both edits',async()=>{
    const f=await boot({mode});
    await editAndFold(f,typedText);
    await f.toggle(id,true);await f.records.settled();
    const cold=await boot({mode,backing:f.storeRows,ls:f.memory});
    const expected=typedText.replace('[ ]','[x]');
    assert.deepEqual(await cold.clickBody(id),{text:expected,status:'草稿已恢复'});
    assert.equal(cold.note(id),newTaskText,'not submitted before Save');
    await cold.save();await cold.records.settled();await tick();
    assert.equal(cold.note(id),expected);
    assert.deepEqual(await cold.clickBody(id),{text:expected,status:''});
    assert.equal(cold.drafts.readDraft('edit-'+id),null);
  });

  test(mode+': toggles across two tasks preserve an added task, new draft label and attached picture',async()=>{
    const before='#工作\n- [ ] 联系同事\n旧任务说明\n- [X] 写纪要';
    const picture='![合成图](attachment://'+'a'.repeat(64)+')';
    const draft='#工作 #照片\n草稿开头\n- [ ] 新待办\n- [ ] 联系同事\n新任务说明\n'+picture+'\n- [X] 写纪要';
    const f=await boot({mode,base:before});
    await editAndFold(f,draft);
    await f.toggle(id,true,0);
    await f.toggle(id,false,1);
    await f.toggle(id,true,1);
    await f.records.settled();
    const expected=draft.replace('- [ ] 联系同事','- [x] 联系同事').replace('- [X] 写纪要','- [x] 写纪要');
    assert.deepEqual(await f.clickBody(id),{text:expected,status:'草稿已恢复'});
    f.escape();await f.toggle(id,false,1);await f.records.settled();
    const afterUncheck=draft.replace('- [ ] 联系同事','- [x] 联系同事').replace('- [X] 写纪要','- [ ] 写纪要');
    assert.deepEqual(await f.clickBody(id),{text:afterUncheck,status:'草稿已恢复'});
    await f.save();await f.records.settled();
    assert.equal(f.note(id),afterUncheck);
  });

  test(mode+': genuine concurrent prose keeps the draft visible and cannot be overwritten, even after typing',async()=>{
    const f=await boot({mode});
    await editAndFold(f,typedText);
    const newer=oldText.replace('旧备注','外部更新的备注');
    assert.equal(await f.actualStore.commitData({notes:[{...f.actualStore.data.notes[0],content:newer}]}),true);
    await f.records.settled();
    const found=await f.clickBody(id);
    assert.equal(found.text,typedText);
    assert.match(found.status,conflictText);
    const draft=typedText+'\n保留这句';
    f.type(draft);await tick();
    assert.match(f.get('editStatus').textContent,conflictText);
    assert.equal(f.drafts.readDraft('edit-'+id).base,oldText);
    await f.save();await f.records.settled();
    assert.equal(f.note(id),newer,'cannot overwrite current saved note');
    f.escape();await tick();
    assert.equal((await f.clickBody(id)).text,draft);
    f.cancel();await tick();
    assert.deepEqual(await f.clickBody(id),{text:newer,status:''});
  });
}

test('same ordered duplicate labels can use their occurrence; ambiguous new duplicate prompts instead',async()=>{
  const before='- [ ] 对一遍\n甲的备注\n- [x] 对一遍';
  const good=before+'\n新草稿';
  const f=await boot({base:before});
  await editAndFold(f,good);
  await f.toggle(id,true,0);await f.toggle(id,false,1);
  const expected='- [x] 对一遍\n甲的备注\n- [ ] 对一遍\n新草稿';
  assert.deepEqual(await f.clickBody(id),{text:expected,status:'草稿已恢复'});
  f.cancel();await tick();
  const current=f.note(id), ambiguous=current+'\n- [ ] 对一遍';
  await editAndFold(f,ambiguous);await f.toggle(id,false,0);
  const found=await f.clickBody(id);
  assert.equal(found.text,ambiguous);
  assert.match(found.status,conflictText);
  await f.save();assert.equal(f.note(id),current.replace('[x]','[ ]'));
});

test('a checkbox lookalike inside a code block is prose, not a saved card action',async()=>{
  const fence=String.fromCharCode(96).repeat(3);
  const before=['- [ ] 真待办',fence+'md','- [ ] 演示',fence].join('\n');
  const f=await boot({base:before});
  const draft=before+'\n下面仍有草稿';
  await editAndFold(f,draft);
  const newer=before.replace('[ ] 演示','[x] 演示');
  assert.equal(await f.actualStore.commitData({notes:[{...f.actualStore.data.notes[0],content:newer}]}),true);
  const found=await f.clickBody(id);
  assert.equal(found.text,draft);
  assert.match(found.status,conflictText);
  await f.save();assert.equal(f.note(id),newer);
});
