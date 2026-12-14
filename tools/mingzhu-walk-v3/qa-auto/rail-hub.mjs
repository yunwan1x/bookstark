const state=()=>page.evaluate(()=>hubs.state());
const action=async()=>{if(touch)await act('#touch-ride');else await press('f');await tick(2,true);};
const place=async(...args)=>{await page.evaluate(args=>hubs.place(...args),args);await tick(2);};
const go=async key=>{
 await page.evaluate(key=>drive.goto(key),key);await tick(5,true);
 const site=await page.evaluate(k=>hubs.site(k),key);console.log('rail',key,site);
 assert.equal(site.entry,key);assert.ok(site.visible&&site.inside&&site.clear);
};
for(const key of touch?['railHefei','railWest']:['railWest','railHefei','railHub8503068163']){
 await go(key);await shot(key+'-door');
 await action();const h=await state();console.log('enter',h.mode);assert.equal(h.rail.phase,'hall');await shot(key+'-hall');
 await place(-9.7,-10.5,0,0,8.4);await action();assert.ok((await state()).rail.ticket);
 await place(1.25,13.61,0,0,8.4);await action();assert.equal((await state()).rail.phase,'platform');
 // A service may already be in the middle of boarding when we arrive.
 // Wait for an opening door, never spend another fixed 7 s at an open one.
 const arrival=(await state()).rail.shift;
 assert.ok(arrival.t>=20&&arrival.t<43);
 await tick(Math.max(1,Math.ceil((28.5-arrival.t)/.05)),true);
 assert.match((await state()).prompt,/上车/);await shot(key+'-platform');
 console.log('platform',await state());await action();assert.equal((await state()).rail.phase,'cabin');
 // Catch the portrait camera passing behind the roof near the end of platform 1A.
 const boarded=(await state()).rail;
 if(key==='railHefei'){
  await tick(Math.round((59.6-boarded.time)/.05),true);
  if(touch)await act('#touch-view');else await press('v');
  await tick(3,true);
  const departure=await state();
  assert.ok(departure.external&&departure.rail.run>112&&departure.rail.run<126);
  await shot(key+'-departure');
  if(touch)await act('#touch-view');else await press('v');
  await tick(3,true);assert.ok((await state()).forward);
  await shot(key+'-approach');
  if(touch)await act('#touch-view');else await press('v');
 }
 await tick(Math.round((boarded.time+31.05-(await state()).rail.time)/.05),true);
 const q=(await state()).rail;console.log('moving',q.speed,q.run,q.phase);assert.ok(q.speed>0);if(key==="railHub8503068163")assert.equal(q.cab,true);await shot(key+'-train');
 for(const mode of ["exterior","forward","inside"]){
  if(touch)await act('#touch-view');else await press('v');
  await tick(3,true);
  const view=await page.evaluate(()=>hubs.state());
  assert.equal(view.external,mode!=='inside');
  assert.equal(view.forward,mode==='forward');
  if(mode!=='inside')await shot(key+'-'+mode);
 }

 await tick(1550);await action();assert.equal((await state()).rail.phase,'platform');
 await place(-4,-8,0,0,1.58);await action();await place(0,-18.5,0,0,8.4);await action();assert.ok(!(await state()).interior);
}
if(!touch){
 const names=await page.evaluate(()=>hubs.names("rail"));
 assert.equal(names.length,11);
 for(const key of names.slice(1)){await go(key);}
}
assert.deepEqual(errors,[]);console.log('rail OK',device);
