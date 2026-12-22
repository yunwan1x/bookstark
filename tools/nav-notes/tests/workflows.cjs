const typeNote = require('./type-note.cjs');
const assert = require('node:assert/strict');

module.exports = async function workflows({ browser, url, errors }) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(4500);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.route('**/*', (r) => r.request().url().startsWith(url) ? r.continue() : r.abort());
  await page.addInitScript(() => {
    const storage = new Map();
    window.files = storage;
    window.BookStark = { files: {
      write: async (file, bytes) => storage.set(file, bytes),
      read: async (file) => { if (!storage.has(file)) throw Error('file_not_found'); return storage.get(file); },
      copy:async(src,dest)=>{if(!storage.has(src))throw Error('not_found');if(storage.has(dest))throw Error('already_exists');const bytes=Uint8Array.from(storage.get(src));storage.set(dest,bytes);return {path:dest,is_directory:false,size:bytes.length};},
      list: async dir => [...storage.keys()].filter(p=>p.startsWith(dir+'/')&&!p.slice(dir.length+1).includes('/')).map(path=>({path,is_directory:false})),
      remove: async file => {storage.delete(file);},
    } };
    HTMLCanvasElement.prototype.getContext = () => null;
    window.normalSave = Storage.prototype.setItem;
  });
  const click = (s) => page.tap(s);
  const escape = () => page.keyboard.press('Escape');
  const links = Array.from({ length: 16 }, (_, i) => ({
    id: 'l' + i, title: '测试站点' + i, group: i % 2 ? '乙组' : '甲组',
    defaultUrl: 'https://example.org/' + i, envUrls: i ? {} : { lan: 'https://example.net/' },
  }));
  const notes = Array.from({ length: 14 }, (_, i) => ({
    id: 'n' + i, content: '#测试 内容' + i + '\n第' + i + '次记录',
    createdAt: Date.now() - i * 86400000, updatedAt: Date.now() - i * 86400000, archived: i === 13,
  }));
  notes[0].content += '\n```md\n- [ ] 示例\n```\n- [x] 已完成\n- [ ] 真实待办';
  notes[1].content += '\ndocker images\ndocker ps';
  notes[2].content += '\n' + '很长的正文'.repeat(50) + '唯一命中';
  notes[3].content += '\n访问 https://sample.example.com/docs';
  const key = 'bookstark_nav_notes_v1';
  await page.goto(url + '/tool.json');
  await page.evaluate(({ key, links, notes }) => localStorage.setItem(key, JSON.stringify({
    schema: 1, links, notes, envs: [{ id: 'public', name: '公网' }, { id: 'lan', name: '内网' }],
    defaultEnv: 'public', custom: 99,
  })), { key, links, notes });
  await page.goto(url);
  const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  const failWrites = (fail) => page.evaluate((fail) => {
    Storage.prototype.setItem = fail ? () => { throw Error('quota'); } : window.normalSave;
  }, fail);
  const before = await read();
  await click('#envTrigger');
  assert.deepEqual(await page.locator('#envBar [role=radio]:visible').allInnerTexts(), ['公网', '内网']);
  assert(await page.isVisible('#manageNetworks'));
  await click('[data-env-id=lan] .dot');
  assert.equal(await page.getAttribute('[data-link-id=l0] a', 'href'), 'https://example.net/');
  assert.equal(await page.getAttribute('[data-env-id=lan]', 'aria-checked'), 'true');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.deepEqual(await read(), before);
  await page.reload();
  assert.equal(await page.getAttribute('[data-link-id=l0] a', 'href'), 'https://example.net/');
  await click('#envTrigger');
  await click('[data-env-id=public]');
  assert.equal(await page.getAttribute('[data-link-id=l0] a', 'href'), 'https://example.org/0');
  await page.click('[data-link-id=l0]', {button:'right'}); await click('#quickLinkEdit');
  await page.fill('#linkLanUrlInput', 'https://other.example.net/');
  await failWrites(true);
  await click('#linkForm [type=submit]');
  assert(await page.isVisible('#linkDialog'));
  assert.deepEqual(await read(), before);
  await failWrites(false);
  await escape();
  await click('#groupMore');
  await click('#manageGroups');
  await click('[data-name=甲组]');
  await page.fill('#groupName', '工作');
  await click('#saveGroup');
  await click('[data-name=乙组]');
  await page.selectOption('#mergeGroup', '工作');
  await click('#saveGroup');
  assert.equal((await read()).links.filter((l) => l.group === '工作').length, 16);
  await click('#sortLinks');
  const firstGrip = page.locator('#sortRows button').first();
  await firstGrip.press('ArrowDown');
  assert.equal((await read()).links[0].id, 'l1');
  await click('#sortRows [data-id=l1] input');
  await click('#sortRows [data-id=l0] input');
  await page.fill('#moveName', '常看');
  await click('#moveLinks');
  assert.deepEqual((await read()).links.slice(0, 2).map((l) => l.group), ['常看', '常看']);
  const menu = (id) => page.locator('#urlGrid [data-link-id=' + id + ']').click({ button: 'right' });
  await menu('l0');
  await click('#pinLink');
  assert.equal(await page.locator('.url-tile').first().getAttribute('data-link-id'), 'l0');
  await menu('l0');
  await click('#addRelated');
  await typeNote(page, '#editNoteText', '关联记录');
  await click('#editNoteForm [type=submit]');
  assert.equal((await read()).notes[0].linkId, 'l0');
  await menu('l0');
  await click('[data-jump]');
  assert(await page.isVisible('.located .relation[data-link-id=l0]'));
  await click('[data-view-tab=nav]');
  await click('#envTrigger');
  await click('[data-env-id=lan]');
  await click('[data-view-tab=notes]');
  assert.equal(await page.getAttribute('.relation[data-link-id=l0]', 'href'), 'https://example.net/');
  await click('#write');
  await typeNote(page, '#noteInput', '刷新保留这条草稿');
  await page.reload();
  await click('#write');
  assert.equal(await page.inputValue('#noteInput'), '刷新保留这条草稿');
  await typeNote(page, '#noteInput', '');
  await escape();
  assert.equal(await page.textContent('#todoCount'), '1');
  await click('#todoFilter');
  assert.equal(await page.locator('.memo-card').count(), 1);
  await failWrites(true);
  await click('[data-task-line]');
  assert.equal(await page.isChecked('[data-task-line]'), false);
  await failWrites(false);
  await click('[data-task-line]');
  assert.equal(await page.textContent('#todoCount'), '0');
  assert.match((await read()).notes.find((n) => n.id === 'n0').content, /- \[ \] 示例[\s\S]*- \[x\] 真实待办/);
  await click('#todoFilter');
  await click('#selectNotes');
  await click('[data-note-id=n1] [data-select-note]');
  await click('[data-note-id=n2] [data-select-note]');
  await click('#bulkTags');
  await page.fill('#tagSearch', '批量');
  await click('[data-create]');
  await click('#applyTags');
  assert.equal((await read()).notes.filter((n) => n.content.includes('#批量')).length, 2);
  await click('#selectNotes');
  await click('[data-note-id=n1] [data-select-note]');
  await click('#bulkArchive');
  assert(!await page.isVisible('[data-note-id=n1]'));
  await click('#toast button');
  assert(await page.isVisible('[data-note-id=n1]'));
  await click('#selectNotes');
  await click('[data-note-id=n1] [data-select-note]');
  await click('#bulkTrash');
  assert.equal((await read()).trash.length, 1);
  await page.reload();
  const backup = async (selector) => {
    await click('#settingsMenuBtn');
    await click('#settingsTabs button:nth-child(2)');
    await click(selector);
  };
  await backup('#trashBtn');
  await click('[data-recover]');
  await escape();
  assert.equal((await read()).trash.length, 0);
  assert(await page.isVisible('[data-note-id=n1]'));
  await click('[data-note-id=n3] [data-save-url]');
  assert.equal(await page.inputValue('#linkDefaultUrlInput'), 'https://sample.example.com/docs');
  await click('#linkForm [type=submit]');
  assert(await page.isVisible('[data-note-id=n3] .relation'));
  await page.keyboard.press('Control+k');
  await page.fill('.palette input', '测试');
  assert.equal(await page.locator('.result:not(.note-result)').count(), 8);
  await click('[data-more=links]');
  assert.equal(await page.locator('.result:not(.note-result)').count(), 16);
  await click('[data-scope=archive]');
  assert.equal(await page.locator('.note-result').count(), 1);
  await click('[data-scope=commands]');
  await page.fill('.palette input', 'docker');
  assert.equal(await page.locator('.note-result').count(), 2);
  await click('[data-scope=notes]');
  await page.fill('.palette input', '唯一命中');
  assert.equal(await page.innerText('#matches mark'), '唯一命中');
  await click('.jump-note');
  assert(await page.isVisible('.located[data-note-id=n2]'));
  assert(!await page.isVisible('.located .collapsed'));
  await page.keyboard.press('Control+k');
  assert(await page.isVisible('[data-recent=唯一命中]'));
  await click('[data-recent=唯一命中]');
  await click('.jump-note');
  assert.equal(await page.textContent('.located[data-note-id=n2] [data-expand]'), '收起');
  await page.waitForFunction(() => [...window.files.keys()].some((path) => path.includes('auto-')), null, {timeout: 8000});
  const saved = await read();
  await failWrites(true);
  await backup('#clearSamplesBtn');
  assert.match(await page.textContent('#toast'), /失败/);
  assert.deepEqual(await read(), saved);
  assert.equal(await page.locator('.memo-card').count(), 14);
  await failWrites(false);
  // Preserve local-mode coverage above, while giving snapshots the same two
  // isolated versioned namespaces the installed app receives from the host.
  const indexFixture = require('./fixtures/automatic-index.cjs');
  const manualIndex = await page.evaluateHandle(indexFixture);
  const autoIndex = await page.evaluateHandle(indexFixture);
  await page.evaluate(([manual,auto]) => {
    window.BookStark.db = {open: name => {
      if(name==='nav-snapshot-history')return manual;
      if(name==='nav-auto-history')return auto;
      throw Error('unexpected snapshot fixture namespace');
    }};
  }, [manualIndex,autoIndex]);
  await backup('#saveSnapshotBtn');
  await backup('#loadSnapshotBtn');
  assert.match(await page.innerText('#restoreDialog'), /合并去重后/);
  await click('#mergeData');
  assert.equal((await read()).links.length, saved.links.length);
  assert.equal((await read()).notes.length, saved.notes.length);
  assert.equal((await read()).custom, 99);
  const importFile = async (object) => {
    const bytes = await page.evaluate(async (data) => {
      const { pack } = await import('./features/settings/archive.js');
      const blob = await pack(data);
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }, object);
    await page.setInputFiles('#zipInput', {
      name: 'backup.zip', mimeType: 'application/zip', buffer: Buffer.from(bytes),
    });
  };
  const beforeImport = await read();
  await importFile({ links: [], notes: [], trash: [{
    id: 't1', kind: 'links', item: { id: 'l1', title: '坏数据', defaultUrl: [] },
  }] });
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('校验失败'));
  assert.deepEqual(await read(), beforeImport);
  await importFile({
    envs: [{ id: 'public', name: '公司' }],
    links: [{ id: 'l0', title: '公司主页', envUrls: { public: 'https://office.example.org/' } }],
    notes: [{ id: 'n2', content: '公司备忘', linkId: 'l0' }],
  });
  await click('#mergeData');
  const combined = await read();
  const company = combined.envs.find((env) => env.name === '公司');
  const site = combined.links.find((link) => link.title === '公司主页');
  assert.notEqual(company.id, 'public');
  assert.notEqual(site.id, 'l0');
  assert.equal(site.envUrls[company.id], 'https://office.example.org/');
  assert.equal(combined.notes.find((note) => note.content === '公司备忘').linkId, site.id);
  assert.equal(combined.notes.find((note) => note.id === 'n2').content, beforeImport.notes.find((n) => n.id === 'n2').content);
  const rotated = await page.evaluate(async () => {
    const { availableSnapshots, readSnapshot, saveWorkspaceSnapshot } = await import('./platform/snapshots.js');
    for (let i = 0; i < 6; i++) {
      await saveWorkspaceSnapshot({ links: [], notes: [], serial: i }, true);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const versions = await availableSnapshots();
    return { auto: await Promise.all(versions.filter((v) => v.slot >= 2).map(async (v) => (await readSnapshot(v.slot)).data.serial)),
      manualCount: versions.find((v) => v.slot === 0).data.notes.length };
  });
  assert.deepEqual(rotated, { auto: [5, 4, 3, 2, 1], manualCount: saved.notes.length });
  await page.setViewportSize({ width: 320, height: 568 });
  await click('#settingsMenuBtn');
  await click('#settingsTabs button:first-child');
  await click('#compactMode');
  await click('#lightMode');
  await click('[data-theme-choice=system]');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForSelector('html[data-theme=dark][data-density=compact].lightweight');
  await escape();
  await click('[data-view-tab=nav]');
  await click('#envTrigger');
  assert.deepEqual(await page.locator('.env-pill:visible').allInnerTexts(), ['公网', '内网', '公司']);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.close();
  console.log('PASS: mobile network switch, groups, ordering, relations, drafts, tasks, bulk actions, trash, search, automatic backup, merge and appearance');
};
