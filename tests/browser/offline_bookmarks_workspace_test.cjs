'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const domain = require('../../static/js/offline-bookmark-domain.js');
const source = readFileSync(require.resolve('../../static/js/offline-bookmarks-workspace.js'), 'utf8');

const tick = () => new Promise(r => setImmediate(r));
function deferred() {
  let release;
  const promise = new Promise(r => { release = r; });
  return {promise,release};
}
class Element {
  constructor(name) {
    this.name = name;
    this.children = [];
    this.dataset = {};
    this.attrs = {};
    this.style = {};
    this.value = this.text = '';
  }
  setAttribute(k,v) {this.attrs[k] = v;}
  append(e) {this.children.push(e);e.parentNode = this;}
  before(e) {
    const list = this.parentNode.children;
    list.splice(list.indexOf(this),0,e);
    e.parentNode = this.parentNode;
  }
  focus() {this.focused=true;}
  replaceChildren() { this.text = '';for (const el of this.children) el.parentNode = null; this.children = []; }
  set textContent(v) { this.replaceChildren();this.text = v; }
  get textContent() { return this.text + this.children.map(e => e.textContent).join(''); }
  set innerHTML(_) { throw Error('Never use innerHTML for bookmark text'); }
  all() {return [this,...this.children.flatMap(e => e.all())];}
}
function fixture() {
  const owner = {member_id:1,epoch:'A'};
  const time = '2026-12-15T00:00:00Z';
  const original = {...owner,key:'k',revision:'1',bookmark_id:31,version:4,create_time:time,modify_time:time,
    url:'https://EXAMPLE.org/A?test=1#哈',title:'<b>书签</b>',description:'看资料',labels:['收藏'],is_pinned:false};
  const state = {owner,prepared:false,pending:0,blocked:0,status:'offline',rows:[original]};
  const body = new Element('body'), work = new Element('section');
  work.id='bs-work'; work.textContent='unchanged';
  body.dataset.localState='ready';
  body.append(work);
  const calls = [], events = {};
  const doc = {body,hidden:false,getElementById:id=>body.all().find(e=>e.id===id),
    createElement:name=>new Element(name),addEventListener(name,fn){events[name]=fn;}};
  const store = {
    read:async()=>{
      const result={...state,...owner};
      if (state.wait) await state.wait;
      return result;
    },
    save:async(op,row)=>{
      calls.push({op,row});
      if (state.hold) await state.hold;
      if (state.error) throw Error('internal-private-url');
      // Real adapter, including the store's validation stand-ins for unsent creations.
      const base = row ? {...row,bookmark_id:row.bookmark_id||1,version:row.version||1} : null;
      const wire=domain.prepare(owner,{...op,op_id:'mock'},base).op;
      const next = {...owner,labels:[],bookmark_id:0,version:0,create_time:time,modify_time:time,...row,
        ...wire,key:row?.key||'new',revision:String(calls.length+1),pending:true};
      state.rows=row?state.rows.map(r=>r.key===row.key?next:r):[next,...state.rows];
      state.pending=1;
      events.refresh();
      return next;
    },
    resolve:async(row,choice)=>{calls.push({row,choice});},
    subscribe(fn){events.refresh=fn;return ()=>{delete events.refresh;};},
    close(){events.closed=true;},
    sync:async()=>{calls.push('sync');}
  };
  const scope = {
    document:doc,BookStarkBookmarkDomain:domain,navigator:{onLine:false},
    BookStarkLocal:{ready:Promise.resolve(1),active:async()=>state.owner},
    BookStarkResourceStore:{open:async(kind,adapter,who)=>{
      assert.equal(kind,'bookmarks');assert.equal(adapter,domain);assert.equal(who,owner);return store;
    }},
    addEventListener(name,fn){events[name]=fn;},
    MutationObserver:class {constructor(fn){events.changed=fn;}observe(){}}
  };
  vm.runInNewContext(source,scope);
  const $ = id => doc.getElementById('bs-bookmark-'+id);
  const submit = (id='create') => $(id).onsubmit({preventDefault(){}});
  const control = (key,action) => $('list').children.find(v=>v.dataset.key===key).all()
    .find(n=>action==='pin'?n.attrs['aria-pressed']!==undefined:n.dataset.edit===action);
  return {scope,state,events,calls,$,control,submit,work,doc,original};
}

