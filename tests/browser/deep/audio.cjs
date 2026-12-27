'use strict';
const fs = require('node:fs/promises');

const radio = (name, check) => ({tool: 'radio', name, check});
const setup = '#btn-m-manage:visible, #btn-open-manage:visible';
const eq = '#btn-eq-mobile:visible, #btn-eq-pill:visible';
const radioState = page => page.evaluate(() => JSON.parse(localStorage.getItem('bs_radio_state_v1')));
const management = async (page, tab) => {
  if (await page.isHidden('#view-manage')) await page.locator(setup).first().click();
  if (tab) await page.click('[data-tab="' + tab + '"]');
};
const ready = page => page.waitForFunction(() => !!window.radioDesk?.getState().station);
const inView = locator => locator.evaluate(el => {
  const b = el.getBoundingClientRect();
  const header = document.querySelector('.manage-header').getBoundingClientRect();
  return b.top >= header.bottom - 1 && b.bottom <= innerHeight + 1;
});

exports[41] = radio('从均衡器入口调音、切到订阅、返回并重开', async ({page, open, step, assert, offline, online, review}) => {
  const bands = page.locator('#eq-sliders input');
  await open();
  await ready(page);
  await step('从收听页直达调音台，在三种布局找到频段', async () => {
    await page.locator(eq).first().click();
    assert.equal(await bands.count(), 5);
    assert.ok(await inView(bands.first()), '均衡器入口应直接定位到滑杆');
    assert.equal(await page.getAttribute('#view-main', 'inert'), '');
  });
  await offline();
  await step('断网改预设和低音，切换管理页签后读回', async () => {
    await page.locator('#eq-presets button').nth(1).click();
    await bands.first().fill('6');
    assert.equal((await radioState(page)).eq.gains[0], 6);
    await management(page,'custom');
    await page.fill('#manual-name','Studio');
    await page.press('#manual-name','s');
    assert.equal(await page.inputValue('#manual-name'),'Studios');
    await management(page,'sources');
    assert.equal(await bands.first().inputValue(), '6');
    await bands.first().scrollIntoViewIfNeeded();
    await review();
  });
  await online();
  await step('关闭管理回到原入口，重开核对试听参数和快捷键', async () => {
    await page.click('#btn-manage-back');
    assert.ok(await page.locator(eq).first().evaluate(el => el === document.activeElement));
    await page.reload();
    await ready(page);
    await page.keyboard.press('s');
    assert.equal(await bands.first().inputValue(), '6');
    await page.keyboard.press('s');
    assert.ok(await page.isHidden('#view-manage'));
  });
});

const file = (name, data) => ({name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))});
const importRadio = (page, data, name = 'settings.json') => page.setInputFiles('#input-import-json', file(name, data));
const feedback = (page, text) => page.locator('#toast-root').getByText(text).last().waitFor();

