'use strict';

const fs = require('node:fs/promises');
const effects = 'image-effects-factory';
const camera = 'camera-lab';
const studio = 'id-photo-studio';
const key = 'canvas_image_effects_processor_v1';

// Opaque two-colour test chart. Create the file in the isolated browser, never read a photo.
async function chart(page, name, width = 320, height = 240, color = '#d64521') {
  const data = await page.evaluate(([width, height, color]) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#225cb4';
    ctx.fillRect(width / 2, 0, width / 2, height);
    return canvas.toDataURL().split(',')[1];
  }, [width, height, color]);
  return {name: name + '.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64')};
}

const pixel = (page, selector, x = 0.25, y = 0.5) => page.locator(selector).evaluate(
  (c, [x, y]) => Array.from(c.getContext('2d').getImageData(c.width * x, c.height * y, 1, 1).data), [x, y]);

// Read the actual downloaded bytes back into an independent canvas.
async function saved(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  const bytes = await fs.readFile(await file.path());
  const info = await page.evaluate(async base64 => {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes]));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const sample = x => Array.from(ctx.getImageData(canvas.width * x, canvas.height / 2, 1, 1).data);
    return {width: canvas.width, height: canvas.height, left: sample(.25), center: sample(.5), right: sample(.75)};
  }, bytes.toString('base64'));
  return {...info, name: file.suggestedFilename(), bytes};
}

const rendered = (page, text = '已生成') => page.waitForFunction(
  text => document.querySelector('#status').textContent.includes(text), text);
async function loadChart(page, name, ...options) {
  await page.setInputFiles('input[type=file]', await chart(page, name, ...options));
  await page.waitForFunction(name => document.querySelector('#source-meta').textContent.startsWith(name), name);
  await rendered(page);
}

module.exports[26] = {
  tool: effects, name: '图片效果 · 存储写满时继续调色并在恢复后重开',
  async check({page, assert, open, step, offline, online, review}) {
    await open();
    await rendered(page);
    await step('选择双色图，记录已保存的自然增强预设', async () => {
      await loadChart(page, 'quota');
      assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).effect, key), 'clean');
      await page.evaluate(() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
        window.restoreStorage = () => { Storage.prototype.setItem = write; };
      });
    });
    await offline();
    await step('离线且存储写满，仍能预览并导出黑白 PNG', async () => {
      await page.click('[data-effect="mono"]');
      await rendered(page, '黑白灰度 已生成');
      const image = await saved(page, '#download-btn');
      assert.equal(image.name, 'quota-mono.png');
      assert.equal(image.left[0], image.left[2]);
      assert.deepEqual(image.left, await pixel(page, '#result-canvas'));
      assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).effect, key), 'clean');
      await review();
    });
    await online();
    await step('释放容量后切换双色调，重载恢复参数且不存储源图', async () => {
      await page.evaluate(() => window.restoreStorage());
      await page.click('[data-effect="duotone"]');
      await rendered(page, '双色调 已生成');
      await page.reload();
      await rendered(page);
      assert.equal(await page.locator('.effect-btn.active').getAttribute('data-effect'), 'duotone');
      assert.match(await page.textContent('#source-meta'), /demo-city-road/);
    });
  }
};

module.exports[27] = {
  tool: effects, name: '图片效果 · 灰度强度从满值退回零再混合导出',
  async check({page, assert, open, step, offline, online, review}) {
    await open();
    await rendered(page);
    const red = [214, 69, 33, 255];
    let gray;
    async function generate() {
      await page.click('#render-btn');
      await rendered(page, '黑白灰度 已生成');
      return pixel(page, '#result-canvas');
    }
    await step('关闭自动渲染，选择黑白与中性反差，校验满强度灰阶', async () => {
      await loadChart(page, 'gray');
      assert.equal(await page.getByRole('button', {name: '生成效果', exact: true}).count(), 1);
      await page.uncheck('#auto-render');
      await page.click('[data-effect="mono"]');
      await page.fill('#detail', '50');
      gray = await generate();
      assert.equal(gray[0], gray[1]);
      assert.equal(gray[1], gray[2]);
      assert.notDeepEqual(gray, red);
    });
    await offline();
    await step('离线把强度拖到零，确认手动生成前保留上次预览，生成后恢复彩色', async () => {
      await page.locator('#strength').press('Home');
      assert.equal(await page.textContent('#strength-out'), '0');
      assert.deepEqual(await pixel(page, '#result-canvas'), gray);
      assert.deepEqual(await generate(), red);
      await review();
    });
    await online();
    await step('调到半强度后导出，用原图和灰阶的中点核对实际 PNG', async () => {
      await page.fill('#strength', '50');
      await page.check('#auto-render');
      await rendered(page);
      const image = await saved(page, '#download-btn');
      assert.equal(image.name, 'gray-mono.png');
      assert.deepEqual(image.left, await pixel(page, '#result-canvas'));
      image.left.forEach((value, i) => assert.ok(Math.abs(value - (red[i] + gray[i]) / 2) <= 1));
    });
  }
};

