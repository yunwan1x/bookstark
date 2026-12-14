import assert from 'node:assert/strict';

export async function reviewCivic({page,step,snap,touch,chooseFrontage,errors}){
 const audit=await page.evaluate(()=>testWorld.civicInventory());
 console.log('Coverage and access',JSON.stringify(audit));
 assert.equal(Object.keys(audit.byKind).length,25);
 assert.equal(Object.keys(audit.byArea).length,11);
 assert.equal(audit.views.length,25);
 assert.ok(audit.spots>1400&&audit.cells===127);
 assert.deepEqual(audit.blocked,[]);assert.deepEqual(audit.frontDoors,[]);
 const state=()=>page.evaluate(()=>testWorld.civicState());
 const act=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(2);};
 async function go(i){await chooseFrontage(page,'civicSpot'+i);await page.evaluate(()=>testWorld.civicLook());await step(2);const s=await state();assert.equal(s.location,'civicSpot'+i);assert.ok(s.near>0&&!s.drive);return s;}
 if(!touch){
  for(const [i,name,words] of [[1,'press','今日报刊'],[2,'vending','取到一瓶水'],[3,'post','街区邮戳'],[13,'wash','公共洗手台'],[14,'books','街巷手记'],[18,'clock','合肥时间']]){
   const s=await go(i);assert.equal(s.target,s.site,JSON.stringify(s));await act();const after=await state();assert.equal(after.uses,1);assert.ok(after.toast.includes(words));
   if(![3,18].includes(i))assert.ok(after.fx.includes(name));
   if(i===14){await act();assert.match((await state()).toast,/合肥鸟历/);}
   if(i===18){assert.ok(after.clock.length>0&&after.clock[0].every(Number.isFinite));assert.equal(after.clock[0][1],after.clock[0][4]);}
   if([1,2,14,18].includes(i))await snap(name);
  }
  for(const [i,field] of [[6,'ball'],[11,'broom']]){
   const a=await go(i);assert.ok(a[field]!==null);await step(9);const b=await state();assert.notDeepEqual(a[field],b[field]);
   await snap(i===6?'pingpong':'sanitation');
  }
  await go(24);await snap('railway');
  await page.evaluate(()=>testWorld.setWeather('dusk'));await go(16);await snap('park-dusk');
 }else{
  await page.locator('#menu-toggle').tap();await page.locator('#place-search').fill('自动售货机');await page.locator('#place-matches button').first().tap();await step(2);
  assert.equal((await state()).location,'civicSpot2');await page.evaluate(()=>testWorld.civicLook());await act();assert.match((await state()).toast,/取到一瓶水/);await snap('mobile-water');
  await go(14);await act();assert.match((await state()).toast,/街巷手记/);assert.ok((await state()).fx.includes('books'));
  await act();assert.match((await state()).toast,/合肥鸟历/);
  await go(6);assert.ok((await state()).ball);await snap('mobile-pingpong');
 }
 assert.deepEqual([...errors],[]);console.log('Verified civic interactions and activity',touch?'touch':'desktop');
}
