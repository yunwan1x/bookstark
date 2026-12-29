// Exercise the installed tool, including the real opaque frame and camera permission prompt.
// Only Chromium's synthetic camera is used. All requests are fulfilled from the checkout.
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '../../..');
const read = name => readFileSync(path.join(root, name), 'utf8');
const content = read('tools/camera-lab/web/index.html');
const template = read('templates/tool_runtime.html');
const origin = 'https://camera.test';
let browser;
before(async () => {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']});
});
after(async () => browser?.close());

async function open(t, {camera=true, fallback=false, blocked=false, mobile=false, isolated=false, photoOnly=false}={}) {
  const page = await browser.newPage(mobile ? {viewport:{width:375,height:812}, isMobile:true, hasTouch:true} : {});
  const errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', err => errors.push(err.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  const tool = {id:150, title:'摄像头实验室', instance:'test', revision:'one', content, permissions:{camera}};
  if (photoOnly) tool.content = content.replace('<meta name="bookstark-camera" content="live">','');
  const frameOrigin = 'https://separate.camera.test';
  const runtime = isolated ? {origin:frameOrigin,url:frameOrigin+'/tools/frame',instance:tool.instance,revision:tool.revision,nonce:'fixture'} : {};
  const chrome = template.slice(template.indexOf('<div class="bs-pullbar"'), template.indexOf('</main>') + 7)
    .replaceAll('{{if .VoxelView}} data-voxel{{end}}','')
    .replaceAll('{{.ToolID}}','150').replace(/{{.*?}}/g, '');
  const css = ['variables', 'components', 'pullbar', 'html-frame', 'tool-runtime'];
  const body = `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    ${css.map(name => '<link rel="stylesheet" href="/static/css/'+name+'.css">').join('')}
    <body class="tool-runtime-body">${chrome}<script>
    window.__=k=>k;
    window.ToolMarketUI={text:x=>x,esc:x=>x,marketReturn:x=>x};
    window.BookStarkToolAppearance={html:()=>''};
    window.BookStarkPermissionCatalog=[{key:'camera',policy:'camera',managed:false},{key:'downloads',sandbox:'allow-downloads'}];
    window.BookStarkToolRuntime=${JSON.stringify(runtime)};
    const meta=${JSON.stringify(tool).replaceAll('<','\\u003c')};
    window.BookStarkMarketStore={snapshot:async()=>meta,get:async()=>meta,markOpened(){},patch:async()=>{}};
    </script><script src="/static/js/pullbar.js"></script>
    <script src="/static/js/tool-permissions.js"></script><script src="/static/js/tool-runner.js"></script>`;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (isolated && url.href === runtime.url) {
      const bootstrap = read('controllers/tool_frame.go').match(/script := `(const config=CONFIG;[^`]+)`/)[1];
      return route.fulfill({contentType:'text/html', headers:{'Permissions-Policy':'camera=(self)'},
        body:'<script>'+bootstrap.replace('CONFIG',JSON.stringify({parent:origin,nonce:runtime.nonce}))+'</script>'});
    }
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/') return route.fulfill({contentType:'text/html', body,
      headers:{'Permissions-Policy':blocked ? 'camera=()' : isolated ? 'camera=(self "'+frameOrigin+'")' : 'camera=(self)'}});
    if (!url.pathname.startsWith('/static/')) return route.abort();
    return route.fulfill({path:path.join(root,url.pathname)});
  });
  await page.addInitScript(fallback => {
    if (window !== top) return;
    if (fallback) {
      window.OffscreenCanvas = undefined;
      HTMLVideoElement.prototype.requestVideoFrameCallback = undefined;
      HTMLVideoElement.prototype.cancelVideoFrameCallback = undefined;
    }
    const native = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.calls = [];
    window.streams = [];
    navigator.mediaDevices.getUserMedia = async options => {
      calls.push(options);
      if (window.deny) throw new DOMException('denied','NotAllowedError');
      if (window.delay) await window.delay;
      const media = await native(options);
      streams.push(media);
      return media;
    };
  }, fallback);
  await page.goto(origin);
  const lab = page.frameLocator('#marketFrameHost iframe');
  const start = lab.locator('#cam-start'), dialog = page.locator('dialog.runtime-camera');
  const allow = dialog.getByRole('button',{name:'允许本次使用'});
  const ready = () => lab.locator('#shot-download:enabled').waitFor();
  const run = async () => { await start.click(); await allow.click(); await ready(); };
  const stopped = async () => {
    await page.locator('.runtime-camera-live, dialog.runtime-camera').waitFor({state:'detached'});
    await lab.locator('#cam-start:enabled').waitFor();
    assert.ok(await lab.locator('#shot-download').isDisabled());
    assert.ok(await page.evaluate(() => streams.every(s => !s.active)));
  };
  await start.waitFor();
  return {page,lab,start,dialog,allow,ready,run,stopped};
}

test('live consent, moving frames, all five modes, PNG, stop from tool and from host', async t => {
  const {page,lab,start,dialog,allow,ready,run,stopped} = await open(t);
  assert.equal(await start.evaluate(() => self.origin), 'null');
  assert.doesNotMatch(await page.locator('iframe').getAttribute('sandbox'), /allow-same-origin/);
  await start.click();
  await dialog.getByText(/持续接收/).waitFor();
  assert.equal(await page.evaluate(() => calls.length), 0);
  await allow.click();
  await ready();
  assert.deepEqual(await page.evaluate(() => [calls.length,calls[0].audio,streams[0].getTracks().map(t=>t.kind)]), [1,false,['video']]);
  const canvas = lab.locator('#filter-canvas');
  const moving = await canvas.evaluate(async c => {
    const first = c.toDataURL();
    for (let i = 0; i < 25; i++) {
      await new Promise(r=>setTimeout(r,40));
      if (c.toDataURL() !== first) return true;
    }
    return false;
  });
  assert.ok(moving, 'multiple camera frames must reach the tool');
  for (const mode of ['chroma','motion','trace','analyzer','filter']) {
    await lab.locator('[data-mode="'+mode+'"]').click();
    if (mode === 'chroma') await lab.locator('[name=c-bg][value=color]').check();
    await ready();
    assert.ok(await lab.locator('#'+mode+'-canvas').evaluate(c => c.getContext('2d').getImageData(50,50,1,1).data[3] === 255), mode);
  }
  for (const effect of await lab.locator('#f-select option').evaluateAll(items=>items.map(item=>item.value))) {
    await lab.locator('#f-select').selectOption(effect);
    await ready();
    assert.equal(await lab.locator('#cam-status').innerText(),'摄像头运行中',effect);
  }
  await lab.locator('#f-select').selectOption('gray');
  await ready();
  const [photo] = await Promise.all([page.waitForEvent('download'),lab.locator('#shot-download').click()]);
  assert.match(photo.suggestedFilename(), /^webcam-lab-filter-\d+\.png$/);
  const png = readFileSync(await photo.path());
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [640,480]);
  await lab.locator('#cam-stop').click();
  await stopped();
  assert.ok(await lab.locator('.stage canvas').evaluateAll(list=>list.every(c=>!c.getContext('2d').getImageData(50,50,1,1).data[3])));
  await run();
  await page.getByRole('button',{name:'停止共享'}).click();
  await stopped();
});

test('cancel, browser denial, delayed permission and retry never keep an old camera', async t => {
  const {page,lab,start,dialog,allow,run,stopped} = await open(t);
  await start.click();
  await dialog.getByText('取消').click();
  await stopped();
  assert.equal(await page.evaluate(() => calls.length), 0);
  await page.evaluate(() => { window.deny = true; });
  await start.click();
  await allow.click();
  await stopped();
  assert.match(await lab.locator('#cam-status').textContent(), /权限/);
  await page.evaluate(() => { window.deny = false; window.delay = new Promise(r=>window.release=r); });
  await start.click();
  await allow.click();
  await page.waitForFunction(() => calls.length === 2);
  await dialog.getByText('取消').click();
  await stopped();
  await page.evaluate(() => release());
  await page.waitForFunction(() => streams.length === 1 && !streams[0].active);
  await run();
  await page.evaluate(() => {
    const track = streams.at(-1).getVideoTracks()[0];
    track.stop();
    track.dispatchEvent(new Event('ended'));
  });
  await stopped();
  assert.match(await lab.locator('#cam-status').textContent(), /断开/);
});

test('mobile canvas fallback releases the device on hide, page exit or frame removal', async t => {
  const {page,run,stopped} = await open(t, {mobile:true, fallback:true});
  await run();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{value:true, configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  await stopped();
  await run();
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
  await stopped();
  await run();
  await page.locator('#marketFrameHost iframe').evaluate(node => node.remove());
  await page.waitForFunction(() => !streams.at(-1).active);
  assert.equal(await page.locator('.runtime-camera-live').count(), 0);
});

test('a webview that cannot transfer bitmaps still renders and can stop the camera', async t => {
  const {page,lab,run,stopped} = await open(t);
  await page.evaluate(() => {
    const send = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function(message, ...args) {
      if (message?.image instanceof ImageBitmap) throw new DOMException('unsupported', 'DataCloneError');
      return send.call(this,message,...args);
    };
  });
  await run();
  await lab.locator('#cam-stop').click();
  await stopped();
});

test('still-only tools, missing declarations and blocked host policy do not open a live device', async t => {
  for (const options of [{camera:false},{photoOnly:true},{blocked:true}]) {
    const {page,lab,start,stopped} = await open(t, options);
    if (!options.blocked) assert.equal(await start.evaluate(()=>typeof BookStark.watchCamera),'undefined');
    if (options.photoOnly) assert.equal(await start.evaluate(()=>typeof BookStarkTakePhoto),'function');
    await start.click();
    await stopped();
    assert.match(await lab.locator('#cam-status').textContent(), options.blocked ? /权限策略/ : /内嵌/);
    assert.equal(await page.evaluate(() => calls.length), 0);
  }
});

test('a dedicated tool origin continues to use its own native camera permission', async t => {
  const {page,lab,start,ready} = await open(t, {isolated:true});
  assert.equal(await start.evaluate(()=>typeof BookStark.watchCamera),'undefined');
  await start.click();
  await ready();
  assert.equal(await page.evaluate(()=>calls.length),0);
  await lab.locator('#cam-stop').click();
  assert.ok(await start.isEnabled());
});

test('standalone HTML uses native video and releases it on close', async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  await page.goto(pathToFileURL(path.join(root,'tools/camera-lab/web/index.html')).href);
  await page.evaluate(() => {
    const native = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async options => window.media = await native(options);
  });
  await page.click('#cam-start');
  await page.waitForSelector('#shot-download:enabled');
  assert.deepEqual(await page.evaluate(() => [media.getAudioTracks().length,media.active]),[0,true]);
  await page.click('#cam-stop');
  assert.ok(await page.evaluate(() => !media.active));
});