module.exports[28] = {
  tool: effects, name: '图片效果 · 光源点位满额、删补与异常预设恢复',
  async check({page, assert, open, step, offline, online, review}) {
    await open();
    await rendered(page);
    const rows = page.locator('.point-row span');
    await step('切换重打光，保留七个点并从中心追加至上限', async () => {
      await loadChart(page, 'lights');
      await page.uncheck('#auto-render');
      await page.click('[data-effect="relight"]');
      assert.equal(await rows.count(), 3);
      for (const x of [10, 20, 40, 60, 80]) {
        await page.fill('#center-x', String(x));
        await page.click('#add-sample');
      }
      assert.equal(await rows.count(), 8);
      assert.match(await rows.last().innerText(), /80%, 50%/);
    });
    await offline();
    await step('离线添加第九点提示上限，删除一处后补入右边缘并出图', async () => {
      await page.fill('#center-x', '100');
      await page.click('#add-sample');
      assert.match(await page.textContent('#status'), /最多.*8/);
      assert.match(await rows.last().innerText(), /80%, 50%/);
      await page.click('[data-delete-point="2"]');
      await page.click('#add-sample');
      assert.match(await rows.last().innerText(), /P8 .*100%, 50%/);
      await page.click('#render-btn');
      await rendered(page, '可移动光源重打光 已生成');
      await review();
      const image = await saved(page, '#download-btn');
      assert.deepEqual(image.right, await pixel(page, '#result-canvas', .75));
    });
    await online();
    await step('重开含空记录的预设，保留八个有效点，清空并恢复默认', async () => {
      await page.evaluate(k => {
        const settings = JSON.parse(localStorage.getItem(k));
        settings.points.unshift(null, {x: 'bad', y: 42});
        localStorage.setItem(k, JSON.stringify(settings));
      }, key);
      await page.reload();
      await rendered(page);
      assert.equal(await rows.count(), 8);
      assert.match(await rows.last().innerText(), /100%, 50%/);
      await page.click('#clear-samples');
      assert.equal(await page.locator('[data-delete-point]').count(), 0);
      await page.click('[data-add-default]');
      assert.equal(await rows.count(), 3);
    });
  }
};

module.exports[29] = {
  tool: effects, name: '图片效果 · 原图对照中更改编码与处理 WebP 降级',
  async check({page, assert, open, step, offline, online, review}) {
    await open();
    await rendered(page);
    let processed;
    const downloads = [];
    page.on('download', file => downloads.push(file.suggestedFilename()));
    await step('棕褐调色后切回原图，记录两种画面的像素', async () => {
      await loadChart(page, 'codec');
      await page.click('[data-effect="sepia"]');
      await rendered(page, '棕褐旧色 已生成');
      processed = await pixel(page, '#result-canvas');
      await page.click('#original-btn');
      assert.notDeepEqual(processed, await pixel(page, '#result-canvas'));
    });
    await offline();
    await step('离线切换 WebP 与最低质量，等待自动渲染窗口结束仍留在原图', async () => {
      await page.selectOption('#format', 'image/webp');
      await page.locator('#quality').press('Home');
      // Settle the 90 ms preview debounce, including one subsequent paint.
      await page.evaluate(() => new Promise(resolve => setTimeout(() => requestAnimationFrame(resolve), 180)));
      assert.equal(await page.textContent('#quality-out'), '40');
      assert.deepEqual(await pixel(page, '#result-canvas'), [214, 69, 33, 255]);
      assert.match(await page.textContent('#status'), /查看原图/);
    });
    await step('模拟浏览器回退 PNG，拒绝错误后缀，手动选择 PNG 后重试', async () => {
      await page.evaluate(() => {
        const encode = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function(done, type, quality) {
          HTMLCanvasElement.prototype.toBlob = encode;
          window.exportRequest = {type, quality};
          encode.call(this, done, 'image/png');
        };
      });
      await page.click('#download-btn');
      await rendered(page, '改用 PNG');
      assert.deepEqual(await page.evaluate(() => window.exportRequest), {type: 'image/webp', quality: .4});
      assert.deepEqual(downloads, []);
      await page.locator('#status').scrollIntoViewIfNeeded();
      await review();
      await page.selectOption('#format', 'image/png');
      const png = await saved(page, '#download-btn');
      assert.deepEqual(png.left, processed);
      assert.deepEqual(downloads, ['codec-sepia.png']);
    });
    await online();
    await step('恢复联网改用最高质量 JPEG，验证文件头及预览未跳转', async () => {
      await page.selectOption('#format', 'image/jpeg');
      await page.locator('#quality').press('End');
      const image = await saved(page, '#download-btn');
      assert.equal(image.name, 'codec-sepia.jpg');
      assert.equal(image.bytes.readUInt16BE(0), 0xffd8);
      assert.deepEqual(await pixel(page, '#result-canvas'), [214, 69, 33, 255]);
      image.left.forEach((value, i) => assert.ok(Math.abs(value - processed[i]) <= 3));
    });
  }
};

