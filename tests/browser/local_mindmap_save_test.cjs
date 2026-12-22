'use strict';
// Run using Node with the published application source. Minimal synthetic DOM and
// held/failed IndexedDB transactions; no dependencies outside the repository.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),
  assert=require('node:assert/strict'),crypto=require('node:crypto'),test=require('node:test');
const assets=path.join(__dirname,'../../static/js');
const read=(name,override)=>fs.readFileSync(override||path.join(assets,name),'utf8');
const work=read('local-tools.js',process.env.BOOKSTARK_WORKBENCH_JS),
 store=read('local-drafts.js',process.env.BOOKSTARK_DRAFTS_JS),
 mind=read('mind-elixir/mind-elixir.umd.js'),
 common=read('editor-common.js',process.env.BOOKSTARK_EDITOR_COMMON_JS);
const tick=()=>new Promise(setImmediate);
async function settled(){for(let i=0;i<12;i++)await tick();}
function disk(){return {drafts:new Map(),contents:new Map(),writes:[],fail:false,heldWrite:null};}
function idbFor(d) {
 const db={createObjectStore(){return {createIndex(){}};},transaction(stores,access){
  const pending=[];const tx={objectStore(name){return {
   get(key){const r={};queueMicrotask(()=>{r.result=structuredClone(d[name].get(key));r.onsuccess?.()});return r;},
   put(data){assert.equal(access,'readwrite');pending.push(()=>{d[name].set(data.id,structuredClone(data));d.writes.push([name,data.id,data.revision??null]);});},
   index(){return {openCursor(){const r={},arr=Array.from(d[name].values()).sort((a,b)=>b.updated-a.updated);let i=0;
      function next(){r.result=i<arr.length?{value:structuredClone(arr[i++]),continue:()=>queueMicrotask(next)}:null;r.onsuccess?.();}
      queueMicrotask(next);return r;}};}}
  },abort(){tx.aborted=true;tx.onabort?.();}};
  async function complete(){if(access==='readwrite'&&d.heldWrite)await d.heldWrite;if(tx.aborted)return;
   if(access==='readwrite'&&d.fail){tx.error=Error('Synthetic full disk');tx.abort();return;}for(const write of pending)write();tx.oncomplete?.();}
  setImmediate(complete);return tx;
 }};
 return {open(){const r={result:db};setImmediate(()=>{r.onupgradeneeded?.();r.onsuccess?.();});return r;}};
}
async function boot(d,search){
 let mindModel, focused, seq=0;
 const timer=new Map(), intervals=new Map(), nodes=new Map();
 const output={mindOperations:[]};
 class El {
  constructor(tag,id=''){this.tagName=tag.toUpperCase();this.localName=tag;this.id=id;this.children=[];this.style={setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}};this.dataset={};this.attrs={};this.className='';this.events=new Map();this.offsetLeft=0;this.offsetTop=0;this.offsetWidth=100;this.offsetHeight=25;this._txt='';
   this.classList={add:(c)=>{this.className=[...new Set(this.className.split(' ').filter(Boolean).concat(c))].join(' ');},remove:(c)=>{this.className=this.className.split(' ').filter(v=>v&&v!==c).join(' ');},contains:c=>this.className.split(' ').includes(c),toggle:(c,v)=>{if(v??!this.classList.contains(c))this.classList.add(c);else this.classList.remove(c);}};}
  get childElementCount(){return this.children.filter(n=>n instanceof El).length;}get parentElement(){return this.parentNode;}get offsetParent(){return this.parentNode;} get firstChild(){return this.children[0];}get firstElementChild(){return this.children.find(n=>n instanceof El);}get lastElementChild(){return this.children.filter(n=>n instanceof El).at(-1);}
  get nextSibling(){const p=this.parentNode;return p?.children[p.children.indexOf(this)+1];} get previousSibling(){const p=this.parentNode;return p?.children[p.children.indexOf(this)-1];}
  get isContentEditable(){return this.contentEditable==='plaintext-only'||this.contentEditable==='true';}
  get innerText(){return this._txt;}set innerText(v){this._txt=v;}
  get textContent(){return this._txt;}set textContent(v){this._txt=v;}
  get innerHTML(){return this._html||'';}set innerHTML(v){this._html=v;this.replaceChildren();const one=v.match(/^<div id="(mindmap-el)"><\/div>$/);if(one){const child=new El('div',one[1]);nodes.set(child.id,child);this.append(child);}}
  remove(){if(this.parentNode){const p=this.parentNode;p.children=p.children.filter(n=>n!==this);this.parentNode=null;}}
  append(...ns){for(const n of ns){if(n instanceof El){if(n.localName==='#fragment'){this.append(...n.children);continue;}n.remove();n.parentNode=this;}this.children.push(n);}}
  appendChild(n){this.append(n);return n;}
  insertAdjacentElement(where,n){const p=this.parentNode;assert(p);n.remove();n.parentNode=p;const i=p.children.indexOf(this)+(where==='afterend'?1:0);p.children.splice(i,0,n);}
  replaceChildren(...ns){for(const n of this.children)if(n instanceof El)n.parentNode=null;this.children=[];this.append(...ns);}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}hasAttribute(k){return Object.hasOwn(this.attrs,k);}removeAttribute(k){delete this.attrs[k];}
  matches(s){if(s.startsWith('#'))return this.id===s.slice(1);if(s.startsWith('.'))return this.classList.contains(s.slice(1));if(s.startsWith('[data-nodeid='))return this.dataset.nodeid===s.slice(14,-2);const [tag,cl]=s.split('.');return this.localName===tag&&(!cl||this.classList.contains(cl));}
  closest(s){for(let n=this;n;n=n.parentNode)if(n.matches(s))return n;return null;}
  querySelectorAll(s){let arr=[];for(const n of this.children)if(n instanceof El){if(n.matches(s))arr.push(n);arr.push(...n.querySelectorAll(s));}return arr;}
  querySelector(s){const arr=this.querySelectorAll(s);if(arr.length)return arr[0];if(s==='i'||s==='h2')return this._decor??=new El(s);return null;}
  getBoundingClientRect(){return {left:0,top:0,right:100,bottom:25,width:100,height:25};}getClientRects(){return [this.getBoundingClientRect()];}
  addEventListener(k,f,capture=false){let ls=this.events.get(k)||[];ls.push({f,capture});this.events.set(k,ls);}
  removeEventListener(k,f){this.events.set(k,(this.events.get(k)||[]).filter(it=>it.f!==f));}
  dispatch(e){e.target=this;e.preventDefault=()=>{e.defaultPrevented=true;};e.stopPropagation=()=>{e.stopped=true;};let parents=[];for(let n=this;n;n=n.parentNode)parents.push(n);
   for(const n of [...parents].reverse()){for(const x of n.events.get(e.type)||[])if(x.capture)x.f(e);if(e.stopped)break;}
   if(!e.stopped)for(const n of parents){n['on'+e.type]?.(e);for(const x of n.events.get(e.type)||[])if(!x.capture)x.f(e);if(e.stopped||e.bubbles===false)break;}return e;
  }
  focus(){focused=this;} blur(){focused=null;return this.dispatch({type:'blur',bubbles:false});}
 }
 const win=new El('window'),document=new El('#document');win.append(document);document.body=new El('body');document.append(document.body);
 document.documentElement=new El('html');document.documentElement.lang='zh-CN';document.title='BookStark';document.createElement=tag=>new El(tag);
 document.createElementNS=(_,tag)=>new El(tag);document.createDocumentFragment=()=>new El('#fragment');
 document.createRange=()=>({selectNodeContents(n){n.focus();}});
 const get=id=>{if(nodes.has(id))return nodes.get(id);const node=new El('div',id);document.body.append(node);nodes.set(id,node);return node;};
 document.getElementById=get;document.querySelector=s=>document.body.querySelector(s);
 document.execCommand=(command,_ui,text)=>{assert.equal(command,'insertText');focused.innerText+=text;return true;};
 const clock=(steps,ms)=>{for(const [k,task] of [...steps])if(task.ms===ms){if(steps===timer)steps.delete(k);task.fn();}};
 const loc={search,origin:'https://fixture.invalid',href:''};
 const cx=vm.createContext({document,console,crypto:{randomUUID:()=>crypto.randomUUID()},URLSearchParams,Blob,File,FormData,navigator:{onLine:false},getComputedStyle:()=>({}),
   localStorage:{getItem:()=>null,setItem(){}}, history:{replaceState(_a,_b,u){loc.lastSavedUrl=u;}},location:loc,indexedDB:idbFor(d),
   setTimeout(fn,ms){timer.set(++seq,{fn,ms});return seq;},clearTimeout:id=>timer.delete(id),setInterval(fn,ms){intervals.set(++seq,{fn,ms});return seq;},clearInterval:id=>intervals.delete(id),
   __:t=>t==='editor.mindmap.new_name'?'新建思维导图':t, HTMLElement:El,
   Event:class{constructor(name){this.type=name;}},
   BSDialog:{async confirm2(){return true;},toast(message){throw new Error(message);}},BSActionDropdown:{closeAll(){}},
   getSelection:()=>({removeAllRanges(){},addRange(){}}),matchMedia:()=>({matches:false,addEventListener(){}}),
   addEventListener:win.addEventListener.bind(win),removeEventListener:win.removeEventListener.bind(win),dispatchEvent:e=>win.dispatch(e),
   fetch:()=>{throw new Error('fixture must not fetch');}
 });
 cx.window=cx;
 vm.runInContext(mind.replace('exports.default = MindElixir2;','exports.default = MindElixir2; exports.qaKeys=keypressInit; exports.qaHistory=operationHistory; exports.qaBus=createBus; exports.qaFill=fillParent;'),cx,{filename:'complete-published-mind-elixir.js'});
 const M=cx.MindElixir;
 const serializer=(name,end)=>common.slice(common.indexOf('function '+name+'('),common.indexOf('function '+end+'('));
 vm.runInContext('var mindElixirInstance;'+serializer('getMindElixirData','destroyMindElixir')+serializer('keepMindElixirTabInEditor','addMindElixirToolbarExtras'),cx);
 cx.BookStarkEditor={
   loadMindElixirAssets:f=>f(),getMindElixirData:cx.getMindElixirData,initMindElixir(raw){
     const input=raw?JSON.parse(raw):M.default.new('新建思维导图'); const m=Object.create(M.default.prototype);m.el=get('mindmap-el');
     m.container=new El('div');m.el.append(m.container);m.map=new El('div');m.container.append(m.map);m.nodes=new El('me-nodes');m.map.append(m.nodes);m.lines=new El('svg');m.labelContainer=new El('div');
     Object.assign(m,{nodeData:input.nodeData,direction:input.direction??M.SIDE,compact:input.compact??false,arrows:input.arrows||[],summaries:input.summaries||[],theme:input.theme||M.THEME,meta:input.meta,editable:true,before:{},newTopicName:'新节点',currentNodes:[],linkDiv(){},toCenter(){},scrollIntoView(){},unselectSummary(){},unselectArrow(){},bus:M.qaBus()});
     m.selection={select(items){m.currentNodes=[items].flat();m.bus.fire('selectNodes');},deselect(){m.currentNodes=[];m.bus.fire('unselectNodes');}};
     M.qaFill(m.nodeData);m.layout();M.qaKeys(m,true);M.qaHistory(m);
     m.container.addEventListener('keydown',cx.keepMindElixirTabInEditor,true);m.bus.addListener('operation',op=>output.mindOperations.push(op.name));
     mindModel=m;cx.mindElixirInstance=m;return m;
   }
 };
 vm.runInContext(store,cx,{filename:'public-local-drafts.js'});
 vm.runInContext(work,cx,{filename:'public-local-tools.js'});
 await settled();
 assert.equal(get('toolsLoading').hidden,true,'workbench mounted');
 const key=(key,fields={},el=mindModel.container)=>el.dispatch({type:'keydown',key,...fields});
 const startEdit=(text,topic=mindModel.nodeData)=>{mindModel.selectNode(mindModel.findEle(topic.id));key('F2');assert.equal(focused?.id,'input-box');focused.innerText=text;return focused;};
 const save=async()=>{key('s',{ctrlKey:true});await settled();};
 const use=(event)=>win.dispatch({type:event});
 const poll=async()=>{clock(timer,350);clock(intervals,1000);await settled();};
 return {get,loc,key,mind:mindModel,startEdit,poll,save,use,active:()=>focused,output,store:cx.BookStarkLocalDrafts};
}
const id='synthetic-existing-mindmap', root='synthetic-root', oldTitle='周末安排', newTitle='晚上整理读书笔记';
function existing(){
 const d=disk(),content=JSON.stringify({nodeData:{id:root,topic:oldTitle,children:[{id:'left',topic:'上午',direction:0},{id:'right',topic:'下午',direction:1}]},direction:2});
 d.drafts.set(id,{id,type:'mindmap',title:'模拟导图',revision:1,updated:123456789,bytes:Buffer.byteLength(content)});d.contents.set(id,{id,content});
 return d;
}
async function savedTopic(w){const data=await w.store.get(id);return {topic:JSON.parse(data.content).nodeData.topic,revision:data.revision};}
function state(w){return w.get('toolsStatus').dataset.state;}
const cur=w=>w.mind.getData().nodeData.topic;
const reopen=d=>boot(d,'?draft='+id);

