const assert = require('node:assert/strict');

module.exports = async function gestures({browser, url, errors}) {
  const p = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  p.setDefaultTimeout(4200);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/*', (r) => r.request().url().startsWith(url) ? r.continue() : r.abort());
  await p.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await p.goto(url);
  const cdp = await p.context().newCDPSession(p);
  async function touchDrag(from, to) {
    const event = (type, point) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: point ? [point] : []});
    await event('touchStart', from);
    for (let i = 1; i <= 8; i++) {
      await event('touchMove', {
        x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8,
      });
    }
    await event('touchEnd');
    await p.waitForTimeout(100);
  }
  const point = async (locator) => {
    const {x,y,width,height} = await locator.boundingBox();
    return {x:x+width/2, y:y+height/2};
  };
  const thumb = await point(p.locator('.thumb'));
  const lan = await point(p.locator('[data-env-id=lan] .dot'));
  await touchDrag(thumb, {x: lan.x, y: thumb.y});
  assert.equal(await p.getAttribute('.env-pill.active', 'data-env-id'), 'lan');
  await p.waitForFunction(() => !document.querySelector('.thumb').getAnimations().length);
  assert(Math.abs((await point(p.locator('.thumb'))).x - lan.x) < 1);
  await p.tap('[data-env-id=public] .dot');
  assert.equal(await p.getAttribute('.env-pill.active', 'data-env-id'), 'public');
  const first = p.locator('.url-tile').first();
  const second = p.locator('.url-tile').nth(1);
  const title = (locator) => locator.locator('strong').textContent();
  await p.tap('[data-edit-mode=nav]');
  assert.equal(await title(first),'GitHub');
  await touchDrag(await point(first),await point(second));
  assert.equal(await title(first),'Figma');
  assert.equal(await p.locator('dialog[open]').count(),0);
  await touchDrag(await point(second), await point(p.locator('[data-group="设计"]')));
  await p.tap('[data-edit-mode=nav]');
  await p.tap('[data-group="设计"]');
  assert.equal(await p.locator('.url-tile').count(),2);
  await p.tap('#groupMore');
  await p.tap('#sortLinks');
  const a=p.locator('.sort-handle').first(), b=p.locator('.sort-handle').nth(1);
  await touchDrag(await point(a),await point(b));
  assert.equal(await title(first),'GitHub');
  await p.keyboard.press('Escape');
  await p.tap('[data-view-tab=notes]');
  const card = p.locator('.memo-card').first();
  const origin = await point(card.locator('.memo-line').first());
  await touchDrag(origin,{x:origin.x+106,y:origin.y});
  assert(await card.evaluate((el)=>el.classList.contains('is-pinned')));
  await p.tap('#toast button');
  await p.waitForTimeout(120);
  assert(!await card.evaluate((el)=>el.classList.contains('is-pinned')));
  await touchDrag(origin,{x:origin.x-106,y:origin.y});
  assert.equal(await p.locator('.memo-card').count(),1);
  await p.tap('#toast button');
  await p.waitForTimeout(120);
  assert.equal(await p.locator('.memo-card').count(),2);
  await p.tap('.search-wrap');
  await p.fill('#globalSearch','今天');
  await p.tap('#searchShortcut');
  assert(await p.isVisible('.palette'));
  assert.equal(await p.inputValue('.palette input'),'今天');
  await p.keyboard.press('Escape');
  await p.setViewportSize({width:320,height:482});
  await p.tap('#openTags');
  assert(await p.evaluate(()=>document.querySelector('#tagChoices').clientHeight>110));
  await p.close();
  console.log('PASS: touch drag and drop, move groups, swipe pin/archive, undo and mobile search');
};
