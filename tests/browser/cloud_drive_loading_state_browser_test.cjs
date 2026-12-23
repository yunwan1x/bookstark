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
      window.__requests = [];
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
        if (['list', 'search', 'about'].includes(req.op)) window.__requests.push([req.op, req.name, req.path]);

        if (req.op === 'load') {
          return setTimeout(() => cb(JSON.stringify([{ name: '阿里云盘', type: 'alipan', supported: true }, { name: '备份盘', type: 'onedrive', supported: true }]), null), 10);
        }
        if (req.op === 'persist') {
          return setTimeout(() => cb(JSON.stringify('[alipan]\ntype = alipan\n'), null), 5);
        }
        if (req.op === 'about') {
          return setTimeout(() => cb(JSON.stringify({ used: 320 * 1024 ** 3, total: 1024 * 1024 ** 3 }), null), 10);
        }
        if (req.op === 'search') {
          window.__lastSearch = req;
          return cb(JSON.stringify({ items: req.query ? [] : fsTree[''] }), null);
        }
        if (req.op === 'copy') {
          window.__copy = req;
          return cb('null', null);
        }
        if (req.op === 'list') {
          if (req.path === '已删除') return cb(null, '目录已删除');
          if (req.name === '备份盘') return cb('[]', null);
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
        cb(JSON.stringify({}), null);
      };
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.drive-btn');

    const requests = () => page.evaluate(() => window.__requests.filter(([op]) => op !== 'about'));
    const restart = async () => {
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('.drive-btn');
    };
    const seed = data => page.evaluate(value => localStorage.setItem('cloud-drive.last-folder.v1', value), data);
    const firstDrive = [['list', '阿里云盘', '']];
    assert.deepEqual(await requests(), firstDrive);
    assert.equal(await page.inputValue('#search-drive'), '阿里云盘');
    await page.click('.file-open[title="工作文档"]');
    await page.waitForSelector('.file-open[title="Q4规划.pdf"]');
    await page.click('#all-drives-nav button');
    await page.waitForSelector('#browse-files .source-cell');
    assert.equal((await requests()).at(-1)[0], 'search');
    await restart();
    assert.deepEqual(await requests(), [['list', '阿里云盘', '工作文档']]);
    assert.equal(await page.textContent('#browse-title'), '工作文档');
    await page.click('.drive-btn:has-text("备份盘")');
    await page.waitForSelector('#browse-files .empty-title');
    await restart();
    assert.deepEqual(await requests(), [['list', '备份盘', '']]);
    await seed(JSON.stringify({ remote: '阿里云盘', type: 'alipan', path: '已删除' }));
    await restart();
    assert.deepEqual(await requests(), [['list', '阿里云盘', '已删除'], ...firstDrive]);
    await restart();
    assert.deepEqual(await requests(), firstDrive);
    for (const bad of ['{', JSON.stringify({ remote: '已移除', type: 'alipan', path: '文档' }),
                       JSON.stringify({ remote: '备份盘', type: 'sftp', path: '文档' })]) {
      await seed(bad);
      await restart();
      assert.deepEqual(await requests(), firstDrive);
    }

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

    // More and right-click should never open a second surface behind the menu.
    const menu = page.locator('#context-menu');
    const inspector = page.locator('#inspector');
    const file = page.locator('.file-open[title="会议纪要.md"]');
    const more = page.getByRole('button', { name: '更多操作 会议纪要.md' });
    const checkbox = page.getByRole('checkbox', { name: '选择 会议纪要.md' });
    await checkbox.check();
    await file.click();
    assert.ok(await inspector.isHidden());
    await more.click();
    assert.ok(await menu.isVisible());
    assert.ok(await inspector.isHidden());
    await menu.getByText('详情', { exact: true }).click();
    assert.ok(await menu.isHidden());
    assert.ok(await inspector.isVisible());
    await page.locator('tr[data-item-key]').filter({ hasText: '工作文档' }).click({ button: 'right' });
    assert.ok(await menu.isVisible());
    assert.ok(await inspector.isHidden());
    await page.keyboard.press('F2');
    assert.equal(await page.inputValue('#rename-input'), '工作文档');
    await page.keyboard.press('Escape');
    assert.ok(await checkbox.isChecked());
    await checkbox.uncheck();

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
    await page.dblclick('.file-open[title="Q4规划.pdf"]');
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
    await page.getByRole('button', { name: '更多操作 Q4规划.pdf' }).click();
    await menu.getByText('详情', { exact: true }).click();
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
    await page.click('.crumb-btn:has-text("阿里云盘")');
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
    assert.equal(await page.inputValue('#left-pane select'), '阿里云盘');
    await page.click('#left-pane [title="上级"]');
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
    await page.click('.crumb-btn:has-text("阿里云盘")');
    await page.waitForSelector('#browse-files .loading-state');
    const mobileLoading = await page.evaluate(() => {
      const dock = document.querySelector('.status-dock');
      const dockVisible = dock && getComputedStyle(dock).display !== 'none' && !dock.hidden;
      const cancelBtn = document.querySelector('#browse-files .loading-banner .loading-cancel');
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        dockVisible: !!dockVisible,
        hasInlineCancel: !!cancelBtn && getComputedStyle(cancelBtn).display !== 'none'
      };
    });
    assert.equal(mobileLoading.overflow, false, 'Mobile loading state has zero horizontal overflow');
    assert.equal(mobileLoading.dockVisible, false, 'Mobile folder loading must not show duplicate bottom status dock');
    assert.equal(mobileLoading.hasInlineCancel, true, 'Folder loading banner must provide inline cancel button');
    await page.screenshot({ path: path.join(OUT_DIR, '04_mobile_loading_folder.png') });
    await page.evaluate(() => window.__releaseList());

    await page.waitForSelector('.file-open[title="工作文档"]');
    await page.click('#tools-toggle');
    for (const view of ['list', 'grid']) {
      await page.click('#view-' + view);
      await more.click();
      assert.ok(await menu.isVisible());
      assert.ok(await inspector.isHidden());
      await page.locator('#sheet-backdrop').click({ position: { x: 5, y: 5 } });
      assert.ok(await menu.isHidden());
      assert.ok(await inspector.isHidden());
      assert.ok(await page.locator('#sheet-backdrop').isHidden());
    }

    // Long press selects without preview, even when the click is synthesized on release.
    await page.click('#view-list');
    await page.click('#tools-toggle');
    const box = await file.boundingBox();
    await page.mouse.move(box.x + 15, box.y + 12);
    await page.mouse.down();
    await page.waitForTimeout(550);
    await page.mouse.up();
    assert.equal(await page.textContent('#selected-total'), '已选 1 项');
    assert.ok(await page.isHidden('#preview-dialog'));
    assert.ok(await page.isHidden('#mobile-nav'));
    assert.equal(await page.locator('#batch-bar button:visible').count(), 4);
    await page.click('#select-all');
    assert.equal(await page.textContent('#selected-total'), '已选 3 项');
    await page.click('#select-cancel');
    await file.click();
    await page.waitForSelector('#preview-dialog[open]');
    const mobilePreviewLayout = await page.evaluate(() => {
      const titleRect = document.querySelector('#preview-dialog .preview-title-wrap').getBoundingClientRect();
      const closeRect = document.querySelector('#preview-dialog .preview-head > .modal-close').getBoundingClientRect();
      const btns = [...document.querySelectorAll('#preview-dialog .preview-head-actions button')].filter(b => !b.hidden && getComputedStyle(b).display !== 'none');
      const tops = btns.map(b => b.getBoundingClientRect().top);
      return {
        closeTopAligned: Math.abs(closeRect.top - titleRect.top) < 16,
        actionsSingleRow: Math.max(...tops) - Math.min(...tops) < 8,
        overflow: document.documentElement.scrollWidth > window.innerWidth
      };
    });
    assert.equal(mobilePreviewLayout.closeTopAligned, true, 'Mobile preview close button must stay on the title row');
    assert.equal(mobilePreviewLayout.actionsSingleRow, true, 'Mobile preview action buttons must stay on a single row');
    assert.equal(mobilePreviewLayout.overflow, false, 'Mobile preview dialog must not cause horizontal overflow');
    await page.click('#preview-dialog .modal-close');
    await page.click('#mobile-nav [data-page="drives"]');
    assert.ok(await page.isVisible('#add'));
    await page.click('#mobile-nav [data-page="browse"]');
    await page.click('#create');
    assert.equal(await page.locator('#create-menu button:visible').count(), 3);
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#create-menu'));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => { window.__holdList = false; });
    await checkbox.check();
    await page.fill('#query', '不存在');
    await page.press('#query', 'Enter');
    await page.waitForSelector('#browse-files .empty-state');
    assert.ok(await page.isHidden('#batch-bar'));
    await page.click('#single-refresh');
    await page.waitForSelector('#browse-files .empty-state');
    assert.deepEqual(await page.evaluate(() => [window.__lastSearch.query, window.__lastSearch.name]), ['不存在', '阿里云盘']);
    await page.click('#browse-back');
    await checkbox.check();
    await page.click('#batch-copy');
    await page.waitForSelector('#transfer-status:has-text("请选择其他目录")');
    assert.ok(await page.isDisabled('#transfer-confirm'));
    await page.keyboard.press('Escape');

    // The dual pane inherits the current folder and checks the destination before dispatch.
    await page.click('#transfer-tab');
    await page.selectOption('#right-pane select', '阿里云盘');
    await page.waitForSelector('#right-pane .file-open');
    assert.ok(await page.isDisabled('#copy'));
    await page.getByRole('checkbox', { name: '选择 工作文档', exact: true }).check();
    await page.click('#right-pane .file-open[title="工作文档"]');
    await page.waitForSelector('#right-pane .file-open[title="Q4规划.pdf"]');
    assert.ok(await page.isDisabled('#copy'));
    assert.match(await page.textContent('#copy-count'), /子目录/);
    await page.selectOption('#right-pane select', '备份盘');
    await page.waitForSelector('#copy:enabled');
    await page.click('#swap');
    assert.equal(await page.inputValue('#left-pane select'), '备份盘');
    assert.ok(await page.isDisabled('#copy'));
    await page.click('#swap');
    await page.dragAndDrop('#left-pane .file-open[title="工作文档"]', '#right-pane .drop-hint');
    await page.waitForFunction(() => window.__copy?.dir);
    assert.deepEqual(await page.evaluate(() => [window.__copy.path, window.__copy.target]), ['工作文档', '备份盘']);
    await page.waitForSelector('#job-count');
    await page.click('#jobs-toggle');
    assert.match(await page.textContent('#job-list'), /阿里云盘 → 备份盘/);
    await page.click('#jobs-close');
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
