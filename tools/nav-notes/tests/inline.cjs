const typeNote = require('./type-note.cjs');
const assert = require('node:assert/strict');

module.exports = async function inline({ browser, url, errors }) {
  for (const width of [1440, 390, 320]) {
    const mobile = width < 500;
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 700 : 900 }, isMobile: mobile, hasTouch: mobile,
    });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(4500);
    await page.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
    await page.goto(url);
    const click = selector => mobile ? page.tap(selector) : page.click(selector);
    await click('[data-view-tab=notes]');
    await click('#write');
    await typeNote(page, '#noteInput', '#工作 原始内容');
    await click('#submitNoteBtn');
    const body = '.memo-card:first-of-type .memo-line';
    await click(body);
    const input = page.locator('#editNoteForm .cm-content');
    const form = page.locator('#memoGrid #editNoteForm');
    assert(await form.isVisible());
    assert.equal(await page.textContent("#editTags span"), "#工作");
    assert(await page.isHidden("#deleteNote"));
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.equal(await page.locator('.memo-card:visible').count(), 2);
    await input.press('Control+Alt+2');
    assert.equal(await page.inputValue('#editNoteText'), '#工作 ## 原始内容');
    await typeNote(page, '#editNoteText', '内容');
    await input.press('Control+a');
    const tool = name => click('#editNoteForm .insert-tools [data-insert=' + name + ']');
    await tool('bold');
    assert.equal(await page.inputValue('#editNoteText'), '**内容**');
    await input.press('Control+z');
    assert.equal(await page.inputValue('#editNoteText'), '内容');
    await input.press('Control+Shift+z');
    assert.equal(await page.inputValue('#editNoteText'), '**内容**');
    await typeNote(page, '#editNoteText', '网站');
    await input.press('Control+a');
    await input.press('Control+k');
    assert.equal(await page.inputValue('#editNoteText'), '[网站](https://)');
    assert(await page.isHidden('.palette'));
    await typeNote(page, '#editNoteText', '');
    await page.keyboard.insertText('/');
    await click('#editNoteForm .format-menu [data-insert=table]');
    assert((await page.inputValue('#editNoteText')).startsWith('| 列一'));
    await typeNote(page, '#editNoteText', '周报\n甲\n乙');
    await input.press('Control+End');
    for (let i = 0; i < 3; i++) await input.press('Shift+ArrowLeft');
    await input.press('Control+Shift+7');
    assert.equal(await page.inputValue('#editNoteText'), '周报\n1. 甲\n2. 乙');
    const text = '#工作 ## 周报\n**重点** *斜体* ~~过时~~ ==高亮==\n> 引用\n- 项目\n1. 序号\n' +
      '[文档](https://example.org)\n---\n| A | B |\n| --- | --- |\n| 甲 | 乙 |\n' +
      '- [ ] 发布\n```sh\n- [ ] 示例\n```\n<img src=x> [拒绝](javascript:void)';
    await typeNote(page, '#editNoteText', text);
    assert.equal(await form.locator('[data-preview], .md-preview').count(), 0);
    assert.equal(await form.locator('.live-cell').count(), 4);
    if (mobile) {
      await page.setViewportSize({ width, height: 420 });
      await input.focus();
      const bar = await form.locator('.insert-tools').boundingBox();
      assert(bar.height <= 56 && bar.y + bar.height <= 421 && bar.y >= 355);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.reload();
    await click(body);
    assert.equal(await page.inputValue('#editNoteText'), text);
    await input.press('Control+Enter');
    const card = page.locator('.memo-card').first();
    for (const selector of ['h3', 'strong', 'em', 's', 'mark', 'blockquote', 'hr', 'table', 'code', '.task'])
      assert.equal(await card.locator(selector).count(), 1, selector);
    assert.equal(await card.locator('img,script,a:not([href^="https://example.org"])').count(), 0);
    assert.equal(await card.locator('a').count(), 1);
    await card.locator('.task input').check();
    assert(await card.locator('.task input').isChecked());
    assert(await page.isHidden('#editNoteForm'));
    await page.close();
  }
  console.log('PASS: inline Markdown, live formatting, draft recovery, hotkeys, touch toolbar and task offsets');
};
