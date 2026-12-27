// Camera tests use synthetic tracks, never a physical device.
module.exports = async ({run, page, base, assert}) => {
  const camera = async () => {
    await page.goto(base + '/tools/camera-lab/web/index.html');
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 48;
      const mock = window.cameraTest = {calls: 0, tracks: [], canvas};
      Object.defineProperty(navigator, 'mediaDevices', {value: {
        async getUserMedia() {
          mock.calls++;
          if (mock.wait) await mock.wait;
          const media = canvas.captureStream(10);
          mock.tracks.push(media.getVideoTracks()[0]);
          canvas.getContext('2d').fillRect(0, 0, 64, 48);
          return media;
        }
      }});
    });
  };
  const start = page.locator('#cam-start');
  const stop = page.locator('#cam-stop');
  const shot = page.locator('#shot-download');
  await page.setViewportSize({width: 360, height: 740});
  await run(41, '摄像头 · 等待授权时防连点，取消后丢弃迟到的设备流', async () => {
    await camera();
    const result = await page.evaluate(async () => {
      const t = window.cameraTest;
      t.wait = new Promise(resolve => t.resolve = resolve);
      const button = document.querySelector('#cam-start');
      button.click();
      button.click();
      const canCancel = !document.querySelector('#cam-stop').disabled;
      document.querySelector('#cam-stop').click();
      t.resolve();
      await new Promise(resolve => setTimeout(resolve, 30));
      return [t.calls, canCancel, t.tracks.every(track => track.readyState === 'ended'), button.disabled];
    });
    assert.deepEqual(result, [1, true, true, false]);
  });
  await run(42, '摄像头 · 预览启动失败时释放占用，允许再次开启', async () => {
    await camera();
    await page.evaluate(() => {
      const play = HTMLVideoElement.prototype.play;
      HTMLVideoElement.prototype.play = function () {
        HTMLVideoElement.prototype.play = play;
        return Promise.reject(new Error('preview unavailable'));
      };
    });
    await start.click();
    await page.waitForFunction(() => window.cameraTest.tracks.length && !document.querySelector('#cam-start').disabled);
    assert.equal(await page.evaluate(() => window.cameraTest.tracks[0].readyState), 'ended');
    await start.click();
    await page.waitForFunction(() => !document.querySelector('#shot-download').disabled);
    await stop.click();
  });
  await run(43, '摄像头 · 系统中断视频轨道后恢复开启入口并禁用截屏', async () => {
    await camera();
    await start.click();
    await page.waitForFunction(() => !document.querySelector('#shot-download').disabled);
    await page.evaluate(() => {
      const track = window.cameraTest.tracks[0];
      track.stop();
      track.dispatchEvent(new Event('ended'));
    });
    assert.ok(await start.isEnabled() && await stop.isDisabled() && await shot.isDisabled());
  });
  await run(44, '摄像头 · 页面离开时停止已启用的拍摄', async () => {
    await camera();
    await start.click();
    await page.waitForFunction(() => !document.querySelector('#shot-download').disabled);
    await page.click('[data-mode="chroma"]');
    await page.waitForFunction(() => !document.querySelector('#shot-download').disabled);
    const frameAlpha = () => page.evaluate(() => ['filter', 'chroma'].map(name =>
      document.querySelector('#' + name + '-canvas').getContext('2d').getImageData(10, 10, 1, 1).data[3]));
    assert.deepEqual(await frameAlpha(), [255, 255]);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true})));
    assert.equal(await page.evaluate(() => window.cameraTest.tracks[0].readyState), 'ended');
    assert.deepEqual(await frameAlpha(), [0, 0]);
    assert.ok(await shot.isDisabled());
  });
  await run(45, '摄像头 · 小屏键盘切到绿幕，首帧前不允许下载空图', async () => {
    await camera();
    const tab = page.locator('[data-mode="chroma"]');
    await tab.focus();
    await page.keyboard.press('Enter');
    assert.ok(await page.locator('#panel-chroma').isVisible());
    assert.equal(await tab.getAttribute('aria-pressed'), 'true');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.evaluate(() => {
      HTMLVideoElement.prototype.play = async () => {};
      Object.defineProperty(HTMLVideoElement.prototype, 'readyState', {get: () => 0});
    });
    await start.click();
    assert.ok(await shot.isDisabled());
    await stop.click();
  });

  const effects = async () => {
    await page.goto(base + '/tools/image-effects-factory/web/index.html');
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('已生成'));
    await page.evaluate(() => {
      window.selectTestImage = async (name, color) => {
        const c = document.createElement('canvas');
        c.width = 80;
        c.height = 60;
        const ctx = c.getContext('2d');
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 80, 60);
        const file = new File([await new Promise(resolve => c.toBlob(resolve))], name, {type: 'image/png'});
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        document.querySelector('#drop-zone').dispatchEvent(new DragEvent('drop', {dataTransfer}));
      };
    });
  };
  const select = async (name, color) => {
    await page.evaluate(([n, c]) => window.selectTestImage(n + '.png', c), [name, color]);
    await page.waitForFunction(n => document.querySelector('#source-meta').textContent.startsWith(n)
      && document.querySelector('#status').textContent.includes('已生成'), name);
  };
  const cell = x => page.locator('#contact-canvas').evaluate((c, x) =>
    Array.from(c.getContext('2d').getImageData(x, 138, 1, 1).data), x);
  await page.setViewportSize({width: 1280, height: 800});
  await run(46, '图片效果 · 键盘选择损坏图片后可重选同一文件，保留之前的图', async () => {
    await effects();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.locator('#drop-zone').press('Enter')
    ]);
    await chooser.setFiles({name: 'test.png', mimeType: 'image/png', buffer: Buffer.from('bad data')});
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('失败'));
    assert.equal(await page.locator('input[type=file]').inputValue(), '');
    assert.match(await page.locator('#source-meta').innerText(), /demo-city-road/);
    await select('test', 'red');
  });
  await run(47, '图片效果 · 连续换图时先选的慢图不能覆盖后选的快图', async () => {
    await effects();
    await page.evaluate(async () => {
      const desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      Object.defineProperty(HTMLImageElement.prototype, 'src', {...desc, set(url) {
        Object.defineProperty(HTMLImageElement.prototype, 'src', desc);
        window.resumeFirst = () => new Promise(resolve => {
          this.addEventListener('load', resolve);
          desc.set.call(this, url);
        });
      }});
      await window.selectTestImage('slow.png', 'red');
    });
    await select('fast', 'blue');
    await page.evaluate(() => window.resumeFirst());
    assert.match(await page.locator('#source-meta').innerText(), /^fast/);
  });
  await run(48, '图片效果 · 直接点九宫格标签就能看到原图与效果', async () => {
    await effects();
    await select('sample', 'red');
    await page.click('[data-preview="contact"]');
    assert.deepEqual(await cell(178), [255, 0, 0, 255]);
    assert.ok(await page.locator('#contact-canvas').isVisible());
  });
  await run(49, '图片效果 · 无需预生成即可直接下载有效的九宫格 PNG', async () => {
    await effects();
    await select('green', 'lime');
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download-contact')]);
    assert.match(file.suggestedFilename(), /\.png$/i);
    const bytes = await require('node:fs/promises').readFile(await file.path());
    assert.ok(bytes.readUInt32BE(16) > 900 && bytes.readUInt32BE(20) > 700);
  });
  await run(50, '图片效果 · 九宫格在更换原图后刷新，查看原图时当前格仍使用所选滤镜', async () => {
    await effects();
    await select('first', 'red');
    await page.click('#contact-btn');
    await select('second', '#0857d1');
    await page.click('[data-preview="image"]');
    await page.click('.effect-btn[data-effect="mono"]');
    await page.click('#original-btn');
    await page.click('[data-preview="contact"]');
    assert.deepEqual(await cell(178), [8, 87, 209, 255]);
    assert.notDeepEqual(await cell(516), await cell(178));
    await page.click('#reset-btn');
    assert.ok(await page.isVisible('#preview-image'));
    await page.click('[data-preview="contact"]');
    await page.click('#original-btn');
    assert.ok(await page.isVisible('#preview-image'));
  });
};
