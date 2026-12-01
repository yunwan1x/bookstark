const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

const web = process.env.BOOKSTARK_REMOTE_DESKTOP_TEST_DIR || path.join(__dirname, '../web');

async function openTool(page) {
  await page.route('http://localhost/**', async route => {
    const name = path.basename(new URL(route.request().url()).pathname);
    const file = path.join(web, name || 'index.html');
    if (existsSync(file)) await route.fulfill({ path: file });
    else await route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost/');
}

test('remote desktop offers only the picture-in-picture modes available to the browser', async () => {
  const browser = await chromium.launch();
  try {
    for (const systemPip of [true, false]) {
      const page = await browser.newPage();
      try {
        if (!systemPip) {
          await page.addInitScript(() => {
            Object.defineProperty(HTMLVideoElement.prototype, 'requestPictureInPicture', { value: undefined });
          });
        }
        await openTool(page);
        await page.evaluate(() => {
          const app = window.__remoteDesktopApp;
          const viewportEl = document.createElement('div');
          document.getElementById('viewportHost').append(viewportEl);
          app.sessions.set('fixture', {
            id: 'fixture', protocol: 'vnc', status: 'connected', profile: { name: 'Test desktop' },
            viewportEl, setScaleMode() {},
          });
          app.activeSessionId = 'fixture';
          app.refreshChrome();
        });

        await page.locator('#btnPip').click();
        if (systemPip) {
          assert.equal(await page.locator('#btnPipSystem').isVisible(), true);
          await page.locator('#btnPipInApp').click();
        } else {
          assert.equal(await page.locator('#pipMenu').isVisible(), false);
          assert.equal(await page.locator('#btnPipSystem').isVisible(), false);
        }
        const floating = page.locator('.pip-win');
        await floating.waitFor();
        assert.equal(await floating.locator('.js-pip-os').isVisible(), systemPip);
        assert.equal(await page.locator('#toastRoot .toast.err').count(), 0);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
});

test('password toggles mask new dialogs and protocol buttons use library icons', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await openTool(page);
    assert.equal(await page.locator('#btnWelcomeNewRdp i.fa-brands.fa-windows').count(), 1);
    assert.equal(await page.locator('#btnWelcomeNewAndroid i.fa-brands.fa-android').count(), 1);
    await page.locator('#btnNewConn').click();
    const connection = page.locator('#connModal');
    const password = page.locator('#fPassword');
    const toggle = page.locator('button[aria-controls="fPassword"]');
    await password.fill('fixture-only');
    assert.equal(await password.getAttribute('type'), 'password');
    await toggle.click();
    assert.equal(await connection.isVisible(), true);
    assert.equal(await password.getAttribute('type'), 'text');
    assert.equal(await password.inputValue(), 'fixture-only');
    assert.equal(await toggle.locator('.fa-eye-slash').count(), 1);
    await toggle.click();
    assert.equal(await password.getAttribute('type'), 'password');
    await toggle.click();
    await page.locator('#btnCancelConn').click();
    await page.locator('#btnNewConn').click();
    assert.equal(await password.getAttribute('type'), 'password');
    assert.equal(await password.inputValue(), '');
    assert.equal(await page.locator('#connForm .password-toggle').count(), 4);
    assert.equal(await page.locator('#fRdpVdrive, #fdPaneVdrive').count(), 0);
    assert.equal(await page.locator('#clipFileInput').count(), 1);
    await page.locator('#btnCancelConn').click();
    await page.evaluate(() => { void window.__remoteDesktopApp.promptAuthModal('Test login', false, ''); });
    const auth = page.locator('#authPass');
    await auth.fill('fixture-only');
    await page.locator('button[aria-controls="authPass"]').click();
    assert.equal(await auth.getAttribute('type'), 'text');
    await page.locator('#btnAuthCancel').click();
    assert.equal(await auth.getAttribute('type'), 'password');
    assert.equal(await auth.inputValue(), '');
  } finally {
    await browser.close();
  }
});
