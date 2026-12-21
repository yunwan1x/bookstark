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

        await page.locator("#moreTools").click();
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
    assert.equal(await page.locator('.proto-opt[data-proto=rdp] i.fa-brands.fa-windows').count(), 1);
    assert.equal(await page.locator('.proto-opt[data-proto=android] i.fa-brands.fa-android').count(), 1);
    await page.locator('.device-empty button').click();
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
    await page.locator('.device-empty button').click();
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

test('the full keyboard shows US shifted characters and sends the underlying keys', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 820 } });
    await openTool(page);
    await page.evaluate(() => {
      const app = window.__remoteDesktopApp;
      const events = [];
      window.virtualKeyEvents = events;
      app.sessions.set('keyboard', {
        id: 'keyboard', protocol: 'vnc', status: 'connected', profile: { name: 'Test keyboard' },
        sendKeyCode(code, pressed) { events.push([code, pressed]); },
      });
      app.activeSessionId = 'keyboard';
      app.refreshChrome();
    });
    await page.locator('#btnVkbd').click();
    await page.locator('#btnToggleFullKbd').click();
    const legends = await page.locator('#vkbdGrid .vk-dual-legend').evaluateAll(keys =>
      keys.map(key => [...key.children].map(legend => legend.textContent).join('')));
    assert.deepEqual(legends, [
      '~`', '!1', '@2', '#3', '$4', '%5', '^6', '&7', '*8', '(9', ')0', '_-', '+=',
      '{[', '}]', '|\\', ':;', '"\'', '<,', '>.', '?/',
    ]);
    const one = page.locator('#vkbdGrid [data-code="Digit1"]');
    const upper = await one.locator('.vk-shift-legend').boundingBox();
    const lower = await one.locator('span').last().boundingBox();
    assert.ok(upper && lower && upper.y < lower.y);
    await page.locator('#vkbdGrid [data-code="ShiftLeft"]').click();
    await one.click();
    await page.waitForFunction(() => window.virtualKeyEvents.length === 4);
    assert.deepEqual(await page.evaluate(() => window.virtualKeyEvents), [
      ['ShiftLeft', true], ['Digit1', true], ['Digit1', false], ['ShiftLeft', false],
    ]);
  } finally {
    await browser.close();
  }
});

