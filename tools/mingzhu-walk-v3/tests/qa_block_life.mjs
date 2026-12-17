import assert from 'node:assert/strict';
export async function reviewBlocks({page,step,snap,touch,chooseFrontage,errors}){
 const state=()=>page.evaluate(()=>testWorld.block()),jump=async k=>{await chooseFrontage(page,k);await step(3);};
 const use=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(2);};
 const drive=(k,n)=>page.evaluate(([k,n])=>testWorld.keys(k,n),[k,n]);
 const shot=name=>snap((touch?'mobile-':'')+name);
 for(const [key,shop] of [['parkingMallB','mall'],['parkingSamB','sam']]){
  await jump(key);let s=await state();if(!s.driving)await use();s=await state();assert.equal(s.portal,key,JSON.stringify(s));await use();
  assert.ok((await state()).garage);const second=shop==='sam',slot=second?'B2-03':'B1-03';
  if(second)await page.evaluate(()=>testWorld.steerGarage([[0,27],[2,30.6],[6.7,34.8],[7.45,39],[7.45,64],[7.45,68],[4.7,71.9],[.5,75.3],[0,78.5]],false));
  else {if(touch){const el=await page.locator('[data-key="KeyW"]').boundingBox();
    await page.mouse.move(el.x+el.width/2,el.y+el.height/2);await page.mouse.down();await step(132);await page.mouse.up();}
   else await drive(['KeyW'],132);await drive(['Space'],20);}
  s=await state();assert.equal(s.action,'停入车位 F',JSON.stringify(s));await use();s=await state();assert.equal(s.pose.ticket.id,slot);assert.ok(!s.pose.driving);
  await drive(['KeyW'],39);await drive(['KeyD'],64);assert.equal((await state()).action,'乘客梯进商场 F');
  await use();s=await state();assert.equal(s.shop,shop);assert.ok(s.action.includes('乘客梯返回 '+slot));await shot(shop+'-lift');
  await use();s=await state();assert.ok(s.garage);await shot(shop+'-parking');await drive(['KeyW'],50);
  assert.equal((await state()).action,'取车 F');await use();if(second)await page.evaluate(()=>testWorld.steerGarage([[0,75],[2.5,71],[6.7,67.8],[7.45,64],[7.45,42],[7.45,37],[5,33],[.8,29.5],[0,26],[0,20.7],[0,-1.05]],true));
  else await drive(['KeyS'],267);
  assert.equal((await state()).action,'驶出车库 F');await use();s=await state();assert.equal(s.garage,false);assert.equal(s.driving,true);
 }
 await page.locator('#menu-toggle').click();if(await page.locator('#soundBtn').getAttribute('aria-pressed')!=='true')await page.locator('#soundBtn').click();await page.locator('#menu-toggle').click();
 await jump('runyuanGate');await page.evaluate(()=>{testWorld.setWeather('rain');testWorld.step(70);});assert.ok((await state()).wet[0]>.97);
 await page.evaluate(()=>{testWorld.setWeather('sunny');testWorld.step(12);});assert.ok((await state()).wet[0]>.9);
 const report=await page.evaluate(()=>testWorld.inspectSignals());assert.ok(report.count>10&&report.yields,JSON.stringify(report));
 const [sun,shade]=await page.evaluate(()=>testWorld.runoff());assert.equal(sun,0);assert.ok(shade>.6);
 for(const id of ['lifeDogHuadi','lifeDogRunan','lifeSchoolEast','lifeSamCarts','lifeArenaPickup','samsConstruction','dailyOufeng']){
  await jump(id);await page.evaluate(()=>testWorld.setStage(2));const [visible]=await page.evaluate(id=>testWorld.scene(id),id);assert.ok(visible,id);
  if(id==='lifeSamCarts'||id==='lifeSchoolEast')await shot(id);
 }
 await jump('lifeRunArena');await use();for(const [x,z] of [[6,4],[12,1],[12,-6],[5,-9],[-2,-5],[0,0]]){
  await page.evaluate(([x,z])=>testWorld.localSpot('lifeRunArena',x,z),[x,z]);}
 assert.match(await page.locator('#game-toast').innerText(),/夜跑完赛/);
 await jump('lifeLakesideSeat');await page.evaluate(()=>testWorld.localSpot('lifeLakesideSeat',2.1,2.75));await use();
 assert.ok((await state()).bench);await shot('waterside');await use();assert.equal((await state()).bench,null);
 const transfers=await page.evaluate(()=>testWorld.transferAudit());assert.ok(transfers.bikeTravel>2&&transfers.landed,JSON.stringify(transfers));
 const audit=await page.evaluate(()=>testWorld.activityAudit());
 assert.ok(audit.first===6&&audit.last===0&&audit.cartTravel>6&&audit.dogTrip>20&&audit.pause===0&&audit.moved>=2,JSON.stringify(audit));
 assert.ok(audit.shutEnd>audit.shutStart&&audit.sweeper&&audit.lunchtime&&audit.resumed&&audit.taxi&&audit.bus&&audit.inactive,JSON.stringify(audit));
 assert.ok(audit.heard.includes('bell')&&audit.heard.includes('hoist'),JSON.stringify(audit));
 assert.deepEqual([...errors],[]);console.log(touch?'Mobile':'Desktop','both car parks from ticket to store and back, ground lighting, opt-in running and waterfront seat passed',report);
}
