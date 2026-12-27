// All channels are local fixtures. No stream or guide server is required.
module.exports = async ({run, page, base, assert}) => {
  const desktop = {width: 1366, height: 840};
  const phone = {width: 390, height: 844};
  await page.addInitScript(() => {
    if (location.search !== '?fresh') return;
    localStorage.clear();
    history.replaceState(null, '', location.pathname);
    if (location.pathname.includes('/live-tv/')) {
      localStorage.setItem('bs_live_tv_state_v1', JSON.stringify({worldConfig: {autoRefresh: false}}));
      const channels = ['FR', 'US'].map(country => ({
        id: country, name: country + ' News', country, url: 'https://example.invalid/' + country
      }));
      localStorage.setItem('bs_live_tv_world_cache_v1', JSON.stringify({channels}));
    }
  });
  await page.route('**/live-tv/web/lib/default-channels.json', route => route.fulfill({json: {
    defaultChannelId: '10001',
    channels: ['综合', '财经', '新闻'].map((name, i) => ({
      id: String(10001 + i), name, externalOnly: true, officialUrl: 'https://example.invalid/'
    }))
  }}));
  const open = async (tool, size = desktop) => {
    await page.setViewportSize(size);
    await page.goto(base + '/tools/' + tool + '/web/index.html?fresh');
    if (tool === 'radio') await page.waitForFunction(() => window.radioDesk?.getState().station);
    else await page.waitForFunction(() => window.LiveTVWall?.getState().slots[0]?.channelId === '10001');
  };
  const volume = async value => page.locator('#volume-slider').fill(String(value));

  await run(1, '收音机 · 音量拉到底后取消静音', async () => {
    await open('radio');
    await volume(0.38);
    await volume(0);
    assert.equal(await page.inputValue('#volume-slider'), '0');
    await page.click('#btn-mute');
    assert.equal(await page.inputValue('#volume-slider'), '0.38');
    assert.equal(await page.inputValue('#focus-volume-slider'), '0.38');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('audio')].every(a => !a.muted && a.volume === 0.38)));
  });

  await run(2, '收音机 · 手机收起搜索恢复电台列表', async () => {
    await open('radio', phone);
    await page.click('#btn-m-search');
    await page.fill('#m-search-input', 'not-a-station-xyz');
    assert.equal(await page.locator('.station-card').count(), 0);
    await page.click('#btn-m-search');
    assert.equal(await page.inputValue('#search-input'), '');
    assert.ok(await page.locator('.station-card').count());
    assert.equal(await page.getAttribute('#btn-m-search', 'aria-expanded'), 'false');
  });

  await run(3, '收音机 · 收藏列表区分搜索无结果与未收藏', async () => {
    await open('radio');
    await page.click('#btn-fav-main');
    await page.click('#rail-personal [data-view="favorites"]');
    assert.equal(await page.locator('.station-card').count(), 1);
    await page.fill('#search-input', 'not-a-station-xyz');
    assert.match(await page.textContent('#station-grid'), /匹配/);
    await page.fill('#search-input', '');
    assert.equal(await page.locator('.station-card').count(), 1);
    await page.click('#btn-fav-main');
    assert.match(await page.textContent('#station-grid'), /还没有收藏/);
  });

  await run(4, '收音机 · 关闭正在浏览的电台源后返回及重开', async () => {
    await open('radio');
    await page.click('#btn-open-manage');
    await page.locator('#src-toggle-chinese').evaluate(input => input.click());
    await page.click('#btn-manage-back');
    const selected = page.locator('#rail-sources .active:visible, #rail-personal .active:visible');
    assert.equal(await selected.count(), 1);
    const source = await selected.getAttribute('data-view');
    assert.notEqual(source, 'chinese');
    await page.reload();
    assert.equal(await selected.count(), 1);
    assert.equal(await selected.getAttribute('data-view'), source);
  });

  await run(5, '收音机 · 恢复播放时快速换台，忽略旧播放请求失败', async () => {
    await open('radio');
    const result = await page.evaluate(async () => {
      let rejectResume;
      const calls = [];
      const audio = document.querySelector('#audio-direct');
      // Mock src as well as play so the browser never tries to load these streams.
      Object.defineProperty(audio, 'src', {writable: true, value: ''});
      audio.play = () => {
        calls.push(audio.src);
        if (calls.length === 2) return new Promise((_, reject) => { rejectResume = reject; });
        audio.dispatchEvent(new Event('playing'));
        return Promise.resolve();
      };
      const station = id => ({id, name: id, streams: ['https://example.invalid/' + id]});
      await radioDesk.play(station('one'));
      radioDesk.toggle();
      radioDesk.toggle();
      await radioDesk.play(station('two'));
      rejectResume(new DOMException('interrupted', 'AbortError'));
      await new Promise(resolve => setTimeout(resolve));
      return [calls.length, radioDesk.getState().station.id, radioDesk.getState().playing];
    });
    assert.deepEqual(result, [3, 'two', true]);
  });

  await run(6, '直播电视 · 手机从节目单搜索频道后收起搜索', async () => {
    await open('live-tv', phone);
    await page.click('[data-mtab="epg"]');
    await page.click('#btn-mobile-search');
    await page.fill('#mobile-channel-search', '财经');
    assert.ok(await page.isVisible('#channel-list'));
    assert.equal(await page.getAttribute('[data-mtab="cctv"]', 'aria-selected'), 'true');
    assert.equal(await page.locator('.channel-row').count(), 1);
    await page.click('#btn-mobile-search');
    assert.equal(await page.inputValue('#channel-search'), '');
    assert.equal(await page.locator('.channel-row').count(), 3);
  });

  await run(7, '直播电视 · 双画面下音量归零再开启另一画面的声音', async () => {
    await open('live-tv');
    await page.click('.layout-btn[data-layout="2"]');
    await volume(0.46);
    await volume(0);
    await page.click('[data-slot="1"] .tile-audio-btn');
    const state = await page.evaluate(() => LiveTVWall.getState());
    assert.equal(state.activeSlot, 1);
    assert.deepEqual(state.slots.map(s => s.muted), [true, false]);
    assert.equal(await page.inputValue('#volume-slider'), '0.46');
    await page.click('#btn-multi-audio');
    await volume(0);
    await page.click('#btn-mute');
    const slots = await page.evaluate(() => LiveTVWall.getState().slots);
    assert.deepEqual(slots.map(s => s.muted), [true, false]);
    assert.equal(await page.getAttribute('#btn-mute', 'aria-pressed'), 'false');
  });

  await run(8, '直播电视 · 空格激活当前按钮，组合键不切换布局', async () => {
    await open('live-tv');
    await page.locator('#btn-fav').press('Space');
    assert.equal(await page.locator('.channel-row .star-mark').count(), 1);
    await page.keyboard.press('Control+2');
    assert.equal(await page.evaluate(() => LiveTVWall.getState().layout), 1);
    await page.keyboard.press('2');
    assert.equal(await page.evaluate(() => LiveTVWall.getState().layout), 2);
  });

  await run(9, '直播电视 · 手机控制栏隐去后打开线路菜单并用 Esc 返回', async () => {
    await open('live-tv', phone);
    await page.locator('#video-stage').evaluate(el => el.classList.add('hud-hidden'));
    await page.click('#btn-mobile-line');
    assert.ok(await page.isVisible('#line-menu'));
    assert.equal(await page.locator('#video-stage.hud-hidden').count(), 0);
    await page.locator('#line-menu button').first().focus();
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#line-menu'));
    assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-mobile-line');
    assert.equal(await page.getAttribute('#btn-mobile-line', 'aria-expanded'), 'false');
  });

  await run(10, '直播电视 · 从国家筛选切回全部频道，再返回全球', async () => {
    await open('live-tv');
    await page.click('[data-scope="world"]');
    await page.selectOption('#watch-country-filter', {index: 1});
    assert.equal(await page.locator('.channel-row').count(), 1);
    await page.click('[data-scope="all"]');
    assert.equal(await page.locator('.channel-row').count(), 5);
    await page.click('[data-scope="world"]');
    assert.equal(await page.locator('.channel-row').count(), 1);
  });
};
