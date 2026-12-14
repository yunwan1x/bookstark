await page.evaluate(()=>drive.goto('mall'));
await press('f');await tick(3);
const contact=await page.evaluate(()=>realImpact());
console.log('NPC',JSON.stringify(contact));
assert.ok(contact.delta>.05&&contact.slowed<20);
assert.deepEqual(errors,[]);
await page.evaluate(()=>drive.goto('mall'));
if((await page.evaluate(()=>drive.status())).mode==='car'){
 await press('f');await tick(3);
}