module.exports[30] = {
  tool: effects, name: '图片效果 · 快速换滤镜开动画、中止、重播与导出',
  async check({page, assert, open, step, offline, online, review}) {
    await open();
    await rendered(page);
    await step('载入图卡，在同一事件循环切黑白并播放，检查粒子使用新底图', async () => {
      await loadChart(page, 'play');
      await page.evaluate(() => {
        document.querySelector('[data-effect="mono"]').click();
        document.querySelector('#particle-btn').click();
      });
      await rendered(page, '播放中');
      const base = await pixel(page, '#result-canvas');
      assert.equal(base[0], base[2]);
      assert.ok(await page.isVisible('#particle-canvas'));
    });
    await offline();
    await step('离线途中停止，清理粒子和播放状态，原图对照层限于画面', async () => {
      await page.click('#stop-particle-btn');
      assert.ok(await page.isHidden('#particle-canvas'));
      assert.doesNotMatch(await page.textContent('#status'), /播放中/);
      const box = await page.locator('#result-canvas').boundingBox();
      const layer = await page.locator('#compare-layer').boundingBox();
      assert.ok(Math.abs(box.height - layer.height) <= 1, JSON.stringify({box, layer}));
      await page.locator('#stage').scrollIntoViewIfNeeded();
      await review();
    });
    await step('离线重播，等待自然结束并确认静态预览已恢复', async () => {
      await page.click('#particle-btn');
      await rendered(page, '播放中');
      await page.locator('#particle-canvas').waitFor({state: 'hidden'});
      assert.doesNotMatch(await page.textContent('#status'), /播放中/);
      assert.deepEqual(await pixel(page, '#particle-canvas'), [0, 0, 0, 0]);
    });
    await online();
    await step('重新播放途中换图，检查新图没有残留且导出正确', async () => {
      await page.click('#particle-btn');
      await loadChart(page, 'fresh', 200, 120, '#ededed');
      assert.ok(await page.isHidden('#particle-canvas'));
      const image = await saved(page, '#download-btn');
      assert.deepEqual([image.name, image.width, image.height], ['fresh-mono.png', 200, 120]);
      assert.deepEqual(image.left, await pixel(page, '#result-canvas'));
    });
  }
};

// A CanvasCaptureMediaStreamTrack drives the real video, canvas and PNG code paths.
async function openCamera(page, open, error = '') {
  await page.addInitScript(error => {
    const chart = document.createElement('canvas');
    chart.width = 160;
    chart.height = 120;
    const ctx = chart.getContext('2d');
    const rig = window.rig = {
      error, tracks: [], requests: [], colors: ['#00ff00', '#2244cc'],
      paint(...colors) {
        if (colors.length) rig.colors = colors;
        const [a, b = a, center] = rig.colors;
        ctx.fillStyle = a;
        ctx.fillRect(0, 0, 80, 120);
        ctx.fillStyle = b;
        ctx.fillRect(80, 0, 80, 120);
        if (center) {
          ctx.fillStyle = center;
          ctx.fillRect(40, 20, 80, 80);
        }
        rig.tracks.at(-1)?.requestFrame();
      }
    };
    Object.defineProperty(navigator, 'mediaDevices', {value: {
      async getUserMedia(options) {
        rig.requests.push(options);
        if (rig.error) {
          const name = rig.error;
          rig.error = '';
          throw new DOMException('mock camera', name);
        }
        const media = chart.captureStream(0);
        rig.tracks.push(media.getVideoTracks()[0]);
        rig.paint();
        return media;
      }
    }});
  }, error);
  await open();
}

const frameReady = page => page.waitForFunction(() => !document.querySelector('#shot-download').disabled);
async function startCamera(page) {
  await page.click('#cam-start');
  await frameReady(page);
}
async function closeCamera(page, assert) {
  await page.click('#cam-stop');
  assert.ok(await page.isDisabled('#shot-download'));
  assert.ok(await page.evaluate(() => rig.tracks.length && rig.tracks.every(t => t.readyState === 'ended')));
}

module.exports[31] = {
  tool: camera, name: '摄像头 · 拒绝授权、离线重试与截图编码异常',
  async check({page, assert, open, step, offline, online, review}) {
    await openCamera(page, open, 'NotAllowedError');
    await step('拒绝一次权限，确认只请求视频并允许重试', async () => {
      await page.click('#cam-start');
      assert.match(await page.textContent('#cam-status'), /权限/);
      assert.equal(await page.evaluate(() => rig.requests[0].audio), false);
      assert.ok(await page.isEnabled('#cam-start'));
      assert.ok(await page.isDisabled('#shot-download'));
    });
    await offline();
    await step('离线重开模拟流，切黑白，模拟 PNG 编码异常并保留预览', async () => {
      await page.selectOption('#f-select', 'gray');
      await startCamera(page);
      const px = await pixel(page, '#filter-canvas');
      assert.ok(px[0] > 120 && px[0] === px[2]);
      await page.evaluate(() => {
        const canvas = document.querySelector('#filter-canvas');
        canvas.toDataURL = () => {
          delete canvas.toDataURL;
          throw new DOMException('mock encoder', 'InvalidStateError');
        };
      });
      await page.click('#shot-download');
      assert.match(await page.textContent('#cam-status'), /失败.*重试/);
      assert.ok(await page.isEnabled('#shot-download'));
      assert.deepEqual(await pixel(page, '#filter-canvas'), px);
      await review();
    });
    await online();
    await step('恢复后不重新授权，导出当前黑白帧并释放轨道', async () => {
      const image = await saved(page, '#shot-download');
      assert.match(image.name, /^webcam-lab-filter-\d+\.png$/);
      assert.deepEqual([image.width, image.height], [640, 480]);
      assert.deepEqual(image.left, await pixel(page, '#filter-canvas'));
      assert.doesNotMatch(await page.textContent('#cam-status'), /失败/);
      assert.equal(await page.evaluate(() => rig.requests.length), 2);
      await closeCamera(page, assert);
    });
  }
};

