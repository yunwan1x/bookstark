'use strict';

// The public adapter and actual canvas-editor clipboard routing/HTML importer.
// A synthetic DOM/canvas data sink keeps the fixtures isolated from all real
// clipboards, browser profiles, services and documents.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { deflateSync } = require('node:zlib');
const appFile = process.env.RICHDOC_JS || path.join(__dirname,'../../static/js/richdoc-editor.js');
const coreFile = process.env.CANVAS_EDITOR_VENDOR || path.join(__dirname,'../../static/js/canvas-editor/canvas-editor.umd.js');
const app = readFileSync(appFile,'utf8'), core = readFileSync(coreFile,'utf8');

function sourceBetween(first,last) {
  const i=core.indexOf(first),j=core.indexOf(last,i+first.length);
  assert.ok(i>=0 && j>i,first);
  return core.slice(i,j);
}
function sourceFunction(name) {
  const i=core.indexOf('function '+name+'('),j=core.indexOf('\n\t}',i);
  assert.ok(i>=0 && j>i,name);
  return core.slice(i,j+3);
}
const corePaste = sourceBetween('function pasteElement(host, elementList)', 'async function pasteByApi(host, options)');
const coreHTML = ['getDirectionByHTMLElement','convertTextAlignToRowFlex','convertTextNodeToElement','getElementListByHTML']
  .map(sourceFunction).join('\n');

