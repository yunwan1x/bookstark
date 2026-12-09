const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const WEB_DIR = path.resolve(__dirname, '../../tools/cloud-drive-rclone/web');
const OUT_DIR = path.resolve(__dirname, '../../../artifacts/cloud-drive-rclone/e2e');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pem': 'text/plain; charset=utf-8',
  '.zst': 'application/octet-stream'
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/fzstd.js') {
        res.writeHead(200, { 'Content-Type': MIME['.js'] });
        res.end('window.fzstd = { decompress: (u) => u };');
        return;
      }
      if (urlPath === '/engine.js') {
        res.writeHead(200, { 'Content-Type': MIME['.js'] });
        res.end('window.wasm_bindgen = async () => {};');
        return;
      }
      if (urlPath === '/engine.wasm.zst') {
        res.writeHead(200, { 'Content-Type': MIME['.zst'] });
        res.end(Buffer.from([0x28, 0xb5, 0x2f, 0xfd]));
        return;
      }
      if (urlPath === '/roots.pem') {
        res.writeHead(200, { 'Content-Type': MIME['.pem'] });
        res.end('');
        return;
      }
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(WEB_DIR, rel);
      if (!full.startsWith(WEB_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { server, baseUrl } = await startServer();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });

  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));

    await page.addInitScript(() => {
      window.BookStark = {
        sockets: {},
        secrets: {
          get: async () => '[alipan]\ntype = alipan\n',
          set: async () => {}
        }
      };
      // Stub fzstd so boot completes instantaneously
      window.fzstd = { decompress: (u) => u };
      window.__listGate = null;
      window.__listErrorNext = false;

      const fsTree = {
        '': [
          { remote: '阿里云盘', path: '工作文档', name: '工作文档', dir: true, size: -1, time: '2026-12-08T10:00:00Z' },
          { remote: '阿里云盘', path: '空文件夹', name: '空文件夹', dir: true, size: -1, time: '2026-12-08T09:00:00Z' },
          { remote: '阿里云盘', path: '会议纪要.md', name: '会议纪要.md', dir: false, size: 12480, time: '2026-12-09T08:00:00Z' }
        ],
        '工作文档': [
          { remote: '阿里云盘', path: '工作文档/Q4规划.pdf', name: 'Q4规划.pdf', dir: false, size: 2450120, time: '2026-12-09T07:30:00Z' },
          { remote: '阿里云盘', path: '工作文档/设计方案.pptx', name: '设计方案.pptx', dir: false, size: 8120300, time: '2026-12-08T16:20:00Z' }
        ],
        '空文件夹': []
      };

      window.__releaseList = () => {
        if (window.__listGate) {
          const fn = window.__listGate;
          window.__listGate = null;
          fn();
        }
      };

      window.runCloudDrive = (raw, _file, cb) => {
        const req = JSON.parse(raw);
        if (req.op === 'load') {
          return setTimeout(() => cb(JSON.stringify([{ name: '阿里云盘', type: 'alipan', supported: true }]), null), 10);
        }
        if (req.op === 'persist') {
          return setTimeout(() => cb(JSON.stringify('[alipan]\ntype = alipan\n'), null), 5);
        }
        if (req.op === 'about') {
          return setTimeout(() => cb(JSON.stringify({ used: 320 * 1024 ** 3, total: 1024 * 1024 ** 3 }), null), 10);
        }
        if (req.op === 'list') {
          const finish = () => {
            if (window.__listErrorNext) {
              window.__listErrorNext = false;
              cb(null, '网盘访问令牌已过期，请刷新授权');
              return;
            }
            cb(JSON.stringify(fsTree[req.path || ''] || []), null);
          };
          if (window.__holdList) {
            window.__listGate = finish;
          } else {
            setTimeout(finish, 20);
          }
          return;
        }
        if (req.op === 'link') {
          window.__lastLinkReq = req;
          if (window.__linkHeaderMode) {
            return setTimeout(() => cb(JSON.stringify({
              url: 'https://cdnfhnfile.115cdn.net/Q4.pdf?k=abc',
              headers: {
                'User-Agent': 'Mozilla/5.0 115Browser/36.0.1',
                'Cookie': 'UID=u1; CID=c1; acw_tc=secret_token',
                'Referer': 'https://115.com/'
              },
              expires_in: 3600,
              browser_direct: false
            }), null), 20);
          }
          return setTimeout(() => cb(JSON.stringify({
            url: 'https://oss.aliyundrive.net/Q4.pdf?sig=ok',
            headers: {},
            expires_in: 3600,
            browser_direct: true
          }), null), 20);
        }
        if (req.op === 'download') {
          if (window.__downloadErrorNext) {
            window.__downloadErrorNext = false;
            return setTimeout(() => cb(null, '115 下载被 CDN 拒绝 (HTTP 403: no cookie value)，请检查 115 登录状态或重新扫码授权'), 20);
          }
          return setTimeout(() => cb(new Blob(['%PDF-1.4\n%mock\n'], { type: 'application/pdf' }), null), 20);
        }
        if (req.op === 'search') {
          return setTimeout(() => cb(JSON.stringify({ items: fsTree[''], limited: false, failed: [] }), null), 20);
        }
        cb(JSON.stringify({}), null);
      };
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.drive-btn');

    // Track ANY flash of "当前目录为空" during folder transitions via MutationObserver
    await page.evaluate(() => {
      window.__sawEmptyFlash = false;
      const host = document.getElementById('browse-files');
      new MutationObserver(() => {
        if (host.textContent.includes('当前目录为空')) window.__sawEmptyFlash = true;
      }).observe(host, { childList: true, subtree: true, characterData: true });
    });

    // 1. Click drive while holding list response -> must show loading spinner + skeletons, NEVER "当前目录为空"
    await page.evaluate(() => { window.__holdList = true; window.__sawEmptyFlash = false; });
    await page.click('.drive-btn');
    await page.waitForSelector('#browse-files .loading-state .loading-spinner');

    const driveLoading = await page.evaluate(() => ({
      sawEmptyFlash: window.__sawEmptyFlash,
      text: document.querySelector('#browse-files .loading-banner')?.textContent || '',
      skeletons: document.querySelectorAll('#browse-files .skeleton-row').length,
      meta: document.getElementById('browse-meta').textContent,
      refreshSpinning: document.getElementById('single-refresh').classList.contains('is-spinning')
    }));
    assert.equal(driveLoading.sawEmptyFlash, false, 'Clicking drive must NEVER flash "当前目录为空"');
    assert.ok(driveLoading.text.includes('正在读取「阿里云盘」'), `Unexpected banner text: ${driveLoading.text}`);
    assert.equal(driveLoading.skeletons, 5);
    assert.ok(driveLoading.meta.includes('正在加载'));
    assert.equal(driveLoading.refreshSpinning, true);

    await page.evaluate(() => window.__releaseList());
    await page.waitForSelector('.file-open[title="工作文档"]');

    // 2. Click into non-empty folder "工作文档" -> must show loading animation immediately & NEVER flash empty
    await page.evaluate(() => { window.__sawEmptyFlash = false; });
    await page.click('.file-open[title="工作文档"]');
    await page.waitForSelector('#browse-files .loading-state .loading-spinner');

    const folderLoading = await page.evaluate(() => ({
      sawEmptyFlash: window.__sawEmptyFlash,
      text: document.querySelector('#browse-files .loading-banner')?.textContent || '',
      skeletons: document.querySelectorAll('#browse-files .skeleton-row').length,
      crumbs: document.getElementById('browse-path').textContent
    }));
    assert.equal(folderLoading.sawEmptyFlash, false, 'Entering folder must NEVER flash "当前目录为空"');
    assert.ok(folderLoading.text.includes('正在打开「工作文档」'));
    assert.equal(folderLoading.skeletons, 5);
    assert.ok(folderLoading.crumbs.includes('工作文档'));

    await page.screenshot({ path: path.join(OUT_DIR, '01_list_loading_folder.png') });

    await page.evaluate(() => window.__releaseList());
    await page.waitForSelector('.file-open[title="Q4规划.pdf"]');
    assert.equal(await page.evaluate(() => window.__sawEmptyFlash), false, 'Zero empty flash throughout folder open');

    // 2b. Preview error state & retry recovery: must NOT stay stuck on "正在加载…"!
    await page.evaluate(() => { window.__downloadErrorNext = true; });
    await page.click('.file-open[title="Q4规划.pdf"]');
    await page.click('#inspector .btn-primary');
    await page.waitForSelector('#preview-stage .preview-error .preview-error-msg');
    const previewErrText = await page.locator('#preview-stage .preview-error-msg').textContent();
    assert.ok(previewErrText.includes('HTTP 403'), `Expected preview error detail, got: ${previewErrText}`);
    await page.click('#preview-stage .preview-error .btn-primary');
    await page.waitForSelector('#preview-stage iframe.preview-frame');
    await page.click('#preview-dialog .modal-close');

    // 2c. Direct Link Modal: both browser-direct (Aliyun/115 Open) & header-required (115 Cookie/Baidu)
    let sawWindowPrompt = false;
    page.on('dialog', async d => { sawWindowPrompt = true; await d.dismiss(); });

    // Case A: browser_direct = true -> shows green banner + "新窗口打开", hides curl/aria2 section
    await page.evaluate(() => { window.__linkHeaderMode = false; });
    await page.click('#inspector .ins-qbtn:has-text("直链")');
    await page.waitForSelector('#link-dialog[open]');
    const directState = await page.evaluate(() => ({
      reqUA: window.__lastLinkReq?.user_agent || '',
      url: document.getElementById('link-url-input').value,
      isDirectBanner: document.getElementById('link-mode-banner').classList.contains('is-direct'),
      openBtnHidden: document.getElementById('link-open-btn').hidden,
      extraHidden: document.getElementById('link-headers-section').hidden
    }));
    assert.ok(directState.reqUA.length > 0, 'Must pass browser navigator.userAgent to link op');
    assert.equal(directState.url, 'https://oss.aliyundrive.net/Q4.pdf?sig=ok');
    assert.equal(directState.isDirectBanner, true);
    assert.equal(directState.openBtnHidden, false);
    assert.equal(directState.extraHidden, true);
    await page.click('#link-copy-url');
    await page.waitForFunction(() => document.getElementById('link-copy-url').textContent.includes('已复制'));
    await page.click('#link-dialog .modal-close');

    // Case B: browser_direct = false (115 Cookie) -> shows amber banner, masks Cookie on screen, hides open btn, provides curl & aria2c
    await page.evaluate(() => { window.__linkHeaderMode = true; });
    await page.click('#inspector .ins-qbtn:has-text("直链")');
    await page.waitForSelector('#link-dialog[open]');
    const headerState = await page.evaluate(() => ({
      isHeadersBanner: document.getElementById('link-mode-banner').classList.contains('is-headers'),
      openBtnHidden: document.getElementById('link-open-btn').hidden,
      extraHidden: document.getElementById('link-headers-section').hidden,
      headersText: document.getElementById('link-headers-list').textContent,
      curlDisplay: document.getElementById('link-curl-code').textContent,
      aria2Display: document.getElementById('link-aria2-code').textContent
    }));
    assert.equal(headerState.isHeadersBanner, true);
    assert.equal(headerState.openBtnHidden, true);
    assert.equal(headerState.extraHidden, false);
    assert.ok(!headerState.headersText.includes('secret_token'), 'Cookie secret must be masked on screen');
    assert.ok(!headerState.curlDisplay.includes('secret_token'), 'curl display must mask Cookie secret');
    assert.ok(headerState.curlDisplay.includes('curl -L') && headerState.aria2Display.includes('aria2c'));
    await page.click('#link-copy-curl');
    await page.waitForFunction(() => document.getElementById('link-copy-curl').textContent.includes('已复制'));
    await page.screenshot({ path: path.join(OUT_DIR, '05_direct_link_modal_headers.png') });
    await page.click('#link-dialog .modal-close');
    assert.equal(sawWindowPrompt, false, 'Direct link must NEVER fall back to blocked window.prompt');

    // 3. Switch to Grid view and navigate back to root -> verify grid skeleton cards
    await page.click('#view-grid');
    await page.click('.crumb-btn:has-text("根目录")');
    await page.waitForSelector('#browse-files .loading-state .skeleton-card');
    const gridSkeletonCount = await page.locator('#browse-files .skeleton-card').count();
    assert.equal(gridSkeletonCount, 6);
    await page.screenshot({ path: path.join(OUT_DIR, '02_grid_loading_folder.png') });
    await page.evaluate(() => window.__releaseList());
    await page.waitForSelector('.grid-item .grid-name:has-text("空文件夹")');

    // 4. Enter genuinely empty folder -> loading animation first, THEN "当前目录为空" ONLY after completion
    await page.click('#view-list');
    await page.evaluate(() => { window.__sawEmptyFlash = false; });
    await page.click('.file-open[title="空文件夹"]');
    await page.waitForSelector('#browse-files .loading-state .loading-spinner');
    assert.equal(await page.evaluate(() => window.__sawEmptyFlash), false, 'Empty folder must show spinner while loading');
    await page.evaluate(() => window.__releaseList());
    await page.waitForSelector('#browse-files .empty-state .empty-title');
    assert.equal(await page.locator('#browse-files .empty-title').textContent(), '当前目录为空');

    // 5. Simulate directory load error -> must show error card with Retry, NOT "当前目录为空"
    await page.evaluate(() => { window.__listErrorNext = true; });
    await page.click('#single-refresh');
    await page.waitForSelector('#browse-files .loading-state');
    await page.evaluate(() => window.__releaseList());
    await page.waitForSelector('#browse-files .empty-icon.is-error');
    assert.equal(await page.locator('#browse-files .empty-title').textContent(), '目录加载失败');
    await page.click('#browse-files .btn-primary');
    await page.waitForSelector('#browse-files .loading-state');
    await page.evaluate(() => window.__releaseList());
    await page.waitForSelector('#browse-files .empty-title:has-text("当前目录为空")');

    // 6. Dual-pane transfer mode: selecting drive + clicking folder must show compact loading animation
    await page.click('#transfer-tab');
    await page.selectOption('#left-pane select', '阿里云盘');
    await page.waitForSelector('#left-pane .loading-state.is-compact .loading-spinner');
    assert.equal(await page.locator('#left-pane .empty-title').count(), 0, 'Dual pane must not flash empty while loading');
    await page.screenshot({ path: path.join(OUT_DIR, '03_dual_pane_loading.png') });
    await page.evaluate(() => window.__releaseList());
    await page.waitForSelector('#left-pane .file-open[title="工作文档"]');
    await page.click('#left-pane .file-open[title="工作文档"]');
    await page.waitForSelector('#left-pane .loading-state.is-compact .loading-spinner');
    await page.evaluate(() => window.__releaseList());
    await page.waitForSelector('#left-pane .file-open[title="Q4规划.pdf"]');

    // 7. Mobile 390px check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#browse-tab');
    await page.click('#single-refresh');
    await page.waitForSelector('#browse-files .loading-state');
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(mobileOverflow, false, 'Mobile loading state has zero horizontal overflow');
    await page.screenshot({ path: path.join(OUT_DIR, '04_mobile_loading_folder.png') });
    await page.evaluate(() => window.__releaseList());

    assert.deepEqual(errors, [], `Uncaught errors: ${errors.join('; ')}`);
    await context.close();
    console.log('ALL CLOUD-DRIVE LOADING STATE BROWSER TESTS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
