'use strict';
require('./repo-root.cjs');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const template = fs.readFileSync('templates/labels.html', 'utf8');
const script = template.slice(template.indexOf('    var IS_ADMIN'), template.lastIndexOf('</script>'))
    .replace('{{if .IsAdmin}}true{{else}}false{{end}}', 'true');
const tick = () => new Promise(resolve => setImmediate(resolve));
const label = id => ({label_id:id, label_name:'Label '+id, book_count:1, blog_count:1, bookmark_count:1});
const detail = id => ({...label(id), items:[
    {relation_type:'book', title:'Book '+id, identify:'edition '+id},
    {relation_type:'blog', title:'Note '+id, identify:'note-'+id},
    {relation_type:'bookmark', title:'Bookmark '+id, resource_id:40+id}
]});

function fixture(query = '', delaySettings = false) {
    const nodes = {}, requests = [], events = {}, timers = new Set();
    function node(id) {
        const classes = new Set();
        return nodes[id] ||= {
            innerHTML:'', value:'', isConnected:true,
            addEventListener(k, fn) { this[k] = fn; },
            classList: {
                add(k) { classes.add(k); }, remove(k) {classes.delete(k);},
                contains:k=>classes.has(k), toggle() {}
            },
            querySelectorAll: () => [], querySelector:k=>node(id+k)
        };
    }
    function querySelector(selector) {
        if (selector.startsWith('.tag-expand[') || selector === '.tag-expand.show') return node('mobile');
        return null;
    }
    const ctx = {
        URL, URLSearchParams, location:new URL('https://example.test/labels'+query),
        history:{replaceState(_, __, url) { ctx.location = new URL(url); }},
        document:{
            getElementById:node, querySelector, addEventListener() {},
            querySelectorAll:selector => selector === '.tag-expand.show' && node('mobile').classList.contains('show') ? [node('mobile')] : []
        },
        innerWidth:1280, addEventListener(k,fn) { events[k] = fn; },
        setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout(fn) { timers.delete(fn); },
        escHtml:String, escAttr:String, __:String, renderPagination() {},
        fetch(url) {
            if (!delaySettings && url.endsWith('/recommendation-settings')) return Promise.resolve({json: () => ({data:{strategy:'recent'}})});
            return new Promise(resolve => requests.push({url, reply(data,ok=true) {resolve({ok, json:()=>({data})});}}));
        }
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync('static/js/tab-url.js','utf8'),ctx);
    vm.runInNewContext(script,ctx);
    return {
        ctx, requests, desktop:node('label-detail'), mobile:node('mobile'), list:node('tag-list'), status:node('label-list-status'),
        details:()=>requests.filter(r=>r.url.endsWith('/detail')),
        lists:()=>requests.filter(r=>r.url.startsWith('/api/labels?')),
        resize:async width=>{ctx.innerWidth=width;events.resize();await tick();},
        type(value) {const search = node('label-search');search.value=value;search.input();},
        flush() { for (const fn of [...timers]) fn(); }
    };
}

test('Labels: deep link and list start together; switches and layout changes do not re-fetch', async () => {
    const app=fixture('?id=2&tab=book');
    assert.equal(app.details().length,1);
    assert.equal(app.lists().length,1);
    app.lists()[0].reply([label(1),label(2)]);
    await tick();
    await app.resize(768);
    app.details()[0].reply(detail(2));
    await tick();
    assert.match(app.mobile.innerHTML,/href="\/books\/edition%202\/edit"/);
    assert.doesNotMatch(app.mobile.innerHTML,/note-2/);
    assert.equal(app.ctx.location.search,'?tab=book');
    app.ctx.switchTab('blog');
    assert.match(app.mobile.querySelector('.expand-content').innerHTML,/href="\/blogs\/note-2\/edit"/);
    await app.resize(769);
    assert.match(app.desktop.innerHTML,/aria-pressed="true" data-label-filter="blog"/);
    app.ctx.switchTab('bookmark');
    assert.match(app.desktop.querySelector('.content-list').innerHTML,/href="\/bookmarks\?id=42"/);
    await app.resize(390);
    assert.equal(app.details().length,1);
    assert.equal(app.ctx.location.search,'?tab=bookmark');
});

