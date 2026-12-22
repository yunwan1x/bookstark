const assert = require('node:assert/strict');
const typeNote = require('./type-note.cjs');

module.exports = async function exitBlock({browser,url,errors}) {
  for (const width of [1440,390,320]) {
    const touch = width < 500;
    const p = await browser.newPage({viewport:{width,height:780},hasTouch:touch,isMobile:touch});
    p.setDefaultTimeout(4000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
    const click = locator => touch ? locator.tap() : locator.click();
    await p.goto(url);
    await click(p.locator('[data-view-tab=notes]'));
    await click(p.locator('#write'));
    const form = p.locator('#noteComposer');
    const button = form.locator('.continue-text');
    const code = '```js\nconst x=1;';
    const closed = code+'\n```';
    const table = '|a|b|\n|---|---|\n|1|2|';
    for (const [text,selector,key,before,after=''] of [
      [code,null,null,closed],
      [closed,'.live-block .syntax-keyword','ArrowDown',closed],
      [closed+'\n下文','.live-block .syntax-keyword','Shift+Enter',closed,'\n下文'],
      [closed+'\n\n下文','.live-block .syntax-keyword',null,closed,'\n下文'],
      [table,'.live-cell','ArrowDown',table],
      [table,'.live-cell','Enter',table],
      [table+'\n下文','.live-head .live-cell',null,table,'\n下文'],
    ]) {
      await typeNote(p,'#noteInput',text);
      if (selector) await click(form.locator(selector).last());
      await button.waitFor();
      if (key==='ArrowDown') await p.keyboard.press('End');
      if (key) await p.keyboard.press(key);
      else await click(button);
      await p.keyboard.insertText('正文');
      assert.equal(await p.inputValue('#noteInput'),before+'\n正文'+after);
      assert(await button.isHidden());
    }
    const below = '下文\n- [ ] 发布\n|a|b|\n|---|---|\n|1|2|\n```js\nlet x;\n```';
    await typeNote(p,'#noteInput','上文\n\n'+below);
    await p.keyboard.press('Control+Home');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.type('```');
    assert.equal(await p.inputValue('#noteInput'),'上文\n```\n```\n'+below);
    assert.equal(await form.locator('.live-cell').count(),4);
    assert.equal(await form.locator('.live-task').count(),1);
    await p.keyboard.press('Backspace');
    assert.equal(await p.inputValue('#noteInput'),'上文\n\n'+below);
    await p.keyboard.type('```js');
    await p.keyboard.press('Enter');
    await p.keyboard.type('const x=1;');
    assert.equal(await p.inputValue('#noteInput'),'上文\n'+closed+'\n'+below);
    await p.keyboard.press('Enter');
    await p.keyboard.type('```');
    await p.keyboard.insertText('正文');
    assert.equal(await p.inputValue('#noteInput'),'上文\n'+closed+'\n正文\n'+below);
    await click(form.locator('[data-source]'));
    await typeNote(p,'#noteInput','');
    await p.keyboard.type('```');
    assert.equal(await p.inputValue('#noteInput'),'```');
    await click(form.locator("[data-source]"));
    await typeNote(p,'#noteInput',table+'\n下文');
    const cells = form.locator('.live-cell');
    await click(cells.nth(2));
    await button.waitFor();
    const box = await button.boundingBox(), head = await form.locator('.live-head').boundingBox();
    assert(Math.abs(box.x+box.width-head.x-head.width)<6 && Math.abs(box.y-head.y)<6);
    await p.keyboard.press('Tab');
    await p.keyboard.insertText('上');
    await p.keyboard.press('Shift+Enter');
    await p.keyboard.insertText('下');
    assert.equal(await p.inputValue('#noteInput'),table.replace('2','上<br>下 ')+'\n下文');
    assert.equal(await cells.count(),4);
    assert.equal(await cells.last().locator('.live-break').count(),1);
    await click(form.locator('[data-table-action=break]'));
    await p.keyboard.insertText('末');
    const updated = table.replace('2','上<br>下<br>末 ');
    assert.equal(await p.inputValue('#noteInput'),updated+'\n下文');
    await p.keyboard.press('Control+z');
    assert(! (await p.inputValue('#noteInput')).includes('末'));
    await p.keyboard.press('Control+Shift+z');
    assert.equal(await p.inputValue('#noteInput'),updated+'\n下文');
    const bottom = await form.locator('.live-bottom').boundingBox();
    const point = [bottom.x+30,bottom.y+bottom.height-8];
    if (touch) await p.touchscreen.tap(...point);
    else await p.mouse.click(...point);
    await p.keyboard.insertText('正文');
    assert.equal(await p.inputValue('#noteInput'),updated+'\n正文\n下文');
    await click(p.locator('#submitNoteBtn'));
    const card = p.locator('.memo-card').first();
    assert.equal(await card.locator('td br').count(),2);
    await click(card.locator('td').last());
    assert.equal(await p.locator('#editNoteForm .live-break').count(),2);
    await p.close();
  }
  console.log('PASS: exit code and table blocks via touch, Shift+Enter, Enter and ArrowDown');
};
