'use strict';

const assert = require('node:assert/strict');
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

    // The vault uses online-only secrets. It may cache code, never credentials.
    await page.goto(origin + '/tools/run/' + vaultId, { waitUntil: 'networkidle' });
    const vault = page.frameLocator('#marketFrameHost iframe');
    await vault.locator('#masterPassword').fill('OfflineMaster#2026');
    await vault.locator('#confirmMasterPassword').fill('OfflineMaster#2026');
    await vault.locator('#lockSubmitBtn').click();
    await vault.locator('#workspace').waitFor({ state: 'visible', timeout: 15000 });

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

    await page.goto(origin + '/tools/run/' + vaultId, { waitUntil: 'domcontentloaded' });
    await checkNotice('unavailable', /凭据/, '00-online-only.png');
    await vault.locator('#retryVaultLoad').waitFor({ state: 'visible', timeout: 6000 });
    assert.ok(await vault.locator('#lockForm').isHidden(), 'failed credential read must not offer to overwrite the vault');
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
    await cleanPage.goto(origin + '/tools/run/' + vaultId, { waitUntil: 'networkidle' });
    await cleanFrame.locator('#masterPassword').fill('OfflineMaster#2026');
    await cleanFrame.locator('#lockSubmitBtn').click();
    await cleanFrame.locator('#workspace').waitFor({ state: 'visible', timeout: 15000 });
    await cleanCtx.close();

    // 5. Sign-out must lock any open offline tool and prevent cached launches.
    await page.evaluate(() => window.BookStarkPWA.clearSessionCache());
    assert.equal(await page.locator('#marketFrameHost iframe').count(), 0);
    await context.setOffline(true);
    await page.goto(origin + '/tools/run/' + toolId, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: '暂时无法连接 BookStark' }).waitFor({ state: 'visible', timeout: 10000 });

    assert.equal(pageErrors.length, 0, 'unexpected page errors: ' + pageErrors.join('; '));
    console.log(
      'PWA_OFFLINE_TOOLS_E2E_PASSED',
      JSON.stringify({ toolId, vaultId, cachedAssetsCount, synced: true })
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
