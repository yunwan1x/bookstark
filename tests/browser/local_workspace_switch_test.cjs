'use strict';

// The full workspace script and actual click/input handlers; controlled UI clock and
// local store acknowledgements. The store and backups contain synthetic notes only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const page = fs.readFileSync(path.join(__dirname,'../../static/workspace.html'),'utf8');
const source = process.env.BOOKSTARK_WORKSPACE_SCRIPT || path.join(__dirname,'../../static/js/local-workspace.js');
const script = new vm.Script(fs.readFileSync(source,'utf8'),{filename:source});
for (const id of ['notes','content','new','save','backup','search','retention','status']) assert.ok(page.includes('id="bs-'+id+'"'));

const tick = () => new Promise(setImmediate);
async function settle() { for (let i=0;i<5;i++) await tick(); }
function deferred() {
  let resolve, reject;
  const promise = new Promise((ok,fail) => { resolve=ok; reject=fail; });
  return {promise,resolve,reject};
}
function gate(queue) {
  const g = deferred();
  g.started = false;
  queue.push(g);
  return g;
}
function copy(row) { return row && {...row}; }
const original = key => key+' 原始文本';
function memory() {
  return {
    rows: new Map(['A','B','C','D'].map((key,i) => [key,{
      key,blog_id:i+1,member_id:1,blog_title:key+' 合成笔记',blog_content:original(key),time:i,edit:key+'-original'
    }])),
    attempts:[], commits:[], created:0, disabled:false, locked:false, overlap:0, writing:0
  };
}

