// Build with python3 build.py before running node --test tests/camera.cjs.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const pkg = process.env.PHOTO_PACKAGE || path.resolve(root, '../artifacts/id-photo-studio/package');
const read = file => readFileSync(file,'utf8');

async function open(browser, {mobile=false, camera=true}={}) {
  const page = await browser.newPage(mobile ? {viewport:{width:390,height:844},isMobile:true,hasTouch:true} : {});
  page.setDefaultTimeout(7000);
  const meta = {...JSON.parse(read(path.join(pkg,'tool.json'))), instance:'test', distribution:'files',
    asset_base:'/api/tool-assets/test/', content:read(path.join(pkg,'index.html'))};
  meta.permissions.camera = camera;
  const ids = [...read(path.join(root,'templates/tool_runtime.html')).matchAll(/id="([\w-]+)"/g)];
  const shell = '<meta charset="utf-8"><link rel="stylesheet" href="/static/css/tool-runtime.css"><style>#marketFrameHost,iframe{width:100%;height:95vh}</style>'+
    ids.map(([,id])=>'<div data-tool-id="296" id="'+id+'"></div>').join('')+`
    <button data-runtime="refresh"></button>
    <script>
    window.__=k=>k;
    window.BSPullbar=()=>({open(){},dismiss(){},close(){},isOpen:()=>false});
    window.ToolMarketUI={text:x=>x,esc:x=>x,marketReturn:x=>x};
    window.BookStarkToolAppearance={html:()=>''};
    window.BookStarkPermissionCatalog=[{key:'camera',policy:'camera',managed:true}];
    window.BookStarkMarketStore={snapshot:async()=>(${JSON.stringify(meta).replaceAll('<','\\u003c')}),markOpened(){},patch:async()=>{}};
    </script><script src="/static/js/tool-permissions.js"></script><script src="/static/js/tool-runner.js"></script>`;
  await page.route('**/*', route=>{
    const url = new URL(route.request().url());
    if(url.pathname==='/') return route.fulfill({contentType:'text/html',headers:{'Permissions-Policy':'camera=(self)'},body:shell});
    const file = url.pathname.startsWith(meta.asset_base) ? path.join(pkg,url.pathname.slice(meta.asset_base.length)) : path.join(root,url.pathname);
    return route.fulfill({path:file,headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.addInitScript((mobile)=>{
    if(mobile) Object.defineProperty(HTMLInputElement.prototype,'capture',{get(){return this.getAttribute('capture')}});
    if(self !== top) return;
    const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async opts => {
      if(window.deny) throw new DOMException('denied','NotAllowedError');
      window.stream = await get(opts);
      return window.stream;
    };
  },mobile);
  page.on('pageerror',err=>console.error(err.message));
  await page.goto('https://test.local/');
  const tool = page.frameLocator('iframe');
  await tool.locator('#btnCamera').waitFor();
  return {page,tool};
}

test('opaque tool captures only a confirmed still and releases video on cancel or capture',async t=>{
  const browser = await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());
  const {page,tool} = await open(browser);
  const button = tool.locator('#btnCamera');
  assert.equal(await button.evaluate(async()=>{
    try { await navigator.mediaDevices.getUserMedia({video:true}); return false; } catch { return self.origin==='null'; }
  }),true);
  const dialog = page.locator('dialog.runtime-camera');
  const start = async()=>{
    await button.click();
    await dialog.getByText('打开摄像头').click();
    await dialog.getByText('拍摄并使用',{exact:true}).waitFor();
  };
  await start();
  await dialog.getByText('取消').click();
  assert.equal(await page.evaluate(()=>stream.active),false);
  await start();
  await dialog.getByText('拍摄并使用',{exact:true}).click();
  await tool.locator('#toast').filter({hasText:'抠图'}).waitFor();
  assert.equal(await page.evaluate(()=>stream.active),false);
  // Exercise the built package in the same opaque frame as an installed tool.
  await tool.locator('#btnRetouch').click();
  await tool.locator('[data-tool=erase]').click();
  await tool.locator('#rtCanvas').click();
  assert.ok(await tool.locator('#rtUndo').isEnabled());
  await tool.locator('#rtDone').click();
  await page.evaluate(()=>window.deny=true);
  await button.click();
  await dialog.getByText('打开摄像头').click();
  await tool.locator('#toast').filter({hasText:'未获摄像头授权'}).waitFor();
  const denied = await open(browser,{camera:false});
  assert.equal(await denied.tool.locator('#btnCamera').evaluate(()=>typeof window.BookStarkTakePhoto),'undefined');
});

test('touch capture uses the front camera picker and imports a local image',async t=>{
  const browser = await chromium.launch();
  t.after(()=>browser.close());
  const {page,tool} = await open(browser,{mobile:true});
  const photo = await page.screenshot();
  const chooser = page.waitForEvent('filechooser');
  await tool.locator('#btnCamera').click();
  const picker = await chooser;
  assert.equal(await picker.element().getAttribute('capture'),'user');
  await picker.setFiles({name:'photo.png',mimeType:'image/png',buffer:photo});
  await tool.locator('#toast').filter({hasText:'抠图'}).waitFor();
});

test('standalone secure page still supports live preview and stops on close',async t=>{
  const browser = await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());
  const {page} = await open(browser);
  await page.goto('https://test.local/api/tool-assets/test/index.html');
  await page.locator('#btnCamera').click();
  await page.waitForSelector('#btnSnapPhoto:enabled');
  assert.equal(await page.evaluate(()=>stream.active),true);
  await page.locator('#btnCloseCamera').click();
  assert.equal(await page.evaluate(()=>stream.active),false);
  await page.locator('#btnCamera').click();
  await page.locator('#btnSnapPhoto').click();
  await page.locator('#toast').filter({hasText:'抠图'}).waitFor();
  assert.equal(await page.evaluate(()=>stream.active),false);
});

test('model source links support temporary HTTPS mirrors without fetching on selection',async t=>{
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const {page,tool}=await open(browser);
  const requests=[];
  page.on('request',req=>{if(!req.url().startsWith('https://test.local/'))requests.push(req.url());});
  await tool.locator('#modelLinks summary').click();
  const input=tool.locator('#modelAddress');
  const link=tool.locator('#modelOpen');
  assert.match(await input.inputValue(),/selfie_segmenter\.tflite$/);
  await tool.getByText('MODNet · 量化',{exact:true}).click();
  const original=await link.getAttribute('href');
  assert.match(original,/Xenova\/modnet.*model_quantized\.onnx/);
  await input.fill('javascript:void(0)');
  assert.equal(await link.getAttribute('href'),null);
  await input.fill('https://dav.example/models/portrait.onnx');
  assert.equal(await link.getAttribute('href'),'https://dav.example/models/portrait.onnx');
  await tool.locator('#modelReset').click();
  assert.equal(await link.getAttribute('href'),original);
  assert.deepEqual(requests,[]);
});

// Optional real inference fixture (no weights committed). Run with MODNET_TEST_DIR
// containing the Xenova model.onnx saved as modnet.onnx.
test('MODNet in the opaque runner preserves edits, verifies files and reloads through the tool file bridge',
  {skip:!process.env.MODNET_TEST_DIR},async t=>{
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const {page,tool}=await open(browser);
  page.setDefaultTimeout(35000);
  page.on('console',m=>{if(m.type()==='error') console.error(m.text().slice(0,160))});
  const id=key=>tool.locator('#'+key);
  const model=path.join(process.env.MODNET_TEST_DIR,'modnet.onnx');
  await page.evaluate(()=>{
    const storage=new Map();
    BookStarkMarketStore.file=async(id,revision,instance,method,name,content)=>{
      if(method==='PUT'){
        storage.set(name,content);
        window.saved={name,size:content.byteLength};
      }else return storage.get(name);
    };
  });
  await id('btnRetouch').click();
  await tool.locator('[data-tool=pen]').click();
  for(const [x,y] of [[330,300],[405,320],[400,410]]) await id('rtCanvas').click({position:{x,y}});
  await id('rtClose').click();await id('rtErase').click();await id('rtDone').click();
  const png=()=>id('previewCanvas').evaluate(el=>el.toDataURL());
  const original=await png();
  await id('modelLinks').locator('summary').click();
  await tool.getByText('MODNet · 完整',{exact:true}).click();
  await id('modelFile').setInputFiles(model);
  await id('modelSelect').evaluate(el=>new Promise(resolve=>{setTimeout(resolve,22000);
    const check=()=>{if(!el.disabled)return resolve();setTimeout(check,50)};check();
  }));
  assert.equal(await id('currentModel').innerText(),'MODNet · 完整',await id('modelReport').innerText());
  const modnet=await png();
  assert.ok(original!==modnet);
  await id('modelSync').click();
  await id('modelReport').filter({hasText:'已提交'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.saved),{name:'models/modnet-07c308cf0fc7.onnx',size:25888640});
  await id('modelSelect').selectOption('builtin');
  assert.ok(await png()===original);
  await id('modelSelect').selectOption('model');
  await id('modelReport').filter({hasText:'无需重新下载'}).waitFor();
  await id('currentModel').filter({hasText:'MODNet'}).waitFor();
  assert.ok(await png()===modnet);
  await id('modelFile').setInputFiles({name:'bad.onnx',mimeType:'application/octet-stream',buffer:Buffer.alloc(32)});
  await id('modelReport').filter({hasText:'大小不符'}).waitFor();
  assert.ok(await png()===modnet);
  await id('btnRetouch').click();await tool.locator('[data-tool=pen]').click();
  assert.equal(await id('rtPaths').locator('option').count(),2);
});

test('verified MODNet mirror download, local cache, and cache deletion', {skip:!process.env.MODNET_TEST_DIR}, async t=>{
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const {page}=await open(browser);
  page.setDefaultTimeout(30000);
  let count=0;
  await page.route('https://dav.example/model.onnx',route=>{
    count++;
    assert.equal(route.request().method(),'GET');
    assert.equal(route.request().postData(),null);
    return route.fulfill({path:path.join(process.env.MODNET_TEST_DIR,'model_quantized.onnx'),headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.goto('https://test.local/api/tool-assets/test/index.html');
  await page.click('#modelLinks summary');
  await page.getByText('MODNet · 量化',{exact:true}).click();
  await page.fill('#modelAddress','https://dav.example/model.onnx');
  await page.click('#modelFetch');
  await page.locator('#modelReport').filter({hasText:'已缓存到本机'}).waitFor();
  assert.equal(count,1);
  assert.ok(!await page.isVisible('#modelFetch'));
  await page.reload();
  await page.selectOption('#modelSelect','model_quantized');
  await page.locator('#modelReport').filter({hasText:'已从本地缓存加载'}).waitFor();
  assert.equal(count,1);
  await page.click('#modelClear');
  await page.locator('#modelReport').filter({hasText:'已清除本地缓存'}).waitFor();
  await page.reload();
  await page.click('#modelLinks summary');
  await page.getByText('MODNet · 量化',{exact:true}).click();
  await page.click('#modelLoad');
  await page.locator('#modelReport').filter({hasText:'没有可用缓存'}).waitFor();
  assert.equal(count,1);
});

test('dropdown loads preseeded full MODNet via WebDAV without any external request',
  {skip:!process.env.MODNET_TEST_DIR},async t=>{
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const {page,tool}=await open(browser);
  page.setDefaultTimeout(30000);
  const external=[];
  page.on('request',req=>{if(req.url().startsWith('https:')&&!req.url().startsWith('https://test.local/'))external.push(req.url());});
  await page.route('https://test.local/seed.onnx',route=>route.fulfill({path:path.join(process.env.MODNET_TEST_DIR,'modnet.onnx')}));
  await page.evaluate(()=>{
    window.reads=[];
    BookStarkMarketStore.file=async(id,revision,instance,method,name)=>{
      window.reads.push([method,name]);
      return (await fetch('/seed.onnx')).arrayBuffer();
    };
  });
  await tool.locator('#modelSelect').selectOption('model');
  await tool.locator('#modelReport').filter({hasText:'已从WebDAV'}).waitFor();
  assert.equal(await tool.locator('#currentModel').innerText(),'MODNet · 完整');
  assert.deepEqual(await page.evaluate(()=>window.reads),[['GET','models/modnet-07c308cf0fc7.onnx']]);
  assert.deepEqual(external,[]);
});

test('dropdown falls back to the selected mirror then retains built-in matting on failure',async t=>{
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const {page,tool}=await open(browser);
  const calls=[];
  await page.route('https://mirror.example/test.onnx',route=>{
    calls.push(route.request().method());
    return route.fulfill({status:404,headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.evaluate(()=>{BookStarkMarketStore.file=async()=>{throw Error('not_found')};});
  await tool.locator('#modelLinks summary').click();
  await tool.getByText('MODNet · 完整',{exact:true}).click();
  await tool.locator('#modelAddress').fill('https://mirror.example/test.onnx');
  await tool.locator('#modelSelect').selectOption('builtin');
  await tool.locator('#modelSelect').selectOption('model');
  await tool.locator('#modelReport').filter({hasText:'继续使用内置模型'}).waitFor();
  assert.deepEqual(calls,['GET']);
  assert.equal(await tool.locator('#modelSelect').inputValue(),'builtin');
  assert.ok(await tool.locator('#btnRetouch').isEnabled());
});