exports[42] = radio('导出完整配置、错选文件、离线恢复与重启核对', async ({page, open, step, assert, offline, online, review}) => {
  await open();
  await ready(page);
  let backup;
  await step('收藏当前台后读取真正下载的备份', async () => {
    await page.locator('#btn-fav-mobile:visible, #btn-fav-main:visible').first().click();
    await management(page);
    const [download] = await Promise.all([page.waitForEvent('download'),page.click('#btn-export-json')]);
    backup = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
    assert.equal(backup.favorites.length, 1);
    assert.equal(backup.schema, 1);
    await download.delete();
  });
  await offline();
  await step('断网错选其他应用 JSON、损坏的电台、异常增益，旧数据均可恢复', async () => {
    const original = await radioState(page);
    for (const bad of [
      {cards:[]}, {...backup, favorites:[], manualStations:[null]},
      {...backup, eq: {...backup.eq,gains:[90]}},
      {...backup, prefs:{...backup.prefs, lastStation:{...backup.favorites[0],badge:123}}}
    ]) {
      await page.evaluate(() => document.querySelector('#toast-root').replaceChildren());
      await importRadio(page, bad);
      await page.waitForSelector('#toast-root > *');
      assert.match(await page.textContent('#toast-root'), /无效|格式|内容有误/);
      assert.deepEqual(await radioState(page),original);
      assert.equal(await page.evaluate(() => radioDesk.getState().favorites.length),1);
    }
  });
  await step('存储写满时不覆盖当前配置，恢复空间后再次导入', async () => {
    const updated = {...backup, favorites:[], prefs:{...backup.prefs, volume:0.44}};
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('full','QuotaExceededError'); };
      window.allowStorage = () => { Storage.prototype.setItem = set; };
    });
    await importRadio(page, updated);
    await feedback(page, /保存失败|存储空间/);
    assert.equal(await page.evaluate(() => radioDesk.getState().favorites.length),1);
    await page.evaluate(() => allowStorage());
    await importRadio(page, updated);
    await feedback(page, /配置已导入/);
    assert.equal((await radioState(page)).favorites.length,0);
    await page.click('#btn-manage-back');
    assert.equal(await page.evaluate(() => radioDesk.getState().favorite),false);
    assert.ok(!await page.locator('#btn-fav-main').evaluate(el => el.classList.contains('fav-on')));
  });
  await online();
  await step('重新联网，重开音量一致，慢文件不能覆盖后来导入的设置', async () => {
    await page.reload();
    await ready(page);
    assert.equal(await page.evaluate(() => radioDesk.getState().volume),0.44);
    await management(page);
    await page.evaluate(() => {
      const text = File.prototype.text;
      File.prototype.text = function() {
        if (this.name === 'slow.json') return new Promise(resolve => { window.complete = () => resolve(text.call(this)); });
        return text.call(this);
      };
    });
    await importRadio(page,{...backup, favorites:[]},'slow.json');
    await page.waitForFunction(() => !!window.complete);
    await importRadio(page,backup);
    await feedback(page,/配置已导入/);
    await page.evaluate(async () => { complete(); await new Promise(resolve => setTimeout(resolve, 50)); });
    assert.equal((await radioState(page)).favorites.length,1);
    await review();
  });
});

exports[43] = radio('远程订阅、断线读本地歌单、并发刷新与移除', async ({page, open, step, assert, offline, online, review}) => {
  const url = 'https://radio.example.org/list.m3u';
  const refresh = page.locator('#sub-list .ghost-btn').first();
  await open();
  await ready(page);
  await page.evaluate(url => {
    const fetch = window.fetch;
    window.calls = 0;
    window.fetch = async (input, init) => {
      if (input !== url) return fetch(input, init);
      if (!navigator.onLine) throw Error('offline');
      calls++;
      if (window.slow) await new Promise(resolve => { window.finish = resolve; });
      return new Response('#EXTM3U\n#EXTINF:-1,雨声' + calls + '\nhttps://radio.example.org/rain.mp3');
    };
  }, url);
  const add = async () => {
    await page.fill('#sub-name-input','旅行');
    await page.fill('#sub-url-input',url);
    await page.click('#btn-add-sub');
  };
  await step('添加远程播放列表，重复提交同一地址不复制频道', async () => {
    await management(page,'custom');
    await add();
    await feedback(page, /订阅.*已添加/);
    await add();
    await page.waitForSelector('#btn-add-sub:enabled');
    assert.equal(await page.locator('#sub-list .saved-item').count(),1);
    assert.equal(await page.evaluate(() => calls),1);
    assert.equal((await radioState(page)).subscriptions[0].stations[0].name,'雨声1');
  });
  await offline();
  await step('网络中断仍保留远程目录，错误歌单后重选本地 PLS', async () => {
    await refresh.click();
    await feedback(page, /离线|刷新失败/);
    const select = data => page.setInputFiles('#input-import-playlist', {name:'车载.pls',mimeType:'text/plain', buffer:Buffer.from(data)});
    await select('[playlist]\nFile1=bad');
    await feedback(page,/导入失败/);
    await select('[playlist]\nTitle1=沿海\nFile1=https://radio.example.org/live\nFile2=https://radio.example.org/live');
    await feedback(page,/导入 1 个电台/);
    assert.equal(await page.textContent('#badge-custom'),'2');
    assert.equal((await radioState(page)).subscriptions.length,2);
    await refresh.scrollIntoViewIfNeeded();
    await review();
  });
  await online();
  await step('恢复后防止重复刷新，删除后忽略在途的拉取结果', async () => {
    await page.evaluate(() => { window.slow = true; document.querySelector('#toast-root').replaceChildren(); });
    await refresh.click();
    await page.waitForFunction(() => !!window.finish);
    assert.ok(await refresh.isDisabled());
    await page.locator('#sub-list .saved-item').filter({hasText:'旅行'}).locator('.danger-btn').click();
    await page.evaluate(async () => { finish(); await new Promise(resolve => setTimeout(resolve,30)); });
    assert.doesNotMatch(await page.textContent('#toast-root'), /已刷新/);
    assert.equal(await page.textContent('#badge-custom'),'1');
    await page.reload();
    await ready(page);
    await page.locator('[data-view="custom"]:visible').first().click();
    assert.match(await page.textContent('#station-grid'), /沿海/);
    assert.doesNotMatch(await page.textContent('#station-grid'), /雨声/);
  });
});

