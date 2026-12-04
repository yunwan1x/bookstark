const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const toolURL = origin + '/test-cloud-drive/';
const packageDir = process.env.BOOKSTARK_CLOUD_TEST_PACKAGE;
const apiPage = 'https://api.oplist.org/';

async function checkAdmin(context) {
  const login = await context.request.post(origin + '/api/login', {
    data: { account: 'admin', password: process.env.BOOKSTARK_TEST_PASSWORD },
  });
  assert.equal(login.status(), 200);
  const page = await context.request.get(origin + '/admin/system');
  assert.equal(page.status(), 200);
  assert.ok(!(await page.text()).includes('网盘授权'));
  for (const route of ['/admin/cloud-drive', '/api/admin/cloud-drive', '/tools/cloud-drive/oauth/callback']) {
    assert.equal((await context.request.get(origin + route, { maxRedirects: 0 })).status(), 404, route);
  }
  assert.equal((await context.request.post(origin + '/api/tool-installs/248/cloud-oauth', { maxRedirects: 0 })).status(), 404);
}

async function toolFlow(context, page) {
  const mimeTypes = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
  await page.route(toolURL + '**', async route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() || 'index.html';
    const mime = mimeTypes[path.extname(name)];
    if (!mime) return route.abort();
    return route.fulfill({ contentType: mime, body: await fs.readFile(path.join(packageDir, name)) });
  });
  await context.route(apiPage, route => route.fulfill({ contentType: 'text/html', body: '<title>OpenList API</title>' }));
  await page.addInitScript(() => {
    const key = 'bookstark.cloudDrive.sources.v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify([
      { id: 'old-mount', name: '之前的挂载', driver: '115', oauthConnection: 'retired' },
      { id: 'manual-mount', name: '原有节点', driver: 'alist', url: 'http://alist.local:5244', basePath: '/Existing', user: 'fixture' },
    ]));
    const calls = [];
    window.alistRequests = calls;
    const secrets = new Map([['cd_manual-mount_pass', 'fixture-password']]);
    window.BookStark = {
      secrets: { get: async name => secrets.get(name), set: async (name, value) => secrets.set(name, value) },
      sockets: { async connect(host, port) {
        if (host !== 'alist.local' || port !== 5244) throw Error('Unexpected test destination');
        let input = '';
        const socket = {
          close() {},
          async send(chunk) {
            input += new TextDecoder().decode(chunk);
            const split = input.indexOf('\r\n\r\n');
            if (split < 0) return;
            const headers = input.slice(0, split);
            const body = input.slice(split + 4);
            const length = Number(headers.match(/Content-Length: (\d+)/i)?.[1] || 0);
            if (body.length < length) return;
            const [, endpoint] = headers.split(' ');
            const params = JSON.parse(body);
            calls.push({ endpoint, params, authorization: headers.match(/Authorization: ([^\r\n]+)/i)?.[1] });
            const data = endpoint === '/api/auth/login' ? { token: 'node-token' }
              : { content: [{ name: 'archive.pdf', size: 42, is_dir: false }] };
            const response = JSON.stringify({ code: 200, data });
            const reply = new TextEncoder().encode('HTTP/1.1 200 OK\r\nContent-Length: ' + response.length + '\r\nConnection: close\r\n\r\n' + response);
            setTimeout(() => socket.onmessage({ data: reply.buffer }), 0);
          },
        };
        return socket;
      } },
    };
  });
  await page.goto(toolURL);
  await page.getByText('archive.pdf', { exact: true }).waitFor();
  assert.equal(await page.locator('#cloudOAuthDialog').count(), 0);
  await page.locator('#btnAddSource').click();
  const sourceForm = page.locator('#sourceForm');
  for (const driver of ['gdrive', 'onedrive', 'alist']) {
    await sourceForm.locator(`[data-driver="${driver}"]`).click();
    const guide = sourceForm.locator('.credential-guide:visible');
    assert.equal(await guide.count(), 1);
    assert.equal(await guide.locator('a').first().getAttribute('href'), apiPage);
    if (driver === 'gdrive') {
      await page.locator('#fGdAuthMode').selectOption('service_account');
      assert.equal(await guide.count(), 0);
    }
  }
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    sourceForm.getByRole('link', { name: 'OpenList 授权页' }).click(),
  ]);
  await popup.waitForURL(apiPage);
  await popup.close();
  await page.locator('#btnCancelSource').click();

  await page.locator('#sourceList').getByText('之前的挂载').click();
  assert.ok(await page.locator('#sourceReconnectNote').isVisible());
  assert.equal(await sourceForm.locator('.driver-opt.active').getAttribute('data-driver'), 'alist');
  await page.locator('#fAlistUrl').fill('http://alist.local:5244');
  await page.locator('#fAlistUser').fill('fixture');
  await page.locator('#fAlistPass').fill('fixture-password');
  await page.locator('#fAlistBase').fill('/Mounted');
  await page.locator('#btnTestSource').click();
  await page.getByText('连接成功！根目录发现 1 项').waitFor();
  await page.locator('#btnSaveSource').click();
  await page.locator('#sourceModal').waitFor({ state: 'hidden' });
  await page.getByText('archive.pdf', { exact: true }).waitFor();
  const result = await page.evaluate(() => ({
    sources: JSON.parse(localStorage.getItem('bookstark.cloudDrive.sources.v1')),
    calls: window.alistRequests,
  }));
  assert.deepEqual(result.sources.map(source => source.id), ['old-mount', 'manual-mount']);
  assert.equal(result.sources[0].basePath, '/Mounted');
  assert.equal(result.sources[0].oauthConnection, undefined);
  assert.equal(result.sources[1].basePath, '/Existing');
  assert.ok(result.calls.some(call => call.endpoint === '/api/auth/login' && call.params.username === 'fixture'));
  assert.ok(result.calls.some(call => call.endpoint === '/api/fs/list' && call.params.path === '/Mounted' && call.authorization === 'node-token'));
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await checkAdmin(context);
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await toolFlow(context, page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