async function boot(db = memory()) {
  const ids = new Map(), timers = new Map(), focus = [], downloads = [], blobs = new Map();
  const readGates = [], postSaveReads = [], writeGates = [], receiptGates = [], conflictGates = [];
  let clock = 0, decision, focusID;
  function element(tag) {
    const events = new Map(), attrs = new Map();
    return {
      tag, children:[], dataset:{}, value:'', textContent:'', hidden:false, disabled:false, scrollTop:0,
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children.flatMap(x => x.tag === 'fragment' ? x.children : [x]); },
      addEventListener(name,cb) { events.set(name,[...events.get(name)||[],cb]); },
      fire(name,payload={}) { return (events.get(name)||[]).map(fn=>fn({target:this,detail:{},...payload})); },
      setAttribute(name,value) { attrs.set(name,value); }, getAttribute: name => attrs.get(name),
      focus() { focusID = tag; focus.push(tag); }, remove() {},
      click() { if (tag === 'a') downloads.push({filename:this.download,blob:blobs.get(this.href)}); }
    };
  }
  const getElementById = id => {
    if (!ids.has(id)) ids.set(id,element(id));
    return ids.get(id);
  };
  const el = key => getElementById('bs-'+key);
  const win = element('window'), doc = element('document');
  Object.assign(doc,{body:element('body'),getElementById,createElement:element,createDocumentFragment:()=>element('fragment')});
  function notify(state='updated') { win.fire('bs:local-change',{detail:{state}}); }
  function take(list){ const g=list.shift(); if (g) g.started=true; return g?.promise; }
  const local={
    ready: Promise.resolve(1),
    async read() {
      if (db.locked) return null;
      const notes = [...db.rows.values()].map(copy).sort((a,b)=>b.time-a.time);
      const result = {notes,pending:notes.filter(row=>row.pending).length,auth:false,prepared:true,disabled:db.disabled};
      await take(readGates);
      return result;
    },
    async save(value,base) {
      db.attempts.push({key:base?.key,value,baseEdit:base?.edit});
      db.overlap=Math.max(db.overlap,++db.writing);
      try {
        await take(writeGates);
        if (db.locked) throw Error('account-changed');
        if (db.disabled) throw Error('retention-disabled');
        if (base && db.rows.get(base.key)?.edit !== base.edit) throw Error('note-changed');
        const row = base ? copy(db.rows.get(base.key)) :
          {key:'NEW-'+ ++db.created,member_id:1,blog_title:value.slice(0,42)};
        if (row.blog_content !== value) {
          Object.assign(row,{blog_content:value,pending:true,time:100+db.commits.length,edit:'commit-'+(db.commits.length+1)});
          db.rows.set(row.key,copy(row));
          db.commits.push({key:row.key,value});
        }
        // The real store broadcasts after transaction commit and before returning.
        notify('pending');
        const next = postSaveReads.shift();
        if (next) readGates.push(next);
        await take(receiptGates);
        return copy(row);
      } finally { db.writing--; }
    },
    sync:async()=>{},
    async resolveConflict(copyRow,originalRow,choice) {
      await take(conflictGates);
      const current = copy(db.rows.get(copyRow.key));
      delete current.issue;
      delete current.original_id;
      db.rows.set(current.key,current);
      notify('updated');
      return choice==='both' ? current : copy(db.rows.get(originalRow.key));
    },
    async setRetention(enabled) { db.disabled=!enabled; notify(enabled?'enabled':'disabled'); },
    async exportPending() {
      return {format:'bookstark-private-notes-1',notes:[...db.rows.values()].filter(row=>row.pending||row.issue)
        .map(row=>({blog_id:row.blog_id,blog_title:row.blog_title,blog_content:row.blog_content,status:row.issue||'pending'}))};
    }
  };
  Object.assign(win,{BookStarkLocal:local,BookStarkConflict:{render(_target,value){decision=value;}}});
  script.runInNewContext({
    window:win,document:doc, navigator:{onLine:false}, Blob,
    URL:{
      createObjectURL(blob){ const url='blob:synthetic/'+blobs.size;blobs.set(url,blob);return url; },
      revokeObjectURL: url=>blobs.delete(url)
    },
    setTimeout(cb,ms) {const key=++clock;timers.set(key,{cb,ms});return key;},
    clearTimeout: key=>timers.delete(key)
  });
  await settle();
  assert.equal(doc.body.dataset.notesState,'ready');
  const content=el('content'), list=el('notes');
  function select(key) {
    const btn=list.children.find(x=>x.dataset.id===key);
    assert.ok(btn,'expected actual rendered button '+key);
    return btn.onclick();
  }
  function input(value){ content.value=value; content.fire('input'); }
  function snapshot(){ return [list.children.find(x=>x.getAttribute('aria-current')==='true')?.dataset.id ?? null,content.value]; }
  function timer(ms) {
    for (const [key, item] of [...timers]) {
      if(item.ms===ms && timers.delete(key)) item.cb();
    }
  }
  return {
    db, state:()=>doc.body.dataset.notesState, select,input,snapshot,notify,focus,
    currentFocus:()=>focusID,
    keys:()=>list.children.map(x=>x.dataset.id),
    notice:()=>[el('status').dataset.state,el('status').textContent],
    storageMessage:()=>el('storage-message').textContent,
    holdRead:()=>gate(readGates), holdNextRefreshAfterSave:()=>gate(postSaveReads),
    holdWrite:()=>gate(writeGates), holdReceipt:()=>gate(receiptGates),
    holdConflict:()=>gate(conflictGates), conflict:choice=>decision?.choose(choice),
    schedule:()=>timer(350), save:()=>el('save').onclick(), add:()=>el('new').onclick(),
    visible(hidden) {doc.hidden=hidden;doc.fire('visibilitychange');},
    leave(){let blocked=false;win.fire('beforeunload',{preventDefault(){blocked=true;}});return blocked;},
    search(value){el('search').value=value;el('search').fire('input');timer(95);},
    searchText:()=>el('search').value,
    async backup() {
      await el('backup').onclick();
      return downloads.length ? JSON.parse(await downloads.at(-1).blob.text()) : null;
    },
    downloads
  };
}

