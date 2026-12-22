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
      [table,'.live-head .live-cell','Shift+Enter',table],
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
    await p.close();
  }
  console.log('PASS: exit code and table blocks via touch, Shift+Enter, Enter and ArrowDown');
};
