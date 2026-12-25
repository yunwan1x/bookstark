'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const domain = require('../../static/js/offline-task-domain.js');
const source = readFileSync(require.resolve('../../static/js/offline-items-workspace.js'), 'utf8');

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
  replaceChildren() { for (const el of this.children) el.parentNode = null; this.children = []; }
  set textContent(v) { this.text = v;this.replaceChildren(); }
  get textContent() { return this.text + this.children.map(e => e.textContent).join(''); }
  set innerHTML(_) { throw Error('Never use innerHTML for task text'); }
  all() {return [this,...this.children.flatMap(e => e.all())];}
}
function fixture() {
  const owner = {member_id:1, epoch:'before'};
  const state = {owner, prepared:false,pending:0,blocked:0,status:'offline',
    rows:[{key:'1',...owner,revision:'r1',done:false,due_date:'2028-04-22',content:'<test> 吃饭'}]};
  const body = new Element('body'), work = new Element('section');
  work.id = 'bs-work';
  work.textContent = 'unchanged';
  body.dataset.localState = 'ready';
  body.append(work);
  const calls = [], events = {};
  const doc = {body, getElementById:id=>body.all().find(e=>e.id===id), createElement:name=>new Element(name)};
  const store = {
    read:async()=> { if(state.wait) await state.wait;return {...state,...owner}; },
    save:async(op,row)=>{ calls.push({op,row}); if(state.hold)await state.hold;if(state.error)throw Error('private-draft');
      const next = {...owner,...row,...op,key:row?.key || '2',revision:'r2',pending:true};
      state.rows = row ? state.rows.map(r=>r.key===row.key?next:r) : [next,...state.rows];
      state.pending=1;
    },
    resolve:async(row,choice)=>{ calls.push({choice,row}); },
    subscribe(fn) { events.refresh = fn; return () => { delete events.refresh; }; },
    close(){ events.closed = true; },
    sync:async()=>{calls.push('sync');}
  };
  const scope = {document:doc, BookStarkTaskDomain:domain, navigator:{onLine:false},
    BookStarkLocal:{ready:Promise.resolve(1),active:async()=>state.owner},
    BookStarkResourceStore:{open:async(kind,adapter,who)=>{
      assert.equal(kind,'tasks');assert.equal(domain,adapter);assert.equal(who,owner);return store;
    }},
    addEventListener(name,fn) {events[name] = fn;},
    MutationObserver:class { constructor(fn){events.changed=fn;} observe(){} }
  };
  vm.runInNewContext(source,scope);
  const $ = id=>doc.getElementById('bs-task-'+id);
  const submit = () => $('content').parentNode.onsubmit({preventDefault(){}});
  const control = (key,type) => $('list').children.find(e => e.dataset.key === key).all().find(e=>e.type === type);
  return {scope,state,events,calls,$,control,submit,work};
}

test('independent area, partial coverage, local search and no requests triggered by typing',async()=>{
  const {state,events,calls,$,work}=fixture();
  await tick();
  assert.equal(work.textContent,'unchanged');
  assert.equal($('panel').hidden,false);
  assert.equal($('status').dataset.state,'offline');
  assert.equal($('status').hidden,true);
  assert.match($('coverage').textContent,/尚未完成/);
  assert.equal($('list').children.length,1);
  assert.match($('list').textContent,/<test>/);
  assert.equal($('list').all().some(e=>e.name==='test'),false);
  $('search').value='different';$('search').oninput();
  assert.match($('list').textContent,/没有匹配/);
  $('search').value='吃饭';$('search').oninput();
  assert.match($('list').textContent,/吃饭/);
  state.prepared=true;state.status='synced';
  await events.refresh();
  assert.match($('coverage').textContent,/不含子任务/);
  assert.doesNotMatch($('status').textContent,/已同步/);
  assert.deepEqual(calls,['sync']);
});

test('create is single-flight, retains newer input, explicit done and date assignments persist',async()=>{
  const {state,calls,$,control,submit}=fixture();await tick();
  const hold=deferred();state.hold=hold.promise;
  $('content').value='周末';$('date').value='2028-02-29';
  const pending=submit();
  await submit();await tick();
  assert.equal(calls.length,2);
  assert.equal($('status').dataset.state,'writing');
  assert.equal($('add').disabled,true);
  $('content').value='下一件';
  hold.release();
  await pending;
  assert.equal($('content').value,'下一件');
  assert.equal($('status').dataset.state,'pending');
  assert.equal($('status').hidden,false);
  assert.equal(calls[1].op.due_date,'2028-02-29');
  assert.equal(calls[1].op.done,false);
  for (const desired of [true,false]) {
    const done=control('2','checkbox');done.checked=desired;await done.onchange();
    assert.equal(calls.at(-1).op.kind,'set_done');assert.equal(calls.at(-1).op.done,desired);
    assert.equal(control('2','checkbox').checked,desired);
  }
  const date=control('2','date');date.value='2028-03-01';await date.onchange();
  assert.equal(calls.at(-1).op.kind,'due_date');
  assert.equal(calls.at(-1).op.due_date,'2028-03-01');
  assert.equal(control('2','date').value,'2028-03-01');
  date.value='2028-01-01';await date.onchange();
  assert.equal(calls.length,5);
});

test('aborted local save does not clear draft or report success; only explicit conflict choice',async()=>{
  const {state,events,calls,$,submit,control}=fixture();await tick();
  state.error=true;$('content').value='draft';
  await submit();
  assert.equal($('content').value,'draft');
  assert.equal($('status').dataset.state,'error');
  assert.doesNotMatch($('panel').textContent,/private-draft/);
  state.blocked=1;state.rows=[{...state.rows[0], blocked:'version_conflict',
    current:{...state.owner,content:'远端',version:2,done:true,due_date:'2028-05-01'}}];
  await events.refresh();
  assert.equal($('status').dataset.state,'conflict');
  assert.equal(control('1','checkbox').disabled,true);
  assert.match($('list').textContent,/远端/);
  assert.equal(calls.length,2);
  await $('list').all().find(e=>e.dataset.choice==='server').onclick();
  assert.equal(calls.at(-1).choice,'server');
  state.rows=[{...state.rows[0],blocked:'removed'}];
  await events.refresh();
  assert(!$('list').all().some(e=>e.dataset.choice));
});

test('a late read cannot reappear after lock or save after a login epoch change',async()=>{
  const {state,events,calls,$,control}=fixture();await tick();
  const hold = deferred();
  $('content').value='private';$('search').value='draft';state.wait=hold.promise;
  const pending=events.refresh();
  const stale=control('1','checkbox');
  events['bs:local-change']({detail:{state:'locked'}});
  hold.release();await pending;
  assert(events.closed); assert($('panel').hidden);
  assert.equal($('content').value,'');assert.equal($('search').value,'');
  assert.equal($('list').children.length,0);
  stale.checked=true;await stale.onchange();assert.deepEqual(calls,['sync']);
  const other=fixture();await tick();
  other.state.owner={...other.state.owner,epoch:'after'};
  other.$('content').value='new';await other.submit();
  assert(other.$('panel').hidden);
  assert.deepEqual(other.calls,['sync']);
});

test('mismatched row or remote conflict owner closes the entire area',async()=>{
  const {state,events,$}=fixture();await tick();
  state.rows=[{...state.rows[0],current:{member_id:2,content:'other account'}}];
  await events.refresh();
  assert($('panel').hidden);
  assert.equal($('list').textContent,'');
});