test('device library, protocol forms and isolated device actions', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const shot = async name => {
      if (process.env.RD_SCREENSHOTS) await page.screenshot({ path: path.join(process.env.RD_SCREENSHOTS, name + '.png') });
    };
    await page.addInitScript(() => {
      const key = 'bookstark.remoteDesktop.profiles.v1';
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, JSON.stringify(['办公电脑', '家庭服务器', '小米手机', '设计工作站', '测试机'].map((name, i) => ({
        name, id: String(i), protocol: ['rdp','vnc','android'][i % 3], host: '192.168.1.' + (i + 1) * 10,
        port: [3389,5900,5555][i % 3], lastUsed: Date.now() - i * 3600000, hasSecret: i === 0
      }))));
    });
    await openTool(page);
    await page.waitForSelector('.device-card img');
    await page.waitForFunction(() => Array.from(document.images).every(img => img.naturalWidth));
    await page.hover('.device-row');
    await shot('library');
    assert.equal(await page.locator('#recentList .device-card').count(), 3);
    await page.click('[data-filter=vnc]');
    assert.equal(await page.locator('.device-row').count(), 2);
    await page.click('[data-filter=all]');
    await page.fill('#searchInput', '办公');
    assert.equal(await page.locator('.device-row').count(), 1);
    await page.click('#hostList .device-more');
    await page.getByText('复制配置', {exact:true}).click();
    assert.equal(await page.inputValue('#fId'), '');
    assert.equal(await page.inputValue('#fPassword'), '');
    assert.equal(await page.isChecked('#fSaveSecret'), false);
    await page.click('#btnCancelConn');
    await page.fill('#searchInput', '');
    await page.click('#btnNewConn');
    await page.fill('#fHost', 'test.local');
    await shot('new');
    assert.ok(await page.isHidden('#fName'));
    await page.click('#advanced summary');
    await shot('advanced');
    await page.click('[data-channel=ssh]');
    await page.selectOption('#fSshAuth', 'key');
    assert.ok(await page.isVisible('#fSshKey'));
    await page.click('[data-channel=direct]');
    await page.click('[data-proto=android]');
    assert.equal(await page.inputValue('#fPort'), '5555');
    assert.ok(await page.isHidden('#fUsername'));
    await page.click('#btnSaveOnly');
    await page.waitForSelector('#connModal[hidden]', {state:'attached'});
    await page.click('[data-layout=grid]');
    await page.reload();
    assert.equal(await page.locator('#hostList .device-card').count(), 6);
    await page.click('[data-layout=list]');
    await page.setViewportSize({width:390,height:844});
    await shot('mobile-devices');
    await page.fill('#searchInput', 'test.local');
    await page.click('#hostList .device-more');
    await page.click('#deviceMenu button:last-child');
    await page.click('#confirmDelete');
    await page.waitForSelector('.device-empty');
    assert.equal(await page.evaluate(() => window.__remoteDesktopApp.sessions.size), 0);
    await page.click('#btnNewConn');
    await page.click('#advanced summary');
    await page.click('[data-channel=ssh]');
    await shot('mobile-ssh');
    assert.ok(await page.evaluate(() => {
      const el = document.querySelector('#connModal .modal-card');
      return el.scrollWidth <= el.clientWidth;
    }));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('dock switches surfaces, snaps to edges and clears input state across sessions', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{ width:390, height:844 }, hasTouch:true});
    page.setDefaultTimeout(5500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openTool(page);
    await page.evaluate(() => {
      const app = window.__remoteDesktopApp;
      window.actions = [];
      for (const protocol of ['android','rdp','vnc']) {
        const viewportEl = document.createElement('div');
        document.querySelector('#viewportHost').append(viewportEl);
        app.sessions.set(protocol, {
          protocol, id:protocol, status:'connected', profile:{ id:protocol, name:protocol, protocol },
          viewportEl, adbPath:'/sdcard', adbFiles:[], remoteFiles:[], localFiles:[], downloads:new Map(),
          sendAction(action) { window.actions.push(action); },
          loadAdbDir(dir) { window.actions.push(dir); },
          setScaleMode() {}, sendKeyCode() {}, destroy() {}
        });
      }
      app.selectSession('android');
    });
    await page.tap('[data-act=home]');
    await page.tap('#btnFiles');
    assert.ok(await page.isVisible('#fdPaneAndroid'));
    assert.deepEqual(await page.evaluate(() => window.actions), ['home','/sdcard']);
    await page.tap('#btnClipboard');
    assert.ok(await page.isHidden('#fileDrawer'));
    await page.fill('#clipTextarea','fixture');
    await page.tap('#btnTouchMode');
    assert.ok(await page.isHidden('#clipboardPopover'));
    assert.ok(await page.isVisible('#touchpadDeck'));
    await page.tap('#btnVkbd');
    assert.ok(await page.isHidden('#touchpadDeck'));
    await page.fill('#vkbdImeInput', 'pending');
    await page.locator('.s-tab').nth(1).tap();
    assert.ok(await page.isHidden('#vkbdContainer'));
    assert.equal(await page.inputValue('#vkbdImeInput'), '');
    assert.equal(await page.inputValue('#clipTextarea'), '');
    await page.tap('#btnFiles');
    await page.tap('[data-files=receive]');
    assert.ok(await page.isVisible('#remoteFilesList'));
    assert.ok(await page.isHidden('#clipDropArea'));
    await page.tap('#btnCloseFileDrawer');
    await page.tap('#devicesToggle');
    assert.ok(await page.isVisible('#welcomeView'));
    assert.ok(await page.isHidden('#floatingToolbar'));
    await page.tap('#devicesToggle');
    await page.setViewportSize({width:1280,height:800});
    const grip = page.locator('#grip');
    const start = await grip.boundingBox();
    await page.mouse.move(start.x+8, start.y+8);
    await page.mouse.down();
    await page.mouse.move(38,75,{steps:5});
    await page.mouse.up();
    await page.mouse.move(900,400);
    await page.waitForSelector('#floatingToolbar.resting');
    await grip.tap();
    await page.click('#btnClipboard');
    const pop = await page.locator('#clipboardPopover').boundingBox();
    assert.ok(pop.x >= 0 && pop.y >= 0 && pop.x+pop.width <= 1280);
    assert.ok((await grip.boundingBox()).y < 120);
    await page.locator('.s-tab').last().click();
    assert.ok(await page.isHidden('#btnFiles'));
    assert.ok(await page.isHidden('#audioControlWrap'));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