module.exports[32] = {
  tool: camera, name: '摄像头 · 透明与纯色抠图切换期间截图门控',
  async check({page, assert, open, step, offline, online, review}) {
    await openCamera(page, open);
    await step('在透明绿幕拍帧，确认只有绿色半边透明', async () => {
      await page.click('[data-mode="chroma"]');
      await startCamera(page);
      const image = await saved(page, '#shot-download');
      assert.equal(image.left[3], 0);
      assert.equal(image.right[3], 255);
      assert.ok(image.right[2] > image.right[0]);
    });
    await offline();
    await step('离线切纯色瞬间禁用旧帧，重绘后保存准确背景', async () => {
      const gated = await page.evaluate(() => {
        document.querySelector('[name="c-bg"][value="color"]').click();
        return document.querySelector('#shot-download').disabled;
      });
      assert.ok(gated, '上一张透明截图仍可下载');
      await frameReady(page);
      await page.fill('#c-bgcolor', '#fa6720');
      await frameReady(page);
      const image = await saved(page, '#shot-download');
      assert.deepEqual(image.left, [250, 103, 32, 255]);
      assert.deepEqual(image.right, await pixel(page, '#chroma-canvas', .75));
      await review();
    });
    await step('在纯色背景上点选原始蓝色区域并验证反方向抠图', async () => {
      const canvas = page.locator('#chroma-canvas');
      const box = await canvas.boundingBox();
      await canvas.click({position: {x: box.width * .75, y: box.height / 2}});
      await frameReady(page);
      assert.deepEqual(await pixel(page, '#chroma-canvas', .75), [250, 103, 32, 255]);
      assert.ok((await pixel(page, '#chroma-canvas'))[1] > 230);
    });
    await online();
    await step('恢复透明背景后导出，核对左右透明通道和轨道释放', async () => {
      await page.check('[name="c-bg"][value="transparent"]');
      await frameReady(page);
      const image = await saved(page, '#shot-download');
      assert.deepEqual([image.left[3], image.right[3]], [255, 0]);
      await closeCamera(page, assert);
    });
  }
};

module.exports[33] = {
  tool: camera, name: '摄像头 · 光色采样范围、停止清理与冷热场景恢复',
  async check({page, assert, open, step, offline, online, review}) {
    await openCamera(page, open);
    const waitBias = bias => page.waitForFunction(bias => document.querySelector('#a-bias').textContent === bias, bias);
    await step('红底蓝心图卡先取全图，禁用网格后核对平均色和中心色', async () => {
      await page.evaluate(() => rig.paint('#ff1100', '#ff1100', '#1020ee'));
      await page.click('[data-mode="analyzer"]');
      await page.uncheck('#a-grid');
      await startCamera(page);
      await waitBias('偏暖');
      assert.notEqual(await page.textContent('#a-avg-hex'), await page.textContent('#a-center-hex'));
    });
    await offline();
    await step('离线改为中心采样，核对导出标注和中心色，关闭后不保留旧测量值', async () => {
      await page.selectOption('#a-scope', 'center');
      await waitBias('偏冷');
      assert.equal(await page.textContent('#a-avg-hex'), await page.textContent('#a-center-hex'));
      const image = await saved(page, '#shot-download');
      assert.match(image.name, /-analyzer-/);
      await closeCamera(page, assert);
      for (const id of ['a-avg-hex', 'a-center-hex', 'a-bright', 'a-contrast', 'a-bias']) {
        assert.equal(await page.textContent('#' + id), '—', id);
      }
      assert.equal((await pixel(page, '#analyzer-canvas'))[3], 0);
      await review();
    });
    await online();
    await step('换绿色图卡再开，保留采样范围并刷新本次读数', async () => {
      await page.evaluate(() => rig.paint('#10ef21'));
      await startCamera(page);
      await waitBias('偏绿');
      assert.equal(await page.inputValue('#a-scope'), 'center');
      assert.equal(await page.textContent('#a-contrast'), '0.0');
      assert.equal(await page.textContent('#a-avg-hex'), await page.textContent('#a-center-hex'));
      await closeCamera(page, assert);
    });
  }
};

