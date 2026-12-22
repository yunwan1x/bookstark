'use strict';
// Run with: node tools/qr-material-workbench/tests/scan.cjs [candidate HTML] [original HTML]
// Uses the page's normal control handlers and a real Canvas/SVG rasterizer.
// Optional BOOKSTARK_QR_ZBAR=1 uses the system libzbar + Python as a second decoder.
// Optional BOOKSTARK_QR_PDF=1 rasterizes actual downloads with Poppler's pdftoppm.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {createCanvas, loadImage} = require('@napi-rs/canvas');

const [candidate = path.resolve(__dirname, '../web/index.html'), original] = process.argv.slice(2);
const decoder = path.resolve(__dirname, '../../qr-studio/web/qr-engine.js');
const artifacts = process.env.BOOKSTARK_QR_ARTIFACTS;
const useZbar = process.env.BOOKSTARK_QR_ZBAR === '1';
const usePdf = process.env.BOOKSTARK_QR_PDF === '1';
const sha = b => createHash('sha256').update(b).digest('hex');
const qrSandbox = {window:{}, TextDecoder, TextEncoder, Uint8Array, Uint8ClampedArray};
const decoderSource=fs.readFileSync(decoder,'utf8');
vm.runInNewContext(decoderSource, qrSandbox);
const scanner = qrSandbox.window.QREngine.decodeRGBA;
const context2D = createCanvas(2,2).getContext('2d').constructor;

