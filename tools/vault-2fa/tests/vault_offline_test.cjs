'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

// Serve only the packaged UI and its native Web Crypto implementation. No
// real workspace, saved password, network endpoint or packaged ZIP is needed.
async function fixture(t, bridge = 'snapshot') {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ locale: 'zh-CN' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (['index.html', 'app.css', 'room.css', 'vault-import.js', 'vault-crypto.js', 'app.js'].includes(name)) {
      return route.fulfill({ path: path.join(__dirname, '../web', name) });
    }
    return route.fulfill({ contentType: name.endsWith('.css') ? 'text/css' : 'text/javascript', body: '' });
  });
  await page.addInitScript(mode => {
    window.store = { raw: null, cached: false, failure: 'secret_online_required', writes: 0 };
    if (mode === 'preview') return;
    const secrets = {
      get: async () => sessionStorage.getItem('mock-host'),
      set: async (_, value) => { sessionStorage.setItem('mock-host', value); store.writes++; }
    };
    if (mode === 'snapshot') {
      secrets.getVaultSnapshot = async () => {
        if (store.failure) throw Object.assign(Error(store.failure), { code: store.failure });
        const snapshot = { value: store.raw, offline: store.cached };
        if (store.hold) {
          store.hold = false;
          await new Promise(resolve => { store.release = resolve; });
        }
        return snapshot;
      };
      secrets.setVaultSnapshot = async value => {
        store.writes++;
        if (store.rejectWrite) throw Error('secret_online_required');
        store.raw = value;
      };
    }
    window.BookStark = { secrets };
  }, bridge);
  await page.goto('https://vault.test/index.html');
  return page;
}

async function unlock(page) {
  await page.fill('#masterPassword', 'synthetic-pass');
  await page.click('#lockSubmitBtn');
  await page.waitForSelector('#workspace');
}

async function seed(page, title, cached) {
  await page.evaluate(async ({ title, cached }) => {
    const result = await VaultCrypto.encryptVault({
      v: 1, entries: [{ id: 'fixture', title, password: 'test-only', category: 'web' }]
    }, 'synthetic-pass', { iterations: 100000 });
    store.raw = JSON.stringify(result.envelope);
    store.cached = cached;
    store.failure = '';
    window.dispatchEvent(new Event('online'));
  }, { title, cached });
}

test('missing, read-only, changed and revoked snapshots never initialize a replacement vault', async t => {
  const page = await fixture(t);
  await page.waitForSelector('#retryVaultLoad');
  assert.ok(await page.isHidden('#lockForm'));
  await seed(page, 'Original', true);
  await unlock(page);
  assert.ok(await page.isDisabled('#detailEditBtn'));
  await page.click('#detailTogglePwdBtn');
  assert.match(await page.textContent('#detailView'), /test-only/);
  await page.click('#lockNowBtn');
  await unlock(page);
  await page.evaluate(() => { store.cached = false; window.dispatchEvent(new Event('online')); });
  await page.waitForSelector('#detailEditBtn:enabled');
  await page.click('#detailEditBtn');
  await page.fill('#fTitle', 'Unsaved draft');
  await page.context().setOffline(true);
  await page.waitForSelector('#workspace[data-readonly]');
  assert.ok(await page.isDisabled('#saveEntryBtn'));
  await page.dispatchEvent('#entryForm', 'submit');
  assert.equal(await page.evaluate(() => store.writes), 0);
  await page.context().setOffline(false);
  await page.waitForSelector('#saveEntryBtn:enabled');
  assert.equal(await page.inputValue('#fTitle'), 'Unsaved draft');
  await page.evaluate(() => { store.rejectWrite = true; });
  await page.click('#saveEntryBtn');
  await page.waitForSelector('#workspace[data-readonly]');
  await page.click('#cancelEntryBtn');
  assert.equal(await page.textContent('#detailView h2'), 'Original', 'failed writes never mutate the unlocked vault');
  await page.evaluate(() => { store.hold = true; window.dispatchEvent(new Event('focus')); });
  await page.waitForFunction(() => !!store.release);
  await seed(page, 'Newer copy', false);
  await page.waitForSelector('#lockForm');
  await page.evaluate(() => store.release());
  await unlock(page);
  assert.equal(await page.textContent('#detailView h2'), 'Newer copy');
  await page.evaluate(() => { store.raw = null; window.dispatchEvent(new Event('online')); });
  await page.waitForSelector('#retryVaultLoad');
  assert.ok(await page.isHidden('#lockForm'));
  await seed(page, 'Restored', false);
  await unlock(page);
  await page.evaluate(() => { store.failure = 'vault_revoked'; window.dispatchEvent(new Event('focus')); });
  await page.waitForSelector('#retryVaultLoad');
  assert.equal(await page.textContent('#detailView'), '');
  assert.equal(await page.locator('.entry-card').count(), 0);
  assert.equal(await page.evaluate(() => store.writes), 1);
});

test('a cloud change during an edit blocks the stale save and requires another unlock', async t => {
  const page = await fixture(t);
  await page.waitForSelector('#retryVaultLoad');
  await seed(page, 'Original', false);
  await unlock(page);
  await page.click('#detailEditBtn');
  await page.fill('#fTitle', 'Stale');
  await page.evaluate(async () => {
    const latest = await VaultCrypto.encryptVault({ v: 1, entries: [] }, 'different-password');
    store.raw = JSON.stringify(latest.envelope);
  });
  await page.click('#saveEntryBtn');
  await page.waitForSelector('#lockForm');
  assert.ok(await page.isHidden('#confirmPasswordField'));
  assert.equal(await page.inputValue('#fTitle'), '');
  assert.equal(await page.evaluate(() => store.writes), 0);
});

for (const bridge of ['legacy', 'preview']) {
  test(bridge + ' storage can still set up and reopen a vault', async t => {
    const page = await fixture(t, bridge);
    await page.fill('#confirmMasterPassword', 'synthetic-pass');
    await unlock(page);
    await page.reload();
    await unlock(page);
    assert.ok(await page.isEnabled('#newEntryBtn'));
  });
}
