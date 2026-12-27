// Build the same self-contained HTML as the whiteboard packager.
const fs = require('node:fs/promises');
const path = require('node:path');

module.exports = async ({page, run, base, assert}) => {
  const dir = path.join(process.env.BOOKSTARK_TOOLS_FIXTURES || require('./repo-root.cjs'), 'tools/whiteboard');
  const template = await fs.readFile(path.join(dir, 'web/index.template.html'), 'utf8');
  const vendor = await fs.readFile(path.join(dir, 'vendor/polygon-clipping.umd.min.js'), 'utf8');
  const board = base + '/tools/whiteboard/web/index.html';
  await page.route(board, route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: template.replace('<!-- BOOKSTARK_INLINE_POLYGON_CLIPPING -->', () => vendor)
  }));
  await page.addInitScript(() => {
    localStorage.setItem('flowcanvas-lan-settings-v1', JSON.stringify({onboardedV2: true, chatPanelOpen: true}));
    const track = new EventTarget();
    track.kind = 'audio';
    track.stop = () => { track.stopped = true; };
    window.audioTest = {track, calls: 0};
    Object.defineProperty(navigator, 'mediaDevices', {value: {
      getUserMedia: () => new Promise(resolve => {
        audioTest.calls++;
        audioTest.accept = () => resolve({getAudioTracks: () => [track], getTracks: () => [track]});
      })
    }});
  });
  async function open() {
    await page.goto(board);
    await page.waitForFunction(() => typeof document.querySelector('#micBtn')?.onclick === 'function');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.focus('#commentsBtn');
  }
  const tool = () => page.getAttribute('#boardCanvas', 'data-tool');
  const project = async () => {
    await page.click('#headerMoreBtn');
    await page.click('[data-header-action=project]');
    await page.focus('#projectClose');
  };

  await run(87, '画板 · 系统组合键不误切绘图工具', async () => {
    await open();
    await page.keyboard.press('v');
    assert.equal(await tool(), 'select');
    await page.keyboard.press('Control+p');
    await page.keyboard.press('Alt+r');
    assert.equal(await tool(), 'select');
    await page.keyboard.press('r');
    assert.equal(await tool(), 'rect');
  });
  await run(88, '画板 · 项目弹窗拦住背景快捷键和粘贴，关闭后恢复', async () => {
    await open();
    await page.keyboard.press('v');
    await project();
    await page.keyboard.press('r');
    await page.keyboard.press('i');
    const handled = await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', '不应粘贴到画布');
      return !document.activeElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true}));
    });
    assert.equal(handled, false);
    assert.equal(await tool(), 'select');
    await page.keyboard.press('Control+k');
    assert.ok(await page.isHidden('#commandPalette'));
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#projectModal'));
    await page.keyboard.press('r');
    assert.equal(await tool(), 'rect');
  });
  await run(89, '画板 · 文字输入法选词时回车不结束编辑', async () => {
    await open();
    await page.keyboard.press('t');
    await page.click('#boardCanvas', {position: {x: 510, y: 310}});
    const editor = page.locator('.canvas-text-editor');
    await editor.fill('合');
    await editor.dispatchEvent('keydown', {key: 'Enter', isComposing: true, bubbles: true, cancelable: true});
    assert.ok(await editor.isVisible());
    await editor.fill('合肥');
    await editor.press('Enter');
    assert.equal(await editor.count(), 0);
  });
  await run(90, '画板 · 从聊天进入快速操作后取消，保留面板与输入位置', async () => {
    await open();
    await page.fill('#commentInput', '想法还没写完');
    await page.locator('#commentInput').evaluate(el => el.setSelectionRange(2, 2));
    await page.keyboard.press('Control+k');
    await page.waitForSelector('#commandSearch:focus');
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#commandPalette'));
    assert.ok(await page.locator('#commentInput').evaluate(el => !el.closest('[inert]') && el === document.activeElement && el.selectionStart === 2));
    assert.equal(await page.inputValue('#commentInput'), '想法还没写完');
  });
  await run(91, '画板 · 损坏或重复编号的项目禁止替换，合法项目仍可导入', async () => {
    await open();
    const title = await page.inputValue('#docTitle');
    await project();
    const load = async pages => {
      await page.setInputFiles('#projectInput', {
        name: 'test.flowcanvas.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({format: 'flowcanvas-project', version: 2, state: {title: '导入画板', pages}}))
      });
      await page.waitForSelector('#infoModal:not([hidden]), #confirmModal:not([hidden])');
    };
    const first = {id: 'p', name: '第一页', objects: []};
    for (const bad of [[first, first], [{...first, objects: [null]}]]) {
      await load(bad);
      assert.ok(await page.isVisible('#infoModal'));
      assert.equal(await page.inputValue('#docTitle'), title);
      await page.click('#infoConfirm');
    }
    await load([first]);
    await page.click('#confirmAccept');
    await page.waitForSelector('#projectModal', {state: 'hidden'});
    assert.equal(await page.inputValue('#docTitle'), '导入画板');
  });
  await run(92, '画板 · 麦克风请求期间可取消，迟到的授权立即释放', async () => {
    await open();
    await page.click('#micBtn');
    await page.click('#micBtn');
    const result = await page.evaluate(async () => {
      audioTest.accept();
      await Promise.resolve();
      return [audioTest.calls, !!audioTest.track.stopped, document.querySelector('#micBtn').getAttribute('aria-pressed')];
    });
    assert.deepEqual(result, [1, true, 'false']);
  });
  await run(93, '画板 · 音频设备断开后状态复位，页面退出时也释放采集', async () => {
    await open();
    const live = async () => {
      await page.click('#micBtn');
      await page.evaluate(() => audioTest.accept());
      await page.waitForSelector('#micBtn[aria-pressed="true"]');
    };
    await live();
    await page.evaluate(() => audioTest.track.dispatchEvent(new Event('ended')));
    assert.equal(await page.getAttribute('#micBtn', 'aria-pressed'), 'false');
    assert.ok((await page.textContent('#voiceText')).includes('关闭'));
    await page.evaluate(() => { audioTest.track.stopped = false; });
    await live();
    await page.evaluate(() => dispatchEvent(new Event('pagehide')));
    assert.ok(await page.evaluate(() => audioTest.track.stopped));
    assert.equal(await page.getAttribute('#micBtn', 'aria-pressed'), 'false');
  });
};