// Tiny DOM for these well-formed synthetic clipboard fixtures, not a replacement
// for browser parsing. The code under test uses normal DOM/tag/attribute APIs.
const htmlEscape = s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const htmlUnescape = s=>s.replace(/&(?:amp|lt|gt|quot|nbsp);/g,c=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&nbsp;':'\u00a0'})[c]);
const voidTags = new Set(['IMG','BR','HR','META','LINK','INPUT','COL','BASE','SOURCE','EMBED']);
function makeTree(tag, text = '') {
  const attrs=new Map(), classes=new Set();
  let children=[], inline=new Map();
  const syncStyle=()=>{if(inline.size)attrs.set('style',[...inline].map(([k,v])=>k+':'+v).join(';'));else attrs.delete('style');};
  const node={
    nodeType: tag==='#text'?3:1, nodeName:tag.toUpperCase(),tagName:tag.toUpperCase(),parentNode:null,
    hidden:false,dataset:{},
    style:new Proxy({
      getPropertyValue:k=>inline.get(k)||'',
      removeProperty(k){inline.delete(k);syncStyle();},
      [Symbol.iterator]:()=>inline.keys()
    },{get:(target,key)=>key in target ? target[key] : inline.get(String(key).replace(/[A-Z]/g,c=>'-'+c.toLowerCase()))||'',
      set(_target,key,value){inline.set(String(key).replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),value);syncStyle();return true;}}),
    classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle(k,on){if(on)classes.add(k);else classes.delete(k);}},
    getAttribute:k=>attrs.get(k)??null,
    setAttribute(k,v){attrs.set(k,String(v));if(k==='style')inline=new Map(String(v).split(';').filter(x=>x.includes(':')).map(x=>[x.slice(0,x.indexOf(':')).trim(),x.slice(x.indexOf(':')+1).trim()]));},
    removeAttribute(k){attrs.delete(k);if(k==='style')inline.clear();},
    get attributes(){return [...attrs].map(([name,value])=>({name,value}));},
    get childNodes(){return children;},get children(){return children.filter(c=>c.nodeType===1);},
    get parentElement(){return node.parentNode?.nodeType===1?node.parentNode:null;},
    get nextSibling(){return node.parentNode?.childNodes[node.parentNode.childNodes.indexOf(node)+1]||null;},
    get textContent(){return node.nodeType===3?text:children.map(c=>c.textContent).join('');},
    set textContent(v){children=[];if(v)node.appendChild(makeTree('#text',String(v)));},
    get innerHTML(){return children.map(c=>c.outerHTML).join('');},
    set innerHTML(v){children=[];parseHTML(String(v),node);},
    get outerHTML(){if(node.nodeType===3)return htmlEscape(text);if(node.nodeName==='#FRAGMENT')return node.innerHTML;
      const t=tag.toLowerCase(), a=[...attrs].map(([k,v])=>' '+k+'="'+htmlEscape(v)+'"').join('');
      return '<'+t+a+'>'+ (voidTags.has(node.nodeName)?'':node.innerHTML+'</'+t+'>');},
    get src(){return attrs.get('src')||'';},get href(){const a=attrs.get('href');return a?new URL(a,'https://fixture.invalid/tools').href:'';},
    get width(){return parseInt(inline.get('width'))||Number(attrs.get('width'))||0;},
    get height(){return parseInt(inline.get('height'))||Number(attrs.get('height'))||0;},
    get colSpan(){return Number(attrs.get('colspan'))||1;},get rowSpan(){return Number(attrs.get('rowspan'))||1;},
    cloneNode(deep) {const copy=makeTree(tag,text);for(const [key,val] of attrs)copy.setAttribute(key,val);if(deep)children.forEach(c=>copy.appendChild(c.cloneNode(true)));return copy;},
    appendChild(c){c.parentNode=node;children.push(c);return c;},
    append(...parts){parts.forEach(p=>node.appendChild(typeof p==='string'?makeTree('#text',p):p));},
    remove(){if(node.parentNode){const p=node.parentNode;p.childNodes.splice(p.childNodes.indexOf(node),1);node.parentNode=null;}},
    attachShadow(){return node.appendChild(makeTree('#fragment'));},
    querySelectorAll(selector){
      const selectors=selector.split(',').map(x=>x.trim()), found=[];
      function matches(n,s){
        if(s==='*')return true;
        if(s.includes(' ')){const [p,target]=s.split(/\s+/);return n.nodeName===target.toUpperCase()&&n.parentNode?.nodeName===p.toUpperCase();}
        const [_,key,attribute]=s.match(/^([\w-]+)(?:\[([\w-]+)\])?$/)||[];
        return n.nodeName===key?.toUpperCase()&&(!attribute||n.getAttribute(attribute)!==null);
      }
      function visit(n){for(const child of n.children){if(selectors.some(s=>matches(child,s)))found.push(child);visit(child);}}
      visit(node);return found;
    },
    querySelector(q){return node.querySelectorAll(q)[0]||null;},getContext(){return null;},addEventListener(){},removeEventListener(){},focus(){}
  };
  if (tag==='template') Object.defineProperty(node,'content',{value:node});
  return node;
}
function parseHTML(value,root) {
  const tokens=value.match(/<!--[^]*?-->|<\/?[a-z][^>]*>|[^<]+/gi)||[];
  const stack=[root];
  for(const token of tokens){
    if(token.startsWith('<!--'))continue;
    if(token.startsWith('</')){
      const tag=token.slice(2,-1).trim().toUpperCase();
      if(stack.length>1 && stack.at(-1).nodeName===tag)stack.pop();
      continue;
    }
    if(token.startsWith('<')){
      const [,tag,attrs]=token.match(/^<([a-z][\w-]*)([^>]*?)\/?>$/i);
      const node=makeTree(tag.toLowerCase());
      for(const match of attrs.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g)){
        node.setAttribute(match[1].toLowerCase(),htmlUnescape(match[2]??match[3]??match[4]??''));
      }
      stack.at(-1).appendChild(node);
      if(!voidTags.has(node.nodeName))stack.push(node);
    } else stack.at(-1).append(makeTree('#text',htmlUnescape(token)));
  }
}

