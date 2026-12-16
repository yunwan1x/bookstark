const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

test('home-local.js strips markdown image syntax and extracts safe thumbnail metadata', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'static/js/home-local.js'), 'utf8');
  const host = {
    URL,
    BookStarkLocal: {
      ready: Promise.resolve(1),
      active: async () => ({ member_id: 1, epoch: 'e1' }),
      read: async (meta) => meta
        ? { member_id: 1 }
        : {
            member_id: 1,
            notes: [
              {
                member_id: 1,
                blog_id: 42,
                blog_type: 'note',
                editor_type: 'markdown',
                blog_title: '![1000109680](/upload-files/note/2026/07/05/178325',
                blog_content: '![1000109680](/upload-files/note/2026/07/05/178325.jpg)\n![1000109681](/upload-files/note/2026/07/05/178326.jpg)',
                create_time: '2026-07-12T08:00:00Z',
                modify_time: '2026-07-12T08:00:00Z',
              },
              {
                member_id: 1,
                blog_id: 43,
                blog_type: 'note',
                editor_type: 'markdown',
                blog_title: '![bad](javascript:alert(1))',
                blog_content: '![bad](javascript:alert(1))\n真实文字内容',
                create_time: '2026-07-12T07:00:00Z',
                modify_time: '2026-07-12T07:00:00Z',
              },
            ],
          },
    },
  };
  host.window = host;
  vm.runInNewContext(src, host);
  const session = await host.BookStarkHomeSource.bind(1);
  const sections = await session.sections({ limit: 10, sort: 'updated' });
  const notes = sections.find(s => s.key === 'notes').items;
  assert.equal(notes.length, 2);
  assert.equal(notes[0].title, '图片笔记');
  assert.equal(notes[0].thumb, '/upload-files/note/2026/07/05/178325.jpg');
  assert.equal(notes[0].image_count, 2);
  assert.equal(notes[1].title, '真实文字内容');
  assert.equal(notes[1].thumb, undefined);
});

test('3D notebook renders safe thumbnails in its index and full images in its reading pane', async () => {
  const note = {
    blog_type: 'note',
    editor_type: 'markdown',
    blog_id: 101,
    blog_title: '![1000109680](/upload-files/note/2026/07/05/178325',
    create_time: '2026-07-12T08:00:00Z',
    has_password: false,
    visibility: 0,
    shared: false,
  };
  const content = '![1000109680](/upload-files/note/2026/07/05/178325.png)\n![xss](javascript:alert(1))\n说明文字\n![第二张](/upload-files/note/2026/07/05/178326.png)';
  const mime = { '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/test.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html lang="zh-CN"><head><link rel="stylesheet" href="/static/css/world.css"></head>
        <link rel="stylesheet" href="/static/css/world-desk.css">
        <body data-member="1"><div id="notice" hidden></div><div id="desk"></div>
        <script src="/static/js/utils.js"></script>
        <script src="/static/js/marked.min.js"></script>
        <script type="module">
          import { createDesk } from '/static/js/world-desk.js';
          createDesk({ root: document.getElementById('desk') }).show('notes');
        </script></body></html>`);
      return;
    }
    if (u.pathname === '/api/blogs') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        code: 0,
        data: [{ ...note, content_preview: content }],
        total: 1,
        total_pages: 1,
      }));
      return;
    }
    if (u.pathname === '/api/blogs/101') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        code: 0,
        data: { ...note, blog_content: content },
      }));
      return;
    }
    if (u.pathname.startsWith('/upload-files/note/')) {
      res.writeHead(200, { 'content-type': 'image/png' });
      res.end(TINY_PNG);
      return;
    }
    const fp = path.join(ROOT, u.pathname.replace(/^\/+/, ''));
    if (!fs.existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/test.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelector('#noteList img.page-thumb')?.naturalWidth > 0);

    const summary = await page.evaluate(() => {
      const thumb = document.querySelector('#noteList .entry img.page-thumb');
      const title = document.querySelector('#noteList .entry b')?.textContent || '';
      const count = document.querySelector('#noteList .entry .page-img-count')?.textContent || '';
      return { thumbSrc: thumb?.getAttribute('src') || '', complete: Boolean(thumb?.complete && thumb?.naturalWidth > 0), title, count };
    });
    assert.equal(summary.thumbSrc, '/upload-files/note/2026/07/05/178325.png');
    assert.equal(summary.complete, true);
    assert.equal(summary.title, '图片笔记');
    assert.equal(summary.count, '2 张');

    await page.click('#noteList .entry');
    await page.waitForSelector('.note-preview img');
    const preview = await page.evaluate(() => ({
      imgs: Array.from(document.querySelectorAll('.note-preview img')).map(i => i.getAttribute('src')),
      texts: Array.from(document.querySelectorAll('.note-preview p')).map(p => p.textContent.trim()),
      rawHtml: document.querySelector('.note-preview').innerHTML,
    }));
    assert.deepEqual(preview.imgs, [
      '/upload-files/note/2026/07/05/178325.png',
      '/upload-files/note/2026/07/05/178326.png',
    ]);
    assert.deepEqual(preview.texts, ['说明文字']);
    assert.ok(!preview.rawHtml.includes('javascript:'), 'Unsafe image URL must never be rendered');
    assert.ok(!preview.rawHtml.includes('!['), 'Raw markdown image syntax must not leak into preview');
    await page.click('[data-action=preview]');
    assert.equal(await page.inputValue('#paperText'), content, 'Switching to edit keeps the original Markdown intact');
  } finally {
    await browser.close();
    server.close();
  }
});
