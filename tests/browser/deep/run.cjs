'use strict';

// Each iteration follows a workflow in fresh storage on all three viewports.
// The installed files stay available locally. External requests never leave the browser.
const {base, fixture, fixtureRoot} = require('../tool_fixtures.cjs');
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const sizes = {phone: [375, 812], tablet: [820, 1080], desktop: [1366, 860]};
const groups = [[10, 'qr'], [25, 'documents'], [40, 'visual'], [50, 'audio']];
const output = process.env.BOOKSTARK_EVIDENCE;
const log = process.env.BOOKSTARK_RUN_LOG;

async function exercise(browser, id, device) {
  const [, group] = groups.find(([last]) => id <= last);
  const {name, tool, check} = require('./' + group + '.cjs')[id];
  const [width, height] = sizes[device];
  const context = await browser.newContext({
    locale: 'zh-CN', viewport: {width, height}, hasTouch: device !== 'desktop',
    isMobile: device !== 'desktop', serviceWorkers: 'block', acceptDownloads: true
  });
  const result = {id, tool, name, device, width, height, started: new Date().toISOString(), steps: []};
  const errors = [];
  context.on('page', p => p.on('pageerror', err => errors.push(err.message)));
  await context.route('**/*', fixture);
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(12000);
  const entry = ['knowledge-cards','resume-studio'].includes(tool) ? 'index.html' : 'web/index.html';
  const url = base + '/tools/' + tool + '/' + entry;
  const open = (query = '') => page.goto(url + query);
  let disconnected = false;
  async function connect(online) {
    await context.setOffline(!online);
    await page.waitForFunction(expected => navigator.onLine === expected, online);
    disconnected = !online;
  }
  async function step(label, action) {
    const item = {label, offline: disconnected, ok: false};
    result.steps.push(item);
    await action();
    item.ok = true;
  }
  async function review() {
    const geometry = await page.evaluate(() => ({
      client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
      active: document.activeElement.id || document.activeElement.tagName
    }));
    result.geometry = geometry;
    if (output) {
      result.shot = id + '-' + device + '.jpg';
      await page.screenshot({type: 'jpeg', quality: 74, path: path.join(output, result.shot), timeout: 8000});
    }
    return geometry;
  }
  try {
    await check({page, context, assert, device, width, height, step, review, open, base, fixtureRoot,
      offline: () => connect(false), online: () => connect(true)});
    assert.ok(result.steps.length >= 3 && result.steps.some(s => s.offline), 'need a multi-step workflow including an offline step');
    assert.ok(!disconnected && await page.evaluate(() => navigator.onLine), 'reconnect before finishing');
    assert.ok(result.geometry, 'review the rendered page');
    assert.deepEqual(errors, [], 'uncaught browser errors: ' + errors.join(', '));
    result.ok = true;
  } catch (err) {
    result.ok = false;
    result.error = String(err.message).slice(0, 850);
    console.error('FAIL', id, device, result.steps.at(-1)?.label, String(err.stack).slice(0, 1000), errors.slice(0, 3));
    if (output) await review().catch(() => {});
  } finally {
    await context.close();
  }
  result.ms = Date.now() - Date.parse(result.started);
  if (log) await fs.appendFile(log, JSON.stringify(result) + '\n');
  if (result.ok) console.log('PASS', id, device, name, result.steps.length, 'steps', result.geometry.scroll + '/' + result.geometry.client);
  return result.ok;
}

async function main() {
  const args = process.argv.slice(2);
  const ids = (args.length ? args : ['1-50']).flatMap(range => {
    const [start, end = start] = range.split('-').map(Number);
    assert.ok(Number.isInteger(start) && Number.isInteger(end) && start > 0 && start <= end && end <= 50);
    return Array.from({length: end - start + 1}, (_, i) => start + i);
  });
  assert.equal(new Set(ids).size, ids.length);
  if (output) await fs.mkdir(output, {recursive: true});
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-dev-shm-usage', '--renderer-process-limit=2']
  });
  let passed = 0;
  try {
    for (const id of ids) {
      for (const device of Object.keys(sizes)) {
        if (await exercise(browser, id, device)) ++passed;
      }
    }
  } finally {
    await browser.close();
  }
  const total = ids.length * Object.keys(sizes).length;
  console.log(passed + '/' + total + ' viewport runs passed');
  if (passed !== total) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
