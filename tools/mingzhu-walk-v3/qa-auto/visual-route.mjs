const control=selector=>touch?page.locator(selector).first().tap():page.locator(selector).first().click();
async function choose(mode,label){
 if(touch){await control('#map-toggle');await control('#drive-open');}else await press('l');
 await page.waitForFunction(()=>document.getElementById('drive-count').textContent.includes('可自驾'));
 await page.fill('#drive-search','正大广场');
 await control('#drive-list [data-key="mall"]');
 const result=await page.locator('#drive-stats').innerText(),name=await page.locator('#drive-start').innerText();
 console.log('preview',name,result);
 assert.ok(name.includes(label));assert.ok(result.startsWith(label));
 await page.waitForTimeout(250);await shot('route-'+mode);
 await control('#drive-start');await tick(8);
 const s=await page.evaluate(()=>drive.status());
 console.log('started',s.mode,s.active,s.info);
 assert.ok(s.active);assert.equal(s.mode,mode);
 await control('#travel-stop');await tick(3);
 assert.ok(!(await page.evaluate(()=>drive.status())).active);
}
await page.evaluate(()=>drive.goto('southNorthSquare'));await tick(5);
await choose('foot','步行');
const bikes=await page.evaluate(()=>qa.cluster());assert.ok(bikes?.length>=2);
if(touch)await act('#touch-ride');else await press('f');
assert.ok((await tick(4)).ride);
await choose('bike','骑行');
assert.deepEqual(errors,[]);console.log('VISUAL ROUTE OK',device);
