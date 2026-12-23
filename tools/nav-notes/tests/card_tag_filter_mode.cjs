'use strict';
// node --experimental-vm-modules --test tools/nav-notes/tests/card_tag_filter_mode.cjs
// Uses actual notebook, sidebar, controls and Markdown against a minimal synthetic DOM.
const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const web = path.resolve(process.env.NAV_PACKAGE || path.join(__dirname, '../web'));

async function fixture(extra = []) {
  const items = [
    ['work-open','#工作 #ALL\n- [ ] 海报还有一件事',true,false],
    ['work-done','#工作 #ALL\n- [x] 海报已经归档到资料夹',false,false],
    ['work-note','#工作\n普通工作备忘',false,false],
    ['work-archived','#工作\n不能出现在活动结果的归档记录',false,true],
    ['other-open','#生活\n- [ ] 买面包',false,false],
    ['untagged-open','- [ ] 尚未分类的待办',false,false],
    ['untagged-done','无标签普通记录',false,false],
    ...extra,
  ];
  const notes = items.map(([id,content,pinned,archived], i) => ({
    id,content,pinned,archived,createdAt:1790000000000-i,updatedAt:1790000000000-i,
  }));
  const state = { activeTag:'ALL', todoOnly:false, searchQuery:'', selecting:false, selection:new Set() };
  const nodes = new Map();
  const listeners = new Map();
  const node = (id) => ({
    id, children:[], buttons:new Map(), dataset:{}, hidden:false, value:'', textContent:'',
    toggleAttribute(){}, tabIndex:0, classList:{ add(){}, remove(){}, toggle(){}, contains(){return false;} },
    attrs:new Map(), setAttribute(k,v){this.attrs.set(k,String(v));}, getAttribute(k){return this.attrs.get(k)??null;},
    addEventListener(type, fn) { listeners.set(this.id+':'+type,fn); },
    after(){}, append(child){this.children.push(child);}, querySelector(){return node('anonymous');},
    querySelectorAll(){return [];}, insertAdjacentHTML(_pos,html){this.innerHTML += html;}
  });
  const element = (id) => {
    if(!nodes.has(id)) nodes.set(id,node(id));
    return nodes.get(id);
  };
  const grid = element('memoGrid'), tagList = element('tagRailList'), tagRail = element('tagRail');
  let tagHtml = '';
  Object.defineProperty(tagList,'innerHTML',{get(){return tagHtml;},set(raw){
    tagHtml=String(raw); tagList.buttons.clear();
    for(const m of tagHtml.matchAll(/<button[^>]*aria-pressed="(true|false)" data-filter-tag="([^"]+)"/g)){
      const b=node(m[2]);b.dataset.filterTag=m[2];b.setAttribute('aria-pressed',m[1]);tagList.buttons.set(m[2],b);
    }
    tagList.children=Array.from(tagList.buttons.values());
  }});
  tagList.querySelector = selector => selector==='[data-filter-tag=ARCHIVED]' ? tagList.buttons.get('ARCHIVED') : null;
  tagRail.querySelectorAll = selector => selector==='[aria-pressed]' ? [
    ...tagList.buttons.values(),element('openTags'),element('todoFilter')
  ] : [];
  grid.querySelectorAll = (selector) => selector==='article' ? Array.from((grid.innerHTML||'')
    .matchAll(/<article[^>]*data-note-id="([^"]+)">([\s\S]*?)<\/article>/g),m=>({ ...node(m[1]),dataset:{noteId:m[1]},html:m[2] })) : [];
  const document = { getElementById:element, createElement:node, querySelectorAll:()=>[], addEventListener(){} };
  const context = vm.createContext({ document, window:{ getSelection:()=>({isCollapsed:true}) }, innerHeight:800,URL, console, IntersectionObserver:class{observe(){} disconnect(){} unobserve(){}} });
  let memo;
  const n = () => {};
  const fakes = {
    'app/store.js':{ data:{notes,links:[]},state,networks:[],viewPrefs:{showNav:false},commitData(){throw Error('a filter must not write records');} },
    'vendor/codemirror.js':{ WidgetType:class{} },
    'features/notes/editor.js':{ bindNoteEditor:n, parkEditor:n, openNoteEditor(){throw Error('a tag must not open editor');} },
    'ui/sheet.js':{ refresh(){memo.renderMemoGrid();}, sheet:n, button:n },
    'platform/records.js':{ settled:()=>Promise.resolve() },
    'platform/clipboard.js':{ copyText:n },
    'platform/icons.js':{ TONES:['blue'] },
    'ui/edit-mode.js':{ setEditing:n,bindItemEditing:n },
    'ui/confirm-delete.js':{ confirmDelete:n },
    'features/settings/trash.js':{ recycle:n },
    'features/navigation/board.js':{ renderUrlGrid:n },
    'features/navigation/link-editor.js':{ openLinkDialog:n },
    'features/notes/highlight.js':{ highlight:()=>({ lang:null, tokens:[] }),codeHTML:s=>s }
  };
  const modules = new Map();
  function load(name) {
    if(modules.has(name)) return modules.get(name);
    const values=fakes[name];
    const mod=values?new vm.SyntheticModule(Object.keys(values),function(){
      for(const [key,value] of Object.entries(values)) this.setExport(key,value);
    },{context,identifier:name}):new vm.SourceTextModule(readFileSync(path.join(web,name),'utf8'),{context,identifier:name});
    modules.set(name,mod);return mod;
  }
  const main=load('features/notes/notebook.js');
  await main.link((s,m)=>load(path.posix.normalize(path.posix.join(path.posix.dirname(m.identifier),s))));
  await main.evaluate();
  memo=main.namespace;
  const tags=load('features/notes/tags.js').namespace;
  tags.renderTagRail();memo.bindNotebook();tags.bindTags(memo.renderMemoGrid,n);memo.renderMemoGrid();
  function cards(){return grid.querySelectorAll('article');}
  function read(){return {
    ids:cards().map(card=>card.dataset.noteId), mode:state.todoOnly, tag:state.activeTag, query:state.searchQuery,
    heading:element('filterHeading').textContent, todoPressed:element('todoFilter').getAttribute('aria-pressed')
  };}
  function todo(){element('todoFilter').onclick();}
  function side(key){
    const button=tagList.buttons.get(key);
    assert(button,'expected rendered sidebar tag '+key);
    tagRail.onclick({target:{closest:s=>s==='[data-filter-tag]'?button:null}});
  }
  async function card(id,key){
    const c=cards().find(card=>card.dataset.noteId===id);
    assert(c,'expected real rendered note '+id);
    assert(c.html.includes('data-filter-tag="'+key+'"'),'expected real rendered #'+key);
    const tag={dataset:{filterTag:key}};
    await grid.onclick({target:{dataset:{},matches:()=>false,closest:s=>s==='article'?c:s==='[data-filter-tag]'?tag:null}});
  }
  return {read,todo,side,card,setSearch(q){state.searchQuery=q;memo.renderMemoGrid();},renderedSide:key=>tagList.buttons.get(key)};
}