for(const [label,mod] of [['Ctrl',{ctrlKey:true}],['Cmd',{metaKey:true}]]){
 test(label+'+S commits a focused topic via the original editor then writes one on-disk revision',async()=>{
  const d=existing(),w=await reopen(d),e=w.startEdit(newTitle);
  assert.equal(cur(w),oldTitle);assert.deepEqual(await savedTopic(w),{topic:oldTitle,revision:1});
  const stroke=w.key('s',mod,e);
  assert.equal(stroke.defaultPrevented,true);assert.equal(e.parentNode,null);assert.equal(w.active(),w.mind.container);
  assert.equal(cur(w),newTitle);assert.deepEqual(w.output.mindOperations,['beginEdit','finishEdit']);
  await settled();assert.equal(state(w),'saved');assert.deepEqual(await savedTopic(w),{topic:newTitle,revision:2});
  w.key('s',{...mod,repeat:true});await w.poll();
  assert.deepEqual(await savedTopic(w),{topic:newTitle,revision:2});
  assert.equal(cur(await reopen(d)),newTitle);assert.equal(d.writes.length,2);
 });
}

test('Ctrl+S in a brand-new map persists the typed name across a new load',async()=>{
 const d=disk(),w=await boot(d,'?type=mindmap'),e=w.startEdit('新图：采购清单');
 w.key('S',{ctrlKey:true},e);await settled();
 assert.match(w.loc.lastSavedUrl,/^\/tools\?draft=.+$/);assert.equal(d.drafts.size,1);
 const r=await boot(d,'?'+w.loc.lastSavedUrl.split('?')[1]);assert.equal(cur(r),'新图：采购清单');assert.equal(state(r),'saved');
});

