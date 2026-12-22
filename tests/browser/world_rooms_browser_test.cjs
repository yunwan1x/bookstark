// Run via TestWorldRoomsBrowser only. The market, account and WebDAV database
// are disposable. No credentials, SSH connections or external TV feeds needed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const packages = process.env.BOOKSTARK_WORLD_PACKAGES;
const shots = process.env.BOOKSTARK_WORLD_SHOTS;
const hls = process.env.BOOKSTARK_WORLD_HLS;
const sandboxOrigins = new Set();
const manifest = name => require(`../../tools/${name}/web/tool.json`);

async function install(request, headers, folder, name) {
  const { title, description, version, icon, icon_style, icon_color, access, permissions, category } = manifest(name);
  const file = `bookstark-${name}-${version}.zip`;
  const upload = await request.post(origin + '/api/tool-packages', {
    headers, multipart: { file: { name: file, mimeType: 'application/zip', buffer: await fs.readFile(path.join(packages, folder, file)) } }
  });
  assert.ok(upload.ok(), 'upload ' + file + ': ' + upload.status());
  const item = await upload.json();
  const pub = await request.post(origin + '/api/tool-publications/' + item.id, { headers, data: {
    title, description, version, icon, icon_style, icon_color, access, permissions, category,
    package: item.package.token, entry: item.package.entry
  } });
  assert.ok(pub.ok(), 'publish ' + file + ': ' + pub.status());
  const release = await pub.json();
  const installed = await request.put(origin + '/api/tool-installs/' + item.id, {
    headers, data: { revision: release.revision, hash: release.metadata.hash }
  });
  assert.ok(installed.ok(), 'install ' + file + ': ' + installed.status());
  return item.id;
}

async function shot(page, file) {
  if (!shots) return;
  await fs.mkdir(shots, { recursive: true });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shots, file + '.png') });
}

// Supply only the catalogue, EPG and optional local HLS bytes. The ZIP's own
// player and hls.js still need to load, decode and display the stream.
async function fixtures(route) {
  const url = new URL(route.request().url());
  const headers = { 'Access-Control-Allow-Origin': '*' };
  const local = url.origin === origin || sandboxOrigins.has(url.origin);
  if (local && url.pathname.endsWith('/lib/default-channels.json')) {
    const channels = ['山河纪行 · 演示', '自然之声 · 演示', '旅行电台 · 演示'].map((name, i) => ({
      id: 'demo' + i, name, shortCode: 'DEMO ' + (i + 1), epgCode: i === 0 ? 'travel' : '',
      sources: hls ? [{ id: 'local', protocol: 'https', label: '本地 HLS 样片', url: 'https://video.example.invalid/travel.m3u8' }] : []
    }));
    return route.fulfill({ headers, json: { defaultChannelId: 'demo0', channels } });
  }
  if (url.hostname === 'video.example.invalid' && hls && /^\/(travel\.m3u8|part\d+\.ts)$/.test(url.pathname)) {
    return route.fulfill({ headers, path: path.join(hls, url.pathname.slice(1)),
      contentType: url.pathname.endsWith('.ts') ? 'video/mp2t' : 'application/vnd.apple.mpegurl' });
  }
  if (url.hostname === 'api.cntv.cn') {
    const now = Math.floor(Date.now() / 1000);
    const program = ['雪山日出', '山野漫游', '大理 · 风从洱海来', '水乡人家', '城市夜色'].map((t, i) => ({
      t, st: now + i * 1800 - 4080, et: now + (i + 1) * 1800 - 4080
    }));
    return route.fulfill({ headers, json: { travel: { program } } });
  }
  if (url.pathname === '/api/proxy/fetch') {
    const body = ['#EXTM3U', ...['FR', 'IT'].flatMap(country => [
      `#EXTINF:-1 tvg-id="test-${country}" tvg-country="${country}" group-title="旅行",Travel ${country}`,
      'https://video.example.invalid/travel.m3u8'
    ])].join('\n');
    return route.fulfill({ headers, contentType: 'application/vnd.apple.mpegurl; charset=utf-8', body });
  }
  if (local || ['blob:', 'data:'].includes(url.protocol)) return route.continue();
  return route.abort();
}