test('a save-following list read cannot switch away from C or erase its newly typed line',async()=>{
  const app=await boot();
  await app.select('A');
  app.input('A 先保存');
  const slow=app.holdNextRefreshAfterSave();
  const b=app.select('B');
  await settle();
  assert.equal(slow.started,true,'post-write list refresh really is pending');
  await app.select('C');
  app.input('C 新写一行');
  assert.deepEqual(app.snapshot(),['C','C 新写一行']);
  slow.resolve();
  await b;
  await settle();
  assert.deepEqual(app.snapshot(),['C','C 新写一行']);
  assert.equal(app.leave(),true);
  app.schedule();
  await settle();
  assert.deepEqual(app.db.commits,[{key:'A',value:'A 先保存'},{key:'C',value:'C 新写一行'}]);
  assert.equal(app.leave(),false);
  const reloaded=await boot(app.db);
  await reloaded.select('C');
  assert.deepEqual(reloaded.snapshot(),['C','C 新写一行']);
  assert.match(reloaded.notice()[1],/本机已保存 · 2 条待同步/);
  const saved=await reloaded.backup();
  assert.equal(saved.format,'bookstark-private-notes-1');
  assert.deepEqual(saved.notes.map(x=>x.blog_content),['A 先保存','C 新写一行']);
  assert.equal(reloaded.downloads.length,1);
  assert.match(reloaded.downloads[0].filename,/^BookStark-本机速记-.*\.json$/);
});

test('only D of three clicks during one write may take focus; older list reads may settle in reverse',async()=>{
  const app=await boot();
  await app.select('A');
  await settle();
  app.input('A 配置先保存');
  const slow=app.holdWrite();
  const pending=[app.select('B'),app.select('C'),app.select('D')];
  await settle();
  assert.equal(slow.started,true);
  const old=app.holdRead();
  app.notify();
  await settle();
  assert.equal(old.started,true);
  const focusCount=app.focus.length;
  const refresh=app.holdNextRefreshAfterSave();
  slow.resolve();
  await settle();
  const before=app.snapshot();
  refresh.resolve();
  old.resolve();
  await Promise.all(pending);
  await settle();
  assert.deepEqual(before,['D',original('D')],'do not wait for the separately stalled refresh');
  assert.deepEqual(app.snapshot(),['D',original('D')]);
  assert.equal(app.focus.length-focusCount,1,'no older request steals textarea focus');
  assert.equal(app.db.overlap,1);
  assert.deepEqual(app.db.commits,[{key:'A',value:'A 配置先保存'}]);
});

test('typing after clicking B/C supersedes those pending choices and drains newer A revisions once',async()=>{
  const app=await boot();
  await app.select('A');
  app.input('A 第一版');
  const one=app.holdWrite(), two=app.holdWrite();
  const b=app.select('B'), c=app.select('C');
  await settle();
  assert.equal(one.started,true);
  app.input('A 第二版');
  const alsoSave=app.save();
  app.visible(true);
  assert.equal(app.leave(),true);
  one.resolve();
  await settle();
  assert.equal(two.started,true);
  assert.deepEqual(app.snapshot(),['A','A 第二版']);
  assert.equal(await app.backup(),null);
  assert.match(app.storageMessage(),/先将输入内容保存到本机/);
  two.resolve();
  await Promise.all([b,c,alsoSave]);
  await settle();
  assert.deepEqual(app.snapshot(),['A','A 第二版']);
  assert.deepEqual(app.db.commits,[{key:'A',value:'A 第一版'},{key:'A',value:'A 第二版'}]);
  assert.deepEqual(app.db.attempts.map(x=>x.baseEdit),['A-original','commit-1']);
  assert.equal(app.db.overlap,1);
  assert.equal(app.leave(),false);
  app.visible(false);
  await settle();
  assert.equal((await app.backup()).notes[0].blog_content,'A 第二版');
});

test('new is an ordinary latest choice; a stale new action does not clear the search or select a blank editor',async()=>{
  const app=await boot();
  await app.select('A');
  app.search('合成');
  app.input('A 写入');
  const hold=app.holdWrite();
  const b=app.select('B'), newest=app.add();
  await settle(); hold.resolve();
  await Promise.all([b,newest]); await settle();
  assert.deepEqual(app.snapshot(),[null,'']);
  assert.equal(app.searchText(),'');
  await app.select('A');
  app.search('合成');
  app.input('A 又写入');
  const next=app.holdWrite();
  const oldNew=app.add(), c=app.select('C');
  await settle(); next.resolve();
  await Promise.all([oldNew,c]); await settle();
  assert.deepEqual(app.snapshot(),['C',original('C')]);
  assert.equal(app.searchText(),'合成');
  assert.equal(app.db.created,0);
});

