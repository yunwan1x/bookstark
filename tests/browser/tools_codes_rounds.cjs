module.exports = async ({page, run, base, assert}) => {
  const open = () => page.goto(base + '/tools/qr-studio/web/index.html');
  const click = selector => page.click(selector);
  const fill = (selector, value) => page.fill(selector, value);
  const buttons = '#btnDownloadPng, #btnDownloadSvg, #btnCopyPng, #btnPrintCard';
  await run(94, '二维码 · 清空内容后不再下载示例数据，填回即可导出', async () => {
    await open();
    for (const [type, id, value] of [['wifi', '#inWifiSsid', 'guest'], ['url', '#inUrl', 'https://example.test'], ['text', '#inText', 'hi']]) {
      await click('[data-type=' + type + ']');
      await fill(id, '');
      assert.equal(await page.locator('#qrSvgHost svg').count(), 0);
      assert.equal(await page.locator(buttons).evaluateAll(list => list.filter(b => b.disabled).length), 4);
      assert.match(await page.textContent('#qrSvgHost'), /输入|填写/);
      await fill(id, value);
      assert.ok(await page.isEnabled('#btnDownloadPng'));
    }
  });
  await run(95, '二维码 · 特殊 Wi-Fi 名称生成再扫码，保留空格、冒号和真实密码', async () => {
    await open();
    const ssid = ' shop:West;蓝\\色 ';
    const password = 'S:Test;pa\\ss';
    await fill('#inWifiSsid', ssid);
    await fill('#inWifiPass', password);
    await click('[data-logo=none]');
    await page.uncheck('#inShowCard');
    await page.evaluate(async () => {
      const app = window.__qrStudioApp;
      await app.decodeImageFile(await app.renderPng(600));
    });
    assert.deepEqual(await page.locator('.dec-kv strong').allTextContents(), [ssid, 'WPA', password]);
    assert.equal(await page.locator('.hist-item').count(), 1);
    assert.ok(!(await page.textContent('.hist-item')).includes('pa'));
    await page.evaluate(() => window.__qrStudioApp.showDecodedResult('WIFI:S:shop:West;T:WPA;P:secret;;'));
    assert.deepEqual(await page.locator('.dec-kv strong').allTextContents(), ['shop:West', 'WPA', 'secret']);
  });
  await run(96, '二维码 · 取消迟到的自定义图标，损坏文件不覆盖当前图标', async () => {
    await open();
    await page.evaluate(() => {
      const original = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function(file) {
        if (file.name === 'slow.svg') window.finishLogo = () => original.call(this, file);
        else original.call(this, file);
      };
    });
    const valid = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><circle cx="5" cy="5" r="4"/></svg>');
    const upload = (name, buffer) => page.setInputFiles('#inLogoFile', {name, buffer, mimeType: 'image/svg+xml'});
    await upload('slow.svg', valid);
    await click('[data-logo=star]');
    await page.evaluate(() => finishLogo());
    await upload('bad.svg', Buffer.from('invalid'));
    await page.waitForSelector('#toastRoot .toast');
    assert.ok(await page.isVisible('[data-logo=star].active'));
    assert.equal(await page.locator('#qrSvgHost image').count(), 0);
    assert.ok(await page.isVisible('.toast.err'));
    await upload('good.svg', valid);
    await page.waitForSelector('#qrSvgHost image');
    assert.ok(await page.isVisible('#btnUploadLogo.active'));
  });
  await run(97, '二维码 · 大批量打包防重复提交，失败后恢复按钮', async () => {
    await open();
    await click('[data-mode=batch]');
    await fill('#batchInput', 'test,one');
    const result = await page.evaluate(async () => {
      const encode = HTMLCanvasElement.prototype.toBlob;
      const callbacks = [];
      HTMLCanvasElement.prototype.toBlob = f => callbacks.push(f);
      const btn = document.querySelector('#btnBatchZip');
      btn.click();
      btn.click();
      const busy = btn.disabled;
      const deadline = performance.now() + 3000;
      while (!callbacks.length && performance.now() < deadline) await new Promise(resolve => requestAnimationFrame(resolve));
      const count = callbacks.length;
      HTMLCanvasElement.prototype.toBlob = encode;
      callbacks.forEach(cb => cb(null));
      return {busy, count};
    });
    assert.deepEqual(result, {busy: true, count: 1});
    await page.waitForSelector('.toast.err');
    assert.ok(await page.isEnabled('#btnBatchZip'));
    const [download] = await Promise.all([page.waitForEvent('download'), click('#btnBatchZip')]);
    assert.equal(download.suggestedFilename(), 'qrcodes-batch-1.zip');
    await download.delete();
  });
  await run(98, '二维码 · 复制等待授权时修改内容，回退下载仍对应原请求', async () => {
    await open();
    await click('[data-type=text]');
    await fill('#inText', 'original');
    await page.uncheck('#inShowCard');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {value: {
        write: () => new Promise((_, reject) => { window.deny = () => reject(new DOMException('', 'NotAllowedError')); })
      }});
      HTMLAnchorElement.prototype.click = function() {
        window.downloadName = this.download;
        window.decodedDownload = fetch(this.href).then(res => res.blob()).then(createImageBitmap).then(img => {
          const c = document.createElement('canvas');
          c.width = c.height = 600;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 600, 600);
          return QREngine.decodeRGBA(ctx.getImageData(0, 0, 600, 600).data, 600, 600)?.data;
        });
      };
    });
    await click('#btnCopyPng');
    await fill('#inText', 'replacement');
    await page.evaluate(() => deny());
    await page.waitForFunction(() => !!window.downloadName);
    assert.equal(await page.evaluate(() => window.decodedDownload), 'original');
    assert.equal(await page.evaluate(() => window.downloadName), 'qr-original.png');
  });
  await run(99, '二维码 · 识别结果已切换，旧复制失败时不得改抄新结果', async () => {
    await open();
    await click('[data-mode=decode]');
    const copied = await page.evaluate(async () => {
      Object.defineProperty(navigator, 'clipboard', {value: {
        writeText: async () => { throw new Error('拒绝'); }
      }});
      const copies = [];
      document.execCommand = () => { copies.push(getSelection().toString()); return true; };
      const app = window.__qrStudioApp;
      app.showDecodedResult('first');
      const firstCopy = document.querySelector('.js-copy-dec').onclick();
      app.showDecodedResult('second');
      await firstCopy;
      await document.querySelector('.js-copy-dec').onclick();
      return copies;
    });
    assert.deepEqual(copied, ['second']);
  });
  await run(100, '二维码 · 键盘选图、查看历史及清空本次识别内容', async () => {
    await open();
    await page.evaluate(() => {
      window.opened = [];
      HTMLInputElement.prototype.click = function() { window.opened.push(this.id); };
    });
    await page.focus('#quickDropZone');
    await page.keyboard.press('Enter');
    await click('[data-mode=decode]');
    await page.focus('#decodeDropArea');
    await page.keyboard.press('Space');
    assert.deepEqual(await page.evaluate(() => window.opened), ['quickDecodeFile', 'decodeFileInput']);
    await page.evaluate(() => ['one', 'two'].forEach(x => window.__qrStudioApp.showDecodedResult(x)));
    await page.locator('.hist-item').last().press('Enter');
    assert.equal(await page.textContent('.dec-raw'), 'one');
    await click('#btnClearHistory');
    assert.equal(await page.locator('.hist-item, .dec-raw').count(), 0);
    assert.ok(await page.isHidden('#btnClearHistory'));
    assert.ok(await page.locator('#decodeDropArea').evaluate(el => el === document.activeElement));
  });
};
