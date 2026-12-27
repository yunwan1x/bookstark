'use strict';

module.exports = async ({run, page, base, assert}) => {
  const click = selector => page.locator(selector).click();
  const text = selector => page.locator(selector).textContent();
  const handwrite = base + '/tools/handwrite/web/index.html';
  const rendered = async () => {
    await page.locator('#btnExportMain:enabled').waitFor();
    await page.locator('#pageImg').evaluate(img => img.decode());
  };
  // Seed a short document. In one test hold real Worker messages until the editor has cleared it.
  await page.addInitScript(() => {
    if (!location.pathname.includes('/handwrite/')) return;
    if (location.search) {
      localStorage.setItem('bookstark.handwrite.state.v1', JSON.stringify({text: '原文 A', fileName: '旧文稿'}));
    }
    if (location.search !== '?hold') return;
    window.held = [];
    window.Worker = class extends Worker {
      addEventListener(type, listener, ...args) {
        if (type !== 'message') return super.addEventListener(type, listener, ...args);
        super.addEventListener(type, event => {
          if (['page', 'done'].includes(event.data.type)) {
            held.push({type: event.data.type, deliver: () => listener(event)});
          } else listener(event);
        }, ...args);
      }
    };
  });

  await run(51, '手写工坊 · 编辑正文和插入公式后从页签返回预览，重新生成可导出的内容', async () => {
    await page.goto(handwrite + '?edit');
    await rendered();
    const oldPage = await page.getAttribute('#pageImg', 'src');
    await click('#tabEditor');
    await page.fill('#textInput', '改稿 B');
    assert.ok(await page.isDisabled('#btnExportMain'));
    await click('#tabPreview');
    await rendered();
    const revised = await page.getAttribute('#pageImg', 'src');
    assert.notEqual(revised, oldPage);
    await click('#tabEditor');
    await click('#btnFormulaMenu');
    await click('[data-ins=sup]');
    assert.ok(await page.isDisabled('#btnExportMenu'));
    await click('#tabStudio');
    await click('#tabPreview');
    await rendered();
    assert.notEqual(await page.getAttribute('#pageImg', 'src'), revised);
  });

  await run(52, '手写工坊 · 清空文稿后重开仍为空白，可按需载入示例', async () => {
    await page.goto(handwrite + '?blank');
    await click('#tabEditor');
    await click('#btnClearEditor');
    await page.goto(handwrite);
    assert.equal(await page.inputValue('#textInput'), '');
    assert.ok(await page.isVisible('#emptyState'));
    assert.ok(await page.isDisabled('#btnExportMain'));
    await click('#btnEmptySample');
    assert.ok((await page.inputValue('#textInput')).length > 0);
  });

  await run(53, '手写工坊 · 清空后迟到的渲染页不能恢复旧预览和导出', async () => {
    await page.goto(handwrite + '?hold');
    await page.waitForFunction(() => held.some(msg => msg.type === 'done'));
    await click('#tabEditor');
    await click('#btnClearEditor');
    await page.evaluate(() => held.forEach(msg => msg.deliver()));
    await click('#tabPreview');
    assert.ok(await page.isVisible('#emptyState'));
    assert.ok(await page.isDisabled('#btnExportMain'));
    assert.ok(await page.isDisabled('#btnExportMenu'));
    assert.equal(await page.getAttribute('#pageImg', 'src'), null);
  });

  await run(54, '手写工坊 · 慢文档导入结束时保留后来选择的文件或手动输入', async () => {
    await page.goto(handwrite + '?files');
    await page.evaluate(() => {
      const read = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = async function () {
        const bytes = await read.call(this);
        if (this.name === 'slow.txt') await new Promise(resolve => { window.resumeRead = resolve; });
        return bytes;
      };
    });
    const upload = name => page.setInputFiles('#fileInput', {name: name + '.txt', mimeType: 'text/plain', buffer: Buffer.from(name)});
    for (const action of ['new', 'edit']) {
      await upload('slow');
      await page.waitForFunction(() => !!window.resumeRead);
      if (action === 'new') {
        await upload(action);
        await page.waitForFunction(() => document.querySelector('#textInput').value === 'new');
      } else {
        await click('#tabEditor');
        await page.fill('#textInput', action);
      }
      await page.evaluate(() => { resumeRead(); delete window.resumeRead; });
      assert.equal(await page.inputValue('#textInput'), action);
      assert.equal(await text('#docNameLabel'), 'new');
    }
  });

  await run(55, '手写工坊 · 造字区回车操作焦点按钮，输入法选词时不提交预览', async () => {
    await page.goto(handwrite + '?keyboard');
    await click('#tabStudio');
    const wasHidden = await page.isHidden('#padGhostChar');
    await page.press('#btnPadGhost', 'Enter');
    assert.notEqual(await page.isHidden('#padGhostChar'), wasHidden);
    await click('#tabEditor');
    await page.dispatchEvent('#textInput', 'keydown', {key: 'Enter', ctrlKey: true, isComposing: true});
    assert.ok(await page.isVisible('#viewEditor'));
    await page.press('#textInput', 'Control+Enter');
    assert.ok(await page.isVisible('#viewPreview'));
  });

  await run(56, '手写工坊 · 打开另一个菜单自动收起旧菜单，Esc 恢复焦点和展开状态', async () => {
    await page.goto(handwrite + '?menu');
    await rendered();
    for (const [tab, button, item] of [
      ['#tabEditor', '#btnFormulaMenu', '[data-ins=frac]'],
      ['#tabStudio', '#btnStudioMoreMenu', '#btnStudioImportTtf']
    ]) {
      await click(tab);
      await click(button);
      await click('#btnExportMenu');
      assert.ok(await page.isHidden(item));
      assert.equal(await page.getAttribute(button, 'aria-expanded'), 'false');
      await page.press(button, 'Enter');
      assert.ok(await page.isHidden('#exportMenu'));
      await page.focus(item);
      await page.keyboard.press('Escape');
      assert.ok(await page.isHidden(item));
      assert.equal(await page.getAttribute(button, 'aria-expanded'), 'false');
      assert.equal(await page.evaluate(() => document.activeElement.id), button.slice(1));
    }
  });

  // Only the inference backend is synthetic. The app still decodes, tiles, composites and encodes images.
  await page.route('**/ai-upscaler/web/ort/ort.webgpu.min.mjs', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      export const env = {wasm: {}};
      export class Tensor {
        constructor(type, data, dims) { Object.assign(this, {data, dims}); }
      }
      export const InferenceSession = { create: async () => ({
        inputNames: ['source'], outputNames: ['output'],
        async run({source}) {
          if (window.delayInference) await new Promise(resolve => { window.resumeInference = resolve; });
          if (window.failOnce) { window.failOnce = false; throw Error('测试失败'); }
          return {output: source};
        }
      }) };
    `
  }));
  await page.route('**/ai-upscaler/web/models/*.onnx', route => route.fulfill({body: 'test'}));
  const openAI = () => page.goto(base + '/tools/ai-upscaler/web/index.html');
  const addBatch = async (...names) => {
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 20;
      canvas.height = 12;
      return canvas.toDataURL().split(',')[1];
    });
    await page.setInputFiles('#batchFileInput', names.map(name => ({name, mimeType: 'image/png', buffer: Buffer.from(png, 'base64')})));
    await page.locator('.batch-row').nth(names.length - 1).waitFor();
  };

  await run(57, 'AI 超分 · 模型管理切换 2× 同步输出尺寸、批量后缀及实际文件名', async () => {
    await openAI();
    await click('[data-mode=models]');
    await click('[data-use=swin2sr-x2]');
    await click('[data-mode=single]');
    assert.equal(await page.getAttribute('#scaleGroup .is-active', 'data-scale'), '2');
    assert.match(await text('#resSummary'), /480×320/);
    await click('[data-mode=batch]');
    assert.match(await text('.toggle-row'), /_2x/);
    await addBatch('sample.png');
    await click('#btnStartBatch');
    await page.locator('[data-dl]').waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), click('[data-dl]')]);
    assert.equal(download.suggestedFilename(), 'sample_2x.png');
    await download.delete();
    await click('[data-mode=single]');
    await click('[data-scale=custom]');
    await page.fill('#customTargetW', '720');
    await click('[data-mode=models]');
    await click('[data-use=general-x4]');
    assert.match(await text('#resSummary'), /720×480/);
    assert.match(await text('.toggle-row'), /_hd/);
  });

  await run(58, 'AI 超分 · 批量页粘贴多张图片和顶部上传均进入队列，保留单图', async () => {
    await openAI();
    await click('[data-mode=batch]');
    const before = await text('#resSummary');
    await page.evaluate(async () => {
      const dt = new DataTransfer();
      const blob = await new Promise(resolve => document.createElement('canvas').toBlob(resolve));
      for (const name of ['one.png', 'two.png']) dt.items.add(new File([blob], name, {type: blob.type}));
      window.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt}));
    });
    await page.waitForFunction(previous => document.querySelector('#batchTotalNum').textContent === '2'
      || document.querySelector('#resSummary').textContent !== previous, before);
    assert.equal(await text('#batchTotalNum'), '2');
    assert.equal(await text('#resSummary'), before);
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), click('#btnUploadSingle')]);
    assert.ok(picker.isMultiple());
    await picker.setFiles([]);
  });

  await run(59, 'AI 超分 · 放大至 200% 后可滚动到完整画面，并排比较也能缩放', async () => {
    await openAI();
    await click('[data-zoom="200"]');
    const geometry = () => page.locator('#compareViewport').evaluate(view => {
      view.scrollLeft = 0;
      view.scrollTop = 0;
      const frame = view.querySelector('#compareFrame').getBoundingClientRect();
      const canvas = view.querySelector('#afterCanvas').getBoundingClientRect();
      const box = view.getBoundingClientRect();
      return [canvas.width, canvas.height, frame.width, frame.height, frame.left >= box.left, frame.top >= box.top,
        view.scrollWidth >= canvas.width, view.scrollHeight >= canvas.height];
    });
    assert.deepEqual(await geometry(), [1920, 1280, 1920, 1280, true, true, true, true]);
    await click('[data-view=side]');
    assert.equal((await page.locator('#sbsBeforeCanvas').boundingBox()).width, 1920);
    await click('[data-zoom="100"]');
    assert.equal((await page.locator('#sbsAfterCanvas').boundingBox()).width, 960);
    await click('[data-zoom=fit]');
    assert.ok((await page.locator('#sbsAfterCanvas').boundingBox()).width < 600);
  });

  await run(60, 'AI 超分 · 并排对比时也能看见推理进度，完成后关闭', async () => {
    await openAI();
    await click('[data-view=side]');
    await page.evaluate(() => { window.delayInference = true; });
    await click('#btnRunUpscale');
    await page.waitForFunction(() => !!window.resumeInference);
    assert.ok(await page.isVisible('#inferOverlay'));
    assert.match(await text('#inferSub'), /分块/);
    await page.evaluate(() => { window.delayInference = false; resumeInference(); });
    await page.locator('#btnExportPng:enabled').waitFor();
    assert.ok(await page.isHidden('#inferOverlay'));
    assert.ok(await page.isVisible('#sideBySideFrame'));
  });

  await run(61, 'AI 超分 · 队列部分失败时报告数量，只重试未完成项，完成后停用重复开始', async () => {
    await openAI();
    await click('[data-mode=batch]');
    await addBatch('a.png', 'b.png');
    await page.evaluate(() => { window.failOnce = true; });
    await click('#btnStartBatch');
    await page.locator('#btnClearBatch:enabled').waitFor();
    assert.equal(await page.locator('.pill-done').count(), 1);
    assert.match(await text('#toast'), /失败.*1|1.*失败/);
    assert.ok(await page.isEnabled('#btnStartBatch'));
    await click('#btnStartBatch');
    await page.locator('.pill-done').nth(1).waitFor();
    assert.ok(await page.isDisabled('#btnStartBatch'));
    await click('[data-fmt=webp]');
    assert.ok(await page.isEnabled('#btnStartBatch'));
    await click('#btnClearBatch');
    assert.ok(await page.isDisabled('#btnStartBatch'));
  });

  await run(62, 'AI 超分 · 放大镜调画质时不混入旧卷帘，切回时保留拖动位置', async () => {
    await openAI();
    await page.locator('#compareFrame').click({position: {x: 140, y: 200}});
    const clip = () => page.locator('#beforeClip').evaluate(el => el.style.width);
    const ratio = await clip();
    assert.notEqual(parseFloat(ratio), 50);
    await click('[data-view=loupe]');
    await page.fill('#rangeDenoise', '40');
    assert.equal(parseFloat(await clip()), 0);
    await click('[data-view=curtain]');
    assert.equal(parseFloat(await clip()).toFixed(2), parseFloat(ratio).toFixed(2));
  });
};