test('Pending Ctrl+S is visibly saving and warns on reload; one write completes',async()=>{
 const d=existing(),w=await reopen(d),e=w.startEdit(newTitle);
 let release;d.heldWrite=new Promise(resolve=>{release=resolve;});
 try{
  w.key('s',{ctrlKey:true},e);await settled();
  assert.equal(cur(w),newTitle);assert.equal(state(w),'');
  assert.equal(w.get('toolsStatus').textContent,'tools.saving');
  assert.equal(d.writes.length,0);assert.equal(w.use('beforeunload').defaultPrevented,true);
  w.key('s',{ctrlKey:true,repeat:true});assert.deepEqual(await savedTopic(w),{topic:oldTitle,revision:1});
 }finally{release();d.heldWrite=null;}
 await settled();assert.equal(w.use('beforeunload').defaultPrevented,undefined);
 assert.deepEqual(await savedTopic(w),{topic:newTitle,revision:2});assert.equal(d.writes.length,2);
});

test('Failed Ctrl+S leaves the edited model, error, reload warning and a working retry',async()=>{
 const d=existing(),w=await reopen(d),e=w.startEdit(newTitle);d.fail=true;
 w.key('s',{ctrlKey:true},e);await settled();
 assert.equal(cur(w),newTitle);assert.equal(state(w),'error');assert.equal(w.get('toolsRetry').hidden,false);
 assert.deepEqual(await savedTopic(w),{topic:oldTitle,revision:1});
 assert.equal(w.use('beforeunload').defaultPrevented,true);await settled();assert.equal(state(w),'error');
 d.fail=false;w.get('toolsRetry').onclick();await settled();
 assert.deepEqual(await savedTopic(w),{topic:newTitle,revision:2});assert.equal(state(w),'saved');assert.equal(d.writes.length,2);
});

