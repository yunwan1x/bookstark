module.exports = async ({ run, page, base, assert }) => {
  const resume = base + '/tools/resume-studio/index.html';
  const cards = base + '/tools/knowledge-cards/index.html';
  const draft = 'resume_layout_studio_draft_v1';
  const profile = '[data-resume-section="contentProfileSection"]';
  const phone = { width: 360, height: 740 };

  await run(11, '简历 · 手机输入后立即切走仍能恢复末次编辑', async () => {
    await page.setViewportSize(phone);
    await page.goto(resume);
    await page.click(profile);
    await page.fill('#nameInput', '陈夏');
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key))?.fields.name, draft), '陈夏');
    await page.reload();
    assert.equal(await page.inputValue('#nameInput'), '陈夏');
  });

  await run(12, '简历 · 清空草稿后待执行的自动保存不会将其写回', async () => {
    await page.goto(resume);
    await page.click(profile);
    await page.fill('#nameInput', '旧草稿');
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.fields.name === '旧草稿', draft);
    await page.fill('#nameInput', '待清空');
    await page.click('.workspace-more summary');
    await page.click('.workspace-more [data-panel="export"]');
    await page.click('#clearDraftBtn');
    // Cross the 450 ms autosave delay before testing that the item stays gone.
    await page.waitForTimeout(550);
    assert.equal(await page.evaluate(key => localStorage.getItem(key) === null, draft), true);
  });

  await run(13, '简历 · 留空手机号时邮箱、城市和链接保留在原字段', async () => {
    await page.goto(resume);
    await page.click(profile);
    await page.fill('#phoneInput', '');
    await page.fill('#emailInput', 'work@example.com');
    await page.fill('#cityInput', '合肥');
    await page.fill('#linkInput', 'example.com/work');
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.fields.contact.includes('example.com/work'), draft);
    await page.reload();
    await page.click(profile);
    for (const [field, expected] of Object.entries({phone: '', email: 'work@example.com', city: '合肥', link: 'example.com/work'})) {
      assert.equal(await page.inputValue('#' + field + 'Input'), expected);
    }
  });

  await run(14, '简历 · 经历暂缺职位和开始时间，重开后结束时间不移位', async () => {
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto(resume);
    await page.fill('#experiences-0-secondary', '');
    await page.fill('#experience-start-0', '');
    await page.fill('#experience-end-0', '2026.09');
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.fields.experience.includes('2026.09'), draft);
    await page.reload();
    assert.equal(await page.inputValue('#experiences-0-secondary'), '');
    const canvas = page.locator('#resumeCanvas');
    const position = await canvas.evaluate(el => {
      const region = renderedResumeEditRegions.find(r => r.key === 'experience');
      const box = regionBoxes(region)[0];
      return {
        x: (box.x + box.w / 2) * el.clientWidth / PAGE.w,
        y: (box.y + box.h / 2) * el.clientHeight / (PAGE.h * Number(el.dataset.pageCount))
      };
    });
    await canvas.click({ position });
    assert.ok(await page.isVisible('#resumeEditExperience'));
    await page.click('#saveResumeEditBtn');
    assert.equal(await page.inputValue('#experiences-0-secondary'), '');
    assert.equal(await page.inputValue('#experience-start-0'), '');
    assert.equal(await page.inputValue('#experience-end-0'), '2026.09');
  });

  await run(15, '简历 · 输入法确认候选词不应提前创建技能标签', async () => {
    await page.goto(resume);
    await page.click('[data-resume-section="contentSkillsSection"]');
    const input = page.locator('#skillAddInput');
    await input.fill('wenshu');
    await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true });
    assert.equal(await input.inputValue(), 'wenshu');
    await input.fill('文书');
    await input.press('Enter');
    assert.equal(await input.inputValue(), '');
    assert.equal(await page.locator('#skillChips [data-skill-index]').filter({ hasText: '文书' }).count(), 1);
  });

  await run(16, '知识卡片 · 窄屏模板预览按 Escape 返回并恢复焦点', async () => {
    await page.setViewportSize(phone);
    await page.goto(cards);
    const tile = page.locator('#flowTemplates button').nth(2);
    await tile.click();
    assert.equal(await page.isVisible('#flowPreviewBack'), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#flowPreviewBack'), false);
    assert.equal(await tile.evaluate(node => document.activeElement === node), true);
  });

  async function importCards(entries) {
    await page.goto(cards);
    await page.click('#flowLibrary');
    await page.setInputFiles('#jsonFileInput', {
      name: 'cards.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ cards: entries }))
    });
    await page.waitForFunction(() => document.getElementById('flowImportStatus').textContent.length > 0);
  }

  await run(17, '知识卡片 · 导入重复编号后仍能独立打开和编辑第二张', async () => {
    await importCards([{ id: 'same', title: '原稿' }, { id: 'same', title: '副本' }]);
    const rows = page.locator('#flowCards button');
    await rows.nth(1).click();
    assert.equal(await page.inputValue('#flowTitle'), '副本');
    await page.fill('#flowTitle', '已改副本');
    await page.click('#flowLibrary');
    await rows.first().click();
    assert.equal(await page.inputValue('#flowTitle'), '原稿');
  });

  await run(18, '知识卡片 · 拒绝错误的卡片数组且原有卡片不丢失', async () => {
    await importCards([{ title: '应保留' }]);
    async function rejects(payload) {
      await page.setInputFiles('#jsonFileInput', {
        name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload))
      });
      await page.waitForFunction(() => !document.getElementById('jsonFileInput').value);
      assert.match(await page.textContent('#flowImportStatus'), /格式不正确/);
      assert.equal(await page.textContent('#flowCards strong'), '应保留');
    }
    await rejects({ cards: ['非卡片对象'] });
    await rejects({ cards: [{ title: '替换' }], ratio: 'invalid' });
    await rejects({ cards: [{ title: '替换', presentation: { ratio: 'invalid' } }] });
    // Simulate a renderer failure after validation, when the new state is in use.
    await page.locator('#cardCanvas').evaluate(canvas => {
      canvas.getContext = () => {
        delete canvas.getContext;
        throw new Error('Simulated render error');
      };
    });
    await rejects({ cards: [{ title: '替换' }] });
    await page.click('#flowCards button');
    assert.equal(await page.inputValue('#flowTitle'), '应保留');
  });

  await run(19, '知识卡片 · 手机列表长英文标题换行且无横向滚动', async () => {
    await importCards([{ title: 'LongTitle'.repeat(8) }]);
    assert.equal(await page.locator('#flow-library').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    assert.equal(await page.textContent('#flowCards strong'), 'LongTitle'.repeat(8));
  });

  await run(20, '知识卡片 · PNG 编码失败提示且能重试下载', async () => {
    await importCards([{ title: '下载重试', body: '测试正文' }]);
    await page.click('#flowCards button');
    await page.click('#flowContinue');
    await page.evaluate(() => { document.getElementById('cardCanvas').toDataURL = () => 'data:,'; });
    await page.click('#flowExportPng');
    assert.match(await page.textContent('#flowExportStatus'), /失败/);
    await page.evaluate(() => { delete document.getElementById('cardCanvas').toDataURL; });
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#flowExportPng')]);
    assert.match(download.suggestedFilename(), /\.png$/);
    assert.match(await page.textContent('#flowExportStatus'), /已导出/);
  });
};