exports[44] = radio('离线启动读缓存、失败不丢目录、重连刷新与再次打开', async ({page, open, step, assert, offline, online, review}) => {
  await page.addInitScript(() => {
    if (!localStorage.bs_radio_cache_v1) {
      const station = {id:'test:cached', source:'chinese', name:'保留下来的本地频道',streams:['https://test.example.org/old']};
      localStorage.bs_radio_cache_v1=JSON.stringify({chinese:[station],somafm:[{...station, id:'s:cache',source:'somafm',name:'独立音乐缓存'}]});
    }
    window.sourceReads = 0;
    window.fetch = async url => {
      sourceReads++;
      if (!navigator.onLine || !window.respond) throw new TypeError('Failed to fetch');
      if (String(url).includes('somafm.com')) return Response.json({channels:[{id:'new',title:'最新音乐'}]});
      if (String(url).includes('nts.live')) return Response.json({results:[]});
      return Response.json([{name:'更新的电台', countrycode:'CN',url:'https://test.example.org/new'}]);
    };
  });
  const cache = () => page.evaluate(() => JSON.parse(localStorage.bs_radio_cache_v1));
  const refresh = () => page.click('#btn-refresh-all-sources');
  await open();
  await ready(page);
  await step('启动时上游故障，检查旧缓存、失败颜色与提示', async () => {
    await management(page);
    await page.waitForFunction(() => !document.getElementById('st-pill-somafm').textContent.includes('刷新中'));
    assert.equal((await cache()).chinese[0].name,'保留下来的本地频道');
    assert.equal(await page.locator('#st-pill-somafm.ok').count(),0);
    assert.match(await page.textContent('#st-pill-somafm'),/缓存|本地|上次/);
    await refresh();
    await feedback(page, /未更新|刷新失败|未能刷新/);
    assert.doesNotMatch(await page.textContent('#toast-root'),/全部在线源刷新完成/);
  });
  await offline();
  await step('断网打开已安装页面，浏览目录、刷新且不发外部请求', async () => {
    await page.reload();
    await ready(page);
    assert.match(await page.textContent('#station-grid'),/保留下来的本地频道/);
    await page.locator('[data-view="curated"]:visible').first().click();
    assert.match(await page.textContent('#station-grid'),/NTS Radio 1/);
    assert.match(await page.textContent('#station-grid'),/FIP/);
    await page.locator('[data-view="global"]:visible').first().click();
    assert.match(await page.textContent('#station-grid'),/离线/);
    await page.evaluate(() => Promise.all([radioDesk.countries(),radioDesk.global('CN')]));
    assert.equal(await page.evaluate(() => sourceReads),0);
    await page.locator('[data-view="chinese"]:visible').first().click();
    await management(page);
    await refresh();
    await feedback(page,/离线/);
    assert.equal(await page.evaluate(() => sourceReads),0);
    await review();
  });
  await online();
  await step('联网刷新，检查新缓存和列表；再次失败仍可浏览', async () => {
    await page.evaluate(() => { window.respond = true; });
    await refresh();
    await page.waitForFunction(() => JSON.parse(localStorage.bs_radio_cache_v1).somafm[0].name.includes('最新音乐'));
    await page.waitForSelector('#st-pill-somafm.ok');
    await page.click('#btn-manage-back');
    await page.locator('[data-view="somafm"]:visible').first().click();
    assert.match(await page.textContent('#station-grid'),/最新音乐/);
    await page.reload();
    await ready(page);
    await page.locator('[data-view="somafm"]:visible').first().click();
    assert.match(await page.textContent('#station-grid'),/最新音乐/);
  });
});