test('private metadata only: local search, safe links exclusively online and no per-query requests',async()=>{
  const {scope,state,events,calls,$,work,original}=fixture();
  await tick();
  assert.equal(work.textContent,'unchanged');
  assert.equal($('panel').hidden,false);
  assert.match($('coverage').textContent,/尚未完成.*不含网页正文/);
  assert.equal($('status').dataset.state,'offline');
  assert.equal($('status').hidden,true);
  assert.match($('list').textContent,/<b>书签<\/b>/);
  assert(!$('list').all().some(n=>['a','b','img'].includes(n.name)));
  for(const keyword of ['missing','看资料','收藏','EXAMPLE','书签']){
    $('search').value=keyword;$('search').oninput();
    assert.equal($('list').children.length,keyword==='missing'?0:1);
  }
  state.prepared=true;state.status='synced';scope.navigator.onLine=true;events.online();await events.refresh();
  const link=$('list').all().find(n=>n.name==='a');
  assert.equal(link.href,original.url);
  assert.equal(link.rel,'noopener noreferrer');
  assert.equal(link.referrerPolicy,'no-referrer');
  assert.doesNotMatch($('status').textContent,/已同步/);
  scope.navigator.onLine=false;events.offline();
  let prevented=false;
  link.onclick({preventDefault(){prevented=true;}});
  assert(prevented);assert(!$('list').all().some(n=>n.name==='a'));
  state.rows=[{...original,revision:'3',url:'javascript:alert(1)'}];
  scope.navigator.onLine=true;await events.refresh();
  assert(!$('list').all().some(n=>n.name==='a'));
  assert.deepEqual(calls,['sync']);
});

test('new links preserve the exact URL; pending saves keep newer input and pin uses explicit assignment',async()=>{
  const {state,submit,control,calls,$}=fixture();await tick();
  const hold=deferred();state.hold=hold.promise;
  $('title').value='文章';$('description').value='备注';$('url').value='http://ExAmple.net/a?B=1#X';
  const pending=submit();await submit();await tick();
  assert.equal(calls.length,2);assert($('add').disabled);assert.equal($('status').dataset.state,'writing');
  $('description').value='新备注';hold.release();await pending;
  assert.equal($('description').value,'新备注');
  assert.equal($('status').dataset.state,'pending');
  assert.equal($('status').hidden,false);
  assert.equal(calls[1].op.url,'http://ExAmple.net/a?B=1#X');
  assert.equal(calls[1].op.is_pinned,false);
  for(const desired of [true,false]){
    const btn=control('new','pin');
    await btn.onclick();
    assert.equal(calls.at(-1).op.kind,'set_pinned');
    assert.equal(calls.at(-1).op.is_pinned,desired);
    assert.equal(control('new','pin').attrs['aria-pressed'],String(desired));
    await btn.onclick();
  }
  assert.equal(calls.length,4);
});

test('metadata edits survive refresh without mixing operations; same-field changes require review',async()=>{
  const {events,state,submit,control,calls,$}=fixture();await tick();
  control('k','title').onclick();$('draft').value='新版';
  state.rows=[{...state.rows[0],description:'另一处说明',revision:'b'}];
  await events.refresh();
  assert.equal($('draft').value,'新版');
  control('k','description').onclick();assert.equal($('draft').value,'新版');
  await submit('editor');
  assert.deepEqual({...calls.at(-1).op},{kind:'title',title:'新版'});
  assert.equal(calls.at(-1).row.revision,'b');
  control('k','description').onclick();$('draft').value='';
  await submit('editor');
  assert.deepEqual({...calls.at(-1).op},{kind:'description',description:''});
  control('k','description').onclick();$('draft').value='保留我的输入';
  state.rows=[{...state.rows[0],description:'另一处新说明',revision:'c'}];
  await events.refresh();await submit('editor');
  assert.equal(calls.length,3);
  assert.equal($('draft').value,'保留我的输入');
  assert.equal($('status').dataset.state,'error');
  $('cancel').onclick();assert($('editor').hidden);
});

