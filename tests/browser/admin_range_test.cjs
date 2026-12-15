'use strict';
require('./repo-root.cjs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('range requests own the counters and chart together, including after retry', async () => {
    const html = fs.readFileSync('templates/admin_dashboard.html', 'utf8');
    const script = html.slice(html.indexOf('var currentRange'), html.indexOf('function renderChart(points)'));
    const controls = ['24h','7d','30d','90d'].map(range => ({
        dataset: {range}, classList: {toggle() {}}, setAttribute(k, v) { this[k] = v; }
    }));
    const nodes = {}, pending = [], charts = [];
    const get = id => nodes[id] ||= {style: {}, hidden: true, setAttribute(k, v) { this[k] = v; }};
    let now = 10000;
    const page = {
        document: {getElementById: get, querySelectorAll: () => controls},
        Date: {now: () => now}, AbortController,
        renderChart: points => charts.push(points[0].time),
        // Deliberately let aborted calls resolve to model a queued response.
        csrfFetch: (url, {signal}) => new Promise(resolve => pending.push({url, signal, resolve}))
    };
    vm.runInNewContext(script, page);
    function reply(index, range, ok = true) {
        const pair = pending.slice(index, index + 2);
        for (const [i, item] of pair.entries()) {
            assert.ok(item.url.endsWith('?range=' + range));
            const data = i ? [{time: range}] : {total_visits: parseInt(range), unique_ips: 2};
            item.resolve({ok: i === 0 || ok, json: async () => ({code: 0, data})});
        }
    }
    const slow = page.switchRange('24h');
    const fast = page.switchRange('90d');
    assert.ok(pending[0].signal.aborted);
    await page.switchRange('90d');
    reply(2, '90d');
    await fast;
    reply(0, '24h');
    await slow;
    await page.switchRange('90d');
    assert.equal(pending.length, 4);
    assert.deepEqual(charts, ['90d']);
    assert.equal(get('stat-total').textContent, 90);
    assert.deepEqual(controls.map(c => c['aria-pressed']), ['false','false','false','true']);
    const failed = page.switchRange('30d');
    reply(4, '30d', false);
    await failed;
    assert.equal(get('dashboard-range-error').hidden, false);
    assert.equal(get('trendChart').style.visibility, 'hidden');
    const retry = page.switchRange('30d');
    reply(6, '30d');
    await retry;
    assert.deepEqual(charts, ['90d','30d']);
    assert.equal(get('stat-total').textContent, 30);
    assert.equal(get('dashboard-range-error').hidden, true);
    assert.equal(get('dashboard-range-results')['aria-busy'], 'false');
    now += 60000;
    const refresh = page.switchRange('30d');
    reply(8, '30d');
    await refresh;
    assert.equal(pending.length, 10);
});