test('to-do card tag and real sidebar tag open the same full active note set', async () => {
  const a=await fixture(), b=await fixture();
  for(const f of [a,b]) {
    f.todo();assert.deepEqual(f.read().ids,['work-open','other-open','untagged-open']);
    assert.equal(f.read().heading,'待办');
  }
  await a.card('work-open','工作');b.side('工作');
  assert.deepEqual(a.read(),b.read());
  assert.deepEqual(a.read().ids,['work-open','work-done','work-note']);
  assert.equal(a.read().heading,'#工作');assert.equal(a.read().todoPressed,'false');
  assert.equal(a.renderedSide('工作').getAttribute('aria-pressed'),'true');
});
test('literal #ALL and untagged card keys preserve the established view-key distinctions',async()=>{
  const f=await fixture();f.todo();await f.card('work-open','#ALL');
  assert.deepEqual(f.read().ids,['work-open','work-done']);assert.equal(f.read().heading,'#ALL');
  f.todo();await f.card('untagged-open',':untagged');
  assert.deepEqual(f.read().ids,['untagged-open','untagged-done']);assert.equal(f.read().heading,'未分类');
});
test('explicit to-do, existing search and ordinary sidebar archive/pin filters still work',async()=>{
  const f=await fixture();f.setSearch('海报');f.todo();
  assert.deepEqual(f.read().ids,['work-open']);
  await f.card('work-open','工作');
  assert.deepEqual(f.read().ids,['work-open','work-done']);assert.equal(f.read().query,'海报');
  f.todo();assert.equal(f.read().mode,true);assert.deepEqual(f.read().ids,['work-open']);
  f.todo();assert.equal(f.read().mode,false);
  f.setSearch('');f.side('PINNED');assert.deepEqual(f.read().ids,['work-open']);
  f.side('ARCHIVED');assert.deepEqual(f.read().ids,['work-archived']);
});

test('clicking a tag after Chinese URL punctuation or within inline styles keeps its own note in the results',async()=>{
  const group=[
    ['url','参考 https://example.org/a#section，#项目',false,false],
    ['named','参考 [资料](https://example.org/a#section)，#项目',false,false],
    ['styled','记录 **#项目** 中的开支',false,false],
    ['plain','#项目 通常标签',false,false],
  ];
  const f=await fixture(group);
  for(const id of ['url','named','styled']) {
    await f.card(id,'项目');assert.equal(f.read().tag,'项目');
    assert.deepEqual(f.read().ids,group.map(([id])=>id));
  }
});
