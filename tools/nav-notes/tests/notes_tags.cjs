const assert = require('node:assert/strict');

module.exports = async function notesTags({ browser, url, errors }) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true,
  });
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (r) => r.request().url().startsWith(url) ? r.continue() : r.abort());
  const key = 'bookstark_nav_notes_v1';
  const read = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).notes, key);
  const row = (name) => page.locator('#tagChoices [data-key="' + name + '"]');
  const note = (id) => page.locator('[data-note-id="' + id + '"]');
  const tap = (selector) => page.tap(selector);
  const long = 'W'.repeat(24);
  const literal = 'https://example.org/#工作\n`echo #工作`\n```sh\n#工作\n```\ndocker logs web #工作';
  const contents = [
    '#工作 #项目 周报\n' + literal, '#工作 进度 #工作组', '#工作 昨天的会议', '未整理',
    '#ALL 特殊名称', '#' + long + ' 长标签', '#试用', '今天在 #试用 记录',
    '#未分类 显式标签', '#归档专用 历史记录',
  ];
  const notes = contents.map((content, i) => ({
    id: String(i), content, pinned: i === 0, archived: i === 2 || i === 9,
    createdAt: 339 - i, updatedAt: 449 - i, extra: 'unchanged',
  }));
  await page.goto(url + '/tool.json');
  await page.evaluate(({ key, notes }) => {
    localStorage.setItem(key, JSON.stringify({
      notes, links: [], envs: [{ id: 'public', name: '公网', color: 'blue' }], defaultEnv: 'public',
    }));
  }, { key, notes });
  await page.goto(url);
  await tap('[data-view-tab=notes]');
  assert.equal(await page.locator('.memo-card').count(), 8);
  const fits = () => page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth &&
    ['tagRail', 'tagRailList', 'tagDialog', 'tagChoices', 'tagDetails'].every((id) => {
      const el = document.getElementById(id);
      return el.scrollWidth <= el.clientWidth + 1;
    }));
  assert(await fits());
  assert.equal(await page.locator('#tagRail button:visible').count(), 4);
  await tap('#openTags');
  assert(await fits());
  assert.equal(await row('工作').locator('small').textContent(), '2');
  assert.equal(await row('归档专用').count(), 0);
  await row(':untagged').tap();
  assert.equal(await page.locator('.memo-card').count(), 1);
  assert(await note(3).isVisible());
  await tap('#openTags');
  await row('#ALL').tap();
  assert.equal(await page.locator('.memo-card').count(), 1);
  assert(await note(4).isVisible());
  await tap('#openTags');
  await page.fill('#tagSearch', 'WWW');
  await row(long).tap();
  assert(await note(5).isVisible());
  assert(await fits());
  await tap('#openTags');
  await page.fill('#tagSearch', '#工作');
  await row('工作').tap();
  assert.equal(await page.locator('.memo-card').count(), 2);

  // Only the draft changes until the note is submitted.
  await tap('#write');
  assert.equal(await page.inputValue('#noteInput'), '#工作 ');
  await tap('#composeTags');
  await row('工作').tap();
  await tap('#applyTags');
  assert.equal(await page.inputValue('#noteInput'), '');
  await page.fill('#noteInput', '#工作 草稿');
  await tap('#composeTags');
  await row('工作').tap();
  await tap('#tagCancel');
  assert.equal(await page.inputValue('#noteInput'), '#工作 草稿');
  await tap('#composeTags');
  await page.fill('#tagSearch', '有 空格');
  assert.equal(await page.locator('[data-create]').count(), 0);
  await page.fill('#tagSearch', '新标签');
  await tap('[data-create="新标签"]');
  await row('项目').tap();
  assert.equal(await page.textContent('#tagSummary'), '已选 3 个');
  assert(await fits());
  await tap('#applyTags');
  assert.equal(await page.inputValue('#noteInput'), '#新标签 #项目 #工作 草稿');
  assert.deepEqual(await read(), notes);
  await tap('#submitNoteBtn');
  assert.equal((await read())[0].content, '#新标签 #项目 #工作 草稿');

  // A nested picker must not save or cancel its parent editor.
  await tap('[data-edit-mode=notes]');
  await note(0).tap();
  await tap('#editTags');
  await row('工作').tap();
  await tap('#applyTags');
  assert(await page.isVisible('#memoGrid #editNoteForm'));
  assert.equal(await page.inputValue('#editNoteText'), '#项目 周报\n' + literal);
  await tap('#editNoteForm .icon-close');
  assert.deepEqual((await read()).slice(1), notes);
  await tap('[data-edit-mode=notes]');

  await page.setViewportSize({ width: 390, height: 844 });
  await tap('#openTags');
  await tap('#manageTags');
  assert.equal(await row('工作').locator('small').textContent(), '4');
  assert.equal(await row('归档专用').count(), 1);
  await row('工作').tap();
  assert.match(await page.innerText('#tagUsage'), /4 条速记.*1 条已归档/);
  await page.fill('#renameTag', '日常');
  // Simulate a quota error. The stored and in-memory versions must both survive.
  await page.evaluate(() => {
    window.saveItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw Error('quota'); };
  });
  await tap('#saveTag');
  assert(await page.isVisible('#tagDetails'));
  assert.deepEqual((await read()).slice(1), notes);
  await page.evaluate(() => { Storage.prototype.setItem = window.saveItem; });
  await tap('#tagBack');
  await row('工作').tap();
  await page.fill('#renameTag', '日常');
  await tap('#saveTag');
  await row('日常').tap();
  await page.selectOption('#mergeTag', '项目');
  assert.equal(await page.inputValue('#renameTag'), '项目');
  assert.equal(await page.textContent('#saveTag'), '确认合并');
  await tap('#saveTag');
  const merged = await read();
  assert.equal(merged[0].content, '#新标签 #项目 草稿');
  assert.deepEqual(merged[1], { ...notes[0], content: '#项目 周报\n' + literal });
  assert.deepEqual(merged[2], { ...notes[1], content: '#项目 进度 #工作组' });
  assert.deepEqual(merged[3], { ...notes[2], content: '#项目 昨天的会议' });
  assert.deepEqual(merged.slice(4), notes.slice(3));
  await row('试用').tap();
  await tap('#removeTag');
  assert.equal(await page.textContent('#saveTag'), '确认移除');
  assert.deepEqual(await read(), merged);
  await tap('#saveTag');
  const after = await read();
  assert.equal(after.length, notes.length + 1);
  assert.equal(after[7].content, '试用');
  assert.equal(after[8].content, '今天在 试用 记录');
  await tap('#tagClose');
  assert.match(await page.textContent('#activeFilterBar'), /#项目/);
  await page.reload();
  await page.waitForSelector('#notesSection');
  assert.deepEqual(await read(), after);
  await page.close();
  console.log('PASS: mobile tag filters, drafts, bulk rename/merge/removal, rollback and persistence');
};
