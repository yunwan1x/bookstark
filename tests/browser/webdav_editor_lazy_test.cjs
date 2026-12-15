'use strict';
require('./repo-root.cjs');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const tick = () => new Promise(resolve => setImmediate(resolve));

async function fixture() {
    const scripts = [], contents = [], pending = [], nodes = new Map();
    const src = '/static/js/codemirror-html.min.js?v=abc12345';
    const node = selector => {
        if (!nodes.has(selector)) nodes.set(selector, {
            style: {}, classList: { toggle() {}, remove() {} },
            addEventListener(type, callback) { this[type] = callback; },
            focus() {}
        });
        return nodes.get(selector);
    };
    const files = ['first.txt', 'second.txt'].map(name => ({ name, type: 'file', mime_type: 'text/plain' }));
    const modal = {
        open(config) { this.config = config; return this; },
        setLoading() {},
        setContent(text) { contents.push(text); },
        showLoadError(error, retry) { this.retry = retry; }
    };
    const ctx = {
        document: {
            currentScript: { dataset: { codemirrorSrc: src } },
            addEventListener() {}, querySelector: node,
            createElement() { return { remove() { this.removed = true; } }; },
            head: { appendChild(script) { scripts.push(script); } }
        },
        location: { search: '' }, URLSearchParams, AbortController, setTimeout, clearTimeout,
        addEventListener() {}, requestAnimationFrame() {}, BookStarkCodeEditorModal: modal,
        csrfFetch(url, { signal }) {
            const ok = data => ({ ok: true, json: async () => ({ code: 0, data }) });
            if (url.includes('/files/content?')) return new Promise(resolve => {
                pending.push({ signal, reply: content => resolve(ok({ content })) });
            });
            return Promise.resolve(ok(url.endsWith('/profile') ? { usage: {} } : files));
        }
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync('static/js/webdav.js', 'utf8'), ctx);
    await tick();
    function edit(index) {
        const row = { querySelector() { return { textContent: files[index].name }; } };
        const target = { closest: sel => sel === '.dav-file-row' ? row : sel === '[data-action]' ? { dataset: { action: 'edit' } } : null };
        node('#davFileList').click({ target });
    }
    return { ctx, scripts, pending, edit, contents, modal, src };
}

test('WebDAV: no initial CodeMirror download; closing and reopening shares the engine, not file contents', async () => {
    const html = fs.readFileSync('templates/webdav.html', 'utf8');
    assert.doesNotMatch(html, /<script\s+src="\/static\/js\/codemirror-html/);
    assert.match(html, /data-codemirror-src="\/static\/js\/codemirror-html\.min\.js\?v=\{\{assetVer /);
    const { ctx, scripts, pending, edit, contents, modal, src } = await fixture();
    assert.equal(scripts.length, 0);
    edit(0);
    assert.equal(scripts[0].src, src);
    modal.config.onClose();
    assert.equal(pending[0].signal.aborted, true);
    edit(1);
    pending[1].reply('current');
    pending[0].reply('stale');
    await tick();
    assert.deepEqual(contents, []);
    assert.equal(scripts.length, 1);
    ctx.CMHtml = {};
    scripts[0].onload();
    await tick();
    assert.deepEqual(contents, ['current']);
});

test('WebDAV: a failed engine load aborts the read and retry fetches a fresh script', async () => {
    const { ctx, scripts, pending, edit, contents, modal } = await fixture();
    edit(0);
    scripts[0].onerror();
    await tick();
    assert.equal(scripts[0].removed, true);
    assert.equal(pending[0].signal.aborted, true);
    modal.retry();
    assert.equal(scripts.length, 2);
    ctx.CMHtml = {};
    scripts[1].onload();
    pending[1].reply('retried');
    await tick();
    assert.deepEqual(contents, ['retried']);
});