test('Labels: a linked label not in the first page still opens with one detail GET', async () => {
    const app=fixture('?id=7');
    app.details()[0].reply(detail(7));
    app.lists()[0].reply([label(1)]);
    await tick();
    assert.match(app.list.innerHTML,/data-label-id="7" aria-pressed="true"/);
    assert.match(app.desktop.innerHTML,/Book 7/);
    assert.equal(app.details().length,1);
});

test('Labels: out-of-order A cannot overwrite B; invalid detail is not an empty result', async () => {
    const app=fixture();
    app.lists()[0].reply([label(1),label(2)]);
    await tick();
    const a=app.ctx.selectLabel(1), b=app.ctx.selectLabel(2);
    app.details()[1].reply(detail(2)); await b;
    app.details()[0].reply(detail(1)); await a;
    assert.match(app.desktop.innerHTML,/Book 2/);
    assert.doesNotMatch(app.desktop.innerHTML,/Book 1/);
    const bad=app.ctx.selectLabel(1);
    app.details()[2].reply(detail(2)); await bad;
    assert.match(app.desktop.innerHTML,/role="alert".*retryLabelDetail\(\)/);
    assert.doesNotMatch(app.desktop.innerHTML,/label.content.empty/);
    const retry=app.ctx.retryLabelDetail();
    app.details()[3].reply({...label(1),items:null}); await retry;
    assert.match(app.desktop.innerHTML,/label.content.empty/);
    assert.doesNotMatch(app.desktop.innerHTML,/role="alert"/);
});

test('Labels: a failed linked request offers retry, not a second request or false empty panel', async () => {
    const app=fixture('?id=2');
    app.lists()[0].reply([label(2)]);
    app.details()[0].reply(null,false);
    await tick();
    await app.resize(390);
    assert.equal(app.details().length,1);
    assert.match(app.mobile.innerHTML,/role="alert".*common.retry/);
    const retry=app.ctx.retryLabelDetail();
    app.details()[1].reply(detail(2)); await retry;
    assert.match(app.mobile.innerHTML,/Note 2/);
    assert.equal(app.ctx.labelItemHref({relation_type:'book',resource_id:3}),'/books');
    assert.equal(app.ctx.labelItemHref({relation_type:'blog',resource_id:3}),'/notes');
});

test('Labels: stale list during debounce, API errors, and valid empty states are distinct', async () => {
    const app=fixture();
    app.type('new');
    app.lists()[0].reply([label(1)]); await tick();
    assert.doesNotMatch(app.list.innerHTML,/Label 1/);
    app.flush();
    app.lists()[1].reply(null,false); await tick();
    assert.match(app.status.innerHTML,/role="alert".*loadLabels\(\)/);
    assert.doesNotMatch(app.list.innerHTML,/label.list.empty/);
    const retry=app.ctx.loadLabels();
    app.lists()[2].reply(null); await retry;
    assert.equal(app.status.innerHTML,'');
    assert.match(app.list.innerHTML,/label.list.empty/);
});

test('Labels: opening settings shares startup GET, and delayed settings cannot reopen over the new selection', async () => {
    const app=fixture('',true);
    app.lists()[0].reply([label(1)]);
    await tick();
    app.ctx.openStrategyManager();
    assert.match(app.desktop.innerHTML,/label.strategy.loading/);
    const settings=app.requests.filter(r=>r.url.endsWith('/recommendation-settings'));
    assert.equal(settings.length,1);
    const open=app.ctx.selectLabel(1);
    app.details()[0].reply(detail(1)); await open;
    settings[0].reply({strategy:'recent'}); await tick();
    assert.equal(app.ctx.activeView,'detail');
    assert.match(app.desktop.innerHTML,/Book 1/);
});

test('Labels: failure to read settings does not present fabricated editable defaults', async () => {
    const app=fixture('',true);
    app.lists()[0].reply([label(1)]);
    app.requests.find(r=>r.url.endsWith('/recommendation-settings')).reply(null,false);
    await tick();
    app.ctx.openStrategyManager();
    assert.match(app.desktop.innerHTML,/role="alert".*loadTagRecommendSettings\(\)/);
    assert.doesNotMatch(app.desktop.innerHTML,/saveStrategySettings/);
});
