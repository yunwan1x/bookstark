'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const code=readFileSync(require.resolve('../../static/js/home-local.js'),'utf8');
function fixture() {
  const owner={member_id:7,epoch:'current'};
  const base={...owner,create_time:'2026-03-03T12:00:00',modify_time:'2026-03-08T12:00:00'};
  const note={...base,blog_id:1,blog_title:'valid',blog_content:'body'};
  const task={...base,task_id:8,content:'today',done:false};
  const link={...base,bookmark_id:5,title:'books',url:'https://example.invalid/one'};
  const notes={member_id:owner.member_id,auth:false,disabled:false,notes:[note]};
  const extras={...owner,tasks:{...owner,rows:[task]},bookmarks:{...owner,rows:[link]}};
  const home={URL,setTimeout,clearTimeout,BookStarkLocal:{ready:Promise.resolve(7),active:async()=>({...owner}),read:async()=>notes},
    BookStarkOfflineItems:{overview:async()=>extras}};
  home.window=home;
  runInNewContext(code,home);
  return {owner,home,notes,note,task,link,extras,bind:home.BookStarkHomeSource.bind};
}
const options={sort:'updated',end:'',limit:10};

test('home uses only the local note, top-level task and validated HTTP bookmark; no total, visit or activity claim',async()=>{
  const f=fixture();
  f.notes.notes.push(...[{member_id:8},{visibility:1},{editor_type:'html'},{is_shared:true},{password:'private'},
     {issue:'blocked'},{blog_content:'ENC:v1:protected'}].map(x=>({...f.note,...x})));
  f.extras.tasks.rows.push({...f.task,parent_id:7},{...f.task,epoch:'stale'},{...f.task,member_id:8});
  f.extras.bookmarks.rows.push({...f.link,url:'javascript:void(0)'},{...f.link,url:'https://user:pass@example.invalid'},
    {...f.link,is_public:true},{...f.link,topic_id:5},{...f.link,blocked:'removed'});
  const session=await f.bind(0);
  const rows=await session.sections(options);
  assert.deepEqual(Array.from(rows,r=>r.key),['notes','tasks','bookmarks']);
  assert.deepEqual(Array.from(rows,r=>r.items.length),[1,1,1]);
  assert.deepEqual(Array.from(rows,r=>r.items[0].url),['/notes?tab=notes&id=1','/notes?tab=tasks&task_id=8','https://example.invalid/one']);
  assert(!rows.stats && !rows.recent && !rows.activity);
});
test('home preserves original sort, date cutoff, limit and a safe unsent link; never builds a remote URL from a temporary key',async()=>{
  const f=fixture();
  f.notes.notes.push({...f.note,blog_id:2,blog_title:'two',create_time:'2026-03-05T13:00:00',modify_time:'2026-03-06T13:00:00'});
  const s=await f.bind(7);
  assert.equal((await s.sections({...options,limit:1}))[0].items[0].title,'valid');
  assert.equal((await s.sections({...options,sort:'created',limit:1}))[0].items[0].title,'two');
  assert.equal((await s.sections({...options,end:'2026-03-06'}))[0].items.length,1);
  f.notes.notes.push({...f.note,blog_id:undefined,pending:true,key:'not-a-public-key',time:Date.now()});
  assert.equal((await s.sections(options))[0].items[0].url,'/notes');
});
test('owner check before and after item read blocks an intervening login and the same member on a later epoch',async()=>{
  const f=fixture();
  await assert.rejects(f.bind(8),/home-owner/);
  const session=await f.bind(7);
  f.home.BookStarkOfflineItems.overview=async()=>{f.owner.epoch='another';return f.extras;};
  await assert.rejects(session.sections(options),/home-owner/);
  await assert.rejects(session.verify(),/home-owner/);
});
test('absence of an optional item store does not block notes, but no identity, expired auth or disabled retention blocks personal projections',async()=>{
  const f=fixture();
  f.home.BookStarkOfflineItems=undefined;
  const session=await f.bind(0);
  assert.equal((await session.sections(options)).length,1);
  f.notes.auth=true;
  await assert.rejects(session.sections(options),/home-owner/);
  f.notes.auth=false;f.notes.disabled=true;
  await assert.rejects(session.sections(options),/home-owner/);
  f.notes.disabled=false;f.home.BookStarkLocal.ready=Promise.resolve(0);
  await assert.rejects(f.bind(0),/home-owner/);
});
test('manifest keeps installed app identity and ordinary native shortcuts only',()=>{
  const manifest=JSON.parse(readFileSync(require.resolve('../../static/manifest.json'),'utf8'));
  assert.equal(manifest.id,'/');assert.equal(manifest.start_url,'/');assert.equal(manifest.scope,'/');
  const paths=manifest.shortcuts.map(s=>s.url);
  assert(paths.includes('/notes') && paths.includes('/bookmarks'));
  assert(!paths.includes('/static/workspace.html'));
});

test('a blocked optional items upgrade cannot keep a valid note list from starting', async()=>{
  const f=fixture();
  f.home.BookStarkOfflineItems.overview=()=>new Promise(()=>{});
  const session=await f.bind(0);
  const sections=await session.sections(options);
  assert.deepEqual(Array.from(sections,s=>s.key),['notes']);
  assert.equal(sections[0].items[0].title,'valid');
});
test('the inline startup watchdog never operates on a detached or locked account grid',()=>{
  const template=readFileSync(require.resolve('../../templates/home.html'),'utf8');
  const js=template.slice(template.indexOf('// Inline so even'),template.indexOf('</script>',template.indexOf('// Inline so even'))).replace(/var message = .*;/,'var message = "retry";');
  for(const [isConnected,state] of [[false,'loading'],[true,'locked']]) {
    let timer;
    const instance={document:{body:{dataset:{localState:state},hasAttribute:()=>true},getElementById:id=>{
      assert.equal(id,'homeGrid');return {isConnected,getAttribute:()=>'true'};
    }},window:{addEventListener(){}},setTimeout:fn=>{timer=fn;},MutationObserver:class{observe(){}}};
    runInNewContext(js,instance);timer();
    assert.equal(instance.document.body.dataset.localState,state);
  }
});
test('offline tasks use the first safe thumbnail and keep the original editable content',async()=>{
  const f=fixture();
  const session=await f.bind(7);
  const content='抖音![1000116776](/upload-files/note/1.webp)上的名师。<img src="/upload-files/note/2.png">![x](javascript:bad)';
  f.task.content=content;
  const item=(await session.sections(options))[1].items[0];
  assert.equal(item.title,'抖音 上的名师。');
  assert.equal(item.thumb,'/upload-files/note/1.webp');
  assert.equal(item.image_count,2);
  assert.equal(f.task.content,content);
  f.task.content='![123](/upload-files/note/1.webp)';
  assert.equal((await session.sections(options))[1].items[0].title,'图片待办');
});
