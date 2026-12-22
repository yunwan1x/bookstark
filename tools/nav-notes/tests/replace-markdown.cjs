const assert = require('node:assert/strict');
const typeNote = require('./type-note.cjs');

module.exports = async function replaceMarkdown({browser,url,errors}) {
  for (const width of [1440,390,320]) {
    const touch = width < 500;
    const page = await browser.newPage({viewport:{width,height:780},hasTouch:touch,isMobile:touch});
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
    await page.goto(url);
    await page.click('[data-view-tab=notes]');
    await page.click('#write');
    const table = '|a|b|\n|---|---|\n|1|2|';
    const press = key => page.keyboard.press(key);
    for (const field of ['#noteInput','#editNoteText']) {
      const type = text => typeNote(page,field,text);
      const check = async expected => assert.equal(await page.inputValue(field),expected);
      for (const next of [table+'\n正文',table,table.replace('2','甲'),'> 引用',table,'普通文字']) {
        await type(next);
        await check(next);
      }
      await press('Control+z');
      await check(table);
      await press('Control+Shift+z');
      await check('普通文字');
      for (const text of ['## 标题','> 引用','**加粗**','*斜体*','~~删除~~','==高亮==','`代码`']) {
        await type(text);
        await press('End');
        await press('Enter');
        await page.keyboard.insertText('正文');
        await check(text+'\n正文');
      }
      for (const [text,next] of [['- **内容**','- '],['1. 项目','2. '],['- [x] 已做','- [ ] '],
        ['#工作 ```sh\nls\n```\n- 项目','- '],['```ls```\n- [ ] 项目','- [ ] ']]) {
        await type(text);
        await press('End');
        await press('Enter');
        await check(text+'\n'+next);
        await press('Enter');
        await page.keyboard.insertText('正文');
        await check(text+'\n正文');
      }
      if (field==='#noteInput') {
        await type('原地编辑');
        await page.click('#submitNoteBtn');
        await page.click('.memo-card:first-of-type .memo-line');
      }
    }
    await page.close();
  }
  console.log('PASS: repeated select-all, undo/redo, inline endings and list continuation in both editors');
};
