'use strict';
// Run with node --experimental-vm-modules --test tests/multiline_and_archive.cjs.
// Actual toolbar/copy handlers and card renderer; only their UI and storage ports are synthetic.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const vm = require('node:vm');
const web = path.resolve(process.env.NAV_NOTES_WEB || path.join(__dirname,'../web'));
async function fixture() {
  const nodes = new Map(), copied = [];
  function node() {
    const children = new Map();
    return {children:[], dataset:{}, value:'', innerHTML:'', style:{},
      classList:{toggle(){}, add(){}}, setAttribute(){}, select(){}, focus(){}, showModal(){}, close(){}, addEventListener(){},
      append(e){this.children.push(e);}, querySelectorAll(){return [];},
      querySelector(k){if(!children.has(k))children.set(k,node());return children.get(k);}
    };
  }
  const get = id => {if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  const document = {createElement:node, getElementById:get, addEventListener(){}};
  const context = vm.createContext({document, window:{}, navigator:{platform:'Linux'}, URL, console});
  const cm = await import(pathToFileURL(path.join(web,'vendor/codemirror.js')));
  const editors = new WeakMap(), data = {notes:[], links:[]}, prefs = {showNotes:true,showNav:false};
  const noop = () => {};
  const ports = {
    'app/store.js':{data, viewPrefs:prefs, state:{}, networks:[], ensureNotes:async()=>true},
    'platform/records.js':{needsNotes:()=>false}, 'platform/brands.js':{shortcutMark:noop},
    'app/layout.js':{focusMemo:noop}, 'platform/clipboard.js':{copyText:text=>copied.push(text)},
    'ui/sheet.js':{sheet:noop,button:noop}, 'vendor/codemirror.js':{WidgetType:cm.WidgetType},
    'features/navigation/links.js':{safeUrl:s=>s, resolveLink:noop,displayHost:noop},
    'features/notes/highlight.js':{highlight:()=>({tokens:[]}),codeHTML:s=>s},
    'features/notes/live-markdown.js':{editorFor:el=>editors.get(el),focusText:noop,mountEditor:node}
  };
  const cache = new Map();
  function load(p) {
    if (cache.has(p)) return cache.get(p);
    const values=ports[p], opt={context,identifier:p};
    const mod=values?new vm.SyntheticModule(Object.keys(values), function(){
      for(const [key,val] of Object.entries(values))this.setExport(key,val);
    },opt):new vm.SourceTextModule(readFileSync(path.join(web,p),'utf8'),opt);
    cache.set(p,mod);return mod;
  }
  async function module(p) {
    const m=load(p);
    if(m.status==='unlinked')await m.link((s,r)=>load(path.posix.normalize(path.posix.join(path.posix.dirname(r.identifier),s))));
    if(m.status!=='evaluated')await m.evaluate();
    return m.namespace;
  }
  async function edit(text,from=0,to=text.length) {
    const form=node(), input={...node(),form};
    let state=cm.EditorState.create({doc:text,selection:{anchor:from,head:to},extensions:[cm.history()]});
    const sync=()=>{input.value=state.doc.toString();input.selectionStart=state.selection.main.from;input.selectionEnd=state.selection.main.to;};
    const dispatch=tr=>{state=tr.state;sync();};
    const view={get state(){return state;},dispatch};
    editors.set(input,{
      replace(a,b,t,l,r,changes){dispatch(state.update({changes:changes ?? {from:a,to:b,insert:t},selection:{anchor:a+l,head:a+r},userEvent:'input.format'}));},
      history:op=>(op==='undo'?cm.undo:cm.redo)(view)
    });
    sync();(await module('features/notes/insert.js')).bindInsertTools(input);
    const bar=form.querySelector('.format-bar');
    const click=key=>bar.onclick({target:{closest:()=>({dataset:{insert:key},hasAttribute:()=>false})}});
    const paste=t=>{const {from,to}=state.selection.main;dispatch(state.update({changes:{from,to,insert:t},selection:{anchor:from+t.length},userEvent:'input.paste'}));};
    const select=(from,to)=>dispatch(state.update({selection:{anchor:from,head:to}}));
    return {input,click,paste,select};
  }
  return {edit,module,data,prefs,get,copied};
}

for(const [style,mark,tag] of [['bold','**','strong'],['italic','*','em'],['strike','~~','s'],['highlight','==','mark']]) {
  test(style+' maps each selected text line, preserves Markdown prefixes, undo/redo and toggle',async()=>{
    const f=await fixture(), {renderNoteBody}=await f.module('features/notes/commands.js');
    const text='#例会 ## 进度\n\n- 计划  \n- [ ] 周报\n2. 预算\n> 备注';
    const expected='#例会 ## '+mark+'进度'+mark+'\n\n- '+mark+'计划'+mark+'  \n- [ ] '+mark+'周报'+mark+'\n2. '+mark+'预算'+mark+'\n> '+mark+'备注'+mark;
    const e=await f.edit(text);e.click(style);assert.equal(e.input.value,expected);
    const html=renderNoteBody(e.input.value.slice('#例会 '.length));
    assert.equal(html.split('<'+tag+'>').length-1,5);assert.match(html,/data-task-line=/);
    assert.match(html,/<h3>/);assert.match(html,/<blockquote>/);assert.match(html,/class="md-item"/);
    e.click('undo');assert.equal(e.input.value,text);e.click('redo');assert.equal(e.input.value,expected);
    e.click(style);assert.equal(e.input.value,text);
    const single=await f.edit('周报');single.click(style);assert.equal(single.input.value,mark+'周报'+mark);single.click(style);assert.equal(single.input.value,'周报');
  });
}
test('mixed styles within a selected line do not leak literal markers; partial removal keeps unselected text styled',async()=>{
  const f=await fixture(), {renderNoteBody}=await f.module('features/notes/commands.js');
  for(const [style,mark,tag] of [['bold','**','strong'],['italic','*','em'],['strike','~~','s'],['highlight','==','mark']]){
    const e=await f.edit(mark+'周一'+mark+'上午\n周二');
    e.click(style);
    const html=renderNoteBody(e.input.value);
    assert.match(html,new RegExp('<'+tag+'>周一</'+tag+'><'+tag+'>上午</'+tag+'>'));
    assert.match(html,new RegExp('<'+tag+'>周二</'+tag+'>'));
    e.click(style);assert.equal(e.input.value,'周一上午\n周二');
    const text=mark+'左右'+mark+'\n'+mark+'上下'+mark;
    const a=await f.edit(text,mark.length+1,text.length-mark.length-1);
    a.click(style);assert.equal(a.input.value,mark+'左'+mark+'右\n上'+mark+'下'+mark);
    a.click(style);assert.equal(renderNoteBody(a.input.value).replace(/<[^>]*>/g,''),'左右上下');
  }
});
test('ordinary multi-line paste is unchanged; explicit clear on a formatted paragraph restores both lines',async()=>{
  const f=await fixture(), e=await f.edit('');e.paste('记录一\n记录二');
  assert.equal(e.input.value,'记录一\n记录二');e.select(0,e.input.value.length);
  e.click('bold');e.click('clear');assert.equal(e.input.value,'记录一\n记录二');
});
test('partial, mixed or wholly blank selections; code, attachment and table syntax survive',async()=>{
  const f=await fixture(), a=await f.edit('前保留甲\n乙后保留',3,6);a.click('bold');
  assert.equal(a.input.value,'前保留**甲**\n**乙**后保留');a.click('bold');assert.equal(a.input.value,'前保留甲\n乙后保留');
  const b=await f.edit('**甲**\n乙');b.click('bold');assert.equal(b.input.value,'**甲**\n**乙**');
  const live=await f.edit('**甲**\n**乙**',2,9);live.click('bold');assert.equal(live.input.value,'甲\n乙');
  const mixed='甲\n§§§\n- [ ] 代码\n§§§\n![图](attachment://'+ 'a'.repeat(64)+')\n| 标题 |\n| --- |\n| 值 |\n---\n尾';
  const literal=mixed.replaceAll('§','\u0060'), c=await f.edit(literal);c.click('highlight');assert.equal(c.input.value,literal.replace('甲','==甲==').replace('尾','==尾=='));
  const blank=await f.edit('   \n\t\n');blank.click('strike');assert.equal(blank.input.value,'   \n\t\n');
});

test('archive always copies whole notes; command results stay snippets, active/hidden scopes stay private',async()=>{
  const f=await fixture(), archived='#归档 项目清单\n先备份附件\nnpm test\n发布后复查 A & B "完成"', active='本周计划\nnpm run test\n结束';
  f.data.notes.push({id:'archived',content:archived,archived:true},{id:'active',content:active});
  await (await f.module('features/search/palette.js')).bindPalette()();
  const dialog=f.get('overlays').children.at(-1), input=dialog.querySelector('input');
  const click=dataset=>dialog.onclick({target:{closest:()=>({dataset,matches:()=>false})}});
  const decode=s=>s.replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&amp;','&');
  const rows=(scope,q)=>{
    input.value=q;click({scope});const html=f.get('matches').innerHTML;
    return [...html.matchAll(/class="jump-note" data-note-jump="([^"]+)">([\s\S]*?)<\/button><button [^>]*data-copy="([^"]+)"/g)].map(m=>{
      const text=decode(m[3]);click({copy:text});assert.equal(f.copied.at(-1),text);
      return {id:m[1],text,snippet:m[2].includes('<code>')};
    });
  };
  for(const q of ['','npm','发布'])assert.deepEqual(rows('archive',q),[{id:'archived',text:archived,snippet:false}]);
  assert.deepEqual(rows('commands','npm'),[{id:'active',text:'npm run test',snippet:true}]);
  assert.deepEqual(rows('notes','npm'),[{id:'active',text:active,snippet:false}]);
  assert.deepEqual(rows('all','npm'),[{id:'active',text:active,snippet:false},{id:'active',text:'npm run test',snippet:true}]);
  assert.deepEqual(rows('archive','本周'),[]);f.prefs.showNotes=false;assert.deepEqual(rows('archive',''),[]);
});

test('converting a mixed checklist preserves completed rows; a uniformly formatted selection removes the format',async()=>{
  const f=await fixture(), {renderNoteBody}=await f.module('features/notes/commands.js');
  const initial='- [x] 买米\n- [ ] 买菜\n买盐\n- [X] 买糖';
  const e=await f.edit(initial); e.click('task');
  const expected='- [x] 买米\n- [ ] 买菜\n- [ ] 买盐\n- [X] 买糖';
  assert.equal(e.input.value,expected);assert.equal((renderNoteBody(expected).match(/ checked/g)||[]).length,2);
  e.click('undo');assert.equal(e.input.value,initial);
  e.click('redo');assert.equal(e.input.value,expected);
  e.click('task');assert.equal(e.input.value,'买米\n买菜\n买盐\n买糖');
  const whole=await f.edit('- [x] 甲\n- [X] 乙');whole.click('task');assert.equal(whole.input.value,'甲\n乙');
});
test('bold and italic compose on the same selection in either order, and can be removed independently',async()=>{
  const f=await fixture(), {renderNoteBody}=await f.module('features/notes/commands.js');
  for(const [first,mark,second,other] of [['bold','**','italic','*'],['italic','*','bold','**']]){
    const e=await f.edit('明天开会');e.click(first);e.click(second);
    assert.equal(e.input.value,'***明天开会***');
    assert.match(renderNoteBody(e.input.value),/<strong><em>明天开会<\/em><\/strong>/);
    e.click('undo');assert.equal(e.input.value,mark+'明天开会'+mark);
    e.click('redo');assert.equal(e.input.value,'***明天开会***');
    assert.equal(e.input.value.slice(e.input.selectionStart,e.input.selectionEnd),'明天开会');
    e.click(first);assert.equal(e.input.value,other+'明天开会'+other);
    e.click(second);assert.equal(e.input.value,'明天开会');
    const r=await f.edit('***甲***');r.click(first);assert.equal(r.input.value,other+'甲'+other);
    const lines=await f.edit('昨天\n今天');lines.click(first);lines.click(second);
    assert.equal(lines.input.value,'***昨天***\n***今天***');
    assert.equal((renderNoteBody(lines.input.value).match(/<strong><em>/g)||[]).length,2);
    lines.click(first);assert.equal(lines.input.value,other+'昨天'+other+'\n'+other+'今天'+other);
  }
});
test('tag indexing keeps the same offsets as formatted text and the saved card; URLs and code stay literal',async()=>{
  const f=await fixture(), {parseTags,changeTag}=await f.module('features/notes/syntax.js');
  const {renderNoteBody}=await f.module('features/notes/commands.js');
  for(const style of ['bold','italic','strike','highlight']){
    const text='周报记录： #差旅 支出',i=text.indexOf('#'),e=await f.edit(text,i,i+3);e.click(style);
    assert.deepEqual(Array.from(parseTags(e.input.value)),['差旅']);
    assert.match(renderNoteBody(e.input.value),/data-filter-tag="差旅"/);
    assert.equal(changeTag(e.input.value,'差旅','工作'),e.input.value.replace('#差旅','#工作'));
  }
  for(const link of ['https://example.org/guide#section','[资料](https://example.org/guide#section)','[资料](<https://example.org/路径，保留#section>)']){
    const text='参考 '+link+'，#项目';
    assert.deepEqual(Array.from(parseTags(text)),['项目']);
    assert.equal(changeTag(text,'项目','工作'),'参考 '+link+'，#工作');
    assert.match(renderNoteBody(text),/data-filter-tag="项目"/);
    assert.doesNotMatch(renderNoteBody(text),/data-filter-tag="section"/);
  }
  for(const text of ['https://example.org/#工作','`echo #工作`','```sh\necho #工作\n```','docker logs web #工作'])
    assert.deepEqual(Array.from(parseTags(text)),[]);
});

test('emphasising only the middle of a formatted word retains both untouched sides and works after redo',async()=>{
  const f=await fixture(), {renderNoteBody}=await f.module('features/notes/commands.js');
  const a=await f.edit('**甲乙丙丁**',3,5);a.click('italic');
  assert.match(renderNoteBody(a.input.value),/<strong>甲<\/strong><strong><em>乙丙<\/em><\/strong><strong>丁<\/strong>/);
  a.click('undo');assert.equal(a.input.value,'**甲乙丙丁**');
  a.click('redo');assert.match(renderNoteBody(a.input.value),/<em>乙丙<\/em>/);
});
