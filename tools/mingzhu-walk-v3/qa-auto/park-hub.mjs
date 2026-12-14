const state=()=>page.evaluate(()=>hubs.state());
const action=async()=>{if(touch)await act('#touch-ride');else await press('f');await tick(2,true);};
for(const key of ['sunacLand','sunacLand-wheel','sunacLand-carousel','sunacLand-coaster']){
 await page.evaluate(k=>drive.goto(k),key);await tick(12,true);
 const site=await page.evaluate(k=>hubs.site(k),key);console.log(key,site);
 assert.equal(site.entry,key);assert.ok(site.visible&&site.clear);
 await shot(key+'-door');await action();const a=await state();assert.ok(a.ride);
 await tick(230,true);const b=await state();await shot(key+'-ride');console.log(b.ride);
 assert.ok(Math.hypot(b.ride.pose.x-a.ride.pose.x,b.ride.pose.z-a.ride.pose.z)>3);
 if(key==='sunacLand'){
  for(const outside of [true,false]){
   if(touch)await act('#touch-view');else await press('v');
   await tick(3,true);assert.equal((await state()).external,outside);
   if(outside)await shot('sunacLand-tram');
  }
 }
 await action();assert.ok(!(await state()).interior);
}
assert.deepEqual(errors,[]);console.log('park OK',device);
