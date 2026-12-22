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
      if (r.status() >= 400 && r.status() !== 404)
        console.log(r.url(), (await r.text().catch(() => '')).slice(0, 128));
    });
    const batches = [],
      urls = [];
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
    await frame.locator('.editor-picture img[src]').evaluate((img) => img.decode());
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
    const peer = other;
    const remote = peer.frameLocator('#marketFrameHost iframe');
    const openBackup = async (f) => {
      await f.locator('#settingsMenuBtn').click();
      await f.locator('#settingsTabs button').nth(1).click();
    };
    const confirm = async (p) => p.locator('.tool-transfer .bs-btn-primary').click();
    await openBackup(remote);
    await remote.locator('#syncManage summary').click();
    await remote.locator('#issueToken').click();
    await confirm(peer);
    const token = await peer.locator('.tool-transfer input').inputValue();
    assert.ok(token.startsWith('bsn1_'));
    await peer.locator('.tool-transfer .bs-btn-cancel').click();
    await openBackup(frame);
    await frame.locator('#syncNotesBtn').click();
    await page.locator('.tool-transfer input').first().fill(remoteOrigin);
    await page.locator('.tool-transfer input').last().fill(token);
    await confirm(page);
    await frame.getByText('立即同步', { exact: true }).waitFor();
    await frame.locator('#syncNotesBtn').click();
    await frame.locator('#syncSummary').filter({ hasText: '上次同步' }).waitFor();
    console.log(await frame.locator('#syncSummary').innerText());
    if (process.env.NAV_SHOTS) {
      await frame.locator('#toast').waitFor({ state: 'hidden' });
      await frame.locator('#settingsMenu').screenshot({ path: process.env.NAV_SHOTS + '/sync-desktop.png' });
      await page.setViewportSize({ width: 390, height: 844 });
      await frame.locator('#settingsMenu').screenshot({ path: process.env.NAV_SHOTS + '/sync-mobile.png' });
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    await frame.locator('#closeSettings').click();
    await page.reload();
    await peer.reload();
    await frame.locator('#memoGrid article').first().waitFor({ state: 'attached' });
    assert.equal(await frame.locator('#memoGrid article').count(), 4);
    await remote.locator('[data-view-tab=notes]').click();
    await remote.locator('.memo-image img[src]').evaluate((img) => img.decode());
    assert.equal(await remote.locator('#memoGrid article').count(), 4);
    console.log('PASS two-way merge with attachments');
    assert.ok(urls.some((u) => /images\/[a-f0-9]{64}\?preview=1/.test(u)));
    assert.ok(!urls.some((u) => decodeURIComponent(u).includes('/files/attachments/')));
    await openBackup(frame);
    const download = page.waitForEvent('download');
    await frame.locator('#exportZipBtn').click();
    const zip = require('node:fs').readFileSync(await (await download).path());
    await frame.locator('#closeSettings').click();
    const damaged = Buffer.from(zip);
    const offset = damaged.indexOf(Buffer.from('89504e47', 'hex'));
    assert.ok(offset > 0);
    damaged[offset] ^= 1;
    const sync = (action) =>
      page.evaluate(
        async (action) => BookStarkSync.run(await BookStarkMarketStore.get('', 244), action),
        action,
      );
    const records = async (p, id, changes = []) =>
      p.evaluate(
        async ({ id, changes }) => {
          const m = await BookStarkMarketStore.get('', id);
          const db = (q) => BookStarkMarketStore.database(id, m.revision, m.instance, 'nav-notes', q);
          if (changes.length)
            await db({
              op: 'batch',
              rows: changes.map(
                ([id, version, content, pinned = false, archived = false, createdAt = 1]) => ({
                  bucket: 'notes',
                  id,
                  version,
                  value:
                    content === null
                      ? null
                      : { rank: 1, item: { id, content, pinned, archived, createdAt, updatedAt: createdAt } },
                }),
              ),
            });
          const { rows } = await db({ op: 'snapshot' });
          return rows
            .filter((r) => r.bucket === 'notes' || r.bucket === 'trash')
            .sort((a, b) => a.id.localeCompare(b.id));
        },
        { id, changes },
      );
    await records(page, 244, [
      ['zz-dup', 0, '一样的正文', true, true, 10],
      ['ww-space', 0, '一样的正文 '],
    ]);
    await records(peer, 245, [
      ['aa-dup', 0, '一样的正文', false, false, 20],
      ['mm-dup', 0, '一样的正文', false, false, 15],
    ]);
    assert.equal((await sync('sync')).duplicates, 2);
    const both = () => Promise.all([records(page, 244), records(peer, 245)]);
    const snapshot = await both();
    for (const rows of snapshot) {
      const active = rows.filter((r) => r.bucket === 'notes' && r.value).map((r) => r.value.item);
      const same = active.filter((r) => r.content === '一样的正文');
      assert.equal(same.length, 1);
      assert.deepEqual(same[0], {
        id: 'aa-dup',
        content: '一样的正文',
        createdAt: 10,
        updatedAt: 20,
        pinned: true,
        archived: false,
      });
      assert.ok(active.some((r) => r.content === '一样的正文 '));
      const trash = rows.filter((r) => r.bucket === 'trash');
      assert.equal(trash.length, 1);
      assert.equal(trash[0].value.item.reason, 'dedup');
    }
    for (let i = 0; i < 2; i++) {
      const r = await sync('sync');
      assert.deepEqual([r.duplicates, r.sent, r.received, r.conflicts], [0, 0, 0, 0]);
      assert.deepEqual(await both(), snapshot);
    }
    console.log('PASS deterministic exact dedup, metadata union, whitespace, two idempotent repeats');
    const version = (rows) => rows.find((r) => r.id === 'aa-dup').version;
    await records(page, 244, [['aa-dup', version(snapshot[0]), '本站修改']]);
    await records(peer, 245, [['aa-dup', version(snapshot[1]), '远端修改']]);
    assert.equal((await sync('sync')).conflicts, 1);
    await openBackup(frame);
    await frame.locator('#syncConflicts').click();
    await page.locator('.tool-transfer').getByText('采用远端').click();
    await frame.locator('#syncConflicts').waitFor({ state: 'hidden' });
    await frame.locator('#closeSettings').click();
    for (const rows of await both())
      assert.equal(rows.find((r) => r.id === 'aa-dup').value.item.content, '远端修改');
    await page.evaluate(async () =>
      BookStarkSync.run(await BookStarkMarketStore.get('', 244), 'mode', 'open'),
    );
    await records(peer, 245, [['auto', 0, '自动同步']]);
    await page.reload();
    await frame.locator('[data-view-tab=notes]').click();
    await frame.getByText('自动同步', { exact: true }).first().waitFor();
    await page.bringToFront();
    await frame.locator('#settingsMenuBtn').evaluate((el) => {
      const w = el.ownerDocument.defaultView;
      const interval = w.setInterval.bind(w);
      w.setInterval = (cb, ms, ...rest) => {
        if (ms === 900000) w.testTick = cb;
        return interval(cb, ms, ...rest);
      };
    });
    await openBackup(frame);
    await frame.locator('#syncMode').selectOption('15');
    await frame.locator('#syncHint').waitFor();
    await records(peer, 245, [['auto', 1, '定时更新']]);
    await frame.locator('#syncHint').evaluate((el) => el.ownerDocument.defaultView.testTick());
    await frame.locator('#syncSummary').filter({ hasText: '上次同步' }).waitFor();
    await frame.locator('#closeSettings').click();
    await frame.getByText('定时更新', { exact: true }).first().waitFor();
    console.log('PASS scheduled 15-minute callback');
    await openBackup(remote);
    if (!(await remote.locator('#syncManage').evaluate((el) => el.open)))
      await remote.locator('#syncManage summary').click();
    await remote.locator('#revokeToken').click();
    await confirm(peer);
    await remote.locator('#revokeToken').waitFor({ state: 'hidden' });
    await assert.rejects(sync('sync'), /撤销/);
    console.log('PASS conflict center, sync on open, remote token revocation');
    await peer.evaluate(async () => {
      const m = await BookStarkMarketStore.get('', 245);
      await BookStarkMarketStore.clearData(245, m.revision, m.instance);
    });
    await peer.reload();
    await openBackup(remote);
    const upload = (buffer) =>
      remote.locator('#zipInput').setInputFiles({
        name: 'test.zip',
        mimeType: 'application/zip',
        buffer,
      });
    await upload(damaged);
    await remote.getByText(/ZIP 校验失败/).waitFor();
    assert.equal(await remote.locator('#restoreDialog').count(), 0);
    await upload(zip);
    await remote.getByText(/1 张原图/).waitFor();
    await remote.locator('#mergeData').click();
    await remote.locator('#restoreDialog').waitFor({ state: 'detached' });
    await remote.locator('[data-view-tab=notes]').click();
    assert.equal(await remote.locator('#memoGrid article').count(), 6); // includes two starter notes
    await openBackup(remote);
    await upload(zip);
    await remote.locator('#replaceData').click();
    await remote.locator('#confirmReplace').click();
    await remote.locator('#restoreDialog').waitFor({ state: 'detached' });
    await peer.waitForLoadState('networkidle');
    await peer.reload();
    await remote.locator('[data-view-tab=notes]').click();
    await remote.locator('.memo-image img[src]').evaluate((img) => img.decode());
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
