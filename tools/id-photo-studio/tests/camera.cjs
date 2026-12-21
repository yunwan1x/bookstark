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
