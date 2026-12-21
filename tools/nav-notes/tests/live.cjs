const assert = require('node:assert/strict');
const typeNote = require('./type-note.cjs');

module.exports = async function live({browser,url,errors}) {
  for (const width of [1440,390,320]) {
    const page = await browser.newPage({viewport:{width,height:740},hasTouch:width<500,isMobile:width<500});
    page.setDefaultTimeout(4000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
    const click = sel => width < 500 ? page.tap(sel) : page.click(sel);
    await page.goto(url);
    await click('[data-view-tab=notes]');
    await click('#write');
    const text = '#设计 ## 本周计划\n**上线** *测试* ~~旧~~ ==重点==\n- [x] 审核\n- [ ] 部署\n```\n- [ ] 示例\n```';
    await typeNote(page,'#noteInput',text);
    const form = page.locator('#noteComposer');
    for (const fmt of ['h2','bold','italic','strike','highlight','done']) {
      assert.equal(await form.locator('.live-'+fmt).count(),1,fmt);
    }
    const tasks = form.locator('.live-task');
    assert.equal(await tasks.count(),2);
    await click('#noteComposer .live-task:not(:checked)');
    const done = text.replace('[ ] 部署','[x] 部署');
    assert.equal(await page.inputValue('#noteInput'),done);
    await click('#noteComposer [data-source]');
    assert.equal(await tasks.count(),0);
    assert.equal(await form.locator('.cm-line').first().textContent(),'#设计 ## 本周计划');
    await click('#noteComposer [data-source]');
    assert.equal(await form.locator('.live-task:checked').count(),2);
    await click('#submitNoteBtn');
    await click('.memo-card:first-of-type h3');
    assert.equal(await page.inputValue('#editNoteText'),done);
    assert.equal(await page.locator('#editNoteForm .live-task:checked').count(),2);
    await click('#editNoteForm .live-task');
    assert.equal(await page.inputValue('#editNoteText'),done.replace('[x] 审核','[ ] 审核'));
    await page.keyboard.press('Control+z');
    assert.equal(await page.inputValue('#editNoteText'),done);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.close();
  }
  console.log('PASS: live Markdown, source round trip, task toggles and undo on desktop and touch');
};