(async () => {
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  const browser = await chromium.launch({ headless: true, args: ['--disable-webgl'] });
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  context.setDefaultTimeout(12000);
  const errors = [], sockets = [];
  context.on('page', p => {
    p.on('pageerror', err => errors.push(err.message));
    p.on('response', response => {
      if (response.status() < 400) return;
      const url = new URL(response.url());
      if (sandboxOrigins.has(url.origin) || url.pathname.startsWith('/api/tool-assets/')) {
        errors.push('Package asset: ' + response.status() + ' ' + path.basename(url.pathname));
      }
    });
    p.on('websocket', ws => sockets.push(new URL(ws.url()).pathname));
  });
  const request = context.request;
  try {
    const login = await request.post(origin + '/api/login', { data: { account: 'admin', password: process.env.BOOKSTARK_TEST_PASSWORD } });
    assert.ok(login.ok());
    const headers = { Origin: origin, 'X-CSRF-Token': (await (await request.get(origin + '/api/csrf-token')).json()).csrf_token };
    const settings = await request.put(origin + '/api/tool-market/settings', { headers, data: {
      enabled: true, name: 'Room test', public_url: origin, login_required: false, members_publish: true, review_required: false
    } });
    assert.ok(settings.ok());
    const ids = {
      tv: await install(request, headers, 'tv', 'live-tv'),
      terminal: await install(request, headers, 'ssh', 'ssh-terminal'),
      vault: await install(request, headers, 'vault', 'vault-2fa'),
      radio: await install(request, headers, 'radio', 'radio')
    };
    const rows = (await (await request.get(origin + '/api/tool-installs')).json()).tools;
    for (const row of rows) {
      assert.equal(row.id, ids[row.spatial?.template], row.title);
      assert.match(row.instance, /^[a-f0-9]{32}$/);
      sandboxOrigins.add('http://tool-' + row.instance + '.localhost:' + new URL(origin).port);
      assert.ok(!row.values && !row.content && !row.package_files);
    }
    await context.route('**/*', fixtures);
    const world = await context.newPage();
    await world.goto(origin + '/world');
    assert.equal(await world.locator('#shelf').count(), 0);
    await world.click('#dock [data-key=tools]');
    await world.click('#workshop .drawer-btn');
    await world.waitForSelector('[data-room=vault]');
    assert.equal(await world.locator('.room-card').count(), 4);
    await shot(world, '16-rooms');
    await world.fill('.drawer input', '2FA');
    assert.equal(await world.locator('.room-card').count(), 1);
    await world.fill('.drawer input', '');
    async function launch(room, builtin = false) {
      const selector = builtin ? `.drawer [data-builtin=${room}]` : `[data-room=${room}]`;
      const [page] = await Promise.all([world.waitForEvent('popup'), world.click(selector)]);
      const iframe = page.locator('#marketFrameHost iframe');
      const frame = page.frameLocator('#marketFrameHost iframe');
      await frame.locator('html[data-voxel]').waitFor({ state: 'attached' });
      const instance = rows.find(row => row.id === ids[room]).instance;
      assert.equal(new URL(await iframe.getAttribute('src')).hostname, 'tool-' + instance + '.localhost');
      assert.ok((await iframe.getAttribute('sandbox')).includes('allow-scripts'));
      assert.equal(await frame.locator('html').evaluate(() => {
        try { return !parent.document; } catch { return true; }
      }), true, 'Tool cannot read the application DOM');
      assert.equal(new URL(page.url()).pathname, '/tools/run/' + ids[room]);
      assert.equal(await page.getAttribute('#toolRuntimeBack','href'),'/world');
      return { page, frame };
    }
    {
      const { page, frame } = await launch('radio', true);
      await frame.locator('#vRoom').waitFor();
      await frame.locator('#vWorld').click();
      await frame.locator('#vList strong').filter({hasText:'FIP Jazz'}).waitFor();
      await page.close();
      console.log('PASS radio ZIP reused from the built-in entry');
    }
    {
      const { page, frame: f } = await launch('vault');
      const master = randomUUID();
      await f.locator('#masterPassword').fill(master);
      await f.locator('#confirmMasterPassword').fill(master);
      // Reveal the random fixture password; locking must reset the control.
      await f.locator('#toggleMasterVis').click();
      await f.locator('#lockSubmitBtn').click();
      await f.locator('#workspace').waitFor();
      assert.match(await f.locator('#syncStatusText').innerText(), /工作区/);
      await shot(page, '17-vault-empty');
      for (const [title, account] of [['山野笔记', 'notes'],['拾光相册', 'photos'],['云端书架', 'reader'],['洱海旅行社 · 演示', 'demo']]) {
        await f.locator('#newEntryBtn').click();
        await f.locator('#fTitle').fill(title);
        await f.locator('#fUsername').fill(account + '@example.invalid');
        await f.locator('#fUrl').fill('https://example.invalid');
        await f.locator('#toggleGenBtn').click();
        await f.locator('#runGenBtn').click();
        if (account !== 'photos') {
          await f.locator('#toggleTotpSectionBtn').click();
          await f.locator('#fTotpSecret').fill('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'); // public RFC test vector
        }
        await f.locator('#saveEntryBtn').click();
        await f.locator('#entryForm').waitFor({ state: 'hidden' });
      }
      const code = f.locator('#detailTotpCode');
      await code.filter({hasText:/\d{3}\s\d{3}/}).waitFor();
      const old = await f.locator('#detailTotpRem').textContent();
      await f.locator('#detailTotpRem').filter({ hasText: new RegExp('^' + old + '$') }).waitFor({ state: 'hidden' });
      await f.locator('[data-cat=has_totp]').click();
      assert.equal(await f.locator('.entry-card').count(), 3);
      await f.locator('[data-cat=all]').click();
      await f.locator('#toast').waitFor({state:'hidden'});
      await shot(page, '18-vault-code');
      assert.equal(await world.getByText('洱海旅行社 · 演示').count(), 0);
      await f.locator('.cat-foot .room-switch').click();
      assert.equal(await f.locator('html[data-voxel]').count(), 0);
      await code.waitFor();
      await f.locator('.cat-foot .room-switch').click();
      await f.locator('#detailShowQrBtn').click();
      await f.locator('#qrSvgWrap svg').waitFor();
      await f.locator('#qrModal .modal-foot [data-close-modal]').click();
      await f.locator('#searchInput').fill('洱海');
      await f.locator('#lockNowBtn').click();
      assert.equal(await f.locator('#entryList>*, #detailView>*, #qrSvgWrap>*').count(), 0);
      assert.equal(await f.locator('#masterPassword').getAttribute('type'), 'password');
      assert.ok(await f.locator('#fPassword, #fTotpSecret, #searchInput').evaluateAll(
        fields => fields.length === 3 && fields.every(field => !field.value)), 'No editor secrets or search text after locking');
      await f.locator('#masterPassword').fill('wrong-test-value');
      await f.locator('#lockSubmitBtn').click();
      await f.locator('#lockError').waitFor();
      assert.equal(await f.locator('#workspace').isVisible(), false);
      await page.reload();
      await f.locator('#masterPassword').waitFor();
      assert.ok(await f.locator('#confirmPasswordField').isHidden(), 'Retains encrypted vault after reload');
      await shot(page, '19-vault-locked');
      await f.locator('#masterPassword').fill(master);
      const rect = await page.locator('#marketFrameHost iframe').boundingBox();
      await page.mouse.click(rect.x + rect.width * .377, rect.y + rect.height * .55);
      await code.waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      await shot(page, '20-vault-mobile');
      await f.locator('#detailLockBtn').click();
      await f.locator('#lockScreen').waitFor();
      assert.equal(await code.count(), 0);
      assert.equal(await f.locator('#masterPassword').inputValue(),'');
      await page.close();
      const reopened = await launch('vault', true);
      await reopened.frame.locator('#masterPassword').fill(master);
      await reopened.frame.locator('#lockSubmitBtn').click();
      await reopened.frame.locator('#detailTotpCode').filter({hasText:/\d{3}\s\d{3}/}).waitFor();
      assert.equal(await reopened.frame.locator('.entry-card').count(), 4);
      await reopened.page.close();
      const [regular] = await Promise.all([world.waitForEvent('popup'), world.click('.installed[href="/tools/run/' + ids.vault + '"]')]);
      const original = regular.frameLocator('#marketFrameHost iframe');
      await original.locator('#masterPassword').waitFor();
      assert.equal(await original.locator('html[data-voxel]').count(), 0);
      assert.ok(await original.locator('#confirmPasswordField').isHidden(), 'Same vault from original 2D entry');
      await regular.close();
      console.log('PASS vault: saved encrypted fixture, wrong password, lock/wheel, TOTP, desktop/mobile, original 2D');
    }
    {
      const {page, frame: f} = await launch('terminal');
      for (const [alias,host] of [['开发机','dev'],['测试机','test'],['文件仓库','files']]) {
        await f.locator('#rackNew').click();
        await f.locator('#hostName').fill(alias);
        await f.locator('#host').fill(host + '.example.invalid');
        await f.locator('#username').fill('demo');
        await f.locator('#saveHost').click();
        await f.locator('.host-row').filter({hasText:alias}).waitFor();
        await f.locator('#rackBack').click();
      }
      await f.locator('.host-row').nth(1).click();
      assert.equal(await f.locator('#host').inputValue(), 'test.example.invalid');
      assert.equal(await f.locator('.tab').count(), 0);
      await page.reload();
      await f.locator('.host-row').nth(2).waitFor();
      await shot(page, '21-ssh-rack');
      assert.ok(!sockets.some(p=>p.includes('socket')));
      await page.close();
      console.log('PASS SSH: saved aliases, selection without connection, persisted through sandbox reload');
    }
    {
      const installed = await launch('tv');
      await installed.frame.locator('#stage-channel-name').filter({hasText:'山河纪行'}).waitFor();
      await installed.frame.locator('#room-remote').click();
      await installed.frame.locator('#room-star').click();
      await installed.frame.locator('#room-star[aria-pressed=true]').waitFor();
      await installed.page.locator('#toolPullbar .bs-pullbar-tab').press('ArrowDown');
      await installed.page.click('#toolRuntimeBack');
      await installed.page.waitForURL(origin+'/world');
      await installed.page.close();
      const {page, frame: f} = await launch('tv', true);
      await f.locator('#stage-channel-name').filter({hasText:'山河纪行'}).waitFor();
      assert.equal(await f.locator('#room-star').getAttribute('aria-pressed'),'true','Built-in TV reuses market favorites');
      if (hls) {
        const video = f.locator('.player-tile video').first();
        await f.locator('.player-tile .tile-overlay').waitFor({state:'hidden'});
        await page.waitForTimeout(3600);
        const playing = await video.evaluate(v=>v.currentTime>0 && !v.paused && v.videoWidth>0);
        assert.ok(playing, 'The packaged player decoded the local HLS sample');
        await shot(page, '22-tv-room');
      }
      await f.locator('#room-remote').click();
      await f.locator('#room-down').click();
      await shot(page,'23-tv-remote');
      await f.locator('#room-ok').click();
      await f.locator('#stage-channel-name').filter({hasText:'自然之声'}).waitFor();
      await f.locator('#room-guide').click();
      assert.match(await f.locator('#epg-body').innerText(),/暂无/);
      await f.locator('#btn-prev-channel').click();
      await f.locator('#epg-body .current').waitFor();
      await shot(page, '24-tv-paper');
      await f.locator('#btn-epg-close').click();
      await f.locator('#room-globe').click();
      await f.locator('#watch-country-filter').waitFor();
      await f.locator('#watch-country-filter').selectOption({index:1});
      assert.equal(await f.locator('.channel-row').count(),1);
      await f.locator('[data-scope=cctv]').click();
      await f.locator('#room-close').click();
      await page.setViewportSize({ width:390,height:844 });
      await shot(page,'25-tv-mobile');
      await page.locator('#toolPullbar .bs-pullbar-tab').press('ArrowDown');
      await page.click('#toolRuntimeBack');
      await page.waitForURL(origin+'/world');
      assert.equal(await page.locator('#marketFrameHost iframe').count(),0);
      await page.close();
      console.log('PASS TV: room, remote, guide/empty guide, world filter, exit' + (hls ? ', local HLS' : ''));
    }
    const after = (await (await request.get(origin + '/api/tool-installs')).json()).tools;
    assert.equal(after.length, rows.length, 'Built-in entries reused the installed packages');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})();
