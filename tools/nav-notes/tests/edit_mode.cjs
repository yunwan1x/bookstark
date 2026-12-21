const typeNote = require('./type-note.cjs');
const assert = require('node:assert/strict');

module.exports = async function editMode({ browser, url, errors }) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('popup', () => errors.push('Editing opened a website'));
  await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  const cdp = await page.context().newCDPSession(page);
  async function hold(locator, dialog) {
    const rect = await locator.boundingBox();
    const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.waitForTimeout(650);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForSelector(dialog === '#noteDialog' ? '#memoGrid #editNoteForm' : dialog + '[open]');
  }
  async function toggle(on) {
    const control = page.getByRole('switch', { name: on ? '整理' : '完成' });
    const add = page.locator('#addLinkBtn');
    const bounds = await control.boundingBox();
    if (on) {
      const create = await add.boundingBox();
      assert(bounds.x + bounds.width <= create.x);
      assert(create.x + create.width <= 390);
    }
    await control.tap();
    assert.equal(await page.locator('[data-edit-mode=nav]').isChecked(), on);
    assert.equal(await add.isVisible(), !on);
  }
  await page.goto(url);
  await page.waitForSelector('.url-tile');
  assert.equal(await page.locator('.u-edit-btn,.memo-more,.memo-ops').count(), 0);
  const tile = page.locator('.url-tile').first();
  await hold(tile, '#linkActions');
  await page.tap('#quickLinkEdit');
  await page.tap('#linkDialog .icon-close');
  await toggle(true);
  await tile.tap(); assert.equal(await tile.getAttribute('aria-pressed'), 'true');
  await toggle(false);
  assert.equal(await tile.getAttribute('role'), null);
  await page.tap('[data-view-tab=notes]');
  const note = page.locator('.memo-card').first();
  await hold(note, '#noteDialog');
  const original = await page.inputValue('#editNoteText');
  await typeNote(page, '#editNoteText', '不要保存');
  if (!await page.isVisible('#archiveNote')) await page.tap('#editExtras summary');
  await page.tap('#archiveNote');
  await page.tap('#editNoteForm .modal-foot [data-cancel-edit]');
  await note.tap();
  assert.equal(await page.inputValue('#editNoteText'), original);
  assert.equal(await page.getAttribute('#archiveNote', 'aria-pressed'), 'false');
  await typeNote(page, '#editNoteText', '#测试 需要归档');
  if (!await page.isVisible('#archiveNote')) await page.tap('#editExtras summary');
  await page.tap('#archiveNote');
  await page.tap('#editNoteForm [type=submit]');
  await page.tap('#tagRail [data-filter-tag=ARCHIVED]');
  await page.locator('.memo-card', { hasText: '需要归档' }).tap();
  assert.equal(await page.getAttribute('#archiveNote', 'aria-pressed'), 'true');
  if (!await page.isVisible('#pinNote')) await page.tap('#editExtras summary');
  await page.tap('#pinNote');
  assert.equal(await page.getAttribute('#archiveNote', 'aria-pressed'), 'false');
  await page.tap('#editNoteForm [type=submit]');
  await page.tap('#tagRail [data-filter-tag=PINNED]');
  const pinned = page.locator('.memo-card', { hasText: '需要归档' });
  await pinned.press('Enter');
  if (!await page.isVisible('#deleteNote')) await page.tap('#editExtras summary');
  await page.tap('#deleteNote');
  await page.tap('#deleteDialog [value=cancel]');
  assert(await page.isVisible('#memoGrid #editNoteForm'));
  if (!await page.isVisible('#deleteNote')) await page.tap('#editExtras summary');
  await page.tap('#deleteNote');
  await page.tap('#deleteDialog [value=delete]');
  await pinned.waitFor({ state: 'detached' });
  await page.reload();
  await page.waitForSelector('#notesSection');
  assert.equal(await page.locator('.memo-card').count(), 1);
  assert.equal(await page.locator('[data-edit-mode=notes]').count(), 0);
  await page.close();
  console.log('PASS: touch hold, edit mode, cancel, archive, restore, pin and confirmed delete');
};
