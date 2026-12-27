'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function download(page, button, expectedName) {
  const [file] = await Promise.all([page.waitForEvent('download'),
    typeof button === 'function' ? button() : page.click(button)]);
  try {
    const name = file.suggestedFilename();
    if (name !== expectedName) throw new Error('下载文件名与预期不符 ' + name);
    return await fs.promises.readFile(await file.path());
  } finally {
    await file.delete();
  }
}

let scanner;
function scanPng(bytes) {
  if (!scanner) {
    const sandbox = {window: {}, TextDecoder, TextEncoder, Uint8Array, Uint8ClampedArray};
    const file = path.resolve(__dirname, '../../../tools/qr-studio/web/qr-engine.js');
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox);
    scanner = sandbox.window.QREngine.decodeRGBA;
  }
  const {width, height, data} = require('pngjs').PNG.sync.read(bytes);
  // Keep large print exports inexpensive to scan in the isolated decoder.
  const scale = Math.max(1, Math.floor(Math.min(width, height) / 512));
  const w = Math.floor(width / scale), h = Math.floor(height / scale);
  const scaled = new Uint8ClampedArray(w * h * 4);
  const pixels = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);
  const output = new Uint32Array(scaled.buffer);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) output[y*w + x] = pixels[(y*width + x)*scale];
  }
  return scanner(scaled, w, h)?.data;
}

// Read the small, in-memory ZIP produced by this tool. Its local headers
// contain sizes and use either stored or raw deflate compression.
function unpackBatch(bytes) {
  const files = [];
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const method = bytes.readUInt16LE(offset + 8);
    const size = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const start = offset + 30 + nameLength + bytes.readUInt16LE(offset + 28);
    const name = bytes.toString('utf8', offset + 30, offset + 30 + nameLength);
    const compressed = bytes.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error('无法读取批量 ZIP');
    files.push({name, png: method ? require('node:zlib').inflateRawSync(compressed) : compressed});
    offset = start + size;
  }
  return files;
}

const material = 'qr-material-workbench';
const studio = 'qr-studio';
const singleActions = '.preview-card .action-row button, #panel-single .action-row button';
async function checkSingleButtons(page, assert, enabled) {
  const buttons = await page.locator(singleActions).evaluateAll(all => all.map(b => !b.disabled));
  assert.deepEqual(buttons, Array(9).fill(enabled));
}

