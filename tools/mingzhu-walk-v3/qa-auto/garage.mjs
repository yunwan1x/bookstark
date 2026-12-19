const parking=await page.evaluate(()=>checkParkingModels());
assert.ok(parking.total>=23);
assert.deepEqual(parking.failures,[]);
assert.deepEqual(parking.indoor,[2,4,2]);
await page.evaluate(()=>drive.goto('parkingMallB'));
await tick(4);if((await page.evaluate(()=>drive.status())).mode!=='car')await press('f');await tick(3);
await page.evaluate(()=>{
 const p=__testParking();
});
console.log('车库起点',JSON.stringify(await page.evaluate(()=>cityCheck.progress())));
const r=await page.evaluate(()=>cityCheck.follow(650));
console.log('车库终点',JSON.stringify(r));
assert.equal(r.end.mall,true);assert.ok(r.end.garage?.ticket);assert.deepEqual(errors,[]);
