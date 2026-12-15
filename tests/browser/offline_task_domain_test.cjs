'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = require.resolve('../../static/js/offline-task-domain.js');
const {pull, prepare, resolve, receipt, defaultDue} = require(src);
const owner = {member_id:1,epoch:'login-a'};
const time = '2026-12-15T08:00:00.123456789+08:00';
const base = Object.freeze({task_id:5, version:11, content:'示范', done:false, due_date:'2027-01-06',
  complete_time:null, create_time:time, modify_time:time});
const page = {member_id:1, tasks:[base], removed:[2], cursor:17, has_more:false};
const create = {kind:'create', op_id:'create-1', content:' 演示 ', due_date:base.due_date};
const mark = {kind:'set_done', op_id:'mark:1', done:true};
const ack = {member_id:1, op_id:mark.op_id, task_id:5, version:35, replayed:false};
const conflict = changes => ({code:409,reason:'version_conflict',current:{...base, version:23, ...changes}});

test('worker adapter does not require DOM, storage, network or wall time', () => {
  const scope = {};
  vm.runInNewContext(fs.readFileSync(src,'utf8'), scope);
  assert.deepEqual(Object.keys(scope), ['BookStarkTaskDomain']);
  assert.equal(scope.BookStarkTaskDomain.defaultDue('2028-02-22'), '2028-02-29');
  assert.equal(defaultDue('2027-12-29'),'2028-01-05');
  assert.equal(defaultDue('2026-03-06'),'2026-03-13');
  assert.equal(defaultDue('2026-10-30'),'2026-11-06');
  for (const date of ['2027-02-29','2028-04-31','2028-1-1','2028-01-01Z','',null,'9999-12-29'])
    assert.throws(() => defaultDue(date), /task-date/);
});

test('calendar is fixed when authoring; copied payload stays stable after a dropped response', () => {
  const intent = {...create,due_date:defaultDue('2028-02-22')};
  const entry = prepare(owner,intent);
  intent.due_date='2028-09-15';
  assert.deepEqual(entry.op,{member_id:1,op_id:create.op_id,kind:'create',content:'演示',due_date:'2028-02-29',done:false});
  assert.equal(entry.epoch,owner.epoch);
  assert(!Object.hasOwn(entry.op,'epoch'));
  assert.throws(()=>{entry.op.done=true;});
  const persisted = JSON.parse(JSON.stringify(entry));
  const replay = receipt(owner,persisted,{...ack,op_id:create.op_id,replayed:true});
  assert.equal(replay.epoch,owner.epoch);
  assert.equal(replay.task_id,ack.task_id);
  assert.equal(prepare(owner,{...create,done:true}).op.done,true);
});

test('explicit assignment not toggle; select only one field; no stale acknowledgement', () => {
  const entry = prepare(owner,mark,base);
  assert.deepEqual(entry.op,{member_id:1,op_id:mark.op_id,kind:'set_done',task_id:5,base_version:11,done:true});
  assert.equal(receipt(owner,entry,ack).version,35);
  const reset = prepare(owner,{...mark, done:false},base);
  assert.equal(receipt(owner,reset,{...ack,version:11}).version,11);
  for (const bad of [{op_id:'wrong'},{member_id:2},{version:11},{version:10},{task_id:7},{replayed:0}])
    assert.throws(()=>receipt(owner,entry,{...ack,...bad}));
  for (const bad of [{kind:'toggle'},{kind:'__proto__'},{done:1},{done:'true'},{done:null},
    {content:base.content},{op_id:' '},{op_id:'abc#1'},{op_id:'x'.repeat(129)},{task_id:11},{base_version:1}])
    assert.throws(()=>prepare(owner,{...mark,...bad},base));
});

test('normalization rejects invalid writes and retains Unicode without leaking text on error', () => {
  const content = '🎯'.repeat(1000);
  assert.equal(prepare(owner,{...create,content:'\u0085'+content+'\t'}).op.content,content);
  for(const text of [content+'x','\ud800','  ',false,'']) {
    assert.throws(()=>prepare(owner,{...create,content:text}),{message:'task-content'});
  }
  for (const bad of [{due_date:''},{due_date:'2026-02-29'},{due_date:'2028-02-29T00:00:00Z'},
    {done:0},{member_id:2},{epoch:'login-b'},{task_id:5},{extra:'secret'}])
    assert.throws(()=>prepare(owner,{...create,...bad}), /^Error: task-[a-z]+$/);
});

