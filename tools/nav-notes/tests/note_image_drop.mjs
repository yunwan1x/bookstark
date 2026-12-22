import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const web = process.env.NAV_NOTES_WEB || fileURLToPath(new URL('../web/', import.meta.url));
const load = rel => import(pathToFileURL(path.join(web, rel)));
const {bindPictures} = await load('features/notes/images.js');
const {EditorState, history, undo, redo} = await load('vendor/codemirror.js');
const pngs = [
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==',
];
const image = (i=0) => new File([Buffer.from(pngs[i], 'base64')], 'test-'+i+'.png', {type:'image/png'});
const note = '项目预算：不要改\n照片放在这里：\n报告结尾';
const third = note.indexOf('报告');
const before = note.indexOf('不要改'), after = before+'不要改'.length;
const marker = id => '![](attachment://'+id+')';
const wait = async check => {
  for (let i=0;i<300;i++) { if (check()) return; await new Promise(r=>setTimeout(r,3)); }
  throw new Error('synthetic drop did not settle');
};
const gate = () => { let resolve; const promise = new Promise(r=>{resolve=r;}); return {resolve,promise}; };

// A layout stub supplies a precise point-to-offset answer. The bound production
// handlers, file bytes, CodeMirror document changes/selection and undo are real.
function fixture({coords=[[12,35,third]],selection=[before,after],write}={}) {
  const saved=[],readCoords=[],events=[],toasts=[],outside={},target={},nodes=new Map();
  const on=new Map(),viewOn=new Map(); let dialog, picker;
  const node=() => ({addEventListener(){},setAttribute(){},append(){},close(){},showModal(){},
    querySelector(selector){if(!nodes.has(selector))nodes.set(selector,node());return nodes.get(selector);},
    click(){this.onclick?.();}});
  globalThis.document={getElementById(id){return id==='toast'?{set textContent(t){toasts.push(t);}}:node();},
    body:{append(){}},querySelectorAll:()=>[],
    createElement(tag){if(tag==='dialog')return (dialog=node());if(tag==='input')return (picker=node());return node();}};
  globalThis.window={BookStark:{images:{async write(id,bytes){saved.push(id);if(write)await write(id,bytes);}}}};
  const newState = (doc,anchor,head=anchor) => EditorState.create({doc,selection:{anchor,head},extensions:[history()]});
  const view={state:newState(note,...selection),hasFocus:true,contentDOM:{contains:o=>o===target},
    dom:{isConnected:true,contains:o=>o===target,addEventListener:(k,cb)=>viewOn.set(k,cb)},
    posAtCoords(p){readCoords.push({...p});return coords.find(([x,y])=>p.x===x&&p.y===y)?.[2]??null;},
    focus(){this.hasFocus=true;},dispatch(tr){this.state=tr.startState?tr.state:this.state.update(tr).state;events.push(this.state.doc.toString());}};
  view.dispatch=view.dispatch.bind(view);
  const form={addEventListener:(k,cb)=>on.set(k,cb)};
  bindPictures(view,form);
  function fire(k,{files=[image()],x=12,y=35,t=target,types=['Files']}={}) {
    const dt={types,files,dropEffect:'none',getData:()=>''};
    const e={target:t,dataTransfer:dt,clientX:x,clientY:y,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;}};
    on.get(k)(e);return e;
  }
  return {view,events,saved,readCoords,toasts,outside,fire,doc:()=>view.state.doc.toString(),
    blur(){view.hasFocus=false;viewOn.get('focusout')({relatedTarget:outside});},
    reset(){on.get('editor-reset')();view.state=newState('另一条速记',0);},
    pick(files){on.get('pick-image')();dialog.querySelector('#choosePics').click();picker.files=files;picker.onchange();}};
}

test('dropping at a later paragraph preserves unrelated selected text; one real undo/redo',async()=>{
  const f=fixture();const e=f.fire('drop');assert(e.prevented&&e.stopped);
  await wait(()=>f.events.length===1);
  const expected=note.slice(0,third)+marker(f.saved[0])+'\n'+note.slice(third);
  assert.equal(f.doc(),expected);assert.deepEqual(f.readCoords,[{x:12,y:35}]);
  assert(undo(f.view));assert.equal(f.doc(),note);
  assert(redo(f.view));assert.equal(f.doc(),expected);
});

