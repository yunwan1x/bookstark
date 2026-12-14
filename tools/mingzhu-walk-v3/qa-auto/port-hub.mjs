const state=()=>page.evaluate(()=>hubs.state());
const action=async()=>{if(touch)await act('#touch-ride');else await press('f');await tick(2,true);};
for(const key of touch?['portPaihe','lakePier4']:['portHefei','portPaihe','lakePier4','lakePier2','lakePier7']){
 await page.evaluate(k=>drive.goto(k),key);await tick(18,true);
 const site=await page.evaluate(k=>hubs.site(k),key);console.log(key,site);
 assert.equal(site.entry,key);assert.ok(site.visible&&site.clear);
 const plan=await page.evaluate(k=>hubs.stock(k),key);
 if(key.startsWith('port')){assert.equal(plan.cranes,4);assert.equal(plan.vehicles,9);}
 await shot(key+'-land');await action();const a=await state();assert.ok(a.ride);
 await tick(230,true);const b=await state();await shot(key+'-water');
 for(const outside of [true,false]){
  if(touch)await act('#touch-view');else await press('v');
  await tick(3,true);assert.equal(await page.evaluate(()=>hubs.state().external),outside);
  if(outside)await shot(key+'-exterior');
 }
 console.log(plan,b.ride);
 assert.ok(Math.hypot(b.ride.pose.x-a.ride.pose.x,b.ride.pose.z-a.ride.pose.z)>45);
 await action();assert.ok(!(await state()).interior);
}
assert.deepEqual(errors,[]);console.log('port OK',device);