test('bad address, size limit or storage failure never clear the form or leak internal errors',async()=>{
  const {state,submit,$}=fixture();await tick();
  $('title').value='资料';
  for(const value of ['javascript:foo','https://user:pw@example.org','/relative','https://']){
    $('url').value=value;await submit();
    assert.equal($('url').value,value);
    assert.equal($('status').dataset.state,'error');
  }
  $('url').value='https://test.invalid/';$('title').value='测'.repeat(180);
  await submit();assert.match($('status').textContent,/500/);
  $('title').value='文章';state.error=true;
  await submit();assert.equal($('title').value,'文章');
  assert.doesNotMatch($('panel').textContent,/internal-private-url/);
  assert.equal($('status').dataset.state,'error');
});

test('duplicate URLs stay local; only explicit choices on a genuine version conflict',async()=>{
  const {state,submit,events,calls,$,original}=fixture();await tick();
  $('url').value=original.url;$('title').value='草稿';await submit();
  assert.equal(calls.length,1);assert.equal($('title').value,'草稿');
  assert.match($('status').textContent,/未覆盖/);
  state.blocked=1;state.rows=[{...original,revision:'d',blocked:'duplicate_url',current:null}];
  await events.refresh();
  assert.match($('list').textContent,/未覆盖/);
  assert(!$('list').all().some(el=>el.name==='button'));
  state.rows=[{...original,blocked:'version_conflict',revision:'e',current:{...original,version:5,title:'线上标题'}}];
  await events.refresh();
  assert.match($('list').textContent,/线上标题/);
  assert.equal(calls.length,1);
  await $('list').all().find(el=>el.dataset.choice==='local').onclick();
  assert.equal(calls.at(-1).choice,'local');
  state.rows=[{...state.rows[0],revision:'f',current:{...original,version:6,url:'https://other.test/'}}];
  await events.refresh();
  assert(!$('list').all().some(el=>el.dataset.choice==='local'));
});

test('lock clears rendered account and drafts synchronously, ignoring late reads and stale actions',async()=>{
  const {state,events,calls,$,control}=fixture();await tick();
  control('k','description').onclick();$('draft').value='私密草稿';
  const pin=control('k','pin');
  $('title').value='私密信息';$('search').value='内容';
  const hold=deferred();state.wait=hold.promise;
  const late=events.refresh();
  events['bs:local-change']({detail:{state:'locked'}});
  assert($('panel').hidden);assert(events.closed);
  for(const id of ['title','url','description','search','draft'])assert.equal($(id).value,'');
  assert.equal($('list').textContent,'');assert.equal($('context').textContent,'');
  hold.release();await late;await pin.onclick();
  assert.equal($('list').children.length,0);assert.deepEqual(calls,['sync']);
});

test('restoring after an epoch switch or receiving a mixed-owner/private stream never reveals old content',async()=>{
  for(const mode of ['epoch','mixed','public']){
    const {state,events,doc,$,original}=fixture();await tick();
    doc.hidden=true;events.visibilitychange();assert($('panel').hidden);
    if(mode==='epoch')state.owner={...state.owner,epoch:'B'};
    if(mode==='mixed')state.rows=[{...original,current:{...original,member_id:2}}];
    if(mode==='public')state.rows=[{...original,is_public:true}];
    doc.hidden=false;await events.visibilitychange();
    assert($('panel').hidden);assert(events.closed);
    assert.equal($('list').textContent,'');
  }
});
