import assert from 'node:assert/strict';
export async function reviewLife({page,step,snap,touch,chooseFrontage,errors}){
 const report=await page.evaluate(()=>testWorld.streetAudit()),{names,...rest}=report;
 console.log('Street life route and entrance audit',JSON.stringify({...rest,named:names.length}));
 assert.ok(report.families>=1000&&report.estate>=40&&report.couriers>450&&report.racks>200&&names.length>=200);
 const deliveries=await page.evaluate(()=>testWorld.deliveryAudit());console.log('Delivery and cargo',JSON.stringify(deliveries));
 assert.ok(deliveries.paired>=80&&deliveries.staffed>200);assert.deepEqual(deliveries.bad,[]);
 const state=()=>page.evaluate(()=>testWorld.streetScene());
 const go=async key=>{await chooseFrontage(page,key);await step(2);assert.equal((await state()).key,key);};
 const look=async target=>{assert.ok(await page.evaluate(t=>testWorld.streetLook(t),target));await step(2);};
 const act=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(2);};
 if(touch){
  await page.locator('#menu-toggle').tap();await page.locator('#place-search').fill('牵狗的住户');await page.locator('#place-matches button').first().tap();await step(2);
  assert.ok((await state()).pet);await look();await snap('手机遛狗');
  await go('foodRackPickup');await act();assert.match((await state()).toast,/取餐/);await go('lifeTour1');assert.ok((await state()).child);
 }else{
  for(const [kind,field,label] of [[0,'pet','住户遛狗'],[1,'ball','亲子玩球'],[2,'pet','街猫'],[3,'basket','购物推车']]){
   await go('lifeTour'+kind);await look();let a=await state();assert.ok(a[field],JSON.stringify(a));
   await step(22);const b=await state();assert.ok(b.walk&&b.visible>0);
   if(kind===0)assert.ok(b.leash>.2&&b.leash<3.3&&a.tail!==b.tail);
   if(kind===1)assert.notDeepEqual(a.ball,b.ball);
   await snap(label);
  }
  for(const [key,word] of [['foodRackPickup','取餐'],['foodRackDrop','送达']]){
   await go(key);assert.match((await state()).prompt,/餐架/);await act();assert.ok((await state()).toast.includes(word));await look();await snap(word+'餐架');
   const riding=await state();assert.ok(riding.riders.length&&riding.riders.every(r=>['送餐途中','返回取餐','核对取餐','确认送达'].includes(r[3])));
   await look('courier');await snap(word+'骑手');
  }
  for(const name of ['徽园','世博安徽馆','百乐门大剧院','南艳湖公园']){
   const entry=names.find(p=>p[0]===name);assert.ok(entry,name);await go(entry[1]);assert.match((await state()).prompt,/铭牌/);
   await act();assert.ok((await state()).toast.includes(name));await look();await snap(name);
  }
 }
 assert.deepEqual([...errors],[]);
 for(const field of ['blocked','courierBlocked','doorBlocked','rackBlocked','missing'])assert.deepEqual(report[field],[],field);
 console.log('Street life views, interaction and movement verified',touch?'touch':'desktop');
}