exports[45] = radio('窄屏手动电台校验、拒绝写入、离线查找与删除', async ({page, open, step, assert, offline, online, review}) => {
  const name = '深夜广播室-' + 'AM'.repeat(20);
  const endpoint = 'https://radio.example.org/stream/' + 'a'.repeat(100);
  const submit = () => page.click('#manual-form [type=submit]');
  const remove = page.locator('#manual-list .danger-btn');
  const bounds = async () => {
    const panel = page.locator('#mpanel-custom');
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), '订阅表单超出面板，操作按钮被裁切');
    assert.ok(await page.locator('#toast-root > *').count() <= 1, '提示不应累积遮挡表单');
  };
  await open();
  await ready(page);
  await step('手动电台页检查布局和输入校验，保留输入', async () => {
    await management(page,'custom');
    await page.fill('#manual-name',name);
    await page.fill('#manual-url','ftp://radio.example.org/file');
    await submit();
    await feedback(page,/有效的 HTTP/);
    assert.equal(await page.inputValue('#manual-name'),name);
    await bounds();
  });
  await offline();
  await step('离线保存长地址，再次添加提示重复，错误反馈不堆叠', async () => {
    for (let i=0; i<2; i++) {
      await page.fill('#manual-name',name);
      await page.fill('#manual-url',endpoint);
      await submit();
      await feedback(page,i?/地址已存在/:/已添加电台/);
    }
    assert.equal((await radioState(page)).manualStations.length,1);
    await remove.scrollIntoViewIfNeeded();
    await bounds();
    assert.ok(await remove.evaluate(el => el.getBoundingClientRect().right <= innerWidth));
    await review();
    await page.click('#btn-manage-back');
    await page.locator('[data-view="custom"]:visible').first().click();
    assert.equal(await page.textContent('#station-grid .st-name'),name);
  });
  await step('拒绝写入时不误删电台，恢复后可再移除', async () => {
    await management(page,'custom');
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw Error('不可写'); };
      window.restore = () => { Storage.prototype.setItem = set; };
    });
    await remove.click();
    await feedback(page,/保存失败/);
    assert.ok(await remove.isVisible());
    await page.evaluate(() => restore());
    await remove.click();
    assert.equal(await remove.count(),0);
  });
  await online();
  await step('重启检查自定义频道列表同步清空', async () => {
    await page.reload();
    await ready(page);
    await page.locator('[data-view="custom"]:visible').first().click();
    assert.match(await page.textContent('#station-grid'),/还没有自定义电台/);
    assert.equal((await radioState(page)).manualStations.length,0);
  });
});

const sleep = (name, check) => ({tool:'sleep-music', name, check});
const pasted = '晚间小雨｜雨声 65% + 棕噪声 15%（静音）｜15 分钟｜淡出 5 分钟｜总音量 23%';
const pressSaved = page => page.click('#show-recipes');
const paste = async (page, value) => {
  await pressSaved(page);
  await page.click('#paste-recipe');
  await page.fill('#recipe-text', value);
};

