'use strict';

const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

function loadPlaywright() {
  for (const candidate of [
    'playwright',
    '/root/.agents/skills/gstack/node_modules/playwright',
  ]) {
    try {
      return require(candidate);
    } catch (_) {}
  }
  throw new Error('Playwright not found');
}

const { chromium } = loadPlaywright();

// Only synthetic entries in the isolated test installation.
const master = 'OfflineMaster#2026';
const entryTitle = 'Offline vault fixture';
const entryPassword = 'synthetic-entry-pass-410';
const updatedPassword = 'synthetic-entry-pass-811';
const totpSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // Base32 for 12345678901234567890

async function unlock(frame) {
  await frame.locator('#lockForm').waitFor({ state: 'visible', timeout: 15000 });
  assert.ok(await frame.locator('#confirmMasterPassword').isHidden(), 'existing vault must never enter setup');
  await frame.locator('#masterPassword').fill(master);
  await frame.locator('#lockSubmitBtn').click();
  await frame.locator('#workspace').waitFor({ state: 'visible', timeout: 15000 });
}

async function checkEntry(frame, expectedPassword) {
  await frame.locator('#entryList').getByText(entryTitle, { exact: true }).waitFor({ state: 'visible' });
  const code = frame.locator('#detailTotpCode').filter({ hasText: /^\d{3}\s?\d{3}$/ });
  await code.waitFor({ state: 'visible', timeout: 6000 });
  const [digits, now] = await code.evaluate(el => [el.innerText.replace(/\s/g, ''), Date.now()]);
  // Compare with the standard TOTP calculation, allowing the display's one-second tick.
  assert.ok([now, now - 1200].some(time => {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(time / 30000)));
    const hmac = createHmac('sha1', '12345678901234567890').update(counter).digest();
    const value = hmac.readUInt32BE(hmac[19] & 15) & 0x7fffffff;
    return digits === String(value % 1000000).padStart(6, '0');
  }), 'the vault must show a current code for the saved entry');
  const detail = frame.locator('#detailView');
  assert.ok(!(await detail.innerText()).includes(expectedPassword), 'the entry password starts masked');
  await frame.locator('#detailTogglePwdBtn').click();
  assert.ok((await detail.innerText()).includes(expectedPassword), 'password was not readable after unlock');
  await frame.locator('#detailTogglePwdBtn').click();
}

async function vaultStorage(page, id) {
  return page.evaluate(async ({ id, markers }) => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('bookstark-tool-offline-v1');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      const stores = ['resources', 'runtimes', 'queue'];
      const tx = db.transaction(stores);
      const [resources, runtimes, queue] = await Promise.all(stores.map(store => new Promise((resolve, reject) => {
        const request = tx.objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result.filter(row => Number(row.toolId) === Number(id)));
        request.onerror = () => reject(request.error);
      })));
      const envelopes = resources.filter(row => row.kind === 'vault-envelope');
      const runtime = runtimes[0]?.data;
      const stored = JSON.stringify([resources, runtimes, queue, localStorage]);
      return {
        envelopes: envelopes.length,
        scoped: envelopes.every(row => row.workspace === document.body.dataset.marketWorkspace &&
          row.epoch && row.name === 'vault-v1' && runtime?.offline_vault &&
          row.revision === runtime.revision && row.instance === runtime.instance),
        encrypted: envelopes.every(row => {
          const value = JSON.parse(row.value);
          return value.v === 1 && value.cipher === 'AES-256-GCM' && value.kdf === 'PBKDF2-SHA256' &&
            value.ct && Object.keys(value).sort().join(',') === 'cipher,ct,iterations,iv,kdf,salt,v';
        }),
        plaintext: markers.some(marker => stored.includes(marker)),
        queued: queue.length
      };
    } finally { db.close(); }
  }, { id, markers: [master, entryTitle, entryPassword, updatedPassword, totpSecret] });
}

