const assert = require('node:assert/strict');

module.exports = async function modern({ browser, url, errors }) {
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: width > 740 ? 900 : 844 },
      hasTouch: width < 740,
      isMobile: width < 740,
    });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(4500);
    await page.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
    await page.goto(url);
    const tile = page.locator('.url-tile').first();
    await tile.waitFor();
    const description = tile.locator('.intro');
    assert(await description.isHidden());
    assert((await tile.locator('a').getAttribute('title')).includes(await description.textContent()));
    if (width === 1440) {
      await tile.hover();
      await tile.locator('.link-more').click();
      assert.equal(await page.textContent('.link-intro'), await description.textContent());
      await page.keyboard.press('Escape');
    }
    await page.click('#linkLayout');
    assert(await description.isVisible());
    await page.reload();
    await description.waitFor();
    assert.equal(await page.getAttribute('#urlGrid', 'data-layout'), 'list');
    assert.equal(await tile.locator('.link-host').textContent(), await tile.locator('a').getAttribute('href'));
    await page.evaluate(() => {
      document.querySelector('.intro').textContent = 'a'.repeat(240);
      document.querySelector('.u-txt strong').textContent = '很长的网址名称'.repeat(8);
    });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.click('#linkLayout');
    assert(await description.isHidden());
    await page.click('[data-view-tab=notes]');
    await page.click('#write');
    await page.click('#noteComposer [data-insert=task]');
    await page.keyboard.insertText('整理网址');
    await page.keyboard.press('Enter');
    assert.equal(await page.inputValue('#noteInput'), '- [ ] 整理网址\n- [ ] ');
    await page.keyboard.press('Enter'); // Empty task ends the list.
    await page.click('#noteComposer [data-insert=code]');
    await page.keyboard.insertText('docker ps');
    assert.equal(await page.inputValue('#noteInput'), '- [ ] 整理网址\n`docker ps`');
    await page.click('#submitNoteBtn');
    const memo = page.locator('.memo-card').first();
    await memo.locator('.task').waitFor();
    assert.equal(await memo.locator('code').textContent(), 'docker ps');
    await page.click('[data-edit-mode=notes]');
    await memo.click();
    await page.click('#editNoteForm [data-insert=link]');
    assert((await page.inputValue('#editNoteText')).endsWith('[链接文字](https://)'));
    await page.close();
  }
  console.log('PASS: grid/list preferences, long descriptions, quick menu and note insertion at 1440/390/320');
};