exports[46] = sleep('剪贴板授权延迟时保护粘贴草稿，拒绝后仍能手动复制', async ({page, open, step, assert, offline, online, review}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {value:{
      writeText: () => new Promise((_, reject) => { window.deny = () => reject(Error('denied')); })
    }});
  });
  await open();
  await step('复制尚未返回时打开粘贴，输入完整配方', async () => {
    await page.click('#copy-recipe');
    await paste(page, pasted);
    assert.equal(await page.inputValue('#recipe-text'),pasted);
  });
  await offline();
  await step('迟到的权限拒绝不能覆盖输入，校验错误后可以修改并载入', async () => {
    await page.evaluate(() => deny());
    assert.equal(await page.inputValue('#recipe-text'), pasted);
    assert.ok(await page.isEditable('#recipe-text'));
    await page.fill('#recipe-text',pasted.replace('65%','105%'));
    await page.click('#apply-text');
    assert.match(await page.textContent('#recipe-error'),/100%/);
    await page.fill('#recipe-text',pasted);
    await page.click('#apply-text');
    assert.equal(await page.inputValue('#master'),'23');
    assert.equal(await page.inputValue('#fade'),'5');
  });
  await step('离线主动复制被拒时，正确展示可全选的只读内容', async () => {
    await page.click('#copy-recipe');
    await page.evaluate(() => deny());
    await page.waitForSelector('#text-dialog[open]');
    assert.equal(await page.inputValue('#recipe-text'), pasted);
    assert.ok(await page.locator('#recipe-text').evaluate(t => t.readOnly && !t.selectionStart && t.selectionEnd===t.value.length));
    await review();
    await page.keyboard.press('Escape');
  });
  await online();
  await step('重开检查静音、定时和音量持久化', async () => {
    await page.reload();
    assert.equal(await page.textContent('#remaining'),'15 分钟');
    assert.equal(await page.inputValue('#master'),'23');
    assert.equal(await page.locator('.mute[aria-pressed=true]').count(),1);
  });
});

exports[47] = sleep('空间不足时保留配方名称与备注，可复制、修改和重试', async ({page, open, step, assert, offline, online, review}) => {
  const note = '窗台旁\n入睡前使用，保留这一行。';
  const save = () => page.click('#save-form [type=submit]');
  await open();
  await step('编辑两行备注，暂时拒绝收藏写入', async () => {
    await page.click('#favorite');
    await page.fill('#recipe-name','午休');
    await page.fill('#recipe-note',note);
    await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('miansheng-v2.favorite.')) throw new DOMException('full','QuotaExceededError');
        write.call(this,key,value);
      };
      window.restore = () => { Storage.prototype.setItem = write; };
    });
  });
  await offline();
  await step('离线写入失败仍在表单内，可读取配方文字并继续改名', async () => {
    await save();
    assert.ok(await page.isVisible('#save-dialog'), '写入失败后应能直接重试');
    assert.equal(await page.inputValue('#recipe-note'),note);
    assert.match(await page.textContent('#save-error'),/未收藏/);
    assert.match(await page.inputValue('#save-fallback'),/^午休｜雨声/);
    await page.fill('#recipe-name','窗边午休');
    assert.match(await page.inputValue('#save-fallback'),/^窗边午休｜/);
    await review();
  });
  await step('存储恢复后原地重试，无副本', async () => {
    await page.evaluate(() => restore());
    await save();
    assert.ok(await page.isHidden('#save-dialog'));
    await pressSaved(page);
    assert.equal(await page.locator('.saved-item').count(),1);
    assert.equal(await page.textContent('.saved-item .muted'),note);
  });
  await online();
  await step('重启检查名称与备注，再收藏时清空失败提示', async () => {
    await page.reload();
    await pressSaved(page);
    assert.equal(await page.textContent('.saved-item h2'),'窗边午休');
    assert.equal(await page.textContent('.saved-item .muted'),note);
    await page.click('#show-player');
    await page.click('#favorite');
    assert.ok(await page.isHidden('#save-fallback'));
    assert.equal(await page.inputValue('#recipe-note'),'');
  });
});