test('Ctrl+S is one undo step; undo/redo and persisted contents remain accurate',async()=>{
 const d=existing(),w=await reopen(d),e=w.startEdit(newTitle);w.key('s',{ctrlKey:true},e);await settled();
 w.key('z',{ctrlKey:true});assert.equal(cur(w),oldTitle);await w.save();
 assert.deepEqual(await savedTopic(w),{topic:oldTitle,revision:3});
 w.key('z',{ctrlKey:true,shiftKey:true});assert.equal(cur(w),newTitle);await w.save();
 assert.deepEqual(await savedTopic(w),{topic:newTitle,revision:4});
});

test('Usual Enter, tab inside editing, Escape cancellation, and normal blur still behave as before',async()=>{
 const d=existing(),w=await reopen(d);
 let e=w.startEdit('输入中');w.key('Tab',{},e);assert.equal(w.active(),e);assert.equal(e.innerText,'输入中\t');assert.equal(cur(w),oldTitle);
 w.key('Escape',{},e);assert.equal(cur(w),oldTitle);await w.poll();assert.equal(d.writes.length,0);
 e=w.startEdit('回车提交');w.key('Enter',{},e);assert.equal(cur(w),'回车提交');await w.save();assert.deepEqual(await savedTopic(w),{topic:'回车提交',revision:2});
 e=w.startEdit('普通失焦保存');e.blur();await w.poll();assert.deepEqual(await savedTopic(w),{topic:'普通失焦保存',revision:3});
});