function start(html){
 const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 assert.equal(scripts.length,2);
 const els=new Map(),downloads=[],blobs=new Map(),timers=[],storage=new Map();
 let serial=0, clipboard="";
 class Elem {
   constructor(tag){
    this.tagName=tag.toUpperCase();this.children=[];this.childNodes=this.children;
    this.dataset={};this.classList={toggle(){}};
    this.events=new Map();this.style={};this.checked=false;this.value='';this.textContent='';
    if(tag==='canvas')this.canvas=createCanvas(320,320);
   }
   set id(s){this._id=s;if(s)els.set(s,this);}get id(){return this._id??'';}
   set innerHTML(s){
    this._html=s;this.children.length=0;
    if(this.tagName==='DIV'&&s.includes('<table')){const t=new Elem('table');t.offsetWidth=64;t.offsetHeight=64;this.children.push(t);}
   }
   get innerHTML(){return this._html??'';}
   set width(n){if(this.canvas)this.canvas.width=n;}get width(){return this.canvas?.width;}
   set height(n){if(this.canvas)this.canvas.height=n;}get height(){return this.canvas?.height;}
   getContext(t){return this.canvas.getContext(t);}
   toDataURL(t){return this.canvas.toDataURL(t);}
   appendChild(n){this.children.push(n);n.parentNode=this;return n;}
   remove(){const a=this.parentNode?.children;if(a?.includes(this))a.splice(a.indexOf(this),1);}
   replaceWith(n){if(this.parentNode){const a=this.parentNode.children;const i=a.indexOf(this);if(i>=0)a.splice(i,1,n);n.parentNode=this.parentNode;}}
   addEventListener(name,cb){if(!this.events.has(name))this.events.set(name,[]);this.events.get(name).push(cb);}
   fire(name){assert.ok(this.events.get(name)?.length,'No original handler for '+this.id+' '+name);for(const cb of this.events.get(name))cb({target:this});}
   click(){if(this.tagName==='A'){const b=blobs.get(this.href);assert.ok(b);downloads.push({name:this.download,blob:b});}else this.fire('click');}
   closest(q){return q==='.type-btn' && this.dataset.type ? this : null;}
   insertAdjacentHTML(){}
   querySelector(q){if(!this.children.some(n=>n.dataQ===q)){const b=new Elem('button');b.dataQ=q;this.appendChild(b);}return this.children.find(n=>n.dataQ===q);}
 }
 const body=new Elem('body');
 for(const m of html.matchAll(/<(\w+)\b([^>]*?\bid="([^"]+)"[^>]*)>/g)){
   if(els.has(m[3]))continue;
   const n=new Elem(m[1]); n.id=m[3]; const attrs=m[2];
   n.value=attrs.match(/(?:^|\s)value="([^"]*)"/)?.[1] ?? '';
   if(m[1]==='select'){
    const tail=html.slice(m.index+m[0].length,html.indexOf('</select>',m.index+m[0].length));
    const options=[...tail.matchAll(/<option value="([^"]+)"([^>]*)>/g)].map(x=>({v:x[1],selected:x[2].includes('selected')}));
    n.value=(options.find(x=>x.selected)??options[0])?.v??'';
   }
   body.appendChild(n);
 }
 const types=[...html.matchAll(/data-type="([a-z]+)"/g)].map(m=>{const n=new Elem("button");n.dataset.type=m[1];return n;});
 const sb={document:{
   body,documentElement:new Elem('html'),readyState:'complete',
   getElementById:k=>els.get(k),createElement:t=>new Elem(t),querySelectorAll:q=>q===".type-btn"?types:[],
  },window:{isSecureContext:true},navigator:{userAgent:"isolated QA",clipboard:{writeText:async value=>{clipboard=value;}}},
  console,TextEncoder,TextDecoder,structuredClone,CanvasRenderingContext2D:context2D,
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
  setTimeout:(fn,ms)=>{if(ms===0)timers.push(fn);return 1;},
  atob,Blob,URL:{createObjectURL(b){const k='blob:fake-'+ ++serial;blobs.set(k,b);return k;},revokeObjectURL(k){blobs.delete(k);}}};
 const context=vm.createContext(sb);
 for(const s of scripts)vm.runInContext(s,context);
 for(const f of timers.splice(0))f();
 const el=id=>els.get(id);
 const fields=()=>el('form-area').children.flatMap(n=>n.children).filter(n=>['INPUT','TEXTAREA','SELECT'].includes(n.tagName));
 const setField=(n,value)=>{
    assert.ok(n);
    if(typeof value==='boolean') n.checked=value;
    else n.value=value;
    n.fire('input');
 };
 return {
  enter(text){setField(fields()[0],text);assert.equal(el('spec-preview').textContent,text);return this.status();},
  fill(type,values){
    const btn=types.find(n=>n.dataset.type===type);
    assert.ok(btn);
    for(const fn of el('type-grid').events.get('click')) fn({target:btn});
    const controls=fields();
    assert.equal(controls.length,values.length);
    values.forEach((value,i)=>setField(controls[i],value));
  },
  raw:()=>el('spec-preview').textContent,
  scratchNodes:()=>body.children.filter(n=>n.style.cssText?.includes('left:-9999px')).length,
  batch(values){
    el('batch-input').value=values.join('\n');
    el('batch-generate-btn').click();
    assert.equal(el('batch-pdf-btn').disabled,false);
    return el('batch-grid').children.map(n=>n.children[0]);
  },
  async copySvg(){
    el('copy-svg-btn').click();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(el('footer-status').textContent,'SVG 已复制');
    return clipboard;
  },
  option(id,value){const n=el(id);if(typeof value==='boolean')n.checked=value;else n.value=String(value);n.fire('change');return this.status();},
  status(){return {meta:el('qr-meta').textContent,status:el('footer-status').textContent,level:el('err-out').textContent};},
  async save(format){el(format==='batch-pdf'?'batch-pdf-btn':'download-'+format+'-btn').click();const {name,blob}=downloads.pop();return {name,data:Buffer.from(await blob.arrayBuffer())};},

 };
}

async function pixels(data,crop){
 const img=await loadImage(data),[x,y,w,h]=crop??[0,0,img.width,img.height];
 const c=createCanvas(w,h),cx=c.getContext('2d');
 cx.drawImage(img,x,y,w,h,0,0,w,h);
 const rgba=cx.getImageData(0,0,w,h).data;
 for(let i=0;i<rgba.length;i+=4){const a=rgba[i+3]/255;for(let b=0;b<3;b++)rgba[i+b]=Math.round(rgba[i+b]*a+255*(1-a));rgba[i+3]=255;}
 return {width:w,height:h,rgba};
}