module.exports[34] = {
  tool: camera, name: '摄像头 · 动作计数重置与冷却中的下一次触发',
  async check({page, assert, open, step, offline, online, review}) {
    await openCamera(page, open);
    const count = n => page.waitForFunction(n => +document.querySelector('#m-count').textContent === n, n);
    await step('启用热力图和灵敏度下限，用全幅亮度变化触发计数', async () => {
      await page.click('[data-mode="motion"]');
      await page.check('#m-heatmap');
      await page.fill('#m-sens', '5');
      await page.evaluate(() => {
        rig.paint('black');
        // Keep the indicator and cooldown alive through the reset even on slow test hosts.
        const schedule = window.setTimeout;
        window.setTimeout = (fn, delay, ...args) => schedule(fn, [180,400].includes(delay) ? 10000 : delay, ...args);
        rig.restoreTimers = () => { window.setTimeout = schedule; };
      });
      await startCamera(page);
      assert.equal(await page.textContent('#m-count'), '0');
      await page.evaluate(() => rig.paint('white'));
      await count(1);
      assert.ok(await page.locator('#motion-flash.on').count());
    });
    await offline();
    await step('离线在提示闪烁期间清零，下一次亮度变化必须立即生效', async () => {
      await page.evaluate(() => rig.restoreTimers());
      await page.click('#m-reset');
      assert.equal(await page.textContent('#m-count'), '0');
      assert.equal(await page.locator('#motion-flash.on').count(), 0);
      await page.evaluate(() => rig.paint('black'));
      await count(1);
      await review();
      const image = await saved(page, '#shot-download');
      assert.match(image.name, /-motion-/);
    });
    await online();
    await step('切走时改变画面，再返回只建立新基线，真正移动再计数', async () => {
      await page.click('[data-mode="filter"]');
      await page.evaluate(() => rig.paint('white'));
      await page.waitForFunction(() => document.querySelector('#filter-canvas').getContext('2d').getImageData(10,10,1,1).data[0] > 220);
      await page.click('[data-mode="motion"]');
      await frameReady(page);
      assert.equal(await page.textContent('#m-count'), '1');
      await page.evaluate(() => rig.paint('black'));
      await count(2);
      await closeCamera(page, assert);
    });
  }
};

module.exports[35] = {
  tool: camera, name: '摄像头 · 轨迹绘制中画布失效、释放设备与续画',
  async check({page, assert, open, step, offline, online, review}) {
    await openCamera(page, open);
    const strokes = n => page.waitForFunction(n => +document.querySelector('#t-strokes').textContent >= n, n);
    await step('关闭衰减，改变左半图卡生成第一笔并留存画面', async () => {
      await page.click('[data-mode="trace"]');
      await page.fill('#t-fade', '0');
      await page.evaluate(() => rig.paint('black'));
      await startCamera(page);
      await page.evaluate(() => rig.paint('white', 'black'));
      await strokes(1);
      const image = await saved(page, '#shot-download');
      assert.match(image.name, /-trace-/);
      assert.notDeepEqual(image.left, image.right);
    });
    await offline();
    await step('离线模拟下一帧 drawImage 失效，设备释放，原始预览清空', async () => {
      await page.evaluate(() => new Promise(resolve => {
        const ctx = document.querySelector('#trace-canvas').getContext('2d');
        ctx.drawImage = () => {
          delete ctx.drawImage;
          resolve();
          throw new DOMException('mock interrupted frame', 'InvalidStateError');
        };
      }));
      assert.equal(await page.evaluate(() => rig.tracks[0].readyState), 'ended');
      assert.ok(await page.isDisabled('#shot-download'));
      assert.equal((await pixel(page, '#trace-canvas'))[3], 0);
      assert.match(await page.textContent('#cam-status'), /重新开启/);
      await review();
    });
    await step('离线重开保留手绘层，改变右半图卡追加笔画', async () => {
      assert.equal(await page.textContent('#t-strokes'), '1');
      await startCamera(page);
      assert.equal(await page.textContent('#t-strokes'), '1');
      await page.evaluate(() => rig.paint('white'));
      await strokes(2);
      assert.equal(await page.textContent('#t-strokes'), '2');
    });
    await online();
    await step('联网清空轨迹后下载干净画面，关闭剩余轨道', async () => {
      await page.click('#t-clear');
      await frameReady(page);
      const image = await saved(page, '#shot-download');
      assert.equal(await page.textContent('#t-strokes'), '0');
      assert.deepEqual(image.left, image.right);
      await closeCamera(page, assert);
    });
  }
};

async function studioAssets(page, fixtureRoot) {
  const path = require('node:path');
  await page.route('**/id-photo-studio/web/mediapipe/*', async route => {
    const file = path.basename(new URL(route.request().url()).pathname);
    await route.fulfill({path: path.join(fixtureRoot, 'tools/id-photo-studio/vendor/mediapipe', file)});
  });
}

