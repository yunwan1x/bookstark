module.exports = async ({run, page, base, assert}) => {
  const sleepURL = base + '/tools/sleep-music/web/index.html';
  const navURL = base + '/tools/nav-notes/web/index.html';
  const loadMix = async () => {
    await page.goto(sleepURL);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  };
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.setViewportSize({width: 375, height: 750});

  await run(31, '眠声 · 中文键盘粘贴全角混音配方，保留静音和音量', async () => {
    await loadMix();
    await page.click('#show-recipes');
    await page.click('#paste-recipe');
    await page.fill('#recipe-text', '午休｜雨声 ６０％ ＋ 夜风 ０％（静音）｜１５ 分钟｜总音量 ３０％');
    await page.click('#apply-text');
    assert.equal(await page.locator('#text-dialog').isVisible(), false);
    assert.equal(await page.inputValue('#master'), '30');
    assert.equal(await page.inputValue('#level-wind'), '0');
    assert.equal(await page.getAttribute('[data-track="wind"] .mute', 'aria-pressed'), 'true');
    assert.equal(await page.textContent('#remaining'), '15 分钟');
    // Older imported sound names could themselves include a full-width plus.
    await page.evaluate(() => localStorage.setItem('miansheng-v2.audio.local-1',
      JSON.stringify({name: '雨＋风', persisted: true})));
    await page.reload();
    await page.click('#show-recipes');
    await page.click('#paste-recipe');
    await page.fill('#recipe-text', '旧收藏｜雨＋风 60%｜30 分钟');
    await page.click('#apply-text');
    assert.equal(await page.inputValue('#level-local-1'), '60');
  });
  await run(32, '眠声 · 在另一窗口移除的收藏从当前列表消失，保留当前混音', async () => {
    await loadMix();
    await page.click('#favorite');
    await page.fill('#recipe-name', '跨窗口收藏');
    await page.click('#save-form [type=submit]');
    await page.click('#show-recipes');
    const list = page.locator('#saved-list');
    assert.match(await list.innerText(), /跨窗口收藏/);
    const original = await page.textContent('#recipe-summary');
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find(k => k.startsWith('miansheng-v2.favorite.'));
      const oldValue = localStorage.getItem(key);
      localStorage.removeItem(key);
      window.dispatchEvent(new StorageEvent('storage', {key, oldValue, storageArea: localStorage}));
    });
    assert.doesNotMatch(await list.innerText(), /跨窗口收藏/);
    assert.equal(await page.textContent('#recipe-summary'), original);
    await page.evaluate(() => {
      const write = (key, value) => {
        localStorage.setItem(key, JSON.stringify(value));
        window.dispatchEvent(new StorageEvent('storage', {key, storageArea: localStorage}));
      };
      write('miansheng-v2.audio.local-2', {name: '另一窗口的录音', persisted: true});
      write('miansheng-v2.favorite.new', {mix: {name: '新收藏', tracks: [{id: 'local-2', volume: 25}]}});
    });
    assert.match(await list.innerText(), /另一窗口的录音/);
    assert.ok(await list.getByRole('button', {name: '载入'}).isEnabled());
  });
  await run(33, '眠声 · 键盘移除声轨后接续操作，清空后可直接添加', async () => {
    await loadMix();
    const remove = page.locator('.track .remove');
    assert.ok(await remove.count() > 1);
    await remove.first().press('Enter');
    assert.ok(await page.locator('.track :focus').count());
    while (await remove.count()) await remove.last().press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'add-sound');
    assert.ok(await page.isDisabled('#play') && await page.isDisabled('#favorite'));
  });
  await run(34, '眠声 · 八轨已满时导入音频，区分入库成功与没有加入混音', async () => {
    await loadMix();
    await page.click('#add-sound');
    const button = page.locator('#library-list [aria-disabled="false"]');
    for (let i = await page.locator('.track').count(); i < 8; i++) await button.first().click();
    await page.evaluate(() => {
      window.OfflineAudioContext = class { async decodeAudioData() { return {duration: 1}; } };
    });
    await page.locator('#local-file').setInputFiles({name: '录音.wav', mimeType: 'audio/wav', buffer: Buffer.from([0])});
    await page.waitForFunction(() => !document.querySelector('#local-file').disabled);
    assert.match(await page.innerText('#import-status'), /已导入.*8.*(未|移除)/);
    assert.equal(await page.locator('.track').count(), 8);
    assert.equal(await page.locator('#library-list button').first().getAttribute('aria-disabled'), 'false');
  });
  await run(35, '眠声 · 加载期间停止，迟到的启动结果不得重启播放或定时器', async () => {
    await loadMix();
    await page.evaluate(() => {
      const t = window.playTest = {starts: 0};
      SleepAudio.prototype.resume = function () {
        return new Promise(resolve => {
          t.resolve = () => { this.context = {state: 'running', suspend() { this.state = 'suspended'; }}; resolve(); };
        });
      };
      SleepAudio.prototype.level = () => {};
      SleepAudio.prototype.time = () => { t.starts++; };
      SleepAudio.prototype.sync = async () => [];
    });
    await page.click('#play');
    const canStop = await page.isVisible('#stop');
    if (canStop) await page.click('#stop');
    await page.evaluate(() => window.playTest.resolve());
    assert.equal(await page.evaluate(() => window.playTest.starts), 0);
    assert.ok(canStop && await page.isEnabled('#play') && await page.isHidden('#stop'));
  });

  await page.setViewportSize({width: 1120, height: 780});
  const open = async () => {
    await page.goto(navURL);
    await page.locator('#globalSearch').waitFor({state: 'attached'});
    await page.keyboard.press('Control+k');
    await page.locator('.palette[open]').waitFor();
  };
  const query = page.locator('.palette input');
  const focused = () => query.evaluate(el => el === document.activeElement);
  await run(36, '导航随记 · 切换速记搜索范围后可以直接输入筛选词', async () => {
    await open();
    await page.click('#scopes [data-scope="notes"]');
    await page.keyboard.type('docker');
    assert.equal(await query.inputValue(), 'docker');
    assert.equal(await page.locator('#matches .note-result').count(), 1);
  });
  await run(37, '导航随记 · 方向键能越过首批八条并选中第九个网址', async () => {
    await open();
    await page.click('#scopes [data-scope="links"]');
    await query.focus();
    for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
    const active = page.locator('#matches .highlight a.primary');
    assert.match(await active.getAttribute('href'), /cloudflare/);
    await page.keyboard.press('ArrowUp');
    assert.match(await active.getAttribute('href'), /slack/);
  });
  await run(38, '导航随记 · 剪贴板被拒绝时备用复制不丢光标，继续编辑原查询', async () => {
    await open();
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async () => { throw Error('denied'); }}});
      document.execCommand = name => {
        if (name !== 'copy') return false;
        window.copied = document.activeElement.value;
        return true;
      };
    });
    await query.fill('githu');
    await query.evaluate(el => el.setSelectionRange(2, 2));
    await page.keyboard.press('Control+c');
    await page.waitForFunction(() => window.copied);
    assert.equal(await page.evaluate(() => window.copied), 'https://github.com/');
    await page.keyboard.type('X');
    assert.equal(await query.inputValue(), 'giXthu');
  });
  await run(39, '导航随记 · 旧搜索历史格式异常不阻塞结果列表', async () => {
    await page.goto(navURL);
    await page.evaluate(() => sessionStorage.setItem('nav-notes-searches', JSON.stringify('legacy')));
    await page.keyboard.press('Control+k');
    const displayed = await page.locator('#matches .result').count();
    await page.evaluate(() => sessionStorage.removeItem('nav-notes-searches'));
    assert.ok(displayed);
  });
  await run(40, '导航随记 · 点击查看更多后方向键从新一批结果继续', async () => {
    await open();
    await page.click('#matches [data-more="links"]');
    assert.ok(await focused());
    assert.match(await page.getAttribute('#matches .highlight a.primary', 'href'), /cloudflare/);
    await page.keyboard.press('ArrowDown');
    assert.match(await page.getAttribute('#matches .highlight a.primary', 'href'), /codepen/);
  });
};
