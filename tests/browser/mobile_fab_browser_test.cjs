// Run against an isolated BookStark workspace with an admin account and no topics.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const cases = [
  ['/notes?tab=notes', '#noteMobileFab', '#editorOverlay.active', '.tab-content[data-tab=notes] .compose-card'],
  ['/notes?tab=articles', '#noteMobileFab', '#articleSettingOverlay.active', '.article-create-btn'],
  ['/notes?tab=tasks', '#newTaskFab', '#taskComposeOverlay.active', '#taskQuickCreate'],
  ['/books', 'button.mobile-fab', '#bookModalOverlay.active', '.book-create-inline'],
  ['/bookmarks', '#bm-add-fab', '#bs-dialog-overlay.active', '#bm-add-btn'],
  ['/topics', '#topicFabBtn', '#topicCreateModal.open', '#topicEmptyCreateBtn'],
  ['/admin/assets', '#assetMobileFab', '#sshModal.open', '#addSshBtn'],
];

(async () => {
  const origin = process.env.BOOKSTARK_TEST_ORIGIN;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const login = await context.request.post(origin + '/api/login', {
      data: { account: 'admin', password: process.env.BOOKSTARK_TEST_PASSWORD },
    });
    assert.equal(login.status(), 200);
    const page = await context.newPage();

    for (const [route, selector, dialog, inline] of cases) {
      await page.setViewportSize({ width: 641, height: 844 });
      await page.goto(origin + route);
      const fab = page.locator(selector);
      await page.locator(inline).waitFor();
      assert.equal(await fab.isVisible(), false, route + ' uses the inline action above 640px');
      await page.setViewportSize({ width: 640, height: 844 });
      await fab.waitFor();
      assert.equal(await page.locator(inline).isVisible(), false, route + ' has one visible create action');
      await page.setViewportSize({ width: 390, height: 844 });
      const geometry = await fab.evaluate(button => {
        const rect = button.getBoundingClientRect();
        return [rect.width, rect.height, innerWidth - rect.right, innerHeight - rect.bottom, button.parentElement.tagName];
      });
      assert.deepEqual(geometry, [48, 48, 14, 18, 'BODY'], route + ' matches the task FAB');

      // Exercise a normal dropdown crossing the button's position with the
      // science background's main stacking context turned on.
      const center = await fab.evaluate(button => {
        document.documentElement.dataset.scienceBackground = 'on';
        const rect = button.getBoundingClientRect();
        const menu = document.createElement('div');
        menu.className = 'bs-action-dd-menu';
        menu.style.cssText = `position:fixed;display:block;inset:${rect.top}px ${innerWidth - rect.right}px auto auto;width:80px;height:80px;margin:0`;
        document.body.append(menu);
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const reachable = button.contains(document.elementFromPoint(x, y));
        menu.remove();
        return { x, y, reachable };
      });
      assert.equal(center.reachable, true, route + ' FAB is above an overlapping page dropdown');
      await page.mouse.move(center.x, center.y);
      await page.mouse.down();
      await page.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).transform === 'matrix(0.97, 0, 0, 0.97, 0, 0)', selector);
      await page.mouse.up();
      await page.locator(dialog).waitFor();
      assert.equal(await fab.isVisible(), false, route + ' gives the open dialog priority');
    }

    await page.goto(origin + '/notes?tab=notes');
    await page.locator('#mobileFilterBtn').click();
    await page.locator('.mobile-drawer-overlay.active').waitFor();
    assert.equal(await page.locator('#noteMobileFab').isVisible(), false, 'notes filter drawer covers the FAB');
    console.log('Shared mobile FAB geometry, stacking and actions verified on all seven screens');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
