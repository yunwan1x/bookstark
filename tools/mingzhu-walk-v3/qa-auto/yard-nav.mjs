if((await page.evaluate(()=>drive.status())).mode!=='car'){
 if(touch)await act('#touch-ride');else await press('f');
 await tick(3);
}
assert.equal((await page.evaluate(()=>drive.status())).mode,'car');
const result=await page.evaluate(()=>routeYard());
console.log('courtyard navigation',JSON.stringify(result));
for(const trip of result)assert.ok(trip.active&&trip.completed&&trip.mode==='car'&&trip.stop<1.45&&trip.bay<2.3);
assert.deepEqual(errors,[]);