module.exports[36] = {
  tool: studio, name: '证件照 · 离开页面时取消未完成的拍摄授权',
  async check({page, assert, open, step, offline, online, review, fixtureRoot, device}) {
    await studioAssets(page, fixtureRoot);
    await openCamera(page, open);
    await step('校验移动端系统拍照入口，模拟无原生拍照入口时等待网页授权', async () => {
      await page.locator('#btnCamera:enabled').waitFor();
      // Isolate camera orientation from the face detector's crop on a synthetic chart.
      await page.click('label:has(#chkAutoCenter)');
      assert.equal(await page.isChecked('#chkAutoCenter'), false);
      if (device !== 'desktop') {
        await page.evaluate(() => {
          // Headless Chromium may expose touch without HTML Media Capture.
          const input = document.querySelector('#cameraInput');
          Object.defineProperty(input, 'capture', {value: 'user', configurable: true});
          const original = window.matchMedia.bind(window);
          window.matchMedia = q => original(q === '(pointer: coarse)' ? 'all' : q);
        });
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btnCamera')]);
        assert.equal(await chooser.element().getAttribute('capture'), 'user');
        await chooser.setFiles([]);
      }
      await page.evaluate(() => {
        // Emulate a touch webview without the native capture path.
        const media = window.matchMedia;
        window.matchMedia = q => media(q === '(pointer: coarse)' ? 'not all' : q);
        const get = navigator.mediaDevices.getUserMedia;
        navigator.mediaDevices.getUserMedia = options => new Promise(resolve => {
          navigator.mediaDevices.getUserMedia = get;
          rig.permit = () => resolve(get(options));
        });
      });
      await page.click('#btnCamera');
      assert.ok(await page.isDisabled('#btnCamera'));
    });
    await offline();
    await step('断网页面被隐藏后才授予权限，迟到轨道必须关闭', async () => {
      await page.evaluate(async () => {
        window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true}));
        window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}));
        rig.permit();
        await new Promise(requestAnimationFrame);
      });
      assert.equal(await page.evaluate(() => rig.tracks[0].readyState), 'ended');
      assert.ok(await page.isHidden('#cameraModal'));
      assert.ok(await page.isEnabled('#btnCamera'));
    });
    await step('离线重新授权并使用合成视频截图进入本地抠图', async () => {
      await page.click('#btnCamera');
      await page.locator('#btnSnapPhoto:enabled').waitFor();
      await review();
      await page.click('#btnSnapPhoto');
      await page.waitForFunction(() => /抠图完成|校准完成|基础模式/.test(document.querySelector('#toast').textContent), null, {timeout: 12000});
      assert.ok(await page.isHidden('#cameraModal'));
      assert.ok(await page.evaluate(() => rig.tracks.length === 2 && rig.tracks.every(t => t.readyState === 'ended')));
      await page.click('#btnCompare');
      const left = await pixel(page, '#previewCanvas');
      const right = await pixel(page, '#previewCanvas', .75);
      assert.ok(left[2] > left[1] && right[1] > right[2], '拍照应与镜像预览方向相同');
    });
    await online();
    await step('恢复后换白底导出一寸图，核对实际 JPEG', async () => {
      await page.click('#btnCompare');
      await page.click('[data-bg="white"]');
      const image = await saved(page, '#btnQuickExport');
      assert.deepEqual([image.width, image.height], [295, 413]);
      assert.equal(image.bytes.readUInt16BE(0), 0xffd8);
    });
  }
};

module.exports[37] = {
  tool: studio, name: '证件照 · 读取新照片时锁定上一张的所有导出入口',
  async check({page, assert, open, step, offline, online, review, fixtureRoot}) {
    await studioAssets(page, fixtureRoot);
    await open();
    const compressed = page.locator('#btnDownloadCompressed:enabled');
    await step('生成示例图的压缩成片并记录原文件', async () => {
      await page.click('[data-mode="compress"]');
      await compressed.waitFor();
      const first = await saved(page, '#btnQuickExport');
      assert.ok(first.bytes.length <= 50 * 1024);
      assert.equal(first.name, 'id-photo-1inch-50kb.jpg');
    });
    await offline();
    await step('延迟坏图解码，跨压缩、人像和冲印视图均不能导出旧内容', async () => {
      await page.evaluate(() => {
        const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
        Object.defineProperty(HTMLImageElement.prototype, 'src', {...src, set(url) {
          Object.defineProperty(HTMLImageElement.prototype, 'src', src);
          window.releasePhoto = () => src.set.call(this, url);
        }});
      });
      await page.setInputFiles('#fileInput', {name: 'replace.png', mimeType: 'image/png', buffer: Buffer.from('bad')});
      assert.ok(await page.isDisabled('#btnQuickExport'), '新照片读取中仍可导出旧压缩文件');
      assert.ok(await page.isDisabled('#btnDownloadCompressed'));
      assert.ok(await page.isDisabled('#btnDownloadPng'));
      await page.click('[data-mode="edit"]');
      assert.ok(await page.isDisabled('#btnDownloadSingle'));
      assert.ok(await page.isDisabled('#btnDownloadSheetQuick'));
      await page.click('[data-mode="print"]');
      assert.ok(await page.isDisabled('#btnExportZipAll'));
      assert.ok(await page.isDisabled('#btnExportPrintPdf'));
      assert.ok(await page.isDisabled('#btnQuickExport'));
      await review();
    });
    await step('损坏文件读取失败后恢复原图，再离线选择同名有效图并提交', async () => {
      await page.evaluate(() => window.releasePhoto());
      await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('无法读取'));
      assert.ok(await page.isEnabled('#btnExportZipAll'));
      await page.click('[data-mode="edit"]');
      await page.click('label:has(#chkAutoCenter)');
      await page.setInputFiles('#fileInput', await chart(page, 'replace'));
      await page.locator('#processingMask').waitFor({state: 'hidden', timeout: 12000});
      await page.click('#btnCompare');
      assert.deepEqual(await pixel(page, '#previewCanvas'), [214, 69, 33, 255]);
      await page.click('#btnCompare');
    });
    await online();
    await step('恢复后重新压缩，确认两处下载一致且不超过上限', async () => {
      await page.click('[data-mode="compress"]');
      await compressed.waitFor();
      const a = await saved(page, '#btnDownloadCompressed');
      const b = await saved(page, '#btnQuickExport');
      assert.ok(a.bytes.length <= 50 * 1024 && a.bytes.equals(b.bytes));
      assert.deepEqual([a.width, a.height], [295, 413]);
    });
  }
};

