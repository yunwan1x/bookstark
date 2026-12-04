const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const root = require('./repo-root.cjs');

const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const qrImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=';

async function adminFlow(context, page) {
  const login = await context.request.post(origin + '/api/login', {
    data: { account: 'admin', password: process.env.BOOKSTARK_TEST_PASSWORD },
  });
  assert.equal(login.status(), 200);
  const settings = await context.request.get(origin + '/api/admin/cloud-drive');
  assert.equal(settings.status(), 200);
  const { providers } = await settings.json();
  const record = providers.find(provider => provider.id === '115');
  let method = '';
  let browserAttempt = 0;
  await context.route(origin + '/api/admin/cloud-drive', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { providers } });
    const body = route.request().postDataJSON();
    switch (body.action) {
      case 'save':
        assert.equal(body.secret, 'test-app-secret');
        Object.assign(record, { app_id: body.app_id, configured: true, qr: body.qr });
        break;
      case 'start':
        method = body.method;
        if (method === 'qr') return route.fulfill({ json: { session: 'qr', qr_image: qrImage } });
        browserAttempt++;
        return route.fulfill({ json: { session: 'browser', authorize_url: origin + '/test-cloud-provider' } });
      case 'status': {
        const status = method === 'browser' && browserAttempt === 1 ? 'directory_failed' : 'passed';
        record[method === 'qr' ? 'qr_test' : 'test'] = status;
        return route.fulfill({ json: { status } });
      }
      case 'enable':
        assert.equal(record.test, 'passed');
        assert.equal(record.qr_test, 'passed');
        record.enabled = true;
        break;
      default:
        assert.fail('Unexpected admin action ' + body.action);
    }
    return route.fulfill({ json: record });
  });
  await context.route(origin + '/test-cloud-provider', route => route.fulfill({ body: 'Test provider' }));
  await page.goto(origin + '/admin/cloud-drive');
  await page.locator('#callback').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('#callback').value.endsWith('/tools/cloud-drive/oauth/callback'));
  assert.ok(await page.locator('#enable').isDisabled());
  await page.locator('#appID').fill('test-115-app');
  await page.locator('#credential').fill('test-app-secret');
  await page.locator('#allowQR').check();
  await page.locator('#save').click();
  await page.waitForFunction(() => !document.querySelector('#test').disabled);
  assert.equal(await page.locator('#credential').inputValue(), '');
  assert.ok(await page.locator('#enable').isDisabled());
  for (const folderStatus of ['未通过', '已通过']) {
    await page.locator('#test').click();
    await page.locator('#confirm').click();
    await page.waitForFunction(status => document.querySelector('#folderStatus').textContent === status, folderStatus);
    assert.equal(await page.locator('#authStatus').innerText(), '已通过');
    assert.ok(await page.locator('#enable').isDisabled());
  }
  await page.locator('#test').click();
  await page.locator('#testAgain').click();
  await page.locator('#testQR').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.querySelector('#enable').disabled);
  await page.locator('#enable').click();
  await page.locator('#confirm').click();
  await page.waitForFunction(() => document.querySelector('#providerState').textContent === '已启用');
}

async function toolFlow(page) {
  const toolURL = origin + '/test-cloud-drive/';
  const packageDir = process.env.BOOKSTARK_CLOUD_TEST_PACKAGE;
  const files = packageDir || path.join(root, 'tools', 'cloud-drive', 'web');
  const mimeTypes = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
  await page.route(toolURL + '**', async route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() || 'index.html';
    const mime = mimeTypes[path.extname(name)];
    if (!mime) return route.abort();
    if (!packageDir && name === 'font-awesome.css') return route.fulfill({ contentType: mime, body: '' });
    return route.fulfill({ contentType: mime, body: await fs.readFile(path.join(files, name)) });
  });
  await page.addInitScript(({ image, packaged }) => {
    let attempt = 0;
    let polls = 0;
    window.cloudTest = { calls: [], expired: false };
    if (packaged) {
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args);
          this.addEventListener('message', ({ data }) => {
            if (data.type === 'ready' || data.type === 'fatal') window.cloudTest.wasmStatus = data;
          });
        }
      };
    } else window.Worker = class {};
    window.BookStark = { cloudOAuth: async function (request) {
      const test = window.cloudTest;
      test.calls.push(request);
      switch (request.action) {
        case 'providers': return { providers: [{ id: '115', qr: true }, { id: 'baidu', qr: false }] };
        case 'start':
          attempt++;
          polls = 0;
          return { session: String(attempt), qr_image: image };
        case 'open': return { opened: true };
        case 'status':
          if (attempt === 1) return { status: 'expired' };
          if (attempt === 2 && ++polls === 1) return { status: 'scanned' };
          return { status: 'passed', connection: 'test-handle-' + attempt };
        case 'list':
          if (test.expired) throw new Error('reauthorize');
          return { entries: [{ name: '资料.pdf', isDir: false, path: '/资料.pdf', size: 42 }] };
        case 'disconnect':
        case 'cancel': return { ok: true };
        default: throw new Error('Unexpected action ' + request.action);
      }
    } };
  }, { image: qrImage, packaged: !!packageDir });
  await page.goto(toolURL);
  if (packageDir) {
    const result = await page.waitForFunction(() => window.cloudTest.wasmStatus);
    assert.equal((await result.jsonValue()).type, 'ready');
  }
  await page.locator('#btnAddSource').click();
  await page.getByText('115 网盘', { exact: true }).waitFor({ state: 'visible' });
  assert.equal(await page.locator('#cloudOAuthMethod').inputValue(), 'qr');
  assert.equal(await page.locator('#cloudOAuthProviders label').count(), 2);
  await page.locator('#cloudOAuthContinue').click();
  await page.locator('#cloudOAuthQR').waitFor({ state: 'visible' });
  await page.getByText('授权已过期，请重新发起。', { exact: true }).waitFor();
  await page.locator('#cloudOAuthContinue').click();
  await page.getByText('已扫码，等待手机确认授权。').waitFor();
  await page.getByText('资料.pdf', { exact: true }).waitFor();
  assert.ok(await page.locator('#btnUploadA').isHidden());
  assert.equal(await page.locator('.file-row .js-ren,.file-row .js-del').count(), 0);
  await page.evaluate(() => { window.cloudTest.expired = true; });
  await page.locator('#btnRefreshA').click();
  await page.locator('.oauth-expired button').click();
  await page.waitForFunction(() => document.querySelectorAll('#cloudOAuthProviders label').length === 1);
  await page.locator('#cloudOAuthMethod').selectOption('browser');
  await page.evaluate(() => { window.cloudTest.expired = false; });
  await page.locator('#cloudOAuthContinue').click();
  await page.getByText('请在浏览器登录并允许访问，完成后会自动连接。').waitFor();
  await page.getByText('资料.pdf', { exact: true }).waitFor();
  const state = await page.evaluate(() => ({
    sources: JSON.parse(localStorage.getItem('bookstark.cloudDrive.sources.v1')),
    calls: window.cloudTest.calls,
  }));
  assert.equal(state.sources.length, 1);
  assert.equal(state.sources[0].oauthConnection, 'test-handle-3');
  assert.equal(state.sources[0].oauthMethod, 'browser');
  assert.ok(state.calls.some(call => call.action === 'disconnect' && call.connection === 'test-handle-2'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#btnMobileAdd').click();
  await page.locator('#cloudOAuthAdvanced').click();
  await page.locator('#sourceModal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#sourceModal .driver-opt[data-driver="webdav"]').count(), 1);
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    for (const flow of [page => adminFlow(context, page), toolFlow]) {
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await flow(page);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
