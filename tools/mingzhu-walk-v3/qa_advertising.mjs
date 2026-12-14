import assert from 'node:assert/strict';

export async function reviewAdvertising({page,step,snap,chooseFrontage,touch,errors}){
  await page.waitForFunction(()=>testWorld.adScene().loaded);
  const first=await page.evaluate(()=>testWorld.adScene());
  assert.equal(first.campaigns,80);assert.deepEqual(first.missing,[]);assert.equal(first.visibleCampaigns,80);assert.equal(first.views.length,3);
  assert.ok(first.quadrants.every(n=>n>15));assert.ok(first.newBays>0);assert.ok(first.forms['墙面广告']>0);assert.ok(first.housings>75);assert.ok(first.major>5);
  console.log('Citywide placements',first);
  const go=async key=>{await chooseFrontage(page,key);await step(2);};
  const weather=async key=>{await page.evaluate(k=>testWorld.setWeather(k),key);await step(2);};
  if(touch){
    await page.locator('#menu-toggle').tap();await page.locator('#place-search').fill('三面海报柱');
    await page.locator('#place-matches button').first().tap();await step(3);
    assert.equal((await page.evaluate(()=>testWorld.state)).positionKey,'mediaPosterColumn');
    await snap('06-手机街头海报柱');
    await go('mediaMallScreen');await weather('night');await snap('07-手机商圈灯幕');
    assert.deepEqual([...errors],[]);return;
  }
  await go('mediaMallScreen');await page.evaluate(()=>testWorld.adCamera());await step(2);await snap('01-正大广场商业屏-日间');
  await weather('night');const before=await page.evaluate(()=>testWorld.adCycle(false));await snap('02-商业屏-夜景');
  const after=await page.evaluate(()=>testWorld.adCycle(true));assert.notEqual(before.phase,after.phase);assert.notEqual(before.id,after.id);
  await go('mediaStreetBox');await page.evaluate(()=>testWorld.adCamera());await weather('rain');
  const wet=await page.evaluate(()=>testWorld.adScene());assert.ok(wet.spill&&wet.active>0);await snap('03-雨中街头灯箱');
  await weather('sunny');assert.equal((await page.evaluate(()=>testWorld.adScene())).spill,false);
  await go('mediaPosterColumn');await page.evaluate(()=>testWorld.adCamera());await step(2);await snap('04-三面广告柱');
  await go('mallShopWalk');await step(8);await snap('05-底商橱窗与门头');
  const audit=await page.evaluate(()=>testWorld.auditRetail());
  assert.ok(audit.total>=562&&audit.names>=43);assert.deepEqual(audit.failures,[]);console.log('Storefronts',audit);
  assert.notEqual(await page.evaluate(()=>testWorld.adStorefront()),null);await step(5);await snap('08-新增沿街铺面');
  await go('olympicHallInside');assert.ok((await page.evaluate(()=>testWorld.adScene())).rooms>=10);
  assert.deepEqual([...errors],[]);
}
