import assert from 'node:assert/strict';
export async function reviewDaily({page,step,snap,touch,chooseFrontage,errors}){
 const inspect=()=>page.evaluate(()=>testWorld.daily()),jump=async key=>{await chooseFrontage(page,key);await step(2);};
 const act=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(2);};
 const shot=async name=>{await page.evaluate(()=>{document.querySelector('#game-toast').hidden=true;});await snap((touch?'mobile-':'')+name);};
 const age=async t=>page.evaluate(t=>testWorld.age(t),t);
 const site=key=>page.evaluate(key=>testWorld.site(key),key);
 const stage=async n=>{await page.locator('#menu-toggle').click();for(let i=0;(await inspect()).stage!==n&&i<4;i++)await page.locator('#districtTime').click();await page.locator('#menu-toggle').click();await step(2);assert.equal((await inspect()).stage,n);};
 await jump('dailyBus0');await page.evaluate(()=>testWorld.busTo(0));
 assert.match(await page.locator('#ride').innerText(),/等待乘客下车|乘坐社区接驳/);
 if((await inspect()).bus.held<3){await act();assert.equal((await inspect()).bus.aboard,false);await step(65);}
 await act();let a=await inspect();assert.equal(a.bus.aboard,true);await step(249);let b=await inspect();
 assert.ok(b.bus.speed>0&&b.bus.stop===-1);assert.ok(Math.hypot(b.camera[0]-b.bus.x,b.camera[2]-b.bus.z)<1.2);
 assert.ok(Math.hypot(b.position[0]-a.position[0],b.position[1]-a.position[1])>1.5);
 await shot('01-bus-window');await act();assert.equal((await inspect()).bus.requested,true);
 await page.evaluate(()=>testWorld.busTo(1));await step(24);assert.equal((await inspect()).bus.aboard,false);
 await jump('dailyBus2');await act();await step(65);await act();assert.equal((await inspect()).bus.aboard,true);
 await jump('dailyOufeng');assert.equal((await inspect()).bus.aboard,false);
 for(const id of ['dailyOufeng','dailyMall']){
   await jump(id);await stage(0);assert.equal((await site(id)).visible,true);assert.ok(!(await site(id)).objects.includes('午餐外卖'));
   await stage(1);assert.ok((await site(id)).objects.includes('午餐外卖'));await stage(2);assert.ok((await site(id)).objects.includes('摊档灯串'));
   await stage(3);assert.ok(!(await site(id)).objects.includes('摊档灯串'));
 }
 await stage(1);await jump('dailyDock');await age(18);assert.ok((await site('dailyDock')).objects.includes('收货笼车'));await shot('02-loading-dock');
 await jump('samsEntry');await page.keyboard.down('KeyW');await step(42);
 for(let i=0;i<18&&!((await page.locator('#ride').innerText()).includes('进山姆'));i++)await step(7);await page.keyboard.up('KeyW');
 await act();assert.equal(await page.evaluate(()=>samProbe.floor),0);
 await age(42);assert.equal(await page.evaluate(()=>samProbe.stock()),1);await age(83);assert.equal(await page.evaluate(()=>samProbe.stock()),6);
 await page.evaluate(()=>{samProbe.look(5,-29.8,Math.PI,-.05);testWorld.step(2);});await shot('03-replenished');
 await jump('dailyArena');await age(9);assert.equal((await inspect()).match,'entry');await shot('04-ticket-queue');
 await age(38);assert.equal((await inspect()).match,'play');await age(75);assert.equal((await inspect()).match,'exit');
 await page.locator('#menu-toggle').click();await page.locator('#arenaDay').click();await page.locator('#menu-toggle').click();await step(1);
 assert.equal((await inspect()).match,'practice');
 await jump('runyuanGate');await page.evaluate(()=>{testWorld.poseAt(628.05,-32.0,3.13);testWorld.step(2);});
 assert.equal((await inspect()).roof,'gateRoof');await page.evaluate(()=>{testWorld.poseAt(631,-27,Math.PI);testWorld.step(2);});
 assert.notEqual((await inspect()).roof,'gateRoof');
 await page.locator('#menu-toggle').click();for(let i=0;(await inspect()).weather!=='rain'&&i<5;i++)await page.locator('#light').click();await page.locator('#menu-toggle').click();await step(4);
 assert.ok((await site('runyuanGate')).objects.includes('雨天避雨的外卖车'));await shot('05-south-gate-rain');
 const bridge=await page.evaluate(()=>testWorld.bridgeAudit());assert.equal(bridge.roof,'underDeck');assert.deepEqual(bridge.heard.map(v=>v[0]),[false,true]);
 assert.deepEqual([...errors],[]);console.log(touch?'Mobile':'Desktop','bus ride, request stop, retail day cycle, shipment to sales floor, arena calendar, gate shelter and deck/under-deck acoustics passed');
}
