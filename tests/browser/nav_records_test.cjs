const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--no-sandbox'],
  });
  try {
    const origin = process.env.BOOKSTARK_TEST_ORIGIN;
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror', console.error);
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log(msg.text().slice(0, 230));
    });
    page.on('response', async (r) => {
      if (r.status() >= 400 && r.status() !== 404) console.log(r.url(), (await r.text()).slice(0, 128));
    });
    const batches = [], urls = [];
    page.on('request', (req) => {
      urls.push(req.url());
      if (req.url().endsWith('/db')) {
        const q = req.postDataJSON();
        if (q.op === 'batch' && q.name === 'nav-notes') batches.push(q.rows);
      }
    });
    await page.goto(origin + '/login');
    assert.equal(
      await page.evaluate(
        async (password) =>
          (
            await fetch('/api/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ account: 'admin', password }),
            })
          ).status,
        process.env.BOOKSTARK_TEST_PASSWORD,
      ),
      200,
    );
    await page.goto(origin + '/tools/run/244');
    const frame = page.frameLocator('#marketFrameHost iframe');
    await frame.locator('[data-view-tab=notes]').click();
    await frame.getByText('existing record', { exact: true }).first().waitFor();
    assert.equal(batches.length, 0);
    const installed = await page.evaluate(() => BookStarkMarketStore.get('', 244));
    await page.evaluate(async (m) => {
      const call = (options) =>
        BookStarkMarketStore.database(244, m.revision, m.instance, 'offline-test', options);
      await call({ op: 'snapshot' });
    }, installed);
    await context.setOffline(true);
    const offline = await page.evaluate(async (m) => {
      const call = (options) =>
        BookStarkMarketStore.database(244, m.revision, m.instance, 'offline-test', options);
      const response = await call({
        op: 'batch',
        rows: [{ bucket: 'notes', id: 'pending', version: 0, value: { content: 'offline' } }],
      });
      const cached = await call({ op: 'snapshot' });
      return [response.offlineQueued, cached.offline, cached.rows[0].value.content];
    }, installed);
    assert.deepEqual(offline, [true, true, 'offline']);
    await context.setOffline(false);
    await page.evaluate(() => BookStarkMarketStore.flushOfflineQueue(244));
    const replayed = await page.evaluate(
      (m) =>
        BookStarkMarketStore.database(244, m.revision, m.instance, 'offline-test', {
          op: 'get',
          bucket: 'notes',
          id: 'pending',
        }),
      installed,
    );
    assert.equal(replayed.rows[0].version, 1);
    const merged = await page.evaluate(() => {
      const n = (content) => ({ content, createdAt: 1, updatedAt: 2, pinned: false, archived: false });
      const merge = BookStarkSync.merge;
      return [
        merge(n('a\nb'), n('a1\nb'), n('a\nb1')).content,
        merge(n('x'), n('y'), n('z')) === undefined,
        merge(n('x'), null, n('z')) === undefined,
      ];
    });
    assert.deepEqual(merged, ['a1\nb1', true, true]);
    console.log('PASS offline replay, nonoverlapping changes, same-line and delete/edit conflicts');
    await frame.locator('#write').click();
    const editor = frame.locator('#noteComposer .cm-content');
    await editor.pressSequentially('hello world');
    await context.setOffline(true);
    await editor.evaluate((el) => {
      const dt = new DataTransfer();
      const bytes = Uint8Array.from(
        atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),
        (c) => c.charCodeAt(0),
      );
      dt.items.add(new File([bytes], 'a.png', { type: 'image/png' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await frame.locator('.editor-picture img[src]').evaluate(img => img.decode());
    await context.setOffline(false);
    await page.evaluate(() => BookStarkMarketStore.flushOfflineQueue(244));
    await editor.press('Control+Enter');
    await frame.locator('.memo-image img[src]').waitFor();
    await page.waitForLoadState('networkidle');
    assert.equal(batches.at(-1).length, 1);
    assert.equal(batches.at(-1)[0].bucket, 'notes');
    await page.reload();
    await frame.locator('[data-view-tab=notes]').click();
    await frame.locator('.memo-image img[src]').evaluate((img) => img.decode());
    assert.equal(await frame.locator('#memoGrid article').count(), 3);
    await frame.locator('.note-more').first().click();
    await frame.locator('[data-act=publish]').first().click();
    const pushed = page.waitForResponse((r) => r.url().endsWith('/api/offline/v1/notes/push'));
    await page.locator('.tool-transfer .bs-btn-primary').click();
    const blogID = (await (await pushed).json()).data.blog_id;
    await frame.getByText('已转为私有笔记').first().waitFor();
    await frame.locator('.note-more').first().click();
    await frame.locator('[data-act=publish]').first().click();
    const updated = page.waitForResponse((r) => r.url().endsWith('/api/offline/v1/notes/push'));
    await page.locator('.tool-transfer .bs-btn-primary').click();
    assert.equal((await (await updated).json()).data.blog_id, blogID);
    await frame.getByText('笔记已更新').first().waitFor();
    console.log('PASS existing database, one-row insert, image reload and publish');
    const other = await page.context().newPage();
    const remoteOrigin = origin.replace('127.0.0.1', 'localhost');
    assert.notEqual(remoteOrigin, origin);
    await other.goto(remoteOrigin + '/login');
    assert.equal(
      await other.evaluate(
        async (password) =>
          (
            await fetch('/api/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ account: 'admin', password }),
            })
          ).status,
        process.env.BOOKSTARK_TEST_PASSWORD,
      ),
      200,
    );
    await other.goto(remoteOrigin + '/tools/run/245');
    await other.frameLocator('#marketFrameHost iframe').locator('#write').waitFor({ state: 'attached' });
    await other.close();
    const popup = page.waitForEvent('popup');
    const result = page.evaluate(
      (address) => BookStarkMarketStore.get('', 244).then((meta) => BookStarkSync.start(meta, address)),
      remoteOrigin + '/tools/run/245',
    );
    await page.locator('.tool-transfer .bs-btn-primary').click();
    const peer = await popup;
    peer.setDefaultTimeout(9000);
    await peer.locator('.tool-transfer .bs-btn-primary').click();
    await page.locator('.tool-transfer .bs-btn-primary').click();
    await peer.locator('.tool-transfer .bs-btn-primary').click();
    assert.equal(await result, '同步完成');
    await page.reload();
    await frame.locator('#memoGrid article').first().waitFor({ state: 'attached' });
    assert.equal(await frame.locator('#memoGrid article').count(), 4);
    await peer.waitForTimeout(800);
    const remote = peer.frameLocator('#marketFrameHost iframe');
    await remote.locator('[data-view-tab=notes]').click();
    await remote.locator('.memo-image img[src]').evaluate((img) => img.decode());
    assert.equal(await remote.locator('#memoGrid article').count(), 4);
    console.log('PASS two-way merge with attachments');
    assert.ok(urls.some(u => /images\/[a-f0-9]{64}\?preview=1/.test(u)));
    assert.ok(!urls.some(u => decodeURIComponent(u).includes('/files/attachments/')));
    const openBackup = async f => {
      await f.locator('#settingsMenuBtn').click();
      await f.locator('#settingsTabs button').nth(1).click();
    };
    await openBackup(frame);
    const download = page.waitForEvent('download');
    await frame.locator('#exportZipBtn').click();
    const zip = require('node:fs').readFileSync(await (await download).path());
    const damaged = Buffer.from(zip);
    const offset = damaged.indexOf(Buffer.from('89504e47', 'hex'));
    assert.ok(offset > 0);
    damaged[offset] ^= 1;
    await peer.evaluate(async () => {
      const m = await BookStarkMarketStore.get('', 245);
      await BookStarkMarketStore.clearData(245, m.revision, m.instance);
    });
    await peer.reload();
    await openBackup(remote);
    const upload = buffer => remote.locator('#zipInput').setInputFiles({
      name: 'test.zip', mimeType: 'application/zip', buffer,
    });
    await upload(damaged);
    await remote.getByText(/ZIP 校验失败/).waitFor();
    assert.equal(await remote.locator('#restoreDialog').count(), 0);
    await upload(zip);
    await remote.getByText(/1 张原图/).waitFor();
    await remote.locator('#mergeData').click();
    await remote.locator('#restoreDialog').waitFor({state:'detached'});
    await remote.locator('[data-view-tab=notes]').click();
    assert.equal(await remote.locator('#memoGrid article').count(), 6); // includes two starter notes
    await openBackup(remote);
    await upload(zip);
    await remote.locator('#replaceData').click();
    await remote.locator('#confirmReplace').click();
    await remote.locator('#restoreDialog').waitFor({state:'detached'});
    await peer.waitForLoadState('networkidle');
    await peer.reload();
    await remote.locator('[data-view-tab=notes]').click();
    await remote.locator('.memo-image img[src]').evaluate(img => img.decode());
    assert.equal(await remote.locator('#memoGrid article').count(), 4);
    console.log('PASS image ZIP validated, damaged image rejected, clean install restored');
    await page.evaluate(async () => {
      const m = await BookStarkMarketStore.get('', 244);
      await BookStarkMarketStore.remove(244, m.revision, m.instance, false);
    });
    const note = (await (await context.request.get(origin + '/api/blogs/' + blogID)).json()).data;
    assert.equal(note.blog_type, 'note');
    assert.equal(note.visibility, 0);
    assert.equal(note.version, 2);
    assert.equal(note.shared, false);
    assert.match(note.blog_content, /hello world/);
    assert.doesNotMatch(note.blog_content, /attachment:/);
    const url = note.blog_content.match(/\((\/upload-files\/[^)]+)\)/)[1];
    const res = await context.request.get(origin + url);
    assert.equal(res.status(), 200);
    assert.ok((await res.body()).length);
    console.log('PASS standalone private note and image after removal without retained data');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