function png(w,h,rgb){
  function chunk(type, data){
    const name=Buffer.from(type),combined=Buffer.concat([name,data]),head=Buffer.alloc(4),tail=Buffer.alloc(4);
    let crc=0xffffffff;
    for(const n of combined){crc^=n;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    head.writeUInt32BE(data.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);
    return Buffer.concat([head,combined,tail]);
  }
  const hdata=Buffer.alloc(13);hdata.writeUInt32BE(w);hdata.writeUInt32BE(h,4);hdata[8]=8;hdata[9]=2;
  const row=Buffer.alloc(1+3*w);for(let x=0;x<w;x++)row.set(rgb,1+x*3);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',hdata),
    chunk('IDAT',deflateSync(Buffer.concat(Array(h).fill(row)))),chunk('IEND',Buffer.alloc(0))]);
}
const blue = png(17,11,[20,130,160]), orange=png(31,19,[222,122,10]);
const uri = bytes=>'data:image/png;base64,'+bytes.toString('base64');
class Transfer {
  types=[]; items=[]; data=new Map();
  constructor(deferred=false){this.deferred=deferred;}
  setData(type,value) {
    this.data.set(type,value);this.types.push(type);
    this.items.push({kind:'string',type,getAsString:fn=>this.deferred?setImmediate(()=>fn(value)):fn(value)});
  }
  getData(type){return this.data.get(type==='text'?'text/plain':type)||'';}
  appendFile(bytes,name='photo.png'){
    this.items.push({kind:'file',type:'image/png',getAsFile:()=>new File([bytes],name,{type:'image/png'})});
  }
}
class Clipboard {
  constructor(type,options){this.type=type;this.clipboardData=options.clipboardData;}
}
function delay(){let resolve;const promise=new Promise(ok=>{resolve=ok;});return {resolve,promise};}
const tick=()=>new Promise(setImmediate);
function imageHTML(bytes, extra=''){return '<img src="'+uri(bytes)+'" '+extra+'>';}
function computed(node) {
  return { display:['P','DIV','TABLE','H2','H1','UL','LI'].includes(node?.nodeName)?'block':'inline',
    color:node?.style.color||'rgb(0,0,0)',fontWeight:['STRONG','B'].includes(node?.nodeName)?'700':node?.style.fontWeight||'400',
    fontSize:'16px',fontStyle:'normal',textAlign:node?.style.textAlign||'left',verticalAlign:'middle',
    backgroundColor:'rgba(0, 0, 0, 0)',textDecorationLine:'none',width:'360px',height:'18px'};
}
async function mount({gates=new Map(),reject=new Set(),pasteBlocked=false,copyCache=null}={}){
  const outer=makeTree('div'), root=makeTree('div'), canvas=makeTree('canvas');
  const body=makeTree('body'), activeElement=makeTree('textarea'), notices=[];
  const data=[];const history=[];const loadOrder=[];let updates=0,pasteEvents=0, localReads=0,range={startIndex:0,endIndex:0};
  outer.clientWidth=1300;
  outer.querySelector=key=>({'.richdoc-shell':root,'.richdoc-canvas':canvas})[key]||null;
  const document={body,activeElement,baseURI:'https://fixture.invalid/tools',createElement:makeTree,addEventListener(){},removeEventListener(){}};
  const ElementType={IMAGE:'image',HYPERLINK:'hyperlink',TITLE:'title',LIST:'list',TABLE:'table',SEPARATOR:'separator',SUBSCRIPT:'subscript',SUPERSCRIPT:'superscript'};
  const RowFlex={LEFT:'left',CENTER:'center',RIGHT:'right'};
  function append(elements) { history.push(elements.length);data.push(...elements);updates++; }
  class CanvasEditor {
    override = {};
    listener = {};
    command = {
      getRange:()=>({...range}),
      getWordCount:()=>data.length,
      executeImage:img=>append([{type:'image',...img}]),
      getValue:()=>({version:'1.3.0',data:{main:data},options:{}})
    };
  }
  const sandbox=vm.createContext({
    document,URL,File,Uint8Array,atob,decodeURIComponent,DataTransfer:class extends Transfer{constructor(){super(true);}},ClipboardEvent:Clipboard,
    localStorage:{getItem:()=>null},setTimeout,clearTimeout,
    BSDialog:{toast:(...msg)=>notices.push(msg)},
    'canvas-editor':{default:CanvasEditor,EditorZone:{},EditorMode:{EDIT:'edit'},RowFlex,ElementType},
    Image:class{
      set src(value){
        queueMicrotask(()=>{
          const b=Buffer.from(value.split(',')[1]||'','base64');
          if(b.length>24 && b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'){
            this.naturalWidth=b.readUInt32BE(16);this.naturalHeight=b.readUInt32BE(20);
            this.onload();
          } else this.onerror();
        });
      }
    },
    getComputedStyle:computed,RowFlex,ElementType,TextDirection:{LTR:'ltr',RTL:'rtl'},ListType:{UL:'ul',OL:'ol'},
    INLINE_NODE_NAME:['IMG','SPAN','A'],ControlComponent:{CHECKBOX:'checkbox',RADIO:'radio'},
    titleNodeNameMapping:{H2:'second'},VIRTUAL_ELEMENT_TYPE:['title','list'],
    formatElementContext(){},visitElementTree(){},getUUID:()=> 'list-test',
    getClipboardData:()=>copyCache,removeClipboardData(){},normalizeLineBreak:s=>s,
    getIsClipboardContainFile:dt=>dt.items.some(x=>x.kind==='file'),
    fetch(){throw Error('local clipboard must not use the network');}
  });
  sandbox.window=sandbox;
  vm.runInContext(app,sandbox,{filename:appFile});
  const editor = await sandbox.BookStarkRichDoc.mount(outer,sandbox.BookStarkRichDoc.defaultContent(),{
    localFile:async file=>{
      const b=Buffer.from(await file.arrayBuffer()),sig=b.equals(blue)?'blue':b.equals(orange)?'orange':'invalid';
      localReads++;
      if(gates.has(sig))await gates.get(sig).promise;
      if(reject.has(sig))throw Error('simulated local image limit');
      loadOrder.push(sig);
      return {url:uri(b)};
    }
  });
  const dispatch = vm.runInContext(coreHTML+'\n'+corePaste+';pasteByEvent',sandbox,{filename:'exact-vendored-html-and-events.js'});
  const draw={
    isReadonly:()=>false,isDisabled:()=>false,getControl:()=>({getIsDisabledPasteControl:()=>pasteBlocked}),
    getRange:()=>({getRange:()=>range,getIsSelectAll:()=>true}),
    getElementList:()=>data,getOriginalInnerWidth:()=>600,getOptions:()=>({}),getOverride:()=>editor.instance.override,
    insertElementList:append
  };
  activeElement.dispatchEvent=event=>{
    pasteEvents++;
    event.target=activeElement;
    dispatch({getDraw:()=>draw,input:value=>append([{value}])},event);
    return true;
  };
  async function paste({html='',plain='',native,dontWait=false}){
    const transfer=new Transfer();
    // Some browsers expose an image-file MIME entry before the HTML entry.
    if(native)transfer.appendFile(native);
    if(plain)transfer.setData('text/plain',plain);
    if(html)transfer.setData('text/html',html);
    activeElement.dispatchEvent(new Clipboard('paste',{clipboardData:transfer}));
    if(!dontWait)await editor.flushUploads();
  }
  return {paste, editor, data, history, notices, loadOrder, content:()=>JSON.parse(editor.getContent()).data.main,
    reads:()=>localReads, count:()=>updates, events:()=>pasteEvents, move(){range={startIndex:1,endIndex:1};},
    type(value){append([{value}]);editor.instance.listener.contentChange();}};
}
const visible = entries=>entries.map(e=>e.type==='image'?'['+(e.value===uri(blue)?'蓝':e.value===uri(orange)?'橙':'外链')+']':e.type==='hyperlink'?e.valueList.map(v=>v.value).join(''):e.value).join('');

