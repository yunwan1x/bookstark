'use strict';

module.exports = async ({run, page, base, assert}) => {
  const openQR = () => page.goto(base + '/tools/qr-studio/web/index.html');
  const click = selector => page.locator(selector).click();
  const text = selector => page.locator(selector).textContent();

  await run(21, '二维码 · 开放 Wi-Fi 不再显示或写入已保存的密码', async () => {
    await openQR();
    await page.fill('#inWifiPass', 'demo-only');
    await click('#btnToggleWifiPw');
    await page.selectOption('#inWifiAuth', 'nopass');
    assert.ok(await page.isHidden('#inWifiPass'));
    assert.ok(await page.isHidden('#btnToggleWifiPw'));
    assert.doesNotMatch(await page.evaluate(() => window.__qrStudioApp.currentPayload.text), /demo-only|;P:/);
    await page.selectOption('#inWifiAuth', 'WPA');
    assert.equal(await page.inputValue('#inWifiPass'), 'demo-only');
    assert.equal(await page.getAttribute('#inWifiPass', 'type'), 'password');
  });

  await run(22, '二维码 · 窄屏下密码输入框和长桌牌标题完整可见', async () => {
    await page.setViewportSize({width: 320, height: 740});
    await openQR();
    await page.fill('#inWifiTitle', 'BOOKSTARK'.repeat(6));
    for (const selector of ['.config-panel', '#cardHeader', '.qr-card-frame', '.preview-stage']) {
      const overflow = await page.locator(selector).evaluate(el => el.scrollWidth - el.clientWidth);
      assert.ok(overflow <= 1, selector + ' overflow: ' + overflow);
    }
    await page.setViewportSize({width: 1280, height: 800});
  });

  await run(23, '二维码 · 批量预览标记超长行和缺失内容，修改后可重新打包', async () => {
    await page.setViewportSize({width: 1280, height: 800});
    await openQR();
    await click('[data-mode=batch]');
    await page.fill('#batchInput', 'A,one\n\nB,' + 'B'.repeat(5000) + '\nC,three');
    await click('#btnBatchRender');
    assert.equal(await page.locator('.batch-card svg').count(), 2);
    assert.match(await text('#batchGrid'), /第 3 行/);
    await click('#btnBatchZip');
    await page.locator('.toast.err').filter({hasText: '第 3 行'}).waitFor();
    await page.fill('#batchInput', 'A,one\nB,\nC,three');
    await click('#btnBatchRender');
    assert.equal(await page.locator('.batch-card svg').count(), 2);
    assert.match(await text('.batch-card:nth-child(2)'), /第 2 行内容为空/);
    await click('#btnBatchZip');
    await page.locator('.toast.err').filter({hasText: '第 2 行内容为空'}).waitFor();
    await page.fill('#batchInput', 'A,one\nB,two\nC,three');
    await click('#btnBatchRender');
    assert.equal(await page.locator('.batch-card svg').count(), 3);
    const [download] = await Promise.all([page.waitForEvent('download'), click('#btnBatchZip')]);
    assert.equal(download.suggestedFilename(), 'qrcodes-batch-3.zip');
    await download.delete();
  });

  await run(24, '二维码 · 相机授权未完成时切走，迟到的视频流立即释放', async () => {
    await openQR();
    await click('[data-mode=decode]');
    const info = await page.evaluate(async () => {
      const video = document.createElement('canvas').captureStream();
      const track = video.getVideoTracks()[0];
      let allow, requests = 0;
      const pending = new Promise(resolve => { allow = resolve; });
      navigator.mediaDevices.getUserMedia = () => { requests++; return pending; };
      const start = document.getElementById('btnStartCam');
      start.click();
      start.click();
      document.querySelector('[data-mode=single]').click();
      allow(video);
      await pending;
      const result = [requests, track.readyState, document.getElementById('camVideo').srcObject === null];
      track.stop();
      return result;
    });
    assert.deepEqual(info, [1, 'ended', true]);
    await click('[data-mode=decode]');
    assert.ok(await page.isEnabled('#btnStartCam'));
    assert.ok(await page.isVisible('#btnStartCam'));
    // Installed copies use the host's still-photo bridge. Decode a real QR PNG.
    await click('[data-mode=single]');
    await click('[data-type=text]');
    await page.fill('#inText', 'bridge-check');
    await page.uncheck('#inShowCard');
    await page.evaluate(() => {
      window.BookStarkTakePhoto = () => window.__qrStudioApp.renderPng(512);
    });
    await click('[data-mode=decode]');
    await click('#btnStartCam');
    assert.equal(await text('.dec-raw'), 'bridge-check');
  });

  await run(25, '二维码 · 上传损坏图片后清空旧结果，可从记录重新查看', async () => {
    await openQR();
    await click('[data-mode=decode]');
    await page.evaluate(() => window.__qrStudioApp.showDecodedResult('sample'));
    await page.setInputFiles('#decodeFileInput', {name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('bad')});
    await page.locator('.toast.err').waitFor();
    assert.equal(await page.locator('.js-copy-dec').count(), 0);
    assert.match(await text('#decodeResultBox'), /无法读取/);
    await click('.hist-item');
    assert.equal(await text('.dec-raw'), 'sample');
  });

  // Use the demo portrait, without initializing an inference engine.
  await page.route('**/mediapipe/vision_bundle.mjs', route => route.fulfill({
    contentType: 'text/javascript',
    body: 'export const ImageSegmenter = {createFromOptions: async () => {throw Error("test fallback")}}, FaceDetector = {};'
  }));
  const openPhoto = () => page.goto(base + '/tools/id-photo-studio/web/index.html');
  const openCompressor = async () => {
    await openPhoto();
    await click('[data-mode=compress]');
    await page.locator('#btnDownloadCompressed:enabled').waitFor();
  };

  await run(26, '证件照 · 自定义毫米上下限在应用和重选规格后一致', async () => {
    await openPhoto();
    await click('[data-spec-id=custom]');
    await page.fill('#customW', '3');
    await page.fill('#customH', '210');
    await click('#btnApplyCustomSpec');
    assert.deepEqual(await page.locator('#customSpecBox input').evaluateAll(xs => xs.map(x => x.value)), ['10', '200']);
    assert.match(await text('#specMetaLabel'), /118×2362px/);
    await page.fill('#customW', '3');
    await page.fill('#customH', '210');
    await click('[data-spec-id="1inch"]');
    await click('[data-spec-id=custom]');
    assert.match(await text('#specMetaLabel'), /118×2362px/);
  });

  await run(27, '证件照 · 快速切纸和混排后工作台高亮匹配当前冲印方案', async () => {
    await openPhoto();
    await click('[data-paper=a4]');
    await click('#miniSheetCard');
    assert.equal(await page.getAttribute('.plan-card.is-active', 'data-plan'), 'a4-full');
    for (const paper of ['6inch', '5inch', 'a4']) {
      await click('[data-plan="6inch-standard"]');
      await click('[data-mode=edit]');
      await click(`[data-paper="${paper}"]`);
      await click('#chkMixColor + .switch');
      await click('#miniSheetCard');
      assert.equal(await page.getAttribute('.plan-card.is-active', 'data-plan'), paper + '-mix');
      assert.match(await text('#fullPrintCaption'), /双底色/);
      await click('[data-plan="6inch-standard"]');
      await click(`[data-plan="${paper}-mix"]`);
      assert.ok(await page.isChecked('#chkMixColor'));
      assert.equal(await page.getAttribute('.chip-btn.is-active[data-paper]', 'data-paper'), paper);
    }
  });

  await run(28, '证件照 · 修改压缩上限立即停用两个旧文件下载入口', async () => {
    await openCompressor();
    await page.fill('#customKbInput', '8');
    assert.ok(await page.isDisabled('#btnDownloadCompressed'));
    assert.ok(await page.isDisabled('#btnQuickExport'));
    await click('#btnRunCompress');
    await page.locator('#btnDownloadCompressed:enabled').waitFor();
    assert.ok(await page.isEnabled('#btnQuickExport'));
    assert.equal(await page.locator('.kb-chip.is-active').count(), 0);
    assert.match(await text('#compressStatus'), /8 KB|最低画质/);
  });

  await run(29, '证件照 · 回车应用自定义 KB，规范上限并同步对应预设', async () => {
    await openCompressor();
    await page.fill('#customKbInput', '2050');
    await page.press('#customKbInput', 'Enter');
    assert.equal(await page.inputValue('#customKbInput'), '2000');
    await page.fill('#customKbInput', '30');
    await page.press('#customKbInput', 'Enter');
    await page.locator('#btnDownloadCompressed:enabled').waitFor();
    assert.equal(await page.getAttribute('.kb-chip.is-active', 'data-kb'), '30');
    assert.match(await text('#compressStatus'), /30 KB/);
  });

  await run(30, '证件照 · 手机拖动人像不被第二根手指抢走或中断', async () => {
    await page.setViewportSize({width: 390, height: 844});
    await openPhoto();
    const result = await page.locator('#portraitFrame').evaluate(el => {
      const image = () => document.getElementById('previewCanvas').toDataURL();
      const send = (type, pointerId, clientX) => el.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerType: 'touch', pointerId, isPrimary: pointerId === 1, clientX, clientY: 60
      }));
      const first = image();
      send('pointerdown', 1, 20);
      send('pointerdown', 2, 100);
      send('pointermove', 2, 150);
      const second = image();
      send('pointerup', 2, 150);
      send('pointermove', 1, 50);
      send('pointerup', 1, 50);
      return [first === second, second !== image(), getComputedStyle(el).touchAction];
    });
    assert.deepEqual(result, [true, true, 'none']);
  });
};
