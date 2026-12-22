'use strict';
require('./repo-root.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const script = process.env.WEBDAV_SCRIPT || 'static/js/webdav.js';
const source = fs.readFileSync(script, 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
const inputFile = (name, id = name) => Object.freeze({
    name, id, size: 5, type: 'text/plain',
    slice: () => ({ arrayBuffer: async () => new Uint8Array([1, 2, 3, 4, 5]).buffer })
});

async function fixture({ fingerprint = false, checkAction = 'upload', initialPath = 'Alpha' } = {}) {
    const nodes = new Map(), calls = [], toasts = [], hashes = [], holds = [];
    const files = new Map([
        ['', new Map([['Alpha', { name: 'Alpha', type: 'dir' }], ['Beta', { name: 'Beta', type: 'dir' }]])],
        ['Alpha', new Map([['alpha-existing.txt', { name: 'alpha-existing.txt', type: 'file' }], ['Archive', { name: 'Archive', type: 'dir' }]])],
        ['Alpha/Archive', new Map([['archive-only.txt', { name: 'archive-only.txt', type: 'file' }]])],
        ['Beta', new Map([['beta-existing.txt', { name: 'beta-existing.txt', type: 'file' }]])]
    ]);
    const node = (selector) => {
        if (nodes.has(selector)) return nodes.get(selector);
        const listeners = new Map();
        let label = '';
        const el = {
            hidden: false, dataset: {}, style: {}, innerHTML: '',
            classList: { add() {}, remove() {}, toggle() {} },
            addEventListener(event, cb) { listeners.set(event, cb); },
            get textContent() { return label; },
            set textContent(v) { label = String(v); if (selector === '#davToast') toasts.push(label); },
            fire(event, detail) { return listeners.get(event)?.call(this, detail); },
            click() { return this.fire('click', {}); }
        };
        nodes.set(selector, el);
        return el;
    };
    class FormData {
        constructor() { this.values = new Map(); }
        append(key, value, filename) { this.values.set(key, { value, filename }); }
    }
    class Worker {
        postMessage({ file }) { hashes.push({ file, worker: this }); }
        terminate() {}
    }
    function reply(req, failure) {
        if (!failure && req.kind === 'list' && !files.has(req.path)) {
            failure = { status: 404, message: 'Synthetic folder not found' };
        }
        const status = failure ? failure.status || 503 : 200;
        let data = {};
        if (!failure && req.kind === 'list') {
            data = [...files.get(req.path).values()];
        } else if (!failure && req.kind === 'profile') {
            data = { endpoint: '/dav', usage: {}, has_app_password: false };
        } else if (!failure && req.kind === 'check') {
            data = checkAction === 'prove'
                ? { action: 'prove', chunk_indices: [0], chunk_size: 5, nonce: '00', token: 'test-proof-token' }
                : { action: checkAction };
        } else if (!failure && req.kind === 'multipart') {
            files.get(req.dir).set(req.name, { name: req.name, type: 'file', size: 5, id: req.id });
        }
        return { ok: !failure, status, json: async () => failure
            ? { code: 1, message: failure.message || '受控网络错误' }
            : { code: 0, data } };
    }
    function hold(kind, match = () => true) {
        const gate = { kind, match, request: null, release: null };
        holds.push(gate);
        return gate;
    }
    async function csrfFetch(path, options = {}) {
        const url = new URL(path, 'https://example.invalid');
        let call;
        if (url.pathname === '/api/webdav/profile') {
            call = { kind: 'profile' };
        } else if (url.pathname === '/api/webdav/files' && (options.method || 'GET') === 'GET') {
            call = { kind: 'list', path: url.searchParams.get('path') };
        } else if (url.pathname === '/api/webdav/files/upload/check') {
            call = { kind: 'check', body: JSON.parse(options.body) };
        } else if (url.pathname === '/api/webdav/files/upload/prove') {
            call = { kind: 'prove', body: JSON.parse(options.body) };
        } else if (url.pathname === '/api/webdav/files/upload') {
            assert.equal(options.method, 'POST');
            const { value: file, filename } = options.body.values.get('file');
            call = { kind: 'multipart', dir: options.body.values.get('path').value, name: filename, id: file.id };
        } else {
            throw new Error('Unexpected synthetic request ' + url.pathname);
        }
        calls.push(call);
        const gate = holds.find(item => !item.request && item.kind === call.kind && item.match(call));
        if (!gate) return reply(call);
        gate.request = call;
        return new Promise(resolve => {
            gate.release = failure => resolve(reply(call, failure));
        });
    }
    const context = {
        URLSearchParams, FormData, Uint8Array,
        location: { search: '?path=' + encodeURIComponent(initialPath) },
        document: { currentScript: { dataset: {} }, querySelector: node, addEventListener() {} },
        csrfFetch, addEventListener() {}, requestAnimationFrame() {},
        setTimeout() { return 1; }, clearTimeout() {}
    };
    if (fingerprint) {
        context.Worker = Worker;
        // A deterministic platform double; this test exercises routing, not hashing.
        context.crypto = { subtle: { async digest() { return new Uint8Array(32).buffer; } } };
    }
    context.window = context;
    vm.runInNewContext(source, context, { filename: script });
    await tick();

    function crumb(path) {
        assert.ok(node('#davBreadcrumbs').innerHTML.includes('data-path="' + path + '"'));
        node('#davBreadcrumbs').fire('click', { target: { closest: () => ({ dataset: { path } }) } });
    }
    async function clickFolder(name) {
        assert.ok(node('#davFileList').innerHTML.includes('data-open>' + name + '</button>'));
        const button = { textContent: name };
        const row = { querySelector: () => button };
        const target = { closest: s => s === '.dav-file-row' ? row : s === '[data-open]' ? button : null };
        node('#davFileList').fire('click', { target });
        await tick();
    }
    async function openFolder(name) {
        crumb('');
        await tick();
        await clickFolder(name);
        assert.ok(node('#davBreadcrumbs').innerHTML.includes('data-path="' + name + '"'));
    }
    function search(value) {
        const control = node('#davSearch');
        control.value = value;
        control.fire('input', { target: control });
        return node('#davFileList').innerHTML;
    }
    async function choose(selection) {
        const input = node('#uploadInput');
        input.addEventListener('click', () => { input.dialogOpened = true; });
        node('#uploadBtn').click();
        assert.equal(input.dialogOpened, true);
        input.files = selection;
        input.fire('change', {});
        await tick();
    }
    async function drop(selection) {
        node('#davDropZone').fire('drop', { preventDefault() {}, dataTransfer: { files: selection } });
        await tick();
    }
    async function finishHash(name) {
        const job = hashes.find(item => item.file.name === name && !item.done);
        assert.ok(job, 'fingerprint was started through upload event');
        job.done = true;
        job.worker.onmessage({ data: { hash: 'f'.repeat(64) } });
        await tick();
    }
    async function resolve(gate, err) {
        assert.ok(gate.request, 'expected async stage ' + gate.kind);
        gate.release(err);
        await tick();
    }
    const of = kind => calls.filter(call => call.kind === kind);
    const payloads = () => of('multipart').map(x => [x.dir, x.name]);
    return { node, of, files, toasts, hold, choose, drop, crumb, clickFolder, openFolder, search, finishHash, resolve, payloads };
}

test('file picker batch keeps its original folder across first upload, navigation and a current-view refresh', async () => {
    const html = fs.readFileSync('templates/webdav.html', 'utf8');
    assert.match(html, /id="uploadBtn"/);
    assert.match(html, /id="uploadInput"/);
    assert.match(html, /id="davDropZone"/);
    const f = await fixture();
    const first = f.hold('multipart', c => c.name === 'first.txt');
    await f.choose([inputFile('first.txt'), inputFile('second.txt')]);
    assert.deepEqual(f.payloads(), [['Alpha', 'first.txt']]);
    await f.openFolder('Beta');
    const listCount = f.of('list').length;
    const profileCount = f.of('profile').length;
    await f.resolve(first);
    assert.deepEqual(f.payloads(), [['Alpha', 'first.txt'], ['Alpha', 'second.txt']]);
    assert.equal(f.of('list').length, listCount, 'do not refresh a folder unrelated to this batch');
    assert.equal(f.of('profile').length, profileCount + 1, 'refresh storage usage independent of folder');
    assert.ok(f.files.get('Alpha').has('second.txt'));
    assert.ok(!f.files.get('Beta').has('second.txt'));
});

test('same-folder drag/drop still uploads in order, keeps names and refreshes the correct listing', async () => {
    const f = await fixture();
    await f.drop([inputFile('document A.txt'), inputFile('第二项.txt')]);
    assert.deepEqual(f.payloads(), [['Alpha', 'document A.txt'], ['Alpha', '第二项.txt']]);
    assert.deepEqual(f.of('list').map(x => x.path), ['Alpha', 'Alpha']);
    assert.match(f.node('#davFileList').innerHTML, /第二项\.txt/);
    assert.match(f.toasts.at(-1), /第二项\.txt 已上传/);
});

test('single file name and destination stay aligned when navigation happens during fingerprinting', async () => {
    const f = await fixture({ fingerprint: true });
    await f.choose([inputFile('hash pending.txt')]);
    await f.openFolder('Beta');
    await f.finishHash('hash pending.txt');
    assert.deepEqual(f.of('check').map(x => x.body.path), ['Alpha/hash pending.txt']);
    assert.deepEqual(f.payloads(), [['Alpha', 'hash pending.txt']]);
});

test('dragged file waiting for upload check does not follow the user to the new folder', async () => {
    const f = await fixture({ fingerprint: true });
    const check = f.hold('check');
    await f.drop([inputFile('check.txt')]);
    await f.finishHash('check.txt');
    assert.equal(check.request.body.path, 'Alpha/check.txt');
    await f.openFolder('Beta');
    await f.resolve(check);
    assert.deepEqual(f.payloads(), [['Alpha', 'check.txt']]);
});

test('server proof rejection falls back to the same directory and filename that were checked', async () => {
    const f = await fixture({ fingerprint: true, checkAction: 'prove' });
    const proof = f.hold('prove');
    await f.choose([inputFile('fallback.txt')]);
    await f.finishHash('fallback.txt');
    assert.equal(proof.request.body.token, 'test-proof-token');
    assert.equal(f.of('check')[0].body.path, 'Alpha/fallback.txt');
    await f.openFolder('Beta');
    await f.resolve(proof, { status: 503 });
    assert.deepEqual(f.payloads(), [['Alpha', 'fallback.txt']]);
    assert.match(f.toasts.at(-1), /fallback\.txt 已上传/);
});

test('successful check-only links do not start a redundant upload or refresh elsewhere', async () => {
    const f = await fixture({ fingerprint: true, checkAction: 'linked' });
    const check = f.hold('check');
    await f.choose([inputFile('linked.txt')]);
    await f.finishHash('linked.txt');
    await f.openFolder('Beta');
    const listCount = f.of('list').length;
    await f.resolve(check);
    assert.deepEqual(f.of('check').map(x => x.body.path), ['Alpha/linked.txt']);
    assert.deepEqual(f.payloads(), []);
    assert.equal(f.of('list').length, listCount);
    assert.match(f.toasts.at(-1), /linked\.txt 已秒传/);
});

test('simultaneous batches with identical filenames stay independent by their original folders', async () => {
    const f = await fixture();
    const first = f.hold('multipart', c => c.id === 'alpha-1');
    await f.choose([inputFile('same.txt', 'alpha-1'), inputFile('same.txt', 'alpha-2')]);
    await f.openFolder('Beta');
    await f.drop([inputFile('same.txt', 'beta-1')]);
    await f.resolve(first);
    assert.deepEqual(f.of('multipart').map(x => [x.dir, x.name, x.id]), [
        ['Alpha', 'same.txt', 'alpha-1'], ['Beta', 'same.txt', 'beta-1'], ['Alpha', 'same.txt', 'alpha-2']
    ]);
    assert.equal(f.files.get('Alpha').get('same.txt').id, 'alpha-2');
    assert.equal(f.files.get('Beta').get('same.txt').id, 'beta-1');
});

for (const failedRefresh of [false, true]) {
    test('a delayed upload list refresh cannot cover a later folder ' + (failedRefresh ? 'even if rejected' : 'when successful'), async () => {
        const f = await fixture();
        const refresh = f.hold('list', l => l.path === 'Alpha');
        await f.choose([inputFile('refresh.txt')]);
        assert.ok(refresh.request, 'post-upload list call is in flight while viewing Alpha');
        await f.openFolder('Beta');
        await f.resolve(refresh, failedRefresh ? { status: 503, message: 'stale list error' } : undefined);
        assert.match(f.node('#davFileList').innerHTML, /beta-existing\.txt/);
        assert.doesNotMatch(f.node('#davFileList').innerHTML, /refresh\.txt/);
        assert.equal(f.node('#davLoadError').hidden, true);
        assert.ok(!f.toasts.includes('stale list error'));
    });
}

test('a successful transfer remains successful if the listing and storage usage refresh fail', async () => {
    const f = await fixture();
    const profile = f.hold('profile'), listing = f.hold('list', l => l.path === 'Alpha');
    await f.choose([inputFile('kept.txt')]);
    await f.resolve(listing, { status: 503 });
    await f.resolve(profile, { status: 503 });
    assert.ok(f.files.get('Alpha').has('kept.txt'));
    assert.ok(f.toasts.includes('kept.txt 已上传'));
    assert.equal(f.toasts.at(-1), '文件已上传，但目录或用量未刷新');
    assert.ok(!f.toasts.some(t => t.includes('上传失败')));
});

test('a rejected item does not hide subsequent success; retry resubmits only selected files', async () => {
    const f = await fixture();
    const bad = f.hold('multipart', c => c.name === 'retry.txt');
    const profile = f.hold('profile');
    await f.choose([inputFile('retry.txt'), inputFile('ok.txt')]);
    await f.resolve(bad, { status: 409, message: 'Synthetic server rejected one file' });
    await f.resolve(profile, { status: 503 });
    assert.deepEqual(f.payloads(), [['Alpha', 'retry.txt'], ['Alpha', 'ok.txt']]);
    assert.equal(f.toasts.at(-1), '1 个文件上传失败');
    assert.ok(f.files.get('Alpha').has('ok.txt'));
    assert.ok(!f.files.get('Alpha').has('retry.txt'));
    await f.choose([inputFile('retry.txt')]);
    assert.deepEqual(f.payloads(), [['Alpha', 'retry.txt'], ['Alpha', 'ok.txt'], ['Alpha', 'retry.txt']]);
    assert.ok(f.files.get('Alpha').has('retry.txt'));
});

test('search during a new directory request cannot display entries from the previous folder', async () => {
    const f = await fixture();
    assert.match(f.node('#davFileList').innerHTML, /alpha-existing\.txt/);
    const listing = f.hold('list', x => x.path === 'Alpha/Archive');
    await f.clickFolder('Archive');
    assert.equal(listing.request.path, 'Alpha/Archive');
    assert.match(f.node('#davBreadcrumbs').innerHTML, /"Alpha\/Archive"/);
    assert.equal(f.node('#davLoading').hidden, false);
    assert.doesNotMatch(f.search('alpha-existing'), /alpha-existing\.txt/);
    assert.doesNotMatch(f.search('archive-only'), /archive-only\.txt/);
    await f.resolve(listing);
    assert.match(f.node('#davFileList').innerHTML, /archive-only\.txt/);
    assert.doesNotMatch(f.node('#davFileList').innerHTML, /alpha-existing\.txt/);
});

test('a failed new directory request cannot restore prior entries through search; retry loads the current folder', async () => {
    const f = await fixture();
    const listing = f.hold('list', x => x.path === 'Alpha/Archive');
    await f.clickFolder('Archive');
    await f.resolve(listing, { status: 503, message: 'Synthetic Archive listing is unavailable' });
    assert.equal(f.node('#davLoadError').hidden, false);
    assert.match(f.node('#davLoadErrorMessage').textContent, /Archive/);
    assert.doesNotMatch(f.search('alpha-existing'), /alpha-existing\.txt/);
    assert.equal(f.node('#davLoadError').hidden, false);
    f.search('');
    f.node('#davRetryBtn').click();
    await tick();
    assert.equal(f.of('list').at(-1).path, 'Alpha/Archive');
    assert.equal(f.node('#davLoadError').hidden, true);
    assert.match(f.node('#davFileList').innerHTML, /archive-only\.txt/);
});

test('a same-directory refresh does not drop the searchable entries for that directory', async () => {
    const f = await fixture();
    const listing = f.hold('list', x => x.path === 'Alpha');
    f.crumb('Alpha');
    await tick();
    assert.equal(listing.request.path, 'Alpha');
    assert.match(f.search('alpha-existing'), /alpha-existing\.txt/);
    await f.resolve(listing);
    assert.match(f.node('#davFileList').innerHTML, /alpha-existing\.txt/);
});

test('deep-link GET falls back one parent at a time and the fallback can be searched', async () => {
    const f = await fixture({ initialPath: 'Alpha/Archive/Missing/More' });
    assert.deepEqual(f.of('list').map(x => x.path), ['Alpha/Archive/Missing/More', 'Alpha/Archive/Missing', 'Alpha/Archive']);
    assert.match(f.node('#davBreadcrumbs').innerHTML, /"Alpha\/Archive"/);
    assert.doesNotMatch(f.node('#davBreadcrumbs').innerHTML, /Missing/);
    assert.match(f.search('archive-only'), /archive-only\.txt/);
    assert.doesNotMatch(f.search('alpha-existing'), /alpha-existing\.txt/);
    assert.equal(f.node('#davLoadError').hidden, true);
});
