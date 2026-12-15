'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = require.resolve('../../static/js/offline-bookmark-domain.js');
const {pull, prepare, receipt, resolve} = require(src);
const owner = {member_id:1, epoch:'login-a'};
const time = '2026-12-15T08:00:00.123456789+08:00';
const url = 'https://Example.INVALID:443/中文/../文档?name=a%2Fb&sort=1#TOP';
const base = Object.freeze({bookmark_id:5, version:11, title:'参考资料', url, description:'原说明',
  labels:['学习','旅行'], is_pinned:false, create_time:time, modify_time:time});
const page = {member_id:1, bookmarks:[base], removed:[2], cursor:17, has_more:false};
const create = {kind:'create', op_id:'create-1', title:'  原题  ', url};
const pin = {kind:'set_pinned', op_id:'pin:1', is_pinned:true};
const ack = {member_id:1, op_id:pin.op_id, bookmark_id:5, version:35, replayed:false};
const conflict = changes => ({code:409,reason:'version_conflict',current:{...base, version:23, ...changes}});

test('plain script exposes the worker API without storage, network, Date.now or DOM', () => {
  const scope = {URL,TextEncoder};
  vm.runInNewContext(fs.readFileSync(src,'utf8'),scope);
  const api = scope.BookStarkBookmarkDomain;
  assert.deepEqual(Object.keys(api).sort(),['prepare','pull','receipt','resolve']);
  assert.equal(api.prepare(owner,create).op.url,url);
  assert.equal(api.pull(owner,page).bookmarks[0].bookmark_id,5);
});

test('exact URL identity, Unicode, defaults and stable payload through a lost response', () => {
  const entry = prepare(owner,create);
  assert.deepEqual(entry.op,{member_id:1, op_id:create.op_id, kind:'create', title:'原题', url, description:'', is_pinned:false});
  assert.notEqual(new URL(url).href,entry.op.url);
  for (const value of ['https://例子.测试', 'http://[::1]:8080/path?foo=@example', 'https://EXAMPLE.invalid:443',
    'https://example.invalid/', 'https://example.invalid/?a=2&a=1#end', 'https://example.invalid/%20?utm_source=test']) {
    assert.equal(prepare(owner,{...create,url:value}).op.url,value);
  }
  assert.throws(()=>{entry.op.url='new';});
  assert.equal(entry.epoch,owner.epoch);
  const persisted = JSON.parse(JSON.stringify(entry));
  assert.deepEqual(prepare(owner,persisted.op).op,entry.op);
  assert.equal(receipt(owner,persisted,{...ack,op_id:create.op_id,replayed:true}).replayed,true);
  const extra = prepare(owner,{...create,is_pinned:true,description:'  空格原样  '});
  assert.equal(extra.op.description,'  空格原样  ');
  assert.equal(extra.op.is_pinned,true);
});

test('reject dangerous or ambiguous addresses without exposing their content', () => {
  for (const bad of ['','//example.invalid','/relative','https:example.invalid','file:///tmp/file',
    'ftp://example.invalid/','https://','http://:123','https:///example.invalid','https://example.invalid:99999/',
    'https://user@example.invalid/','http://user:pass@example.invalid','https://@example.invalid/',
    'https://exam\tple.invalid','https://example.invalid/\n',' https://example.invalid',
    'https://example.invalid/a\u0000b','https://example.invalid/\u007f','https://example.invalid/a\ud800',
    'https://example.invalid/%zz','https://example.invalid\\@another.invalid','https://example.invalid/\u0085',null,{}]) {
    assert.throws(()=>prepare(owner,{...create,url:bad}),{message:'bookmark-url'});
    assert.throws(()=>pull(owner,{...page,bookmarks:[{...base,url:bad}]}),{message:'bookmark-url'});
  }
});

test('Go byte limits and empty descriptions; title and description are not toggles or markup', () => {
  const title='📖'.repeat(125), description='中'.repeat(666)+'ab';
  const prefix='https://example.invalid/';
  const u=prefix+'x'.repeat(2048-prefix.length);
  assert.equal(prepare(owner,{...create,title,description,url:u}).op.description,description);
  for (const bad of [{title:title+'A'},{title:' '+title},{title:'\u3000'},{title:'bad\ntext'},
    {description:description+'a'},{description:'\u0000'},{description:null},{url:u+'a'},{is_pinned:1}])
    assert.throws(()=>prepare(owner,{...create,...bad}),/^Error: bookmark-[a-z]+$/);
  const clear = prepare(owner,{kind:'description', op_id:'clear', description:''},base);
  assert.equal(clear.op.description,'');
  assert.deepEqual(Object.keys(clear.op).sort(),['base_version','bookmark_id','description','kind','member_id','op_id']);
});

