const typeNote = require('./type-note.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async function desk({ browser, url, shots, errors }) {
  const page = await browser.newPage({ viewport: { width: 1586, height: 992 } });
  page.setDefaultTimeout(5500);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
  await page.addInitScript(() => {
    const storage = new Map();
    // Notes, drafts and both history indexes have separate versioned storage.
    // Keep the test records through page.reload(), just like the workspace host.
    function open(name) {
      const key = 'desk-test:' + name;
      const rows = () => JSON.parse(sessionStorage.getItem(key) || '[]');
      return {
        async snapshot(bucket) {
          return {offline: false, rows: rows().filter(row => !bucket || row.bucket === bucket)};
        },
        async get(bucket, id) { return rows().find(row => row.bucket === bucket && row.id === id) || null; },
        async batch(changes) {
          const records = rows();
          const written = changes.map(change => {
            const index = records.findIndex(row => row.bucket === change.bucket && row.id === change.id);
            if ((records[index]?.version || 0) !== change.version) throw Error('record_conflict');
            const next = {...change, version: change.version + 1};
            if (index < 0) records.push(next);
            else records[index] = next;
            return next;
          });
          sessionStorage.setItem(key, JSON.stringify(records));
          return {rows: written};
        },
      };
    }
    window.BookStark = {
      db: {open},
      files: {
        write: async (file, data) => storage.set(file, data),
        read: async (file) => {
          if (!storage.has(file)) throw Error('file_not_found');
          return storage.get(file);
        },
        list: async dir => [...storage.keys()].filter(file => file.startsWith(dir + '/'))
          .map(path => ({path, is_directory: false})),
        remove: async file => { storage.delete(file); },
      },
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (t) => (window.lastCopy = t) },
    });
  });
  await page.goto(url);
  await page.waitForSelector('.url-tile');
  assert.equal(await page.locator('canvas').count(), 0);
  assert.equal(await page.locator('.url-tile .intro').count(), 12);
  await page.hover('.url-tile:nth-child(3)');
  await page.waitForFunction(() => getComputedStyle(
    document.querySelector('.url-tile:nth-child(3)')).backgroundColor !== 'rgba(0, 0, 0, 0)');
  const shot = async (name) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(shots, 'desk-' + name + '.png') });
  };
  await page.waitForTimeout(380);
  await page.hover('.url-tile:nth-child(3)');
  await shot('home');
  async function checkHeader() {
    const bounds = () =>
      page.locator('.brand h1, .search-wrap, .view-seg, #settingsMenuBtn').evaluateAll((nodes) =>
        nodes.map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [x, y, width, height];
        }),
      );
    const original = await bounds();
    for (const view of ['notes', 'nav']) {
      await page.click('[data-view-tab=' + view + ']');
      assert.deepEqual(await bounds(), original, 'Stable header in ' + view);
    }
    assert(await page.locator('#envTrigger').isVisible());
  }
  await checkHeader();
  assert.deepEqual(await page.locator('[data-view-tab]').evaluateAll(nodes => nodes.map(el => el.dataset.viewTab)), ['nav','notes']);
  assert.equal(await page.locator('[data-default-view=all]').count(), 0);
  await page.keyboard.press('Alt+2');
  await page.keyboard.press('Alt+3');
  assert(await page.locator('#notesSection').isVisible());
  assert(await page.locator('#urlBoardSection').isHidden());
  await page.keyboard.press('Alt+1');
  assert(await page.locator('#urlBoardSection').isVisible());
  assert(await page.locator('#notesSection').isHidden());
  assert.equal(await page.locator('.url-tile').count(), 12);
  await page.click('#settingsMenuBtn');
  assert((await page.locator('#settingsMenu').boundingBox()).width > 620);
  await page.click('#themeDarkBtn');
  await page.keyboard.press('Escape');
  await page.hover('.url-tile:nth-child(3)');
  await shot('night');
  await checkHeader();
  await page.click('#settingsMenuBtn');
  await page.click('#themeLightBtn');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#addLinkBtn');
  await page.click('[data-view-tab=notes]');
  await page.check('.task input >> nth=0');
  await page.uncheck('.task input >> nth=0');
  await page.click('[data-view-tab=nav]');
  await page.click('#envTrigger');
  await page.click('[data-env-id=lan]');
  assert.equal(await page.locator('.env-pill.active').getAttribute('data-env-id'), 'lan');
  await page.hover('.url-tile:nth-child(3)');
  await shot('nav');
  await page.click('.url-tile:nth-child(2)', { button: 'right' });
  await page.click('#quickLinkEdit');
  await page.waitForSelector('#linkDialog[open]');
  await page.fill('#linkDefaultUrlInput', 'https://docker.com');
  assert.equal(await page.locator('#linkIconPreview .mark-docker').count(), 1);
  await page.click('#iconOptions summary');
  await page.click('[data-pick-icon=brand-github]');
  assert.equal(await page.locator('#linkIconPreview .mark-github').count(), 1);
  await page.keyboard.press('Escape');
  await page.click('[data-view-tab=notes]');
  await page.click('#write');
  await typeNote(page, '#noteInput', '临时草稿');
  await page.click('[data-view-tab=nav]');
  await page.click('[data-view-tab=notes]');
  await page.click('#write');
  assert.equal(await page.inputValue('#noteInput'), '临时草稿');
  await typeNote(page, '#noteInput', '#运维 检查镜像\ndocker images');
  await page.keyboard.press('Control+Enter');
  await page.keyboard.press('Control+k');
  await page.fill('.palette input', 'docker');
  await page.click('[data-scope=commands]'); await page.locator('.palette input').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.lastCopy === 'docker images');
  assert.equal(await page.locator('.palette .copied').count(), 1);
  await shot('search');
  await page.keyboard.press('Escape');
  await page.click('[data-view-tab=nav]');
  assert.deepEqual(await page.locator('.env-pill').allInnerTexts(), ['公网', '内网']);
  await page.click('#envTrigger');
  await page.locator('.env-pill.active').press('ArrowLeft');
  assert.equal(await page.locator('.env-pill:focus[aria-checked=true]').innerText(), '公网');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('.env-pill:focus[aria-checked=true]').innerText(), '内网');
  const backup = async (id) => {
    await page.click('#settingsMenuBtn');
    await page.click('#settingsTabs button:nth-child(2)');
    await page.click('#' + id);
    if (id === 'saveSnapshotBtn') await page.waitForFunction(() =>
      document.querySelector('#toast').textContent === '工作区快照已保存');
  };
  await backup('saveSnapshotBtn');
  await backup('clearSamplesBtn');
  await page.waitForFunction(() => !document.querySelector('.url-tile'));
  assert.equal(await page.locator('.url-tile').count(), 0);
  await backup('saveSnapshotBtn');
  await backup('loadSnapshotBtn');
  await page.click('#replaceData');
  await page.click('#confirmReplace');
  await page.locator('#restoreDialog').waitFor({state:'hidden'});
  assert.equal(await page.locator('.url-tile').count(), 0);
  await backup('loadPreviousBtn');
  await page.click('#replaceData');
  await page.click('#confirmReplace');
  await page.locator('#restoreDialog').waitFor({state:'hidden'});
  await page.waitForSelector('.url-tile');
  assert.equal(await page.locator('.url-tile').count(), 12);
  await page.click('#settingsMenuBtn');
  await page.click('#settingsTabs button:first-child');
  assert((await page.locator('#settingsMenu').boundingBox()).width > 620);
  await page.click('#themeDarkBtn');
  await page.keyboard.press('Escape');
  await page.hover('.url-tile:nth-child(3)');
  await page.click('[data-view-tab=notes]');
  await shot('notes');
  await page.waitForTimeout(380);
  await page.click('#write');
  await typeNote(page, '#noteInput', '草稿');
  await page.click('#settingsMenuBtn');
  await page.check('#lightMode');
  assert(await page.locator('html.lightweight').count());
  await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('#noteInput'), '草稿');
  await page.click('[data-view-tab=nav]');
  await page.click('#envTrigger');
  await page.click('.env-pill[data-env-id=public]');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('canvas').count(), 0);
  // Connected workspaces defer fetching notes until the first visit.
  await page.click('[data-view-tab=notes]');
  await page.locator('.memo-card').first().waitFor();
  assert.equal(await page.locator('.memo-card').count(), 3);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const tab of ['notes', 'nav']) {
      await page.click('[data-view-tab=' + tab + ']');
      if (tab === 'notes') {
        assert(await page.locator('.tag-btn-left').first().evaluate(el => el.scrollWidth <= el.clientWidth));
        await page.click('#tagRail [data-filter-tag=ARCHIVED]');
        assert(await page.locator('#tagRail .active').evaluate(el => el.getBoundingClientRect().right <= innerWidth));
        await page.click('#tagRail [data-filter-tag=ALL]');
      }
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        tab + ' overflow at ' + width,
      );
    }
    await page.click('#settingsMenuBtn');
    const menu = await page.locator('#settingsMenu').boundingBox();
    assert(Math.abs(menu.x) < 1 && Math.abs(menu.width - width) < 1);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    await page.fill('.palette input', 'docker');
    assert(
      await page.locator('.palette .modal-box').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.keyboard.press('Escape');
    await page.click('#envTrigger');
    const switches = page.locator('#envBar [role=radio]:visible');
    assert.deepEqual(await switches.allInnerTexts(), ['公网', '内网']);
    assert(await switches.evaluateAll((buttons) => buttons.every((b) =>
      b.clientHeight >= 44 && b.scrollWidth <= b.clientWidth)));
    await page.click('#addLinkBtn');
    assert(await page.isVisible('#linkLanUrlInput'));
    assert(await page.locator('#linkDialog .modal-body').evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1), 'Link dialog overflow at ' + width);
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'desk-mobile.png'), fullPage: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 450 });
    await page.evaluate(() => scrollTo(0, 0));
    const bar = page.locator('.topbar');
    const start = await bar.boundingBox();
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    assert(await page.evaluate(() => scrollY > 0));
    assert.deepEqual(await bar.boundingBox(), start);
    await page.click('#settingsMenuBtn');
    assert(await page.locator('#settingsMenu').isVisible());
    await page.keyboard.press('Escape');
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.click('#settingsMenuBtn');
  await page.click('#settingsTabs button:first-child');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
  await page.locator('#settingsMenu').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const title = await page.locator('.settings-title').boundingBox();
  await page.locator('#general').evaluate((el) => (el.scrollTop = el.scrollHeight));
  assert(await page.locator('#general').evaluate((el) => el.scrollTop > 0));
  assert.deepEqual(await page.locator('.settings-title').boundingBox(), title);
  await page.click('#closeSettings');
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('[data-view-tab=nav]');
  await page.evaluate(async () => {
    (await import('./app/store.js')).data.links = [];
    (await import('./app/layout.js')).renderAll();
  });
  assert(await page.locator('.board-left').isHidden());
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.getByRole('button', { name: '添加网址', exact: true }).count(), 1);
    assert(await page.locator('#urlGrid .empty-state').isVisible());
    assert(await page.locator('#addLinkBtn').evaluate(el => {
      const button = el.getBoundingClientRect();
      const label = el.querySelector('span').getBoundingClientRect();
      return button.right <= innerWidth && button.height >= 42 && button.height - label.height >= 16;
    }));
  }
  await page.click('#addLinkBtn');
  const checkFrame = async () => {
    const frame = await page.locator('#linkForm').boundingBox();
    const lip = await page.locator('#linkDialog').evaluate((el) =>
      parseFloat(getComputedStyle(el).paddingTop),
    );
    for (const selector of ['#linkDialogTitle', '.icon-close', '.modal-foot .btn:visible']) {
      for (const control of await page.locator('#linkForm ' + selector).all()) {
        const box = await control.boundingBox();
        assert(box.x > frame.x + lip && box.x + box.width < frame.x + frame.width - lip);
        assert(box.y > frame.y + lip && box.y + box.height < frame.y + frame.height - lip - 4);
      }
    }
  };
  await checkFrame();
  await page.fill('#linkTitleInput', '示例网址');
  await page.fill('#linkDescriptionInput', '说明文字');
  assert(await page.locator('#padPreview').isVisible());
  assert.equal(await page.innerText('#padTitle'), '示例网址');
  assert.equal(await page.innerText('#padIntro'), '说明文字');
  await page.click('#linkForm [type=submit]');
  assert(await page.isVisible('#linkDialog'), 'An address is required');
  await page.fill('#linkLanUrlInput', 'http://192.168.1.200');
  await page.click('#linkForm [type=submit]');
  assert(await page.locator('#groupTabs').isVisible());
  for (const id of ['public', 'lan']) {
    await page.click('#envTrigger');
    await page.click('[data-env-id=' + id + ']');
    assert.equal(await page.getAttribute('.url-tile-link', 'href'), 'http://192.168.1.200/');
  }
  assert.equal(await page.getByRole('button', { name: '添加网址', exact: true }).count(), 1);
  assert.equal(await page.locator('#urlGrid > *').count(), 1);
  assert.equal(await page.locator('[data-group=ALL]').textContent(), '全部网址');
  await page.click('.url-tile', { button: 'right' });
  await page.click('#quickLinkEdit');
  assert.equal(await page.inputValue('#linkDefaultUrlInput'), '');
  assert.equal(await page.inputValue('#linkLanUrlInput'), 'http://192.168.1.200/');
  await checkFrame();
  await page.click('#deleteLinkBtn');
  await page.click('#deleteDialog [value=cancel]');
  assert(await page.isVisible('#linkDialog'));
  await page.click('#deleteLinkBtn');
  await page.click('#deleteDialog [value=delete]');
  await page.locator('#urlGrid .empty-state').waitFor();
  assert(await page.isVisible('#addLinkBtn'));
  assert(await page.locator('.board-left').isHidden());
  await page.evaluate(async () => {
    const { data } = await import('./app/store.js');
    data.links = Array.from({ length: 20 }, (_, i) => ({
      id: 'demo' + i, title: '网址' + i, group: '测试分组' + i,
      defaultUrl: 'https://github.com', envUrls: {},
    }));
    (await import('./app/layout.js')).renderAll();
  });
  await page.setViewportSize({ width: 800, height: 900 });
  const tabs = page.locator('#groupTabs');
  await tabs.hover();
  await page.mouse.wheel(0, 240);
  await page.waitForFunction(() => document.querySelector('#groupTabs').scrollLeft >= 200);
  const strip = await tabs.boundingBox();
  await page.mouse.move(strip.x + strip.width - 10, strip.y + 18);
  await page.mouse.down();
  await page.mouse.move(strip.x + strip.width - 230, strip.y + 18, { steps: 8 });
  await page.mouse.up();
  assert(await tabs.evaluate((el) => el.scrollLeft > 400));
  assert.equal(await page.locator('.url-tile').count(), 20);
  const startLeft = await tabs.evaluate(el => el.scrollLeft);
  const step = strip.width * .68;
  await page.click('#groupPrev');
  await page.waitForFunction(limit => document.querySelector('#groupTabs').scrollLeft <= limit,
    Math.max(0, startLeft - step) + 1);
  await page.click('#groupNext');
  await page.waitForFunction(limit => document.querySelector('#groupTabs').scrollLeft >= limit, startLeft - 1);
  for (const [width, columns] of [[1440, 5], [768, 4], [390, 4], [360, 4], [320, 3]]) {
    await page.setViewportSize({ width, height: 820 });
    await page.click('#groupMore');
    const menu = await page.locator('#groupPicker').boundingBox();
    assert(menu.x >= 0 && menu.x + menu.width <= width);
    assert.equal(await page.locator('#groupChoices button').count(), 20);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#urlGrid').evaluate(el =>
      getComputedStyle(el).gridTemplateColumns.split(' ').length), columns);
  }
  await page.click('#groupMore');
  await page.click('#groupChoices .desk-row:nth-child(13) button');
  assert.equal(await tabs.locator('.active').innerText(), '测试分组12');
  assert.equal(await page.locator('.url-tile').count(), 1);
  await page.waitForFunction(() => {
    const tab = document.querySelector('.group-tab.active').getBoundingClientRect();
    const box = document.querySelector('#groupTabs').getBoundingClientRect();
    return tab.left >= box.left && tab.right <= box.right;
  });
  await page.close();
  console.log('PASS: flat bookmarks, drag, quick menu, palette, workspace bridge mock, lightweight mode, mobile dialogs');
};