test('drop inside the old selection inserts without deleting either side; zero and EOF are valid',async()=>{
  for(const at of [before+1,0,note.length]){
    const f=fixture({coords:[[12,35,at]]});f.fire('drop');await wait(()=>f.events.length===1);
    const prefix=at===0?'':'\n';
    assert.equal(f.doc(),note.slice(0,at)+prefix+marker(f.saved[0])+'\n'+note.slice(at));
  }
});

test('outside the editor, unmeasurable and non-file drops never change the note or save an image',async()=>{
  const f=fixture();const outside=f.fire('dragover',{t:f.outside});
  assert(outside.prevented);assert.equal(outside.dataTransfer.dropEffect,'none');
  assert.equal(f.fire('dragover').dataTransfer.dropEffect,'copy');
  f.fire('drop',{t:f.outside});assert.deepEqual(f.readCoords,[]);
  f.fire('drop',{x:120});f.fire('drop',{x:NaN});
  assert.deepEqual(f.readCoords,[{x:120,y:35}]);
  assert.equal(f.fire('drop',{files:[],types:['text/plain']}).prevented,undefined);
  assert.equal(f.doc(),note);assert.equal(f.saved.length,0);
});

test('two images in one drop keep order and undo atomically',async()=>{
  const f=fixture();f.fire('drop',{files:[image(),image(1)]});await wait(()=>f.events.length===1);
  assert.notEqual(f.saved[0],f.saved[1]);assert.equal(f.doc(),note.slice(0,third)+
    marker(f.saved[0])+'\n'+marker(f.saved[1])+'\n'+note.slice(third));
  assert(undo(f.view));assert.equal(f.doc(),note);
});

test('quick second drop is mapped through the first insertion at same, earlier and later points',async()=>{
  for(const [first,second] of [[0,0],[third,0],[0,third]]){
    const g=gate();let calls=0;
    const f=fixture({coords:[[12,35,first],[24,35,second]],write:()=>++calls===1?g.promise:undefined});
    f.fire('drop');await wait(()=>f.saved.length===1);
    f.fire('drop',{files:[image(1)],x:24});g.resolve();await wait(()=>f.events.length===2);
    const a=marker(f.saved[0])+'\n',b=marker(f.saved[1])+'\n';
    const expected=first===second?a+b+note:first===0?a+note.slice(0,third)+b+note.slice(third):b+note.slice(0,third)+a+note.slice(third);
    assert.equal(f.doc(),expected);
  }
});

for(const which of ['focus','selection','edited','other note','detached']){
  test('pending drop does not edit a stale '+which,async()=>{
    const g=gate(),f=fixture({write:()=>g.promise});
    f.fire('drop');await wait(()=>f.saved.length===1);
    assert(f.fire('submit').prevented);
    if(which==='focus'){f.blur();f.view.focus();}
    if(which==='selection')f.view.dispatch({selection:{anchor:0}});
    if(which==='edited')f.view.dispatch({changes:{from:0,insert:'新内容'}});
    if(which==='other note')f.reset();
    if(which==='detached')f.view.dom.isConnected=false;
    const original=f.doc();g.resolve();await wait(()=>f.toasts.some(s=>s.includes('位置已变化')));
    assert.equal(f.doc(),original);assert.equal(f.fire('submit').prevented,undefined);
  });
}

test('rejected file write preserves text and selection, and an ordinary retry works',async()=>{
  let first=true;const f=fixture({write(){if(first){first=false;throw Error('合成失败');}}});
  f.fire('drop');await wait(()=>f.toasts.includes('合成失败'));
  assert.equal(f.doc(),note);assert.equal(f.events.length,0);
  assert.deepEqual([f.view.state.selection.main.from,f.view.state.selection.main.to],[before,after]);
  f.fire('drop');await wait(()=>f.events.length===1);assert(f.doc().includes('不要改'));
});

test('the regular photo picker still replaces the selected text; no pointer lookup',async()=>{
  const f=fixture();f.pick([image()]);await wait(()=>f.events.length===1);
  assert.equal(f.doc(),note.slice(0,before)+'\n'+marker(f.saved[0])+'\n'+note.slice(after));
  assert.deepEqual(f.readCoords,[]);
});