test('new-note autosave, explicit save and page-hide reuse the one committed key and backup the newest text',async()=>{
  const app=await boot();
  await app.add();
  app.input('新笔记首版');
  const slow=app.holdReceipt();
  app.schedule();
  await settle();
  assert.equal(slow.started,true);
  app.input('新笔记终版');
  const saves=[app.save(),app.save()];
  app.visible(true);
  app.schedule();
  await settle();
  assert.equal(app.db.attempts.length,1);
  slow.resolve();
  await Promise.all(saves); await settle();
  assert.equal(app.db.created,1);
  assert.equal(app.db.overlap,1);
  assert.deepEqual(app.db.commits,[{key:'NEW-1',value:'新笔记首版'},{key:'NEW-1',value:'新笔记终版'}]);
  assert.deepEqual(app.snapshot(),['NEW-1','新笔记终版']);
  assert.equal((await app.backup()).notes[0].blog_content,'新笔记终版');
});

test('failed persistence cancels selection, keeps later text and error across refresh; explicit retry saves once',async()=>{
  const app=await boot();
  await app.select('A');
  app.input('A 初次写入');
  const slow=app.holdWrite(), b=app.select('B');
  await settle();
  assert.equal(slow.started,true);
  app.input('A 失败前继续输入');
  slow.reject(Error('QuotaExceededError'));
  await b;
  await settle();
  app.notify('retry');
  await settle();
  assert.equal(app.notice()[0],'error');
  assert.match(app.notice()[1],/本机保存失败/);
  assert.deepEqual(app.snapshot(),['A','A 失败前继续输入']);
  assert.equal(app.leave(),true);
  app.schedule();
  await settle();
  assert.equal(app.db.attempts.length,1,'no unintended automatic retry after known failure');
  assert.equal(app.db.commits.length,0);
  await app.save();
  await app.select('B'); await settle();
  assert.deepEqual(app.snapshot(),['B',original('B')]);
  assert.deepEqual(app.db.commits,[{key:'A',value:'A 失败前继续输入'}]);
  assert.equal(app.leave(),false);
});

test('if a queued target was removed by sync, do not show old contents or recreate it',async()=>{
  const app=await boot();
  await app.select('A');
  app.input('A 保存但B已经删除');
  const slow=app.holdWrite(), b=app.select('B');
  await settle();
  app.db.rows.delete('B');
  app.notify();
  await settle();
  assert.equal(app.keys().includes('B'),false);
  slow.resolve();
  await b; await settle();
  assert.deepEqual(app.snapshot(),['A','A 保存但B已经删除']);
  assert.equal(app.db.rows.has('B'),false);
  assert.equal(app.db.created,0);
});

test('a stale edited base keeps its draft; an explicit retry saves a separate note, not the updated original',async()=>{
  const app=await boot();
  await app.select('A');
  app.input('A 本地草稿');
  Object.assign(app.db.rows.get('A'),{edit:'remote-edit',blog_content:'A 已从别处更新'});
  app.notify(); await settle();
  await app.select('C'); await settle();
  assert.deepEqual(app.snapshot(),[null,'A 本地草稿']);
  assert.equal(app.notice()[0],'conflict');
  assert.equal(app.db.rows.get('A').blog_content,'A 已从别处更新');
  app.schedule(); await settle();
  assert.equal(app.db.commits.length,0);
  await app.save(); await settle();
  assert.deepEqual(app.db.commits,[{key:'NEW-1',value:'A 本地草稿'}]);
  assert.equal(app.db.rows.get('A').blog_content,'A 已从别处更新');
});

