const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;

(async () => {
 const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
 try {
  const lan = new URL(origin);
  lan.hostname = 'bookstark-lan.test';
  const lanPage = await browser.newPage({ serviceWorkers: 'block' });
  lanPage.setDefaultTimeout(10000);
  try {
   await lanPage.route(lan.origin+'/**', async route => {
    const request = route.request(), url = new URL(request.url());
    const response = await route.fetch({
     url: origin+url.pathname+url.search,
     headers: {...await request.allHeaders(), host: lan.host},
     maxRedirects: 0,
    });
    await route.fulfill({response});
   });
   await lanPage.goto(lan.origin+'/tools?type=markdown');
   assert.deepEqual(await lanPage.evaluate(() => ({
    secure: isSecureContext, uuid: typeof crypto.randomUUID, random: typeof crypto.getRandomValues,
   })), {secure: false, uuid: 'undefined', random: 'function'});
   const editor = lanPage.locator('#localMarkdown .cm-content');
   await editor.click();
   await lanPage.keyboard.type('LAN draft');
   await lanPage.waitForFunction(() => document.querySelector('#toolsStatus').dataset.state === 'saved');
   const lanDraft = new URL(lanPage.url()).searchParams.get('draft');
   assert.match(lanDraft, /^[a-f0-9]{32}$/);
   await lanPage.reload();
   await editor.filter({hasText: 'LAN draft'}).waitFor();
   assert.equal(new URL(lanPage.url()).searchParams.get('draft'), lanDraft);
  } finally {
   await lanPage.context().close();
  }
  console.log('A LAN HTTP draft was created, saved and reopened with IndexedDB');
 } finally {
  await browser.close();
 }
})().catch(error => { console.error(error); process.exitCode = 1; });
