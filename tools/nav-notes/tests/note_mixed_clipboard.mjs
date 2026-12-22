import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const web = process.env.NAV_NOTES_WEB || fileURLToPath(new URL('../web/', import.meta.url));
const importTool = (rel) => import(pathToFileURL(path.join(web, rel)));
const {bindPictures} = await importTool('features/notes/images.js');
const {EditorState, history, undo, redo} = await importTool('vendor/codemirror.js');

// The test supplies only inert DOM shapes, Web Clipboard data and a no-network
// local file bridge. Document edits and their undo history run through the tool's
// actual vendored CodeMirror state and actual capture listener.
const pixels = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jL6UAAAAASUVORK5CYII=', 'base64');
const png = () => new File([pixels], 'fixture.png', {type:'image/png'});
const file2 = () => new File([pixels, Uint8Array.of(0)], 'synthetic-second.png', {type:'image/png'});
const alt = () => new File(['not an image'], 'synthetic.txt', {type:'text/plain'});
const attach = /!\[\]\(attachment:\/\/([0-9a-f]{64})\)/g;
const bodyText = (value) => ({nodeType:3,nodeValue:value});
const htmlTag = (tagName, ...childNodes) => ({nodeType:1,tagName,childNodes});
const templateDOM = new Map([
  ['<p>现场说明</p><p>请先核对</p>', [htmlTag('P',bodyText('现场说明')),htmlTag('P',bodyText('请先核对'))]],
  ['<p>开头</p><img src="https://example.invalid/ignored"><p>中间</p><img><p>结尾</p>',
    [htmlTag('P',bodyText('开头')), htmlTag('IMG'), htmlTag('P',bodyText('中间')), htmlTag('IMG'), htmlTag('P',bodyText('结尾'))]],
  ['<img><p>网页图片前后的说明</p>', [htmlTag('IMG'),htmlTag('P',bodyText('网页图片前后的说明'))]],
  ['<p>不同的格式内容</p><img>', [htmlTag('P',bodyText('不同的格式内容')),htmlTag('IMG')]],
]);
const delay = () => new Promise(resolve => setTimeout(resolve, 3));
const waitFor = async (condition) => {
  for (let i = 0; i < 350; i++) { if (condition()) return; await delay(); }
  throw Error('Expected synthetic operation did not finish');
};
const latch = () => {
  let unlock;
  const pending = new Promise(resolve => {unlock = resolve;});
  return {pending, unlock};
};
const ticker = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...args) => {
  const id = ticker(f, ms, ...args);
  if (ms >= 2500) id.unref();
  return id;
};

function fixture(content = '原正文', options = {}) {
  const toasts = [], writes = [], dispatches = [];
  const toast = {hidden:true, set textContent(s) {toasts.push(s);}};
  const outside = {}, target = {};
  const listeners = new Map(), viewEvents = new Map();
  globalThis.document = {
    getElementById() {return toast;}, querySelectorAll() { return []; }, body:{append(){}},
    createElement(tag) {
      assert.equal(tag, 'template');
      return {
        set innerHTML(s){assert(templateDOM.has(s),s);this.content={childNodes:templateDOM.get(s)};},
      };
    },
  };
  globalThis.window = {BookStark:{images:{async write(id, bytes) {
    writes.push({id, size:bytes.length});
    if (options.write) await options.write(id, bytes);
  }}}};
  const [from, to] = options.range || [content.length, content.length];
  const state = () => EditorState.create({doc:content,selection:{anchor:from,head:to},extensions:[history()]});
  const view = {
    state:state(), hasFocus:true,
    contentDOM:{contains:subject=>subject===target}, dom:{isConnected:true, contains:subject=>subject===target,
      addEventListener:(name, fn)=>viewEvents.set(name,fn)},
    dispatch(transaction) {
      this.state = transaction.startState ? transaction.state : this.state.update(transaction).state;
      dispatches.push(this.state.doc.toString());
    },
    focus() { this.hasFocus=true; },
  };
  view.dispatch = view.dispatch.bind(view);
  const form = {addEventListener:(name, fn, capture)=>listeners.set(name,{fn,capture})};
  bindPictures(view,form);
  function event(name,{files=[],plain='',html='',eventTarget=target}={}) {
    const packet = {types:[...(plain ? ['text/plain'] : []),...(html ? ['text/html'] : []),...(files.length ? ['Files'] : [])],
      files, getData(k){return k==='text/plain' ? plain : k==='text/html' ? html : '';}};
    const e = {isTrusted:true,target:eventTarget,clipboardData:packet,preventDefault(){this.prevented=true;},
      stopImmediatePropagation(){this.stopped=true;}};
    listeners.get(name).fn(e);
    return e;
  }
  return {view, reads:()=>view.state.doc.toString(), writes, dispatches, toasts, event, outside,
    reset(text) {listeners.get('editor-reset')?.fn({});view.state=EditorState.create({doc:text,selection:{anchor:text.length},extensions:[history()]});},
    leaveAndReturn(){viewEvents.get('focusout')?.({relatedTarget:outside});view.hasFocus=true;},
  };
}
function images(content){return Array.from(content.matchAll(attach),(m)=>m[1]);}
const waitSave = (x,n=1) => waitFor(()=>x.dispatches.length>=n);
const plain = '现场说明\n请先核对';
const html = '<p>现场说明</p><p>请先核对</p>';