module.exports[38] = {
  tool: studio, name: '证件照 · 钢笔路径的羽化撤销、重做与透明导出',
  async check({page, assert, open, step, offline, online, review, fixtureRoot, device}) {
    await studioAssets(page, fixtureRoot);
    await open();
    const radius = page.locator('#rtFeather input[type="number"]');
    await step('在精修区绘制四边形，路径未应用时拦截完成按钮', async () => {
      await page.click('#btnRetouch');
      await page.click('[data-tool="pen"]');
      await page.click('#rtFit');
      const canvas = page.locator('#rtCanvas');
      const box = await canvas.boundingBox();
      const size = Math.min(box.width, box.height) * .13;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const position = {x: box.width / 2 + x * size, y: box.height / 2 + y * size};
        if (device === 'desktop') await canvas.click({position});
        else await canvas.tap({position});
      }
      await page.click('#rtClose');
      await page.click('#rtDone');
      assert.ok(await page.isVisible('#retouch'));
      assert.match(await page.textContent('#rtNotice'), /请先应用/);
      assert.equal(await radius.inputValue(), '1');
    });
    await offline();
    await step('离线改羽化到上限，撤销只退羽化，不能把闭合路径打开', async () => {
      await radius.fill('24');
      await radius.press('Tab');
      await page.click('#rtUndo');
      assert.ok(await page.isEnabled('#rtErase'), '撤销羽化不应打开闭合路径');
      assert.equal(await radius.inputValue(), '1');
      await page.click('#rtRedo');
      assert.equal(await radius.inputValue(), '24');
      await page.click('#rtUndo');
      await page.fill('#rtFeather input[type="range"]', '5');
      assert.ok(await page.isDisabled('#rtRedo'), '羽化形成新分支后旧重做应失效');
      await review();
    });
    await step('应用擦除并重开，确认路径、羽化值均保留', async () => {
      await page.click('#rtErase');
      await page.click('#rtDone');
      await page.click('#btnRetouch');
      await page.click('[data-tool="pen"]');
      await page.selectOption('#rtPaths', '0');
      assert.equal(await radius.inputValue(), '5');
      await page.click('#rtCancel');
    });
    await online();
    await step('恢复后导出透明 PNG，验证中心已实际挖空', async () => {
      await page.click('[data-mode="compress"]');
      const image = await saved(page, '#btnDownloadPng');
      assert.equal(image.center[3], 0);
      assert.deepEqual([image.width, image.height], [295, 413]);
      assert.equal(image.bytes.readUInt32BE(image.bytes.indexOf('pHYs') + 4), Math.round(300 / .0254));
    });
  }
};

module.exports[39] = {
  tool: studio, name: '证件照 · 600 DPI 报名照编码不兼容及恢复',
  async check({page, assert, open, step, offline, online, review, fixtureRoot}) {
    await studioAssets(page, fixtureRoot);
    await open();
    await step('切驾照规格和 600 DPI，核对实际 JPEG 尺寸与密度', async () => {
      await page.click('[data-spec-id="license"]');
      await page.click('[data-dpi="600"]');
      const image = await saved(page, '#btnDownloadSingle');
      assert.deepEqual([image.width, image.height], [520, 756]);
      assert.equal(image.bytes.readUInt16BE(14), 600);
      assert.equal(image.bytes.readUInt16BE(16), 600);
    });
    await offline();
    await step('离线尝试限体积压缩，浏览器返回 PNG 时不能伪装成有效 JPG', async () => {
      await page.evaluate(() => {
        const encode = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function(done, type) {
          if (type === 'image/png') throw new DOMException('mock png', 'InvalidStateError');
          encode.call(this, done, 'image/png');
        };
        window.restoreEncoder = () => { HTMLCanvasElement.prototype.toBlob = encode; };
      });
      await page.click('[data-mode="compress"]');
      await page.waitForFunction(() => !document.querySelector('#compressStatus').textContent.includes('正在'));
      assert.ok(await page.isDisabled('#btnDownloadCompressed'));
      assert.ok(await page.isDisabled('#btnQuickExport'));
      assert.match(await page.textContent('#compressStatus'), /无法编码/);
      assert.equal(await page.getAttribute('#compressStatus', 'data-state'), 'warning');
      await page.click('#btnDownloadPng');
      assert.match(await page.textContent('#toast'), /无法编码.*PNG/);
      await review();
    });
    await step('离线恢复编码器重试，检查透明 PNG 分辨率和元数据', async () => {
      await page.evaluate(() => window.restoreEncoder());
      const image = await saved(page, '#btnDownloadPng');
      assert.deepEqual([image.width, image.height], [520, 756]);
      assert.equal(image.bytes.readUInt32BE(image.bytes.indexOf('pHYs') + 4), Math.round(600 / .0254));
    });
    await online();
    await step('联网重算 100 KB 上限，下载后独立解码并验证 DPI', async () => {
      await page.click('[data-kb="100"]');
      const jpg = await saved(page, '#btnDownloadCompressed');
      assert.equal(jpg.name, 'id-photo-license-100kb.jpg');
      assert.equal(await page.getAttribute('#compressStatus', 'data-state'), 'success');
      assert.ok(jpg.bytes.length <= 100 * 1024);
      assert.equal(jpg.bytes.readUInt16BE(14), 600);
      assert.deepEqual([jpg.width, jpg.height], [520, 756]);
    });
  }
};