exports[48] = sleep('长名称的收藏列表、取消删除和键盘接续操作', async ({page, open, step, assert, offline, online, review}) => {
  const rows = page.locator('.saved-item');
  const drop = rows.first().locator('button').last();
  await open();
  await step('连续收藏，60 字符名称不能挤出操作区', async () => {
    for (const name of ['短名称','M'.repeat(60)]) {
      await page.click('#favorite');
      await page.fill('#recipe-name',name);
      await page.click('#save-form [type=submit]');
    }
    await pressSaved(page);
    assert.equal(await rows.count(),2);
    assert.ok(await rows.first().evaluate(row => row.scrollWidth<=row.clientWidth + 1),'长名称导致横向溢出');
  });
  await offline();
  await step('键盘开始移除，移开焦点后再次进入需重新确认', async () => {
    await drop.press('Enter');
    assert.equal(await drop.innerText(),'确认移除');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await drop.innerText(),'移除收藏');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.equal(await rows.count(),2);
    await review();
  });
  await step('确认移除，焦点移到相邻条目，按一下不能误删下一项', async () => {
    await page.keyboard.press('Enter');
    assert.equal(await rows.count(),1);
    assert.equal(await rows.locator('h2').innerText(),'短名称');
    assert.ok(await drop.evaluate(el => el===document.activeElement));
    await page.keyboard.press('Enter');
    assert.equal(await rows.count(),1);
    await page.keyboard.press('Escape');
    assert.equal(await drop.innerText(),'移除收藏');
  });
  await online();
  await step('刷新后删除最后一条，焦点落在可继续操作的粘贴入口', async () => {
    await page.reload();
    await pressSaved(page);
    assert.equal(await rows.count(),1);
    await drop.press('Enter');
    await drop.press('Enter');
    assert.equal(await rows.count(),0);
    assert.equal(await page.evaluate(() => document.activeElement.id),'paste-recipe');
  });
});

// A short mono PCM file of silence. Chromium does the decoding and scheduling.
function silentWav(name) {
  const buffer = Buffer.alloc(16044);
  buffer.write('RIFF'); buffer.writeUInt32LE(buffer.length - 8,4);
  buffer.write('WAVEfmt ',8); buffer.writeUInt32LE(16,16);
  buffer.writeUInt16LE(1,20); buffer.writeUInt16LE(1,22);
  buffer.writeUInt32LE(8000,24); buffer.writeUInt32LE(16000,28);
  buffer.writeUInt16LE(2,32); buffer.writeUInt16LE(16,34);
  buffer.write('data',36); buffer.writeUInt32LE(buffer.length - 44,40);
  return {name,mimeType:'audio/wav',buffer};
}

exports[49] = sleep('导入音频尚未完成就切换配方，离线找回并重播本地文件', async ({page, open, step, assert, offline, online, review}) => {
  await open();
  await step('拒绝损坏文件，重选可解码的 WAV，模拟慢读取', async () => {
    await page.click('#add-sound');
    await page.setInputFiles('#local-file',{name:'损坏.wav',mimeType:'audio/wav',buffer:Buffer.from('bad')});
    await page.waitForFunction(() => !document.querySelector('#local-file').disabled);
    assert.match(await page.textContent('#import-status'),/无法解码/);
    await page.evaluate(() => {
      const read = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = function () {
        return new Promise(resolve => { window.finishFile = () => resolve(read.call(this)); });
      };
    });
    await page.setInputFiles('#local-file',silentWav('工作室 01.wav'));
    assert.ok(await page.isDisabled('#local-file'));
    await page.click('#library [data-close]');
  });
  await offline();
  await step('导入过程中离线切到新配方，旧文件只能入库', async () => {
    await paste(page, '午后｜白噪声 5%｜持续播放');
    await page.click('#apply-text');
    await page.evaluate(() => finishFile());
    await page.waitForFunction(() => !document.querySelector('#local-file').disabled);
    assert.equal(await page.textContent('#recipe-summary'),'白噪声 5%');
    assert.match(await page.textContent('#status'),/我的音频/);
    await page.click('#add-sound');
    const entry = page.getByRole('button',{name:'添加：工作室 01',exact:true});
    assert.ok(await entry.isVisible());
    await review();
    await entry.click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.track').count(),2);
  });
  await step('断网重开页面，独立解码保存到设备的声音', async () => {
    await page.reload();
    await page.click('[data-track=white] .remove');
    assert.match(await page.textContent('#recipe-summary'),/工作室 01/);
    await page.click('#play');
    await page.waitForFunction(() => document.querySelector('#play').textContent.includes('暂停'));
    assert.ok(await page.evaluate(() => audio.layers.size===1 && audio.isPlaying));
    await page.click('#stop');
  });
  await online();
  await step('仅删除混音声轨，重开后库内文件仍可重新添加', async () => {
    await page.click('.track .remove');
    await page.reload();
    assert.ok(await page.isDisabled('#play'));
    await page.click('#add-sound');
    await page.getByRole('button',{name:'我的音频',exact:true}).click();
    await page.getByRole('button',{name:'添加：工作室 01',exact:true}).click();
    assert.equal(await page.locator('.track').count(),1);
  });
});