test('Plain/HTML/PNG from one paste preserve original plain text once and add one image with one undo', async () => {
  const f=fixture();
  const e=f.event('paste',{files:[png()],plain,html});
  assert(e.prevented && e.stopped);
  await waitSave(f);
  const actual=f.reads();
  assert(actual.startsWith('原正文现场说明\n请先核对\n![](attachment://'),actual);
  assert.equal(actual.split('现场说明').length,2);
  assert.deepEqual(images(actual),[f.writes[0].id]);
  assert.equal(f.dispatches.length,1);
  assert(undo(f.view));
  assert.equal(f.reads(),'原正文');
  assert(redo(f.view));assert.equal(f.reads(),actual);
});

test('Matched HTML image slots preserve text-image order and exact plain-text spelling', async () => {
  const f=fixture('原内容');
  f.event('paste',{files:[png(),file2()],plain:'开头\n中间\n结尾',
    html:'<p>开头</p><img src="https://example.invalid/ignored"><p>中间</p><img><p>结尾</p>'});
  await waitSave(f);
  const [first,second] = f.writes.map(x=>x.id);
  assert.notEqual(first,second);
  assert.deepEqual(images(f.reads()),[first,second]);
  assert.equal(f.reads(),'原内容开头\n![](attachment://'+first+')\n中间\n![](attachment://'+second+')\n结尾');
});

test('HTML-only accompanying text is retained, and a different HTML text does not duplicate plain text', async () => {
  const f=fixture('');
  f.event('paste',{files:[png()],html:'<img><p>网页图片前后的说明</p>'});
  await waitSave(f);
  assert(f.reads().endsWith('\n网页图片前后的说明'),f.reads());
  f.event('paste',{files:[png()],plain:'使用明文',html:'<p>不同的格式内容</p><img>'});
  await waitSave(f,2);
  assert(f.reads().includes('使用明文'));
  assert(!f.reads().includes('不同的格式内容'));
});

test('Pure image still inserts a single full attachment line, pure text and another input are not intercepted', async () => {
  const f=fixture('只有图');
  assert.equal(f.event('paste',{plain,html}).prevented,undefined);
  assert.equal(f.event('paste',{files:[png()],plain,eventTarget:f.outside}).prevented,undefined);
  f.event('paste',{files:[png()]});
  await waitSave(f);
  assert.equal(f.reads(),'只有图\n![](attachment://'+f.writes[0].id+')\n');
});

test('Image write failure retains only the explanation in a single selection replacement', async () => {
  const f=fixture('旧内容：被替换！',{range:[4,7],write:()=>{throw Error('合成写盘失败');}});
  f.event('paste',{files:[png()],plain,html});
  await waitSave(f);
  assert.equal(f.reads(),'旧内容：'+plain+'！');
  assert.deepEqual(images(f.reads()),[]);
  assert.match(f.toasts.at(-1), /已保留可粘贴内容/);
  assert(undo(f.view));assert.equal(f.reads(),'旧内容：被替换！');
});

test('Two quick trusted pastes during a delayed write run in order, one transaction each', async () => {
  const gate=latch();
  let calls=0;
  const f=fixture('开场',{write:()=>++calls===1?gate.pending:undefined});
  try {
    f.event('paste',{files:[png()],plain:'甲说明'});
    await waitFor(()=>f.writes.length===1);
    f.event('paste',{files:[file2()],plain:'乙说明'});
    assert.equal(f.event('submit').prevented,true);
  } finally {gate.unlock();}
  await waitSave(f,2);
  assert(f.reads().indexOf('甲说明')<f.reads().indexOf('乙说明'));
  assert.equal(f.reads().split('甲说明').length,2);
  assert.equal(f.reads().split('乙说明').length,2);
  assert.deepEqual(images(f.reads()),f.writes.map(x=>x.id));
  assert.equal(f.dispatches.length,2);
});

for(const changed of ['edit','selection','focus','different memo']) {
  test('Pending clipboard result does not alter the wrong ' + changed, async () => {
    const gate=latch();
    const f=fixture('旧备忘',{write:()=>gate.pending});
    try {
      f.event('paste',{files:[png()],plain:'剪贴板说明'});
      await waitFor(()=>f.writes.length===1);
      if(changed==='edit')f.view.dispatch({changes:{from:0,insert:'另写一行：'}});
      if(changed==='selection')f.view.dispatch({selection:{anchor:0}});
      if(changed==='focus')f.leaveAndReturn();
      if(changed==='different memo')f.reset('别的备忘');
    } finally {gate.unlock();}
    await waitFor(()=>f.toasts.some(x=>x.includes('位置已变化')));
    assert(!f.reads().includes('剪贴板说明'));
    assert.deepEqual(images(f.reads()),[]);
    assert.equal(f.dispatches.length,Number(changed==='edit'||changed==='selection'));
  });
}

test('Unsupported image-only input does not replace the selected original text', async () => {
  const f=fixture('原有',{range:[0,2]});
  f.event('paste',{files:[alt()]});
  await waitFor(()=>f.toasts.some(x=>x.includes('支持 PNG')));
  assert.equal(f.reads(),'原有');
  assert.equal(f.dispatches.length,0);
});