test('Unchanged or empty topic saves do not write a duplicate or erase the topic',async()=>{
 const d=existing(),w=await reopen(d);
 w.key('s',{ctrlKey:true},w.startEdit(oldTitle));await settled();assert.equal(w.active(),w.mind.container);
 w.key('s',{metaKey:true},w.startEdit('   '));await settled();assert.equal(cur(w),oldTitle);
 assert.equal(d.writes.length,0);assert.deepEqual(await savedTopic(w),{topic:oldTitle,revision:1});
});

test('Composition, other key combinations and normal editing do not prematurely save',async()=>{
 const d=existing(),w=await reopen(d),e=w.startEdit('拼音尚未选字');
 for(const fields of [{ctrlKey:true,altKey:true},{metaKey:true,shiftKey:true},{ctrlKey:true,isComposing:true}]){
  w.key('s',fields,e);assert.equal(w.active(),e);assert.equal(cur(w),oldTitle);
 }
 w.key('x',{ctrlKey:true},e);w.key('a',{},e);assert.equal(cur(w),oldTitle);
 await w.poll();assert.equal(d.writes.length,0);e.innerText='选字完成';w.key('s',{ctrlKey:true},e);await settled();
 assert.deepEqual(await savedTopic(w),{topic:'选字完成',revision:2});
});

test('Only MindElixir topic input is closed; normal layout saves and child-node shortcuts work',async()=>{
 const d=existing(),w=await reopen(d);
 w.mind.selectNode(w.mind.findEle(root));w.key('Tab');const input=w.active();assert.equal(input.id,'input-box');
 input.innerText='晚餐';w.key('Enter',{},input);
 w.key('ArrowRight',{ctrlKey:true});assert.equal(w.mind.direction,1);await w.save();
 const model=(await reopen(d)).mind.getData();assert.equal(model.direction,1);assert.deepEqual(Array.from(model.nodeData.children,x=>x.topic),['上午','下午','晚餐']);
 const label=w.mind.nodes.children[0].constructor;const fake=new label('div','input-box');fake.classList.add('svg-label');fake.contentEditable='plaintext-only';
 w.mind.nodes.append(fake);fake.focus();w.key('s',{ctrlKey:true},fake);
 assert.equal(w.active(),fake);assert.equal(fake.parentNode,w.mind.nodes);
});