exports[50] = sleep('慢速工作区读取时切到离线配方，暂停、改定时与停止', async ({page, open, step, assert, offline, online, review}) => {
  await page.addInitScript(() => {
    localStorage.setItem('miansheng-v2.audio.local-slow',JSON.stringify({name:'等待下载',persisted:true}));
    window.BookStark = {files:{read: () => new Promise((_, reject) => {
      window.rejectRead = () => reject(Error('上一个配方已超时'));
    })}};
  });
  await open();
  await step('启动仅含工作区音频的配方，模拟文件读取长时间无响应', async () => {
    await paste(page, '工作区｜等待下载 30%｜30 分钟');
    await page.click('#apply-text');
    await page.click('#play');
    await page.waitForFunction(() => !!window.rejectRead);
    assert.ok(await page.isDisabled('#play'));
    assert.ok(await page.isVisible('#stop'));
  });
  await offline();
  await step('离线换成本地噪声，新的音轨开始后必须立即能够暂停', async () => {
    await paste(page, '小憩｜白噪声 1%｜15 分钟｜淡出 1 分钟');
    await page.click('#apply-text');
    await page.waitForFunction(() => audio.isPlaying && audio.layers.has('white'));
    assert.ok(await page.isEnabled('#play'), '已经开始播放的配方仍被上次加载锁定');
    assert.match(await page.textContent('#play'),/暂停/);
    await page.click('#play');
    await page.waitForFunction(() => audio.context.state==='suspended');
    assert.match(await page.textContent('#play'),/继续/);
    await review();
  });
  await step('旧请求失败不能影响暂停状态，改淡出不能重置剩余时间', async () => {
    const remaining = await page.evaluate(() => audio.remaining);
    await page.evaluate(() => rejectRead());
    await page.selectOption('#fade','5');
    assert.doesNotMatch(await page.textContent('#status'),/上一个配方/);
    assert.ok(await page.evaluate(t => Math.abs(audio.remaining - t)<0.03,remaining));
    assert.match(await page.textContent('#play'),/继续/);
    await page.click('#play');
    await page.waitForFunction(() => audio.isPlaying);
  });
  await online();
  await step('恢复联网，取消定时，停止并重开核对设置和释放', async () => {
    await page.click('[data-minutes="0"]');
    assert.equal(await page.textContent('#remaining'),'持续播放');
    assert.ok(await page.isDisabled('#fade'));
    await page.click('#stop');
    await page.waitForFunction(() => !audio.layers.size && !audio.alarm && audio.context.state==='suspended');
    await page.reload();
    assert.equal(await page.textContent('#recipe-summary'),'白噪声 1%');
    assert.ok(await page.isHidden('#stop'));
    assert.equal(await page.textContent('#remaining'),'持续播放');
  });
});