module.exports = {
  1: {tool: material, name: '宣传文案清空、超量与重新制图', async check({page, assert, open, offline, online, step, review}) {
    const field = '#form-area textarea';
    const png = async () => scanPng(await download(page, '#download-png-btn', 'qrcode-text.png'));
    await open();
    await step('用实际下载的 PNG 核对宣传语和多行文字', async () => {
      await page.fill(field, '冬季展览\n领取入场券');
      assert.equal(await png(), '冬季展览\n领取入场券');
      await checkSingleButtons(page, assert, true);
    });
    await offline();
    await step('撤去文案和输入超长文字均不能继续使用旧图', async () => {
      for (const value of ['', ' \n ', '长'.repeat(1200)]) {
        await page.fill(field, value);
        await checkSingleButtons(page, assert, false);
        assert.equal(await page.locator('#qr-canvas').evaluate(c => c.getContext('2d')
          .getImageData(0, 0, c.width, c.height).data.some(x => x !== 0)), false);
        assert.match(await page.textContent('#panel-single'), value.length > 100 ? /过长/ : /输入/);
      }
    });
    await step('离线改稿，重新下载并识别替换后的文字', async () => {
      await page.fill(field, '  线下领票 A  ');
      await checkSingleButtons(page, assert, true);
      assert.equal(await png(), '  线下领票 A  ');
    });
    await online();
    await step('联网后更换尺寸，确认大图在当前视口可完整预览', async () => {
      await page.locator('#size-slider').press('End');
      const {width, right, viewport} = await page.locator('#qr-canvas').evaluate(c =>
        ({width: c.width, right: c.getBoundingClientRect().right, viewport: innerWidth}));
      assert.ok(width >= 1000 && right <= viewport, JSON.stringify({width, right, viewport}));
      await page.locator('#qr-canvas').scrollIntoViewIfNeeded();
    });
    await review();
  }},

  2: {tool: material, name: '切换会场坐标与访客网络，按原稿导出', async check({page, assert, open, offline, online, step, review}) {
    await open();
    const type = value => page.click('[data-type=' + value + ']');
    const fields = page.locator('#form-area input');
    const encoding = '#form-area select';
    await step('录入访客网络和密码，切至地址编辑', async () => {
      await type('wifi');
      await fields.nth(0).fill('访客;West');
      await fields.nth(1).fill('test-pass');
      assert.ok((await page.textContent('#spec-preview')).includes('访客\\;West'));
      await type('geo');
      await fields.nth(0).fill('0');
      await fields.nth(1).fill('-180');
      assert.equal(await page.textContent('#spec-preview'), 'geo:0,-180');
    });
    await offline();
    await step('离线纠正缺失、越界和非数字坐标，保存可定位的新图', async () => {
      for (const lat of ['', '91', 'NaN']) {
        await fields.nth(0).fill(lat);
        assert.ok(await page.isDisabled('#download-svg-btn'));
        assert.match(await page.textContent('#panel-single'), /纬度/);
      }
      await fields.nth(0).fill('31.2');
      assert.equal(scanPng(await download(page, '#download-png-btn', 'qrcode-geo.png')), 'geo:31.2,-180');
    });
    await step('返回网络草稿并重复点选，改为开放网络再存入历史', async () => {
      await type('wifi');
      await type('wifi');
      assert.equal(await page.getByLabel('SSID').inputValue(), '访客;West');
      assert.equal(await page.getByLabel('密码').inputValue(), 'test-pass');
      await page.selectOption(encoding, 'nopass');
      assert.ok(await fields.nth(1).isHidden());
      await page.click('#save-history-btn');
      const entry = await page.evaluate(() => localStorage.getItem('qr_workbench_history_v1'));
      assert.ok(entry && !entry.includes('test-pass'));
      assert.equal(scanPng(await download(page, '#download-png-btn', 'qrcode-wifi.png')),
        'WIFI:T:nopass;S:访客\\;West;P:;H:false;;');
    });
    await online();
    await step('恢复加密方式，再次切回位置，验证两个草稿独立', async () => {
      await page.selectOption(encoding, 'WPA2');
      assert.equal(await fields.nth(1).inputValue(), 'test-pass');
      await type('geo');
      assert.equal(await page.textContent('#spec-preview'), 'geo:31.2,-180');
    });
    await review();
  }},

  3: {tool: material, name: '存储被拒后继续制图，恢复后载入和删除', async check({page, assert, open, offline, online, step, review}) {
    await page.addInitScript(() => {
      const {getItem, setItem} = Storage.prototype;
      window.denyRead = window.denyWrite = true;
      Storage.prototype.getItem = function(key) {
        if (window.denyRead) throw new DOMException('test', 'SecurityError');
        return getItem.call(this, key);
      };
      Storage.prototype.setItem = function(key, value) {
        if (window.denyWrite) throw new DOMException('test', 'QuotaExceededError');
        return setItem.call(this, key, value);
      };
    });
    await open();
    await step('本地存储不可用仍可打开表单，保存失败给出反馈', async () => {
      assert.ok(await page.isVisible('#form-area textarea'));
      await page.fill('#form-area textarea', '离线草稿');
      await page.click('#save-history-btn');
      assert.match(await page.textContent('#panel-single'), /未保存/);
    });
    await offline();
    await step('恢复读取但写入额度耗尽，仍能下载同一草稿', async () => {
      await page.evaluate(() => { window.denyRead = false; });
      await page.click('#save-template-btn');
      assert.match(await page.textContent('#panel-single'), /未保存/);
      assert.equal(scanPng(await download(page, '#download-png-btn', 'qrcode-text.png')), '离线草稿');
    });
    await step('恢复写入并跳过损坏条目，跨类型找回离线原稿', async () => {
      await page.evaluate(() => {
        window.denyWrite = false;
        localStorage.setItem('qr_workbench_history_v1', JSON.stringify([null, {type:'missing'}, {type:'wifi', values: 2}]));
      });
      await page.click('#save-history-btn');
      await page.click('[data-type=tel]');
      await page.click('[data-panel=history]');
      assert.equal(await page.locator('#history-grid .item-card').count(), 1);
      await page.click('#history-grid [data-action=load]');
      assert.equal(await page.inputValue('#form-area textarea'), '离线草稿');
      assert.ok(await page.isEnabled('#download-svg-btn'));
    });
    await online();
    await step('删除遇到写入失败保留原记录，重试清空后重新打开', async () => {
      await page.click('[data-panel=history]');
      await page.evaluate(() => { window.denyWrite = true; });
      const del = '#history-grid [data-action=delete]';
      await page.click(del);
      assert.match(await page.textContent('#panel-history'), /删除失败/);
      assert.equal(await page.locator(del).count(), 1);
      await page.evaluate(() => { window.denyWrite = false; });
      await page.click(del);
      assert.equal(await page.locator(del).count(), 0);
      const templates = page.locator('#template-grid [data-action=delete]');
      assert.equal(await templates.count(), 2);
      await templates.first().click();
      await templates.first().click();
      await page.reload();
      await page.evaluate(() => { window.denyRead = window.denyWrite = false; });
      await page.click('[data-panel=history]');
      assert.equal(await page.locator('#panel-history .item-card').count(), 0);
    });
    await review();
  }},

  4: {tool: material, name: '多页标签改稿、定位坏行和批量 PDF 核对', async check({page, assert, open, offline, online, step, review}) {
    const lines = Array.from({length: 13}, (_, i) => '标签-' + (i + 1));
    const generate = () => page.click('#batch-generate-btn');
    const list = '#batch-input', pdf = '#batch-pdf-btn';
    const cards = page.locator('#batch-grid canvas');
    await open();
    await step('录入 13 张标签，抽查首末预览', async () => {
      await page.click('[data-panel=batch]');
      await page.fill(list, lines.join('\n'));
      await generate();
      assert.equal(await cards.count(), 13);
      for (const i of [0,12]) {
        const url = await cards.nth(i).evaluate(c => c.toDataURL());
        assert.equal(scanPng(Buffer.from(url.split(',')[1], 'base64')), lines[i]);
      }
      assert.ok(await page.isEnabled(pdf));
    });
    await offline();
    await step('改稿淘汰旧预览，找出夹在空行后的坏行并拒绝静默截断', async () => {
      await page.fill(list, '标签-A\n\n' + '坏'.repeat(1500) + '\n标签-C');
      assert.ok(await page.isDisabled(pdf));
      assert.equal(await cards.count(), 0);
      await generate();
      assert.match(await page.textContent('#panel-batch'), /第 3 行/);
      assert.ok(await page.isDisabled(pdf));
      await page.fill(list, Array(61).fill('样本').join('\n'));
      await generate();
      assert.match(await page.textContent('#batch-grid'), /60/);
      assert.ok(await page.isDisabled(pdf));
    });
    await step('修正并调整纠错等级，重新确认预览后下载跨页 PDF', async () => {
      lines[0] = '改稿';
      await page.fill(list, lines.join('\n'));
      await generate();
      await page.selectOption('#error-level', 'H');
      assert.ok(await page.isDisabled(pdf));
      await generate();
      const bytes = await download(page, pdf, 'qrcode-batch.pdf');
      const file = bytes.toString('latin1');
      assert.match(file, /^%PDF-1\.4/);
      assert.match(file, /\/Count 2\b/);
      assert.equal(file.match(/ 120 120 re f/g)?.length, 13);
      assert.equal(await page.locator('#batch-grid p').first().textContent(), '改稿');
    });
    await online();
    await step('清空批次并制作下一张标签，旧批次不再可用', async () => {
      await page.fill(list, ' \n ');
      await generate();
      assert.ok(await page.isDisabled(pdf));
      await page.fill(list, '下一批');
      await generate();
      assert.equal(await cards.count(), 1);
      assert.ok(await page.isEnabled(pdf));
    });
    await review();
  }},

  5: {tool: material, name: '品牌图标替换、复制受阻与无图标交付', async check({page, assert, open, offline, online, step, review}) {
    const upload = (name, svg) => page.setInputFiles('#logo-input', {name, mimeType:'image/svg+xml', buffer: Buffer.from(svg)});
    const icon = color => '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="' + color + '"/></svg>';
    const svg = async () => (await download(page, '#download-svg-btn', 'qrcode-text.svg')).toString();
    const red = icon('red'), blue = icon('blue');
    await open();
    await step('为物料添加已知图标并核对风险提示及 SVG 源图', async () => {
      await page.fill('#form-area textarea', '新展厅');
      assert.match(await page.textContent('#scan-list'), /未嵌入 Logo/);
      await page.selectOption('#error-level', 'H');
      await upload('red.svg', red);
      await page.waitForFunction(() => document.querySelector('#logo-status')?.textContent.includes('red.svg'));
      assert.ok((await svg()).includes(Buffer.from(red).toString('base64')));
    });
    await offline();
    await step('损坏的替换图不覆盖旧图，延迟读完的旧请求不能反向覆盖', async () => {
      await upload('bad.svg', 'broken');
      await page.waitForFunction(() => document.querySelector('#logo-status').textContent.includes('无法读取'));
      assert.ok((await svg()).includes(Buffer.from(red).toString('base64')));
      await page.evaluate(() => {
        const original = FileReader.prototype.readAsDataURL;
        FileReader.prototype.readAsDataURL = function(file) {
          if (file.name !== 'late.svg') return original.call(this, file);
          window.releaseLogo = () => new Promise(resolve => {
            this.addEventListener('loadend', () => resolve());
            original.call(this, file);
          });
        };
      });
      await upload('late.svg', red);
      assert.ok(await page.isDisabled('#download-svg-btn'));
      await upload('blue.svg', blue);
      await page.waitForFunction(() => document.querySelector('#logo-status').textContent.includes('blue.svg'));
      await page.evaluate(() => window.releaseLogo());
      assert.ok((await svg()).includes(Buffer.from(blue).toString('base64')));
    });
    await step('复制被拒后保留下载途径，移除图标再导出 PNG', async () => {
      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{
        write: async () => { throw new DOMException('test','NotAllowedError'); }
      }}));
      await page.click('#copy-image-btn');
      await page.waitForFunction(() => document.querySelector('#footer-status').textContent.includes('下载'));
      assert.ok(await page.isEnabled('#download-png-btn'));
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {value: null, configurable: true});
        document.execCommand = () => false;
      });
      await page.click('#copy-raw-btn');
      assert.match(await page.textContent('#footer-status'), /复制失败/);
      assert.equal(await page.locator('body > textarea').count(), 0);
      await page.click('#remove-logo-btn');
      assert.doesNotMatch(await svg(), /<image/);
      assert.equal(scanPng(await download(page, '#download-png-btn', 'qrcode-text.png')), '新展厅');
    });
    await online();
    await step('重选同名图片，确认上传可复用且预检随实际图标更新', async () => {
      await upload('blue.svg', blue);
      await page.waitForFunction(() => document.querySelector('#logo-status').textContent.includes('blue.svg'));
      assert.match(await page.textContent('#scan-list'), /Logo 18%/);
      await page.locator('#logo-input').scrollIntoViewIfNeeded();
    });
    await review();
  }},

  6: {tool: studio, name: '邮件与短信分开起草并扫码核对收件人', async check({page, assert, open, offline, online, step, review}) {
    const kind = '#inMsgKind', to = '#inMsgTo', body = '#inMsgBody';
    await open();
    await step('生成含特殊主题的邮件，核对收件人与实际导出', async () => {
      await page.click('[data-type=mail]');
      await page.uncheck('#inShowCard');
      await page.fill(to, 'a+event@example.test');
      await page.fill(body, 'A & B?');
      const png = await download(page, '#btnDownloadPng', 'qr-a_event_example_test.png');
      assert.equal(scanPng(png), 'mailto:a+event@example.test?subject=A%20%26%20B%3F');
    });
    await offline();
    await step('改选短信，不沿用邮箱，空收件人不能导出', async () => {
      await page.selectOption(kind,'smsto');
      assert.equal(await page.inputValue(to), '');
      assert.equal(await page.inputValue(body), '');
      await page.fill(to, '  ');
      await page.fill(body, '入场: 北门');
      assert.ok(await page.isDisabled('#btnCopyPng'));
      assert.match(await page.textContent('#qrSvgHost'), /手机号/);
    });
    await step('修复收件人并下载，使用离线解码入口读回短信', async () => {
      await page.fill(to, '+12025550123');
      const png = await download(page, '#btnDownloadPng', 'qr-_12025550123.png');
      await page.setInputFiles('#quickDecodeFile',{name:'sms.png',mimeType:'image/png',buffer:png});
      assert.equal(await page.textContent('.dec-raw'),'SMSTO:+12025550123:入场: 北门');
    });
    await online();
    await step('切回邮件后保留原稿，清空再恢复并复查短信', async () => {
      await page.click('[data-mode=single]');
      await page.selectOption(kind,'mailto');
      assert.equal(await page.inputValue(body), 'A & B?');
      assert.equal(await page.inputValue(to), 'a+event@example.test');
      await page.fill(to,'');
      assert.ok(await page.isDisabled('#btnDownloadPng'));
      await page.fill(to,'reply@example.test');
      assert.ok(await page.isEnabled('#btnDownloadPng'));
      await page.selectOption(kind,'smsto');
      assert.equal(await page.inputValue(to), '+12025550123');
      await page.locator(to).scrollIntoViewIfNeeded();
    });
    await review();
  }},

  7: {tool: studio, name: '桌牌和纯码切换，核对实际尺寸与打印视图', async check({page, assert, open, offline, online, step, review}) {
    const png = '#btnDownloadPng';
    await open();
    await step('桌牌上填写访客信息，核对下载图片与按钮标注尺寸', async () => {
      await page.click('[data-mode=wifi-card]');
      await page.fill('#inWifiSsid', 'West');
      await page.fill('#inWifiTitle','西厅访客专用');
      const file = await download(page, png, 'qr-West.png');
      assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [1400,1820]);
      assert.match(await page.textContent(png), /1400\s*×\s*1820/);
      assert.ok(await page.locator('.tb-left').evaluate(el => el.scrollWidth <= el.clientWidth));
    });
    await offline();
    await step('撤销无效打印，再修复桌牌并查看打印媒体样式', async () => {
      await page.fill('#inWifiSsid','');
      assert.ok(await page.isDisabled('#btnPrintCard'));
      await page.fill('#inWifiSsid','West 2');
      await page.emulateMedia({media:'print'});
      assert.ok(await page.isHidden('.topbar'));
      assert.ok(await page.isHidden('.config-panel'));
      assert.ok(await page.isVisible('#qrSvgHost svg'));
      assert.equal(await page.innerText('#cardMainLabel'),'West 2');
      await page.emulateMedia({media:'screen'});
    });
    await step('切到纯码后打印入口、模式和 PNG 尺寸同步切换', async () => {
      await page.uncheck('#inShowCard');
      assert.ok(await page.isVisible('[data-mode=single].active'));
      assert.ok(await page.isHidden('#cardHeader'));
      assert.match(await page.textContent('#btnPrintCard'), /打印二维码/);
      assert.match(await page.textContent(png), /2048/);
      const file = await download(page, png, 'qr-West_2.png');
      assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [2048,2048]);
    });
    await online();
    await step('桌牌切换网址后模式与内容同步，返回仍能打印原网络', async () => {
      await page.click('[data-mode=wifi-card]');
      await page.click('[data-type=url]');
      assert.ok(await page.isVisible('[data-mode=single].active'));
      await page.click('[data-mode=wifi-card]');
      assert.equal(await page.textContent('#cardHeader'),'西厅访客专用');
      assert.ok(await page.isEnabled('#btnPrintCard'));
      await page.locator('#printCardWrap').scrollIntoViewIfNeeded();
    });
    await review();
  }},

  8: {tool: studio, name: '批量导入坐标、Wi-Fi 与自定义名称，解包反扫', async check({page, assert, open, offline, online, step, review}) {
    const geo = 'geo:31.23,121.47';
    const wifi = 'WIFI:T:WPA;S:West\\,Hall;P:sample;;';
    const list = '#batchInput', preview = '#btnBatchRender';
    const inputs = [geo, wifi, 'Desk,North,Room'];
    await open();
    await step('预览混合清单，仅命名行按首个逗号分列', async () => {
      await page.click('[data-mode=batch]');
      await page.fill(list, inputs.join('\n'));
      await page.click(preview);
      assert.deepEqual(await page.locator('.batch-card small').allTextContents(), [geo,wifi,'North,Room']);
      const pixels = require('pngjs').PNG.sync.read(await page.locator('.batch-card svg').first().screenshot());
      const dark = pixels.data.filter((value,i) => i % 4 === 0 && value < 100);
      assert.ok(dark.length > pixels.width * pixels.height / 10, '预览图只有背景，缺少可见码点');
    });
    await offline();
    await step('改动批次清除旧图，在预览中纠正空内容', async () => {
      await page.fill(list, [geo, wifi, 'Desk,'].join('\n'));
      assert.equal(await page.locator('#batchGrid svg').count(), 0);
      assert.match(await page.textContent('#batchGrid'), /预览/);
      await page.click(preview);
      assert.match(await page.textContent('.batch-card.invalid'), /第 3 行/);
      await page.fill(list, inputs.join('\n'));
      await page.click(preview);
      assert.equal(await page.locator('.batch-card.invalid').count(), 0);
    });
    await step('下载后展开 ZIP，核对三个文件名和三张实际图片', async () => {
      const files = unpackBatch(await download(page, '#btnBatchZip', 'qrcodes-batch-3.zip'));
      assert.deepEqual(files.map(f => f.name), ['qr_01.png','qr_02.png','Desk.png']);
      assert.deepEqual(files.map(f => scanPng(f.png)), [geo,wifi,'North,Room']);
    });
    await online();
    await step('往返单个和批量视图，保留含逗号的内容', async () => {
      await page.click('[data-mode=single]');
      await page.click('[data-mode=batch]');
      assert.equal(await page.inputValue(list), inputs.join('\n'));
      assert.equal(await page.locator('#batchGrid svg').count(), 3);
      await page.locator('#batchGrid').scrollIntoViewIfNeeded();
    });
    await review();
  }},

  9: {tool: studio, name: '打包中切换外观和清单，核对两批图像', async check({page, assert, open, offline, online, step, review}) {
    const batch = '[data-mode=batch]', zip = '#btnBatchZip', list = '#batchInput';
    const rgb = png => [...require('pngjs').PNG.sync.read(png).data.slice(0,3)];
    await open();
    await step('准备两个不同标签，模拟第一次 PNG 编码尚未完成', async () => {
      await page.fill('#inBgColor','#fff4dd');
      await page.click(batch);
      await page.fill(list, 'Hall,A-001\nhall,A-002');
      await page.click('#btnBatchRender');
      assert.equal(await page.locator('.batch-card').count(), 2);
      await page.evaluate(() => {
        const original = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function(callback, type) {
          HTMLCanvasElement.prototype.toBlob = original;
          window.resumeBatch = () => original.call(this, callback, type);
        };
      });
      await page.click(zip);
      await page.waitForFunction(() => !!window.resumeBatch);
      assert.ok(await page.isDisabled(zip));
    });
    await offline();
    await step('在首批打包期间切到另一组配色，准备下一批草稿', async () => {
      await page.click('[data-mode=single]');
      await page.fill('#inBgColor','#ccffee');
      await page.click('[data-dot=square]');
      await page.click('[data-ecc=Q]');
      await page.click(batch);
      await page.fill(list, 'Next,');
      await page.click('#btnBatchRender');
      assert.match(await page.textContent('.batch-card.invalid'), /第 1 行/);
    });
    await step('完成首批后反扫并检查每张图片底色，保留下一批输入', async () => {
      const first = unpackBatch(await download(page, () => page.evaluate(() => window.resumeBatch()), 'qrcodes-batch-2.zip'));
      assert.deepEqual(first.map(f => f.name), ['Hall.png','hall_2.png']);
      assert.deepEqual(first.map(f => scanPng(f.png)), ['A-001','A-002']);
      assert.deepEqual(first.map(f => rgb(f.png)), [[255,244,221],[255,244,221]]);
      assert.equal(await page.inputValue(list), 'Next,');
      assert.ok(await page.isEnabled(zip));
    });
    await online();
    await step('修复第二批并重新打包，确认新的颜色和内容仅用于新文件', async () => {
      await page.fill(list, 'Next,B-001');
      await page.click('#btnBatchRender');
      const files = unpackBatch(await download(page, zip, 'qrcodes-batch-1.zip'));
      assert.equal(files.length, 1);
      assert.equal(scanPng(files[0].png), 'B-001');
      assert.deepEqual(rgb(files[0].png), [204,255,238]);
    });
    await review();
  }},

  10: {tool: studio, name: '多行文字粘贴识别、备用复制和历史找回', async check({page, assert, open, offline, online, step, review}) {
    const raw = '展厅指引\n入口  A & B\n\n站点 <北> ' + 'Hall01'.repeat(15);
    let file;
    await open();
    await step('制作带换行、连续空格和长编号的 PNG，准备粘贴', async () => {
      await page.click('[data-type=text]');
      await page.uncheck('#inShowCard');
      await page.fill('#inText',raw);
      file = await download(page, '#btnDownloadPng', 'qr-展厅指引.png');
      assert.equal(scanPng(file),raw);
    });
    await offline();
    await step('模拟从剪贴板粘贴真实 PNG，结果框按原来的空白排版', async () => {
      await page.evaluate(base64 => {
        const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
        const data = new DataTransfer();
        data.items.add(new File([bytes],'hall.png',{type:'image/png'}));
        document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true}));
      }, file.toString('base64'));
      assert.equal(await page.innerText('.dec-raw'), raw);
      for (const selector of ['#decodeView','.decode-right','.dec-raw']) {
        assert.ok(await page.locator(selector).evaluate(el => el.scrollWidth <= el.clientWidth), selector);
      }
      assert.equal(await page.locator('.hist-item').count(),1);
    });
    await step('浏览器拒绝直接复制，核对备用选择内容并从损坏图片恢复', async () => {
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {value:{
          writeText: async () => { throw new DOMException('test','NotAllowedError'); }
        }});
        document.execCommand = () => {
          window.selectedCopy = getSelection().toString();
          return true;
        };
      });
      await page.click('.js-copy-dec');
      assert.equal(await page.evaluate(() => window.selectedCopy),raw);
      await page.setInputFiles('#decodeFileInput',{name:'broken.png', mimeType:'image/png', buffer:Buffer.from('broken')});
      await page.locator('#decodeResultBox').filter({hasText:'无法读取'}).waitFor();
      await page.locator('.hist-item').press('Enter');
      assert.equal(await page.innerText('.dec-raw'), raw);
      assert.equal(await page.locator('.hist-item').count(),1);
      assert.ok(await page.locator('#toastRoot .toast').count() <= 1);
    });
    await online();
    await step('返回编辑器再打开识别结果，复核布局和原稿', async () => {
      await page.click('[data-mode=single]');
      assert.equal(await page.inputValue('#inText'),raw);
      await page.click('[data-mode=decode]');
      assert.equal(await page.textContent('.dec-raw'),raw);
      await page.locator('.dec-raw').scrollIntoViewIfNeeded();
      const geometry = await review();
      assert.ok(geometry.scroll <= geometry.client);
    });
  }},
};