async function main() {
  const origin = process.env.BOOKSTARK_ORIGIN;
  const password = process.env.BOOKSTARK_PASSWORD;
  const zipPath = process.env.VAULT_ZIP;
  const outDir = process.env.ARTIFACT_DIR || '/tmp/pwa-offline-tools-e2e';
  assert.ok(origin && password && zipPath, 'BOOKSTARK_ORIGIN, BOOKSTARK_PASSWORD, VAULT_ZIP required');
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    permissions: ['clipboard-read', 'clipboard-write'],
    serviceWorkers: 'allow',
  });
  const page = await context.newPage();
  const pageErrors = [];
  const notice = page.locator('.bs-offline-toast');
  async function checkNotice(key, text, file) {
    const current = page.locator('.bs-offline-toast[data-state="' + key + '"]');
    await current.waitFor({ state: 'visible', timeout: 6500 });
    assert.match(await current.innerText(), text);
    assert.equal(await notice.count(), 1, 'only one network toast may be visible');
    assert.equal(await page.locator('#toolRuntimeCapabilities').isVisible(), false, 'no connectivity banner');
    assert.equal(await current.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
    await page.waitForTimeout(220);
    await page.screenshot({ path: path.join(outDir, file) });
  }
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('[console error]', msg.text());
  });

  try {
    // 1. Login & install vault-2fa tool
    const loginRes = await context.request.post(origin + '/api/login', {
      data: { account: 'admin', password },
    });
    assert.equal(loginRes.status(), 200, 'admin login failed');

    const csrfRes = await context.request.get(origin + '/api/csrf-token');
    const { csrf_token: csrf } = await csrfRes.json();
    const headers = { 'X-CSRF-Token': csrf, Origin: origin };

    await context.request.put(origin + '/api/tool-market/settings', {
      headers,
      data: {
        enabled: true,
        name: 'Offline Test Market',
        public_url: origin,
        login_required: false,
        members_publish: true,
        review_required: false,
      },
    });
    await context.request.put(origin + '/api/tool-market/client', {
      headers,
      data: { url: origin + '/market', check_updates: false, auto_update: false },
    });

    async function installPackage(zipPath, toolDir) {
      const uploadRes = await context.request.post(origin + '/api/tool-packages', {
        headers,
        multipart: {
          file: {
            name: path.basename(zipPath),
            mimeType: 'application/zip',
            buffer: fs.readFileSync(zipPath),
          },
        },
      });
      assert.equal(uploadRes.status(), 200, 'upload failed');
      const upload = await uploadRes.json();

      const manifest = JSON.parse(
        fs.readFileSync(path.join(toolDir, 'tool.json'), 'utf8')
      );
      const pubRes = await context.request.post(origin + '/api/tool-publications/' + upload.id, {
        headers,
        data: {
          title: manifest.title,
          description: manifest.description,
          version: manifest.version,
          category: manifest.category,
          icon: manifest.icon,
          icon_style: manifest.icon_style,
          icon_color: manifest.icon_color,
          access: manifest.access,
          package: upload.package.token,
          entry: upload.package.entry,
          permissions: manifest.permissions,
          notes: manifest.notes,
        },
      });
      assert.equal(pubRes.status(), 200, 'publish failed');
      const pub = await pubRes.json();

      const installRes = await context.request.put(origin + '/api/tool-installs/' + upload.id, {
        headers,
        data: { server: origin + '/market', revision: pub.revision, hash: pub.metadata.hash },
      });
      assert.equal(installRes.status(), 200, 'install failed');
      return upload.id;
    }
    const vaultId = await installPackage(zipPath, path.join(__dirname, '../../tools/vault-2fa/web'));
    const habitDir = path.join(__dirname, '../../tools/habit-practice');
    const habitZip = path.resolve(outDir, 'habit.zip');
    execFileSync('python3', ['-m', 'zipfile', '-c', habitZip, 'tool.json', 'index.html'], { cwd: habitDir });
    const toolId = await installPackage(habitZip, habitDir);

    // 2. Register SW via /home, warm /market?status=installed and /tools/run/:id online
    await page.goto(origin + '/home', { waitUntil: 'networkidle' });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);

    await page.goto(origin + '/market?status=installed', { waitUntil: 'networkidle' });
    await page.locator(`.market-card[data-tool-id="${toolId}"]`).waitFor({ state: 'visible', timeout: 15000 });

    // Warm the installed package before the first vault has been created.
    const vaultURL = origin + '/tools/run/' + vaultId;
    await page.goto(vaultURL, { waitUntil: 'networkidle' });
    const vault = page.frameLocator('#marketFrameHost iframe');
    await vault.locator('#confirmMasterPassword').waitFor({ state: 'visible', timeout: 15000 });

    // Allow background asset warming (warmToolAssets) to populate bookstark-tools-v1
    await page.waitForFunction(async () => {
      const tools = await caches.open('bookstark-tools-v1');
      return (await tools.keys()).length >= 5 && !!await caches.match('/pwa/shell/tools');
    }, null, { timeout: 15000 });
    const cachedAssetsCount = await page.evaluate(async () => {
      const c = await caches.open('bookstark-tools-v1');
      return (await c.keys()).length;
    });
    assert.ok(cachedAssetsCount >= 5, 'expected tool assets warmed in bookstark-tools-v1, got: ' + cachedAssetsCount);

    // A cached package alone is not a vault. Offline setup could overwrite an
    // existing remote vault and must never be offered without a verified read.
    assert.equal((await vaultStorage(page, vaultId)).envelopes, 0);
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await checkNotice('unavailable', /凭据|密码箱/, '00-vault-no-copy.png');
    await vault.locator('#retryVaultLoad').waitFor({ state: 'visible', timeout: 6000 });
    assert.ok(await vault.locator('#lockForm').isHidden());
    assert.equal(await page.evaluate(() => BookStarkMarketStore.pendingCount()), 0);

    await context.setOffline(false);
    await page.goto(vaultURL, { waitUntil: 'networkidle' });
    await vault.locator('#masterPassword').fill(master);
    await vault.locator('#confirmMasterPassword').fill(master);
    await vault.locator('#lockSubmitBtn').click();
    await vault.locator('#workspace').waitFor({ state: 'visible', timeout: 15000 });
    await vault.locator('#newEntryBtn').click();
    await vault.locator('#fTitle').fill(entryTitle);
    await vault.locator('#fUsername').fill('demo');
    await vault.locator('#fPassword').fill(entryPassword);
    if (await vault.locator('#fTotpSecret').isHidden()) await vault.locator('#toggleTotpSectionBtn').click();
    await vault.locator('#fTotpSecret').fill(totpSecret);
    await vault.locator('#saveEntryBtn').click();
    await checkEntry(vault, entryPassword);
    const storedVault = { envelopes: 1, scoped: true, encrypted: true, plaintext: false, queued: 0 };
    assert.deepEqual(await vaultStorage(page, vaultId), storedVault, 'only the installation-scoped ciphertext is cached');

    await page.goto(origin + '/tools/run/' + toolId, { waitUntil: 'networkidle' });
    const habit = page.frameLocator('#marketFrameHost iframe');
    await habit.locator('#new-plan').click();
    await habit.locator('[name=cue]').fill('晚饭收碗后');
    await habit.locator('[name=action]').fill('读 5 页书');
    await habit.locator('#plan-options summary').click();
    await habit.locator('[name=place]').fill('客厅的沙发上');
    await habit.locator('[name=obstacle]').fill('下班太晚');
    await habit.locator('[name=backup]').fill('读 1 页书');
    const saved = page.waitForResponse(r => r.url().endsWith('/api/tool-installs/' + toolId + '/data') && r.ok());
    await habit.locator('#plan-form [type=submit]').click();
    await saved;
    await page.waitForFunction(async id => (await BookStarkMarketStore.snapshot(id, {cachedOnly:true})).values['habit-lab-v1'], toolId);
    // Simulate an old local copy, retaining the real server revision and
    // installation identity. The SW's seven-day metadata cleanup is unrelated.
    await page.evaluate(async id => {
      const db = await new Promise((resolve, reject) => {
        const open = indexedDB.open('bookstark-tool-offline-v1');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction('runtimes', 'readwrite');
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error);
          const runtimes = tx.objectStore('runtimes');
          const read = runtimes.get(document.body.dataset.marketWorkspace + ':' + id);
          read.onsuccess = () => {
            const old = Date.now() - 30 * 86400000;
            runtimes.put({...read.result, updatedAt: old, validatedAt: old});
          };
        });
      } finally { db.close(); }
    }, toolId);

    // 3. GO 100% OFFLINE!
    await context.setOffline(true);
    await checkNotice('offline', /网络已断开/, '00-connection-lost.png');
    await notice.waitFor({ state: 'detached', timeout: 4000 });
    await page.goto(origin + '/tools/run/999999', { waitUntil: 'domcontentloaded' });
    await page.getByText(/本机没有这个工具的缓存/).waitFor({ timeout: 6000 });
    assert.equal(await page.locator('#marketFrameHost iframe').count(), 0);
    await page.screenshot({ path: path.join(outDir, '00-no-cache.png') });

    // A cold offline launch must ask for the master password before rendering any entries.
    await page.goto(vaultURL, { waitUntil: 'domcontentloaded' });
    await checkNotice('offline', /本机|缓存|离线|只读/, '00-vault-offline-locked.png');
    await vault.locator('#lockForm').waitFor({ state: 'visible', timeout: 10000 });
    assert.ok(await vault.locator('#workspace').isHidden());
    assert.ok(await vault.locator('#confirmMasterPassword').isHidden());
    await vault.locator('#masterPassword').fill('wrong-synthetic-password');
    await vault.locator('#lockSubmitBtn').click();
    await vault.locator('#lockError').waitFor({ state: 'visible', timeout: 10000 });
    assert.ok(await vault.locator('#workspace').isHidden());
    await unlock(vault);
    await vault.locator('#workspace[data-readonly]').waitFor({ state: 'visible' });
    assert.match(await vault.locator('#syncStatusText').textContent(), /只读/);
    await checkEntry(vault, entryPassword);
    for (const id of ['newEntryBtn', 'openImportBtn', 'detailFavBtn', 'detailEditBtn', 'detailDelBtn']) {
      assert.ok(await vault.locator('#' + id).isDisabled(), id + ' must be disabled while offline');
    }
    assert.deepEqual(await vaultStorage(page, vaultId), storedVault);
    assert.equal(await page.evaluate(() => BookStarkMarketStore.pendingCount()), 0);
    await page.screenshot({ path: path.join(outDir, '00-vault-offline-readonly.png') });
    await vault.locator('[data-copy-field="password"]').click();
    await page.waitForFunction(async expected => await navigator.clipboard.readText() === expected,
      entryPassword, { timeout: 3500 });
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await vault.locator('#lockNowBtn').click();
    await unlock(vault);
    await checkEntry(vault, entryPassword);

    // An unchanged envelope can resume editing without asking for the password again.
    await context.setOffline(false);
    await vault.locator('#workspace:not([data-readonly])').waitFor({ state: 'visible', timeout: 15000 });
    await vault.locator('#newEntryBtn:enabled').waitFor({ state: 'visible', timeout: 10000 });
    await context.setOffline(true);
    await vault.locator('#workspace[data-readonly]').waitFor({ state: 'visible', timeout: 10000 });

    // Change the remote entry through an independent, online browser session.
    const peer = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' });
    try {
      const login = await peer.request.post(origin + '/api/login', { data: { account: 'admin', password } });
      assert.equal(login.status(), 200);
      const peerPage = await peer.newPage();
      await peerPage.goto(vaultURL, { waitUntil: 'networkidle' });
      const peerVault = peerPage.frameLocator('#marketFrameHost iframe');
      await unlock(peerVault);
      await peerVault.locator('#detailEditBtn').click();
      await peerVault.locator('#fPassword').fill(updatedPassword);
      await peerVault.locator('#saveEntryBtn').click();
      await peerVault.locator('#entryForm').waitFor({ state: 'hidden' });
      await checkEntry(peerVault, updatedPassword);
    } finally { await peer.close(); }

    // The changed envelope must clear the old view and replace the local ciphertext.
    await context.setOffline(false);
    await vault.locator('#lockForm').waitFor({ state: 'visible', timeout: 15000 });
    assert.ok(await vault.locator('#workspace').isHidden());
    assert.equal(await vault.locator('#masterPassword').inputValue(), '');
    assert.equal(await vault.locator('#detailView').textContent(), '');
    await unlock(vault);
    await checkEntry(vault, updatedPassword);
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await unlock(vault);
    await checkEntry(vault, updatedPassword);
    assert.deepEqual(await vaultStorage(page, vaultId), storedVault);
    assert.equal(await page.evaluate(() => BookStarkMarketStore.pendingCount()), 0);

    // 3a. Open /market?status=installed completely offline
    await page.goto(origin + '/market?status=installed', { waitUntil: 'domcontentloaded' });
    await page.locator(`.market-card[data-tool-id="${toolId}"]`).waitFor({ state: 'visible', timeout: 15000 });
    await checkNotice('offline', /本机内容/, '01-offline-market-installed.png');

    // 3b. Launch /tools/run/:id completely offline!
    await page.locator(`.market-card[data-tool-id="${toolId}"]`).click();
    await page.locator('#marketFrameHost iframe').waitFor({ state: 'visible', timeout: 15000 });
    await checkNotice('offline', /本机缓存/, '02-offline-reopen.png');

    assert.equal(await habit.locator('#plan-action').innerText(), '读 5 页书');
    await habit.locator('#done').click();
    await checkNotice('queued', /联网后自动同步/, '03-offline-habit.png');
    assert.ok(await page.evaluate(() => BookStarkMarketStore.pendingCount()) > 0);

    // Cold offline reload reads the queued data before any network access.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await habit.locator('#today-result').filter({ hasText: '完成' }).waitFor({ timeout: 8000 });

    // 4. COME BACK ONLINE — offline queue auto-syncs to server!
    await context.setOffline(false);
    await checkNotice('synced', /更改已同步/, '04-synced.png');
    // Wait until pendingCount drops to 0
    for (let i = 0; i < 40; i++) {
      const pending = await page.evaluate(() => window.BookStarkMarketStore.pendingCount());
      if (pending === 0) break;
      await page.waitForTimeout(200);
    }
    assert.equal(await page.evaluate(() => window.BookStarkMarketStore.pendingCount()), 0, 'offline queue must drain on reconnect');

    // Verify in a brand-new clean context (zero cache!) that server received the offline-created entry!
    const cleanCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' });
    const cleanPage = await cleanCtx.newPage();
    await cleanCtx.request.post(origin + '/api/login', { data: { account: 'admin', password } });
    await cleanPage.goto(origin + '/tools/run/' + toolId, { waitUntil: 'networkidle' });
    const cleanFrame = cleanPage.frameLocator('#marketFrameHost iframe');
    await cleanFrame.locator('#today-result').filter({ hasText: '完成' }).waitFor({ timeout: 10000 });
    await cleanPage.goto(vaultURL, { waitUntil: 'networkidle' });
    await unlock(cleanFrame);
    await checkEntry(cleanFrame, updatedPassword);
    await cleanCtx.close();

    // 5. Clearing the cache in another tab must revoke the open view and
    // erase the copy. The next online visit can fetch the original again.
    const settings = await context.newPage();
    await settings.goto(origin + '/home', { waitUntil: 'networkidle' });
    await page.bringToFront();
    await page.goto(vaultURL, { waitUntil: 'networkidle' });
    await unlock(vault);
    assert.deepEqual(await vaultStorage(page, vaultId), storedVault);
    await settings.evaluate(() => window.BookStarkPWA.clearCaches('all'));
    await page.locator('#marketFrameHost iframe').waitFor({ state: 'detached', timeout: 5000 });
    assert.equal((await vaultStorage(page, vaultId)).envelopes, 0);
    await page.reload({ waitUntil: 'networkidle' });
    await unlock(vault);
    await checkEntry(vault, updatedPassword);
    assert.deepEqual(await vaultStorage(page, vaultId), storedVault);

    // 6. Sign-out must lock any open offline tool and prevent cached launches.
    const loggedOut = settings.waitForResponse(res =>
      new URL(res.url()).pathname === '/api/logout' && res.request().method() === 'POST');
    await settings.evaluate(() => window.logout());
    assert.ok((await loggedOut).ok(), 'server logout failed');
    await settings.waitForURL(url => ['/shares', '/login'].includes(url.pathname), { timeout: 10000 });
    await page.locator('#marketFrameHost iframe').waitFor({ state: 'detached', timeout: 5000 });
    await settings.close();
    assert.equal((await vaultStorage(page, vaultId)).envelopes, 0, 'sign-out must clear cached vaults');
    await context.setOffline(true);
    await page.goto(origin + '/tools/run/' + toolId, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: '暂时无法连接 BookStark' }).waitFor({ state: 'visible', timeout: 10000 });
    await page.goto(vaultURL, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: '暂时无法连接 BookStark' }).waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('#marketFrameHost iframe').count(), 0);

    assert.equal(pageErrors.length, 0, 'unexpected page errors: ' + pageErrors.join('; '));
    console.log(
      'PWA_OFFLINE_TOOLS_E2E_PASSED',
      JSON.stringify({ toolId, vaultId, cachedAssetsCount, synced: true, vaultReadOnly: true, vaultRefreshed: true })
    );
  } catch (error) {
    await page.screenshot({ path: path.join(outDir, 'failure.png') }).catch(() => {});
    console.error('Page errors', pageErrors, await page.evaluate(() => [location.pathname, document.body.innerText.slice(0, 250)]).catch(() => null));
    throw error;
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
