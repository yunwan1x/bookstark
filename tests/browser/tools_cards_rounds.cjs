'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const root = require('./repo-root.cjs');

module.exports = async ({page, run, base, assert}) => {
  const click = selector => page.locator(selector).click();
  const focused = selector => page.locator(selector).evaluate(el => document.activeElement === el);
  const scenes = base + '/tools/psychology-cards/web/index.html';
  const savedKey = 'living-scenes:saved';
  const save = '[data-action=save]';
  const current = '#results [aria-current=true]';

  // The source HTML has a packager placeholder. Exercise two real catalogues
  // with pagination and book details, without generating an archive.
  const dir = path.join(process.env.BOOKSTARK_TOOLS_FIXTURES || root, 'tools/psychology-cards');
  const read = name => fs.readFile(path.join(dir, name), 'utf8');
  const catalog = JSON.parse(await read('content/work-family.json'));
  const expanded = JSON.parse(await read('content/work-family-expanded.json'));
  catalog.cards.push(...expanded.cards);
  Object.assign(catalog, {coverage: expanded.coverage, verification: [], records: [], scenes: []});
  const html = (await read('web/index.html')).replace('{"books":[],"cards":[]}', () => JSON.stringify(catalog));
  await page.context().route(scenes, route => route.fulfill({contentType: 'text/html', body: html}));
  const ids = catalog.cards.slice(0, 4).map(card => card.id);
  async function openScenes(favorites = []) {
    await page.goto(scenes);
    await page.evaluate(([key, items]) => {
      localStorage.clear();
      localStorage.setItem(key, JSON.stringify(items));
    }, [savedKey, favorites]);
    await page.reload();
  }

  await run(75, '心理学场景卡 · 失效或异常旧收藏不计入急救箱，保留有效收藏', async () => {
    const old = [ids[0], 'retired-card', null, ids[0], 7];
    await openScenes(old);
    await click('#kit');
    assert.equal(await page.textContent('#count'), '1 张');
    assert.equal(await page.textContent('#kit'), '我的急救箱 · 1');
    await click(save);
    assert.equal(await page.textContent('#kit'), '我的急救箱');
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), savedKey), old);
  });

  await run(76, '心理学场景卡 · 收藏筛选为空时可清除条件找回原收藏', async () => {
    await openScenes([ids[0]]);
    await click('#kit');
    await page.fill('#search', '查无此项XYZ');
    assert.equal(await page.textContent('#count'), '0 张');
    assert.match(await page.textContent('#detail'), /没有匹配/);
    await page.getByRole('button', {name: '清除筛选'}).click();
    assert.equal(await page.inputValue('#search'), '');
    assert.equal(await page.getAttribute(current, 'data-card'), ids[0]);
    assert.ok(await focused('#search'));
    await click(save);
    assert.match(await page.textContent('#detail'), /收藏一张/);
  });

  await run(77, '心理学场景卡 · 其他窗口收藏时保留当前书目展开区和焦点', async () => {
    await openScenes();
    await click('#books');
    await click('.coverage summary');
    const other = await page.context().newPage();
    try {
      await other.goto(scenes);
      await other.click(save);
      await page.waitForFunction(() => document.getElementById('kit').textContent.includes('· 1'));
      assert.ok(await page.isVisible('.coverage[open]'));
      assert.ok(await focused('.coverage summary'));
    } finally {
      await other.close();
    }
  });

  await run(78, '心理学场景卡 · 窄屏从书目返回时已选场景仍在列表可视区', async () => {
    await page.setViewportSize({width: 360, height: 740});
    await openScenes();
    await click('[data-page="1"]');
    const target = page.locator('#results .result').nth(17);
    const id = await target.getAttribute('data-card');
    await target.click();
    await click('#books');
    await click('#scenes');
    assert.equal(await page.getAttribute(current, 'data-card'), id);
    assert.ok(await page.locator(current).evaluate(el => {
      const row = el.getBoundingClientRect(), list = el.parentElement.getBoundingClientRect();
      return row.top >= list.top - 1 && row.bottom <= list.bottom + 1;
    }));
    assert.ok(await focused('#scenes'));
  });

  await run(79, '心理学场景卡 · 从急救箱移除中间项和末项时依次选择相邻项', async () => {
    await openScenes(ids);
    await click('#kit');
    await click('[data-card="' + ids[2] + '"]');
    await click(save);
    assert.equal(await page.getAttribute(current, 'data-card'), ids[3]);
    assert.ok(await focused(save));
    await click(save);
    assert.equal(await page.getAttribute(current, 'data-card'), ids[1]);
    assert.equal(await page.textContent('#count'), '2 张');
  });

  await run(80, '心理学场景卡 · 两种复制方式均失败时释放临时文本框并可重试', async () => {
    await openScenes();
    await page.evaluate(() => {
      navigator.clipboard.writeText = async () => { throw Error('permission denied'); };
      document.execCommand = () => { throw Error('copy unavailable'); };
    });
    const copy = '[data-action=copy]';
    await click(copy);
    assert.match(await page.textContent('#toast'), /手动/);
    assert.equal(await page.locator('textarea').count(), 0);
    assert.ok(await focused(copy));
    await page.evaluate(() => { navigator.clipboard.writeText = async text => { window.copied = text; }; });
    await click(copy);
    assert.equal(await page.evaluate(() => window.copied), await page.textContent('.script p'));
    assert.equal(await page.textContent('#toast'), '已复制');
  });

  const cards = base + '/tools/knowledge-cards/index.html';
  const draftKey = 'quote_method_card_studio_v1';
  const advanced = '#flowOpenAdvanced';
  const newCard = async () => {
    await page.goto(cards);
    await click('#flowUseTemplate');
  };
  await page.setViewportSize({width: 1280, height: 800});

  await run(81, '知识卡片 · 切入高级编辑时内容库和正文编辑器同步最近输入', async () => {
    await newCard();
    await page.fill('#flowTitle', '最新卡名');
    await page.fill('#flowBody', '简易编辑器中的正文');
    await click(advanced);
    assert.match(await page.textContent('.card-row.active'), /最新卡名/);
    assert.equal(await page.inputValue('#bodyEditorInput'), '简易编辑器中的正文');
  });

  await run(82, '知识卡片 · 离开高级编辑后按删除键不会误删隐藏画布文字', async () => {
    await newCard();
    await click(advanced);
    await click('#toggleFreeTextModeBtn');
    await click('#cardCanvas');
    await page.fill('#freeTextInput', '保留文字');
    await click('#freeTextDoneBtn');
    await click('[data-flow-step=export]');
    await page.keyboard.press('Delete');
    assert.deepEqual(await page.evaluate(() => state.freeTexts.map(t => t.text)), ['保留文字']);
    await click('#flowBackToEdit');
    await click(advanced);
    await page.keyboard.press('Delete');
    assert.equal(await page.evaluate(() => state.freeTexts.length), 0);
  });

  await run(83, '知识卡片 · 输入自定义倍率即时更新尺寸，清除上次导出提示', async () => {
    await newCard();
    await click('#flowEditRatios [data-ratio=wide]');
    await click('#flowContinue');
    await page.selectOption('#flowExportScale', '1');
    const [download] = await Promise.all([page.waitForEvent('download'), click('#flowExportPng')]);
    await download.delete();
    assert.match(await page.textContent('#flowExportStatus'), /已导出/);
    await page.selectOption('#flowExportScale', 'custom');
    await page.fill('#flowCustomScale', '1.5');
    assert.match(await page.textContent('#flowOutputSize'), /2400 × 1350/);
    assert.equal(await page.textContent('#flowExportStatus'), '');
    await page.fill('#flowCustomScale', '9');
    await page.press('#flowCustomScale', 'Enter');
    assert.equal(await page.inputValue('#flowCustomScale'), '6');
    assert.match(await page.textContent('#flowOutputSize'), /9600 × 5400/);
  });

  await run(84, '知识卡片 · 高级编辑修改后立即离开仍能恢复最新比例', async () => {
    await newCard();
    await click(advanced);
    const changed = await page.evaluate(key => {
      const select = document.getElementById('toolbarRatioSelect');
      select.value = select.value === 'story' ? 'square' : 'story';
      select.dispatchEvent(new Event('change', {bubbles:true}));
      window.dispatchEvent(new Event('pagehide'));
      const draft = JSON.parse(localStorage.getItem(key));
      return {id: draft.selectedId, saved: draft.ratio, selected: select.value};
    }, draftKey);
    assert.equal(changed.saved, changed.selected);
    await page.reload();
    await click('#flowLibrary');
    const index = await page.evaluate(id => state.cards.findIndex(card => card.id === id), changed.id);
    await page.locator('#flowCards button').nth(index).click();
    assert.equal(await page.getAttribute('#flowEditRatios [aria-pressed=true]', 'data-ratio'), changed.selected);
  });

  await run(85, '知识卡片 · 连续导入时慢文件不能覆盖后选内容，读失败可重选', async () => {
    await page.goto(cards);
    await click('#flowLibrary');
    const upload = name => page.setInputFiles('#jsonFileInput', {
      name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({cards:[{title:name}]}))
    });
    await page.evaluate(() => {
      const read = FileReader.prototype.readAsText;
      FileReader.prototype.readAsText = function(file) {
        if (file.name === 'slow.json') window.finishSlow = () => new Promise(resolve => {
          this.addEventListener('loadend', () => resolve(), {once:true});
          read.call(this, file);
        });
        else if (file.name === 'bad.json') this.dispatchEvent(new ProgressEvent('error'));
        else read.call(this, file);
      };
    });
    await upload('slow.json');
    await upload('new.json');
    await page.waitForFunction(() => document.getElementById('flowCards').textContent.includes('new.json'));
    await page.evaluate(() => window.finishSlow());
    assert.equal(await page.textContent('#flowCards strong'), 'new.json');
    await upload('bad.json');
    assert.match(await page.textContent('#flowImportStatus'), /读取失败/);
    assert.equal(await page.inputValue('#jsonFileInput'), '');
    assert.equal(await page.textContent('#flowCards strong'), 'new.json');
    await upload('retry.json');
    await page.waitForFunction(() => document.getElementById('flowCards').textContent.includes('retry.json'));
    // Hold the first decoded background until the next library has loaded.
    await page.evaluate(() => {
      const NativeImage = window.Image;
      window.Image = function() {
        const img = new NativeImage();
        img.addEventListener('load', event => {
          if (!img.src.startsWith('data:image/png')) return;
          event.stopImmediatePropagation();
          window.releaseBackground = () => img.onload();
        });
        return img;
      };
    });
    const withBackground = await page.evaluate(() => ({
      cards: [{title: 'with-image'}], bgImageSource: 'upload', bgImage: document.createElement('canvas').toDataURL()
    }));
    const importJSON = data => page.setInputFiles('#jsonFileInput', {
      name: 'library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
    });
    await importJSON(withBackground);
    await page.waitForFunction(() => window.releaseBackground);
    await importJSON({cards: [{title: 'without-image'}], bgImageSource: 'none', bgImage: null, bgImageUrl: ''});
    await page.waitForFunction(() => document.getElementById('flowCards').textContent.includes('without-image'));
    assert.ok(await page.evaluate(() => { releaseBackground(); return !state.bgImageElement; }));
  });

  await run(86, '知识卡片 · 高级内容库可用键盘选卡，更新后焦点留在所选行', async () => {
    await newCard();
    await click(advanced);
    const row = page.locator('#cardList .card-row').first();
    const selectionFocused = () => row.evaluate(el =>
      el.contains(document.activeElement) && !document.activeElement.hasAttribute('data-reset-card-id'));
    await page.focus('#deleteCardBtn');
    await page.keyboard.press('Tab');
    assert.ok(await selectionFocused());
    await page.keyboard.press('Enter');
    assert.ok(await row.evaluate(node => node.classList.contains('active')));
    assert.ok(await selectionFocused());
    await page.keyboard.press('Tab');
    assert.ok(await row.locator('[data-reset-card-id]').evaluate(el => el === document.activeElement));
  });
};