test('normal mixed text and PNG keep paragraphs, surrounding inline words, format, link and natural size in one insert',async()=>{
  const a=await mount();
  await a.paste({html:'<p>起笔 <strong>保留粗体</strong>'+imageHTML(blue)+' 后句</p><p><a href="https://example.test/notes">普通链接</a> 结束</p>',plain:'起笔 保留粗体 后句\n普通链接 结束'});
  const doc=a.content();
  assert.equal(visible(doc),'起笔 保留粗体[蓝] 后句\n普通链接 结束');
  assert.ok(doc.some(x=>x.value==='保留粗体'&&x.bold));
  assert.ok(doc.some(x=>x.type==='hyperlink'&&x.url==='https://example.test/notes'));
  const img=doc.find(e=>e.type==='image');assert.deepEqual([img.width,img.height],[17,11]);
  assert.equal(a.count(),1);assert.equal(a.events(),2);assert.deepEqual(a.notices,[]);
});

test('reverse decode completion and duplicate clipboard file mime do not reorder or duplicate two pictures',async()=>{
  const blueGate=delay(), orangeGate=delay();
  const a=await mount({gates:new Map([['blue',blueGate],['orange',orangeGate]]),copyCache:{text:'甲乙丙',elementList:[{value:'wrong stale cache'}]}});
  await a.paste({html:'<p>甲'+imageHTML(blue)+'乙'+imageHTML(orange)+'丙</p>',plain:'甲乙丙',native:blue,dontWait:true});
  await tick();orangeGate.resolve();await tick();assert.deepEqual(a.loadOrder,['orange']);assert.equal(a.count(),0);
  blueGate.resolve();await a.editor.flushUploads();
  assert.deepEqual(a.loadOrder,['orange','blue']);
  assert.equal(visible(a.content()),'甲[蓝]乙[橙]丙');assert.equal(a.count(),1);assert.equal(a.reads(),2);
});