test('a lock wins over a transaction receipt and an already waiting list read',async()=>{
  const app=await boot();
  await app.select('A'); await settle();
  app.input('A 已落本机但回执尚未回');
  const ack=app.holdReceipt(), b=app.select('B');
  await settle();
  assert.equal(ack.started,true);
  const delayed=app.holdRead(); app.notify(); await settle();
  assert.equal(delayed.started,true);
  app.db.locked=true;
  app.notify('locked');
  assert.equal(app.state(),'locked');
  assert.deepEqual(app.snapshot(),[null,'']);
  ack.resolve(); delayed.resolve();
  await b; await settle();
  assert.equal(app.state(),'locked');
  assert.deepEqual(app.snapshot(),[null,'']);
  assert.equal(app.db.commits.length,1);
});

test('disabling retention leaves unfinished input visible but does not write; explicit save after enable is possible',async()=>{
  const app=await boot();
  await app.select('A');
  app.input('A 还没落盘的句子');
  app.db.disabled=true;
  app.db.rows.clear();
  app.notify('disabled');
  await settle();
  assert.deepEqual(app.snapshot(),[null,'A 还没落盘的句子']);
  assert.match(app.notice()[1],/已关闭，输入尚未保存/);
  app.schedule(); await app.save(); await settle();
  assert.equal(app.db.attempts.length,0);
  app.db.disabled=false;
  app.notify('enabled'); await settle();
  await app.save(); await settle();
  assert.deepEqual(app.db.commits,[{key:'NEW-1',value:'A 还没落盘的句子'}]);
});

test('ordinary selection, new empty editor and invalid empty draft keep their previous semantics',async()=>{
  const app=await boot();
  await Promise.all([app.select('A'),app.select('B'),app.select('C')]); await settle();
  assert.deepEqual(app.snapshot(),['C',original('C')]);
  assert.equal(app.currentFocus(),'bs-content');
  assert.equal(app.db.attempts.length,0);
  app.input(' ');
  await app.select('D'); await settle();
  assert.deepEqual(app.snapshot(),['C',' ']);
  assert.match(app.notice()[1],/清空内容不会删除原笔记/);
  assert.equal(app.db.rows.get('C').blog_content,original('C'));
  app.input(original('C'));
  await app.select('D'); await app.add(); await settle();
  assert.deepEqual(app.snapshot(),[null,'']);
  assert.equal(app.db.commits.length,0);
});

test('failed refresh cannot hide the open draft; a clean subsequent read remains usable',async()=>{
  const app=await boot();
  await app.select('A'); await settle();
  app.input('A 读取失败时不能丢');
  const badRead=app.holdRead();
  app.notify(); await settle();
  assert.equal(badRead.started,true);
  badRead.reject(Error('temporary fake read error')); await settle();
  assert.equal(app.state(),'ready');
  assert.deepEqual(app.snapshot(),['A','A 读取失败时不能丢']);
  app.schedule(); await settle();
  await app.select('D'); await settle();
  assert.deepEqual(app.snapshot(),['D',original('D')]);
  assert.equal(app.db.rows.get('A').blog_content,'A 读取失败时不能丢');
});

test('ordinary conflict resolution may open the original, but an old resolution must not steal choice or input',async()=>{
  const db=memory();
  Object.assign(db.rows.get('A'),{issue:'copied',original_id:2});
  const app=await boot(db);
  await app.select('A'); await settle();
  const h=app.holdConflict();
  const done=app.conflict('original');
  await settle();
  assert.equal(h.started,true);
  await app.select('B'); await app.select('A'); app.input('切回A以后继续输入');
  h.resolve(); await done; await settle();
  assert.deepEqual(app.snapshot(),['A','切回A以后继续输入']);
  app.schedule(); await settle();
  assert.equal(db.rows.get('A').blog_content,'切回A以后继续输入');
  const normal=memory();
  Object.assign(normal.rows.get('A'),{issue:'copied',original_id:2});
  const fresh=await boot(normal);
  await fresh.select('A'); await settle();
  await fresh.conflict('original'); await settle();
  assert.deepEqual(fresh.snapshot(),['B',original('B')]);
});
