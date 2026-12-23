// End-to-end Playwright QA test against the built offline tool package.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ARTIFACTS = path.resolve(__dirname, '../../../../artifacts/handwrite');
const PKG_DIR = process.env.HANDWRITE_PACKAGE || path.join(ARTIFACTS, 'package');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(rootDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function waitForRenderIdle(page, prevSrc = null) {
  await page.waitForFunction((oldSrc) => {
    const sp = document.getElementById('spinner');
    const img = document.getElementById('pageImg');
    const btn = document.getElementById('btnExportMain');
    const ready = sp && sp.classList.contains('hidden') && img && img.src.startsWith('blob:') && btn && !btn.disabled;
    if (!ready) return false;
    return oldSrc ? img.src !== oldSrc : true;
  }, prevSrc, { timeout: 25000 });
}

// Minimal valid .docx binary (ZIP STORE with word/document.xml containing heading, paragraph, OMML fraction)
function buildSampleDocxBuffer() {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>Word 导入测试标题</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>已知样本公式 </w:t></w:r>
      <m:oMath>
        <m:f><m:num><m:r><m:t>a+b</m:t></m:r></m:num><m:den><m:r><m:t>2</m:t></m:r></m:den></m:f>
      </m:oMath>
      <w:r><w:t> 与生僻字龘。</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`;

  // Simple ZIP STORE writer
  const nameBytes = Buffer.from('word/document.xml', 'utf8');
  const data = Buffer.from(xml, 'utf8');
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[i] = c >>> 0;
  }
  let crc = 0xFFFFFFFF;
  for (const b of data) crc = crcTable[(crc ^ b) & 0xFF] ^ (crc >>> 8);
  crc = (crc ^ 0xFFFFFFFF) >>> 0;

  const lh = Buffer.alloc(30 + nameBytes.length);
  lh.writeUInt32LE(0x04034b50, 0);
  lh.writeUInt16LE(20, 4);
  lh.writeUInt16LE(0, 8);
  lh.writeUInt32LE(crc, 14);
  lh.writeUInt32LE(data.length, 18);
  lh.writeUInt32LE(data.length, 22);
  lh.writeUInt16LE(nameBytes.length, 26);
  nameBytes.copy(lh, 30);

  const cdOffset = lh.length + data.length;
  const ch = Buffer.alloc(46 + nameBytes.length);
  ch.writeUInt32LE(0x02014b50, 0);
  ch.writeUInt16LE(20, 4);
  ch.writeUInt16LE(20, 6);
  ch.writeUInt32LE(crc, 16);
  ch.writeUInt32LE(data.length, 20);
  ch.writeUInt32LE(data.length, 24);
  ch.writeUInt16LE(nameBytes.length, 28);
  ch.writeUInt32LE(0, 42);
  nameBytes.copy(ch, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(ch.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return Buffer.concat([lh, data, ch, eocd]);
}

// Minimal valid PDF with selectable ASCII text for offline pdf.js extraction test
function buildSamplePdfBuffer() {
  const stream = 'BT /F1 14 Tf 72 720 Td (Hello Offline PDF Extraction) Tj ET';
  const parts = [
    '%PDF-1.4\n',
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];
  const offsets = [0];
  let out = parts[0];
  for (let i = 1; i < parts.length; i++) {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += parts[i];
  }
  const xrefPos = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

test('desktop E2E: render, controls, docx/pdf/txt import, missing char, exports, i18n, BookStark bridge', async (t) => {
  const { server, baseUrl } = await startStaticServer(PKG_DIR);
  t.after(() => server.close());

  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    acceptDownloads: true,
    locale: 'zh-CN',
  });
  const page = await context.newPage();

  const errors = [];
  const externalRequests = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('request', (req) => {
    const u = req.url();
    if (!u.startsWith(baseUrl) && !u.startsWith('blob:') && !u.startsWith('data:')) {
      externalRequests.push(u);
    }
  });

  // Inject mock BookStark.files bridge to test workspace save flow
  await page.addInitScript(() => {
    window.__savedFiles = [];
    window.BookStark = {
      files: {
        async write(p, bytes) {
          window.__savedFiles.push({ path: p, size: bytes.byteLength || bytes.length });
        },
      },
    };
  });

  await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  await waitForRenderIdle(page);

  // Verify real rendered page dimensions
  const naturalSize = await page.evaluate(() => {
    const img = document.getElementById('pageImg');
    return { w: img.naturalWidth, h: img.naturalHeight };
  });
  assert.ok(naturalSize.w >= 900 && naturalSize.h >= 1200, `Unexpected preview image size: ${JSON.stringify(naturalSize)}`);

  // Screenshot 1: Desktop preview state
  await page.screenshot({ path: path.join(ARTIFACTS, 'qa-desktop-preview.png') });

  // Switch paper to dotted, ink to red, level to 5, Chinese font to ZhiMangXing
  const firstSrc = await page.getAttribute('#pageImg', 'src');
  await page.click('[data-paper="dotted"]');
  await page.click('[data-zh-font="ZhiMangXing.ttf"]');
  await page.click('[data-ink="red"]');
  await page.locator('#levelRange').fill('5');
  await page.locator('#levelRange').dispatchEvent('input');
  await waitForRenderIdle(page, firstSrc);
  const secondSrc = await page.getAttribute('#pageImg', 'src');
  assert.notEqual(secondSrc, firstSrc, 'Changing style should produce a fresh rendered page');

  // Switch back to standard lined + blue + LongCang for clean editor/export screenshots
  await page.click('[data-paper="lined"]');
  await page.click('[data-zh-font="LongCang.ttf"]');
  await page.click('[data-ink="blue"]');
  await page.locator('#levelRange').fill('4');
  await page.locator('#levelRange').dispatchEvent('input');
  await waitForRenderIdle(page, secondSrc);

  // Test DOCX import with OMML formula & rare char '龘'
  const beforeDocxSrc = await page.getAttribute('#pageImg', 'src');
  const docxPath = '/tmp/hw_test_sample.docx';
  fs.writeFileSync(docxPath, buildSampleDocxBuffer());
  await page.setInputFiles('#fileInput', docxPath);
  await waitForRenderIdle(page, beforeDocxSrc);
  const importedText = await page.inputValue('#textInput');
  assert.match(importedText, /# Word 导入测试标题/);
  assert.match(importedText, /\\frac\{a\+b\}\{2\}/);
  assert.match(importedText, /龘/);

  // Missing-char warning should be visible for '龘'
  await page.waitForSelector('#missingPreviewBanner:not(.hidden)');
  await page.click('#btnLocateMissingPreview');
  // Clicking locate switches to editor and selects '龘'
  await page.waitForSelector('#viewEditor:not(.hidden)');
  const selected = await page.evaluate(() => {
    const ta = document.getElementById('textInput');
    return ta.value.slice(ta.selectionStart, ta.selectionEnd);
  });
  assert.equal(selected, '龘');

  // Test formula toolbar insertion & capture desktop editor + open export menu screenshot
  const beforeSampleSrc = await page.getAttribute('#pageImg', 'src');
  await page.click('#btnLoadSampleEditor');
  await waitForRenderIdle(page, beforeSampleSrc);
  await page.click('#tabEditor');
  await page.click('#btnExportMenu');
  await page.waitForSelector('#exportMenu:not(.hidden)');
  await page.screenshot({ path: path.join(ARTIFACTS, 'qa-desktop-editor.png') });

  // Test BookStark.files save
  await page.click('[data-export="bookstark"]');
  await page.waitForFunction(() => window.__savedFiles.length === 1);
  const saved = await page.evaluate(() => window.__savedFiles[0]);
  assert.match(saved.path, /^handwrite\/.*\.pdf$/);
  assert.ok(saved.size > 10000, `Saved PDF too small: ${saved.size}`);

  // Test PDF download
  const [pdfDl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#btnExportMain'),
  ]);
  const pdfFile = await pdfDl.path();
  const pdfHead = fs.readFileSync(pdfFile).subarray(0, 8).toString('latin1');
  assert.ok(pdfHead.startsWith('%PDF-1.4'), `Expected PDF header, got ${pdfHead}`);

  // Test PNG download
  await page.click('#btnExportMenu');
  const [pngDl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('[data-export="png"]'),
  ]);
  const pngFile = await pngDl.path();
  const pngHead = fs.readFileSync(pngFile).subarray(0, 4);
  assert.deepEqual([...pngHead], [0x89, 0x50, 0x4E, 0x47]);

  // Test ZIP download
  await page.click('#btnExportMenu');
  const [zipDl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('[data-export="zip"]'),
  ]);
  const zipFile = await zipDl.path();
  const zipHead = fs.readFileSync(zipFile).subarray(0, 4);
  assert.deepEqual([...zipHead], [0x50, 0x4B, 0x03, 0x04]);

  // Test PDF import via offline pdf.js
  const beforePdfSrc = await page.getAttribute('#pageImg', 'src');
  const pdfInPath = '/tmp/hw_test_sample.pdf';
  fs.writeFileSync(pdfInPath, buildSamplePdfBuffer());
  await page.setInputFiles('#fileInput', pdfInPath);
  await waitForRenderIdle(page, beforePdfSrc);
  const pdfExtracted = await page.inputValue('#textInput');
  assert.match(pdfExtracted, /Hello Offline PDF Extraction/);

  // Test bilingual EN switch
  await page.click('#btnLang');
  assert.equal(await page.textContent('.brand-title'), 'Handwrite Studio');
  await page.click('#btnLang');
  assert.equal(await page.textContent('.brand-title'), '手写工坊');

  assert.deepEqual(externalRequests, [], `Tool must be 100% offline, saw: ${externalRequests}`);
  assert.deepEqual(errors, [], `Unexpected console/page errors: ${errors.join('; ')}`);
});

test('mobile E2E (390x844): preview layout and bottom sheet interaction', async (t) => {
  const { server, baseUrl } = await startStaticServer(PKG_DIR);
  t.after(() => server.close());

  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: 'zh-CN',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  await waitForRenderIdle(page);

  // Ensure no horizontal overflow on 390px phone
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `Horizontal overflow detected on mobile: ${overflow}px`);

  await page.screenshot({ path: path.join(ARTIFACTS, 'qa-mobile-preview.png') });

  // Open mobile bottom sheet & switch tabs
  await page.click('#btnOpenSheet');
  await page.waitForSelector('#controlPanel.is-sheet-open');
  await page.click('[data-stab="advanced"]');
  await page.waitForTimeout(260); // wait for sheet slide-up transition
  await page.screenshot({ path: path.join(ARTIFACTS, 'qa-mobile-sheet.png') });

  // Apply & close
  await page.click('#btnApplySheet');
  await page.waitForSelector('#controlPanel:not(.is-sheet-open)');
  await waitForRenderIdle(page);

  assert.deepEqual(errors, []);
});

test('v2.0 E2E: My Font Studio screen pad, photo auto-slice, TTF export, BookStark sync & preview linkage', async (t) => {
  const { server, baseUrl } = await startStaticServer(PKG_DIR);
  t.after(() => server.close());

  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  t.after(() => browser.close());

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    acceptDownloads: true,
    locale: 'zh-CN',
  });
  const page = await context.newPage();
  const errors = [];
  const externalRequests = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('request', (req) => {
    const u = req.url();
    if (!u.startsWith(baseUrl) && !u.startsWith('blob:') && !u.startsWith('data:')) externalRequests.push(u);
  });

  await page.addInitScript(() => {
    window.__savedFiles = [];
    window.BookStark = {
      files: {
        async write(p, bytes) {
          window.__savedFiles.push({ path: p, size: bytes.byteLength || bytes.length });
        },
        async read() { throw new Error('not_found'); },
      },
    };
  });

  await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  await waitForRenderIdle(page);

  // Open Tab 3: My Font Studio
  await page.click('#tabStudio');
  await page.waitForSelector('#viewStudio:not(.hidden)');

  // Draw strokes on Tianzige canvas for 2 characters and save
  async function drawStrokeAndSave() {
    const box = await page.locator('#padCanvas').boundingBox();
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.3, { steps: 6 });
    await page.mouse.up();

    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.48, box.y + box.height * 0.8, { steps: 8 });
    await page.mouse.up();

    await page.mouse.move(box.x + box.width * 0.28, box.y + box.height * 0.62);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.65, { steps: 6 });
    await page.mouse.up();
  }

  await drawStrokeAndSave();
  await page.click('#btnPadSaveNext');
  await page.waitForTimeout(150);
  await drawStrokeAndSave();
  // Capture Screenshot: Screen Handwriting Collector Studio (with active drawn strokes on pad + saved glyphs in grid)
  await page.screenshot({ path: path.join(ARTIFACTS, 'qa-v2-font-studio.png') });
  await page.click('#btnPadSaveNext');
  await page.waitForTimeout(150);

  // Verify TTF export produces valid TrueType sfnt binary
  await page.click('#btnStudioMoreMenu');
  await page.waitForSelector('#studioMoreMenu:not(.hidden)');
  const [ttfDl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#btnStudioExportTtf'),
  ]);
  const ttfBytes = fs.readFileSync(await ttfDl.path());
  const sfntTag = String.fromCharCode(...ttfBytes.subarray(0, 4));
  assert.ok(sfntTag === 'OTTO' || (ttfBytes[0] === 0 && ttfBytes[1] === 1 && ttfBytes[2] === 0 && ttfBytes[3] === 0), `Unexpected font header: ${sfntTag}`);

  // Verify BookStark WebDAV font sync
  await page.click('#btnStudioMoreMenu');
  await page.waitForSelector('#studioMoreMenu:not(.hidden)');
  await page.click('#btnStudioSyncBookStark');
  await page.waitForFunction(() => window.__savedFiles.some((f) => f.path.endsWith('my-handwriting.ttf')));

  // Switch to Channel B: Photo Template & Auto-Slice
  await page.click('#studioPadMode [data-studio-channel="scan"]');
  await page.waitForSelector('#studioScanMode:not(.hidden)');

  // Test downloadable A4 Template PDF
  const [tplDl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#btnDownloadTemplatePdf'),
  ]);
  const tplHead = fs.readFileSync(await tplDl.path()).subarray(0, 8).toString('latin1');
  assert.ok(tplHead.startsWith('%PDF-1.4'), 'Template export should be valid PDF');

  // Load simulated tilted photographed A4 template & verify auto corner detection + slicing
  await page.click('#btnLoadDemoScan');
  await page.waitForSelector('#scanOverlayCanvas:not(.hidden)');
  await page.waitForSelector('#scanExtractGrid .ext-card');
  const okText = await page.textContent('#scanStatOk');
  const okCount = parseInt(okText.split('/')[0], 10);
  assert.ok(okCount >= 35, `Expected >= 35 extracted glyphs from simulated tilted photo, got ${okText}`);

  // Capture Screenshot: Channel B Photo Scan & Extraction Review
  await page.screenshot({ path: path.join(ARTIFACTS, 'qa-v2-scan-template.png') });

  // Regression 1: "Export Page .ttf" must be strictly read-only (never overwrite localStorage font store)
  const storeSnapshotBeforePageExport = await page.evaluate(() => localStorage.getItem('bookstark.handwrite.myfont.v2'));
  const [pageTtfDl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#btnScanExportPageTtf'),
  ]);
  const pageTtfBytes = fs.readFileSync(await pageTtfDl.path());
  const pageSfnt = String.fromCharCode(...pageTtfBytes.subarray(0, 4));
  assert.ok(pageSfnt === 'OTTO' || (pageTtfBytes[0] === 0 && pageTtfBytes[1] === 1), `Expected valid page TTF, got ${pageSfnt}`);
  const storeSnapshotAfterPageExport = await page.evaluate(() => localStorage.getItem('bookstark.handwrite.myfont.v2'));
  assert.equal(
    storeSnapshotAfterPageExport,
    storeSnapshotBeforePageExport,
    'Exporting current scanned page .ttf must NOT mutate or overwrite localStorage font store'
  );

  // Regression 2: Turning to page 2 must NOT reuse page 1 photo or extracted glyphs
  await page.click('#btnScanNextPage');
  await page.waitForSelector('#scanEmptyHint:not(.hidden)');
  assert.equal(await page.locator('#scanOverlayCanvas').isHidden(), true, 'Page 2 without photo must hide previous canvas');
  assert.equal(await page.locator('#scanExtractGrid .ext-card').count(), 0, 'Page 2 without photo must clear extracted grid');
  assert.equal(await page.locator('#btnScanCommitAll').isDisabled(), true, 'Commit button must be disabled on empty page 2');
  assert.equal(await page.locator('#btnScanExportPageTtf').isDisabled(), true, 'Export page button must be disabled on empty page 2');

  // Turning back to page 1 restores page 1's cached photo session cleanly
  await page.click('#btnScanPrevPage');
  await page.waitForSelector('#scanOverlayCanvas:not(.hidden)');
  assert.ok((await page.locator('#scanExtractGrid .ext-card').count()) >= 12);

  // Commit all sliced glyphs into My Font & jump to Preview
  const prevImgSrc = await page.getAttribute('#pageImg', 'src');
  await page.click('#btnScanCommitAll');
  await page.waitForSelector('#viewPreview:not(.hidden)');
  await waitForRenderIdle(page, prevImgSrc);

  // Verify Preview Linkage Hero Card & Top Active My Font Pill
  await page.waitForSelector('#myHandActive:not(.hidden)');
  await page.waitForSelector('#activeMyFontPill:not(.hidden)');
  const covPct = await page.textContent('#mhCovPct');
  assert.ok(parseInt(covPct, 10) >= 20, `Expected doc coverage >= 20%, got ${covPct}`);

  // Capture Screenshot: Preview Linkage with Active Personal Font
  await page.screenshot({ path: path.join(ARTIFACTS, 'qa-v2-preview-linkage.png') });

  // Test Compare Built-in toggle
  const withCustomSrc = await page.getAttribute('#pageImg', 'src');
  await page.click('#btnCompareBuiltIn');
  await waitForRenderIdle(page, withCustomSrc);

  // Mobile 390px Studio layout check
  const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'zh-CN' });
  const mPage = await mCtx.newPage();
  mPage.on('pageerror', (err) => errors.push(`mobile pageerror: ${err.message}`));
  await mPage.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  await waitForRenderIdle(mPage);
  await mPage.click('.mobile-seg [data-view="studio"]');
  await mPage.waitForSelector('#viewStudio:not(.hidden)');
  await mPage.waitForTimeout(200);
  const mOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mOverflow <= 1, `Mobile studio horizontal overflow: ${mOverflow}px`);
  await mPage.screenshot({ path: path.join(ARTIFACTS, 'qa-v2-mobile-studio.png') });
  await mCtx.close();

  assert.deepEqual(externalRequests, [], `Must stay 100% offline, saw: ${externalRequests}`);
  assert.deepEqual(errors, [], `Errors: ${errors.join('; ')}`);
});