test('pull validates revision order, ownership, cursor, legacy dates and removals', () => {
  const p = pull(owner, {...page,tasks:[{...base,due_date:''}]}, 5);
  assert.equal(p.tasks[0].epoch,owner.epoch);
  assert.equal(p.tasks[0].member_id,1);
  assert.equal(p.tasks[0].due_date,'');
  assert.deepEqual(p.removed,[2]);
  assert.equal(pull(owner,{...page,tasks:[],removed:[]},17).cursor,17);
  assert.equal(pull(owner,{...page,tasks:[]},11).cursor,17);
  for(const bad of [{cursor:18,tasks:[],removed:[]},{member_id:2},{cursor:10},{removed:[5]},
    {removed:[2,2]},{tasks:[base,base]},{tasks:[{...base,version:7}]},{tasks:[{...base,topic_id:9}]},
    {tasks:[{...base,parent_id:2}]},{tasks:[{...base,modify_time:'bad'}]},{tasks:[{...base,done:1}]}])
    assert.throws(()=>pull(owner,{...page,...bad},8));
});

test('different fields retry once against current revision with new id; no accidental second task', () => {
  const entry = prepare(owner,{op_id:'due-1',kind:'due_date',due_date:'2027-03-08'},base);
  const body = conflict({content:'修订标题'});
  const first = resolve(owner,entry,body,'due-2');
  assert.equal(first.action,'retry');
  assert.deepEqual(first.entry.op,{kind:'due_date',member_id:1,task_id:5,base_version:23,op_id:'due-2',due_date:'2027-03-08'});
  assert.equal(first.entry.base.content,body.current.content);
  assert.equal(first.entry.epoch,owner.epoch);
  assert.equal(resolve(owner,first.entry,conflict({content:'新版',version:31}),'due-3').action,'conflict');
  assert.throws(()=>resolve(owner,entry,body,'due-1'));
  assert.equal(body.current.due_date,base.due_date);
  assert.equal(entry.op.base_version,base.version);
});

test('same-field divergence stays unresolved, convergent edits require no additional mutation', () => {
  const entry = prepare(owner,{op_id:'c1',kind:'content',content:'本机文字'}, base);
  const body = conflict({content:'远程文字'});
  const result = resolve(owner,entry,body,'c2');
  assert.equal(result.action,'conflict');
  assert.equal(result.current.content,body.current.content);
  assert(!result.entry);
  assert.equal(resolve(owner,entry,conflict({content:'本机文字'})).action,'settled');
  const op = prepare(owner,mark,base);
  assert.equal(resolve(owner,op,conflict({done:true,complete_time:time})).action,'settled');
  assert.throws(()=>resolve(owner,prepare(owner,create),body,'new'));
  assert.throws(()=>resolve(owner,op,{...body,reason:'op_id_reused'},'new'));
  assert.throws(()=>resolve(owner,op,conflict({task_id:9}),'new'));
  assert.throws(()=>resolve(owner,op,conflict({version:10}),'new'));
});

test('owner/epoch changes and unowned legacy records never cause rebinding or reuse', () => {
  const entry=prepare(owner,mark,base);
  for (const a of [{member_id:2,epoch:'login-a'},{member_id:1,epoch:'login-b'}]) {
    assert.throws(()=>receipt(a,entry,ack),/task-owner/);
    assert.throws(()=>resolve(a,entry,conflict({}),'next'),/task-owner/);
    assert.throws(()=>prepare(a,mark,entry.base),/task-owner/);
    assert.throws(()=>resolve(owner,entry,conflict(a),'next'),/task-owner/);
  }
  assert.throws(()=>receipt(owner,{...entry,epoch:undefined},ack),/task-owner/);
  assert.throws(()=>receipt(owner,{...entry,base},ack),/task-owner/);
});

test('legacy shaped dates do not poison a page or leak into writes; repair requires a real day', () => {
  const old = {...base, due_date:'2026-02-30'};
  const next = {...base, task_id:6, version:13};
  const p = pull(owner, {...page, tasks:[old, next]}, 5);
  assert.equal(p.tasks[0].due_date,old.due_date);
  assert.equal(p.tasks[1].task_id,next.task_id);
  const entry = prepare(owner,mark,p.tasks[0]);
  assert(!Object.hasOwn(entry.op,'due_date'));
  assert.equal(resolve(owner,entry,conflict({due_date:'2026-02-30'}),'retry-1').action,'retry');
  const fix = {kind:'due_date',op_id:'fix',due_date:'2026-02-28'};
  assert.equal(prepare(owner,fix,old).op.due_date,fix.due_date);
  for (const due_date of [old.due_date,'2026-13-20','2026-00-10','']) {
    assert.throws(()=>prepare(owner,{...fix,due_date},old),/task-date/);
    assert.throws(()=>prepare(owner,{...create,due_date}),/task-date/);
  }
  for (const due_date of ['2026-2-30','tomorrow',null,0]) {
    assert.throws(()=>pull(owner,{...page,tasks:[{...old,due_date}]}),/task-date/);
  }
});