test('explicit pin/unpin, one field per edit, strict receipts and no-op revisions', () => {
  const entry = prepare(owner,pin,base);
  assert.deepEqual(entry.op,{member_id:1,op_id:pin.op_id,kind:'set_pinned',bookmark_id:5,base_version:11,is_pinned:true});
  assert.equal(receipt(owner,entry,ack).version,35);
  const same = prepare(owner,{...pin,is_pinned:false},base);
  assert.equal(receipt(owner,same,{...ack,version:11}).version,11);
  assert.equal(prepare(owner,{...pin,is_pinned:false},{...base,is_pinned:true}).op.is_pinned,false);
  for (const bad of [{op_id:'other'},{member_id:2},{bookmark_id:7},{version:11},{version:10},{replayed:0}])
    assert.throws(()=>receipt(owner,entry,{...ack,...bad}));
  for (const bad of [{is_pinned:'false'},{is_pinned:1},{kind:'toggle'},{kind:'__proto__'},{title:'x'},
    {labels:[]},{url},{is_public:true},{base_version:10},{bookmark_id:10},{op_id:' '},{op_id:'x'.repeat(129)}])
    assert.throws(()=>prepare(owner,{...pin,...bad},base));
  for (const key of ['labels','label','is_public','order_sort','favicon','bookmark_id','base_version'])
    assert.throws(()=>prepare(owner,{...create,[key]:false}));
});

test('pull validates page before cursor advance and freezes the read-only label projection', () => {
  const labels=['校园','合肥'];
  const item=pull(owner,{...page,bookmarks:[{...base,labels,ignored:'omit'}]},7).bookmarks[0];
  labels.pop();
  assert.deepEqual(item.labels,['校园','合肥']);
  assert(!Object.hasOwn(item,'ignored'));
  assert.throws(()=>item.labels.push('另一项'));
  assert.equal(pull(owner,{...page,bookmarks:[]},11).cursor,17);
  assert.equal(pull(owner,{...page,bookmarks:[],removed:[]},17).has_more,false);
  for (const row of [{labels:null},{labels:[1]},{is_public:true},{shared:true},{is_pinned:0},{version:8},
    {version:18},{member_id:9},{create_time:'2026-02-29T00:00:00Z'},{modify_time:'bad'}])
    assert.throws(()=>pull(owner,{...page,bookmarks:[{...base,...row}]},8));
  for(const bad of [{member_id:2},{cursor:8},{has_more:undefined},{removed:[2,2]},{removed:[5]},{removed:[0]},
    {bookmarks:[],removed:[]},{bookmarks:[base,base]},{bookmarks:[base,{...base,bookmark_id:8,version:9}]}])
    assert.throws(()=>pull(owner,{...page,...bad},8));
});

test('409 duplicate URL keeps local content, never adopts a remote row or upserts', () => {
  const entry=prepare(owner,create);
  const duplicate={code:409,reason:'duplicate_url'};
  for (const body of [duplicate,{...duplicate,current:{...base,title:'unavailable'}}]){
    assert.deepEqual(resolve(owner,entry,body,'another-id'),{action:'conflict',reason:'duplicate_url',current:null});
  }
  assert.equal(entry.op.title,'原题');
  assert.equal(entry.op.url,url);
  assert.throws(()=>resolve(owner,entry,{...duplicate,member_id:2}));
  assert.throws(()=>resolve(owner,entry,{...duplicate,reason:'op_id_reused'}));
  assert.throws(()=>resolve(owner,prepare(owner,pin,base),duplicate));
});

test('only disjoint changes allow one retry; label edits do not overwrite user text', () => {
  const entry=prepare(owner,{kind:'title',title:'本机',op_id:'t1'},base);
  const body=conflict({labels:['新标签'],description:'线上说明'});
  const retry=resolve(owner,entry,body,'t2');
  assert.equal(retry.action,'retry');
  assert.deepEqual(retry.entry.op,{member_id:1,kind:'title',op_id:'t2',title:'本机',base_version:23,bookmark_id:5});
  assert.deepEqual(retry.entry.base.labels,['新标签']);
  assert.equal(retry.entry.base.description,'线上说明');
  assert.equal(resolve(owner,retry.entry,conflict({version:32}),'t3').action,'conflict');
  assert.equal(resolve(owner,entry,conflict({title:'本机'})).action,'settled');
  assert.equal(resolve(owner,entry,conflict({title:'线上'})).action,'conflict');
  assert.equal(resolve(owner,entry,conflict({url:'https://other.invalid/'}),'t4').action,'conflict');
  assert.equal(resolve(owner,prepare(owner,pin,base),conflict({is_pinned:true})).action,'settled');
  assert.throws(()=>resolve(owner,entry,body,'t1'));
  for(const bad of [conflict({version:11}),conflict({bookmark_id:77}),{...body,reason:'op_id_reused'},{...body,code:503}])
    assert.throws(()=>resolve(owner,entry,bad,'t2'));
});

test('stale epochs, other members and unbound persisted entries cannot be trusted', () => {
  const entry=prepare(owner,pin,base);
  for (const other of [{member_id:9,epoch:owner.epoch},{...owner,epoch:'logout'}]) {
    assert.throws(()=>receipt(other,entry,ack),/bookmark-owner/);
    assert.throws(()=>prepare(other,pin,entry.base),/bookmark-owner/);
    assert.throws(()=>resolve(owner,entry,conflict(other),'new'),/bookmark-owner/);
    assert.throws(()=>resolve(other,entry,conflict({}),'new'),/bookmark-owner/);
  }
  assert.throws(()=>receipt(owner,{...entry,base},ack),/bookmark-owner/);
  assert.throws(()=>receipt(owner,{...entry,epoch:undefined},ack),/bookmark-owner/);
  assert.throws(()=>receipt(owner,{...entry,op:{...entry.op,member_id:4}},ack),/bookmark-owner/);
  assert.throws(()=>receipt(owner,{...entry,op:{...entry.op,base_version:undefined}},ack),/bookmark-base/);
});