test('normal table layout and position survive mixed clipboard paste',async()=>{
  const a=await mount();
  await a.paste({html:'<p>表头前</p><table><tr><td>合成表格</td><td>'+imageHTML(orange,'width="62"')+'</td></tr></table><p>表格后</p>'});
  const answer=a.content(), t=answer.find(x=>x.type==='table');
  assert.ok(t);assert.equal(t.trList.length,1);assert.equal(t.trList[0].tdList.length,2);
  assert.equal(visible(t.trList[0].tdList[0].value),'合成表格');
  const img=t.trList[0].tdList[1].value[0];assert.deepEqual([img.type,img.width,img.height],['image',62,38]);
  assert.equal(a.count(),1);assert.ok(visible(answer).endsWith('表格后'));
});

test('explicit clipboard CSS dimensions agree with the existing image width limit and ratio',async()=>{
  const a=await mount();
  await a.paste({html:'<p>预览'+imageHTML(blue,'width="99" height="99" style="width: 850px; height: 550px"')+'说明</p>'});
  const inserted=a.content().find(x=>x.type==='image');
  assert.deepEqual([inserted.width,inserted.height],[720,466]);
  assert.equal(visible(a.content()),'预览[蓝]说明');
});

test('invalid or rejected local pictures do not take valid neighboring text with them',async()=>{
  const a=await mount({reject:new Set(['orange'])});
  await a.paste({html:'<p>一<img src="data:image/png;base64,bm90IHBuZw==">二'+imageHTML(orange)+'三'+imageHTML(blue)+'四</p>'});
  assert.equal(visible(a.content()),'一二三[蓝]四');
  assert.equal(a.count(),1);assert.match(a.notices[0][0],/部分图片无法读取/);
});

test('ordinary plain text, ordinary rich text and external-only img do not run the mixed local converter',async()=>{
  const a=await mount();await a.paste({plain:'普通中文'});
  const b=await mount();await b.paste({html:'<p>普通<strong>粗体</strong></p>'});
  const c=await mount();await c.paste({html:'<p>图前<img width="20" height="10" src="https://example.test/photo.png">图后</p>'});
  assert.equal(visible(a.content()),'普通中文');assert.equal(visible(b.content()),'普通粗体');assert.equal(visible(c.content()),'图前[外链]图后');
  for(const x of [a,b,c]){assert.equal(x.reads(),0);assert.equal(x.events(),1);}
});

test('file-only image and one image without surrounding text keep their original one-image route',async()=>{
  const a=await mount();await a.paste({native:blue});
  const b=await mount();await b.paste({html:'<p>'+imageHTML(orange)+'</p>'});
  assert.equal(visible(a.content()),'[蓝]');assert.equal(visible(b.content()),'[橙]');
  for(const x of [a,b]){assert.equal(x.reads(),1);assert.equal(x.events(),1);assert.equal(x.count(),1);}
});

test('typing, moving the selection, replacing the pending paste or closing the editor prevents late insert',async()=>{
  for(const action of ['type','move','replace','close']){
    const g=delay(),a=await mount({gates:new Map([['blue',g]])});
    await a.paste({html:'<p>旧请求'+imageHTML(blue)+'</p>',dontWait:true});await tick();
    if(action==='type')a.type('后来输入');
    else if(action==='move')a.move();
    else if(action==='replace')await a.paste({plain:'后来粘贴',dontWait:true});
    else a.editor.destroy();
    g.resolve();await a.editor.flushUploads();
    assert.equal(a.events(),action==='replace'?2:1,action);
    assert.equal(visible(a.content()),action==='type'?'后来输入':action==='replace'?'后来粘贴':'',action);
  }
});

test('default vendor paste restriction remains in effect and existing markup is read locally',async()=>{
  const a=await mount({pasteBlocked:true});
  await a.paste({html:'<p>不得插入'+imageHTML(blue)+'</p>'});
  assert.equal(a.count(),0);
});