function readNumericTable(source, prefix){
  const start = source.indexOf(prefix);
  assert(start >= 0,'QR RS table not found');
  const bracket = source.indexOf('[',start);
  let depth = 0;
  for(let i=bracket;i<source.length;i++){
    if(source[i]==='[') depth++;
    if(source[i]===']' && --depth===0) return JSON.parse(source.slice(bracket,i+1));
  }
  assert.fail('QR RS table was not closed');
}
function checkBlockLayouts(html){
  const rs=readNumericTable(html,'j.RS_BLOCK_TABLE=');
  const reference=readNumericTable(decoderSource,'[[1,26,19],[1,26,16],[1,26,13],[1,26,9],');
  assert.equal(rs.length,160);
  assert.deepEqual(rs,reference,'all forty versions and four ECL agree with the independent QR encoder');
  assert.deepEqual(rs[(15-1)*4+3],[11,36,12,7,37,13]);
  return rs.length;
}
function qrFormat(p, count, margin=4){
  // Sample the ISO format bits on a visible vertical copy of the format field.
  const cell = p.width / (count + 2*margin);
  const find = (x,y) => p.rgba[(Math.floor((y+margin+.5)*cell)*p.width+Math.floor((x+margin+.5)*cell))*4] < 128;
  let v = 0;
  for(let i=0;i<15;i++){
    const y = i<6 ? i : i<8 ? i+1 : count-15+i;
    if(find(8,y)) v |= 1 << i;
  }
  return (((v ^ 0x5412) >> 10) >> 3) & 3;
}
function zbarScan(frame){
  const header = Buffer.from('P5\n'+frame.width+' '+frame.height+'\n255\n');
  const gray = Buffer.alloc(frame.width*frame.height);
  for(let i=0,j=0;i<frame.rgba.length;i+=4,j++){
    gray[j] = Math.round((frame.rgba[i]*299 + frame.rgba[i+1]*587 + frame.rgba[i+2]*114)/1000);
  }
  const py = [
    'import ctypes as c, ctypes.util, sys',
    'P=c.c_void_p; U=c.c_uint; I=c.c_int; L=c.c_ulong',
    'lib=c.CDLL(ctypes.util.find_library("zbar") or "libzbar.so.0")',
    'def sig(name, result, *args):',
    ' f=getattr(lib,name); f.restype=result; f.argtypes=list(args); return f',
    'read=sys.stdin.buffer',
    'assert read.readline().strip()==b"P5"',
    'w,h=map(int,read.readline().split()); assert read.readline().strip()==b"255"',
    'data=read.read(); assert len(data)==w*h',
    'buf=c.create_string_buffer(data)',
    'sc=sig("zbar_image_scanner_create",P)(); im=sig("zbar_image_create",P)()',
    'try:',
    ' sig("zbar_image_set_format",None,P,U)(im,int.from_bytes(b"Y800","little"))',
    ' sig("zbar_image_set_size",None,P,U,U)(im,w,h)',
    ' sig("zbar_image_set_data",None,P,P,L,P)(im,c.cast(buf,P),len(data),None)',
    ' if sig("zbar_scan_image",I,P,P)(sc,im)>0:',
    '  sym=sig("zbar_image_first_symbol",P,P)(im)',
    '  ptr=sig("zbar_symbol_get_data",P,P)(sym)',
    '  n=sig("zbar_symbol_get_data_length",U,P)(sym)',
    '  if sig("zbar_symbol_get_type",I,P)(sym)==64: sys.stdout.buffer.write(c.string_at(ptr,n))',
    'finally:',
    ' sig("zbar_image_destroy",None,P)(im)',
    ' sig("zbar_image_scanner_destroy",None,P)(sc)',
  ].join('\n');
  const out=execFileSync('python3',['-c',py],{input:Buffer.concat([header,gray]),timeout:10000});
  return out.length ? out : null;
}
async function scan(data, {second=false, crop=null}={}){
  const frame = await pixels(data,crop);
  const raw = scanner(frame.rgba,frame.width,frame.height);
  const zbar = useZbar && second ? zbarScan(frame) : null;
  if(!raw) return {frame, value:null,zbar};
  const originalBytes = Buffer.from(raw.binaryData);
  let strict = null;
  try{strict = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(originalBytes);}catch{}
  return {frame, value:{text:raw.data,strict,bytes:originalBytes,version:raw.version,chunks:raw.chunks},zbar};
}
function checkDecoded(result, expected, label, second=false){
  assert.equal(result.value?.text,expected,label);
  assert.equal(result.value?.strict,expected,label+' strict UTF-8');
  assert.deepEqual(result.value.bytes,Buffer.from(expected),label+' exact bytes');
  if(useZbar && second) assert.deepEqual(result.zbar,Buffer.from(expected),label+' ZBar');
}
async function checkFinders(data,n,opt){
  const png = await loadImage(data), c=createCanvas(png.width,png.height), cx=c.getContext('2d');
  cx.drawImage(png,0,0);
  const cell=png.width/(n+8);
  const pixel=(x,y)=>Array.from(cx.getImageData(Math.floor(x*cell),Math.floor(y*cell),1,1).data);
  assert.equal(pixel(.5,.5)[3],opt.transparent?0:255,'quiet zone alpha');
  return [[0,0],[n-7,0],[0,n-7]].map(([x,y])=>
    Array.from({length:7},(_,i)=>pixel(4+x+i+.5,4+y+3.5)));
}
// Redraw only the measured module centers for jsQR's optical detector at v40.
// The untouched download is also scanned directly by ZBar when requested.
function sampledGrid(frame,n){
  const step=6, margin=4, c=createCanvas((n+margin*2)*step,(n+margin*2)*step);
  const ctx=c.getContext('2d'),cell=frame.width/(n+margin*2);
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle='#000';
  for(let y=0;y<n;y++){
    for(let x=0;x<n;x++){
      const i=(Math.floor((y+margin+.5)*cell)*frame.width+Math.floor((x+margin+.5)*cell))*4;
      if(frame.rgba[i]<128) ctx.fillRect((x+margin)*step,(y+margin)*step,step,step);
    }
  }
  return c.toBuffer('image/png');
}
const eciAssignments = result => Array.from(result.value?.chunks ?? []).filter(c=>c.type==='eci').map(c=>c.assignmentNumber);
function saveArtifact(name,data){
  if(artifacts) fs.writeFileSync(path.join(artifacts,name),data);
}
function assertPng(data){
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
}
function rasterPdf(data){
  assert.equal(data.subarray(0,8).toString(),'%PDF-1.4');
  const png = execFileSync('pdftoppm',['-png','-singlefile','-r','144','-'], {input:data, maxBuffer:16*1024*1024,timeout:15000});
  assertPng(png);
  return png;
}
async function assertBaseline(file){
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.length,64345);
  assert.equal(sha(bytes),'715bbb819676b85755f58ca019ef816ee0c2fea01952fb5282ad68f26eaf9e5c');
  const old=start(bytes.toString('utf8'));
  const results = {sha:sha(bytes),badUtf8:[],positiveUnicode:[],badSvg:[],medium:{}};
  for(const sample of ['春B','🍐']){
    assert.equal(old.enter(sample).status,'已生成');
    const r = await scan((await old.save('png')).data);
    assert.ok(r.value,'original QR detected');
    assert.equal(r.value.strict,null);
    results.badUtf8.push({sample,bytes:r.value.bytes.toString('hex')});
  }
  for(const sample of ['春秋','plain.042']){
    assert.equal(old.enter(sample).status,'已生成');
    const r = await scan((await old.save('png')).data);
    assert.equal(r.value.strict,sample==='春秋'?'\uFEFF'+sample:sample);
    results.positiveUnicode.push(sample);
  }
  old.enter('rotation-0789');
  old.option('logo-size',0);
  for(const style of ['square','round','circle']){
    old.option('finder-style',style);
    old.option('transparent-bg',true);
    const oldSvg=(await old.save('svg')).data;
    saveArtifact('original-'+style+'-transparent.svg',oldSvg);
    assert.equal((await scan(oldSvg)).value,null);
    const n=parseInt(old.status().meta,10);
    assert.deepEqual((await checkFinders(oldSvg,n,{transparent:true}))[0].map(p=>p[3]),[255,255,255,255,255,255,255]);
    assert.equal((await scan((await old.save('transparent')).data)).value?.strict,'rotation-0789');
    old.option('transparent-bg',false);
    assert.equal((await scan((await old.save('svg')).data)).value?.strict,'rotation-0789');
    results.badSvg.push(style);
  }
  old.option('finder-style','square');
  old.enter('legacy-short-control');
  old.option('error-level','M'); const m=(await old.save('svg')).data;
  old.option('error-level','Q'); const q=(await old.save('svg')).data;
  assert.ok(m.equals(q));
  old.option('error-level','M');
  assert.equal(old.enter('A'.repeat(1820)).meta,'生成失败');
  old.option('error-level','L');
  assert.equal(old.status().status,'已生成');
  results.medium={sameSvg:true,bytesRejectedWhileShowingM:1820,positiveL:true};

  old.option('error-level','H'); old.option('size-slider',720);
  for(const [value,decoded] of [['w'.repeat(218),'w'.repeat(218)], ['界'.repeat(73),'\uFEFF'+'界'.repeat(73)]]){
    assert.equal(old.enter(value).meta,'81 x 81');
    const png=await scan((await old.save('png')).data);
    assert.equal(png.value?.strict,decoded,'original H 218/219-byte known good control');
  }
  results.highOriginal={testedBytes:[218,219],version:16};
  return {old,results};
}
async function main(){
  const html=fs.readFileSync(candidate);
  const h=start(html.toString('utf8'));
  const result={candidate:{bytes:html.length,sha:sha(html)}, scanners:{jsQR:true,zbar:useZbar,pdfRaster:usePdf},
    unicode:[],types:[],styles:[],levels:[],batch:[],highVersion15:[],v9to10:[]};
  result.rsLayouts=checkBlockLayouts(html.toString("utf8"));
  const before = original ? await assertBaseline(original) : null;
  if(before) result.baseline=before.results;
  for(const sample of ['door7','plain.042','春秋','春B','Z春Q','🍐','路线2🚲','Français Ελληνικά עברית हिन्दी','A\u007F\u0080\u07FF\u0800Z','𐐷🚀日本語']){
    const ui=h.enter(sample); assert.equal(ui.status,'已生成');
    const png=(await h.save('png')).data, svg=(await h.save('svg')).data;
    assertPng(png);
    const pngResult=await scan(png,{second:true});
    checkDecoded(pngResult,sample,'PNG '+sample,true);
    assert.deepEqual(eciAssignments(pngResult),Buffer.byteLength(sample)===sample.length?[]:[26]);
    checkDecoded(await scan(svg,{second:true}),sample,'SVG '+sample,true);
    if(before && sample==='door7'){
      before.old.option('error-level','Q'); before.old.option('finder-style','square');
      before.old.option('logo-size',18); before.old.option('size-slider',360); before.old.enter(sample);
      assert.ok((await before.old.save('png')).data.equals(png),'legacy opaque ASCII PNG unchanged');
      assert.ok((await before.old.save('svg')).data.equals(svg),'legacy opaque ASCII SVG unchanged');
    }
    result.unicode.push({sample,bytes:Buffer.byteLength(sample),version:pngResult.value.version});
  }
  const cases = [
    ['text',['单行🍐'], '单行🍐'],
    ['url',['example.invalid/合A'], 'https://example.invalid/合A'],
    ['wifi',['合A;Lab','光🍐','WPA2',true], 'WIFI:T:WPA2;S:合A\\;Lab;P:光🍐;H:true;;'],
    ['tel',['+12025550123'], 'tel:+12025550123'],
    ['sms',['+12025550123','收件A🍐'], 'SMSTO:+12025550123:收件A🍐'],
    ['email',['test@example.invalid','标题A🍐','正文B'], 'mailto:test@example.invalid?subject='+encodeURIComponent('标题A🍐')+'&body='+encodeURIComponent('正文B')],
    ['vcard',['查A🍐','+12025550123','test@example.invalid','Demo工作室','测试员','https://example.invalid'], 'BEGIN:VCARD\nVERSION:3.0\nFN:查A🍐\nORG:Demo工作室\nTITLE:测试员\nTEL:+12025550123\nEMAIL:test@example.invalid\nURL:https://example.invalid\nEND:VCARD'],
    ['geo',['31.2','117.3'], 'geo:31.2,117.3'],
    ['event',['会面A🍐','20261222T090000','20261222T100000','东厅'], 'BEGIN:VEVENT\nSUMMARY:会面A🍐\nDTSTART:20261222T090000\nDTEND:20261222T100000\nLOCATION:东厅\nEND:VEVENT'],
    ['whatsapp',['12025550123','你好A🍐'], 'https://wa.me/12025550123?text='+encodeURIComponent('你好A🍐')],
  ];
  h.option('size-slider',520);
  for(const [type, values, expected] of cases){
    h.fill(type,values);
    assert.equal(h.raw(),expected,type);
    assert.equal(h.status().status,'已生成',type);
    checkDecoded(await scan((await h.save('png')).data,{second:true}),expected,type,true);
    checkDecoded(await scan((await h.save('svg')).data),expected,type);
    result.types.push(type);
  }
  h.fill('text',['展台F🍐']);
  h.option('logo-size',0);
  h.option('light-color','#edf6e9');
  const ring = [255,0,255,255,255,0,255];
  for(const style of ['square','round','circle']){
    h.option('finder-style',style);
    for(const module of ['square','round','dot']){
      h.option('module-style',module); h.option('transparent-bg',true);
      const transparentSvg = (await h.save('svg')).data;
      const transparentPng = (await h.save('transparent')).data;
      const n = parseInt(h.status().meta,10);
      assert.equal((transparentSvg.toString().match(/fill-rule="evenodd"/g)||[]).length,3);
      assert.doesNotMatch(transparentSvg.toString(),/width="100%" height="100%"/);
      for(const raw of [transparentSvg,transparentPng]){
        for(const p of await checkFinders(raw,n,{transparent:true})) assert.deepEqual(p.map(px=>px[3]),ring);
        // jsQR's binarizer also skips the original rounded-dot pattern. Verify dots
        // through the independent ZBar reader when available; still verify all alpha.
        const decoded=await scan(raw,{second:true});
        if(module!=='dot' || decoded.value) checkDecoded(decoded,'展台F🍐',style+'/'+module,true);
        else if(useZbar) assert.deepEqual(decoded.zbar,Buffer.from('展台F🍐'),style+'/'+module+' ZBar');
      }
      h.option('transparent-bg',false);
      const opaqueSvg=(await h.save('svg')).data;
      const opaquePng=(await h.save('png')).data;
      for(const raw of [opaqueSvg,opaquePng]){
        for(const p of await checkFinders(raw,n,{transparent:false})){
          assert.deepEqual(p[1],[237,246,233,255]); assert.deepEqual(p[5],[237,246,233,255]);
        }
        // jsQR's binarizer also skips the original rounded-dot pattern. Verify dots
        // through the independent ZBar reader when available; still verify all alpha.
        const decoded=await scan(raw,{second:true});
        if(module!=='dot' || decoded.value) checkDecoded(decoded,'展台F🍐',style+'/'+module,true);
        else if(useZbar) assert.deepEqual(decoded.zbar,Buffer.from('展台F🍐'),style+'/'+module+' ZBar');
      }
      if(module==='square'){
        saveArtifact('candidate-'+style+'-transparent.svg',transparentSvg);
        saveArtifact('candidate-'+style+'-transparent.png',transparentPng);
      }
      result.styles.push({finder:style,module,corners:3,opaque:true,transparent:true,checkedWith:module==='dot'?(useZbar?'ZBar':'alpha only'):(useZbar?'jsQR + ZBar':'jsQR')});
    }
  }
  h.option('finder-style','square'); h.option('module-style','square'); h.option('light-color','#ffffff');
  h.option('size-slider',1020);
  for(const [level,wire,limit] of [['L',1,2953],['M',0,2331],['Q',3,1663],['H',2,1273]]){
    h.enter('level-in-format');
    h.option('error-level',level);
    const n=parseInt(h.status().meta,10);
    const short=await scan((await h.save('png')).data,{second:true});
    checkDecoded(short,'level-in-format',level,true);
    assert.equal(qrFormat(short.frame,n),wire);
    // Exercise the true byte maximum of version 40 and the first rejected byte.
    const full='AB09-'.repeat(Math.ceil(limit/5)).slice(0,limit);
    assert.equal(h.enter(full).meta,'177 x 177',level);
    const out=await scan((await h.save('png')).data,{second:true});
    if(useZbar) assert.deepEqual(out.zbar,Buffer.from(full),level+' real PNG at byte cap');
    const sampled=await scan(sampledGrid(out.frame,177));
    checkDecoded(sampled,full,level+' sampled byte cap');
    assert.deepEqual(eciAssignments(sampled),[]);
    assert.equal(qrFormat(out.frame,177),wire);
    assert.equal(h.enter(full+'Z').meta,'生成失败',level+' byte cap +1');
    const utf8='界'+'B'.repeat(limit-4);
    assert.equal(Buffer.byteLength(utf8),limit-1);
    assert.equal(h.enter(utf8).meta,'177 x 177',level+' UTF-8 ECI cap');
    const utf8Scanned=await scan((await h.save('png')).data,{second:true});
    if(useZbar) assert.deepEqual(utf8Scanned.zbar,Buffer.from(utf8),level+' real PNG at ECI cap');
    const utf8Sampled=await scan(sampledGrid(utf8Scanned.frame,177));
    checkDecoded(utf8Sampled,utf8,level+' sampled UTF-8 ECI cap');
    assert.deepEqual(eciAssignments(utf8Sampled),[26]);
    assert.equal(h.enter(utf8+'Z').meta,'生成失败',level+' ECI cap +1');
    assert.equal(h.scratchNodes(),0,'matrix scratch node cleaned up on failure');
    result.levels.push({level,wire,limit,ecifit:limit-1,didRejectOneTooLong:true});
  }

  const highPayloads = [
    ['w'.repeat(218),77], ['界'.repeat(73),77],
    ['w'.repeat(220),77], ['w'.repeat(221),81],
    ['界'.repeat(73)+'Z',81], ['w'.repeat(222),81],
  ];
  h.enter('version 15 H controls'); h.option('error-level','H');
  for(const [sample,n] of highPayloads){
    assert.equal(h.enter(sample).meta,n+' x '+n,'H mode near version 15');
    const png=await scan((await h.save('png')).data,{second:true});
    checkDecoded(png,sample,'H PNG '+Buffer.byteLength(sample)+' bytes',true);
    checkDecoded(await scan((await h.save('svg')).data,{second:true}),sample,'H SVG '+Buffer.byteLength(sample)+' bytes',true);
    assert.equal(qrFormat(png.frame,n),2);
    result.highVersion15.push({bytes:Buffer.byteLength(sample),n,eci:eciAssignments(png)});
  }
  for(const [level,ceiling] of [['L',230],['M',180],['Q',130],['H',98]]){
    h.enter('byte count width change');
    h.option('error-level',level);
    assert.equal(h.enter('u'.repeat(ceiling)).meta,'53 x 53',level+' last v9 byte count');
    const sample='u'.repeat(ceiling+1);
    assert.equal(h.enter(sample).meta,'57 x 57',level+' first v10 byte count');
    checkDecoded(await scan((await h.save('png')).data,{second:true}),sample,level+' first 16-bit byte count',true);
    result.v9to10.push({level,ceiling});
  }
  h.enter('medium capacity regression');
  h.option('error-level','M');
  const mid='AB07-'.repeat(364);
  assert.equal(h.enter(mid).meta,'161 x 161');
  checkDecoded(await scan((await h.save('png')).data,{second:true}),mid,'M 1820 bytes rejected by old UI',true);
  h.option('error-level','Q');
  assert.equal(h.status().meta,'生成失败','same 1820 bytes do not fit Q');
  result.mediumRealPngBytes=mid.length;
  h.enter('medium capacity reset');
  h.option('size-slider',520);
  h.option('error-level','M');
  h.fill('text',['修订🍐/PDF']);
  h.option('transparent-bg',true);
  const svg=(await h.save('svg')).data;
  assert.equal(await h.copySvg(),svg.toString(),'download and clipboard emit the same transparent vector');
  h.option('transparent-bg',false);
  if(usePdf){
    checkDecoded(await scan(rasterPdf((await h.save('pdf')).data),{second:true}),'修订🍐/PDF','single PDF',true);
    result.singlePdf=true;
  }
  const batch=['第一A🍐','第二路B','https://example.invalid/ascii'];
  const cards = h.batch(batch);
  assert.equal(cards.length,batch.length);
  for(let i=0;i<batch.length;i++){
    checkDecoded(await scan(Buffer.from(cards[i].toDataURL('image/png').split(',')[1],'base64')),batch[i],'batch preview '+i);
  }
  if(usePdf){
    const packed = rasterPdf((await h.save('batch-pdf')).data);
    for(let i=0;i<batch.length;i++){
      const crop = [(42+i*164)*2,62*2,240,240];
      checkDecoded(await scan(packed,{crop,second:true}),batch[i],'batch PDF '+i,true);
    }
  }
  result.batch=batch;
  console.log(JSON.stringify(result,null,2));
}
main().catch(error=>{ console.error(error); process.exitCode=1; });
