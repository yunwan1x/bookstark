import assert from 'node:assert/strict';

export async function reviewSwanStreet({page,step,snap,touch,errors,chooseFrontage}){
  const state=()=>page.evaluate(()=>testWorld.swanDistrict());
  const go=async key=>{await chooseFrontage(page,key);await step(4);};
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(3);
  };
  const advance=(station,held,which=1)=>page.evaluate(args=>testWorld.swanService(...args),[station,held,which]);
  await go('swanEastStreet');
  const before=await state();
  assert.equal(before.route.length,5);
  assert.ok(before.spans>900&&before.localTiles>=7&&before.seats>=4,JSON.stringify(before));
  assert.ok(before.visibleCars.length&&before.walkers.length,JSON.stringify(before));
  await step(25);
  const after=await state();
  assert.ok(before.visibleCars.some(c=>after.visibleCars.some(p=>p.id===c.id&&Math.hypot(p.x-c.x,p.z-c.z)>.6)));
  assert.notDeepEqual(before.walkers,after.walkers);
  assert.deepEqual(await page.evaluate(()=>testWorld.swanSignal()),[true,false,true,false]);
  if(!touch)await snap('01-flower-lake-road');
  console.log('Mapped streets',before.route,before.spans,before.localTiles,before.seats,'cars',before.visibleCars.length,'people',before.walkers.length);

  await page.evaluate(()=>testWorld.swanBench());
  await use();assert.ok((await state()).bench);
  await use();assert.equal((await state()).bench,false);

  await go('swanBus2');
  assert.notEqual((await state()).bus.stop,2);
  await use();
  assert.equal((await state()).bus.stop,2);
  assert.equal((await advance(2,4)).stop,2);
  if(!touch)await snap('02-bus-shelter');
  await use();assert.ok((await state()).bus.aboard);
  const occupied=await advance(-1,0);assert.ok(occupied.aboard&&occupied.speed>6);
  const riding=(await state()).bus;
  assert.match(await page.locator('#mode').innerText(),/湖区接驳.*乘车中/);
  assert.ok(riding.riders.some(r=>Math.hypot(r.pos[0]-riding.x,r.pos[2]-riding.z)<2.5));
  await use();assert.ok((await state()).bus.requested);
  const arrived=await advance(3,1.15);
  assert.ok(arrived.maxBridge>1.5&&arrived.wetFrames>10&&arrived.waterClearance>.45,JSON.stringify(arrived));
  assert.equal(arrived.stop,3);assert.equal(arrived.aboard,false);
  assert.match(await page.locator('#game-toast').innerText(),/合肥广电中心/);
  console.log('Boarded the OSM stop, rode across Feicui Road bridge and requested an exit',arrived);

  await go('dailyBus4');assert.equal((await advance(4,4,0)).stop,4);
  await use();assert.match(await page.locator('#mode').innerText(),/社区接驳.*乘车中/);
  await use();assert.doesNotMatch(await page.locator('#mode').innerText(),/乘车中/);
  assert.deepEqual([...errors],[]);
  console.log(touch?'Touch':'Desktop','mapped streets, timed red light and zebra crossing, bench, six-stop lake shuttle and legacy shuttle passed.');
}
