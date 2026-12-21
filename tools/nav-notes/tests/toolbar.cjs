const assert = require('node:assert/strict');

module.exports = async function toolbar({browser,url,errors}) {
  for (const width of [320,390,1440]) {
    const touch = width < 500;
    const p = await browser.newPage({viewport:{width,height:740},hasTouch:touch,isMobile:touch});
    p.setDefaultTimeout(4000);
    p.on('pageerror',e => errors.push(e.message));
    await p.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
    const click = selector => touch ? p.tap(selector) : p.click(selector);
    await p.goto(url);
    await click('#envTrigger');
    await click('#manageNetworks');
    await click('#addNetwork');
    await p.locator('#networkRows input').last().fill('测试');
    await click('#saveNetworks');
    await click('#envTrigger');
    await click('.env-pill:last-child');
    await click('#addLinkBtn');
    await p.fill('.custom-address input','https://stage.example.org');
    await p.fill('#linkDefaultUrlInput','https://example.org');
    await p.fill('#linkTitleInput','工具栏测试');
    await click('#linkForm [type=submit]');
    await p.reload();
    const site = p.locator('.url-tile',{hasText:'工具栏测试'}).locator('a');
    assert.equal(await site.getAttribute('href'),'https://stage.example.org/');
    await click('#envTrigger');
    await click('#manageNetworks');
    await click('#networkRows button');
    assert.equal(await p.locator('#networkRows input').count(),3);
    await p.locator('#networkRows input').last().fill('重命名测试环境');
    await click('#saveNetworks');
    assert.equal(await p.innerText('#envTrigger'),'重命名测试环境');
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await click('#envTrigger');
    await click('[data-env-id=public]');
    assert.equal(await site.getAttribute('href'),'https://example.org/');
    await click('[data-edit-mode=nav]');
    await click('.url-tile');
    assert.equal(await p.innerText('#selectedCount'),'已选 1 项');
    assert.equal(await p.locator('#linkBatch').evaluate(el=>getComputedStyle(el).position==='fixed'),touch);
    await click('[data-edit-mode=nav]');
    assert(await p.isHidden('#linkBatch'));
    await p.close();
  }
  console.log('PASS: custom environment addresses, persistence, rename, deletion guard and responsive batch controls');
};
