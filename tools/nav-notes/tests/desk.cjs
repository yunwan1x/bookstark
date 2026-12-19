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
    window.BookStark = {
      files: {
        write: async (file, data) => storage.set(file, data),
        read: async (file) => storage.get(file),
      },
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (t) => (window.lastCopy = t) },
    });
  });
  await page.goto(url);
  await page.waitForSelector('[data-gl=ready]');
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
    const scroll = page.locator('.env-scroll');
    assert.equal(await scroll.evaluate((el) => getComputedStyle(el).overflowY), 'hidden');
    assert(await scroll.evaluate((el) =>
      el.querySelector('.thumb').getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom,
    ));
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
  assert.equal(await page.locator('.url-tile').count(), 9);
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
  const bar = await page.locator('.track').boundingBox();
  await page.mouse.move(bar.x + 4, bar.y + 6);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2, bar.y + 6, { steps: 5 });
  await page.mouse.up();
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
  await page.fill('#noteInput', '临时草稿');
  await page.click('[data-view-tab=nav]');
  await page.click('[data-view-tab=notes]');
  await page.click('#write');
  assert.equal(await page.inputValue('#noteInput'), '临时草稿');
  await page.fill('#noteInput', '#运维 检查镜像\ndocker images');
  await page.keyboard.press('Control+Enter');
  await page.keyboard.press('Control+k');
  await page.fill('.palette input', 'docker');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.lastCopy === 'docker images');
  assert.equal(await page.locator('.palette .copied').count(), 1);
  await shot('search');
  await page.keyboard.press('Escape');
  await page.click('[data-view-tab=nav]');
  await page.click('#openEnvManageBtn');
  await page.click('[data-rename="2"]');
  await page.fill('#newEnvNameInput', '预发布');
  await page.click('#addEnvForm button');
  const source = await page.locator('[data-up="2"]').boundingBox();
  const target = await page.locator('[data-up="1"]').boundingBox();
  await page.mouse.move(source.x + 5, source.y + 5);
  await page.mouse.down();
  await page.mouse.move(target.x + 5, target.y + 5, { steps: 5 });
  await page.mouse.up();
  assert.match(await page.locator('.env-manage-item').nth(1).innerText(), /预发布/);
  await page.locator('[data-up="1"]').press('ArrowDown');
  await page.click('[data-up="2"]');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.env-pill').nth(1).innerText(), '预发布');
  const backup = async (id) => {
    await page.click('#settingsMenuBtn');
    await page.click('#settingsTabs button:last-child');
    await page.click('#' + id);
  };
  await backup('saveSnapshotBtn');
  await backup('clearSamplesBtn');
  assert.equal(await page.locator('.url-tile').count(), 0);
  await backup('saveSnapshotBtn');
  await backup('loadSnapshotBtn');
  await page.click('#replaceData');
  assert.equal(await page.locator('.url-tile').count(), 0);
  await backup('loadPreviousBtn');
  await page.click('#replaceData');
  await page.waitForSelector('.url-tile');
  assert.equal(await page.locator('.url-tile').count(), 9);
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
  await page.fill('#noteInput', '草稿');
  await page.evaluate(() =>
    document
      .querySelector('canvas')
      .getContext('webgl2')
      .getExtension('WEBGL_lose_context')
      .loseContext(),
  );
  await page.waitForSelector('canvas', { state: 'detached' });
  assert.equal(await page.inputValue('#noteInput'), '草稿');
  await page.click('[data-view-tab=nav]');
  await page.click('.env-pill[data-env-id=public]');
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args);
    };
  });
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('canvas').count(), 0);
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
    assert(menu.x >= 0 && menu.x + menu.width <= width + 1);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    await page.fill('.palette input', 'docker');
    assert(
      await page.locator('.palette .modal-box').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.keyboard.press('Escape');
    for (const button of ['addLinkBtn', 'openEnvManageBtn']) {
      await page.click('#' + button);
      assert(
        await page
          .locator('dialog[open] .modal-body')
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        button + ' overflow at ' + width,
      );
      await page.keyboard.press('Escape');
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'desk-mobile.png'), fullPage: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 600 });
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
      parseFloat(getComputedStyle(el, '::after').top),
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
  await page.fill('#linkDefaultUrlInput', 'https://example.org');
  await page.click('#linkForm [type=submit]');
  assert(await page.locator('#groupTabs').isVisible());
  assert(await page.locator('#urlGrid .add-key').isVisible());
  assert.equal(await page.locator('[data-group=ALL]').textContent(), '全部 (1)');
  await page.click('.url-tile', { button: 'right' });
  await page.click('#quickLinkEdit');
  await checkFrame();
  await page.click('#deleteLinkBtn');
  await page.click('#deleteDialog [value=cancel]');
  assert(await page.isVisible('#linkDialog'));
  await page.click('#deleteLinkBtn');
  await page.click('#deleteDialog [value=delete]');
  await page.locator('#urlGrid .empty-state').waitFor();
  assert.equal(await page.locator('#urlGrid .add-key').count(), 0);
  assert(await page.locator('.board-left').isHidden());
  await page.evaluate(async () => {
    const { data } = await import('./app/store.js');
    data.links = Array.from({ length: 20 }, (_, i) => ({
      id: 'demo' + i, title: '网址' + i, group: '测试分组' + i,
      defaultUrl: 'https://github.com', envUrls: {},
    }));
    (await import('./app/layout.js')).renderAll();
  });
  const tabs = page.locator('#groupTabs');
  await tabs.hover();
  await page.mouse.wheel(0, 240);
  await page.waitForFunction(() => document.querySelector('#groupTabs').scrollLeft >= 200);
  const strip = await tabs.boundingBox();
  await page.mouse.move(strip.x + 400, strip.y + 18);
  await page.mouse.down();
  await page.mouse.move(strip.x + 180, strip.y + 18, { steps: 8 });
  await page.mouse.up();
  assert(await tabs.evaluate((el) => el.scrollLeft > 400));
  assert.equal(await page.locator('.url-tile').count(), 20);
  await page.click('#groupPrev');
  await page.waitForFunction(() => document.querySelector('#groupTabs').scrollLeft < 20);
  await page.click('#groupNext');
  await page.waitForFunction(() => document.querySelector('#groupTabs').scrollLeft > 40);
  for (const [width, columns] of [[390, 3], [360, 3], [320, 2]]) {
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
  console.log('PASS: 3D, drag, quick menu, palette, workspace bridge mock, fallback, mobile dialogs');
};
