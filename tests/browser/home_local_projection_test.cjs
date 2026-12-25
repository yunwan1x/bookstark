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

const dashboard=readFileSync(require.resolve('../../static/js/home.js'),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function deferred() {
  let resolve;
  const promise=new Promise(done=>{resolve=done;});
  return {promise,resolve};
}
function showHome(f,{shell=false,online=true}={}) {
  const {home}=f, nodes=new Map(), requests=[];
  function element(tag) {
    const attributes=new Map();
    return {tagName:tag.toUpperCase(),dataset:{},parentElement:{scrollLeft:0},children:[],
      style:{removeProperty(){}},contains:()=>false,addEventListener(){},
      append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;},
      get childElementCount(){return this.children.length;},
      setAttribute(name,value){attributes.set(name,value);},getAttribute:name=>attributes.get(name),
      removeAttribute(name){attributes.delete(name);}};
  }
  const node=id=>{
    if(!nodes.has(id)) nodes.set(id,element('div'));
    return nodes.get(id);
  };
  const body=element('body');
  body.hasAttribute=key=>key==='data-home-shell' && shell;
  body.dataset.homeMember=shell?'0':'7';
  Object.assign(home,{AbortController,URLSearchParams,navigator:{onLine:online},
    document:{body,documentElement:{lang:'zh'},getElementById:node,createElement:element,
      addEventListener(){},querySelector:node,querySelectorAll:()=>[]},
    location:{pathname:'/home',replace(url){this.pathname=url;}},
    matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener(){},
    setTimeout:(fn,ms)=>setTimeout(fn,ms).unref(),
    fetch(url,options){
      const request=deferred();
      requests.push({...request,url,options});
      return request.promise;
    }});
  const grid=node('homeGrid');
  function find(item,cls) {
    if(item.className===cls) return item;
    for(const child of item.children) {
      const result=find(child,cls);
      if(result) return result;
    }
  }
  runInNewContext(dashboard,home);
  return {body,node,requests,grid,title:()=>find(grid,'home-row-title')?.textContent,
    reply(status=200) {
      requests.at(-1).resolve({status,ok:status===200,json:async()=>({code:0,member_id:7,
        sections:[{key:'notes',items:[{title:'fresh',url:'/notes?tab=notes&id=1'}]}]})});
    }};
}

test('the signed-in dashboard renders a ready replica immediately and keeps full tabs while refreshing',async()=>{
  const f=fixture();
  f.notes.prepared=true;
  const page=showHome(f);
  await flush();
  assert.equal(page.requests.length,1);
  assert.equal(page.title(),'valid');
  assert.equal(page.node('homeFilters').childElementCount,7);
  assert.equal(page.grid.getAttribute('aria-busy'),'true');
  page.reply();
  await flush();
  assert.equal(page.title(),'fresh');
  assert.equal(page.grid.getAttribute('aria-busy'),'false');
});

test('empty, unprepared and wrong-account replicas never replace the loading card',async()=>{
  for(const mode of ['empty','partial','other']) {
    const f=fixture();
    f.notes.prepared=mode!=='partial';
    if(mode==='empty') f.notes.notes=[];
    if(mode==='other') f.notes.member_id=8;
    const page=showHome(f);
    await flush();
    assert.match(page.grid.children[0].className,/home-loading-card/,mode);
    page.reply();
    await flush();
    assert.equal(page.title(),'fresh');
  }
});

test('a slow local read cannot undo an API result, server error or login redirect',async()=>{
  for(const status of [200,500,401]) {
    const f=fixture(), held=deferred();
    f.notes.prepared=true;
    f.home.BookStarkOfflineItems.overview=()=>held.promise;
    const page=showHome(f);
    await flush();
    assert.equal(page.requests.length,1,'summary must not wait on the optional store');
    page.reply(status);
    await flush();
    held.resolve(f.extras);
    await flush();
    assert.equal(page.requests.length,1);
    assert.equal(page.title(),status===200?'fresh':undefined);
    if(status===500) {
      assert.equal(page.grid.childElementCount,0);
      assert.equal(page.node('homeRetry').hidden,false);
    }
    if(status===401) {
      assert.equal(page.body.dataset.localState,'locked');
      assert.equal(f.home.location.pathname,'/login');
    }
  }
});

test('the shell binds the account before fetching and keeps partial local entries when offline',async()=>{
  const f=fixture();
  const page=showHome(f,{shell:true});
  await flush();
  assert.equal(page.requests[0].options.headers['X-BookStark-Offline-Member'],'7');
  assert.match(page.grid.children[0].className,/home-loading-card/);
  page.reply();
  await flush();
  assert.equal(page.body.dataset.localState,'ready');
  assert.equal(page.title(),'fresh');
  const offline=showHome(fixture(),{shell:true,online:false});
  await flush();
  assert.equal(offline.requests.length,0);
  assert.equal(offline.title(),'valid');
  assert.equal(offline.body.dataset.localState,'ready');
});
