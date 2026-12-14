const tap=s=>touch?page.locator(s).first().tap():page.locator(s).first().click();
async function open(){
 if(touch){await tap('#map-toggle');await tap('#drive-open');}else await press('l');
 await page.waitForFunction(()=>document.querySelector('#drive-count')?.textContent.includes('可自驾'),null,{timeout:40000});
}
await open();await tap('#drive-extent');await page.waitForTimeout(400);await shot('outer-map');
const box=await page.locator('#drive-canvas').boundingBox();
const grid=Math.max(.005,Math.min(box.width-76,box.height-108)/30000);
const x=box.x+box.width/2-21+10400*grid,y=box.y+box.height/2-6-10700*grid;
if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
await page.waitForTimeout(300);console.log('clicked',x,y,await page.innerText('#drive-hint'),await page.innerText('#drive-destination'),await page.innerText('#drive-stats'));
await shot('outer-stop');
assert.ok(await page.isVisible('#drive-choice'));assert.match(await page.innerText('#drive-destination'),/路边/);
assert.ok(await page.isEnabled('#drive-start'));
await page.fill('#drive-search','满宠路');
await tap('#drive-list [data-key^="street-"]');
console.log('search',await page.innerText('#drive-destination'),await page.innerText('#drive-stats'));
assert.match(await page.innerText('#drive-stats'),/单车道会车|[单双]向\d+车道/);
assert.ok(await page.isEnabled('#drive-start'));await shot('outer-route');
await tap('#drive-start');await tick(30,true);
const s=await page.evaluate(()=>drive.status());console.log('started',s);assert.ok(s.active&&s.mode==='car');
await tap('#travel-stop');await tick(3);assert.ok(!(await page.evaluate(()=>drive.status())).active);
assert.deepEqual(errors,[]);console.log('MAP OK',device);