async function rawDownload(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  return fs.readFile(await file.path());
}

// Inspect the three stored entries, independently of the page's ZIP implementation.
function unpackPhotoZip(data, assert) {
  const entries = {};
  let at = 0;
  while (data.readUInt32LE(at) === 0x04034b50) {
    assert.equal(data.readUInt16LE(at + 8), 0);
    const length = data.readUInt32LE(at + 18);
    const endName = at + 30 + data.readUInt16LE(at + 26);
    const start = endName + data.readUInt16LE(at + 28);
    entries[data.toString('utf8', at + 30, endName)] = data.subarray(start, start + length);
    at = start + length;
  }
  assert.equal(data.readUInt32LE(at), 0x02014b50);
  assert.equal(data.readUInt32LE(data.length - 22), 0x06054b50);
  assert.equal(data.readUInt32LE(data.length - 6), at);
  assert.equal(data.readUInt16LE(data.length - 12), 3);
  return entries;
}

module.exports[40] = {
  tool: studio, name: '证件照 · 相纸边距临界、打包下载受阻与 PDF 尺寸核对',
  async check({page, assert, open, step, offline, online, review, fixtureRoot}) {
    await studioAssets(page, fixtureRoot);
    await open();
    await step('设置 112 × 78 毫米，调大五寸纸边距使排版失效', async () => {
      await page.click('[data-spec-id="custom"]');
      await page.fill('#customW', '112');
      await page.fill('#customH', '78');
      await page.click('#btnApplyCustomSpec');
      await page.click('[data-mode="print"]');
      await page.click('[data-plan="5inch-standard"]');
      assert.match(await page.textContent('#printCountLabel'), /^1 张/);
      await page.fill('#rangeMargin', '12');
      assert.equal(await page.textContent('#printCountLabel'), '0 张');
      assert.ok(await page.isDisabled('#btnQuickExport') && await page.isDisabled('#btnExportZipAll'));
    });
    await offline();
    await step('离线恢复四毫米边距，模拟浏览器拦截下载，提示重试并回收链接', async () => {
      await page.fill('#rangeMargin', '4');
      await page.evaluate(() => {
        const click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function() {
          HTMLAnchorElement.prototype.click = click;
          window.interrupted = true;
          throw new DOMException('mock download blocked', 'NotAllowedError');
        };
      });
      await page.click('#btnExportZipAll');
      await page.waitForFunction(() => window.interrupted);
      assert.match(await page.textContent('#toast'), /下载失败.*重试/);
      assert.equal(await page.locator('a[download][href^="blob:"]').count(), 0);
      assert.ok(await page.isEnabled('#btnExportZipAll'));
      const toast = await page.locator('#toast').boundingBox();
      const retry = await page.locator('#btnExportZipAll').boundingBox();
      assert.ok(toast.y + toast.height <= retry.y || toast.x + toast.width <= retry.x ||
        retry.y + retry.height <= toast.y || retry.x + retry.width <= toast.x, '下载提示遮住了重试按钮');
      await review();
    });
    let pdf;
    await step('离线重试 ZIP，核对目录、电子照、冲印图与 PDF 内嵌图', async () => {
      const entries = unpackPhotoZip(await rawDownload(page, '#btnExportZipAll'), assert);
      assert.deepEqual(Object.keys(entries), ['electronic-custom-300dpi.jpg', 'print-sheet-5inch-300dpi.jpg',
        'print-sheet-5inch-127x89mm.pdf']);
      const [single, sheet, doc] = Object.values(entries);
      assert.equal(single.readUInt16BE(14), 300);
      assert.equal(sheet.readUInt16BE(14), 300);
      assert.ok(doc.includes(sheet));
      assert.ok(doc.includes('/MediaBox [0 0 360.00 252.28]'));
      assert.ok(doc.includes('/Width 1500 /Height 1051'));
      pdf = doc;
    });
    await online();
    await step('联网单独下载 PDF 和冲印 JPG，确认和打包时的方案一致', async () => {
      const standalone = await rawDownload(page, '#btnExportPrintPdf');
      assert.ok(standalone.equals(pdf));
      const jpg = await saved(page, '#btnQuickExport');
      assert.deepEqual([jpg.width, jpg.height], [1500, 1051]);
      assert.equal(jpg.name, 'id-print-5inch-custom-300dpi.jpg');
    });
  }
};
